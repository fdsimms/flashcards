import { Stack } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import type { NoteStore } from '../../anki/noteService';
import { cramLanguageOf, cramNotes, hasTalkLines, withRequest, type CramPhrase } from '../../core/cram';
import { framePhrases, hasFrames } from '../../core/cramFrames';
import { addPhrases, phrasesNotAddedText } from '../../core/cramPhrases';
import { planFinishLabel, planOffer, type NewWord } from '../../core/cramPlan';
import { cramWordsRequest, suggestedWords, wordsToLeaveOut, type SuggestedWord } from '../../core/cramWords';
import { failureText, Refusal } from '../../core/failure';
import { ghostWords } from '../../core/ghost';
import type { LessonWordCandidate } from '../../core/lessonWords';
import { LANGUAGE_SETTING } from '../../core/serverCopy';
import type { Api, Language } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { loadParticle } from '../speakerPref';
import type { Particle } from '../../reader/lessons';
import { Ghost } from '../Ghost';
import { haptic } from '../haptics';
import { Button, CheckboxRow, ErrorNote, Group, Help, PageTitle, Screen, SectionTitle, Tag, TextButton } from '../kit';
import { SheetScroll, sheetFooter } from '../SheetScroll';
import { space, usePaper } from '../theme';
import { capCramCards, cramsNow, saveCram, setCramTag, useCollection, useCrams } from '../useCrams';
import { WorkingLine } from '../WorkingMark';
import { PlanSteps } from './CramBits';
import { setThemeState, useThemeState } from './themeStore';

/** Fewer words than this from the talking points, and Claude is asked for more as the step opens. */
const ASK_BELOW = 4;
/** How long the words are, about, that are drawn while the notes are read. */
const SAMPLE_LENGTHS = [8, 12, 6, 14, 9, 7];

type Queue = (language: Language, entries: { entry: string; meaning: string }[]) => Promise<'queued' | 'held' | undefined>;

/**
 * Planning a new cram, step 2 of 2: words and phrases. What the talking points just kept bring
 * (`planned`: their words from the deck, and the words they need that the deck lacks), words Claude
 * suggests for what the cram is for when the talking points brought few (asked as the step opens),
 * and sentences from the language's frames with the cram's words in the slot (`framePhrases`, no Claude
 * call). Everything is checked to start except a suggested word the deck lacks. Finishing tags the
 * deck's words into the cram, sends the new ones to the note queue (saving each note is the approval),
 * and keeps the sentences as phrases; Skip adds nothing. A cram with talking points is practiced by its
 * lines, which bring their own words (the page tags the ones not known yet, `lineWordsToTag`), so it is
 * offered only the new words its lines need and the sentences, unchecked, with nothing asked of Claude:
 * a word no line uses would only be listed as Not in any line. With `framesOnly` (the words list's Sentences
 * from frames) it offers only the sentences, for the words the cram has now. Nothing is graded here.
 */
