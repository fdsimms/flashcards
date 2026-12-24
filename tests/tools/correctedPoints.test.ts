import { afterEach, describe, expect, it } from 'vitest';
import { newSchedState } from '../../src/core/scheduler';
import type { Card, Note } from '../../src/core/types';
import { correctedPoints, parseCorrectedPoints, setCorrectedPoints } from '../../src/tools/correctedPoints';
import { noteRank } from '../../src/tools/drillOrder';
import { planSkillRelease } from '../../src/tools/skillRelease';
import { releasable } from '../../src/tools/skills';

const row = (language: string, kind: string, over: object = {}) => ({ language, kind, case: '', written: 'said', corrected: 'fixed', at: '2026-12-20T10:00:00Z', ...over });
afterEach(() => setCorrectedPoints([]));

describe('parseCorrectedPoints', () => {
  it("keeps a grammar point's mistake, and a case ending's as the lesson that teaches the case", () => {
    const got = parseCorrectedPoints([row('th', 'th.if'), row('pl', 'case', { case: 'accusative' })]);
    expect(got.map((p) => [p.language, p.point])).toEqual([['th', 'th.if'], ['pl', 'pl.accusative']]);
    expect(got[0]).toEqual({ language: 'th', point: 'th.if', written: 'said', corrected: 'fixed', at: '2026-12-20T10:00:00Z' });
  });

  it('leaves out what no lesson teaches, a second mistake on one point, and anything malformed', () => {
    expect(parseCorrectedPoints([row('th', 'word_order'), row('pl', 'case', { case: 'nonsense' }), row('xx', 'xx.if'), row('th', 'th.if', { at: 5 }), null])).toEqual([]);
    expect(parseCorrectedPoints([row('pl', 'pl.accusative', { corrected: 'newer' }), row('pl', 'case', { case: 'accusative', corrected: 'older' })]).map((p) => p.corrected)).toEqual(['newer']);
    expect(parseCorrectedPoints({})).toEqual([]);
    expect(parseCorrectedPoints(null)).toEqual([]);
  });

  it('is asked for by language, newest first', () => {
    setCorrectedPoints(parseCorrectedPoints([row('th', 'th.if'), row('pl', 'pl.past'), row('th', 'th.future')]));
    expect(correctedPoints('th').map((p) => p.point)).toEqual(['th.if', 'th.future']);
    expect(correctedPoints('es')).toEqual([]);
  });
});

describe('which lesson comes next', () => {
  const th = (point: string, over: Partial<Parameters<typeof releasable>[0][number]> = {}) => ({ id: point, stepId: `grammar-${point}`, language: 'th' as const, suspended: true, settled: false, ...over });

  it('starts a corrected point ahead of the ones before it, beside the one already waiting', () => {
    const [first, second, late] = [th('th.to_be'), th('th.have'), th('th.if', { corrected: 0 })];
    expect(releasable([first, second, late])).toEqual(['th.to_be', 'th.if']);
    expect(releasable([{ ...first, suspended: false, fresh: true }, second, late])).toEqual(['th.if']);
  });

  it('starts the newest one first, and the next once that has been answered', () => {
    const [a, b] = [th('th.if', { corrected: 0 }), th('th.future', { corrected: 1 })];
    const answered = th('th.particles', { suspended: false, fresh: true });
    expect(releasable([answered, b, a])).toEqual(['th.if']);
    expect(releasable([answered, b, { ...a, suspended: false, fresh: true }])).toEqual([]);
    expect(releasable([answered, b, { ...a, suspended: false, fresh: false }])).toEqual(['th.future']);
    expect(releasable([answered, { ...b, atOnce: 2 }, { ...a, atOnce: 2 }])).toEqual(['th.future', 'th.if']);
  });

  it("never starts one whose words the deck doesn't know, or one the learner stopped, and those hold nothing back", () => {
    const missing = ['2 more action words'];
    expect(releasable([th('th.if', { corrected: 0, missing })])).toEqual([]);
    expect(releasable([th('th.if', { corrected: 0, setAside: 'stopped' }), th('th.future', { corrected: 1 })])).toEqual(['th.future']);
    expect(releasable([th('th.if', { corrected: 0, missing }), th('th.future', { corrected: 1 })])).toEqual(['th.future']);
    expect(releasable([th('th.if', { corrected: 0, paused: true })])).toEqual([]);
  });

  it("gets the day's first place for a new drill", () => {
    const note = (step: string) => ({ tags: ['skill', `skill::drill::${step}`, 'skill::lang::th'] });
    expect(noteRank(note('grammar-th.if'))).toBeGreaterThan(noteRank(note('grammar-th.particles')));
    setCorrectedPoints(parseCorrectedPoints([row('th', 'th.if'), row('th', 'th.future')]));
    expect(noteRank(note('grammar-th.if'))).toBeLessThan(noteRank(note('grammar-th.future')));
    expect(noteRank(note('grammar-th.future'))).toBeLessThan(noteRank(note('grammar-th.particles')));
  });

  it('is what a review session releases', () => {
    const NOW = new Date(2026, 11, 23, 12);
    const notes: Note[] = [
      ...['th.particles', 'th.want'].map((p): Note => ({ id: p, deck: 'Thai::Skills', model: 'Basic', fields: { Front: p, Back: '' }, tags: ['skill', `skill::drill::grammar-${p}`, 'skill::lang::th'] })),
      ...Object.entries({ อยาก: 'to want to', กิน: 'to eat', ดื่ม: 'to drink', นอน: 'to sleep', อ่าน: 'to read', เขียน: 'to write', ทำงาน: 'to work' }).map(([w, meaning]): Note => ({ id: w, deck: 'Thai', model: 'Omnilanguage', tags: ['pos::verb', 'cat::action'], fields: { Entry: w, Meaning: meaning, Language: 'thai' } })),
    ];
    const cards = notes.map((n): Card => ({
      id: `c-${n.id}`, noteId: n.id, kind: 'forward', suspended: n.tags.includes('skill'),
      sched: n.tags.includes('skill') ? newSchedState(NOW) : { ...newSchedState(NOW), state: 2, scheduledDays: 20, stability: 20, difficulty: 5, reps: 5, due: new Date(2026, 11, 30, 12).toISOString(), lastReview: new Date(2026, 11, 10, 12).toISOString() },
    } as Card));
    const released = () => planSkillRelease({ cards, notes: new Map(notes.map((n) => [n.id, n])), paused: () => false, drills: { perDay: () => 1 }, now: NOW, dayStartsAtHour: 4 })?.release.map((c) => c.noteId) ?? [];
    expect(released()).not.toContain('th.want');
    setCorrectedPoints(parseCorrectedPoints([row('th', 'th.want')]));
    expect(released()).toContain('th.want');
  });
});
