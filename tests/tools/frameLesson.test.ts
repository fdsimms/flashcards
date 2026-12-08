import { describe, expect, it } from 'vitest';
import { FRAME_PATTERNS, frameSaying, type FrameFiller } from '../../src/tools/frames';
import { frameLessonExamples, frameLessonHead, FRAME_LESSON_EXAMPLES } from '../../src/tools/frameLesson';
import { MAX_LESSON, patternProblems, parseUserFrames } from '../../src/tools/userFrames';

const word = (id: string, text: string): FrameFiller => ({ id, text, meaning: `to ${text}`, categories: ['action'] });
const WORDS = [word('1', 'avouer'), word('2', 'partir'), word('3', 'venir'), word('4', 'manger')];
const seeded = (seed = 7) => { let state = seed; return () => { state = (state * 16807) % 2147483647; return state / 2147483647; }; };

describe("a frame's lesson", () => {
  it('shows a few sentences of the frame, each with a different word', () => {
    const out = frameLessonExamples('fr', 'planning', WORDS, seeded());
    expect(out).toHaveLength(FRAME_LESSON_EXAMPLES);
    expect(new Set(out.map((q) => q.filler.id)).size).toBe(FRAME_LESSON_EXAMPLES);
    expect(out.every((q) => q.frame === 'planning')).toBe(true);
  });

  it('shows fewer when the deck has fewer words that fit, and none when it has none', () => {
    expect(frameLessonExamples('fr', 'planning', WORDS.slice(0, 2), seeded())).toHaveLength(2);
    expect(frameLessonExamples('fr', 'planning', [], seeded())).toEqual([]);
  });

  it('splits the pattern around its slot and blanks the English', () => {
    const head = frameLessonHead('fr', 'planning')!;
    expect(head.before).toBe('Je compte ');
    expect(head.after).toBe('');
    expect(head.english).toContain('___');
    expect(head.english).not.toContain('{}');
  });

  it('carries the written lesson of the pattern when it has one', () => {
    expect(frameLessonHead('fr', 'planning')?.lesson).toMatch(/compter/);
    expect(frameLessonHead('fr', 'going-to')?.lesson).toBeUndefined();
    expect(frameLessonHead('fr', 'no-such-frame')).toBeUndefined();
  });

  it("has a lesson for a built-in pattern that passes the owner's own rules", () => {
    for (const [language, patterns] of Object.entries(FRAME_PATTERNS)) {
      for (const [id, p] of Object.entries(patterns ?? {})) {
        if (p.lesson === undefined) continue;
        expect(patternProblems(language, p), `${language} ${id}`).toEqual([]);
        expect(p.lesson.length).toBeLessThanOrEqual(MAX_LESSON);
        expect(frameSaying(language as 'fr', id)).toBeDefined();
      }
    }
  });
});

describe("a pattern's lesson text, from the owner's frames", () => {
  const base = { text: 'Je compte _' };
  it('is kept trimmed and refused when empty, too long or with an em dash', () => {
    expect(patternProblems('fr', { ...base, lesson: 'Short.' })).toEqual([]);
    expect(patternProblems('fr', { ...base, lesson: '  ' })).not.toEqual([]);
    expect(patternProblems('fr', { ...base, lesson: 'x'.repeat(MAX_LESSON + 1) })).not.toEqual([]);
    expect(patternProblems('fr', { ...base, lesson: 'One — two.' })).not.toEqual([]);
    const { frames } = parseUserFrames({ frames: [], patterns: { planning: { fr: { ...base, lesson: '  Say it like this.  ' } } } });
    expect(frames.patterns.planning.fr?.lesson).toBe('Say it like this.');
  });
});
