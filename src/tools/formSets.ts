import { speechLangFor } from '../core/cards';
import { deckLineage } from '../core/deckTree';
import { patternOf, promptKeys, studiedWords, type FormChoice, type FormPrompt, type PracticeRecord, type PracticeWord, type WordForm } from '../core/forms';
import type { Card, Note } from '../core/types';
import type { Language } from '../reader/api';
import { LANGUAGE_ORDER, LANGUAGES } from '../reader/languages';
import { fillCount } from './conjugationTables';
import { adjectiveLesson, lessonLines } from './adjectiveRows';
import { taughtName, verbsTitle } from './formAsk';
import { inLesson, isAdjectives, isCaseForm, sg } from './lessonKeys';
import { languageOfDeck } from './skills';
import { tenseVerbOf, type TenseVerb } from './tenseCards';
import { groupOf, lessonOf, lessonsOn, tenseGroups, tenseLabels, type VerbGroup } from './verbGroups';
import { ownVerb, type OwnVerb } from './verbOnItsOwn';
import { byTier, studiedVerbs, teachingIn, type Teaching } from './verbTeaching';

/**
 * What Practice forms offers under each kind of form (FormsPractice.tsx): a tense's verbs by the group they're taught in
 * (verbGroups.ts), so a learner can practice only -ir verbs, and other words by their part of speech. A group is a rule
 * for one tense, so each kind of form picked has choices of its own. A group whose lesson hasn't been practiced opens the
 * lesson rather than being asked (the owner's choice, 26 December 2026, over asking its forms with no lesson). A noun's case
 * has its singular's kinds and its plural's apart, as their lessons are. A Norwegian or a Japanese adjective's lesson is on several
 * kinds of form (adjectiveRows.ts), and each of those has the kinds of adjective to pick from.
 */

export interface FormSet {
  id: string;
  /** "-ir verbs", "Other verbs", "Noun". */
  name: string;
  /** Selected until the learner says otherwise: everything taught or met. */
  on: boolean;
  /** Its group's lesson, still to come. */
  lesson?: GroupLessonAt;
}
/** Where a verb group's lesson is: what the `/conjugation` route opens. */
export interface GroupLessonAt { language: Language; tense: string; group: string; deck: string }

export interface FormSection {
  title: string;
  sets: readonly FormSet[];
  /** Whether there's anything to choose: more than one set, or one with its lesson to come. */
  asks: boolean;
}

export interface FormSets {
  /** The deck's studied words with forms. */
  words: readonly PracticeWord[];
  /** The choices for a kind of form: a section for each lesson on it (a case's singular and its plural), then its other words, for each language that has it. */
  sections: (group: string) => readonly FormSection[];
  /** The set a form is asked in, or undefined for one that isn't asked yet. */
  setOf: (word: PracticeWord, form: WordForm) => string | undefined;
  /** The verbs of no group the prompts bring in, to show before them. */
  tables: (prompts: readonly Pick<FormPrompt, 'noteId' | 'key' | 'keys'>[]) => readonly { language: Language; own: OwnVerb }[];
}

/** Verbs or nouns of no group, each learned on its own. */
const OWN = '=';

/** The deck all of a language's words are under: the first of `deck`'s own path whose name gives the language. */
const deckOf = (deck: string, language: Language): string | undefined => deckLineage(deck).find((d) => languageOfDeck(d)?.language === language);

/** "Short verbs like pić", "Noun", but "-ar verbs", "e to ie" and "yo with -go" as they are: those begin with a form, not a word of English. */
const titled = (name: string): string => (/^[a-z]{3}/.test(name) ? name.charAt(0).toUpperCase() + name.slice(1) : name);

/** Where a lesson comes among a kind of form's, the words of none last. */
const orderIn = (order: readonly string[], lesson: string): number => { const at = order.indexOf(lesson); return at < 0 ? order.length : at; };

/** What a lesson's words are: "Other nouns". */
const wordsIn = (tense: string): string => (isCaseForm(tense) ? 'nouns' : isAdjectives(tense) ? 'adjectives' : 'verbs');
/** A set's id under a kind of form. An adjective's lesson is under several, which are picked apart. */
const idIn = (kind: string, tense: string, id: string): string => (isAdjectives(tense) ? `${kind}|${id}` : id);

interface Placed { language?: Language; verb?: TenseVerb; group?: VerbGroup; deck?: string; teaching?: Teaching; id: string; name: string }

