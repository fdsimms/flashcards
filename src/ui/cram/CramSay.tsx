import { Stack } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { cramLanguageOf, themeTopic, withThemes } from '../../core/cram';
import { frameLines } from '../../core/cramFrames';
import { answersFromTurns, canAskMore, freeTitle, hasAnswer, questionRequest, saidFromText, saidFromTurns, SAY_SAID_MAX, SAY_TURN_CHARS, type SayTurn } from '../../core/cramSay';
import { talkOf, themeDeckWords, themesRequest, themeWords, type ThemeWord } from '../../core/cramThemes';
import { failureText } from '../../core/failure';
import type { NoteStore } from '../../anki/noteService';
import type { Api, CramTheme } from '../../reader/api';
import { loadParticle } from '../speakerPref';
import { LANGUAGES } from '../../reader/languages';
import { Form, Real } from '../Ghost';
import { haptic } from '../haptics';
import { Button, Card, ErrorNote, Field, Group, Help, Icon, NavRow, PageTitle, Screen, Segments, Tappable, Text, TextButton } from '../kit';
import { SheetScroll, sheetFooter } from '../SheetScroll';
import { footerGap, MIN_TAP, radius, smooth, space, type, usePaper, useTheme } from '../theme';
import { SpeakButton } from '../SpeakButton';
import { cramsNow, saveCram, useCollection, useCrams } from '../useCrams';
import { useKeyboardScroll } from '../useKeyboardScroll';
import { useSpokenAnswer } from '../useSpokenAnswer';
import { CramSaid, PlanSteps } from './CramBits';
import { TalkBody } from './CramTalk';
import { setThemeState } from './themeStore';
import { useTalkSize } from './talkSize';
import { WorkingLine } from '../WorkingMark';

type Stage = 'write' | 'ask' | 'result';

/** The talking point written from what was said, with the words it uses, what it was written from, and what of it the cram keeps as what really happened (`Cram.facts`). */
interface Written { theme: CramTheme; words: ThemeWord[]; said: string; facts: string; stretch: boolean }

/**
 * Planning a new cram, step 1 of 2: what you want to talk about. You say it in English, written all
 * at once (dictated if you like) or answering Claude's questions one at a time, and "Write my talking
 * points" has Read & Listen write your talking point from it alone (`themesRequest`'s `said`): what
 * you'll say, what the other person may ask with your answer, and what you could ask them, built from your
 * words and your sentence frames. Keep these saves it on the cram with what you said (`Cram.facts`),
 * and hands its words to the words step (`planned`). Left blank, the button gets ideas instead
 * (`onIdeas`). Also opened from a cram's page (Plan more), where it adds another talking point.
 * Nothing is added to the deck or graded here.
 */
