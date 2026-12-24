import { describe, expect, it } from 'vitest';
import { GRAMMAR_POINTS, type GrammarPointInfo } from '../../src/core/grammar';
import type { Language } from '../../src/reader/api';
import { COURSES, courseKey } from '../../src/tools/courses';
import { frameSaying } from '../../src/tools/frames';
import { framesOfPoint } from '../../src/tools/grammarCards';

/**
 * What a grammar lesson may take on (`.claude/rules/grammar-lessons.md`): it asks every word it is named for, explains few it
 * never asks, and says nothing the course teaches only later. A lesson once taught six place words and asked two, and nothing on the page or in the
 * catalog showed it. A lesson that fails here needs a sentence for the word (a pattern naming it, frames.ts), or the
 * word taken out, into a lesson of its own.
 */

/** Most words one lesson teaches, and most it may explain without asking. Close words learned together get mixed up. */
const MOST_WORDS = 3;

/** Lessons whose names give an example ("Calling someone (mamo, Aniu)"), which any other word shows as well, or the ending of the word in the gap (ます). */
const NAMED_BY_EXAMPLE: readonly string[] = ['th.classifiers', 'pl.vocative', 'ja.masu', 'ja.te_iru', 'ja.tai'];

/** A named word as the sentences have it, where the grammar changes it: "Idę do ..." asks iść. */
const SAID_AS: Readonly<Record<string, string>> = { 'iść': 'idę', ta: 'tę', 'będę': 'będzie', 'naj-': 'najbardziej', 'จังเลย': 'จัง' };

/** What every Thai sentence ends with, added to each as it's asked, so no pattern has it. */
const THAI_ENDINGS: readonly string[] = ['ครับ', 'ค่ะ'];

/** The lessons that don't hold to it yet, with the words they never ask. Don't add to it: give the word a sentence. */
const NEVER_ASKED: Readonly<Record<string, readonly string[]>> = {
  'th.want': ['อยากได้'],
  'th.this_that': ['โน้น'],
  'de.subordinate': ['dass', 'obwohl'],
  'pl.formal': ['pan'],
  'pl.motion': ['jechać'],
  'pl.impersonal': ['można'],
  'pl.because': ['ponieważ'],
  'pl.comparative': ['niż'],
};

/** And the sentences that say a word their course teaches in a later unit. Don't add to it: move the word or change the sentence. */
const TAUGHT_LATER: Readonly<Record<string, readonly string[]>> = {
  'pl.present': ['teraz'],
  'pl.formal': ['gdzie'],
  'th.with': ['ไป'],
  'th.if': ['บอก'],
};

/** Lessons that explain more words than they ask, and why each may. */
const EXPLAINS_MORE: Readonly<Record<string, string>> = {
  'th.think_that': 'The verbs ว่า comes after are words of their own, and the lesson is on ว่า.',
  'el.tha': 'They are the irregular verbs with θα, and the times that go with it.',
  'pl.possessive': 'They are the other forms of mój, twój and nasz, and jego, jej and ich, which never change.',
};

const lower = (text: string) => text.toLowerCase();

/** Everything a point's sentences say besides the word in the gap, in each gender and for either speaker, and the form they ask for (Japanese's たい is the gap's own ending). */
function said(point: GrammarPointInfo): string {
  const language = point.language as Language;
  return lower(framesOfPoint(language, point.id, true).flatMap((id) => {
    const { pattern, form } = frameSaying(language, id)!;
    return [form, pattern.text, pattern.counted?.text, ...Object.values(pattern.genders ?? {}).map((g) => g?.text), ...Object.values(pattern.speakers ?? {}).map((s) => s?.text)];
  }).join(' ; '));
}

/** Whether `text` says `word`: as a word of its own, where the language writes spaces (pani doesn't say pan). */
const says = (text: string, word: string, language: string): boolean =>
  language === 'th' || language === 'ja' ? text.includes(word) : text.split(/[^\p{L}\p{M}'-]+/u).some((_, i, all) => all.slice(i, i + word.split(' ').length).join(' ') === word);

/** The words of the language in a point's name, each one its explanation has in bold. */
function namedWords(point: GrammarPointInfo): string[] {
  const bold = new Set([...point.explanation.matchAll(/\*\*([^*]+)\*\*/g)].map((m) => lower(m[1])));
  return point.name.split(/[\s,()]+/).map(lower).filter((w) => w && bold.has(w));
}

/** The words its explanation gives with their meaning, "**ใต้** (under)", that no sentence of it asks. */
const explainedOnly = (point: GrammarPointInfo): string[] =>
  [...new Set([...point.explanation.matchAll(/\*\*([^*]+)\*\* \([^)]+\)/g)].map((m) => lower(m[1])))].filter((w) => !says(said(point), w, point.language));

const lessons = GRAMMAR_POINTS.filter((p) => framesOfPoint(p.language as Language, p.id, false).length > 0);

describe('a grammar lesson', () => {
  it('asks every word it is named for', () => {
    const never = lessons.filter((p) => !NAMED_BY_EXAMPLE.includes(p.id)).map((p) => [p.id, namedWords(p).filter((w) => !THAI_ENDINGS.includes(w) && !says(said(p), SAID_AS[w] ?? w, p.language))] as const).filter(([, words]) => words.length > 0);
    expect(Object.fromEntries(never)).toEqual(NEVER_ASKED);
  });

  it('explains few words it never asks', () => {
    // A lesson on a form (a tense, a case) lists endings and irregulars, which is what it is for.
    const more = lessons.filter((p) => p.wordNamed && explainedOnly(p).length > MOST_WORDS).map((p) => p.id);
    expect(more).toEqual(Object.keys(EXPLAINS_MORE));
  });

  it('says nothing its course teaches only later, but the words the lesson is for', () => {
    const early = Object.entries(COURSES).flatMap(([language, units]) => units!.flatMap((unit, n) => {
      const taught = new Set(units!.slice(0, n + 1).flatMap((u) => u.words.map(([w]) => courseKey(w))));
      const later = units!.slice(n + 1).flatMap((u) => u.words.map(([w]) => courseKey(w))).filter((w) => !taught.has(w));
      return unit.points.flatMap((id) => {
        const point = GRAMMAR_POINTS.find((p) => p.id === id)!;
        // Thai is matched without spaces, so ยา (medicine) would be found in อยาก, which the lesson is for.
        const own = namedWords(point);
        const words = later.filter((w) => says(said(point), w, language) && !own.some((o) => o.includes(w)));
        return words.length ? [[id, words] as const] : [];
      });
    }));
    expect(Object.fromEntries(early)).toEqual(TAUGHT_LATER);
  });

  it('waits for no more words than one lesson teaches', () => {
    expect(GRAMMAR_POINTS.filter((p) => p.words.length > MOST_WORDS).map((p) => p.id)).toEqual([]);
  });
});
