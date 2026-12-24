import { isOmnilanguage, speechLangFor } from '../../core/cards';
import { examplesOf } from '../../core/examples';
import { headword } from '../../core/forms';
import { htmlToText } from '../../core/html';
import { SKILL_TAG } from '../../core/skillTag';
import type { Note } from '../../core/types';

/**
 * ได้ on one of the learner's verbs, before it and after it, as a statement, a negative and a question: the two places
 * say different things (docs/grammar.md, "Small words"). The verbs are written ones, since the English changes with
 * each ("got to eat it", "didn't eat it"); the learner's own among them are offered.
 */

export interface DaiVerb { word: string; roman: string; /** "I can ___", "I got to ___": the one form English needs in every line. */ english: string }

export const DAI_VERBS: readonly DaiVerb[] = [
  { word: 'ไป', roman: 'bpai', english: 'go' },
  { word: 'กิน', roman: 'gin', english: 'eat it' },
  { word: 'ทำ', roman: 'tham', english: 'do it' },
  { word: 'ซื้อ', roman: 'súue', english: 'buy it' },
  { word: 'พัก', roman: 'phák', english: 'rest' },
  { word: 'ดู', roman: 'duu', english: 'watch it' },
  { word: 'เรียน', roman: 'rian', english: 'study it' },
  { word: 'เจอ', roman: 'jəə', english: 'meet them' },
];

/** The verbs of those the learner studies, or the first few with none of them in the deck. */
export const DAI_SHOWN = 5;
export function daiVerbs(notes: Iterable<Note>, studied: ReadonlySet<string>): readonly DaiVerb[] {
  const words = new Set<string>();
  for (const n of notes) if (studied.has(n.id)) words.add(headword(n));
  const own = DAI_VERBS.filter((v) => words.has(v.word));
  return (own.length ? own : DAI_VERBS).slice(0, DAI_SHOWN);
}

export type DaiKind = 'statement' | 'negative' | 'question';
export const DAI_KINDS: readonly { value: DaiKind; label: string }[] = [
  { value: 'statement', label: 'Statement' }, { value: 'negative', label: 'Negative' }, { value: 'question', label: 'Question' },
];
export type DaiPlace = 'before' | 'after';

/** One word of the pattern with what it is, `dai` the one the page is about. */
export interface DaiPart { text: string; is: string; dai?: true }

/** ได้ before or after a verb: its words in order, and what they mean. */
export function daiPattern(verb: DaiVerb, place: DaiPlace, kind: DaiKind): { parts: DaiPart[]; text: string; english: string } {
  const not: DaiPart[] = kind === 'negative' ? [{ text: 'ไม่', is: 'not' }] : [];
  const ask: DaiPart[] = kind === 'question' ? [{ text: 'ไหม', is: 'question' }] : [];
  const v: DaiPart = { text: verb.word, is: 'verb' };
  const parts: DaiPart[] = place === 'before'
    ? [...not, { text: 'ได้', is: 'got to', dai: true }, v, ...ask]
    : [v, ...not, { text: 'ได้', is: 'can', dai: true }, ...ask];
  const english = place === 'before'
    ? { statement: `I got to ${verb.english}.`, negative: `I didn't ${verb.english}.`, question: `Did you get to ${verb.english}?` }[kind]
    : { statement: `I can ${verb.english}.`, negative: `I can't ${verb.english}.`, question: `Can I ${verb.english}?` }[kind];
  return { parts, text: parts.map((p) => p.text).join(''), english };
}

/** Words with ได้ inside them, each a word to learn whole. */
export const DAI_WORDS: readonly { word: string; means: string }[] = [
  { word: 'ได้ยิน', means: 'to hear' }, { word: 'จำได้', means: 'to remember' }, { word: 'อยากได้', means: 'to want a thing' },
];

/** A sentence of the learner's cards with ได้ in it, split around it. */
export interface DaiLine { text: string; before: string; mark: string; after: string; english: string }

/** ได้ in a sentence as a word of its own: not the start of ได้ยิน, "to hear". */
const DAI = /ได้(?!ยิน)/;

/** The example sentences of the learner's cards that use ได้, the cards being studied first, each sentence once. */
export function daiLines(notes: Iterable<Note>, studied: ReadonlySet<string>): DaiLine[] {
  const seen = new Set<string>();
  const [own, rest]: DaiLine[][] = [[], []];
  for (const note of notes) {
    if (!note.fields.Context?.includes('ได้') || !isOmnilanguage(note) || note.tags.includes(SKILL_TAG) || !speechLangFor(note)?.startsWith('th')) continue;
    for (const e of examplesOf(note)) {
      const text = htmlToText(e.context).trim();
      const english = htmlToText(e.translation).trim();
      const at = text.search(DAI);
      // A field with several lines and no label for each is shown on its own card, not here.
      if (at < 0 || !english || text.includes('\n') || seen.has(text)) continue;
      seen.add(text);
      (studied.has(note.id) ? own : rest).push({ text, before: text.slice(0, at), mark: 'ได้', after: text.slice(at + 'ได้'.length), english });
    }
  }
  return [...own, ...rest];
}
