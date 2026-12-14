import { describe, expect, it } from 'vitest';
import { allReadings, firstReading, groupedReadingCount, readingCountLabel, readingPerSense, readingsOf } from '../../src/core/readings';

describe('a KanaReading with more than one reading', () => {
  it('reads one reading per line with the senses it belongs to', () => {
    expect(readingsOf('つらい (1)<br>からい (2, 3)')).toEqual([
      { reading: 'つらい', senses: [1] },
      { reading: 'からい', senses: [2, 3] },
    ]);
    expect(readingsOf('つらい（1）\nからい（2、3）')).toEqual([
      { reading: 'つらい', senses: [1] },
      { reading: 'からい', senses: [2, 3] },
    ]);
  });

  it('still reads a single reading, with or without alternatives', () => {
    expect(readingsOf('のぞく')).toEqual([{ reading: 'のぞく', senses: [] }]);
    expect(readingsOf('ひとつ、ひとつめ')).toEqual([{ reading: 'ひとつ、ひとつめ', senses: [] }]);
    expect(readingsOf('')).toEqual([]);
    expect(readingsOf(undefined)).toEqual([]);
  });

  it('gives the reading a card is read as, never a bracket or the second line', () => {
    expect(firstReading('つらい (1)<br>からい (2, 3)')).toBe('つらい');
    expect(firstReading('ひとつ、ひとつめ')).toBe('ひとつ');
    expect(firstReading('')).toBe('');
  });

  it('lists every reading and alternative once, for a typed answer', () => {
    expect(allReadings('つらい (1)<br>からい (2, 3)')).toEqual(['つらい', 'からい']);
    expect(allReadings('ひと、ふた<br>ひと')).toEqual(['ひと', 'ふた']);
  });

  it('says which reading each sense takes, only when they cover every sense once', () => {
    expect(readingPerSense('つらい (1)<br>からい (2, 3)', 3)).toEqual(['つらい', 'からい', 'からい']);
    expect(readingPerSense('つらい (1)<br>からい (3)', 3)).toBeNull(); // sense 2 has none
    expect(readingPerSense('つらい (1, 2)<br>からい (2, 3)', 3)).toBeNull(); // sense 2 has two
    expect(readingPerSense('つらい (1)<br>からい (4)', 3)).toBeNull(); // no sense 4
    expect(readingPerSense('つらい<br>からい', 2)).toBeNull(); // no senses named
    expect(readingPerSense('つらい (1)', 1)).toBeNull();
    expect(readingPerSense('つらい (1)<br>からい (2)', 1)).toBeNull(); // the Meaning isn't numbered
  });

  it('counts readings for the front only from two', () => {
    expect(readingCountLabel(1)).toBeNull();
    expect(readingCountLabel(2)).toBe('2 readings');
    expect(groupedReadingCount('つらい (1)<br>からい (2, 3)', 3)).toBe(2);
    expect(groupedReadingCount('つらい (1)<br>からい (3)', 3)).toBe(0);
    expect(groupedReadingCount('のぞく', 2)).toBe(0);
  });
});
