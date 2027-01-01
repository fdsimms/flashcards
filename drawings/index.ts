// The drawings for cards, by name. Claude drew them, which the owner allows from Opus or Sonnet 5.6 or newer, and the
// owner sees each before it goes in (31 December 2026, over emoji and Tabler icons: a drawing can be of exactly the word).
// `npm run catalog:drawings` writes them where the server finds them (server/speech/franki_speech/drawings.json), and a
// card keeps a copy of its own, so the app needs nothing from here.
import { BEING } from './being';
import { BODY } from './body';
import { CLOTHES } from './clothes';
import { DOING } from './doing';
import { FEELING } from './feeling';
import { flat } from './flatten';
import { FOLK } from './folk';
import { FOOD } from './food';
import { HOME } from './home';
import type { Drawings } from './kit';
import { LIVING } from './living';
import { MOVING } from './moving';
import { NATURE } from './nature';
import { PEOPLE } from './people';
import { PLACES } from './places';
import { QUALITIES } from './qualities';
import { THINGS } from './things';
import { TRAVEL } from './travel';

const GROUPS: readonly Drawings[] = [PLACES, HOME, CLOTHES, FOOD, NATURE, LIVING, BODY, PEOPLE, FOLK, TRAVEL, THINGS, MOVING, FEELING, DOING, BEING, QUALITIES];

/** Every drawing's name and what a card keeps for it, by name. */
export function allDrawings(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, draw] of GROUPS.flatMap((g) => Object.entries(g)).sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (name in out) throw new Error(`Two drawings are called ${name}.`);
    out[name] = flat(draw());
  }
  return out;
}
