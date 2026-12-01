import { describe, expect, it } from 'vitest';
import { grammarPoint } from '../../src/core/grammar';
import { cardAnswers, drillPrompts, drillResults, formsPracticeDetail, hasDrill, missingNote, namesAnswer, practiceKinds, type GrammarAnswer } from '../../src/core/grammarDrills';

const H = 4;
const day = (d: number) => new Date(2026, 10, d, H);
const at = (d: number, h = 12) => new Date(2026, 10, d, h).toISOString();
/** A drill on a point: `right` of `total` answered right, on day `d`. */
function drill(pointId: string, id: string, d: number, right: number, total = 5): GrammarAnswer[] {
  return Array.from({ length: total }, (_, i) => ({ pointId, drillId: id, kind: 'gap', correct: i < right, answeredAt: at(d, 12) }));
}

describe("what a point's page says of its practice", () => {
  it("says what Forms practice asks on a point's forms", () => {
    expect(formsPracticeDetail(['past'])).toBe('Conjugate past verbs.');
    expect(formsPracticeDetail(['genitive'])).toBe('Put words in the genitive.');
  });

  it("keeps a grammar card's sentences as answers, once a study day", () => {
    const when = new Date(2026, 10, 12, 9);
    const got = cardAnswers('ja.tai', '77', '2026-11-12', [true, false, true, true], when, []);
    expect(got.map((a) => [a.pointId, a.drillId, a.kind, a.correct])).toEqual([
      ['ja.tai', 'card-77-2026-11-12', 'card', true], ['ja.tai', 'card-77-2026-11-12', 'card', false],
      ['ja.tai', 'card-77-2026-11-12', 'card', true], ['ja.tai', 'card-77-2026-11-12', 'card', true],
    ]);
    // Each at its own instant: the server keeps one answer per point, drill and time.
    expect(new Set(got.map((a) => a.answeredAt)).size).toBe(4);
    expect(drillResults('ja.tai', got, day(1))).toEqual({ answers: 4, right: 3 });
    // The card back the same day (after Again, or an undo) adds nothing; the next day does.
    expect(cardAnswers('ja.tai', '77', '2026-11-12', [true], when, got)).toEqual([]);
    expect(cardAnswers('ja.tai', '77', '2026-11-13', [true], when, got)).toHaveLength(1);
    expect(cardAnswers('ja.tai', '78', '2026-11-12', [true], when, got)).toHaveLength(1);
  });

  it("counts a point's drill answers since a time", () => {
    const answers = [...drill('es.preterite', 'a', 1, 2, 3), ...drill('es.preterite', 'b', 10, 4)];
    expect(drillResults('es.preterite', answers, day(5))).toEqual({ answers: 5, right: 4 });
  });
});

