import { describe, expect, it } from 'vitest';
import { awning, covered, putDown, stallScene, standing, stoodAlone } from '../../../src/reader/picture/stallParts';
import { HEIGHT, placesOver, WIDTH } from '../../../src/reader/picture/layout';
import type { Served } from '../../../src/reader/picture/selling';
import { STALL_IDS, STALLS, WARE_IDS } from '../../../src/reader/picture/stalls';
import { drawingProblems } from '../../support/drawingProblems';

const HANDED: Served[] = [{ id: 'bowl', ware: 'shrimp', option: true }, { id: 'glass', ware: 'water', option: true }];

describe('drawing a stall', () => {
  it('can be drawn, whoever is behind it and whenever it is', () => {
    for (const s of STALL_IDS) for (const mood of ['talking', 'happy', 'sorry'] as const) for (const night of [true, false]) {
      expect(drawingProblems(stallScene(s, standing(s, s === 'noodles' ? HANDED : []), mood, night))).toEqual([]);
    }
    for (const s of STALL_IDS) expect(drawingProblems(awning(s))).toEqual([]);
    expect(stallScene('fruit', [], 'talking', true)).not.toBe(stallScene('fruit', [], 'talking', false));
    expect(stallScene('fruit', [], 'sorry', true)).not.toBe(stallScene('fruit', [], 'talking', true));
  });

  it('has everything on it, and what was handed over last', () => {
    expect(standing('noodles', HANDED).map((s) => s.id)).toEqual(expect.arrayContaining([...STALLS.noodles.wares, 'bowl', 'glass']));
    expect(standing('noodles', []).map((s) => s.id)).toEqual([...STALLS.noodles.wares]);
    expect(drawingProblems(putDown(standing('noodles', HANDED)))).toEqual([]);
  });

  it('has part of everything in reach of a finger, with the counter full', () => {
    for (const s of STALL_IDS) {
      const stood = standing(s, s === 'noodles' ? HANDED : []), places = placesOver(covered(stood)), hit = new Map<string, number>();
      for (let x = 1; x < WIDTH; x += 2) for (let y = 1; y < HEIGHT; y += 2) {
        const at = places.filter(({ box: b }) => x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height).pop();
        if (at) hit.set(at.id, (hit.get(at.id) ?? 0) + 4);
      }
      for (const { id } of stood) expect(hit.get(id) ?? 0, `${id} at ${s}`).toBeGreaterThan(700);
    }
  });

  it('shows whether there is chili or ice', () => {
    for (const s of HANDED) {
      const it = (option: boolean) => stoodAlone({ ware: s.ware, served: { ...s, option } });
      expect(it(true)).not.toBe(it(false));
    }
  });

  it('has each thing by itself too', () => {
    const drawn = WARE_IDS.map((ware) => stoodAlone({ ware }));
    for (const d of drawn) expect(drawingProblems(d)).toEqual([]);
    expect(new Set(drawn).size).toBe(WARE_IDS.length);
  });
});
