import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { ApiError, type Api, type CommonCount, type Language, type Settings, type VocabBank } from '../../reader/api';
import { LANGUAGES, commonLabel } from '../../reader/languages';
import {
  KNOWN_SHARE, QUESTIONS, bandLabel, choicesFor, estimate, missedWords, nextItem, rememberSeen, type Asked, type Reply, type VocabItem,
} from '../../reader/vocabCheck';
import { loadVocabSeen, saveVocabSeen } from '../../reader/storage';
import { vocabWatch } from '../../reader/vocabWatch';
import { haptic } from '../haptics';
import { AnswerChoice, answerStateOf } from '../AnswerChoice';
import { CardStack } from '../CardPile';
import { Button, Divider, ErrorNote, Group, Help, ProgressBar, Screen, Section, SECTION_GAP, Text, TextButton } from '../kit';
import { sheetFooter, SheetScroll } from '../SheetScroll';
import type { CardMotion } from '../SwipeCard';
import { PickFooter, PracticeCard } from '../tools/PracticeCard';
import { MIN_TAP, radius, readable, smooth, space, type, usePaper, useTheme } from '../theme';
import { useHeaderInset } from '../useHeaderInset';
import { noClaudeKey } from '../../core/serverCopy';

const POLL_MS = 3000;

/**
 * The vocabulary check (reader/vocabCheck.ts): 20 questions on the language's most common words,
 * from the server's bank, that suggest the "Treat common words as known" setting. After each answer
 * the right meaning is shown until Next, and the word can be added to the deck: that opens the note
 * editor (the read-vocab-check route), where saving is the approval. Nothing else here touches the
 * deck or a card: the result is only a suggestion, and the setting changes when you tap Use.
 * A question is laid out like Practice's: the word on a card, the choices and Next under it.
 */