describe("a drill's questions as the screen asks them", () => {
  const random = () => 0.5;

  it('asks which point a line read uses, from its name and its related ones', () => {
    const [p] = drillPrompts([{ kind: 'which', point: 'es.preterite', line: 'Ayer Fuimos al mercado.', words: ['fuimos'], english: 'Yesterday we went.', title: 'Al mercado', choices: ['es.preterite', 'es.imperfect', 'es.present_perfect'] }], random);
    expect(p).toMatchObject({ kind: 'which', before: 'Ayer ', middle: 'Fuimos', after: ' al mercado.', answer: 'Preterite', source: 'From Al mercado', typable: false });
    expect([...p.choices].sort()).toEqual(['Imperfect', 'Present perfect', 'Preterite']);
  });

  it('underlines the matched word itself, not the same letters inside another word', () => {
    const [p] = drillPrompts([{ kind: 'which', point: 'es.preterite', line: 'Fuera de casa, fue al mercado.', words: ['fue'], english: '', title: 'T', choices: ['es.preterite', 'es.imperfect'] }], random);
    expect(p).toMatchObject({ before: 'Fuera de casa, ', middle: 'fue', after: ' al mercado.' });
  });

  it('fills a gap, naming the point and the hint, but not a Thai point, which would give it away', () => {
    const [es, th] = drillPrompts([
      { kind: 'gap', id: 1, point: 'es.preterite', before: 'Ayer ', answer: 'fuimos', after: ' al mercado.', english: 'Yesterday we went.', wrong: ['íbamos', 'vamos', 'iremos'], hint: 'ir, nosotros' },
      { kind: 'gap', id: 2, point: 'th.ever', before: 'คุณ', answer: 'เคย', after: 'ไปเชียงใหม่ไหม', english: 'Have you ever been to Chiang Mai?', wrong: ['กำลัง', 'จะ', 'ต้อง'], hint: '' },
    ], random);
    expect(es).toMatchObject({ label: 'Preterite · ir, nosotros', answer: 'fuimos', typable: true });
    expect([...es.choices].sort()).toEqual(['fuimos', 'iremos', 'vamos', 'íbamos']);
    expect(th.label).toBe('');
  });

  it('leaves out a point name that contains the answer, in any language', () => {
    const [el] = drillPrompts([
      { kind: 'gap', id: 4, point: 'el.na', before: 'Προσπαθώ ', answer: 'να', after: ' γράψω ένα ποίημα.', english: 'I am trying to write a poem.', wrong: ['και', 'θα', 'πως'], hint: '' },
    ], random);
    expect(el.label).toBe('');
  });

  it('leaves out a point name holding a word of a longer answer, but not English that happens to be in it', () => {
    const gap = (point: string, answer: string, hint: string) =>
      drillPrompts([{ kind: 'gap', id: 5, point, before: '', answer, after: '', english: '', wrong: ['x'], hint }], random)[0].label;
    expect(gap('el.tha', 'θα πάμε', 'πάω, εμείς')).toBe('πάω, εμείς');
    expect(gap('ja.te_iru', '食べている', '食べる')).toBe('食べる');
    expect(gap('ru.future', 'буду читать', 'читать, я')).toBe('читать, я');
    expect(gap('pl.future', 'będę czytać', 'czytać, ja')).toBe('czytać, ja');
    expect(gap('nb.past', 'passet', 'passe')).toBe('Past tense · passe');
    expect(namesAnswer('Past tense', 'pastaen')).toBe(false);
  });

  it("leaves out a question it can't ask", () => {
    expect(drillPrompts([
      { kind: 'which', point: 'es.preterite', line: 'Hoy como.', words: ['fuimos'], english: '', title: '', choices: ['es.preterite', 'es.imperfect'] },
      { kind: 'gap', id: 3, point: 'es.gone', before: '', answer: 'x', after: '', english: '', wrong: [], hint: '' },
    ])).toEqual([]);
  });

  it('says why a point got no questions', () => {
    expect(missingNote([], true)).toBeUndefined();
    expect(missingNote(['es.preterite', 'es.imperfect'], true)).toBe("No questions for Preterite and Imperfect yet. They're being written now, so try again in a minute.");
    expect(missingNote(['es.preterite'], false)).toContain('add a Claude key');
  });
});

describe('what a point can be practiced with', () => {
  const kinds = (id: string) => practiceKinds(grammarPoint(id)!);

  it('gives a point named after its word practice against its rivals, not a question naming it', () => {
    expect(kinds('th.already')).toEqual(['contrast']);
    expect(kinds('el.na')).toEqual(['contrast']);
  });

  it('gives a word-named point with no word beside it nothing to practice', () => {
    expect(kinds('th.must')).toEqual([]);
    expect(hasDrill('th.must')).toBe(false);
    expect(hasDrill('th.already')).toBe(true);
  });

  it('gives the others questions, and Forms practice when they have forms', () => {
    expect(kinds('es.preterite')).toEqual(['questions', 'forms']);
    expect(kinds('de.perfect')).toEqual(['questions', 'forms']);
    expect(kinds('de.passive')).toEqual(['questions']);
  });

  it('has no drill for a point with nothing to practice', () => {
    expect(hasDrill('th.must')).toBe(false);
    expect(hasDrill('th.already')).toBe(true);
  });
});

describe("a drill on a point named after its word", () => {
  it('never asks which point a line uses, even from a server that sends one', () => {
    expect(drillPrompts([
      { kind: 'which', point: 'th.already', line: 'วันนี้ดึกแล้ว', words: ['แล้ว'], english: '', title: 'x', choices: ['th.already', 'th.ever'] },
    ])).toEqual([]);
  });

  it("counts a rival word's question for the point whose drill it is", () => {
    const [own, rival] = drillPrompts([
      { kind: 'gap', id: 1, point: 'th.already', for: 'th.already', before: 'กินข้าว', answer: 'แล้ว', after: '', english: 'Ate already.', wrong: ['เคย', 'จะ', 'กำลัง'], hint: '' },
      { kind: 'gap', id: 2, point: 'th.ever', for: 'th.already', before: 'ฉัน', answer: 'เคย', after: 'ไปภูเก็ต', english: 'I have been to Phuket.', wrong: ['แล้ว', 'จะ', 'กำลัง'], hint: '' },
    ]);
    expect(own.pointId).toBe('th.already');
    expect(rival).toMatchObject({ pointId: 'th.already', answer: 'เคย', label: '' });
  });

  it('leaves a gap on its own point when no point is named', () => {
    const [q] = drillPrompts([{ kind: 'gap', id: 3, point: 'es.preterite', before: 'Ayer ', answer: 'fui', after: '.', english: '', wrong: ['iba', 'voy', 'iré'], hint: '' }]);
    expect(q.pointId).toBe('es.preterite');
  });
});
