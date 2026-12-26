import { useFocusEffect } from 'expo-router';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import {
  drillPrompts, headword, PATTERN_PROMPT_LIMITS, practicedGroups, practicedGroupsLine, practiceGroups,
  type DrillRequest, type PracticeRecord,
} from '../core/forms';
import { failureText } from '../core/failure';
import { ghostWords, nothing } from '../core/ghost';
import type { Card as StoredCard, Note } from '../core/types';
import type { Repo } from '../db/repo';
import type { Api } from '../reader/api';
import { practicingPoints } from '../reader/grammar';
import { taughtName } from '../tools/formAsk';
import { chosenForms, formSets, type FormSection, type FormSet, type GroupLessonAt } from '../tools/formSets';
import { languageOfDeck } from '../tools/skills';
import { Form, Ghost, Unread } from './Ghost';
import { Button, Chip, EmptyState, ErrorNote, Help, Loading, Screen, SECTION_GAP, SectionTitle, Segments, Text, TextButton } from './kit';
import { SheetScroll, sheetFooter } from './SheetScroll';
import { readable, space, type, usePaper } from './theme';

type Answering = 'pick' | 'type' | 'sentence';

/** How many studied words the screen names before "and N more". */
const NAMED_WORDS = 7;

/** Kinds of form and of verb as many as most decks have, for the chips while the words are read. */
const SAMPLE_GROUPS = [7, 9, 10, 12, 8, 11].map((n) => ghostWords(n));
const SAMPLE_SECTION: FormSection = { title: ghostWords(20), asks: true, sets: [9, 10, 8, 12].map((n) => ({ id: ghostWords(n), name: ghostWords(n), on: false })) };

/** With more sets than this, one button turns them all off, so practicing only one kind takes two taps. */
const MANY_SETS = 4;

/**
 * Practicing forms across a deck: some kinds of form, and under each the kinds of verb or word to ask (`formSets`),
 * with words already studied, so the practice is about the forms rather than new words. Chips rather than a row for each
 * kind with its verbs and a count (the owner's choice from a mock, 26 December 2026). `onStart` opens the drill
 * (`FormsDrill`) for the choices made, and `onLesson` a kind of verb's lesson, where it hasn't been had.
 * It starts with the kinds of form of grammar practiced in Read & Listen (`readerApi`, null while it's off), and says
 * so, or, opened from a grammar point's page, with that point's (`startGroups`).
 */
