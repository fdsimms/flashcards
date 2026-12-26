import type { Language } from '../reader/api';
import type { Particle } from '../reader/lessons';
import { fillersFor, frameView, framesIn, joinedRoman, type FrameFiller } from '../tools/frames';
import { fillerOf } from '../tools/skills';
import { phraseRoundId, type CramPhrase } from './cram';
import type { Phrase } from '../tools/phrase';
import { MAX_PHRASES, phraseKey } from './cramPhrases';
import type { Note } from './types';

/**
 * Sentence frames (src/tools/frames.ts) in a cram: a frame whose slot takes one of the cram's words
 * (by the word's `cat::` tag) is offered as a phrase with that word in it, "I want to go to the
 * night market." Kept as a phrase (`CramPhrase.frame`), it's practiced, heard in Listen, rehearsed
 * and checked off in the lesson like any other. The words needn't be settled, as a frame card's do:
 * a cram's words are the ones being learned for the day. Talking points are told the language's
 * frames too (`frameLines`), so their lines reuse the patterns. Pure, so it's tested; nothing here
 * writes a card or grades one.
 */

/** How many frame sentences a cram's planning offers at once. */
export const FRAME_PHRASES_MAX = 6;

/** The language's frames as the talking points' request takes them: the pattern with `_` for the word, and its English with `_` too. */
export function frameLines(language: Language): { text: string; english: string }[] {
  return framesIn(language).map((s) => ({ text: s.pattern.text, english: s.english.replace('{}', '_') }));
}

/**
 * Frame sentences for the cram's words: for each frame of the language whose slot takes one of
 * them, one sentence, each with a word not used by an earlier frame where there is one, in the
 * order of `FRAMES`. A sentence the cram already has (`have`) is left out, and so is a frame it
 * already has a sentence of: offering it again with another word would be the same pattern twice.
 * At most `max`, and never more than the cram has room for (`MAX_PHRASES`), so none offered is refused.
 */
export function framePhrases(language: Language, notes: Note[], particle: Particle, have: readonly CramPhrase[] = [], max = FRAME_PHRASES_MAX): CramPhrase[] {
  const room = Math.min(max, MAX_PHRASES - have.length);
  const fillers = notes.map((n) => fillerOf(n, language)).filter((f): f is FrameFiller => !!f);
  if (!fillers.length || room <= 0) return [];
  const taken = new Set(have.map(phraseKey));
  const framesHad = new Set(have.flatMap((p) => p.frame ?? []));
  const usedWords = new Set<string>();
  const out: CramPhrase[] = [];
  for (const saying of framesIn(language)) {
    if (out.length >= room) break;
    // One said with names of its own takes none of the cram's words.
    if (framesHad.has(saying.frame.id) || saying.pattern.names) continue;
    const fit = fillersFor(fillers, saying);
    const filler = fit.find((f) => !usedWords.has(f.id)) ?? fit[0];
    if (!filler) continue;
    const view = frameView(language, { frame: saying.frame.id, filler }, particle);
    if (!view || taken.has(phraseKey(view))) continue;
    usedWords.add(filler.id);
    taken.add(phraseKey(view));
    const reading = view.roman ? joinedRoman(view.roman) : undefined;
    out.push({ text: view.text, english: view.english, ...(reading ? { reading } : {}), frame: saying.frame.id, ...(view.aspect ? { aspect: view.aspect } : {}) });
  }
  return out;
}

/**
 * The other ways to say one of a cram's frame sentences (`FrameView.also`), by its id in a round. The phrase keeps only the
 * sentence, so it's worked out again from its frame and the cram's words: none for a line that isn't one, for one whose
 * wording was changed, or once its word left the cram.
 */
export function otherWays(language: Language, phrases: readonly CramPhrase[], roundId: string, notes: readonly Note[]): Phrase[] {
  const phrase = phrases.find((p) => phraseRoundId(p) === roundId);
  if (!phrase?.frame) return [];
  for (const n of notes) {
    const filler = fillerOf(n, language);
    // The ending it was saved with, which the setting may not be any more.
    for (const particle of filler ? (['khrap', 'kha'] as const) : []) {
      const view = frameView(language, { frame: phrase.frame, filler: filler! }, particle);
      if (view && phraseKey(view) === phraseKey(phrase)) return view.also;
    }
  }
  return [];
}

/** Whether the language has any frames, so a screen offers frame sentences only where there can be some. */
export const hasFrames = (language: Language | undefined): boolean => !!language && framesIn(language).length > 0;
