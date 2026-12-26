import type { Language } from '../reader/api';
import { adjectivesOf, declinedPhrases, norwegianPhrase, nounsOf, nounSlot } from './adjectiveDrills';
import { kindsOf } from './adjectiveRows';
import { categoriesOf } from './frames';
import { adjectiveStem, germanNouns, phrase, rungHasAdjective, type ArticleRung, type Kase } from './german/declension';
import { phraseCase, rungOf } from './lessonKeys';
import type { TenseVerb } from './tenseCards';
import { phraseBase } from './phraseGroups';
import { tenseGroups } from './verbGroups';
import type { TableVerb } from './verbTables';

/**
 * The phrases a lesson on articles or adjectives is practiced with (phraseGroups.ts): the deck's own nouns, and its adjectives
 * where the lesson is on those, as the dictionary gives them ("der Mann") and in the lesson's case ("dem Mann"). Norwegian's are
 * "en stor bil" and "den store bilen", so what's called a case here is one of those two.
 */

interface Phrased { noteId: string; /** The noun's, where the phrase is only that: not an adjective's phrase, nor a plural ("die Autos" isn't "car"). */ meaning: string; slot: string; number: 'singular' | 'plural'; /** The phrase in a case, every way it's right. */ say: (kase: string) => readonly string[] | undefined }

/** Whether a word has been taught in a lesson, by its note and the lesson's "tense". */
type Taught = (noteId: string, tense: string) => boolean;

const DETERMINERS = ['ein', 'mein', 'kein'] as const;

function germanPhrases(rung: ArticleRung, words: readonly TenseVerb[]): Phrased[] {
  const stems = words.flatMap((w) => (w.note && categoriesOf(w.note.tags).includes('quality') ? adjectiveStem(w.entry) ?? [] : []));
  const withAdjective = rungHasAdjective(rung);
  if (withAdjective && !stems.length) return [];
  return germanNouns(words).flatMap((noun, i) => (['singular', 'plural'] as const).map((number, j): Phrased => ({
    noteId: noun.noteId, meaning: withAdjective || number === 'plural' ? '' : noun.meaning, number, slot: number === 'plural' ? 'plural' : noun.gender,
    // Ein has no plural.
    say: (kase) => { const said = phrase(rung, noun, number, kase as Kase, stems[(i + j) % (stems.length || 1)], number === 'plural' ? DETERMINERS[1 + (i % 2)] : DETERMINERS[i % 3]); return said ? [said] : undefined; },
  })));
}

function declined(language: Language, number: 'singular' | 'plural', words: readonly TenseVerb[]): Phrased[] {
  const adjectives = adjectivesOf(language, words);
  if (!adjectives.length) return [];
  return nounsOf(words).map((noun, i): Phrased => ({
    noteId: noun.noteId, meaning: '', number, slot: nounSlot(language, noun, number),
    say: (kase) => declinedPhrases(language, noun, adjectives[i % adjectives.length], kase, number),
  }));
}

/** Only of the adjectives whose own forms have been taught, since these are made from them. */
function norwegian(words: readonly TenseVerb[], taught: Taught): Phrased[] {
  const adjectives = adjectivesOf('nb', words).filter((a) => taught(a.noteId, kindsOf('nb', '')));
  if (!adjectives.length) return [];
  return nounsOf(words).flatMap((noun, i) => (['singular', 'plural'] as const).map((number, j): Phrased => ({
    noteId: noun.noteId, meaning: '', number, slot: number === 'plural' ? 'plural' : noun.gender,
    say: (kase) => norwegianPhrase(noun, adjectives[(i + j) % adjectives.length], kase as 'indefinite' | 'definite', number),
  })));
}

/** A kind of noun each in turn, so the first few phrases have one of every gender. */
function inTurn(list: readonly Phrased[]): Phrased[] {
  const bySlot = new Map<string, Phrased[]>();
  for (const p of list) bySlot.set(p.slot, [...(bySlot.get(p.slot) ?? []), p]);
  const slots = [...bySlot.values()];
  return Array.from({ length: Math.max(0, ...slots.map((s) => s.length)) }, (_, i) => slots.flatMap((s) => s[i] ?? [])).flat();
}

/** The phrases of a rung (`tense`, lessonKeys.ts) in a case, from `words`: the deck's studied words, adjectives among them. `taught`: whether a noun's own form there has been. */
export function phrasesIn(language: Language, tense: string, kase: string, words: readonly TenseVerb[], taught: Taught): TableVerb[] {
  const rung = rungOf(tense);
  const base = phraseBase(language);
  const list = language === 'de' ? germanPhrases(rung as ArticleRung, words) : language === 'nb' ? norwegian(words, taught) : declined(language, rung === 'plural' ? 'plural' : 'singular', words);
  const cases = [base, ...tenseGroups(language, tense).map((g) => g.id)];
  return inTurn(list).flatMap(({ noteId, meaning, number, say }) => {
    const [shown] = say(base) ?? [];
    const answers = say(kase);
    if (!shown || !answers || !taught(noteId, phraseCase(tense, kase))) return [];
    const others = cases.filter((k) => k !== kase).flatMap((name) => (say(name) ?? []).filter((text) => !answers.includes(text)).map((text) => ({ text, name })));
    return [{ noteId: `${noteId}|${number}|${kase}`, entry: shown, meaning, cells: { [tense]: answers }, forms: [], phrase: { kase, others } }];
  });
}

/** Which case a wrong phrase was in: "den Mann is the accusative." Undefined where it was in none. */
export function phraseMiss(verb: Pick<TableVerb, 'phrase'>, typed: string): string | undefined {
  const said = typed.trim().replace(/\s+/g, ' ');
  const cases = [...new Set((verb.phrase?.others ?? []).filter((o) => o.text.toLocaleLowerCase() === said.toLocaleLowerCase()).map((o) => o.name))];
  return cases.length ? `${said} is the ${cases.join(' and the ')}.` : undefined;
}
