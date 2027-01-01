import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, useColorScheme } from 'react-native';
import { failureText } from '../../core/failure';
import { noClaudeKey } from '../../core/serverCopy';
import { compareTyped } from '../../core/typedCompare';
import { asksAnotherTry, checksBeforeShowing } from '../../reader/production';
import type { Language, SentencePrompt, SentenceWait, WritingCheck } from '../../reader/api';
import { keptLine } from '../../reader/corrections';
import { LANGUAGES } from '../../reader/languages';
import { markLine, roundLine, roundScore, skipLine, startRound, type LineRound } from '../../reader/lineDrill';
import { splitAtMeaning } from '../../tools/sentenceWord';
import { mistakesFound } from '../mistakesFound';
import { NotAMistake, useNotMistakes, type Dismissable } from '../NotAMistake';
import { ghostWords } from '../../core/ghost';
import { Ghost, Real, Waiting } from '../Ghost';
import { haptic } from '../haptics';
import { Button, EmptyState, ErrorNote, Help, Icon, Loading, Tappable, Text, TextInput } from '../kit';
import { useKeyboardHold } from '../useKeyboardHold';
import type { SFSymbol } from 'expo-symbols';
import type { CardMotion } from '../SwipeCard';
import { WritingFirstTry, WritingResult } from '../reader/ReadWritingResult';
import { hairline, MIN_TAP, radius, smooth, space, type, usePaper } from '../theme';
import { TypedDiff } from '../TypedDiff';
import { ListeningNote, SpeakButton } from '../SpeakButton';
import { useSpokenAnswer } from '../useSpokenAnswer';
import { TapSentence } from '../TapSentence';
import { useGlossAhead } from '../useSentenceGloss';
import type { ToolScreenProps } from './index';
import { NeedsReadAndListen } from './NeedsReadAndListen';
import { CardSkeleton } from './CardSkeleton';
import { FootButton, MarkButtons, PracticeCard, useSwipeSetting } from './PracticeCard';
import { RoundProgress } from '../RoundProgress';
import { RoundScore } from '../RoundScore';
import { ToolScreen, useAnswer, useAnswerReady, useToolLanguage } from './ToolScreen';
import { MissingKeyboardNote } from '../useMissingKeyboard';

/** Sentences asked for at once. */
const ROUND = 10;
/** An empty round while Claude is writing is asked again this often, this many times, before it waits for a tap. */
const WRITING_RETRY_MS = 6000;
const WRITING_RETRIES = 10;

/** What to tell the learner when a round has no sentences, by why (`SentenceWait`). */
function emptyNote(wait: SentenceWait | null, name: string, waiting: boolean): { icon: SFSymbol; title: string; body: string } {
  switch (wait) {
    case 'no_key':
      return { icon: 'key', title: 'No Claude key', body: noClaudeKey('write sentences', 'open this again') };
    case 'capped':
      return { icon: 'clock', title: "That's all for today", body: 'Claude has written all the sentences it will for today. Try again tomorrow.' };
    case 'no_words':
      return { icon: 'book', title: `No ${name} words yet`, body: `Review some ${name} words, then open this again.` };
    default:
      return {
        icon: 'pencil',
        title: 'Writing sentences',
        body: waiting
          ? `Claude is writing sentences for the ${name} words you reviewed today or are still learning. They'll show up here when they're ready.`
          : `Claude is still writing sentences for the ${name} words you reviewed today or are still learning. Tap More sentences in a minute.`,
      };
  }
}

/**
 * Sentences (server/reader sentences.py), as Review's card (PracticeCard.tsx): the English sentence with the
 * word to use underlined (its form in the language is behind a Hint), a microphone and a field to answer in, the
 * comparison opening under it, and the round's ten segments on top. An English sentence built around a word reviewed today or
 * still young, to say or type in the language, then compared with the sentence written for it. When
 * what was written differs, Show asks first (`checksBeforeShowing`): Claude can check it before the
 * sentence gives the answer away, with hints and another try on the first check with mistakes
 * (`asksAnotherTry`). Check mine still asks after the sentence is shown. Missed it brings a sentence back
 * at the end of the round (the round is reader/lineDrill.ts). Results stay
 * here; nothing grades a card, and a word waiting for its review is never asked.
 */
