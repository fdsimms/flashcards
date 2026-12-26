import { describe, expect, it } from 'vitest';
import type { Card, Note } from '../../src/core/types';
import { afterMixed, cellAsk, cellKey, conjugationTable, mixedPrompts, stemLength, tableLead, tableShape, tableTense, tableTitle, tableVerb } from '../../src/tools/conjugationTables';
import { checkTense } from '../../src/tools/tenseCards';
import { DRILL_STEPS } from '../../src/tools/skills';

const past = (stem: string) => [`past · ja (m): ${stem}łem`, `past · ja (f): ${stem}łam`, `past · on: ${stem}ł`, `past · ona: ${stem}ła`, `past · oni: ${stem}li`, `past · one: ${stem}ły`].join('<br>');
const note = (id: string, entry: string, forms: string, verbClass = '-ać'): Note => ({
  id, type: 'Omnilanguage', deck: 'Polski', tags: [], fields: { Entry: entry, Meaning: 'to do', Forms: forms, VerbClass: verbClass },
} as unknown as Note);
const card = (noteId: string, state = 2): Pick<Card, 'noteId' | 'suspended' | 'retired' | 'sched'> => ({ noteId, suspended: false, retired: false, sched: { state } as Card['sched'] });

describe('conjugation tables', () => {
  it('makes the Polish past the Forms field leaves out', () => {
    const verb = tableVerb(note('1', 'grać', past('gra')), 'pl', 'past')!;
    expect(verb.cells['ty (m)']).toEqual(['grałeś']);
    expect(verb.cells['ty (f)']).toEqual(['grałaś']);
    expect(verb.cells['my (m)']).toEqual(['graliśmy']);
    expect(verb.cells['wy (f)']).toEqual(['grałyście']);
    expect(stemLength(verb)).toBe(3);
  });

  it('takes no verb with a cell missing', () => {
    expect(tableVerb(note('1', 'grać', 'past · on: grał'), 'pl', 'past')).toBeUndefined();
  });

  it('has a table only where persons differ', () => {
    expect(tableShape('es', 'present')!.rows).toHaveLength(6);
    expect(tableShape('ru', 'past')!.rows).toHaveLength(4);
    expect(tableShape('es', 'perfect')).toBeUndefined();
    expect(tableShape('nb', 'present')).toBeUndefined();
    expect(tableShape('ja', 'polite')).toBeUndefined();
  });

  it('shows one studied regular verb of the commonest pattern and fills another', () => {
    const notes = [
      note('1', 'iść', past('sz'), '-ść'), note('2', 'grać', past('gra')), note('3', 'czytać', past('czyta')), note('4', 'pytać', past('pyta')),
      note('5', 'mieć', past('mia').replace('past · on: miał', 'past · on: <span class="irregular">miał</span>')),
    ];
    const table = conjugationTable(notes, notes.map((n) => card(n.id, n.id === '2' ? 0 : 2)), 'Polski', 'pl', 'past')!;
    expect([table.example, ...table.fill].map((v) => v.entry)).toEqual(['czytać', 'pytać']);
    const prompts = mixedPrompts('pl', 'past', table, new Set(), () => 0.5);
    expect(prompts).toHaveLength(6);
    expect(prompts.every(({ verb, asked }) => verb.entry !== 'czytać' && asked.otherForms.length > 0 && !asked.otherForms.some((o) => o.text === asked.answers[0]))).toBe(true);

    // Every cell missed in the table is asked, even past the usual number.
    const verb = table.fill[0];
    const missed = table.shape.rows.flatMap((r) => r.labels).map((label) => cellKey(verb, label));
    expect(mixedPrompts('pl', 'past', table, new Set(missed), () => 0.5, 2)).toHaveLength(missed.length);
    const one = cellAsk('pl', 'past', verb, table.shape.rows[0].labels[0]).answers[0];
    for (const random of [() => 0, () => 0.5, () => 0.99]) {
      expect(mixedPrompts('pl', 'past', table, new Set([missed[0]]), random, 1).map((p) => p.asked.answers[0])).toEqual([one]);
    }
  });

  it('brings a form not typed right back after the others', () => {
    expect(afterMixed(['a', 'b'], false)).toEqual(['b', 'a']);
    expect(afterMixed(['a', 'b'], true)).toEqual(['b']);
    expect(afterMixed(['a'], false)).toEqual(['a']);
  });

  it('prints θα before each blank, and takes the verb with it or without', () => {
    const persons = { εγώ: 'μετανιώσω', εσύ: 'μετανιώσεις', αυτός: 'μετανιώσει', εμείς: 'μετανιώσουμε', εσείς: 'μετανιώσετε', αυτοί: 'μετανιώσουν' };
    const forms = ['past · εγώ: μετάνιωσα', ...Object.entries(persons).map(([who, form]) => `future · ${who}: θα ${form}`)].join('<br>');
    const verb = tableVerb(note('1', 'μετανιώνω', forms), 'el', 'future')!;
    expect(tableTitle('el', 'future')).toBe('Future with θα');
    expect(tableLead('el', 'future')).toBe('θα');
    expect(tableShape('el', 'future')!.rows[0].person).toBe('εγώ (I)');
    expect(verb.base).toEqual({ name: 'Simple past', form: 'μετάνιωσα' });
    expect(verb.note).toBeUndefined();
    const asked = cellAsk('el', 'future', verb, 'εγώ');
    for (const typed of ['μετανιώσω', 'θα μετανιώσω', 'εγώ θα μετανιώσω']) expect(checkTense(typed, asked), typed).toBe('right');
    expect(checkTense('μετανιωσω', asked)).toBe('almost');
    expect(checkTense('μετανιώσεις', asked)).toBe('wrong');
  });

  it('puts que in the row, and takes the person typed too', () => {
    const forms = ['hable', 'hables', 'hable', 'hablemos', 'habléis', 'hablen'];
    const who = ['yo', 'tú', 'él', 'nosotros', 'vosotros', 'ellos'];
    const verb = tableVerb(note('1', 'hablar', ['present · yo: hablo', ...forms.map((f, i) => `present subjunctive · ${who[i]}: ${f}`)].join('<br>')), 'es', 'present subjunctive')!;
    expect(tableShape('es', 'present subjunctive')!.rows[2].person).toBe('que él (he)');
    expect(tableLead('es', 'present subjunctive')).toBeUndefined();
    expect(verb.base).toEqual({ name: 'Present with yo', form: 'hablo' });
    for (const typed of ['hable', 'que hable', 'él hable', 'que él hable']) expect(checkTense(typed, cellAsk('es', 'present subjunctive', verb, 'él')), typed).toBe('right');
  });

  it('holds nothing back with fewer than two verbs', () => {
    expect(conjugationTable([note('1', 'grać', past('gra'))], [card('1')], 'Polski', 'pl', 'past')).toBeUndefined();
  });

  it('knows which cards ask a tense with a table', () => {
    const step = (id: string) => DRILL_STEPS.find((s) => s.id === id)!;
    expect(tableTense(step('grammar-pl.past'), 'pl')).toBe('past');
    expect(tableTense(step('tense-es-present'), 'es')).toBe('present');
    // θα and να each open with their own forms, before a sentence asks for one.
    expect(tableTense(step('grammar-el.tha'), 'el')).toBe('future');
    expect(tableTense(step('grammar-el.na'), 'el')).toBe('subjunctive');
    expect(tableTense(step('tense-es-perfect'), 'es')).toBeUndefined();
  });
});
