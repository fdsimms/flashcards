import { Stack, useRouter } from 'expo-router';
import React, { useMemo, useRef, useState } from 'react';
import { FlatList, View } from 'react-native';
import type { NoteStore } from '../../anki/noteService';
import { addableNotes, cramLanguageOf, cramNotes, cramTag, meaningOf, noteAddedAt, searchNotes, withRequest } from '../../core/cram';
import { addPhrases, type PhraseAddition } from '../../core/cramPhrases';
import { withoutListedWords } from '../../core/cramWords';
import { failureText, Refusal } from '../../core/failure';
import { headword } from '../../core/forms';
import { ghostWords, nothing } from '../../core/ghost';
import type { LessonWordCandidate } from '../../core/lessonWords';
import { noteHasTag, tagCounts } from '../../core/priority';
import type { Note } from '../../core/types';
import type { Language, QueuedNote } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { Form, Ghost, Real } from '../Ghost';
import { haptic } from '../haptics';
import { CheckboxRow, ErrorNote, Field, Group, Help, NavRow, Screen, Text } from '../kit';
import { OnPaper } from '../look';
import { SHEET_PAD, SheetEnd, SheetTop } from '../TableSheet';
import { readable, space, type, usePaper } from '../theme';
import { capCramCards, cramsNow, saveCram, setCramTag, useCollection, useCrams } from '../useCrams';
import { useKeyboardScroll } from '../useKeyboardScroll';
import { CramAsk } from './CramAsk';
import { CramSaid } from './CramBits';
import { leaveScreen } from '../leaveScreen';
import { PRACTICE_PATH } from '../tabPaths';

/** How many notes the list shows at once: a search narrows it. */
const SHOWN = 60;
/** How long the words are, about, that are drawn while the notes are read. */
const SAMPLE_LENGTHS = [8, 12, 6, 14, 9, 7, 11];

/**
 * Add, on a cram's page: type a word, a meaning or something to say, in the language or English.
 * Notes in the cram's language match by word or by a whole word of the meaning (`searchNotes`); a
 * tap adds the cram's tag or takes it off, the check showing at once and put back, with the reason,
 * if the note can't be saved. What's typed can also be a tag ("Add all 12 tagged italki"), or, with
 * Read & Listen on, a phrase for the cram: one row looks the text up and keeps the lines picked on the
 * cram alone (`CramAsk` with `add`), never a note. Opened with `card`, from a phrase's menu or a word jotted
 * in the lesson, the same row makes a card for Claude to write instead. Nothing typed: the newest notes,
 * and a row that opens Suggest words (`CramSuggest`).
 */
