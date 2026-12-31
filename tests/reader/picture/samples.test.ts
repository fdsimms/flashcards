import { expect, it } from 'vitest';
import { compare, readPicture } from '../../../src/reader/picture/picture';
import { ROW_SAMPLE, START_DRAWING, START_SAMPLE } from '../../../src/reader/picture/samples';

it('the samples hold only what can be drawn', () => {
  for (const things of [ROW_SAMPLE, START_SAMPLE, START_DRAWING]) expect(readPicture({ things })?.things).toEqual(things);
});

it('the start screen shows a drawing with one thing missing', () => {
  expect(compare(START_SAMPLE, START_DRAWING).off.map((o) => [o.thing, o.what])).toEqual([['dog', 'missing']]);
});