export function ReadVocabCheck({ api, language, current, onSettings, onPlayWord, mining, onDone }: {
  api: Api;
  language: Language;
  /** The language's setting now. */
  current: CommonCount;
  /** The settings as the server has them after the suggestion is used. */
  onSettings: (settings: Settings) => void;
  onPlayWord: (word: string, language: Language, say?: string) => void;
  /** Present when words can be added to the deck: its name and what opens the note editor, resolving true once the note is saved. */
  mining?: { deck: string; onAdd: (word: string, meaning: string) => Promise<boolean> };
  onDone: () => void;
}) {
  const c = useTheme();
  const paper = usePaper();
  const header = useHeaderInset();
  const motion = useRef<CardMotion | null>(null);
  const name = LANGUAGES[language].name;
  const [bank, setBank] = useState<VocabBank | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [started, setStarted] = useState(false);
  const [asked, setAsked] = useState<Asked[]>([]);
  const [item, setItem] = useState<VocabItem | null>(null);
  const [saving, setSaving] = useState(false);
  // The answer just given, shown (right meaning marked) until Next; and the words added to the deck from here.
  const [feedback, setFeedback] = useState<{ reply: Reply; picked?: string } | null>(null);
  const [added, setAdded] = useState<string[]>([]);
  const adding = useRef(false);
  // Words asked in earlier checks, which a retake leaves for last (vocabCheck.ts).
  const [seen, setSeen] = useState<string[]>([]);
  useEffect(() => { loadVocabSeen(language).then(setSeen); }, [language]);

  // The server writes the questions the first time, which takes a minute: ask again until they're ready.
  // Leaving while they're still being written hands the wait to the banner (VocabReadyBanner).
  const preparing = useRef(false);
  useEffect(() => {
    vocabWatch.clear();
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    setError(null);
    const load = async () => {
      try {
        const next = await api.vocabCheck(language);
        if (cancelled) return;
        preparing.current = next.state === 'preparing';
        setBank(next);
        setError(null);
        if (next.state === 'preparing') timer = setTimeout(load, POLL_MS);
      } catch (e) {
        if (!cancelled) setError(e instanceof ApiError ? e.message : "Couldn't load the questions.");
      }
    };
    load();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      if (preparing.current) vocabWatch.start(language);
    };
  }, [api, language, attempt]);

  const choices = useMemo(() => (item ? choicesFor(item, Math.random) : []), [item]);
  const items = bank?.state === 'ready' ? bank.items : [];
  const finished = started && item === null;

  const begin = () => {
    haptic.tap();
    setAsked([]);
    setFeedback(null);
    setItem(nextItem(items, [], Math.random, new Set(seen)) ?? null);
    setStarted(true);
  };

  const answer = (reply: Reply, picked?: string) => {
    if (!item || feedback) return;
    haptic.select();
    setFeedback({ reply, picked });
  };

  const next = () => {
    if (!item || !feedback) return;
    haptic.tap();
    const done = [...asked, { item, reply: feedback.reply, picked: feedback.picked }];
    setFeedback(null);
    setAsked(done);
    const upcoming = done.length >= QUESTIONS ? null : nextItem(items, done, Math.random, new Set(seen)) ?? null;
    setItem(upcoming);
    if (!upcoming) {
      const remembered = rememberSeen(seen, done, items);
      setSeen(remembered);
      saveVocabSeen(language, remembered);
    }
  };

  // Opens the note editor with the word and its meaning; the word counts as added only once saved there.
  const add = async (word: VocabItem) => {
    if (!mining || adding.current) return;
    adding.current = true;
    try {
      if (await mining.onAdd(word.word, word.meaning)) setAdded((a) => [...a, word.word]);
    } finally {
      adding.current = false;
    }
  };

  const result = useMemo(() => (finished ? estimate(asked) : null), [finished, asked]);
  const missed = useMemo(() => missedWords(asked), [asked]);

  const use = async (count: CommonCount) => {
    setSaving(true);
    try {
      onSettings(await api.updateSettings({ common: { [language]: count } }));
      onDone();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't change the setting. Try again.");
      setSaving(false);
    }
  };

  const scroll = (children: React.ReactNode) => (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingTop: space.s, paddingBottom: space.l, gap: space.m }}>
      {children}
    </ScrollView>
  );

  if (error && !result) {
    return <Screen title="Vocabulary check">{scroll(<ErrorNote message={error} onRetry={() => setAttempt((n) => n + 1)} />)}</Screen>;
  }
  if (bank?.state === 'preparing') {
    return (
      <Screen title="Vocabulary check">
        {scroll(
          <>
            <ActivityIndicator color={c.accent} style={{ marginTop: space.xl }} />
            <Help>{`Preparing the ${name} questions. This takes about a minute the first time, and you can leave this screen and come back.`}</Help>
          </>,
        )}
      </Screen>
    );
  }
  if (bank && bank.state !== 'ready') {
    return (
      <Screen title="Vocabulary check">
        {scroll(
          bank.state === 'failed'
            ? <ErrorNote message={`Couldn't write the ${name} questions. Try again in a few minutes.`} onRetry={() => { setBank(null); setAttempt((n) => n + 1); }} />
            : <Help>{noClaudeKey('write the questions', 'open this again')}</Help>,
        )}
      </Screen>
    );
  }

  // Shown while the questions are still being asked for too: only Start waits for them.
  if (!started) {
    return (
      <Screen title="Vocabulary check">
        <SheetScroll
          gap={space.m}
          top={(
            <CardStack>
              <Text accessibilityRole="header" style={{ ...type.heroLong, color: paper.text }}>{`${QUESTIONS} questions on common ${name} words`}</Text>
              <Text style={{ ...type.subhead, color: paper.textSecondary, marginTop: space.xs }}>It takes about two minutes.</Text>
              <Button label="Start" onPress={begin} disabled={items.length === 0} style={{ marginTop: space.l }} />
            </CardStack>
          )}
        >
          <Help>You pick the meaning of each word, and the questions get harder or easier as you go. After each answer you see the right meaning, and can add the word to your deck.</Help>
          <Help>Words from your deck are left out, since they already count as known. If you aren't sure of a word, choose "I don't know this word" instead of guessing: a wrong guess counts against you.</Help>
          <Help>At the end it suggests how many common words to treat as known. Nothing changes until you choose it.</Help>
        </SheetScroll>
      </Screen>
    );
  }

  if (result) {
    const same = result.suggested === current;
    const none = result.suggested === 0;
    return (
      <Screen
        title={`Your ${name}`}
        {...sheetFooter(paper, same ? <Button label="Done" onPress={onDone} /> : (
          <View style={{ gap: space.m }}>
            <Button label={`Use ${commonLabel(result.suggested)}`} onPress={() => use(result.suggested)} busy={saving} />
            <Button label={`Keep ${commonLabel(current)}`} variant="secondary" onPress={onDone} disabled={saving} />
          </View>
        ))}
      >
        <SheetScroll
          gap={SECTION_GAP}
          top={(
            <CardStack>
              <Text accessibilityRole="header" style={{ ...type.figure, color: paper.text, textAlign: 'center' }}>
                {none ? 'Under 250' : result.suggested.toLocaleString('en-US')}
              </Text>
              <Text style={{ ...type.body, color: paper.textSecondary, textAlign: 'center' }}>
                {none ? `common ${name} words known well` : `most common ${name} words, about`}
              </Text>
            </CardStack>
          )}
        >
          {error ? <ErrorNote message={error} /> : null}
          <Group>
            {result.bands.map((b, i) => (
              <View
                key={b.band}
                accessible
                accessibilityLabel={`Words ${bandLabel(b.band)}: ${b.right} of ${b.asked} right`}
                style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: MIN_TAP, paddingVertical: space.m, paddingHorizontal: space.l }}
              >
                {i ? <Divider inset={space.l} /> : null}
                <View style={{ width: 8, height: 8, borderRadius: radius.pill, backgroundColor: b.known >= KNOWN_SHARE ? paper.good : b.known >= 0.5 ? paper.warning : paper.textTertiary }} />
                <Text style={{ ...type.callout, color: paper.text, flex: 1 }}>{`Words ${bandLabel(b.band)}`}</Text>
                <Text style={{ ...type.callout, color: paper.textSecondary, fontVariant: ['tabular-nums'] }}>{`${b.right} of ${b.asked}`}</Text>
              </View>
            ))}
          </Group>
          {missed.length ? (
            <Section title={`Missed (${missed.length})`}>
              <Group>
                {missed.map((m, i) => (
                  <View
                    key={m.item.word}
                    accessible
                    accessibilityLabel={`${m.item.word}, ${m.item.meaning}. ${m.picked ? `You chose ${m.picked}.` : 'Skipped.'}`}
                    style={{ gap: space.xs, minHeight: MIN_TAP, justifyContent: 'center', paddingVertical: space.m, paddingHorizontal: space.l }}
                  >
                    {i ? <Divider inset={space.l} /> : null}
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m }}>
                      <Text selectable style={{ ...type.callout, color: paper.text, flexShrink: 1 }}>{m.item.word}</Text>
                      <Text style={{ ...type.callout, color: paper.textSecondary, flexShrink: 1, textAlign: 'right' }}>{m.item.meaning}</Text>
                    </View>
                    <Text style={{ ...type.footnote, color: paper.textSecondary }}>
                      {`${m.picked ? `You chose ${m.picked}` : 'Skipped'}\nWords ${bandLabel(m.band)}`}
                    </Text>
                  </View>
                ))}
              </Group>
            </Section>
          ) : null}
          <Help>
            {same
              ? `This matches your setting of ${commonLabel(current)}. `
              : ''}
            {`An estimate from ${asked.length} questions. Reading a text is easier than answering a question, so choose more if texts feel too simple. You can take this again any time.`}
          </Help>
        </SheetScroll>
      </Screen>
    );
  }

  if (!item) return null;
  const isAdded = added.includes(item.word);
  return (
    <Screen
      title="Vocabulary check"
      largeTitle={false}
      footer={(
        <PickFooter
          answered={!!feedback}
          next={asked.length + 1 >= QUESTIONS ? 'See result' : 'Next'}
          onNext={next}
          giveUp={{ label: "I don't know this word", onPress: () => answer('skipped') }}
        >
          {choices.map((choice, i) => (
            <AnswerChoice
              // The word too, so a meaning that comes up again for the next word starts as a new choice.
              key={`${item.word}:${choice}`}
              state={answerStateOf(!!feedback, choice === item.meaning, feedback?.picked === choice)}
              label={choice}
              lead={<ChoiceLetter letter={'ABCD'[i]} />}
              onPress={() => answer(choice === item.meaning ? 'right' : 'wrong', choice)}
            />
          ))}
        </PickFooter>
      )}
    >
      <View ref={header.ref} onLayout={header.onLayout} style={{ flex: 1, ...header.hold, paddingTop: header.top }}>
        <PracticeCard
          questionKey={item.word}
          cardKey={item.word}
          swipe={false}
          motion={motion}
          onMark={() => {}}
          onPlay={() => onPlayWord(item.word, language, item.reading)}
          speech={LANGUAGES[language].speech}
          waiting={QUESTIONS - asked.length - 1}
          progress={(
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
              <Text accessibilityLabel={`Question ${asked.length + 1} of ${QUESTIONS}`} style={{ ...type.subhead, fontWeight: '600', color: c.text, fontVariant: ['tabular-nums'] }}>{`${asked.length + 1} of ${QUESTIONS}`}</Text>
              <ProgressBar value={asked.length / QUESTIONS} label="Progress through this check" style={{ flex: 1 }} />
              <Text style={{ ...type.subhead, fontWeight: '600', color: c.text }}>{name}</Text>
            </View>
          )}
          front={(
            <View style={{ alignItems: 'center', gap: space.s }}>
              <Text style={{ ...type.headline, color: paper.textSecondary, textAlign: 'center' }}>What does this mean?</Text>
              <Text selectable accessibilityLanguage={LANGUAGES[language].speech} style={{ ...type.cardFront, fontWeight: '700', color: paper.text, textAlign: 'center' }}>{item.word}</Text>
            </View>
          )}
          // After a miss, what it means and the way to add it: about the word, so on its card rather than on a choice.
          back={feedback && feedback.reply !== 'right' ? (
            <View style={{ alignItems: 'center', gap: space.m }}>
              <Text style={{ ...type.title, color: paper.text, textAlign: 'center' }}>{item.meaning}</Text>
              {mining ? <TextButton label={isAdded ? 'Added to deck' : 'Add to deck'} icon={isAdded ? 'checkmark' : 'plus'} disabled={isAdded} onPress={() => void add(item)} /> : null}
            </View>
          ) : undefined}
        />
      </View>
    </Screen>
  );
}

/** A choice's letter, in a small square before it. */
function ChoiceLetter({ letter }: { letter: string }) {
  const c = useTheme();
  return (
    <View style={{ minWidth: 28, minHeight: 28, borderRadius: radius.s, ...smooth, alignItems: 'center', justifyContent: 'center', backgroundColor: c.fill }}>
      <Text style={{ ...type.subhead, fontWeight: '700', color: c.text }}>{letter}</Text>
    </View>
  );
}
