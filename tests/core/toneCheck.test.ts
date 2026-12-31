import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { PitchLine, PitchPoint } from '../../src/core/pitch';
import { syllableStretches, thaiSyllables, toneCheck, toneCheckLabel } from '../../src/core/toneCheck';

/** A syllable's points: `count` steps from `from` to `to` semitones, optionally dipping in the middle. */
function syllable(from: number, to: number, count = 20, dip = 0): number[] {
  return Array.from({ length: count }, (_, i) => {
    const x = i / (count - 1);
    return from + (to - from) * x - dip * Math.sin(Math.PI * x);
  });
}

/** A line of syllables, with a gap in the voice between each when `gaps`. */
function line(parts: number[][], gaps = true): PitchLine {
  const raw: (number | null)[] = [];
  parts.forEach((p, i) => {
    if (i && gaps) raw.push(null, null, null);
    raw.push(...p);
  });
  const span = raw.length - 1;
  const points: PitchPoint[] = raw.map((st, i) => (st === null ? null : { t: i / span, semitones: st }));
  return { points, start: 0, seconds: raw.length / 100 };
}

describe('tone check', () => {
  it("cuts a line at its gaps when there's one per syllable, else into equal stretches", () => {
    const parted = line([syllable(3, -3), syllable(-2, -2)]);
    expect(syllableStretches(parted, 2).map((r) => r.length)).toEqual([20, 20]);
    const joined = line([syllable(3, -3), syllable(-2, -2)], false);
    expect(syllableStretches(joined, 2).map((r) => r.length)).toEqual([20, 20]);
    expect(syllableStretches(parted, 0)).toEqual([]);
  });

  const verdicts = (recording: number[][], yours: number[][], syllables: string[]) =>
    toneCheck(line(recording), line(yours), syllables).map((c) => c.verdict);

  // Read off two takes that sounded right and were called different when each line's shape was named.
  it('calls near-identical lines close, whichever side of a contour they fall', () => {
    expect(verdicts([syllable(0.9, 1.7, 40, 3)], [syllable(1.3, 2.1, 40, 2.5)], ['láaeo'])).toEqual(['close']);
  });

  it('allows for a take that sits and moves differently across the whole word', () => {
    expect(verdicts([syllable(5.8, 3.6), syllable(0, -5)], [syllable(2.8, 0.5), syllable(0.6, -2.4)], ['jon', 'gwàa'])).toEqual(['close', 'close']);
  });

  it('says different for a contour that is missing, reversed, or out of step with the word', () => {
    expect(verdicts([syllable(3, -3)], [syllable(0, 0)], ['mâi'])).toEqual(['different']);
    expect(verdicts([syllable(3, -3)], [syllable(-3, 3)], ['mâi'])).toEqual(['different']);
    expect(verdicts([syllable(2, 2), syllable(-2, -2)], [syllable(0, 0), syllable(0, 0)], ['jon', 'gwàa'])).toEqual(['different', 'different']);
  });

  it("names each syllable's tone from its mark, and says when it can't tell", () => {
    const checks = toneCheck(line([syllable(3, -3), syllable(-2.5, -2.2)]), line([syllable(3, -3), syllable(0, 0, 3)]), ['jon', 'gwàa']);
    expect(checks).toEqual([
      { syllable: 'jon', tone: 'mid', verdict: 'close' },
      { syllable: 'gwàa', tone: 'low', verdict: 'unclear' },
    ]);
    expect(toneCheckLabel(checks)).toBe('jon, mid tone: close to the recording. gwàa, low tone: pitch not clear enough to say');
  });

  it("takes a Thai word's syllables from its romanization", () => {
    expect(thaiSyllables('phûu-yǐng')).toEqual(['phûu', 'yǐng']);
    expect(thaiSyllables(' mâi  mài ')).toEqual(['mâi', 'mài']);
    expect(thaiSyllables('')).toEqual([]);
  });

  it('imports nothing that schedules or writes a card', () => {
    const imports = readFileSync(join(__dirname, '..', '..', 'src/core/toneCheck.ts'), 'utf8').split('\n').filter((l) => l.startsWith('import'));
    expect(imports.filter((l) => /scheduler|session|writeback|noteService|\/db\//.test(l))).toEqual([]);
  });
});
