import { isInDeck, isTierDeck } from '../core/deckTree';
import type { PracticeRecord } from '../core/forms';
import { sameList } from '../core/keptIndex';
import { grammarPoint } from '../core/grammar';
import type { Card, Note } from '../core/types';
import { headword } from '../core/forms';
import { SKILL_TAG } from '../core/skillTag';
import { atOnce } from '../core/slices';
import type { Language } from '../reader/api';
import { categoriesOf, frameSaying, type FrameFiller } from './frames';
import { framesOfPoint } from './grammarCards';
import { adjectiveLine, isBeforeNoun, kindsOf, lessonLines } from './adjectiveRows';
import { inLesson, isAdjectives, isPhrases, phraseCase, phraseTense } from './lessonKeys';
import { phrasesIn } from './phraseLessons';
import type { ArticleStep, CaseStep, DrillStep, FramesStep, GrammarStep, TenseStep } from './skills';
import { tenseVerbOf, type TenseVerb } from './tenseCards';
import { completeVerb, type TableVerb } from './verbTables';
import { groupOf, lessonOf, lessonsOn, tenseGroups, wordLesson, type VerbGroup } from './verbGroups';

/**
 * What the learner has been taught of a language's verbs: the groups whose tables they've practiced (verbGroups.ts), one
 * at a time, in the order the groups are listed. No card asks a verb in a tense whose group is still to come, a card
 * started long ago included. A verb no group covers (tener) is learned on its own: its table is shown the first time a
 * card asks for it, once the groups of that tense are done.
 *
 * Nouns are taught the same way, a case and a number at a time (nounRules.ts), and so are articles and adjectives, a case at
 * a time (phraseGroups.ts), and the forms of Norwegian's and Japanese's adjectives, a kind at a time (adjectiveRows.ts): "tense" and
 * "verb" are theirs too here.
 */

/** A tense's place in the list of tables practiced: its group's, or the tense's alone where it has only one. */
export const groupKey = (language: Language, tense: string, group: Pick<VerbGroup, 'id' | 'name'>): string =>
  group.name ? `${language}|${tense}|${group.id}` : tenseKey(language, tense);
/** What a tense was marked practiced by before its verbs were in groups. */
const tenseKey = (language: Language, tense: string): string => `${language}|${tense}`;
/** What a verb on its own is marked shown by, in the same list. */
export const ownKey = (language: Language, tense: string, noteId: string): string => `${tenseKey(language, tense)}|=${noteId}`;
export const isOwnKey = (key: string): boolean => key.includes('|=');

export interface TeachableGroup {
  group: VerbGroup;
  /** The deck's studied verbs of it that have every form of the table, or the phrases its words make. */
  verbs: readonly TableVerb[];
}

/** Where a verb stands in a tense: its group practiced or to come, or a verb of its own already met or new. */
export type VerbPlace = 'taught' | 'waiting' | 'met' | 'new';

export interface Teaching {
  language: Language;
  /** One of the deck's studied verbs, by its note. */
  verb: (noteId: string) => TenseVerb | undefined;
  /** A tense's groups the deck has a verb to practice, in the order they're taught. */
  groupsIn: (tense: string) => readonly TeachableGroup[];
  /** Works out a tense's groups a word at a time (`inSlices`), for `groupsIn` and what asks it to have them ready. */
  readSteps: (tense: string) => Generator<void, unknown>;
  isDone: (tense: string, group: VerbGroup) => boolean;
  /** The group to teach next in a tense, or undefined with every one done. */
  next: (tense: string) => VerbGroup | undefined;
  place: (verb: TenseVerb, tense: string) => VerbPlace;
}

/** The words of `deck` a lesson can use: studied, so it never asks for a new one. Adjectives among them, for the phrases of theirs. */
export function studiedVerbs(notes: Iterable<Note>, cards: Iterable<Pick<Card, 'noteId' | 'suspended' | 'retired' | 'sched'>>, deck: string): TenseVerb[] {
  const studied = new Set<string>();
  for (const c of cards) if (!c.suspended && !c.retired && c.sched.state !== 0) studied.add(c.noteId);
  const out: TenseVerb[] = [];
  for (const n of notes) {
    const verb = studied.has(n.id) && isInDeck(n.deck, deck) ? tenseVerbOf(n) ?? plainAdjective(n) : undefined;
    if (verb) out.push(verb);
  }
  return out;
}

