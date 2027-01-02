import { describe, expect, it } from 'vitest';
import { paradigmForms } from '../../src/core/paradigm';
import { renderCard } from '../../src/core/cards';
import type { Note } from '../../src/core/types';
import { paradigm } from '../../src/tools/paradigm';

const note = (fields: Record<string, string>): Note => ({ id: 'n1', deck: 'Polski', fields: { Entry: 'x', Meaning: 'y', Language: 'Polish', ...fields }, tags: [] }) as unknown as Note;

describe('paradigm', () => {
  it('lists a verb by tense, each person on its own row', () => {
    const table = paradigm(note({ PartOfSpeech: 'verb', Forms: 'present · ja: lubię<br>present · ty: lubisz<br>past · on: lubił' }), 'pl')!;
    expect(table.kind).toBe('conjugation');
    expect(table.sections.map((s) => [s.title, s.rows.map((r) => r.cells[0].text)])).toEqual([['Present', ['lubię', 'lubisz']], ['Past', ['lubił']]]);
    expect(table.sections[0].rows[0].name).toBe('ja (I)');
  });

  it('sets a noun out by case and number, with the word as the nominative singular', () => {
    const table = paradigm(note({ Entry: 'kot', PartOfSpeech: 'noun', Forms: 'genitive · singular: <span class="irregular">kota</span><br>nominative · plural: koty<br>genitive · plural: kotów' }), 'pl')!;
    expect(table.sections).toHaveLength(1);
    expect(table.sections[0].columns).toEqual(['Singular', 'Plural']);
    expect(table.sections[0].rows.map((r) => [r.name, ...r.cells.map((c) => c.text)])).toEqual([['Nominative', 'kot', 'koty'], ['Genitive', 'kota', 'kotów']]);
    expect(table.sections[0].rows[1].cells[0].irregular).toBe(true);
  });

  it('has only a plural column for a noun with no singular', () => {
    const table = paradigm(note({ Entry: 'spodnie', PartOfSpeech: 'noun', Forms: 'nominative · plural: spodnie<br>genitive · plural: spodni' }), 'pl')!;
    expect(table.sections[0].columns).toEqual(['Plural']);
  });

  it('sets an adjective out by case, a row for each gender', () => {
    const table = paradigm(note({ Entry: 'nowy', PartOfSpeech: 'adjective', Forms: 'nominative · masculine: nowy<br>nominative · feminine: nowa<br>genitive · virile plural: nowych' }), 'pl')!;
    expect(table.kind).toBe('declension');
    expect(table.sections.map((s) => [s.title, s.rows.map((r) => [r.name, r.cells[0].text])])).toEqual([
      ['Nominative', [['Masculine', 'nowy'], ['Feminine', 'nowa']]],
      ['Genitive', [['Virile plural', 'nowych']]],
    ]);
  });

  it('has no table for another part of speech, one form, or no Forms', () => {
    expect(paradigmForms(note({ PartOfSpeech: 'adverb', Forms: 'genitive · feminine: nowej<br>dative · feminine: nowej' }))).toBeUndefined();
    expect(paradigmForms(note({ PartOfSpeech: 'adjective', Forms: 'past · plain: 高かった<br>negative · plain: 高くない' }))).toBeUndefined();
    expect(paradigmForms(note({ PartOfSpeech: 'verb', Forms: 'present · ja: lubię' }))).toBeUndefined();
    expect(paradigmForms(note({ PartOfSpeech: 'noun', Plural: 'koty' }))).toBeUndefined();
  });

  it('puts the row in the answer\'s Grammar box, which it makes where there is none', () => {
    const card = renderCard(note({ PartOfSpeech: 'verb', Forms: 'present · ja: lubię<br>present · ty: lubisz' }), 'forward');
    expect(card.back.blocks.find((b) => b.role === 'grammar')?.table).toEqual({ kind: 'conjugation', noteId: 'n1' });
  });
});