export function FormsPractice({ repo, readerApi, deck, startGroups, onStart, onLesson }: {
  repo: Repo;
  readerApi: Api | null;
  deck: string;
  startGroups?: string[];
  onStart: (request: DrillRequest) => void;
  onLesson: (lesson: GroupLessonAt) => void;
}) {
  const c = usePaper();
  const [groups, setGroups] = useState<string[]>([]);
  // The sets tapped on or off; the rest are as `FormSet.on` says, so one is on by itself once its lesson is done.
  const [tapped, setTapped] = useState<Readonly<Record<string, boolean>>>({});
  const [answering, setAnswering] = useState<Answering>('pick');
  const [limit, setLimit] = useState<number>(PATTERN_PROMPT_LIMITS[0]);
  const [data, setData] = useState<{ notes: Note[]; cards: StoredCard[]; practice: PracticeRecord[]; done: readonly string[]; dayStartsAtHour: number }>();
  // The kinds of form chosen for being practiced in Read & Listen, and why; the reason shows only while they're still the selection.
  const [preselected, setPreselected] = useState<{ groups: string[]; line: string }>();
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loads, setLoads] = useState(0);

  const begun = useRef(false);
  // On each return too: a lesson or a drill it opened changes what has been taught.
  useFocusEffect(useCallback(() => {
    let live = true;
    setLoadError(null);
    (async () => {
      const [notes, cards, mode, practice, done, practicing, { dayStartsAtHour }] = await Promise.all([
        repo.listNotes(), repo.listCards(), repo.formsAnswerMode(), repo.listPractice(), repo.formTablesDone(), begun.current ? new Set<string>() : practicingPoints(readerApi), repo.collectionSettings(),
      ]);
      if (!live) return;
      const read = { notes, cards, practice, done, dayStartsAtHour };
      setData(read);
      if (begun.current) return;
      begun.current = true;
      const { words } = formSets(deck, read);
      const all = practiceGroups(words);
      const practiced = practicedGroups(words, practicing);
      const line = practicedGroupsLine(practiced.points);
      setAnswering(mode);
      const asked = startGroups ? all.filter((g) => startGroups.some((s) => s.toLocaleLowerCase() === g.toLocaleLowerCase())) : [];
      setGroups(asked.length ? asked : practiced.groups.length ? practiced.groups : all.slice(0, 1));
      if (!asked.length) setPreselected(line ? { groups: practiced.groups, line } : undefined);
    })().catch((e) => { if (live) setLoadError(failureText(e, { what: "Couldn't load this deck's words.", next: 'Try again.' })); });
    return () => { live = false; };
  }, [repo, deck, loads])); // eslint-disable-line react-hooks/exhaustive-deps

  const loading = !data && !loadError;
  const language = useMemo(() => languageOfDeck(deck)?.language, [deck]);
  const sets = useMemo(() => (data ? formSets(deck, data) : undefined), [data, deck]);
  const words = sets?.words;
  const kinds = useMemo(() => (words ? practiceGroups(words) : SAMPLE_GROUPS), [words]);
  const picked = useMemo(() => kinds.filter((g) => groups.includes(g)), [kinds, groups]);
  const sections = useMemo(() => (sets ? picked.flatMap((g) => sets.sections(g)) : [SAMPLE_SECTION]), [sets, picked]);
  const isOn = useCallback((set: FormSet) => !set.lesson && (tapped[set.id] ?? set.on), [tapped]);
  const chosenSets = useMemo(() => sections.flatMap((s) => s.sets.filter(isOn).map((set) => set.id)), [sections, isOn]);
  const takes = useMemo(() => (sets ? chosenForms(sets, chosenSets) : () => false), [sets, chosenSets]);
  const chosen = useMemo(() => (words ?? []).filter((w) => w.forms.some((f) => takes(w, f))), [words, takes]);
  // What the drill will ask, from the drill's own function, so Start is enabled only when it has prompts
  // ("In a sentence" drops every form without an example sentence, which `chosen` doesn't see).
  const asked = useMemo(
    () => (data && chosen.length ? drillPrompts({ kind: 'pattern', deck, sets: chosenSets, sentence: answering === 'sentence' }, { ...data, takes }).prompts.length : 0),
    [data, chosen, deck, chosenSets, takes, answering],
  );
  const name = deck.split('::').pop() ?? deck;

  const upTo = limit ? Math.min(asked, limit) : asked;
  const start = () => {
    if (answering !== 'sentence') repo.saveFormsAnswerMode(answering);
    onStart({ kind: 'pattern', deck, sets: chosenSets, sentence: answering === 'sentence', limit: limit || undefined });
  };

  return (
    <Screen
      title="Practice forms"
      {...sheetFooter(c, loading ? (
        <Ghost quiet><Button unread label={`Start: up to ${limit} prompts`} onPress={nothing} /></Ghost>
      ) : words?.length ? (
        <Button label={asked ? `Start: up to ${upTo} ${upTo === 1 ? 'prompt' : 'prompts'}` : 'Nothing to practice'} onPress={start} disabled={!asked} />
      ) : null)}
    >
      {!loading && !words?.length ? (
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l }}>
          {!words ? <Loading error={loadError} onRetry={() => setLoads((n) => n + 1)} /> : (
            <EmptyState
              icon="textformat"
              title="No words to practice yet"
              body={`Practice uses words in ${name} that you've already studied and whose notes list their forms: a Forms field with one form per line, like "present · yo: espero", or a Gender, Plural or Classifier field.`}
            />
          )}
        </ScrollView>
      ) : (
        <SheetScroll gap={SECTION_GAP}>
          <Form loading={loading} gap={SECTION_GAP}>
          {loadError ? <ErrorNote message={loadError} onRetry={() => setLoads((n) => n + 1)} /> : null}
          <View style={{ gap: space.s }}>
            <SectionTitle>Forms</SectionTitle>
            <Chips>{kinds.map((g) => <Chip key={g} label={taughtName(language, g)} selected={groups.includes(g)} onPress={() => setGroups((was) => (was.includes(g) ? was.filter((x) => x !== g) : [...was, g]))} />)}</Chips>
            {preselected && sameItems(groups, preselected.groups) ? <Help>{preselected.line}</Help> : null}
          </View>
          {sections.filter((s) => s.asks).map((s) => (
            <SetSection key={s.sets[0].id} section={s} loading={loading} isOn={isOn} onChange={(change) => setTapped((was) => ({ ...was, ...change }))} onLesson={onLesson} />
          ))}
          <View style={{ gap: space.s }}>
            <SectionTitle>Answer by</SectionTitle>
            <Segments<Answering>
              options={[{ value: 'pick', label: 'Pick' }, { value: 'type', label: 'Type' }, { value: 'sentence', label: 'In a sentence' }]}
              value={answering}
              onChange={setAnswering}
            />
            {answering === 'sentence' ? <Help>Asks only the forms that appear in a word's example sentence, typed into the gap.</Help> : null}
            {answering === 'sentence' && chosen.length && !asked ? <Help>None of these words have an example sentence that contains one of these forms. Choose another way to answer.</Help> : null}
          </View>
          <View style={{ gap: space.s }}>
            <SectionTitle>Prompts</SectionTitle>
            <Segments<number>
              options={PATTERN_PROMPT_LIMITS.map((n) => (n ? { value: n, label: String(n), accessibilityLabel: `${n} prompts` } : { value: 0, label: 'No limit', accessibilityLabel: 'No limit on prompts' }))}
              value={limit}
              onChange={setLimit}
            />
          </View>
          <View style={{ gap: space.s }}>
            <Unread>
              <Text accessibilityRole="header" style={{ ...type.sheetTitle, color: c.text }}>
                {loading ? "24 words you've studied" : chosen.length === 1 ? "1 word you've studied" : `${chosen.length} words you've studied`}
              </Text>
            </Unread>
            {loading ? (
              <Unread><Text style={{ ...type.subhead, color: c.textSecondary }}>{ghostWords(68)}</Text></Unread>
            ) : chosen.length ? (
              <Text style={{ ...type.subhead, color: c.textSecondary }}>
                {chosen.slice(0, NAMED_WORDS).map((w) => headword(w.note)).join(', ')}
                {chosen.length > NAMED_WORDS ? `, and ${chosen.length - NAMED_WORDS} more` : ''}
              </Text>
            ) : (
              <Help>{!picked.length ? 'Pick at least one kind of form.' : sections.some((s) => s.sets.some((set) => set.lesson)) ? 'Tap a kind of verb above. One you haven\'t had starts with its lesson.' : 'Pick at least one kind of word to practice.'}</Help>
            )}
            <Help>Uses only words you've already studied.</Help>
          </View>
          </Form>
        </SheetScroll>
      )}
    </Screen>
  );
}

