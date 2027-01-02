import { canBe, COLORS, GARMENT_SINCE, GARMENTS, INSTEAD_OF, isGround, isScene, needsPlace, placeInstead, RELATIONS, THINGS, THING_IDS, wordFor, type Relation, type ThingId } from './things';

/**
 * What the server needs to know of the things a picture can have (server/reader describing.py): what each is called,
 * what can be said about it and what can be on, under or in it, worked out by the phone's own rule. Written to
 * server/reader/src/franki_reader/picture_catalog.json, so the friend never draws what the phone can't:
 * `tests/reader/picture/catalog.test.ts` fails when the file is stale, and `npm run catalog:picture` rewrites it.
 */
export interface PictureCatalog {
  colors: string[];
  things: Record<string, { english: string; states: string[]; usual: string[]; waits: boolean; holds: Partial<Record<Relation, ThingId[]>>; since: number; wears: boolean; ground: boolean; scene: boolean; instead: ThingId[] }>;
  /** What somebody can have on, and what each takes the place of. */
  garments: Record<string, { english: string; many: boolean; instead: string[]; since: number }>;
}

export function pictureCatalog(): PictureCatalog {
  const things: PictureCatalog['things'] = {};
  for (const id of THING_IDS) {
    const { english, states, usual, holds } = THINGS[id];
    things[id] = {
      english,
      states: [...(states ?? [])],
      // None for what no color can be said of.
      usual: [...(usual ?? [])],
      waits: needsPlace(id),
      holds: Object.fromEntries(RELATIONS.filter((r) => holds?.[r]).map((r) => [r, THING_IDS.filter((t) => canBe(t, r, id))])),
      since: THINGS[id].since ?? 1,
      wears: !!THINGS[id].wears,
      ground: isGround(id),
      scene: isScene(id),
      instead: [...placeInstead(id)],
    };
  }
  const garments = Object.fromEntries(GARMENTS.map((g) => [g, { english: wordFor(g).english, many: !!wordFor(g).many, instead: [...INSTEAD_OF[g]], since: GARMENT_SINCE[g] ?? 2 }]));
  return { colors: [...COLORS], things, garments };
}
