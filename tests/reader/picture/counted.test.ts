import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { COUNT_WORDS, COUNTED, COUNTED_IDS, countedBy, drawingFor, drawingId, romanOf, someOf } from '../../../src/reader/picture/counted';

const ROOT = join(__dirname, '../../..');
const FILE = join(ROOT, 'src/reader/picture/lessonDrawings.json');
const DRAWINGS = JSON.parse(readFileSync(join(ROOT, 'server/speech/franki_speech/drawings.json'), 'utf8')) as Record<string, string>;
const COUNTING = readFileSync(join(ROOT, 'server/reader/src/franki_reader/counting.py'), 'utf8');

describe('what a lesson counts', () => {
  it("is drawn as it is on the cards (npm run catalog:lesson)", () => {
    const written = `{\n${[...new Set(COUNTED_IDS.map(drawingId))].sort().map((id) => `${JSON.stringify(id)}: ${JSON.stringify(DRAWINGS[id])}`).join(',\n')}\n}\n`;
    if (process.env.UPDATE_LESSON_DRAWINGS) writeFileSync(FILE, written);
    expect(existsSync(FILE) && readFileSync(FILE, 'utf8')).toBe(written);
    for (const id of COUNTED_IDS) expect(drawingFor(id) || process.env.UPDATE_LESSON_DRAWINGS, id).toBeTruthy();
  });

  it('is counted by the server with the same word', () => {
    for (const id of COUNTED_IDS) {
      const { thing, word } = COUNTED[id], words = COUNTING.match(new RegExp(`^ {8}"${thing}": "([^"]+)"`, 'm'))?.[1];
      // The first is the usual one, which is what's taught.
      expect(words?.split(' ')[0], id).toBe(word);
    }
  });

  it('has three things for each word, each with how it sounds', () => {
    for (const word of COUNT_WORDS) { expect(countedBy(word).length, word).toBeGreaterThanOrEqual(3); expect(romanOf(word), word).not.toBe(''); }
  });

  it('says how many in English', () => {
    expect([someOf('mango', 3), someOf('mango', 1), someOf('water', 2), someOf('juice', 4)]).toEqual(['three mangoes', 'one mango', 'two glasses of water', 'four orange juices']);
  });
});
