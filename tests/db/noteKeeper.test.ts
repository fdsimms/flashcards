import { describe, expect, it } from 'vitest';
import { noteKeeper, type NoteRow } from '../../src/db/noteKeeper';

const row = (id: string, over: Partial<NoteRow> = {}): NoteRow => ({ id, deck: 'Polish', model: 'Basic', fields: '{"Front":"kot","Back":"cat"}', tags: '["noun"]', ...over });

describe('noteKeeper', () => {
  it('reads a row as a note', () => {
    expect(noteKeeper().one(row('a'))).toEqual({ id: 'a', deck: 'Polish', model: 'Basic', fields: { Front: 'kot', Back: 'cat' }, tags: ['noun'] });
  });

  it('gives back the same note while its row is unchanged, from a whole read or on its own', () => {
    const keeper = noteKeeper();
    const [a, b] = keeper.all([row('a'), row('b')]);
    const again = keeper.all([row('b'), row('a')]);
    expect(again[0]).toBe(b);
    expect(again[1]).toBe(a);
    expect(keeper.one(row('a'))).toBe(a);
  });

  it.each<Partial<NoteRow>>([{ fields: '{"Front":"pies","Back":"dog"}' }, { tags: '[]' }, { deck: 'Polish::Skills' }, { model: 'Cloze' }])('makes a new note when its row changed (%o)', (over) => {
    const keeper = noteKeeper();
    const [a] = keeper.all([row('a')]);
    const [changed] = keeper.all([row('a', over)]);
    expect(changed).not.toBe(a);
    expect(changed).toEqual(noteKeeper().one(row('a', over)));
    // The old one is left as it was, for whoever still holds it.
    expect(a).toEqual(noteKeeper().one(row('a')));
  });

  it('lets go of a deleted note, and one read on its own is not kept', () => {
    const keeper = noteKeeper();
    const [a] = keeper.all([row('a')]);
    keeper.all([]);
    expect(keeper.one(row('a'))).not.toBe(a);
    expect(keeper.one(row('b'))).not.toBe(keeper.one(row('b')));
  });
});
