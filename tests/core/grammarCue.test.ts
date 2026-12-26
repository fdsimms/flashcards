import { describe, expect, it } from 'vitest';
import { grammarCue, grammarPoint } from '../../src/core/grammar';
import { frameSaying } from '../../src/tools/frames';
import { framesOfPoint } from '../../src/tools/grammarCards';
import { GRAMMAR_STEPS } from '../../src/tools/skills';
import { heardQuestion, sayQuestion } from '../../src/tools/weeklyTest';

const cueOf = (id: string) => grammarCue(grammarPoint(id)!);
const wordsOf = (text: string) => text.toLowerCase().match(/\p{L}+/gu) ?? [];

/** English words in a cue that the language spells the same, so there is no saying it in English without them. */
const SAME_WORD: Record<string, string[]> = { 'de.place': ['in'], 'nb.i_paa': ['under'] };

describe('what a grammar card calls its point before the answer', () => {
  it('leaves out the words being asked for', () => {
    expect(cueOf('th.ongoing')).toBe('in the middle of');
    expect(cueOf('th.classifiers')).toBe('Classifiers');
    expect(cueOf('es.preterite')).toBe('Preterite');
    expect(cueOf('es.plural')).toBe('Plural nouns');
    expect(cueOf('ja.te_iru')).toBe('be doing');
  });

  it('has none for a point named only by its word', () => {
    expect(grammarCue({ name: 'ている', wordNamed: true })).toBeUndefined();
  });

  it('is there for every point with a card, in English, with no word of its answers', () => {
    const wrong: string[] = [];
    for (const { language, point } of GRAMMAR_STEPS) {
      const cue = cueOf(point);
      if (!cue) { wrong.push(`${point} needs a cue`); continue; }
      if (/[^\p{Script=Latin}\p{Script=Common}]/u.test(cue)) wrong.push(`${point}: "${cue}" isn't in English`);
      const said = new Set(framesOfPoint(language, point, true).flatMap((f) => wordsOf(JSON.stringify(frameSaying(language, f)!.pattern.text))));
      const given = wordsOf(cue).filter((w) => said.has(w) && !SAME_WORD[point]?.includes(w));
      if (given.length) wrong.push(`${point}: "${cue}" gives away ${given.join(', ')}`);
    }
    expect(wrong).toEqual([]);
  });

  it('goes with a weekly test sentence to type, not one to hear or one with no point', () => {
    const sentence = { key: 'k', english: "I'm eating right now.", text: 'กำลังกิน' };
    expect(sayQuestion({ ...sentence, point: 'th.ongoing' }, 'Thai').cue).toBe('in the middle of');
    expect(sayQuestion({ ...sentence, label: 'Sentences' }, 'Thai')).not.toHaveProperty('cue');
    expect(heardQuestion({ ...sentence, point: 'th.ongoing' })).not.toHaveProperty('cue');
  });

  it("tells a language's points apart", () => {
    const seen = new Map<string, string>();
    const same: string[] = [];
    for (const { language, point } of GRAMMAR_STEPS) {
      const key = `${language} ${cueOf(point)?.toLowerCase()}`;
      if (seen.has(key)) same.push(`${seen.get(key)} and ${point}: "${cueOf(point)}"`);
      seen.set(key, point);
    }
    expect(same).toEqual([]);
  });
});
