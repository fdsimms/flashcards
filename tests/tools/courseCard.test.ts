import { describe, expect, it } from 'vitest';
import { courseRows, unitPlace, wordsToAdd } from '../../src/tools/courseCard';
import { courseProgress } from '../../src/tools/courses';

describe("Today's course card", () => {
  const p = courseProgress('pl', 'Polski', [], [])!;

  it('lists the words, the grammar, the frames and the scene, saying what each is waiting on', () => {
    const cafe = courseRows(p.units[2]);
    expect(cafe.map((r) => r.title)).toEqual(['Words', 'Sentence: I want to ___.', 'Sentence: I need to ___.', 'Sentence: I can ___.', 'Situations']);
    const hello = courseRows({ ...p.units[0], points: [{ point: 'pl.czy', state: 'waiting' }] });
    expect(hello[1]).toMatchObject({ title: 'Grammar: Questions with czy', detail: 'Starts in Review once its turn comes', done: false, missing: false });
    expect(courseRows(p.units[0])[1]).toMatchObject({ detail: 'Not in your deck. Add it in Skill cards.', missing: true });
    expect(hello[0]).toMatchObject({ detail: '0 of 20 studied', missing: true });
    expect(hello.at(-1)).toMatchObject({ kind: 'scene', detail: 'Meeting someone for the first time' });
    expect(wordsToAdd(p.units[0])).toBe(20);
  });

  it('says which unit of how many, and nothing once every unit is done', () => {
    expect(unitPlace(p)).toBe('Unit 1 of 24');
    expect(unitPlace({ ...p, current: undefined })).toBeUndefined();
  });
});
