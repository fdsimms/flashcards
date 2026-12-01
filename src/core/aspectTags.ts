/**
 * A Russian or Polish verb's aspect, read from the tags the deck and Add to deck write
 * (perfective, imperfective). Its own file, with no imports, so both the card renderer (cards.ts)
 * and the aspect check (aspectCheck.ts, which imports cards.ts) can read it. Pure, so it's tested.
 */

export type Aspect = 'perfective' | 'imperfective';

export const ASPECT_LANGUAGES = ['ru', 'pl'];

/** The aspect a note's tags name, or undefined when they name neither or both. */
export function aspectOfTags(tags: readonly string[]): Aspect | undefined {
  const set = new Set(tags.map((t) => t.toLowerCase()));
  const found = (['perfective', 'imperfective'] as const).filter((a) => set.has(a));
  return found.length === 1 ? found[0] : undefined;
}

/** A verb's aspect partner's aspect: the other one. */
export const otherAspect = (aspect: Aspect): Aspect => (aspect === 'perfective' ? 'imperfective' : 'perfective');
