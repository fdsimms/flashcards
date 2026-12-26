import { htmlToText } from '../core/html';
import type { Language } from '../reader/api';
import { aspectPair } from './contrastBuild';
import { contrastKey, GAP, isGap, type ContrastSet } from './contrasts';
import type { TenseVerb } from './tenseCards';

/**
 * Aspect in the learner's own sentences: Which word fits (contrasts.ts) built from the decks' Russian and Polish verbs
 * rather than written by hand. A verb with an AspectPartner keeps its examples in Context, one line per aspect, each
 * labeled in ContextLabels ("imperfective", "perfective") with the verb in bold (the MCP's house style, omnilanguage.py).
 * Each such line is a sentence with the bold word taken out, and the choice is between the verb and its partner.
 *
 * A question carries its set, which holds that one sentence (`ContrastQuestion.set`), since the pair differs from one
 * sentence to the next. Pure.
 */

export const ASPECT_LANGUAGES: readonly Language[] = ['ru', 'pl'];

/** How the step's set is named: `ru-aspect-own`, and each question's `ru-aspect-own:<note id>:<line>`. */
export const aspectOwnId = (language: Language): string => `${language}-aspect-own`;

/** The sentences a card asks, and how many a waiting card needs to start and a running one to keep going. */
export const ASPECT_QUESTIONS = 4;
export const ASPECT_MIN_SENTENCES = 6;
export const ASPECT_KEEP_SENTENCES = 4;

type Aspect = 'imperfective' | 'perfective';

/** A line of a field: Context and its siblings hold one per line. */
const linesOf = (html: string | undefined): string[] => (html ?? '').split(/<br\s*\/?>|\n/i);

const plain = (html: string): string => htmlToText(html).replace(/\s+/g, ' ').trim();

/** A line's label as an aspect: "imperfective", "Perfective" (a "perfective i" or anything else is no aspect). */
function aspectOfLabel(label: string): Aspect | undefined {
  const l = plain(label).toLowerCase();
  return l === 'imperfective' || l === 'perfective' ? l : undefined;
}

/** The verb's own aspect: from a labeled line whose bold word is one of its forms, else KeyForms' pattern ("pattern: Imperfective."). */
function ownAspect(verb: TenseVerb, lines: { aspect: Aspect; bold: string }[]): Aspect | undefined {
  const mine = new Set([verb.entry, ...verb.forms.flatMap((f) => f.answers)].map((f) => f.toLowerCase()));
  const found = lines.find((l) => mine.has(l.bold.toLowerCase()));
  if (found) return found.aspect;
  const pattern = linesOf(verb.note?.fields.KeyForms).map(plain).find((l) => /^pattern:/i.test(l))?.toLowerCase();
  return pattern?.includes('imperfective') ? 'imperfective' : pattern?.includes('perfective') ? 'perfective' : undefined;
}

/** A Context line as a sentence's tokens, the bold word the gap. Undefined unless exactly one word is bold and the gap stands alone. */
function gapped(line: string): { tokens: string[]; bold: string } | undefined {
  const bolds = [...line.matchAll(/<b>(.*?)<\/b>/gi)];
  if (bolds.length !== 1) return undefined;
  const bold = plain(bolds[0][1]);
  if (!bold || /\s/.test(bold)) return undefined;
  const tokens = plain(line.replace(bolds[0][0], GAP)).split(' ').filter(Boolean);
  // The gap joins what follows it (`_,`) but nothing before it ("«_" is no gap): such a line is left out.
  return tokens.filter(isGap).length === 1 ? { tokens, bold } : undefined;
}

/**
 * Every sentence the decks' verbs give, as a set of one sentence each: the pair as the set's words (the imperfective
 * first), the sentence's aspect its answer, the bold word its form. A pair in the deck twice (each verb a note) gives
 * each sentence once.
 */
export function aspectSentences(language: Language, verbs: readonly TenseVerb[]): ContrastSet[] {
  if (!ASPECT_LANGUAGES.includes(language)) return [];
  const out: ContrastSet[] = [];
  const seen = new Set<string>();
  for (const verb of verbs) {
    const note = verb.note;
    const partner = note && plain(note.fields.AspectPartner ?? '');
    if (!note || !partner || verb.adjective) continue;
    const labels = linesOf(note.fields.ContextLabels);
    const english = linesOf(note.fields.ContextTranslation);
    const lines = linesOf(note.fields.Context).flatMap((line, i) => {
      const aspect = aspectOfLabel(labels[i] ?? '');
      const g = aspect && gapped(line);
      return aspect && g ? [{ aspect, ...g, english: plain(english[i] ?? ''), i }] : [];
    });
    const own = ownAspect(verb, lines);
    if (!own) continue;
    const [imperfective, perfective] = own === 'imperfective' ? [verb.entry, partner] : [partner, verb.entry];
    for (const l of lines) {
      const text = l.tokens.join(' ');
      if (!l.english || seen.has(text)) continue;
      seen.add(text);
      out.push({
        id: `${aspectOwnId(language)}:${verb.noteId}:${l.i}`,
        words: aspectPair(imperfective, perfective),
        sentences: [{ tokens: l.tokens, answer: l.aspect === 'imperfective' ? 0 : 1, form: l.bold, english: l.english }],
        needs: [],
        verbs: true,
      });
    }
  }
  return out;
}

/** A card's round: `count` sentences, those of `missed` first (question keys, oldest miss first: `missedSentences`, skills.ts), then no two of one verb's while there are other verbs' to ask. */
export function aspectRound(language: Language, verbs: readonly TenseVerb[], random: () => number = Math.random, count = ASPECT_QUESTIONS, missed: readonly string[] = []): ContrastSet[] {
  const pool = aspectSentences(language, verbs);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const noteOf = (s: ContrastSet) => s.id.split(':')[1];
  const picked: ContrastSet[] = missed.flatMap((key) => pool.find((s) => contrastKey({ setId: s.id, index: 0 }) === key) ?? []).slice(0, count);
  for (const s of pool) if (picked.length < count && !picked.some((p) => noteOf(p) === noteOf(s))) picked.push(s);
  for (const s of pool) if (picked.length < count && !picked.includes(s)) picked.push(s);
  return picked;
}

/** What a card still waits for, or undefined once it can be asked (a running card keeps going down to `ASPECT_KEEP_SENTENCES`). */
export function aspectMissing(language: Language, verbs: readonly TenseVerb[], running: boolean): string | undefined {
  const have = aspectSentences(language, verbs).length;
  if (have >= (running ? ASPECT_KEEP_SENTENCES : ASPECT_MIN_SENTENCES)) return undefined;
  const more = ASPECT_MIN_SENTENCES - have;
  return `${more} more ${more === 1 ? 'example' : 'examples'} of a verb with its aspect partner, labeled imperfective or perfective`;
}
