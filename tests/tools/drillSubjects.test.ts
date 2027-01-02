import { afterEach, describe, expect, it } from 'vitest';
import type { Chat } from '../../src/reader/situations';
import type { Drill } from '../../src/reader/picture/drill';
import type { LessonMarks } from '../../src/reader/picture/lesson';
import { setCorrectedPoints } from '../../src/tools/correctedPoints';
import { answersHad, drillAgain, firstPicked, makeDrill, MORE, offers, picksUses, readDrillMarks, readRounds, roundsFor, typedSubject, usesLead, usesPicked, wholeSubject, withDrill, type DrillMark, type Subject } from '../../src/tools/drillSubjects';
import { grammarBook } from '../../src/tools/grammarBook/book';
import { drill, round, use } from '../support/drills';

afterEach(() => setCorrectedPoints([]));
const LEO = typedSubject('แล้ว')!;
const said = (...hows: [number, 'own' | 'help'][]): Chat => ({ lines: [{ speaker: 'them', turn: { drilled: { heard: 'start', asks: hows[0]![0], help: 0, tries: 0 } } }, ...hows.map(([, how], i) => ({ speaker: 'them', turn: { drilled: { heard: 'right', asks: hows[i + 1]?.[0] ?? null, help: 0, tries: 0, how } } }))] }) as unknown as Chat;
const mark = (subject: Subject, went: DrillMark['went'], at = 1): DrillMark => ({ subject, at, went });
const point = (of: string) => ({ language: 'th' as const, point: of, written: 'a', corrected: 'b', at: '2026-12-20T10:00:00Z' });
const counting = () => offers([], {}).rest.find((o) => o.word === 'Counting things')!.subject!;

describe('what there is to drill', () => {
  it('has every use of every small word, each example with what has to be said in it', () => {
    const words = grammarBook('th')!.smallWords!;
    expect(words.length).toBeGreaterThan(5);
    for (const { word } of words) {
      const s = typedSubject(` ${word} `)!;
      for (const u of s.uses) {
        let from = 0;
        for (const part of u.word.split('...')) { const at = u.text.indexOf(part, from); expect(at, `${u.word} in ${u.text}`).toBeGreaterThanOrEqual(0); from = at + part.length; }
        expect(u.key).toMatch(/^[\w-]{1,20}$/);
        expect(Math.max(...[u.word, u.means, u.text, u.english, u.where].map((t) => t.length)), word).toBeLessThanOrEqual(80);
      }
    }
    for (const u of counting().uses) { expect(u.text).toContain(u.word); expect(u.key).toMatch(/^[\w-]{1,20}$/); }
    expect(typedSubject('อยาก')).toBeUndefined();
  });

  it('puts what was hard lately first, each thing once', () => {
    const rest = offers([], {});
    expect([rest.hard, rest.lessons]).toEqual([[], []]);
    expect(rest.rest.map((o) => o.word)).toContain('แล้ว');
    const page = LEO && grammarBook('th')!.smallWords!.find((w) => w.word === 'แล้ว')!.pages[0]!;
    setCorrectedPoints([point(page), point('th.if')]);
    const got = offers([mark({ word: 'อยาก', means: 'to want to', uses: [use('a', { text: 'อยากกิน' })] }, { a: 'help' })], {});
    expect(got.hard.map((o) => o.word).slice(0, 2)).toEqual(['อยาก', 'แล้ว']);
    expect(got.hard[0]!.about).toBe('You needed help with อยากกิน.');
    // A grammar page with no small word of its own: Claude finds what to drill of it.
    expect(got.hard[2]).toMatchObject({ typed: expect.stringContaining(got.hard[2]!.word) });
    expect(got.hard[2]!.typed!.length).toBeLessThanOrEqual(100);
    expect(got.rest.some((o) => o.word === 'แล้ว' || o.word === 'อยาก')).toBe(false);
  });

  it('offers what a lesson taught, and what was typed before', () => {
    const lessons = { ใบ: { how: 'help', at: 1 }, ลูก: { how: 'own', at: 1 } } as unknown as LessonMarks;
    const got = offers([mark({ word: 'อยาก', means: 'to want to', uses: [use('a')] }, { a: 'own' })], lessons);
    expect(got.lessons).toMatchObject([{ word: 'Counting at the market', about: 'You needed help with ใบ.' }]);
    expect(got.rest.some((o) => o.word === 'Counting things')).toBe(false);
    expect(got.rest.some((o) => o.word === 'อยาก')).toBe(true);
    const s = got.lessons[0]!.subject!;
    expect(firstPicked(s, [], lessons).map((k) => s.uses.find((u) => u.key === k)!.word)).toEqual(['ใบ']);
    expect(firstPicked(s, [], {})).toHaveLength(3);
  });

  it('starts with the uses furthest apart, or the ones that needed help', () => {
    expect(firstPicked(LEO, [], {})).toEqual(['done', 'nomore', 'then']);
    expect(firstPicked(LEO, [mark(LEO, { then: 'help', done: 'own' })], {})).toEqual(['then']);
    const ten = typedSubject(grammarBook('th')!.smallWords!.find((w) => w.word !== 'แล้ว' && w.uses.length > 3)!.word)!;
    expect(firstPicked(ten, [], {})).toEqual(ten.uses.slice(0, 3).map((u) => u.key));
  });

  it('says how many jobs it does', () => {
    expect(usesLead(LEO)).toBe('It does seven jobs. Start with a few.');
    expect(usesLead({ word: 'x', means: 'y', uses: [use('a'), use('b')] })).toBe('It does two jobs.');
    expect(usesLead(counting())).toMatch(/^Here are \w+, and what each one counts\.$/);
    expect([picksUses(LEO), picksUses({ word: 'x', means: 'y', uses: [use('a')] })]).toEqual([true, false]);
  });
});

