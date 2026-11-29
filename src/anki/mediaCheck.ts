import { mediaNamesIn } from './apkgMerge';
import { decodeEntities } from './sync/noteFields';

/**
 * Check Media, as Anki's media check finds them (rslib's media/check.rs): the files in the media folder no
 * note names (`unused`; a name starting with `_` is never unused, being for templates, and an empty file
 * isn't counted), and the files notes name that aren't there (`missing`, with the notes). A note names a
 * file where Anki looks (an img, audio, video, source or object tag's src or data, or `[sound:]`), with HTML
 * entities decoded. Names are compared exactly, as on a case-sensitive file system like the phone's.
 * Anki's LaTeX images (`latex-…`) are named from the LaTeX itself, which Franki doesn't render, so they're
 * never called unused. Held to tests/fixtures/anki/media-check-vectors.json.
 */
export interface MediaCheck {
  unused: string[];
  missing: { name: string; noteIds: string[] }[];
}

export function checkMedia(files: { name: string; size: number }[], notes: { id: string; fields: Record<string, string> }[]): MediaCheck {
  const named = new Map<string, Set<string>>();
  for (const note of notes) {
    for (const field of Object.values(note.fields)) {
      for (const raw of mediaNamesIn(field)) {
        const name = decodeEntities(raw).normalize('NFC');
        if (!name || /^(?:https?|data):/i.test(name)) continue;
        (named.get(name) ?? named.set(name, new Set()).get(name)!).add(note.id);
      }
    }
  }
  const present = new Set<string>();
  const unused: string[] = [];
  for (const f of files) {
    if (f.size === 0 || f.name === '.DS_Store') continue;
    present.add(f.name);
    if (!f.name.startsWith('_') && !named.has(f.name) && !/^latex-[0-9a-f]+\.(png|svg)$/.test(f.name)) unused.push(f.name);
  }
  const missing = [...named].filter(([name]) => !present.has(name)).map(([name, ids]) => ({ name, noteIds: [...ids] }));
  const byName = (a: { name: string } | string, b: { name: string } | string) => {
    const x = typeof a === 'string' ? a : a.name;
    const y = typeof b === 'string' ? b : b.name;
    return x < y ? -1 : x > y ? 1 : 0;
  };
  return { unused: unused.sort(byName), missing: missing.sort(byName) };
}
