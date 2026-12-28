import { isOmnilanguage, speechLangFor } from './cards';
import { headword } from './forms';
import { spokenEntry, withArticle } from './gender';
import { nounAnswer, type NounAnswer } from './nounAnswer';
import { htmlToText } from './html';
import { allReadings } from './readings';
import type { TypedComparison } from './typedCompare';
import type { Card, Note } from './types';

/**
 * Two small asks in Review that make a card's learner produce something rather than only
 * recognize it. Neither touches scheduling: the learner still rates the card, and the rating is
 * all FSRS sees.
 *
 * - **Type it**: on a reverse card (the meaning shown, the word asked), the word can be typed before
 *   the answer is shown, and the back then shows what was typed against it (typedCompare.ts).
 * - **Your own hook**: the first time a new word's answer is shown, a field to write a mnemonic of
 *   one's own, saved to the note's Mnemonic as the leech hint is (`withMnemonic`). Making the link
 *   oneself is what makes it stick; the leech hint asks only once a word has been missed again and again.
 */

/** What Type it compares against on this card: the word, for an Omnilanguage reverse card; else none. */
export function typeItAnswer(note: Note, card: Card): string | undefined {
  if (!isOmnilanguage(note) || card.kind !== 'reverse') return undefined;
  return headword(note) || undefined;
}

/**
 * Every answer Type it (and Answer by speaking) takes on this card: the word, the word as it's said
 * with what the card puts before it (a noun's article, a Norwegian verb's å: the Entry is "huske" and
 * "å huske" is no mistake), its romanization (Transliteration), since "khrang" for ครั้ง is the word
 * typed on a keyboard that has no Thai, and for a Japanese word its reading in kana (KanaReading),
 * since 食べる typed as たべる is the word typed without converting it. Readings split on commas or
 * slashes are each an answer. Empty when the card has no Type it.
 */
export function typeItAnswers(note: Note, card: Card): string[] {
  const word = typeItAnswer(note, card);
  if (!word) return [];
  const lang = speechLangFor(note);
  if (!lang?.startsWith('ja')) {
    const said = spokenEntry(lang?.slice(0, 2) ?? '', htmlToText(note.fields.Gender ?? ''), htmlToText(note.fields.PartOfSpeech ?? ''), word);
    const romanization = htmlToText(note.fields.Transliteration ?? '').trim();
    // French asks un or une (nounAnswer.ts), which the card's own article (le, l') isn't.
    const noun = nounAnswerOf(note, card);
    const asked = noun?.article ? withArticle(noun.article, noun.word) : undefined;
    return [...new Set([word, said, ...(asked ? [asked] : []), ...(romanization ? [romanization] : [])])];
  }
  const readings = allReadings(note.fields.KanaReading);
  return [word, ...readings];
}

/** What a noun's reverse card asks besides the word (nounAnswer.ts), or undefined: no Type it here, or not a noun that asks more. */
export function nounAnswerOf(note: Note, card: Card): NounAnswer | undefined {
  if (!typeItAnswer(note, card)) return undefined;
  return nounAnswer(note, speechLangFor(note)?.slice(0, 2) ?? '');
}

/**
 * Whether the answer side asks for the learner's own hook: an Omnilanguage note seen for the first
 * time (this card and every other card of the note still new), with nothing in Mnemonic yet. Once
 * a card of the note has been answered, it isn't asked again, written or not.
 */
export function asksOwnHook(note: Note, card: Card, noteCards: readonly Card[]): boolean {
  if (!isOmnilanguage(note) || htmlToText(note.fields.Mnemonic ?? '').trim()) return false;
  return [card, ...noteCards].every((c) => c.sched.state === 0 && !c.sched.reps);
}

/**
 * Whether what was typed was a miss: something typed, and letters wrong (a missing accent or mark
 * is a near miss, as the comparison's own line says it). Review outlines Again then, since Hard on
 * a word that wasn't produced tells FSRS it was remembered and stretches its interval; the tap
 * still decides. Not asked of a spoken answer, which `spokenMiss` judges: the recognizer mishears,
 * and a word said right mustn't be outlined as missed.
 */
export function typedMiss(comparison: TypedComparison): boolean {
  return comparison.typed.length > 0 && !comparison.sameLetters;
}

/**
 * Whether what was typed or heard was the word: every letter with its marks (spacing, punctuation and which kana
 * don't count). Review outlines Good then; a wrong accent or tone outlines nothing, since that's the learner's to judge.
 */
export function producedRight(comparison: TypedComparison): boolean {
  return comparison.typed.length > 0 && (comparison.exact || comparison.sameWords || !!comparison.otherKana);
}

/** A spoken answer shares less than this share of the word's letters before it counts as far off. */
export const SPOKEN_MISS_SHARE = 1 / 3;

/**
 * Whether a spoken answer was clearly a different word: even the recognizer's guess closest to the
 * answer (`bestHeard`) matches under a third of its letters. A mishearing of the right word keeps
 * most of them, so only an answer nothing like the word outlines Again (the owner's choice,
 * 28 November 2026); the tap still decides.
 */
export function spokenMiss(comparison: TypedComparison): boolean {
  if (!comparison.typed.length || comparison.sameLetters) return false;
  const letters = (parts: TypedComparison['expected']) => parts.reduce((n, p) => n + (p.text.match(/[\p{L}\p{N}]/gu)?.length ?? 0), 0);
  const all = letters(comparison.expected);
  return all > 0 && letters(comparison.expected.filter((p) => p.kind === 'same')) < all * SPOKEN_MISS_SHARE;
}

/**
 * How a checked answer's strip is colored (`AnswerCheck`): right, a miss (what Review outlines Again for), or
 * in between (a wrong accent or tone mark, or a spoken answer that's only partly off), which is the learner's
 * to judge. `none` when nothing was typed.
 */
export type AnswerVerdict = 'right' | 'near' | 'miss' | 'none';

export function answerVerdict(comparison: TypedComparison, spoken: boolean): AnswerVerdict {
  if (!comparison.typed.length) return 'none';
  if (producedRight(comparison)) return 'right';
  return (spoken ? spokenMiss : typedMiss)(comparison) ? 'miss' : 'near';
}
