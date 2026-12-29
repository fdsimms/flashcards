import type { Phrase } from '../../src/tools/phrase';

/** A phrase as the card shows it: without what the voice is given. */
export const shown = ({ say: _, ...p }: Phrase): Omit<Phrase, 'say'> => p;