/** An adjective with no Forms lines, as German's are: its endings are worked out by rule (german/declension.ts). Read once per note, as `tenseVerbOf` is. */
function plainAdjective(note: Note): TenseVerb | undefined {
  if (plainRead.has(note)) return plainRead.get(note);
  const entry = note.tags.includes(SKILL_TAG) || !categoriesOf(note.tags).includes('quality') ? '' : headword(note);
  const read: TenseVerb | undefined = entry ? { noteId: note.id, entry, meaning: '', forms: [], note, adjective: true } : undefined;
  plainRead.set(note, read);
  return read;
}
const plainRead = new WeakMap<Note, TenseVerb | undefined>();

/** The first tier's verbs before the rest, then the oldest note: the same verbs each time. */
export const byTier = (a: TenseVerb, b: TenseVerb): number => tierOf(a).localeCompare(tierOf(b)) || a.noteId.localeCompare(b.noteId);
const tierOf = (v: TenseVerb): string => (v.note && isTierDeck(v.note.deck) ? v.note.deck : '~');

/**
 * `studied`: the deck's words that have been studied (`studiedVerbs`), in any order. `done`: the keys of what was
 * practiced or shown. `practice`: forms typed before, each of which means its verb has been met in that tense.
 */
export function teachingIn(language: Language, studied: readonly TenseVerb[], done: readonly string[], practice: readonly PracticeRecord[] = []): Teaching {
  const keys = new Set(done);
  const groups = new Map<string, readonly TeachableGroup[]>();
  const verbs = [...studied].sort(byTier);
  const byNote = new Map(verbs.map((v) => [v.noteId, v]));
  const met = new Set(practice.map((r) => `${r.noteId}|${wordLesson(language, r.key, !!byNote.get(r.noteId)?.adjective)}`));
  function* readSteps(tense: string): Generator<void, readonly TeachableGroup[]> {
    const known = groups.get(tense);
    if (known) return known;
    const found: TeachableGroup[] = [];
    if (isPhrases(tense)) {
      // Articles and adjectives: a case is taught once some of the deck's nouns have been in it.
      const taught = (noteId: string, key: string) => ['taught', 'met'].includes(place(byNote.get(noteId)!, key));
      for (const group of tenseGroups(language, tense)) {
        const nouns = phraseCase(tense, group.id);
        if (tenseGroups(language, nouns).length) yield* readSteps(nouns);
        const phrases = phrasesIn(language, tense, group.id, verbs, taught);
        if (phrases.length) found.push({ group, verbs: phrases });
        yield;
      }
    } else {
      const byGroup = new Map<VerbGroup, TableVerb[]>();
      for (const v of verbs) {
        const group = !!v.adjective === isAdjectives(tense) ? groupOf(language, tense, v) : undefined;
        const verb = group && completeVerb(v, language, tense);
        if (group && verb) byGroup.set(group, [...(byGroup.get(group) ?? []), verb]);
        yield;
      }
      for (const group of tenseGroups(language, tense)) {
        const has = byGroup.get(group);
        if (has) found.push({ group, verbs: has });
      }
    }
    groups.set(tense, found);
    return found;
  }
  const groupsIn = (tense: string): readonly TeachableGroup[] => groups.get(tense) ?? atOnce(readSteps(tense));
  // Before groups, a tense had one table, usually of the verbs taught first: it counts as theirs.
  const isDone = (tense: string, group: VerbGroup): boolean =>
    keys.has(groupKey(language, tense, group)) || (keys.has(tenseKey(language, tense)) && groupsIn(tense)[0]?.group === group);
  const place = (verb: TenseVerb, tense: string): VerbPlace => {
    if (!!verb.adjective !== isAdjectives(tense) || !tenseGroups(language, tense).length) return 'taught';
    const group = groupOf(language, tense, verb);
    if (group && isDone(tense, group)) return 'taught';
    // A group none of the deck's verbs could fill a table for is never taught, so its verbs are on their own.
    if (group && groupsIn(tense).some((g) => g.group === group)) return 'waiting';
    return keys.has(ownKey(language, tense, verb.noteId)) || met.has(`${verb.noteId}|${tense}`) ? 'met' : 'new';
  };
  return {
    language, groupsIn, readSteps, isDone, place,
    verb: (noteId) => byNote.get(noteId),
    next: (tense) => groupsIn(tense).find((g) => !isDone(tense, g.group))?.group,
  };
}

/**
 * `teachingIn` for a deck's holds, kept until its words or what was practiced change: every count of the decks and every
 * queue asks for it, and making the phrases of a case from all the deck's nouns again is most of what they'd do.
 */
