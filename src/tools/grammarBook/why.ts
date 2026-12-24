import { grammarPointForForms } from '../../core/grammar';
import type { Language } from '../../reader/api';
import { bookPage, grammarBook, type BookPage } from './book';
import type { CaseGuide, CaseName, Use } from './types';

/**
 * "Why this form?" on a word tapped in a sentence: what in the sentence puts it in that form, in a line, and the pages
 * of the grammar book about it. The form is the server's (`WordForm`, src/reader/api.ts), with the preposition or verb
 * it could tell governs it; a negative, a number or być is read from the sentence here. Where nothing settles it, the
 * form's uses are given and none is claimed: a wrong reason is worse than a list.
 */

export interface WhyForm {
  /** Marked up as an explanation is (`**words**`): undefined where the sentence doesn't settle it. */
  reason?: string;
  /** What the form is for, when no reason was found. */
  uses?: readonly Use[];
  pages: BookPage[];
}

/** The word as tapped and the sentence's words in order, punctuation among them. */
export interface TappedForm {
  form: { id: string; helper?: string | null };
  word: string;
  sentence: readonly string[];
  /** Where the word is among `sentence`: a word can be in one twice. */
  at: number;
}

const lower = (s: string) => s.toLocaleLowerCase('pl').trim();
const isWord = (s: string) => /\p{L}|\p{N}/u.test(s);
const quoted = (s: string) => `**${s.charAt(0).toLocaleUpperCase('pl')}${s.slice(1).toLocaleLowerCase('pl')}**`;