/** `done`: the lessons practiced and the verbs shown (`Repo.formTablesDone`). `cards`: at least the ones of the language `deck` is in. */
export function formSets(deck: string, { notes, cards, done, practice }: { notes: readonly Note[]; cards: Card[]; done: readonly string[]; practice: readonly PracticeRecord[] }): FormSets {
  const words = studiedWords(deck, notes, cards);
  const teachings = new Map<string, Teaching>();
  const teachingOf = (language: Language, at: string): Teaching => {
    const key = `${language}|${at}`;
    return teachings.get(key) ?? teachings.set(key, teachingIn(language, studiedVerbs(notes, cards, at), done, practice)).get(key)!;
  };
  const speaks = new Map<Note, { language?: Language; deck?: string }>();
  const spoken = (note: Note) => {
    let at = speaks.get(note);
    if (!at) {
      const speech = speechLangFor(note);
      const language = LANGUAGE_ORDER.find((l) => LANGUAGES[l].speech === speech);
      speaks.set(note, at = language ? { language, deck: deckOf(note.deck, language) } : {});
    }
    return at;
  };
  const several = new Set(words.map((w) => spoken(w.note).language)).size > 1;

  /** The lesson a form is in (lessonKeys.ts), or its kind of form for a word taught in none. Undefined for a noun as the dictionary has it, which is the question itself. */
  const lessonAt = (word: PracticeWord, form: WordForm): string | undefined => {
    const { language } = spoken(word.note);
    const verb = tenseVerbOf(word.note);
    if (!language || !verb) return form.group;
    if (verb.adjective) return adjectiveLesson(language, form) ?? form.group;
    return form.key === sg('nominative') && lessonsOn(language, form.group).length ? undefined : lessonOf(language, form.key);
  };

  const places = new Map<Note, Map<string, Placed>>();
  const placeOf = (word: PracticeWord, tense: string): Placed => {
    const mine = places.get(word.note) ?? places.set(word.note, new Map()).get(word.note)!;
    return mine.get(tense) ?? mine.set(tense, findPlace(word, tense)).get(tense)!;
  };
  const findPlace = (word: PracticeWord, tense: string): Placed => {
    const { language, deck: at } = spoken(word.note);
    const id = (set: string) => [language ?? '', tense, set].join('|');
    const verb = language && at && tenseGroups(language, tense).length ? tenseVerbOf(word.note) : undefined;
    if (!language || !at || !verb || !!verb.adjective !== isAdjectives(tense)) return { language, id: id(`~${patternOf(word.note)}`), name: patternOf(word.note) };
    const teaching = teachingOf(language, at);
    const place = teaching.place(verb, tense);
    const group = place === 'taught' || place === 'waiting' ? groupOf(language, tense, verb) : undefined;
    return { language, verb, deck: at, teaching, group, id: id(group?.id ?? OWN), name: group ? group.name : `Other ${wordsIn(tense)}` };
  };

  // A verb of no group is met one at a time, or a few in a tense of one form, so a round doesn't open with a page of tables.
  const brought = new Map<string, ReadonlySet<string>>();
  const bringsIn = (language: Language, tense: string): ReadonlySet<string> => {
    const key = `${language}|${tense}`;
    let some = brought.get(key);
    if (!some) {
      const fresh = words.flatMap((w) => {
        if (spoken(w.note).language !== language || !lessonLines(tense, w.forms).some((f) => inLesson(f, tense))) return [];
        const { verb, teaching } = placeOf(w, tense);
        return verb && teaching?.place(verb, tense) === 'new' ? [verb] : [];
      });
      brought.set(key, some = new Set(fresh.sort(byTier).slice(0, fillCount(tenseLabels(language, tense).length)).map((v) => v.noteId)));
    }
    return some;
  };

  interface Found { language?: Language; tense: string; sets: Map<string, Placed & { met: boolean }>; /** All of it is verbs, or nouns in a lesson of theirs. */ verbs: boolean }
  const sections = (kind: string): FormSection[] => {
    // A field of the note (its gender, its plural) isn't a tense or a case, so its words aren't picked among.
    const field = words.every((w) => w.forms.every((f) => f.group !== kind || f.key.startsWith('field:')));
    const byLanguage = new Map<Language | undefined, Map<string, Found>>();
    for (const word of words) {
      const { language } = spoken(word.note);
      const lessons = new Set(word.forms.flatMap((f) => (f.group === kind ? lessonAt(word, f) ?? [] : [])));
      for (const tense of lessons) {
        const placed = placeOf(word, tense);
        const { verb, teaching } = placed;
        const mine = byLanguage.get(language) ?? byLanguage.set(language, new Map()).get(language)!;
        const found = mine.get(tense) ?? mine.set(tense, { language, tense, sets: new Map(), verbs: true }).get(tense)!;
        const met = !verb || !teaching || teaching.place(verb, tense) !== 'new';
        const had = found.sets.get(placed.id);
        if (!had) found.sets.set(placed.id, { ...placed, met });
        else if (met && !had.met) found.sets.set(placed.id, { ...had, met });
        found.verbs &&= !!verb || !!word.note.fields.VerbClass?.trim();
      }
    }
    return [...byLanguage].flatMap(([language, mine]) => {
      // Verbs or nouns, then adjectives, then other words.
      const order = language ? [...lessonsOn(language, kind), ...[...mine.keys()].filter(isAdjectives)] : [];
      return [...mine.values()].sort((a, b) => orderIn(order, a.tense) - orderIn(order, b.tense)).map((found) => ({ ...found, others: mine.size > 1 }));
    }).map(({ language, tense, sets: found, verbs, others }) => {
      const taught = language ? tenseGroups(language, tense) : [];
      // The groups as they're taught, then the verbs of none, then other words.
      const rank = (p: Placed) => (p.group ? taught.indexOf(p.group) : p.verb ? taught.length : taught.length + 1);
      const list = [...found.values()].sort((a, b) => rank(a) - rank(b));
      const sets = list.map((p): FormSet => {
        const waiting = !!p.group && !!p.teaching && !p.teaching.isDone(tense, p.group);
        return {
          id: idIn(kind, tense, p.id),
          // A tense with one way of making it for every verb has no name for that group.
          name: titled(p.name || `${list.length > 1 ? 'most' : 'all'} ${wordsIn(tense)}`),
          on: p.met && !waiting,
          ...(waiting ? { lesson: { language: language!, tense, group: p.group!.id, deck: p.deck! } } : {}),
        };
      });
      const title = language && verbs ? verbsTitle(language, tense, kind) : `${others ? 'Other words' : 'Words'} in the ${taughtName(language, tense)}`;
      return {
        title: several && language ? `${LANGUAGES[language].name} ${title.charAt(0).toLowerCase()}${title.slice(1)}` : title,
        sets,
        asks: !field && (others || sets.length > 1 || sets.some((s) => s.lesson)),
      };
    });
  };
  const known = new Map<string, readonly FormSection[]>();

  return {
    words,
    sections: (tense) => known.get(tense) ?? known.set(tense, sections(tense)).get(tense)!,
    setOf: (word, form) => {
      const tense = lessonAt(word, form);
      if (tense === undefined) return undefined;
      const { id, language, verb, teaching } = placeOf(word, tense);
      return verb && language && teaching?.place(verb, tense) === 'new' && !bringsIn(language, tense).has(verb.noteId) ? undefined : idIn(form.group, tense, id);
    },
    tables: (prompts) => {
      const byNote = new Map(words.map((w) => [w.note.id, w]));
      // By every form a prompt stands for: one sentence can ask forms of two tenses at once.
      const asked = new Map(prompts.flatMap((p) => {
        const word = byNote.get(p.noteId);
        const keys = new Set(promptKeys(p));
        return (word?.forms ?? []).filter((f) => keys.has(f.key)).flatMap((f) => { const tense = lessonAt(word!, f); return tense ? [[`${p.noteId}|${tense}`, { word: word!, tense }] as const] : []; });
      }));
      return [...asked.values()].flatMap(({ word, tense }) => {
        const { language, verb, teaching } = placeOf(word, tense);
        const own = language && verb && teaching && ownVerb(teaching, verb, tense);
        return own ? [{ language, own }] : [];
      });
    },
  };
}

/** The forms of the sets chosen, for `drillPrompts`. */
export function chosenForms(sets: Pick<FormSets, 'setOf'>, chosen: readonly string[]): FormChoice {
  const ids = new Set(chosen);
  return (word, form) => { const id = sets.setOf(word, form); return id !== undefined && ids.has(id); };
}