export function CramWords({ repo, id, initial, card, findWords, queue, queued, approve }: {
  repo: NoteStore;
  id: string;
  /** What the field starts with (a word typed in the lesson, from the cram's page). */
  initial?: string;
  /** Make a card for what's typed (from a phrase's menu, or a word jotted in the lesson), instead of adding it as a phrase. */
  card?: boolean;
  /** Find word's lookup, while Read & Listen is on. */
  findWords?: (language: Language, text: string) => Promise<LessonWordCandidate[]>;
  /** Sends a word to the note queue in the language's deck, while Read & Listen is on and has one. */
  queue?: (language: Language, entries: { entry: string; meaning: string }[]) => Promise<'queued' | 'held' | undefined>;
  /** The note queue as the server last said it, so a card asked for here shows when it's ready. */
  queued?: QueuedNote[];
  /** Opens a ready queued note in the note editor and takes it off the queue once saved; true when it was saved. */
  approve?: (note: QueuedNote) => Promise<boolean>;
}) {
  const c = usePaper();
  const router = useRouter();
  const { crams } = useCrams(repo);
  const collection = useCollection(repo);
  // The keyboard's height as padding under the list, so the Make cards button can be scrolled above it.
  const { bottomPadding } = useKeyboardScroll();
  const cram = crams.find((x) => x.id === id);
  const [query, setQuery] = useState(initial ?? '');
  // What each tap asked for, shown until the notes are read again and agree; a note being saved
  // takes no second tap, so an add and a take-out of one note can't race.
  const [asked, setAsked] = useState<Map<string, boolean>>(new Map());
  const saving = useRef(new Set<string>());
  const [problem, setProblem] = useState<string>();

  const inCram = useMemo(() => (cram ? cramNotes(cram, collection.notes) : []), [cram, collection.notes]);
  const inCramIds = useMemo(() => new Set(inCram.map((n) => n.id)), [inCram]);
  const language = cram && collection.loaded ? cramLanguageOf(cram, collection.notes) : undefined;
  const offered = useMemo(() => addableNotes(collection.notes, inCram, language), [collection.notes, inCram, language]);
  const typed = query.trim();
  const rows = useMemo(
    () => (typed ? searchNotes(offered, typed, SHOWN) : [...offered].sort((a, b) => noteAddedAt(b) - noteAddedAt(a)).slice(0, SHOWN)),
    [offered, typed],
  );
  const counts = useMemo(() => tagCounts(collection.notes), [collection.notes]);
  const tagMatch = typed && !/\s/.test(typed) ? counts.find((t) => t.tag.toLowerCase() === typed.toLowerCase().replace(/^#/, ''))?.tag : undefined;
  const tagged = useMemo(() => (tagMatch ? offered.filter((n) => noteHasTag(n, tagMatch) && !inCramIds.has(n.id)) : []), [tagMatch, offered, inCramIds]);
  // Every match on screen not yet in the cram, so a search ("grill") adds its results in one tap.
  const unchecked = useMemo(() => (typed ? rows.filter((n) => !inCramIds.has(n.id) && !asked.get(n.id)) : []), [typed, rows, inCramIds, asked]);
  // What the lookup leaves out: words already listed below it, or already in the cram.
  const listedNotes = useMemo(() => [...rows, ...inCram], [rows, inCram]);
  const notListed = (words: LessonWordCandidate[]) => withoutListedWords(words, listedNotes);
  const exact = typed && rows.some((n) => headword(n).trim().toLowerCase() === typed.toLowerCase());

  const loading = !cram || !collection.loaded;
  const tag = cram ? cramTag(cram) : '';
  const checked = (note: Note) => asked.get(note.id) ?? inCramIds.has(note.id);
  const toggle = async (note: Note) => {
    if (saving.current.has(note.id) || !cram) return;
    const on = !checked(note);
    saving.current.add(note.id);
    haptic.select();
    setProblem(undefined);
    setAsked((p) => new Map(p).set(note.id, on));
    try {
      await setCramTag(repo, cram, [note.id], on);
      collection.reload();
      if (on) capCramCards(repo).catch(() => undefined);
    } catch (e) {
      setAsked((p) => { const next = new Map(p); next.delete(note.id); return next; });
      setProblem(failureText(e, { what: `Couldn't ${on ? 'add' : 'take out'} ${headword(note)}.`, next: 'Try again.' }));
    } finally {
      saving.current.delete(note.id);
    }
  };
  const addMany = async (notes: Note[]) => {
    if (!cram) return;
    haptic.tap();
    setProblem(undefined);
    try {
      await setCramTag(repo, cram, notes.map((n) => n.id), true);
      collection.reload();
      capCramCards(repo).catch(() => undefined);
    } catch (e) {
      setProblem(failureText(e, { what: "Couldn't add the words.", next: 'Try again.' }));
    }
  };
  const ask = async (words: LessonWordCandidate[]) => {
    if (!queue || !language || !cram) return undefined;
    const how = await queue(language, words.map((w) => ({ entry: w.text, meaning: w.english })));
    // The cram as it is now: a word asked for while another save was in flight isn't lost.
    const now = cramsNow().find((x) => x.id === cram.id);
    if (how && now) await saveCram(repo, words.reduce((next, w) => withRequest(next, { text: w.text, english: w.english }), now));
    return how;
  };

  // A word picked from the lookup kept on the cram as a phrase: no note, no card.
  const keepPhrases = async (words: LessonWordCandidate[]): Promise<PhraseAddition> => {
    // The cram as it is now, so a phrase added while another save was in flight isn't lost.
    const now = cramsNow().find((x) => x.id === id);
    if (!now) throw new Refusal("Couldn't add the phrases. This cram was deleted.");
    const result = addPhrases(now, words.map((w) => ({ text: w.text, english: w.english, reading: w.reading || undefined })));
    await saveCram(repo, result.cram);
    return result;
  };

  // The cram's own language is known before its words are read.
  const speaks = language ?? cram?.language;
  const name = speaks ? LANGUAGES[speaks].name : undefined;
  return (
    <Screen
      title={card ? 'Make a card' : 'Add'}
      largeTitle={false}
      toolbar={(
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Button accessibilityLabel="Done adding" onPress={() => leaveScreen(router, PRACTICE_PATH)}>Done</Stack.Toolbar.Button>
        </Stack.Toolbar>
      )}
    >
      <FlatList
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ ...readable, paddingTop: space.s, paddingBottom: bottomPadding }}
        ListHeaderComponent={(
          <SheetTop>
            <View style={{ gap: space.m, paddingHorizontal: SHEET_PAD, paddingBottom: space.xs }}>
              <Form loading={loading} gap={space.m}>
                <Field
                  label={`${inCram.length === 1 ? '1 word' : `${inCram.length} words`} in "${cram?.name ?? ghostWords(14)}"`}
                  unread
                  value={query}
                  onChangeText={setQuery}
                  placeholder={name ? 'A word, a meaning, or something to say' : 'Search by word or meaning'}
                  autoFocus={!initial}
                  autoCapitalize="none"
                  autoCorrect={false}
                  clearButtonMode="while-editing"
                  returnKeyType="search"
                />
                <CramSaid known={!loading || !!name}><Help>{name ? `Type in ${name} or English. Searches your ${name} words by word and meaning, or a tag.` : 'Searches every word by word and meaning, or a tag.'}</Help></CramSaid>
                {typed && !exact && language && findWords && !card ? (
                  <CramAsk key={typed} text={typed} language={language} findWords={(t) => findWords(language, t)} listed={notListed} add={keepPhrases} />
                ) : null}
                {typed && !exact && language && findWords && queue && card ? (
                  <CramAsk key={typed} text={typed} language={language} findWords={(t) => findWords(language, t)} listed={notListed} ask={ask} queued={queued} approve={approve ? async (note) => { const saved = await approve(note); if (saved) collection.reload(); return saved; } : undefined} />
                ) : null}
                {!typed && !card && (language || loading) && findWords ? (
                  <Real><Group>
                    <NavRow first icon={{ name: 'sparkles' }} label="Suggest words for this cram" detail="Claude picks them from the cram's name." onPress={() => router.push({ pathname: '/cram-suggest', params: { id } })} />
                  </Group></Real>
                ) : null}
                {tagMatch && tagged.length ? (
                  <Group>
                    <NavRow first icon={{ name: 'tag' }} label={`Add all ${tagged.length} tagged ${tagMatch}`} onPress={() => void addMany(tagged)} />
                  </Group>
                ) : null}
                {unchecked.length > 1 && !(tagMatch && tagged.length) ? (
                  <Group>
                    <NavRow first icon={{ name: 'plus' }} label={`Add all ${unchecked.length} shown`} onPress={() => void addMany(unchecked)} />
                  </Group>
                ) : null}
                {problem ? <ErrorNote message={problem} /> : null}
                {rows.length || loading ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{typed ? 'In your deck' : 'Added most recently'}</Text> : null}
              </Form>
            </View>
          </SheetTop>
        )}
        data={loading ? [] : rows}
        keyExtractor={(n) => n.id}
        renderItem={({ item, index }) => {
          const on = checked(item);
          const meaning = meaningOf(item);
          return (
            // In line with the words over it: a row has its own margin inside.
            <OnPaper><View style={{ backgroundColor: c.bg, paddingHorizontal: SHEET_PAD - space.l }}>
              <CheckboxRow
                first={index === 0}
                label={headword(item) || 'Untitled'}
                detail={[meaning, item.deck.split('::').pop()].filter(Boolean).join('\n')}
                checked={on}
                onPress={() => void toggle(item)}
                trailing={noteHasTag(item, tag) !== on ? <Text style={{ ...type.caption, color: c.textSecondary }}>Saving</Text> : undefined}
              />
            </View></OnPaper>
          );
        }}
        ListEmptyComponent={loading ? (
          <OnPaper><Ghost quiet style={{ backgroundColor: c.bg, paddingHorizontal: SHEET_PAD - space.l }}>
            {SAMPLE_LENGTHS.map((length, i) => <CheckboxRow key={i} first={i === 0} label={ghostWords(length, cram?.language)} detail={`${ghostWords(length + 8)}\n${ghostWords(10)}`} checked={false} onPress={nothing} />)}
          </Ghost></OnPaper>
        ) : typed ? <OnPaper><View style={{ backgroundColor: c.bg, paddingHorizontal: SHEET_PAD }}><Help>{`None of your ${name ?? ''} words match.`.replace('  ', ' ')}</Help></View></OnPaper> : undefined}
        ListFooterComponent={(
          <>
            {rows.length === SHOWN ? (
              <View style={{ backgroundColor: c.bg, paddingHorizontal: SHEET_PAD, paddingTop: space.m }}>
                <Text style={{ ...type.footnote, color: c.textSecondary }}>{typed ? `Showing the best ${SHOWN} matches.` : `Showing the ${SHOWN} most recently added. Search to find others.`}</Text>
              </View>
            ) : null}
            {/* The paper goes on past the last word, so the table never shows under it. */}
            <SheetEnd />
          </>
        )}
      />
    </Screen>
  );
}
