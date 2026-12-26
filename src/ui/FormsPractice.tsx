import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import {
  drillPrompts, headword, PATTERN_PROMPT_LIMITS, patternOf, practiceChoices, practicedGroups, practicedGroupsLine, studiedWords,
  type DrillRequest, type PracticeRecord, type PracticeWord,
} from '../core/forms';
import { failureText } from '../core/failure';
import { ghostWords, nothing } from '../core/ghost';
import type { Card as StoredCard, Note } from '../core/types';
import type { Repo } from '../db/repo';
import type { Api } from '../reader/api';
import { practicingPoints } from '../reader/grammar';
import { taughtName } from '../tools/formAsk';
import { languageOfDeck } from '../tools/skills';
import { Form, Ghost, Unread } from './Ghost';
import { Button, Chip, EmptyState, Help, Loading, Screen, SECTION_GAP, SectionTitle, Segments, Text } from './kit';
import { SheetScroll, sheetFooter } from './SheetScroll';
import { readable, space, type, usePaper } from './theme';

type Answering = 'pick' | 'type' | 'sentence';

/** How many studied words the screen names before "and N more". */
const NAMED_WORDS = 7;

/** Patterns and kinds of form as many as most decks have, for the chips while the words are read. */
const SAMPLE_CHOICES = { patterns: [3, 4, 5, 6].map((n) => ghostWords(n)), groups: [7, 9, 10, 12, 8, 11].map((n) => ghostWords(n)) };

/**
 * Practicing forms across a deck: one pattern (a VerbClass, or nouns) and some kinds of form at a
 * time, with words already studied, so the practice is about the forms rather than new words.
 * `onStart` opens the drill (`FormsDrill`) for the choices made. It starts with the kinds of form
 * of grammar practiced in Read & Listen (`readerApi`, null while it's off), and says so, or, opened
 * from a grammar point's page, with that point's (`startGroups`) and every pattern.
 */
export function FormsPractice({ repo, readerApi, deck, startGroups, onStart }: {
  repo: Repo;
  readerApi: Api | null;
  deck: string;
  startGroups?: string[];
  onStart: (request: DrillRequest) => void;
}) {
  const c = usePaper();
  const [words, setWords] = useState<PracticeWord[] | null>(null);
  const [patterns, setPatterns] = useState<string[]>([]);
  const [groups, setGroups] = useState<string[]>([]);
  const [answering, setAnswering] = useState<Answering>('pick');
  const [limit, setLimit] = useState<number>(PATTERN_PROMPT_LIMITS[0]);
  const [data, setData] = useState<{ notes: Note[]; cards: StoredCard[]; practice: PracticeRecord[]; dayStartsAtHour: number }>();
  // The kinds of form chosen for being practiced in Read & Listen, and why; the reason shows only while they're still the selection.
  const [preselected, setPreselected] = useState<{ groups: string[]; line: string }>();
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loads, setLoads] = useState(0);

  useEffect(() => {
    setLoadError(null);
    (async () => {
      const [notes, cards, mode, practice, practicing, { dayStartsAtHour }] = await Promise.all([
        repo.listNotes(), repo.listCards(deck), repo.formsAnswerMode(), repo.listPractice(), practicingPoints(readerApi), repo.collectionSettings(),
      ]);
      setData({ notes, cards, practice, dayStartsAtHour });
      const mine = studiedWords(deck, notes, cards);
      const choices = practiceChoices(mine);
      const practiced = practicedGroups(mine, practicing);
      const line = practicedGroupsLine(practiced.points);
      setWords(mine);
      setAnswering(mode);
      const asked = startGroups ? choices.groups.filter((g) => startGroups.some((s) => s.toLocaleLowerCase() === g.toLocaleLowerCase())) : [];
      if (asked.length) {
        setPatterns(choices.patterns);
        setGroups(asked);
        return;
      }
      setPatterns(choices.patterns.slice(0, 1));
      setGroups(practiced.groups.length ? practiced.groups : choices.groups.slice(0, 1));
      setPreselected(line ? { groups: practiced.groups, line } : undefined);
    })().catch((e) => setLoadError(failureText(e, { what: "Couldn't load this deck's words.", next: 'Try again.' })));
  }, [repo, deck, loads]); // eslint-disable-line react-hooks/exhaustive-deps

  const loading = !words && !loadError;
  const language = useMemo(() => languageOfDeck(deck)?.language, [deck]);
  const choices = useMemo(() => (words ? practiceChoices(words) : SAMPLE_CHOICES), [words]);
  const chosen = useMemo(
    () => (words ?? []).filter((w) => patterns.includes(patternOf(w.note)) && w.forms.some((f) => groups.includes(f.group))),
    [words, patterns, groups],
  );
  const forms = chosen.reduce((n, w) => n + w.forms.filter((f) => groups.includes(f.group)).length, 0);
  // What the drill will ask, from the drill's own function, so Start is enabled only when it has prompts
  // ("In a sentence" drops every form without an example sentence, which `forms` doesn't see).
  const asked = useMemo(
    () => (data && forms ? drillPrompts({ kind: 'pattern', deck, patterns, groups, sentence: answering === 'sentence' }, data).prompts.length : 0),
    [data, forms, deck, patterns, groups, answering],
  );
  const toggle = (list: string[], set: (l: string[]) => void, v: string) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const name = deck.split('::').pop() ?? deck;

  const upTo = limit ? Math.min(asked, limit) : asked;
  const start = () => {
    if (answering !== 'sentence') repo.saveFormsAnswerMode(answering);
    onStart({ kind: 'pattern', deck, patterns, groups, sentence: answering === 'sentence', limit: limit || undefined });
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
          <ChipGroup label="Pattern" options={choices.patterns} selected={patterns} onToggle={(v) => toggle(patterns, setPatterns, v)} />
          <ChipGroup
            label="Forms"
            options={choices.groups}
            labelOf={(group) => taughtName(language, group)}
            selected={groups}
            onToggle={(v) => toggle(groups, setGroups, v)}
            help={preselected && sameItems(groups, preselected.groups) ? preselected.line : undefined}
          />
          <View style={{ gap: space.s }}>
            <SectionTitle>Answer by</SectionTitle>
            <Segments<Answering>
              options={[{ value: 'pick', label: 'Pick' }, { value: 'type', label: 'Type' }, { value: 'sentence', label: 'In a sentence' }]}
              value={answering}
              onChange={setAnswering}
            />
            {answering === 'sentence' ? <Help>Asks only the forms that appear in a word's example sentence, typed into the gap.</Help> : null}
            {answering === 'sentence' && forms && !asked ? <Help>None of these words have an example sentence that contains one of these forms. Choose another way to answer.</Help> : null}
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
              <Help>Pick at least one pattern and one kind of form.</Help>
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

function ChipGroup({ label, options, labelOf = (o) => o, selected, onToggle, help }: { label: string; options: string[]; /** What an option is called, where that isn't the option itself. */ labelOf?: (option: string) => string; selected: string[]; onToggle: (v: string) => void; help?: string }) {
  return (
    <View style={{ gap: space.s }}>
      <SectionTitle>{label}</SectionTitle>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        <Unread>{options.map((o) => <Chip key={o} label={labelOf(o)} selected={selected.includes(o)} onPress={() => onToggle(o)} />)}</Unread>
      </View>
      {help ? <Help>{help}</Help> : null}
    </View>
  );
}
