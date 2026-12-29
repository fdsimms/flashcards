import type { Note } from '../core/types';

/** A row of the `notes` table: `fields` and `tags` are JSON text. */
export interface NoteRow { id: string; deck: string; model: string; fields: string; tags: string }

/**
 * Turns the notes table's rows into notes, handing back the same object as the last read for a note whose row hasn't
 * changed. What the app works out about a word (its language, its forms, what it looks like) is kept by the note's object,
 * which is replaced by an edit and never changed in place. With new objects from every read, each count of the decks, each
 * goal tuned and each deck opened worked all of it out again for the whole collection, and a tap on Show answer waited.
 * The row itself is compared, so whatever changed it (a sync, an edit, a restored backup) is seen.
 */
export function noteKeeper() {
  let kept = new Map<string, { row: NoteRow; note: Note }>();
  const read = (row: NoteRow): Note => {
    const last = kept.get(row.id);
    if (last && last.row.fields === row.fields && last.row.tags === row.tags && last.row.deck === row.deck && last.row.model === row.model) return last.note;
    return { id: row.id, deck: row.deck, model: row.model, fields: JSON.parse(row.fields), tags: JSON.parse(row.tags) };
  };
  return {
    /** One note's row, on its own. */
    one: read,
    /** Every row of the table: what's kept is replaced with these, so a deleted note is let go. */
    all(rows: NoteRow[]): Note[] {
      const next: typeof kept = new Map();
      const notes = rows.map((row) => {
        const note = read(row);
        next.set(row.id, { row, note });
        return note;
      });
      kept = next;
      return notes;
    },
  };
}
