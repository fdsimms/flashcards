import { describe, expect, it } from 'vitest';
import { explanationBlocks } from '../../src/core/grammar';
import { FRAME_PATTERNS, frameSaying, type FrameFiller } from '../../src/tools/frames';
import { frameLessonExamples, frameLessonHead, LESSON_EXAMPLES, wordKind } from '../../src/tools/frameLesson';
import { MAX_LESSON, patternProblems, parseUserFrames } from '../../src/tools/userFrames';

const word = (id: string, text: string, meaning: string): FrameFiller => ({ id, text, meaning, categories: ['action'] });
const WORDS = [word('1', 'voyager', 'to travel'), word('2', 'partir', 'to leave'), word('3', 'venir', 'to come'), word('4', 'manger', 'to eat')];
const seeded = (seed = 7) => { let state = seed; return () => { state = (state * 16807) % 2147483647; return state / 2147483647; }; };

describe("a frame's lesson", () => {
  it('shows a few sentences of the frame, each with a different word', () => {
    const out = frameLessonExamples('fr', 'planning', WORDS, [], seeded());
    expect(out).toHaveLength(LESSON_EXAMPLES);
    expect(new Set(out.map((q) => q.filler.id)).size).toBe(LESSON_EXAMPLES);
    expect(out.every((q) => q.frame === 'planning')).toBe(true);
  });

  it('shows fewer when the deck has fewer words that fit, and none when it has none', () => {
    expect(frameLessonExamples('fr', 'planning', WORDS.slice(0, 2), [], seeded())).toHaveLength(2);
    expect(frameLessonExamples('fr', 'planning', [], [], seeded())).toEqual([]);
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

  it('opens with what a built-in pattern is for, then shows it in a sentence with its English', () => {
    const wrong = Object.entries(FRAME_PATTERNS).flatMap(([language, patterns]) => Object.entries(patterns ?? {}).filter(([, p]) => {
      if (p.lesson === undefined) return false;
      const blocks = explanationBlocks(p.lesson);
      const examples = blocks.flatMap((b) => (b.kind === 'examples' ? b.examples : []));
      return blocks[0].kind !== 'text' || blocks[1]?.kind !== 'examples' || examples.some((e) => !e.english) || /^> /m.test(blocks.map((b) => (b.kind === 'text' ? b.runs.map((r) => r.text).join('') : '')).join('\n'));
    }).map(([id]) => `${language} ${id}`));
    expect(wrong).toEqual([]);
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

describe("a lesson's examples and the round they open", () => {
  const person = (text: string, form: string): FrameFiller => ({ id: text, text, meaning: text, categories: ['person'], noun: 'count', forms: { 'instrumental · singular': { text: form } } });
  // Mostly feminine, as a family is: three examples drawn at random are often all in -ą.
  const FAMILY = [person('mama', 'mamą'), person('siostra', 'siostrą'), person('babcia', 'babcią'), person('ciocia', 'ciocią'), person('żona', 'żoną'), person('córka', 'córką'),
    person('brat', 'bratem'), person('syn', 'synem'), person('dziecko', 'dzieckiem'), person('pies', 'psem')];
  const asks = (...words: string[]) => words.map((w) => ({ frame: 'go-with', filler: FAMILY.find((f) => f.text === w)! }));
  const kinds = (qs: { frame: string; filler: FrameFiller }[]) => new Set(qs.map((q) => wordKind('pl', q)));

  it('tells kinds of word apart by the ending the form swaps', () => {
    expect(wordKind('pl', asks('mama')[0])).toBe(wordKind('pl', asks('córka')[0]));
    expect(wordKind('pl', asks('brat')[0])).toBe(wordKind('pl', asks('syn')[0]));
    expect(kinds(asks('mama', 'brat', 'dziecko', 'pies')).size).toBe(4);
    // A word both end with isn't the ending, and a pattern that takes the word as it is has one kind.
    const verb = (text: string, form: string): FrameFiller => ({ id: text, text, meaning: 'to do', categories: ['action'], aspect: 'imperfective', forms: { 'present · ja': { text: form } } });
    expect(wordKind('pl', { frame: 'i-am-doing', filler: verb('bawić się', 'bawię się') })).toBe(wordKind('pl', { frame: 'i-am-doing', filler: verb('mówić', 'mówię') }));
    expect(new Set(WORDS.map((filler) => wordKind('fr', { frame: 'planning', filler }))).size).toBe(1);
  });

  it('shows every kind of word the round asks, with a word it does not ask', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const asked = asks('mama', 'brat', 'dziecko');
      const out = frameLessonExamples('pl', 'go-with', FAMILY, asked, seeded(seed));
      expect(out).toHaveLength(LESSON_EXAMPLES);
      for (const k of kinds(asked)) expect(kinds(out)).toContain(k);
      expect(out.map((q) => q.filler.text)).not.toContain('mama');
      expect(out.map((q) => q.filler.text)).not.toContain('brat');
      // The only word of its kind is shown itself.
      expect(out.map((q) => q.filler.text)).toContain('dziecko');
    }
  });

  it('shows one more when the round asks four kinds', () => {
    const asked = asks('mama', 'brat', 'dziecko', 'pies');
    const out = frameLessonExamples('pl', 'go-with', FAMILY, asked, seeded());
    expect(out).toHaveLength(4);
    expect(kinds(out)).toEqual(kinds(asked));
  });

  it('spends what is left on kinds the round does not ask', () => {
    for (let seed = 1; seed <= 40; seed++) expect(kinds(frameLessonExamples('pl', 'go-with', FAMILY, asks('mama', 'siostra', 'żona'), seeded(seed))).size).toBe(3);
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
