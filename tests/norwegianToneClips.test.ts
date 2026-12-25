/**
 * Every word the word tone help sheet plays (`TONE_HELP_PAIRS`) has a native speaker's recording shipped in the app
 * (src/ui/norwegianToneClips.ts): its play button has no other voice to fall back on, so a word without one would
 * play nothing.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TONE_HELP_PAIRS } from '../src/tools/norwegian/hearing';

const FOLDER = 'assets/sounds/norwegian-tones';

describe('the Norwegian tone clips', () => {
  const words = TONE_HELP_PAIRS.flatMap((set) => set.words.map((w) => w.word));
  const source = readFileSync('src/ui/norwegianToneClips.ts', 'utf8');

  it('has one for every word on the sheet', () => {
    expect(words.length).toBeGreaterThan(0);
    for (const word of words) {
      expect(existsSync(`${FOLDER}/${word}.mp3`), `${word}.mp3 is in ${FOLDER}`).toBe(true);
      expect(source).toContain(`${word}: require('../../${FOLDER}/${word}.mp3')`);
      expect(source, `${word}'s speaker is credited`).toMatch(new RegExp(`'[^'\\n]*\\b${word}\\b[^'\\n]*recorded by`));
    }
  });

  it('ships none that no word plays', () => {
    expect(readdirSync(FOLDER).sort()).toEqual(words.map((w) => `${w}.mp3`).sort());
  });
});