const sameItems = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

/** The kinds of verb or word in one kind of form: the ones to ask, then the ones whose lesson comes first. */
function SetSection({ section, loading, isOn, onChange, onLesson }: { section: FormSection; loading: boolean; isOn: (set: FormSet) => boolean; onChange: (change: Record<string, boolean>) => void; onLesson: (lesson: GroupLessonAt) => void }) {
  const ready = section.sets.filter((set) => !set.lesson);
  const waiting = section.sets.flatMap((set) => (set.lesson ? [{ ...set, lesson: set.lesson }] : []));
  const some = ready.some(isOn);
  return (
    <View style={{ gap: space.s }}>
      <SectionTitle unread={loading}>{section.title}</SectionTitle>
      {ready.length ? <Chips>{ready.map((set) => <Chip key={set.id} label={set.name} selected={isOn(set)} onPress={() => onChange({ [set.id]: !isOn(set) })} />)}</Chips> : null}
      {ready.length > MANY_SETS ? <TextButton small label={some ? 'Deselect all' : 'Select all'} onPress={() => onChange(Object.fromEntries(ready.map((set) => [set.id, !some])))} style={{ alignSelf: 'flex-start' }} /> : null}
      {waiting.length ? (
        <>
          <Help>{waiting.length === 1 ? "You haven't had the lesson on this one yet. Tap it to start with its lesson." : "You haven't had the lessons on these yet. Tap one to start with its lesson."}</Help>
          <Chips>{waiting.map((set) => <Chip key={set.id} label={set.name} onPress={() => onLesson(set.lesson)} />)}</Chips>
        </>
      ) : null}
    </View>
  );
}

function Chips({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}><Unread>{children}</Unread></View>;
}
