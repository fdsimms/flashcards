import { expect, it } from 'vitest';
import { CLOUD_SHAPE, CLOUD_SVG, CLOUDS, dreamAt } from '../../../src/reader/picture/dream';

it('starts and ends with the picture as it is, and nothing of it showing in the middle', () => {
  for (const t of [0, 1]) expect(dreamAt(t)).toMatchObject({ cover: 0, wave: 0, skew: 0, turn: 0, veil: 0 });
  expect(dreamAt(0.5)).toMatchObject({ cover: 1, veil: 1 });
  for (let t = 0; t <= 1; t += 0.01) { const f = dreamAt(t); for (const v of [f.cover, f.veil, f.wave]) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); } }
});

it('has the clouds off the picture until they close', () => {
  const shape = 214 / 340;
  for (const { from: [x, y], size } of CLOUDS) {
    const tall = (size * CLOUD_SHAPE) / shape;
    expect(x + size / 2 <= 0 || x - size / 2 >= 1 || y + tall / 2 <= 0 || y - tall / 2 >= 1, `${x} ${y}`).toBe(true);
  }
  expect(CLOUD_SVG).toContain('viewBox="0 0 120 80"');
});