/** The words before the tapped one, nearest first, back to the clause's start (a comma or a full stop). */
function before(t: TappedForm): string[] {
  const out: string[] = [];
  for (let i = t.at - 1; i >= 0; i--) {
    const s = t.sentence[i];
    if (!isWord(s)) { if (/[.,;:!?…"„”()]/.test(s)) break; continue; }
    // A piece can hold more than one word ("nie ma", a phrase in the deck).
    out.push(...lower(s).split(/\s+/).reverse());
  }
  return out;
}

/** A word that goes with the noun and takes its case (dobrej, tego, moich), so it's looked past to find what governs both. */
const AGREES = /(ego|ej|emu|ych|ich|iej|ymi|imi)$/;
const NUMBERS = new Set(['pięć', 'sześć', 'siedem', 'osiem', 'dziewięć', 'dziesięć', 'jedenaście', 'dwanaście', 'trzynaście', 'czternaście', 'piętnaście', 'szesnaście', 'siedemnaście', 'osiemnaście', 'dziewiętnaście', 'dwadzieścia', 'trzydzieści', 'czterdzieści', 'pięćdziesiąt', 'sześćdziesiąt', 'siedemdziesiąt', 'osiemdziesiąt', 'dziewięćdziesiąt', 'sto', 'dwieście', 'trzysta', 'czterysta', 'pięćset', 'tysiąc', 'tysięcy', 'pięciu', 'sześciu', 'siedmiu', 'ośmiu', 'dziewięciu', 'dziesięciu']);
const AMOUNTS = new Set(['dużo', 'mało', 'wiele', 'wielu', 'kilka', 'kilku', 'ile', 'ilu', 'więcej', 'mniej', 'trochę', 'parę', 'tyle', 'kilo', 'litr', 'szklanka', 'szklankę', 'filiżanka', 'filiżankę', 'kawałek', 'butelka', 'butelkę']);
const MEN = new Set(['dwóch', 'trzech', 'czterech', 'dwu']);
const TO_BE = new Set(['jestem', 'jesteś', 'jest', 'jesteśmy', 'jesteście', 'są', 'byłem', 'byłam', 'byłeś', 'byłaś', 'był', 'była', 'było', 'byli', 'były', 'byliśmy', 'byłyśmy', 'będę', 'będziesz', 'będzie', 'będziemy', 'będą', 'być', 'zostać', 'został', 'została', 'zostanę', 'zostanie', 'zostałem', 'zostałam']);

/** Whether a number in digits puts its noun in the genitive plural: five and up, but for one ending in 2, 3 or 4 that isn't 12 to 14. */
function takesGenitive(digits: string): boolean {
  if (!/^\d+$/.test(digits)) return false;
  const n = Number(digits);
  return n >= 5 && (n % 10 < 2 || n % 10 > 4 || (n % 100 >= 12 && n % 100 <= 14));
}

/** Nie and a verb that says something isn't there. "Nie ma" is also said of someone who doesn't have it, and the case is the same. */
const NOT_THERE: Readonly<Record<string, string>> = { ma: '"there isn\'t" or "doesn\'t have"', było: '"there wasn\'t"', będzie: '"there won\'t be"' };

/** The reasons a Polish sentence gives that the server's helper doesn't cover, with the page about each. */
function polishReason(name: CaseName, t: TappedForm): { reason: string; page: string } | undefined {
  const words = before(t);
  if (name === 'genitive') {
    // What governs the noun is just before it, past any words that agree with it.
    const at = words.findIndex((w) => !AGREES.test(w) || MEN.has(w));
    const near = at < 0 ? undefined : words[at];
    const not = near && words[at + 1] === 'nie' ? near : undefined;
    if (not && NOT_THERE[not]) return { reason: `${quoted(`nie ${not}`)} (${NOT_THERE[not]}) always takes the genitive.`, page: 'pl.negation' };
    if (near && (NUMBERS.has(near) || takesGenitive(near))) return { reason: 'After five and up, what you count is in the genitive plural.', page: 'pl.numbers' };
    if (near && AMOUNTS.has(near)) return { reason: `${quoted(near)} says how much or how many, so what comes after it is in the genitive.`, page: 'pl.numbers' };
    if (near && MEN.has(near)) return { reason: `Men are counted with other words, such as **${near}**, and the noun after them is in the genitive plural.`, page: 'pl.numbers' };
    // Nie, the verb (or two: "nie lubię pić"), then this word: "nie mam (dobrej) kawy". Further on it could belong to another noun ("nie mam książki brata").
    if (not || (near && /[cć]$/.test(near) && words[at + 2] === 'nie')) return { reason: 'After **nie** and a verb, what the verb acts on is in the genitive and not the accusative.', page: 'pl.negation' };
  }
  if (name === 'instrumental') {
    const verb = words.slice(0, 3).find((w) => TO_BE.has(w));
    if (verb) return { reason: `What someone is comes after **${verb}** in the instrumental.`, page: 'pl.instrumental' };
  }
  return undefined;
}

/** What each case says after a preposition that takes two: the choice is the meaning, so the reason says which was meant. */
const TWO_CASES: Readonly<Record<string, Partial<Record<CaseName, string>>>> = {
  na: { locative: 'where something is', accusative: "where it's going, or what it's for" },
  w: { locative: '"in"', accusative: '"on" a day of the week' },
  o: { locative: '"about"', accusative: 'what you ask for or care about' },
  po: { locative: '"after" or "around"', accusative: "what you're going to get" },
  za: { instrumental: '"behind"', accusative: '"in exchange for"' },
  z: { instrumental: '"with"', genitive: '"from" or "out of"' },
  pod: { instrumental: 'where something is', accusative: "where it's going" },
  nad: { instrumental: 'where something is', accusative: "where it's going" },
  przed: { instrumental: '"in front of" or "before"', accusative: "where it's going" },
  między: { instrumental: 'where something is', accusative: "where it's going" },
};
/** The longer spelling a preposition takes before some words. */
const LONG: Readonly<Record<string, string>> = { we: 'w', ze: 'z', ode: 'od', przede: 'przed', nade: 'nad', pode: 'pod', beze: 'bez' };

function helperReason(name: CaseName, helper: string): string {
  const said = LONG[lower(helper)] ?? lower(helper);
  const two = TWO_CASES[said];
  const other = two?.[name] ? (Object.keys(two) as CaseName[]).find((c) => c !== name) : undefined;
  return two && other
    ? `${quoted(helper)} takes two cases. Here it's the ${name}, for ${two[name]}. The ${other} is for ${two[other]}.`
    : `${quoted(helper)} takes the ${name}.`;
}

const pages = (ids: readonly (string | undefined)[]): BookPage[] => [...new Set(ids)].flatMap((id) => (id ? bookPage(id) ?? [] : []));

/**
 * Why the tapped word is in its form, and where to read about it. Undefined in a language with no grammar book, and for a
 * form the book has no page about.
 */
export function whyForm(language: Language, t: TappedForm): WhyForm | undefined {
  const book = grammarBook(language);
  if (!book) return undefined;
  const guide: CaseGuide | undefined = book.cases.find((c) => c.case === t.form.id);
  if (!guide) {
    const page = pages([grammarPointForForms(language, t.form.id)?.id]);
    return page.length ? { pages: page } : undefined;
  }
  // The plain form has no page of its own.
  const every = book.pages.find((p) => p.shows === 'cases')?.id;
  const own = guide.page ?? every;
  if (t.form.helper) return { reason: helperReason(guide.case, t.form.helper), pages: pages([own, book.pages.find((p) => p.shows === 'governors')?.id]) };
  const found = polishReason(guide.case, t);
  if (found) return { reason: found.reason, pages: pages([found.page, own]) };
  return { ...(guide.uses ? { uses: guide.uses } : {}), pages: pages([own, every]) };
}
