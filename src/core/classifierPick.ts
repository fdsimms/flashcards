import { htmlToText } from './html';
import { nounAnswer } from './nounAnswer';
import { THAI_COUNTING_WORDS } from './thaiCounting';
import { isNoForm } from './wordGrammar';
import type { RatingValue } from './scheduler';
import type { CardKind, Note } from './types';

/**
 * A Thai noun's classifier, picked from four before the answer, on both its word cards (the owner's
 * choice from a mock, 1 January 2027, over asking only on the meaning → word card as a line to fill
 * in, which is easy to skip). Practice, never a rating: a wrong pick only outlines Hard, and only on
 * the meaning → word card, whose answer includes the classifier.
 */
export interface ClassifierQuestion {
  /** The four classifiers, or fewer where the learner's nouns use fewer. In a set order for one showing. */
  choices: string[];
  /** The one marked right: the note's first. */
  answer: string;
  /** Every classifier the note lists. */
  accepted: string[];
}

/** The cards that ask: the word's own two. A listening card asks what was heard. */
const ASKED: ReadonlySet<CardKind> = new Set(['forward', 'reverse']);

/** Never a wrong choice: it's said of almost any small thing when the right word doesn't come. */
const CATCH_ALL = 'อัน';

const CHOICES = 4;

/** Every classifier the Thai nouns among `notes` are counted with: where the wrong choices come from. */
export function classifiersIn(notes: Iterable<Note>, isThai: (note: Note) => boolean): string[] {
  const words = new Set<string>();
  for (const note of notes) {
    if (!note.fields.Classifier || !isThai(note)) continue;
    const noun = nounAnswer(note, 'th');
    for (const w of noun?.extras[0]?.answers ?? []) words.add(w);
  }
  return [...words].sort();
}

/** The same numbers for the same text, so a card's choices don't move while it's up. */
function seeded(text: string): () => number {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822519);
    h = Math.imul(h ^ (h >>> 13), 3266489917);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

function shuffled(words: readonly string[], random: () => number): string[] {
  const out = [...words];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * What a Thai noun's card asks of its classifier, or undefined: another kind of card, not a noun, no
 * classifier, a word that is its own classifier (คน, วัน), or no other classifier to offer.
 */
export function classifierQuestion(note: Note, kind: CardKind, classifiers: readonly string[], showing: string): ClassifierQuestion | undefined {
  if (!ASKED.has(kind)) return undefined;
  const noun = nounAnswer(note, 'th');
  const accepted = noun && !noun.selfCounted ? noun.extras.find((e) => e.label === 'classifier')?.answers : undefined;
  if (!accepted) return undefined;
  const answer = accepted[0];
  const random = seeded(showing);
  const others = shuffled(classifiers.filter((w) => w !== CATCH_ALL && !accepted.includes(w) && !isNoForm(htmlToText(w))), random).slice(0, CHOICES - 1);
  return others.length ? { choices: shuffled([answer, ...others], random), answer, accepted } : undefined;
}

/** The line under the choices, once one is marked: "ดอก counts flowers and mushrooms." */
export function classifierLine(word: string): string | undefined {
  const known = THAI_COUNTING_WORDS[word];
  return known && `${word} counts ${known.counts}.`;
}

/** The rating to outline after a pick: Hard for a wrong one on the meaning → word card, as a typed miss is (`nounRating`). */
export function classifierRating(question: ClassifierQuestion, picked: string | undefined, kind: CardKind, hardShown: boolean): RatingValue | undefined {
  return kind === 'reverse' && hardShown && !!picked && !question.accepted.includes(picked) ? 2 : undefined;
}