export function CramSay({ repo, api, cramId, onIdeas, onNext, onSkip }: {
  repo: NoteStore;
  api: Api;
  cramId: string;
  /** Nothing typed: the ideas to choose from. */
  onIdeas: () => void;
  /** The talking point is kept: on to the words. */
  onNext: () => void;
  onSkip: () => void;
}) {
  const c = usePaper();
  const table = useTheme();
  const { crams, loaded: cramsLoaded } = useCrams(repo);
  const collection = useCollection(repo);
  const cram = crams.find((x) => x.id === cramId);
  const topic = cram ? themeTopic(cram) : '';
  const language = cram && collection.loaded ? cramLanguageOf(cram, collection.notes) : undefined;
  const words = useMemo(
    () => (collection.loaded && language ? themeWords({ notes: collection.notes, cards: collection.cards, language, crams, now: new Date(), cram }) : []),
    [collection.loaded, collection.notes, collection.cards, language, crams], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const [size] = useTalkSize();
  const [stage, setStage] = useState<Stage>('write');
  const [turns, setTurns] = useState<SayTurn[]>([]);
  const [draft, setDraft] = useState('');
  const [working, setWorking] = useState<'question' | 'talk'>();
  const [problem, setProblem] = useState<{ message: string; retry: () => void }>();
  const [written, setWritten] = useState<Written>();
  const [saving, setSaving] = useState(false);
  // Which ask is the latest: an answer for one asked before a newer one (Stretch tapped meanwhile) isn't shown.
  const latest = useRef(0);
  // What the draft held when listening began: what's heard is added after it.
  const before = useRef('');
  const spoken = useSpokenAnswer(LANGUAGES.en.speech, {
    onBeforeListen: () => { before.current = draft.trim(); },
    onHeard: (text) => setDraft([before.current, text].filter(Boolean).join(' ').slice(0, stage === 'write' ? SAY_SAID_MAX : SAY_TURN_CHARS)),
  });
  // What was said before starts the box only while the cram has no talking point yet (coming back to this
  // step): Plan more is for something else, and a full box would hide Get ideas.
  const filled = useRef(false);
  useEffect(() => {
    if (filled.current || !cram) return;
    filled.current = true;
    if (cram.facts && !cram.themes?.length) setDraft(cram.facts.slice(0, SAY_SAID_MAX));
  }, [cram]);

  const ready = !!cram && !!language && cramsLoaded && collection.loaded && words.length > 0;
  // The first step is the same whatever the cram's words are, so it's there while they're read.
  const loading = !cram || !cramsLoaded || !collection.loaded;
  const first = (ready || loading) && stage === 'write';
  // Talking points are built from words already studied, and the server needs at least one.
  const stuck = cram && collection.loaded && !language ? "Choose the cram's language first (Edit, on its page)."
    : language && collection.loaded && !words.length ? `Needs ${LANGUAGES[language].name} words you've studied at least once. Skip to pick words for now.` : undefined;

  const fail = (what: string, retry: () => void) => (e: unknown) => setProblem({ message: failureText(e, { what, next: 'Try again.' }), retry });

  const askQuestion = useCallback(async (from: SayTurn[]) => {
    if (!language || working) return;
    setWorking('question');
    setProblem(undefined);
    try {
      const question = await api.cramSayAsk(questionRequest(language, topic, from));
      setTurns([...from, { asker: 'claude', text: question }]);
    } catch (e) {
      fail("Couldn't get a question.", () => { void askQuestion(from); })(e);
    } finally {
      setWorking(undefined);
    }
  }, [api, language, topic, working]); // eslint-disable-line react-hooks/exhaustive-deps

  const startAsk = () => {
    haptic.tap();
    spoken.stop();
    setStage('ask');
    if (!turns.length) void askQuestion([]);
  };

  const send = () => {
    const text = draft.replace(/\s+/g, ' ').trim();
    if (!text || working) return;
    haptic.tap();
    spoken.stop();
    const next: SayTurn[] = [...turns, { asker: 'you', text }];
    setTurns(next);
    setDraft('');
    if (canAskMore(next)) void askQuestion(next);
  };

  const write = async (said: string, stretch: boolean, facts: string) => {
    if (!language || !cram || !said) return;
    haptic.tap();
    spoken.stop();
    const ticket = ++latest.current;
    const forLanguage = language;
    setWorking('talk');
    setProblem(undefined);
    try {
      const particle = await loadParticle();
      const answer = await api.cramThemes(themesRequest(forLanguage, words, { weak: [], avoid: [], stretch, topic, register: cram.register, particle, said, frames: frameLines(forLanguage) }));
      if (ticket !== latest.current) return;
      const theme = answer.themes[0];
      if (!theme) { setProblem({ message: "Couldn't write your talking points. Claude had nothing to write from that. Try again.", retry: () => { void write(said, stretch, facts); } }); return; }
      setWritten({ theme, words: themeDeckWords(theme, words, collection.notes, forLanguage), said, facts, stretch });
      setStage('result');
    } catch (e) {
      if (ticket === latest.current) fail("Couldn't write your talking points.", () => { void write(said, stretch, facts); })(e);
    } finally {
      if (ticket === latest.current) setWorking(undefined);
    }
  };

  const keep = async () => {
    if (!written || saving) return;
    haptic.tap();
    setSaving(true);
    setProblem(undefined);
    try {
      // The cram as it is now, so a change saved meanwhile (a word asked for elsewhere) isn't lost.
      const now = cramsNow().find((x) => x.id === cramId);
      if (!now) return;
      // A title the cram already has gets a number, so keeping this doesn't replace that talking point (`withThemes` replaces by title).
      const talk = { ...talkOf(written.theme), title: freeTitle(written.theme.title, (now.themes ?? []).map((t) => t.title)) };
      // What was said joins what the cram already keeps, within what it keeps.
      const facts = [now.themes?.length ? now.facts : '', written.facts].filter(Boolean).join('\n').slice(-SAY_SAID_MAX);
      await saveCram(repo, { ...withThemes(now, [talk]), facts });
      setThemeState({ planned: { cramId, titles: [written.theme.title], words: written.words, newWords: written.theme.new_words } });
      haptic.success();
      onNext();
    } catch (e) {
      fail("Couldn't keep your talking points.", () => { void keep(); })(e);
    } finally {
      setSaving(false);
    }
  };

  const { scrollProps, bottomPadding } = useKeyboardScroll();
  const said = stage === 'ask' ? saidFromTurns(turns) : saidFromText(draft);
  // What the cram keeps of it: the answers alone from a chat, not the questions around them.
  const factsOf = stage === 'ask' ? answersFromTurns(turns) : said;
  const writing = working === 'talk';
  const footer = ((): React.ReactNode => {
    if (!ready && !loading) return undefined;
    if (stage === 'result') return <Button label="Keep these" busy={saving} onPress={() => { void keep(); }} />;
    if (stage === 'ask') {
      return hasAnswer(turns)
        ? <Button label="Write my talking points" busy={writing} busyLabel="Writing your talking points" variant={canAskMore(turns) || working === 'question' ? 'secondary' : 'primary'} onPress={() => { void write(said, false, factsOf); }} />
        : undefined;
    }
    return said
      ? <Button label="Write my talking points" busy={writing} busyLabel="Writing your talking points" onPress={() => { void write(said, false, factsOf); }} />
      : (
        <>
          <Button label="Get ideas" onPress={() => { haptic.tap(); onIdeas(); }} />
          <Help>Nothing in mind? Claude suggests things to talk about from your words.</Help>
        </>
      );
  })();

  return (
    <Screen
      title="Plan"
      largeTitle={false}
      {...sheetFooter(c, footer ? <Form loading={loading} gap={footerGap(table)} quiet>{footer}</Form> : undefined)}
      toolbar={(
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Button accessibilityLabel="Skip to words" onPress={() => { haptic.tap(); spoken.stop(); onSkip(); }}>Skip</Stack.Toolbar.Button>
        </Stack.Toolbar>
      )}
    >
      <SheetScroll
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        keyboard={bottomPadding}
        {...scrollProps}
        top={(
          <View style={{ gap: space.m }}>
            <PlanSteps step={1} of={2} />
            {stuck ? <Help>{stuck}</Help> : null}
            {first || (ready && stage !== 'result') ? (
              <Form loading={loading} gap={space.m} quiet>
                <PageTitle>What do you want to talk about?</PageTitle>
                <CramSaid known={!!cram}><Help>{topic ? `Say it in English, about "${topic}". Your talking points are written from it, so they say what you'd really say.` : "Say it in English. Your talking points are written from it, so they say what you'd really say."}</Help></CramSaid>
              </Form>
            ) : null}
            {ready && stage === 'result' && written && cram ? (
              <>
                <PageTitle>{written.theme.title}</PageTitle>
                <Help>Your talking points, from what you said. Tap a line to hear it.</Help>
              </>
            ) : null}
          </View>
        )}
      >
        {first && cram?.lastLesson ? (
          // What was picked up last time, to build on: its words the deck has are in this cram, so the lines use them.
          <Card>
            <Text style={{ ...type.overline, color: c.textSecondary }}>From your last lesson</Text>
            {cram.lastLesson.words.length ? <Text selectable style={{ ...type.body, color: c.text }}>{cram.lastLesson.words.join(', ')}</Text> : null}
            {cram.lastLesson.notes ? <Text selectable style={{ ...type.subhead, color: c.textSecondary }}>{cram.lastLesson.notes}</Text> : null}
          </Card>
        ) : null}
        {first ? (
          <Form loading={loading} gap={space.l}>
            <Card>
              <Field label="What happened, or what you'd want to say" value={draft} onChangeText={(t) => setDraft(t.slice(0, SAY_SAID_MAX))} placeholder="e.g. Went to Chiang Mai with my sister. Ate khao soi every day." multiline style={{ minHeight: 120 }} />
              <View style={{ alignItems: 'flex-end' }}><SpeakButton spoken={spoken} label="Dictate" size="small" /></View>
            </Card>
            <Real><Group>
              <NavRow first icon={{ name: 'bubble.left.and.bubble.right' }} label="Have Claude ask me instead" detail="A few questions, one at a time." onPress={startAsk} />
            </Group></Real>
          </Form>
        ) : null}
        {ready && stage === 'ask' ? (
          <>
            <Chat turns={turns} draft={draft} onDraft={setDraft} onSend={send} asking={working === 'question'} spoken={spoken} />
            <TextButton label="Type it all instead" onPress={() => { haptic.tap(); spoken.stop(); setDraft(saidFromTurns(turns).slice(0, SAY_SAID_MAX)); setStage('write'); }} style={{ alignSelf: 'center' }} />
          </>
        ) : null}
        {ready && stage === 'result' && written && cram ? (
          <>
            <Segments<'comfortable' | 'stretch'>
              options={[{ value: 'comfortable', label: 'Comfortable' }, { value: 'stretch', label: 'Stretch' }]}
              value={written.stretch ? 'stretch' : 'comfortable'}
              onChange={(v) => { void write(written.said, v === 'stretch', written.facts); }}
            />
            {writing ? <WorkingLine text="Writing your talking points" /> : (
              <Card style={{ gap: space.s }}>
                <TalkBody repo={repo} talk={talkOf(written.theme)} language={language} size={size} />
              </Card>
            )}
            <TextButton label="Change what I said" onPress={() => { haptic.tap(); setDraft(written.facts.slice(0, SAY_SAID_MAX)); setStage('write'); }} style={{ alignSelf: 'center' }} />
          </>
        ) : null}
        {problem ? <ErrorNote message={problem.message} onRetry={problem.retry} /> : null}
      </SheetScroll>
    </Screen>
  );
}

/** The chat: Claude's questions on the left, your answers on the right, then a box for the next answer. */
function Chat({ turns, draft, onDraft, onSend, asking, spoken }: {
  turns: SayTurn[];
  draft: string;
  onDraft: (text: string) => void;
  onSend: () => void;
  asking: boolean;
  spoken: ReturnType<typeof useSpokenAnswer>;
}) {
  const c = useTheme();
  const waiting = turns[turns.length - 1]?.asker === 'you' && !asking && !canAskMore(turns);
  const ready = turns[turns.length - 1]?.asker === 'claude';
  return (
    <>
      <Help>Answer in English, as loosely as you like.</Help>
      <View style={{ gap: space.s }}>
        {turns.map((t, i) => (
          <View key={i} style={{ maxWidth: '85%', alignSelf: t.asker === 'claude' ? 'flex-start' : 'flex-end', borderRadius: radius.l, ...smooth, paddingVertical: space.s + 1, paddingHorizontal: space.m, backgroundColor: t.asker === 'claude' ? c.surface : c.accentFill, borderWidth: t.asker === 'claude' ? 1 : 0, borderColor: c.border }}>
            <Text style={{ ...type.callout, color: c.text }}>{t.text}</Text>
          </View>
        ))}
        {asking ? <WorkingLine text="Thinking of a question" /> : null}
      </View>
      {ready ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.s }}>
          <View style={{ flex: 1 }}>
            <Field label="Your answer" value={draft} onChangeText={(t) => onDraft(t.slice(0, SAY_TURN_CHARS))} placeholder="Answer" multiline onSubmitEditing={onSend} />
          </View>
          <SpeakButton spoken={spoken} label="Dictate" size="small" />
          <Tappable
            onPress={onSend}
            disabled={!draft.trim()}
            accessibilityRole="button"
            accessibilityLabel="Send"
            restOpacity={draft.trim() ? 1 : 0.45}
            style={{ width: MIN_TAP, height: MIN_TAP, borderRadius: radius.pill, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="arrow.up" size={18} color={c.onAccent} weight="bold" />
          </Tappable>
        </View>
      ) : null}
      {waiting ? <Help>That's all the questions. Write your talking points below.</Help> : null}
    </>
  );
}
