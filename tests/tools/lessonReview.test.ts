import { describe, expect, it } from 'vitest';
import { groupLesson, mixedPrompts } from '../../src/tools/conjugationTables';
import { isDrillQuestion, parseRounds, resumeOf, withMarks, withRight, withRound } from '../../src/tools/drillRound';
import { lessonIsReview, lessonRound, type LessonAnswer } from '../../src/tools/lessonReview';
import { DRILL_STEPS, drillStep, questionText } from '../../src/tools/skills';
import { verbGroup } from '../../src/tools/verbGroups';
import { teachingIn } from '../../src/tools/verbTeaching';
import { SPANISH, verbOf } from '../support/verbs';

const teaching = teachingIn('es', Object.values(SPANISH).map(verbOf), []);
const lesson = groupLesson(teaching, 'present', verbGroup('es', 'present', 'ar')!)!;
const step = drillStep('tense-es-present')!;
const at = new Date(2026, 10, 11, 12);
const answers: LessonAnswer[] = mixedPrompts('es', lesson, new Set(), () => 0.5).map((prompt, i) => ({
  prompt, ms: 1000, given: i ? prompt.asked.answers[0] : 'x', verdict: i ? 'right' : 'wrong',
}));
const kept = lessonRound('es', 'present', step, answers, teaching.verb, at);

describe('a lesson counting as its card', () => {
  it('counts for a card that asks the forms practiced, not for one that asks sentences', () => {
    expect(lessonIsReview(step, 'es', 'present')).toBe(true);
    expect(lessonIsReview(step, 'es', 'preterite')).toBe(false);
    for (const s of DRILL_STEPS.filter((d) => d.group === 'grammar' || d.group === 'frames')) expect(lessonIsReview(s, 'es', 'present')).toBe(false);
  });

  it('comes back on the card with every prompt marked and nothing left to ask', () => {
    let rounds = withRound({}, '7', '2026-11-11', step.id, kept.round);
    rounds = withMarks(withRight(rounds, '7', kept.right), '7', kept.marks, []);
    const back = parseRounds(JSON.parse(JSON.stringify(rounds)))['7'];
    const { marks, unasked } = resumeOf(back);
    expect(unasked).toEqual([]);
    expect(marks.map((m) => m.right)).toEqual(answers.map((a) => a.verdict === 'right'));
    expect(kept.right).toHaveLength(answers.length - 1);
  });

  it('keeps questions the card can show, and their practice records', () => {
    expect(kept.round.every(isDrillQuestion)).toBe(true);
    expect(questionText(kept.round[0], 'es')).toContain(answers[0].prompt.verb.entry);
    expect(kept.records.map((r) => r.correct)).toEqual(answers.map((a) => a.verdict === 'right'));
  });
});
