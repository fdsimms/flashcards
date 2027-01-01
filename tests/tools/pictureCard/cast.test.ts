import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { boundsOf } from '../../../drawings/bounds';
import { aThing, CAST_IDS, drawingOf, englishOf, fits, inEnglish, isPlace, PLACE_IDS, PLACES, RELATIONS, sits, sizeOf, THING_IDS } from '../../../src/tools/pictureCard/cast';

const FILE = join(__dirname, '../../../src/tools/pictureCard/cast.json');
const DRAWINGS = JSON.parse(readFileSync(join(__dirname, '../../../server/speech/franki_speech/drawings.json'), 'utf8')) as Record<string, string>;

describe("a picture card's drawings", () => {
  it('are the ones on the cards, as they are now (npm run catalog:cast)', () => {
    const rows = CAST_IDS.map((id) => {
      const { x, y, width, height } = boundsOf(DRAWINGS[id]!);
      return `${JSON.stringify(id)}: ${JSON.stringify({ drawing: DRAWINGS[id], box: [x, y, width, height] })}`;
    });
    const written = `{\n${rows.join(',\n')}\n}\n`;
    if (process.env.UPDATE_PICTURE_CAST) writeFileSync(FILE, written);
    expect(existsSync(FILE) && readFileSync(FILE, 'utf8')).toBe(written);
  });

  it('are measured by what they cover, curves and arcs followed', () => {
    expect(boundsOf('#fff M10,10H50V30Z')).toEqual({ x: 8.8, y: 8.8, width: 42.4, height: 22.4 });
    // A whole circle of radius 20 about 60,60, in two arcs.
    expect(boundsOf('#fff M40,60A20 20 0 1 1 80,60 20 20 0 1 1 40,60Z')).toEqual({ x: 38.8, y: 38.8, width: 42.4, height: 42.4 });
    // A curve stays well inside its handles.
    const curve = boundsOf('#fff M0,0C0,40 100,40 100,0Z');
    expect(curve.y + curve.height).toBeCloseTo(31.2, 1);
    const bowl = boundsOf('#fff M0,0Q50,40 100,0Z');
    expect(bowl.y + bowl.height).toBeCloseTo(21.2, 1);
    // One carried on by S dips as far again on the other side.
    const wave = boundsOf('#fff M0,0C0,40 100,40 100,0S200,-40 200,0Z');
    expect(wave.y).toBeCloseTo(-31.2, 1);
  });

  it('have a size for everything that can be in a picture', () => {
    for (const id of [...THING_IDS, ...PLACE_IDS]) {
      const { width, height } = sizeOf(id);
      expect(width, id).toBeGreaterThan(20);
      expect(height, id).toBeGreaterThan(20);
      expect(width, id).toBeLessThan(170);
      expect(!!drawingOf(id) || (isPlace(id) && !!PLACES[id].size), id).toBe(true);
    }
  });
});

describe('what goes where', () => {
  it('has something for every place', () => {
    for (const of of PLACE_IDS) for (const relation of RELATIONS) {
      if (PLACES[of].holds[relation]) expect(THING_IDS.filter((id) => sits(id, relation, of)).length, `${relation} ${of}`).toBeGreaterThan(4);
      else expect(THING_IDS.some((id) => fits(id, relation, of))).toBe(false);
    }
  });

  it('keeps an elephant out of the basket and a bird in the tree', () => {
    expect(fits('elephant', 'in', 'basket')).toBe(false);
    expect(fits('cat', 'in', 'basket')).toBe(true);
    expect(sits('bird', 'on', 'tree')).toBe(true);
    // There's room for it on a bed, so it isn't refused there as too big, but it's never put there.
    expect(fits('bird', 'on', 'bed')).toBe(true);
    expect(sits('bird', 'on', 'bed')).toBe(false);
    expect(fits('snake', 'on', 'tree')).toBe(false);
  });
});

describe('its English', () => {
  it('names one thing or several', () => {
    expect([aThing('cat'), aThing('owl'), aThing('shoes'), aThing('bed')]).toEqual(['a cat', 'an owl', 'shoes', 'a bed']);
    expect(englishOf('fridge')).toBe('refrigerator');
  });

  it('says where it is', () => {
    expect(inEnglish('cat', 'under', 'bed')).toBe('The cat is under the bed.');
    expect(inEnglish('shoes', 'in', 'basket')).toBe('The shoes are in the basket.');
    expect(inEnglish('owl', 'on', 'tree')).toBe('The owl is in the tree.');
  });
});
