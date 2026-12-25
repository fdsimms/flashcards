import { expect, it } from 'vitest';
import { needsRecording } from '../../../src/tools/hearing';
import { STRESS_PAIRS } from '../../../src/tools/russian/stressPairs';
import { unstressed } from '../../../src/tools/russian/stress';

it('is pairs spelled the same, each marked its own way and said from its IPA', () => {
  expect(STRESS_PAIRS.map((pair) => pair.map((w) => w.word))).toEqual([['за́мок', 'замо́к'], ['до́ма', 'дома́'], ['пла́чу', 'плачу́'], ['доро́га', 'дорога́']]);
  for (const pair of STRESS_PAIRS) {
    expect(new Set(pair.map((w) => unstressed(w.word))).size).toBe(1);
    for (const w of pair) expect([w.say, needsRecording(w)]).toEqual([unstressed(w.word), true]);
  }
});