describe('making one', () => {
  const out = (rounds: object[]) => ({ rounds, drawings: {} }) as unknown as Parameters<typeof readRounds>[0];
  it('asks for about as many rounds as the time has room for, and no more than the server writes', () => {
    expect(roundsFor(3, 5)).toEqual({ each: 4, mixed: 6 });
    expect(roundsFor(3, 10)).toEqual({ each: 8, mixed: 10 });
    for (const length of [5, 10, 'stop'] as const) for (let n = 1; n <= 8; n++) { const { each } = roundsFor(n, length); expect(each).toBeGreaterThan(1); expect(each).toBeLessThanOrEqual(24); }
    expect(MORE).toBeGreaterThan(4);
  });

  it('keeps the uses picked in their order, and the others for the next time', () => {
    const s: Subject = { word: 'อยาก', means: 'to want to', uses: [use('a'), use('b'), use('c')] };
    const d = makeDrill(s, ['c', 'a'], 10, out([round('a', 1), round('c', 2), round('b', 3)].map((r) => ({ ...r, words: [] }))));
    expect([d.uses.map((u) => u.key), d.rest.map((u) => u.key), d.rounds.map((r) => r.use), d.length]).toEqual([['a', 'c'], ['b'], ['a', 'c'], 10]);
    expect(wholeSubject(d).uses.map((u) => u.key)).toEqual(['a', 'c', 'b']);
    expect(drillAgain(d, [d.uses[1]!])).toMatchObject({ subject: { word: 'อยาก' }, picked: ['c'], length: 10 });
    expect(answersHad(d)).toEqual(['ตอบ 1', 'ตอบ 2']);
  });

  it('has all the uses of a small word again, though only some were drilled', () => {
    const d: Drill = drill({ uses: usesPicked(LEO, ['done']), rest: [] });
    expect(wholeSubject(d)).toEqual(LEO);
    expect(drillAgain(d).picked).toEqual(['done']);
    expect(wholeSubject({ ...d, word: 'Counting things' })).toEqual(counting());
  });

  it('leaves out a sentence where the small word does something else, unless there is no other', () => {
    const last = ['ปีที่แล้ว'].map((t) => ({ text: t, gloss: 'last year' })), eaten = [{ text: 'กิน', gloss: 'eat' }, { text: 'แล้ว', gloss: 'already' }];
    const wrong = { ...round('done', 1), words: [{ text: 'ปี', gloss: 'year' }, { text: 'ที่', gloss: 'at' }, { text: 'แล้ว', gloss: 'last' }] }, right = { ...round('done', 2), words: eaten };
    const s = { word: 'แล้ว', uses: LEO.uses };
    expect(readRounds(out([wrong, right]), s).rounds.map((r) => r.answer)).toEqual(['ตอบ 2']);
    expect(readRounds(out([wrong]), s).rounds).toHaveLength(1);
    expect(readRounds(out([{ ...round('last', 3), words: last }]), s).rounds).toHaveLength(1);
  });
});

describe('what is kept of it', () => {
  it('has how each use went last, with the ones drilled another time', () => {
    const s: Subject = { word: 'อยาก', means: 'to want to', uses: [use('done'), use('nomore'), use('then')] }, d = drill({ word: 'อยาก', means: 'to want to' });
    const first = withDrill([mark(s, { then: 'help', done: 'help' })], said([0, 'own'], [2, 'help']), d, 9);
    expect(first).toHaveLength(1);
    expect(first[0]).toMatchObject({ at: 9, went: { then: 'help', done: 'own', nomore: 'help' } });
    expect(first[0]!.subject.uses.map((u) => u.key)).toEqual(['done', 'nomore', 'then']);
    expect(readDrillMarks(JSON.parse(JSON.stringify(first)))).toEqual(first);
  });

  it('keeps nothing of one nobody answered, and reads nothing that is not one', () => {
    const before = [mark(LEO, { done: 'own' })];
    expect(withDrill(before, { lines: [] }, drill(), 9)).toEqual(before);
    expect([readDrillMarks(null), readDrillMarks([null, {}, { subject: { word: 'x', means: 'y', uses: [{}] }, at: 1 }])]).toEqual([[], []]);
  });
});