export function CramPlanWords({ repo, api, cramId, queue, onDone, onMore, framesOnly = false }: {
  repo: NoteStore;
  api: Api | null;
  cramId: string;
  queue: Queue;
  /** Back to the cram's page. */
  onDone: () => void;
  /** Suggest more: the cram's Suggest screen. */
  onMore: () => void;
  framesOnly?: boolean;
}) {
  const { crams, loaded } = useCrams(repo);
  const collection = useCollection(repo);
  const { planned } = useThemeState();
  const cram = crams.find((x) => x.id === cramId);
  const language = cram && collection.loaded ? cramLanguageOf(cram, collection.notes) : undefined;
  const byLine = !!cram && hasTalkLines(cram);
  const inCram = useMemo(() => (cram ? cramNotes(cram, collection.notes) : []), [cram, collection.notes]);
  // Taken once, as the step opens, and the store cleared: leaving any way (Finish, Skip, Back) spends it, so a later visit doesn't offer the same words again.
  const [mine] = useState(() => (planned?.cramId === cramId && !framesOnly ? planned : undefined));
  useEffect(() => { if (!framesOnly) setThemeState({ planned: undefined }); }, [framesOnly]);
  const offer = useMemo(
    () => (cram && language && mine ? planOffer(mine.words, mine.newWords, cram, inCram, collection.notes, language) : { words: [], newWords: [] as NewWord[] }),
    [cram, language, mine, inCram, collection.notes],
  );
  const [found, setFound] = useState<LessonWordCandidate[]>([]);
  const [asking, setAsking] = useState(false);
  const [particle, setParticle] = useState<Particle>();
  const [checked, setChecked] = useState<ReadonlySet<string>>(new Set());
  const [adding, setAdding] = useState(false);
  const [problem, setProblem] = useState<string>();
  useEffect(() => { void loadParticle().then(setParticle); }, []);

  const suggested = useMemo(
    () => (cram && language ? suggestedWords(found, collection.notes, cram, inCram, language) : []),
    [found, collection.notes, cram, inCram, language],
  ).filter((s) => !offer.words.some((w) => w.noteId === s.note?.id) && !offer.newWords.some((w) => w.word === s.candidate.text));
  // The frames take the cram's words and the deck's words offered here, checked or not: a sentence is practice either way.
  const frameNotes = useMemo(() => {
    const ids = new Set([...offer.words.map((w) => w.noteId), ...suggested.flatMap((s) => (s.note ? [s.note.id] : []))]);
    return [...inCram, ...collection.notes.filter((n) => ids.has(n.id))];
  }, [inCram, offer.words, suggested, collection.notes]);
  const frames = useMemo(
    () => (language && particle && cram ? framePhrases(language, frameNotes, particle, cram.phrases ?? []) : []),
    [language, particle, cram, frameNotes],
  );

  // Ask Claude once, as the step opens, when the talking points brought few words.
  const asked = useRef(false);
  useEffect(() => {
    if (framesOnly || byLine || asked.current || !loaded || !collection.loaded || !cram || !language || !api || offer.words.length >= ASK_BELOW) return;
    asked.current = true;
    const forLanguage = language;
    setAsking(true);
    api.cramWords(cramWordsRequest(forLanguage, cram, '', wordsToLeaveOut(cram, inCram, [])))
      .then((words) => setFound(words))
      .catch((e) => setProblem(failureText(e, { what: "Couldn't get word ideas.", next: 'Add words from the cram\'s page.' })))
      .finally(() => setAsking(false));
  }, [loaded, collection.loaded, cram, language, api, offer.words.length, inCram, framesOnly, byLine]);

  // Everything is checked as it's first offered, but a suggested word that would need a new card, and
  // a sentence for a cram practiced by its lines, where each one is another line to practice.
  const offeredKeys = [
    ...(byLine ? [] : offer.words.map((w) => `w:${w.noteId}`)),
    ...offer.newWords.map((w) => `n:${w.word}`),
    ...suggested.filter((s) => s.note).map((s) => `s:${s.candidate.text}`),
    ...(byLine ? [] : frames.map((f) => `f:${f.text}`)),
  ];
  const seen = useRef(new Set<string>());
  const fresh = offeredKeys.filter((k) => !seen.current.has(k));
  useEffect(() => {
    if (!fresh.length) return;
    for (const k of fresh) seen.current.add(k);
    setChecked((prev) => new Set([...prev, ...fresh]));
  }, [fresh.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (key: string) => {
    haptic.select();
    setChecked((prev) => { const next = new Set(prev); if (!next.delete(key)) next.add(key); return next; });
  };
  const on = (key: string) => checked.has(key);
  const pickedWords = byLine ? [] : offer.words.filter((w) => on(`w:${w.noteId}`));
  const pickedNew: NewWord[] = [...offer.newWords.filter((w) => on(`n:${w.word}`)), ...suggested.filter((s) => !s.note && on(`s:${s.candidate.text}`)).map((s) => ({ word: s.candidate.text, english: s.candidate.english }))];
  const pickedSuggested = suggested.filter((s) => s.note && on(`s:${s.candidate.text}`));
  const pickedFrames: CramPhrase[] = frames.filter((f) => on(`f:${f.text}`));
  const count = pickedWords.length + pickedNew.length + pickedSuggested.length + pickedFrames.length;

  // A ref as well as the state: two taps in one frame both see `adding` false and would add everything twice.
  const addingNow = useRef(false);
  // `then` is where to go once the checked ones are added: back to the page, or Suggest more.
  const finish = async (then: () => void = onDone) => {
    if (!cram || !language || addingNow.current) return;
    if (!count) { done(then); return; }
    addingNow.current = true;
    setAdding(true);
    setProblem(undefined);
    haptic.tap();
    try {
      const ids = [...pickedWords.map((w) => w.noteId), ...pickedSuggested.flatMap((s) => (s.note ? [s.note.id] : []))];
      if (ids.length) await setCramTag(repo, cram, ids, true);
      if (pickedNew.length) {
        const sent = await queue(language, pickedNew.map((w) => ({ entry: w.word, meaning: w.english })));
        if (!sent) throw new Refusal(`No ${LANGUAGES[language].name} deck is chosen for new cards. Choose one in ${LANGUAGE_SETTING}.`);
        const now = cramsNow().find((x) => x.id === cramId);
        if (now) await saveCram(repo, pickedNew.reduce((next, w) => withRequest(next, { text: w.word, english: w.english }), now));
      }
      if (pickedFrames.length) {
        // The cram as it is now, so a request saved just above isn't lost.
        const now = cramsNow().find((x) => x.id === cramId);
        if (now) {
          const result = addPhrases(now, pickedFrames);
          await saveCram(repo, result.cram);
          const note = phrasesNotAddedText(result);
          if (note) { setProblem(note); return; }
        }
      }
      capCramCards(repo).catch(() => undefined);
      haptic.success();
      done(then);
    } catch (e) {
      setProblem(failureText(e, { what: "Couldn't add everything.", next: 'What was added stays. Try again for the rest.' }));
    } finally {
      addingNow.current = false;
      setAdding(false);
    }
  };
  const done = (then: () => void = onDone) => then();

  const c = usePaper();
  // A word the deck lacks gets a "New" tag after its text (the New count's blue), so it reads as a card that will be made.
  const row = (key: string, label: string, detail: string | undefined, i: number, isNew = false) => (
    <CheckboxRow
      key={key} first={i === 0} label={label} detail={detail} checked={on(key)} onPress={() => toggle(key)} disabled={adding}
      trailing={isNew ? <Tag text="New" color={c.countNew} fill={c.countNewFill} /> : undefined}
      accessibilityLabel={isNew ? `${label}, ${detail ? `${detail}, ` : ''}new card` : undefined}
    />
  );
  const fromTitle = mine?.titles.length ? `From ${mine.titles.join(', ')}` : 'From your talking points';
  const shownWords = byLine ? [] : offer.words;
  const fromCount = shownWords.length + offer.newWords.length;
  const nothing = loaded && collection.loaded && !asking && !fromCount && !suggested.length && !frames.length;
  return (
    <Screen
      title={framesOnly ? 'Sentences from frames' : 'Plan'}
      largeTitle={false}
      {...sheetFooter(c, framesOnly && !count ? null : <Button label={framesOnly ? `Add ${count}` : planFinishLabel(count)} busy={adding} disabled={!cram || !language} onPress={() => { void finish(); }} />)}
      toolbar={framesOnly ? undefined : (
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Button accessibilityLabel="Skip, add nothing" onPress={() => { haptic.tap(); done(); }}>Skip</Stack.Toolbar.Button>
        </Stack.Toolbar>
      )}
    >
      <SheetScroll
        top={framesOnly ? undefined : (
          <View style={{ gap: space.m }}>
            <PlanSteps step={2} of={2} />
            <PageTitle>Words and phrases</PageTitle>
          </View>
        )}
      >
        {cram && collection.loaded && !language ? <Help>Choose the cram's language first (Edit, on its page).</Help> : null}
        {!loaded || !collection.loaded ? (
          <Ghost style={{ gap: space.l }}>
            <SectionTitle unread>{fromTitle}</SectionTitle>
            <Group>
              {SAMPLE_LENGTHS.map((length, i) => <CheckboxRow key={i} first={i === 0} label={ghostWords(length, cram?.language)} detail={ghostWords(length + 8)} checked={false} onPress={() => undefined} />)}
            </Group>
          </Ghost>
        ) : null}
        {fromCount ? (
          <>
            <SectionTitle>{byLine ? `New words in your lines (${fromCount})` : `${fromTitle} (${fromCount})`}</SectionTitle>
            <Group>
              {shownWords.map((w, i) => row(`w:${w.noteId}`, w.text, w.english, i))}
              {offer.newWords.map((w, i) => row(`n:${w.word}`, w.word, w.english, shownWords.length + i, true))}
            </Group>
            {byLine ? <Help>Your deck doesn't have these yet. A checked one is written as a new card.</Help> : null}
          </>
        ) : null}
        {asking ? <WorkingLine text="Thinking of words" /> : null}
        {suggested.length ? (
          <>
            <SectionTitle>{`Suggested (${suggested.length})`}</SectionTitle>
            <Group>{suggested.map((s: SuggestedWord, i) => row(`s:${s.candidate.text}`, s.candidate.text, [s.candidate.reading, s.candidate.english].filter(Boolean).join('\n'), i, !s.note))}</Group>
          </>
        ) : null}
        {frames.length ? (
          <>
            <SectionTitle>{`Sentences from frames (${frames.length})`}</SectionTitle>
            <Group>{frames.map((f, i) => row(`f:${f.text}`, f.text, [f.reading, f.english].filter(Boolean).join('\n'), i))}</Group>
            <Help>Your sentence frames, with this cram's words in the slot. Practiced and checked off like phrases.</Help>
          </>
        ) : language && hasFrames(language) && !asking && fromCount + suggested.length ? (
          <Help>Sentence frames show here once the cram has words with a category, like a place or a food.</Help>
        ) : null}
        {byLine && !framesOnly && collection.loaded ? <Help>The words your lines use come into the cram by themselves: the ones you don't know well yet get a review before the day.</Help> : null}
        {nothing && !byLine ? <Help>{framesOnly ? "No frame takes this cram's words yet. A frame takes a word with a category, like a place or a food, and offers one sentence for each frame." : "Nothing to add yet. Add words from the cram's page, or suggest some below."}</Help> : null}
        {api && language && !framesOnly && !byLine ? <TextButton icon="sparkles" label={count ? `Add ${count}, then suggest more` : 'Suggest more'} busy={adding} onPress={() => { void finish(onMore); }} style={{ alignSelf: 'center' }} /> : null}
        {problem ? <ErrorNote message={problem} /> : null}
      </SheetScroll>
    </Screen>
  );
}
