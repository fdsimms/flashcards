import { stripHtmlPreservingMediaFilenames } from './sync/noteFields';

/**
 * Browse's Find Duplicates, as Anki's `find_dupes` (pylib collection.py) finds them: the notes with a field
 * called `fieldName` (its case aside, in whatever note type), grouped by that field's text with HTML
 * stripped but media filenames kept, compared exactly; an empty field is never a duplicate. Each value more
 * than one note has, in the order Anki finds them (notes by id), with its notes. Held to
 * tests/fixtures/anki/upkeep-vectors.json.
 */
export function findDuplicates<N extends { id: string; fields: Record<string, string> }>(notes: N[], fieldName: string): { value: string; notes: N[] }[] {
  const wanted = fieldName.toLowerCase();
  const byValue = new Map<string, N[]>();
  const groups: { value: string; notes: N[] }[] = [];
  const ordered = [...notes].sort((a, b) => Number(a.id) - Number(b.id) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const note of ordered) {
    const name = Object.keys(note.fields).find((f) => f.toLowerCase() === wanted);
    if (name === undefined) continue;
    const value = stripHtmlPreservingMediaFilenames(note.fields[name]);
    if (!value) continue;
    const same = byValue.get(value) ?? [];
    same.push(note);
    byValue.set(value, same);
    if (same.length === 2) groups.push({ value, notes: same });
  }
  return groups;
}

/** Every field name the notes' types have, ignoring case, for Find Duplicates' field list. */
export function fieldNames(noteTypes: { fields: string[] }[]): string[] {
  const seen = new Map<string, string>();
  for (const nt of noteTypes) for (const f of nt.fields) if (!seen.has(f.toLowerCase())) seen.set(f.toLowerCase(), f);
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}
