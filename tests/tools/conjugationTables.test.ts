import { describe, expect, it } from 'vitest';
import type { Card, Note } from '../../src/core/types';
import { conjugationTable, mixedPrompts, stemLength, tableShape, tableTense, tableVerb } from '../../src/tools/conjugationTables';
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

  it('shows one studied regular verb of the commonest pattern and fills two others', () => {
    const notes = [
      note('1', 'iść', past('sz'), '-ść'), note('2', 'grać', past('gra')), note('3', 'czytać', past('czyta')), note('4', 'pytać', past('pyta')),
      note('5', 'mieć', past('mia').replace('past · on: miał', 'past · on: <span class="irregular">miał</span>')),
    ];
    const table = conjugationTable(notes, notes.map((n) => card(n.id, n.id === '2' ? 0 : 2)), 'Polski', 'pl', 'past')!;
    expect([table.example, ...table.fill].map((v) => v.entry)).toEqual(['czytać', 'pytać', 'grać']);
    const prompts = mixedPrompts(table, () => 0.5);
    expect(prompts).toHaveLength(10);
    expect(prompts.every((p) => p.entry !== 'czytać' && p.others.length > 0 && !p.others.includes(p.answers[0]))).toBe(true);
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
