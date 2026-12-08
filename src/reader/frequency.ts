// How common a word is, for the word popup: its place in the language's list of 10,000 most common
// words (server/reader's frequency.py), as a band, a meter and the place itself. Display only: it
// never makes a word known or touches a card.

import type { Word } from './api';

/** How many words the server's list holds; a word past it has no place. */
export const FREQUENCY_LIST_SIZE = 10000;

export const BAR_COUNT = 4;

export type WordFrequency = {
  /** Very common, Common, Uncommon or Rare. */
  band: string;
  /** How many of the meter's BAR_COUNT bars are filled. */
  bars: number;
  /** The place, or where the list ends: "#6,412" or "Beyond the top 10,000". */
  place: string;
  /** The same in a sentence, for a screen reader. */
  spoken: string;
};

const BANDS: { upTo: number; band: string; bars: number }[] = [
  { upTo: 1000, band: 'Very common', bars: 4 },
  { upTo: 3000, band: 'Common', bars: 3 },
  { upTo: FREQUENCY_LIST_SIZE, band: 'Uncommon', bars: 2 },
];

function thousands(n: number): string {
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

// "bonk sound", "sound of a thud", "onomatopoeia for knocking". "safe and sound" is not one.
const SOUND_GLOSS = /\bonomatopoe|\bsound effect\b|\bsound of\b|\b(?!and\b)\w+ (?:sound|noise)s?\s*(?:[;,(]|$)/i;

/**
 * Whether a gloss says the word is a sound (a bonk, a thud). The list ranks the spelling, and a
 * sound's spelling is also a piece of longer words and transliterated names (โด in ชิกิโด, โดย),
 * so its place says nothing about how often the sound is used.
 */
export function isSoundGloss(gloss: string | null | undefined): boolean {
  return !!gloss && SOUND_GLOSS.test(gloss);
}

/**
 * null when there's nothing to say: a name, a space or punctuation, a sound (`isSoundGloss`), or a
 * server older than the rank (`rank` missing). A rank of null is a word past the end of the list.
 */
export function wordFrequency(word: Pick<Word, 'status' | 'rank'> & { gloss?: string | null }): WordFrequency | null {
  if (word.rank === undefined || word.status === null || word.status === 'name' || isSoundGloss(word.gloss)) return null;
  return rankFrequency(word.rank);
}

/** The band, bars and place for a rank already known to belong to a word (null: past the end of the list). */
export function rankFrequency(rank: number | null): WordFrequency {
  if (rank === null) {
    const place = `Beyond the top ${thousands(FREQUENCY_LIST_SIZE)}`;
    return { band: 'Rare', bars: 1, place, spoken: `Rare. ${place} most common words` };
  }
  const found = BANDS.find((b) => rank <= b.upTo)!;
  return { band: found.band, bars: found.bars, place: `#${thousands(rank)}`, spoken: `${found.band}. Number ${thousands(rank)} among the most common words` };
}