export function deckTeaching(language: Language, deck: string, studied: readonly TenseVerb[], done: readonly string[]): Teaching {
  const last = keptTeachings.get(deck);
  if (last && last.teaching.language === language && sameList(last.studied, studied) && sameList(last.done, done)) return last.teaching;
  const teaching = teachingIn(language, studied, done);
  keptTeachings.set(deck, { studied, done: [...done], teaching });
  return teaching;
}
const keptTeachings = new Map<string, { studied: readonly TenseVerb[]; done: readonly string[]; teaching: Teaching }>();

/** The new verb of its own a tense brings in next: the first tier's before the rest, and none while a group is still to come. */
function newcomer(t: Teaching, tense: string, verbs: readonly TenseVerb[]): string | undefined {
  if (t.next(tense)) return undefined;
  return verbs.filter((v) => lessonLines(tense, v.forms).some((f) => inLesson(f, tense)) && t.place(v, tense) === 'new')
    .sort(byTier)[0]?.noteId;
}

/**
 * Which verbs on their own a card may ask: the ones met before and one new one, any of them (a verb card is about its verb), only the
 * ones met (a test), or none, which leaves the verbs of the groups practiced.
 */
export type Newcomers = 'one' | 'all' | 'met' | 'none';

/** `verbs`, each told which of `tenses` it isn't asked in yet. */
export function taughtVerbs(t: Teaching, tenses: readonly string[], verbs: readonly TenseVerb[], newcomers: Newcomers = 'one'): TenseVerb[] {
  const own = new Map(tenses.map((tense) => [tense, newcomers === 'one' ? newcomer(t, tense, verbs) : undefined]));
  return verbs.map((v) => {
    const untaught = tenses.filter((tense) => {
      const place = t.place(v, tense);
      return place === 'waiting' || (place === 'met' && newcomers === 'none') || (place === 'new' && newcomers !== 'all' && own.get(tense) !== v.noteId);
    });
    return untaught.length ? { ...v, untaught: new Set(untaught) } : v;
  });
}

/** `fillers` without the forms they aren't asked in yet (`taughtVerbs`), so no sentence is made with one. */
export function taughtFillers(t: Teaching, tenses: readonly string[], fillers: readonly FrameFiller[], newcomers: Newcomers = 'one'): FrameFiller[] {
  if (!tenses.length) return [...fillers];
  const verbs = fillers.flatMap((f) => { const v = f.forms && t.verb(f.id); return v ? [v] : []; });
  const untaught = new Map(taughtVerbs(t, tenses, verbs, newcomers).flatMap((v) => (v.untaught ? [[v.noteId, v.untaught] as const] : [])));
  return fillers.map((f) => {
    const without = untaught.get(f.id);
    return without && f.forms ? { ...f, forms: Object.fromEntries(Object.entries(f.forms).filter(([key]) => !without.has(wordLesson(t.language, key, !!t.verb(f.id)?.adjective)))) } : f;
  });
}

/** The lesson on the form a frame's sentences take: an adjective's own where one goes in the slot. */
export function frameTense(language: Language, frame: string): string | undefined {
  const saying = frameSaying(language, frame);
  if (!saying?.form) return undefined;
  if (!saying.slot.every((kind) => kind === 'quality' || kind === 'feeling')) return lessonOf(language, saying.form);
  return isBeforeNoun(saying.form) ? undefined : adjectiveLine(language, saying.form)?.tense;
}

/**
 * The lessons a card's drill asks for: its own tense's, its own case's (the singular, then the plural: the owner's choice, 26
 * December 2026), its articles' or adjectives', or the ones on the forms a grammar point's or a frame's sentences take.
 */
export function stepTenses(step: DrillStep, language: Language): string[] {
  const patterns = (ids: readonly string[]) => ids.flatMap((id) => frameTense(language, id) ?? []);
  const tenses = step.group === 'tenses' ? [(step as TenseStep).tense]
    : step.group === 'declension' ? lessonsOn(language, (step as CaseStep).tense)
    : step.group === 'articles' ? [kindsOf(language, (step as ArticleStep).rung), phraseTense((step as ArticleStep).rung)]
    // A case's point is on its singular, which its sentences ask.
    : step.group === 'grammar' ? [...(grammarPoint((step as GrammarStep).point)?.forms ?? []).flatMap((form) => lessonsOn(language, form).slice(0, 1)), ...patterns(framesOfPoint(language, (step as GrammarStep).point, true))]
    : step.group === 'frames' ? patterns([(step as FramesStep).frame])
    : [];
  return [...new Set(tenses)].filter((tense) => tenseGroups(language, tense).length > 0);
}
