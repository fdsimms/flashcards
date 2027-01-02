import { describe, expect, it } from 'vitest';
import { layOut, placesToTap } from '../../../src/reader/picture/layout';
import { makeDifferences } from '../../../src/reader/picture/differing';
import { compare, factsOf, makePicture, noneOf, pictureAnswer, pictureSent, scenesOf, toSay, withChanges, type Placed } from '../../../src/reader/picture/picture';
import { alone, backdrop, layersOf, outlineOn, paintedOn } from '../../../src/reader/picture/room';
import { COLORS, isScene, SCENES, THING_IDS, THINGS, WORD_IDS } from '../../../src/reader/picture/things';
import { drawingProblems } from '../../support/drawingProblems';
import { randomFrom } from '../../support/randomFrom';

const FARM: Placed[] = [{ thing: 'sky', color: 'pink' }, { thing: 'farm' }, { thing: 'rain' }, { thing: 'cow', color: 'brown' }, { thing: 'grandmother', state: 'smiling', wear: { dress: 'red', shoes: 'black', bag: 'blue' } }];
const ALL = new Set([...WORD_IDS, ...COLORS]);

describe('a picture outside', () => {
  it('is one of every place, and of rooms more often than not', () => {
    const random = randomFrom(3), all = Array.from({ length: 1000 }, () => makePicture(ALL, random).find((p) => isScene(p.thing))?.thing);
    for (const s of SCENES) expect(all.filter((x) => x === s).length, s).toBeGreaterThan(50);
    expect(all.filter((x) => !x).length).toBeGreaterThan(500);
  });

  it('has nothing in it that is only indoors or somewhere else', () => {
    const random = randomFrom(4);
    for (let i = 0; i < 500; i++) {
      const things = makePicture(ALL, random), scene = things.map((p) => p.thing).find(isScene);
      for (const { thing, place } of things) {
        // Under a tree there's a goat or a duck anywhere.
        if (THINGS[thing].outdoors && !isScene(thing) && !place) expect(scenesOf(thing)).toContain(scene);
        if (scene) expect(['bed', 'tv', 'door', 'window', 'fridge', 'wall', 'floor']).not.toContain(thing);
      }
    }
  });

  it('is night only under a black sky, when that can be said', () => {
    const random = randomFrom(5);
    for (const things of Array.from({ length: 400 }, () => makePicture(ALL, random)).filter((x) => x.some((p) => p.thing === 'sky'))) {
      expect(things.find((p) => p.thing === 'sky')!.color === 'black').toBe(things.some((p) => p.thing === 'moon'));
    }
  });

  it('is said the way people say it', () => {
    expect(toSay(FARM).flatMap((p) => factsOf(p, 'ground'))).toEqual(['The sky is pink.', "It's on a farm.", "It's raining.", "There's a brown cow.", 'The grandmother is smiling.', 'The grandmother is wearing a red dress and black shoes and carrying a blue bag.']);
    expect(factsOf({ thing: 'ball', color: 'red' }, 'ground')).toEqual(['The red ball is on the ground.']);
    expect(noneOf('beach')).toBe("It isn't at the beach.");
  });

  it('can be painted under any sky, day and night, and is plain paper for the friend', () => {
    for (const night of [false, true]) for (const scene of SCENES) {
      const things: Placed[] = [{ thing: 'sky', color: 'green' }, { thing: scene }, { thing: 'rain', at: 100 }];
      for (const svg of [backdrop(things, true, night), alone({ thing: scene }, night), ...paintedOn(things, night).map((p) => p.svg), ...layersOf(layOut(things), new Set(), night).map((l) => l.svg)]) expect(drawingProblems(svg)).toEqual([]);
      expect(paintedOn(things, night).map((p) => p.id).sort()).toEqual([scene, 'sky'].sort());
    }
    expect(new Set(SCENES.map((thing) => backdrop([{ thing }], true, false))).size).toBe(SCENES.length);
    expect(new Set(COLORS.map((color) => backdrop([{ thing: 'sky', color }, { thing: 'park' }], true, false))).size).toBe(COLORS.length);
  });

  it('has the sky, the ground and a bag in reach', () => {
    const spots = layOut(FARM), ids = placesToTap(spots).map((p) => p.id);
    expect(ids).toEqual(expect.arrayContaining(['sky', 'farm', 'rain', 'cow', 'grandmother', 'grandmother.bag']));
    for (const id of ids) expect(outlineOn(spots, id), id).not.toBe('');
  });
});

describe("the friend's drawing of one", () => {
  it('asks where it is and what the weather is like until it is told, and never what the picture shows', () => {
    expect(pictureSent({ things: FARM }, [])).toMatchObject({ unplaced: true, weather: true, drawing: [], uncolored: ['sky'] });
    expect(pictureSent({ things: FARM }, [{ thing: 'park' }])).toMatchObject({ unplaced: false, weather: true });
    expect(pictureSent({ things: FARM }, [{ thing: 'farm' }, { thing: 'rain' }])).toMatchObject({ unplaced: false, weather: false });
    expect(JSON.stringify(pictureSent({ things: FARM }, []))).not.toMatch(/farm|rain|pink/);
  });

  it('is in one place: a beach is there instead of a park, and instead of a room', () => {
    expect(withChanges([{ thing: 'park' }, { thing: 'dog' }], [{ thing: 'beach' }]).map((p) => p.thing)).toEqual(['dog', 'beach']);
  });

  it('is wrong about the place once, with what would have put it right', () => {
    const drawing = FARM.map((p) => (p.thing === 'farm' ? { thing: 'beach' as const } : p));
    expect(compare(FARM, drawing).off).toHaveLength(1);
    expect(pictureAnswer({ things: FARM }, drawing).off).toEqual(["It's on a farm."]);
  });
});

it('is one of the two for Spot the difference, in the same place in both', () => {
  const random = randomFrom(6);
  for (let i = 0; i < 300; i++) {
    const { things, theirs } = makeDifferences(() => makePicture(ALL, random), random);
    expect(theirs.map((p) => p.thing).filter(isScene)).toEqual(things.map((p) => p.thing).filter(isScene));
    expect(theirs.some((p) => p.thing === 'sky')).toBe(things.some((p) => p.thing === 'sky'));
  }
});

it('knows where everything that is only outside goes', () => {
  for (const id of THING_IDS) if (THINGS[id].outdoors && !isScene(id)) expect(scenesOf(id), id).not.toEqual([]);
});
