/**
 * A second try for a typed form that was nearly right, shared by every screen that asks for one: a missing or misplaced
 * mark, or letters that sound the same (μισίσαμε for μισήσαμε). Anything else shows the answer at once.
 */
import { cleanAnswer, type Verdict } from './forms';
import { unaccented } from './letters';

export type Nudge = 'mark' | 'spelling';
/** The first answer, when it earned another try. */
export interface Tried { given: string; nudge: Nudge }
/** What an answer counts as. `fixed`: spelled right on the second try, after a misspelling that still counts. */
export interface Settled { given: string; verdict: Verdict; fixed?: boolean }

type Folds = [RegExp, string][];
/**
 * Spellings that sound the same, by language, folded before marks come off (so ó is still ó). Loose ones are harmless:
 * they only decide whether there's another try, and a misspelling counts as a miss either way.
 */
const SAME_SOUND: Record<string, Folds> = {
  // υ after α, ε, ο, η is part of another sound (αυ, ευ, ου), and γγ isn't γ.
  el: [[/[άα][ιί]/g, 'ε'], [/[εέοό][ιί]|υ[ιί]|(?<![αεοηάέόή])[υύ]|[ηή]/g, 'ι'], [/[ωώ]/g, 'ο'], [/([βδζθκλμνξπρστφχψ])\1/g, '$1']],
  ru: [[/тьс/g, 'тс'], [/о/g, 'а'], [/е/g, 'и']],
  pl: [[/ó/g, 'u'], [/rz/g, 'ż'], [/ch/g, 'h']],
  es: [[/v/g, 'b'], [/ll/g, 'y'], [/(?<!c)h/g, ''], [/z|c(?=[eiéí])/g, 's']],
  fr: [[/eau|au/g, 'o'], [/ai|ei/g, 'e'], [/([bcdflmnprt])\1/g, '$1']],
  de: [[/ä/g, 'e'], [/ai/g, 'ei']],
};

/** `language` is a code or a speech tag ("el", "el-GR"). */
const code = (language: string | undefined) => language?.split('-')[0] ?? '';

const sound = (text: string, language: string | undefined): string =>
  unaccented((SAME_SOUND[code(language)] ?? []).reduce((s, [from, to]) => s.replace(from, to), cleanAnswer(text).normalize('NFC')));

/**
 * Whether a checked answer earns another try, and why. `verdict` is the screen's own check of it. Another of the word's
 * forms (`others`) is never a slip: it's the thing being drilled.
 */
export function nudgeFor(typed: string, verdict: Verdict, answers: readonly string[], others: readonly string[] = [], language?: string): Nudge | undefined {
  if (verdict === 'right') return undefined;
  if (verdict === 'almost') return 'mark';
  const given = cleanAnswer(typed);
  if (!given || others.some((o) => cleanAnswer(o) === given)) return undefined;
  const heard = sound(typed, language);
  return answers.some((a) => sound(a, language) === heard) ? 'spelling' : undefined;
}

/** What the answer counts as: a fixed mark is right, a fixed spelling is still a miss, of what was first typed. */
export function settle(first: Tried | undefined, given: string, verdict: Verdict): Settled {
  return first?.nudge === 'spelling' ? { given: first.given, verdict: 'wrong', fixed: verdict === 'right' } : { given, verdict };
}

export function nudgeText(nudge: Nudge, language?: string): string {
  if (nudge === 'spelling') return 'Check the spelling, then try again.';
  return code(language) === 'el' ? 'Check the stress mark, then try again.' : 'Check the accents and other marks, then try again.';
}

/** Shown once a misspelling is fixed. */
export const FIXED_NOTE = 'The first try was misspelled, so this form comes back.';
