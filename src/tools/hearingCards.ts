import { HEARING_STEP_PREFIX } from '../core/skillTag';
import type { Language } from '../reader/api';
import { HEARING, soundById, soundOf, TONE_SET, type HearingSet, type HearingWord } from './hearing';

/**
 * Hearing sounds as skill cards (src/tools/skills.ts, the `hearing` group): one card for each sound of a
 * language to tell apart (Polish sz or ś), asking eight of the tool's own pairs (hearing.ts). A word
 * plays, in another voice each time, and the learner picks which of the pair it was. Thai's tones are one
 * card, since each of its sets mixes several of them; Norwegian's two are not a card, as their questions
 * play the deck's own recordings, which not every deck has. Pure; the screen is src/ui/SkillHearing.tsx.
 */

/** How many pairs a card asks: with two words to choose from, three would often be right by luck. */
export const HEARING_QUESTIONS = 8;

/** Thai's tones as one card: not a `HearingSound`, whose tones are one each. */
export const TONES_CARD = 'tones';

/** The part of a step's id for a sound whose own id isn't plain letters: a note's tag is typed in searches and read by the MCP. */
const PLAIN_IDS: Record<string, string> = { 'sz-ś': 'sz-si', 'cz-ć': 'cz-ci', 'ы-и': 'y-i', 'n-ñ': 'n-ny', 'u-ü': 'u-ue', 'o-ö': 'o-oe', 'θ-δ': 'th-dh' };

export interface HearingCard {
  id: string;
  language: Language;
  /** The sound's id in hearing.ts, or `TONES_CARD`. */
  sound: string;
  title: string;
}

/** Every sound with a card, in each language's own order. */
export const HEARING_CARDS: HearingCard[] = (Object.entries(HEARING) as [Language, NonNullable<(typeof HEARING)[Language]>][]).flatMap(([language, def]) => [
  ...(def.sets.some((s) => s.sound === TONE_SET) ? [{ id: TONES_CARD, label: 'Tones' }] : []),
  ...def.sounds,
].map(({ id, label }): HearingCard => ({ id: `${HEARING_STEP_PREFIX}${language}-${PLAIN_IDS[id] ?? id}`, language, sound: id, title: label })));

/** A card's sets of near-identical words. */
export const cardSets = (language: Language, sound: string): HearingSet[] =>
  HEARING[language]?.sets.filter((s) => s.sound === (sound === TONES_CARD ? TONE_SET : sound) && !s.toneOnly) ?? [];

/** Every word a card can play, for recording them ahead. */
export const cardWords = (language: Language, sound: string): HearingWord[] => cardSets(language, sound).flatMap((s) => s.words);

/** The Hearing sounds group a card's sound is practiced under, as a course unit names it. */
export const cardGroup = (language: Language, sound: string): string | undefined =>
  (sound === TONES_CARD ? 'tones' : HEARING[language]?.sounds.find((s) => s.id === sound)?.group);

/** What to listen for on a card, for its back in Anki on the computer: the sound's tip, or each tone's. */
export function cardTips(language: Language, sound: string): string[] {
  const def = HEARING[language];
  if (!def) return [];
  const ids = sound === TONES_CARD ? [...new Set(cardSets(language, sound).flatMap((s) => s.words.map((w) => soundOf(s, w))))] : [sound];
  return ids.flatMap((id) => soundById(def, id)?.tip ?? []);
}

/**
 * One question: the pair and which of its words is played, by the words themselves, so a round kept from
 * before a list was edited still finds them. `nth` is set the second time a round asks a pair.
 */
export interface SoundQuestion {
  language: Language;
  sound: string;
  /** The pair's first word, which names it. */
  pair: string;
  /** The word played. */
  word: string;
  nth?: number;
}

/**
 * A question's key: the pair, not the word. A round never repeats a question, so with the word in the key
 * a pair coming up again would always be its other word, and could be answered without listening.
 */
export const soundKey = (q: SoundQuestion): string => `sound:${q.pair}${q.nth ? `:${q.nth}` : ''}`;

const pairOfKey = (key: string): string => key.replace(/^sound:/, '').replace(/:\d+$/, '');

/** The words of a question, which of them was played and what to listen for in it, with the tone's name on the tones card, whose own title doesn't say which; undefined once the pair has gone from the list. */
export function heardOf(q: SoundQuestion): { words: HearingWord[]; target: number; tip: string; label?: string } | undefined {
  const set = cardSets(q.language, q.sound).find((s) => s.words[0].word === q.pair);
  const target = set?.words.findIndex((w) => w.word === q.word) ?? -1;
  if (!set || target < 0) return undefined;
  const sound = soundById(HEARING[q.language]!, soundOf(set, set.words[target]));
  return { words: set.words, target, tip: sound?.tip ?? '', ...(q.sound === TONES_CARD && sound ? { label: sound.label } : {}) };
}

const ask = (language: Language, sound: string, set: HearingSet, random: () => number): SoundQuestion => ({ language, sound, pair: set.words[0].word, word: set.words[Math.floor(random() * set.words.length)].word });

/** The same pair with its word drawn again: a missed pair coming back must be listened to, not remembered. */
export function askPairAgain(q: SoundQuestion, random: () => number = Math.random): SoundQuestion {
  const words = heardOf(q)?.words;
  return words ? { ...q, word: words[Math.floor(random() * words.length)].word } : q;
}

/** One question of a card, never `previous`'s pair again. */
export function drawPair(language: Language, sound: string, previous: string | undefined, random: () => number): SoundQuestion {
  const sets = cardSets(language, sound).filter((s) => s.words[0].word !== previous);
  return ask(language, sound, sets[Math.floor(random() * sets.length)], random);
}

/**
 * A card's round: every pair once before any twice, those it hasn't asked lately (`recent`, its keys, least
 * recent first) before the others, and never the same pair twice running.
 */
export function hearingRound(language: Language, sound: string, recent: readonly string[], random: () => number = Math.random): SoundQuestion[] {
  const pairs = recent.map(pairOfKey);
  const age = (s: HearingSet) => pairs.lastIndexOf(s.words[0].word);
  const mixed = () => cardSets(language, sound).map((set) => ({ set, at: random() })).sort((a, b) => a.at - b.at).map((x) => x.set);
  const round: SoundQuestion[] = [];
  for (let nth = 1; round.length < HEARING_QUESTIONS; nth++) {
    // The first time through takes the longest unasked first; after that every pair is as fresh as the next.
    const pass = nth === 1 ? mixed().sort((a, b) => age(a) - age(b)) : mixed();
    if (!pass.length) break;
    if (pass.length > 1 && pass[0].words[0].word === round[round.length - 1]?.pair) pass.push(pass.shift()!);
    for (const set of pass.slice(0, HEARING_QUESTIONS - round.length)) round.push({ ...ask(language, sound, set, random), ...(nth > 1 ? { nth } : {}) });
  }
  return round;
}
