import { describe, expect, it } from 'vitest';
import { drawnIn, named, readDrawings, readStage, SAMPLE_DRAWINGS, SAMPLE_STAGE, STAGE_HEIGHT, stageBands, stageSvg } from '../../../src/reader/picture/stage';
import { LEAF, PIER } from '../../support/places';

describe('a place', () => {
  it('has the tutor in costume, with what is there around her', () => {
    const svg = stageSvg(PIER, { ferry: LEAF, ticket: LEAF });
    expect(svg.startsWith('<svg viewBox="0 0 340 214"')).toBe(true);
    expect(svg).not.toMatch(/NaN|undefined/);
    expect(svg.split('#56a04c').length - 1).toBe(2);
    expect(stageSvg(PIER, {})).not.toContain('#56a04c');
    expect(drawnIn(PIER)).toEqual(['ferry', 'ticket', 'clock']);
    expect(named('palm-tree')).toBe('palm tree');
  });

  it('draws every kind of each part without a gap', () => {
    const parts = { sky: ['day', 'evening', 'night', 'wall', 'green', 'white'], ground: ['sea', 'lake', 'sand', 'grass', 'street', 'floor', 'tiles'], front: ['counter', 'table', 'desk', 'rail', 'car'] } as const;
    for (const [part, all] of Object.entries(parts)) for (const v of all) {
      const svg = stageSvg({ ...PIER, lights: true, [part]: v }, { ferry: LEAF });
      expect(svg, `${part} ${v}`).not.toMatch(/NaN|undefined/);
    }
    for (const over of ['apron', 'vest', 'badge', 'sash', 'coat', 'scarf', 'tie'] as const) for (const head of ['straw', 'cap', 'flower', 'chef', 'helmet'] as const) {
      expect(stageSvg({ ...PIER, wears: { ...PIER.wears, over, head } }, {})).not.toMatch(/NaN|undefined/);
    }
  });

  it('goes on past its edges in its own colors', () => {
    for (const s of [PIER, SAMPLE_STAGE, { ...PIER, ground: 'floor', sky: 'wall' } as const, { ...PIER, front: 'car' } as const]) expect(stageBands(s).reduce((n, b) => n + b.tall, 0)).toBe(STAGE_HEIGHT);
    expect(readDrawings(SAMPLE_DRAWINGS)).toEqual(SAMPLE_DRAWINGS);
    expect(readStage(SAMPLE_STAGE)).toEqual(SAMPLE_STAGE);
  });

  it('is read back as it was, and with the plainest part where a newer server sends one this app has no drawing for', () => {
    expect(readStage(JSON.parse(JSON.stringify(PIER)))).toEqual(PIER);
    const odd = readStage({ ...PIER, sky: 'storm', ground: 'lava', wears: { ...PIER.wears, head: 'crown', over: 'toString' }, behind: [{ drawing: 'a', where: 'above', size: 'small' }, { drawing: 'b', where: 'left', size: 'huge' }] });
    expect(odd).toMatchObject({ sky: 'day', ground: 'street', wears: { head: 'none', over: 'none', top: 'shirt' }, behind: [{ drawing: 'b', size: 'medium' }] });
    expect(readStage({ sky: 'day' })).toBeUndefined();
    expect(readStage(null)).toBeUndefined();
  });

  it('leaves out a drawing that cannot be drawn', () => {
    expect(readDrawings({ ok: LEAF, bad: '<script>', none: 3 })).toEqual({ ok: LEAF });
    expect(readDrawings(undefined)).toEqual({});
  });
});