export function SentencesTool({ tool, repo, readerApi, params }: ToolScreenProps) {
  const c = usePaper();
  const dark = useColorScheme() === 'dark';
  const [language, setLanguage] = useToolLanguage(tool, params.language);
  const answer = useAnswer(repo, language);
  const name = LANGUAGES[language].name;
  const [loaded, setLoaded] = useState<{ language: Language; sentences: SentencePrompt[]; wait: SentenceWait | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [round, setRound] = useState<LineRound>(() => startRound([]));
  const [typed, setTyped] = useState('');
  const [shown, setShown] = useState(false);
  const [check, setCheck] = useState<WritingCheck | null>(null);
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);
  // Show was tapped with words that differ from the sentence: Claude can check them before it's shown
  // (`checksBeforeShowing`), and the first check with mistakes gives hints for another try (`asksAnotherTry`).
  const [asked, setAsked] = useState(false);
  const [tries, setTries] = useState(0);
  // This sentence's correction on the Mistakes page (its first check's): without an id from an older server, which can't take one back.
  const [kept, setKept] = useState<Partial<Dismissable> | null>(null);
  const { dismissed, mark: markMistake } = useNotMistakes(readerApi, language);
  const [hint, setHint] = useState(false);
  const swipeOn = useSwipeSetting(repo);
  const motion = useRef<CardMotion | null>(null);
  const asking = useRef(0);
  const retries = useRef(0);

  // `quiet`: the automatic ask while Claude writes, which keeps the spinner up instead of flashing it.
  const load = useCallback(async (quiet = false) => {
    if (!readerApi) return;
    const mine = ++asking.current;
    if (!quiet) retries.current = 0;
    setError(null);
    if (!quiet) setLoaded(null);
    try {
      const got = await readerApi.sentences(language, ROUND);
      if (asking.current !== mine) return;
      setLoaded({ language, ...got });
      setRound(startRound(got.sentences.map((_, i) => i)));
    } catch (e) {
      if (asking.current === mine) setError(failureText(e, { what: "Couldn't get sentences.", next: 'Try again.' }));
    }
  }, [readerApi, language]);
  useEffect(() => { void load(); }, [load]);
  // Nothing was ready and Claude is writing: ask again until the sentences are there, then stop and leave the button.
  const stillWriting = !!loaded && loaded.language === language && !loaded.sentences.length && loaded.wait === 'writing';
  useEffect(() => {
    if (!stillWriting || retries.current >= WRITING_RETRIES) return;
    const t = setTimeout(() => { retries.current++; void load(true); }, WRITING_RETRY_MS);
    return () => clearTimeout(t);
  }, [stillWriting, loaded, load]);

  const at = roundLine(round);
  const prompt = loaded && at !== undefined ? loaded.sentences[at] : undefined;
  useGlossAhead(language, prompt?.sentence ?? '', prompt?.english ?? '');
  useAnswerReady(answer, prompt && { text: prompt.sentence });
  // Each sentence starts with an empty box.
  // The sentence can be spoken (Answer by speaking): what's heard fills the box.
  const spoken = useSpokenAnswer(LANGUAGES[language].speech, {
    expected: prompt?.sentence,
    onBeforeListen: () => answer.hide(),
    onHeard: (heard) => setTyped(heard),
  });
  useEffect(() => { spoken.cancel(); setTyped(''); setShown(false); setCheck(null); setCheckError(null); setChecking(false); setAsked(false); setTries(0); setHint(false); setKept(null); }, [round.at, loaded]); // eslint-disable-line react-hooks/exhaustive-deps
  const comparison = useMemo(() => (prompt ? compareTyped(prompt.sentence, typed) : null), [prompt, typed]);

  // The keyboard stays up while a sentence is marked, for the next one (useKeyboardHold.tsx).
  const keyboardHold = useKeyboardHold(LANGUAGES[language].speech);
  const reveal = () => {
    keyboardHold.hold();
    spoken.cancel();
    setShown(true);
    if (prompt) answer.speak({ text: prompt.sentence });
  };
  // Words that differ from the sentence are asked about first, so the sentence doesn't give the answer away.
  const show = () => {
    if (readerApi && comparison && !asked && checksBeforeShowing(typed, comparison)) {
      spoken.cancel();
      setAsked(true);
      return;
    }
    reveal();
  };
  const mark = (right: boolean) => { asking.current++; setRound((r) => markLine(r, right)); };
  const checkMine = async () => {
    if (!readerApi || !prompt || checking || !typed.trim()) return;
    const mine = ++asking.current;
    setChecking(true);
    setCheckError(null);
    const tried = tries + 1;
    try {
      const got = await readerApi.checkWriting({ kind: 'translate', language, attempt: typed.trim(), english: prompt.english, reference: prompt.sentence, keep: tries === 0 });
      if (asking.current !== mine) return;
      setCheck(got);
      setTries(tried);
      // The first check's correction is on the Mistakes page now, and comes back in Situations.
      if (got.mistake) { setKept({ id: got.correction ?? undefined, case: got.mistake.case, governor: got.mistake.governor }); mistakesFound(readerApi, language, [got.mistake]); }
      // Right, or a second try: the sentence and the correction show. A first try with mistakes stays for another go.
      if (!shown && !asksAnotherTry(got, tried)) reveal();
    } catch (e) {
      if (asking.current === mine) setCheckError(failureText(e, { what: "Couldn't check your sentence.", next: 'Try again.' }));
    } finally {
      if (asking.current === mine) setChecking(false);
    }
  };

  const total = loaded?.sentences.length ?? 0;
  const score = roundScore(round);
  const markAndMove = (right: boolean) => {
    haptic.answer();
    motion.current?.flash(right ? 3 : 1);
    mark(right);
  };
  const swipe = swipeOn && shown && !!prompt;
  const loading = !!readerApi && !error && (!loaded || loaded.language !== language);

  const box = (
    <TextInput
      keyboardLanguage={LANGUAGES[language].speech}
      value={typed}
      onChangeText={setTyped}
      multiline
      autoFocus={keyboardHold.held}
      autoCorrect={false}
      spellCheck={false}
      placeholder="Type it"
      accessibilityLabel={`Your sentence, in ${name}`}
      placeholderTextColor={c.textTertiary}
      selectionColor={c.accent}
      keyboardAppearance={dark ? 'dark' : 'light'}
      style={{
        ...type.reading, color: c.text, backgroundColor: c.surface, ...smooth, borderRadius: radius.m, alignSelf: 'stretch',
        borderWidth: hairline, borderColor: c.border, paddingHorizontal: space.m, paddingVertical: space.s, minHeight: MIN_TAP,
      }}
    />
  );
  const hintButton = (
    <Tappable inGhost="waits" onPress={() => { haptic.tap(); setHint(true); }} accessibilityRole="button" accessibilityLabel="Hint: the word in the sentence" hitSlop={{ top: 5, bottom: 5 }} scaleTo={0.96} style={{ minHeight: 34, justifyContent: 'center', paddingHorizontal: space.m, borderRadius: radius.pill, borderWidth: 1, borderColor: c.accent }}>
      <Text style={{ ...type.subhead, fontWeight: '600', color: c.accent }}>Hint</Text>
    </Tappable>
  );
  const skipOrShow = (
    <View style={{ flexDirection: 'row', gap: space.s }}>
      <FootButton variant="secondary" label="Skip" style={{ flex: 1 }} onPress={() => { asking.current++; setRound(skipLine); }} />
      <FootButton label="Show" style={{ flex: 1 }} onPress={show} />
    </View>
  );

  let content: React.ReactNode;
  let footer: React.ReactNode = <View />;
  if (!readerApi) {
    content = <View style={{ padding: space.l }}><NeedsReadAndListen name={tool.title} body="Claude writes sentences from the words you're studying." /></View>;
  } else if (error) {
    content = <View style={{ padding: space.l }}><ErrorNote message={error} onRetry={() => load()} /></View>;
  } else if (loading || !loaded) {
    content = (
      <CardSkeleton total={ROUND}>
        <View style={{ gap: space.l, width: '100%', alignItems: 'center' }}>
          <View style={{ gap: space.s, alignItems: 'center' }}>
            <Real><Text style={{ ...type.overline, color: c.textSecondary }}>{`Say it in ${name}`}</Text></Real>
            <Text style={{ ...type.cardBack, textAlign: 'center' }}>{ghostWords(44)}</Text>
            {hintButton}
          </View>
          <View style={{ gap: space.xl, alignItems: 'center', width: '100%', marginTop: space.m }}>
            <Waiting><SpeakButton spoken={spoken} size="hero" /></Waiting>
            <Real>{box}</Real>
          </View>
        </View>
      </CardSkeleton>
    );
    footer = <Ghost quiet>{skipOrShow}</Ghost>;
  } else if (!prompt) {
    const missed = loaded.sentences.flatMap((sentence, i) => (round.first[i] === false ? [sentence] : []));
    content = loaded.sentences.length ? (
      <PracticeCard
        questionKey="end"
        cardKey="end"
        swipe={false}
        motion={motion}
        onMark={() => {}}
        waiting={0}
        progress={<RoundProgress results={Array.from({ length: total }, (_, i) => round.first[i])} total={total} />}
        front={(
          <View style={{ gap: space.l, width: '100%' }}>
            <RoundScore right={score.right} asked={score.asked} what="right the first time" />
            {missed.length ? (
              <View style={{ gap: space.s, borderTopWidth: hairline, borderTopColor: c.border, paddingTop: space.m }}>
                <Text accessibilityRole="header" style={{ ...type.sheetTitle, color: c.text }}>To go over</Text>
                {missed.map((m) => (
                  <Tappable key={m.sentence} onPress={() => { haptic.tap(); answer.speak({ text: m.sentence }); }} accessibilityRole="button" accessibilityLabel={`Play ${m.sentence}`} scaleTo={0.99} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.xs }}>
                    <View style={{ flex: 1, gap: space.xs }}>
                      <Text style={{ ...type.subhead, color: c.text }}>{m.english}</Text>
                      <Text accessibilityLanguage={LANGUAGES[language].speech} style={{ ...type.subhead, fontWeight: '600', color: c.accent }}>{m.sentence}</Text>
                    </View>
                    <Icon name="speaker.wave.2.fill" size={16} color={c.accent} />
                  </Tappable>
                ))}
              </View>
            ) : null}
            <Text style={{ ...type.footnote, color: c.textSecondary, textAlign: 'center' }}>Claude keeps writing more sentences for your words.</Text>
          </View>
        )}
      />
    ) : (
      <View style={{ padding: space.l, gap: space.m }}>
        {stillWriting && retries.current < WRITING_RETRIES ? <Loading /> : null}
        <EmptyState {...emptyNote(loaded.wait, name, stillWriting && retries.current < WRITING_RETRIES)} />
      </View>
    );
    footer = <FootButton label="More sentences" onPress={() => void load()} />;
  } else {
    const parts = splitAtMeaning(prompt.english, prompt.meaning);
    // Asked before showing, and the first check found mistakes: its hints, for another try.
    const firstTry = asked && !shown && !!check && asksAnotherTry(check, tries);
    const front = (
      <View style={{ gap: space.l, width: '100%', alignItems: 'center' }}>
        <View style={{ gap: space.s, alignItems: 'center' }}>
          <Text style={{ ...type.overline, color: c.textSecondary }}>{`Say it in ${name}`}</Text>
          <Text selectable style={{ ...type.cardBack, color: c.text, textAlign: 'center' }}>
            {parts ? <>{parts[0]}<Text style={{ color: c.accent, textDecorationLine: 'underline', textDecorationColor: c.accent }}>{parts[1]}</Text>{parts[2]}</> : prompt.english}
          </Text>
          <View style={{ minHeight: 34, justifyContent: 'center' }}>
            {hint ? (
              <View style={{ backgroundColor: c.accentFill, borderRadius: radius.pill, paddingHorizontal: space.m - 2, paddingVertical: 3 }}>
                <Text accessibilityLanguage={LANGUAGES[language].speech} style={{ ...type.subhead, fontWeight: '600', color: c.accentInk }}>{parts ? prompt.word : `${prompt.word} (${prompt.meaning})`}</Text>
              </View>
            ) : (
              hintButton
            )}
          </View>
        </View>
        {shown ? null : firstTry ? (
          <View style={{ width: '100%', marginTop: space.m }}>
            <WritingFirstTry check={check!} attempt={typed.trim()} lang={LANGUAGES[language].speech} />
          </View>
        ) : (
          <View style={{ gap: space.xl, alignItems: 'center', width: '100%', marginTop: space.m }}>
            <SpeakButton spoken={spoken} size="hero" />
            <ListeningNote spoken={spoken} language={name} />
            {box}
            <MissingKeyboardNote speechTag={LANGUAGES[language].speech} />
            {asked && !check ? (
              <View style={{ alignSelf: 'stretch', backgroundColor: c.warningFill, borderRadius: radius.m, ...smooth, padding: space.m, gap: space.xs }}>
                <Text style={{ ...type.headline, color: c.warningInk }}>{"Yours isn't the sentence written for this."}</Text>
                <Text style={{ ...type.subhead, color: c.text }}>It can still be right in other words. Claude can check it before you see the sentence.</Text>
              </View>
            ) : null}
            {checkError && !shown ? <ErrorNote message={checkError} onRetry={checkMine} /> : null}
          </View>
        )}
      </View>
    );
    const back = shown && comparison ? (
      <View style={{ gap: space.m }}>
        {typed.trim() ? (
          <TypedDiff comparison={comparison} showExpected size="body" lang={LANGUAGES[language].speech} expectedLabel="The sentence" tap={{ language, english: prompt.english }} />
        ) : (
          <TapSentence language={language} english={prompt.english} style={{ ...type.reading, fontWeight: '600', color: c.text }} center segments={[{ text: prompt.sentence, marked: false }]}>
            <Text selectable accessibilityLanguage={LANGUAGES[language].speech} style={{ ...type.reading, fontWeight: '600', color: c.text, textAlign: 'center' }}>{prompt.sentence}</Text>
          </TapSentence>
        )}
        {typed.trim() && !comparison.exact && !check ? (
          <View style={{ gap: space.xs, alignItems: 'center' }}>
            <Button variant="secondary" label="Check mine" busy={checking} onPress={checkMine} />
            <Help>Yours can be right in other words. Claude checks it.</Help>
          </View>
        ) : null}
        {check ? <WritingResult check={check} attempt={typed.trim()} language={language} lang={LANGUAGES[language].speech} /> : null}
        {check && kept && !(kept.id !== undefined && dismissed.has(kept.id)) ? <Help>{keptLine(1)}</Help> : null}
        {check && kept?.id !== undefined ? <NotAMistake dismissed={dismissed.has(kept.id)} onChange={(on) => void markMistake({ ...kept, id: kept.id! }, on)} /> : null}
        {checkError ? <ErrorNote message={checkError} onRetry={checkMine} /> : null}
        {prompt.grammar ? <Help>{`Grammar you're practicing: ${prompt.grammar.name}.`}</Help> : null}
        <Help>A sentence you miss comes back at the end of the round.</Help>
      </View>
    ) : undefined;
    content = (
      <PracticeCard
        questionKey={String(round.at)}
        cardKey={`${round.at}|${shown}`}
        swipe={swipe}
        motion={motion}
        onMark={markAndMove}
        waiting={round.queue.length - round.at - 1}
        progress={<RoundProgress results={Array.from({ length: total }, (_, i) => round.first[i])} total={total} at={roundLine(round)} />}
        onPlay={shown ? () => answer.speak({ text: prompt.sentence }) : undefined}
        speech={LANGUAGES[language].speech}
        front={front}
        back={back}
      />
    );
    footer = shown ? <MarkButtons onMark={markAndMove} /> : firstTry ? (
      <View style={{ flexDirection: 'row', gap: space.s }}>
        <FootButton variant="secondary" label="Show the sentence" style={{ flex: 1 }} onPress={reveal} />
        <FootButton label="Try again" style={{ flex: 1 }} onPress={() => { asking.current++; setCheck(null); }} />
      </View>
    ) : asked ? (
      <View style={{ flexDirection: 'row', gap: space.s }}>
        <FootButton variant="secondary" label="Show the sentence" style={{ flex: 1 }} onPress={reveal} />
        <FootButton label={tries ? 'Check again' : 'Check with Claude'} busy={checking} busyLabel="Checking your sentence" disabled={!typed.trim()} style={{ flex: 1 }} onPress={() => void checkMine()} />
      </View>
    ) : skipOrShow;
  }

  return (
    <ToolScreen
      tool={tool}
      language={language}
      onLanguage={(l) => { answer.hide(); setLanguage(l); }}
      shown={false}
      onRandomize={() => void load()}
      onShow={show}
      onMark={markAndMove}
      fill
      lockGesture={swipe}
      footer={footer}
    >
      {content}
      {keyboardHold.box}
    </ToolScreen>
  );
}
