import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { boundsOf } from '../../../drawings/bounds';
import { placed } from '../../../drawings/flatten';
import { THINGS, type ThingId } from '../../../src/reader/picture/things';

const FILE = join(__dirname, '../../../src/reader/picture/roomDrawings.json');
const DRAWINGS = JSON.parse(readFileSync(join(__dirname, '../../../server/speech/franki_speech/drawings.json'), 'utf8')) as Record<string, string>;
/** The card each of these things is drawn as on, where that isn't by its own name here. */
const CARDS = {
  sofa: 'couch', closet: 'wardrobe', washer: 'washing-machine', painting: 'picture', lamp: '', clock: '', mirror: '', box: '', girl: '', boy: '', baby: '', rabbit: '', chicken: '', pig: '', monkey: '', elephant: '',
  turtle: '', mouse: '', apple: '', watermelon: '', pineapple: '', cake: '', coffee: '', milk: '', backpack: '', ball: '', doll: '', newspaper: '', computer: '',
  armchair: '', shelf: '', stove: '', trashcan: 'trash-can', ladder: '', broom: '', pot: '', bottle: '', towel: '', alarmclock: 'alarm-clock', oranges: 'orange', tomato: '', corn: '', grapes: 'grape', bread: '',
  icecream: 'ice-cream', durian: '', beer: '', suitcase: '', telephone: '', violin: '', wallet: '', tiger: '', snake: '', bear: '', car: '', bus: '', taxi: '', motorbike: '', bicycle: '', tuktuk: 'tuk-tuk',
  house: '', store: '', school: '', hotel: '', tree: '', cow: '', horse: '', goat: '', duck: '', dolphin: '', sun: '',
} as const satisfies Partial<Record<ThingId, string>>;
const IDS = Object.keys(CARDS) as (keyof typeof CARDS)[];
const cardOf = (id: (typeof IDS)[number]) => DRAWINGS[CARDS[id] || id]!;

/** A card's drawing moved so that it stands on (0,0), as everything in a picture does. */
function stood(drawing: string): string {
  const { x, y, width, height } = boundsOf(drawing);
  return drawing.split('|').map((shape) => { const [style, d] = [shape.slice(0, shape.indexOf(' ')), shape.slice(shape.indexOf(' ') + 1)]; return `${style} ${placed(d, [1, 0, 0, 1, -(x + width / 2), -(y + height)])}`; }).join('|');
}

describe('the things in a picture that are drawn as on their cards', () => {
  it('are as they are on the cards now (npm run catalog:room)', () => {
    const written = `{\n${IDS.map((id) => `${JSON.stringify(id)}: ${JSON.stringify(stood(cardOf(id)))}`).join(',\n')}\n}\n`;
    if (process.env.UPDATE_ROOM_DRAWINGS) writeFileSync(FILE, written);
    expect(existsSync(FILE) && readFileSync(FILE, 'utf8')).toBe(written);
  });

  it('take up as much room as they say', () => {
    for (const id of IDS) {
      const { width, height } = boundsOf(cardOf(id)), [w, h] = THINGS[id].size;
      expect(Math.abs(w - width), id).toBeLessThan(1);
      expect(Math.abs(h - height), id).toBeLessThan(1);
    }
  });
});
