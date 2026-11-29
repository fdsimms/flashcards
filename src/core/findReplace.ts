/**
 * Browse's Find and Replace, as Anki's does it (rslib's search service `find_and_replace` and
 * findreplace.rs, tags/findreplace.rs): plain text is escaped and its replacement taken literally; a
 * regular expression is Rust's, translated here into JavaScript's (`rustRegex`: Unicode `\w`, `\d` and
 * `\b`, named groups, a leading `(?i)`) with Rust's `$1`, `${name}` and `$$` in the replacement
 * (`expandRust`). Matching ignores case unless asked, and the search is NFC, as Anki's note text is.
 * Held to what Anki makes of the same notes by tests/fixtures/anki/upkeep-vectors.json.
 */

import { Refusal } from './failure';

export interface FindReplace {
  find: string;
  replace: string;
  regex: boolean;
  matchCase: boolean;
}

/** Why what was typed can't be searched for, worded to show under the field. */
export class FindProblem extends Refusal {}

const WORD = '\\p{L}\\p{M}\\p{Nd}\\p{Pc}';

/**
 * A Rust regular expression as JavaScript reads it with the `u` flag: `\w`, `\d` and `\b` Unicode's (as
 * Rust's are; JavaScript's are ASCII), `(?P<name>` as `(?<name>`, and a leading `(?i)` (Anki adds one when
 * case doesn't matter) as the `i` flag.
 */
export function rustRegex(pattern: string): { source: string; ignoreCase: boolean } {
  let ignoreCase = false;
  let p = pattern;
  for (let m = /^\(\?([imsx]+)\)/.exec(p); m; m = /^\(\?([imsx]+)\)/.exec(p)) {
    if (m[1].includes('i')) ignoreCase = true;
    if (/[msx]/.test(m[1])) throw new FindProblem('Franki reads only the (?i) flag at the start of a regular expression.');
    p = p.slice(m[0].length);
  }
  let out = '';
  let inClass = false;
  for (let i = 0; i < p.length; i++) {
    const ch = p[i];
    if (ch === '\\' && i + 1 < p.length) {
      const next = p[i + 1];
      i++;
      if (next === 'w') out += inClass ? WORD : `[${WORD}]`;
      else if (next === 'W' && !inClass) out += `[^${WORD}]`;
      else if (next === 'd') out += inClass ? '\\p{Nd}' : '\\p{Nd}';
      else if (next === 'D' && !inClass) out += '\\P{Nd}';
      else if (next === 'b' && !inClass) out += `(?:(?<=[${WORD}])(?![${WORD}])|(?<![${WORD}])(?=[${WORD}]))`;
      else if (next === 'B' && !inClass) out += `(?:(?<=[${WORD}])(?=[${WORD}])|(?<![${WORD}])(?![${WORD}]))`;
      else out += `\\${next}`;
      continue;
    }
    if (inClass) {
      if (ch === ']') inClass = false;
      out += ch;
      continue;
    }
    if (ch === '[') { inClass = true; out += ch; if (p[i + 1] === '^') { out += '^'; i++; } if (p[i + 1] === ']') { out += '\\]'; i++; } continue; }
    if (ch === '(' && p.startsWith('(?P<', i)) { out += '(?<'; i += 3; continue; }
    out += ch;
  }
  return { source: out, ignoreCase };
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\\-]/g, '\\$&');

/** The search Anki runs for what was typed: escaped unless it's a regular expression, ignoring case unless asked. */
export function searchFor(o: Pick<FindReplace, 'find' | 'regex' | 'matchCase'>): RegExp {
  const find = o.find.normalize('NFC');
  if (!find) throw new FindProblem('Type what to find.');
  const { source, ignoreCase } = o.regex ? rustRegex(find) : { source: escapeRegex(find), ignoreCase: false };
  try {
    return new RegExp(source, `gu${ignoreCase || !o.matchCase ? 'i' : ''}`);
  } catch (e) {
    throw new FindProblem(`That isn't a regular expression Franki can read (${(e as Error).message}).`);
  }
}

/** What's wrong with what was typed, to show under the field, or undefined when it can be searched for (a tag replacement with a space, too). */
export function findProblem(o: FindReplace, inTags: boolean): string | undefined {
  if (inTags && /\s/.test(o.replace)) return "A tag can't have a space in it.";
  try {
    searchFor(o);
    return undefined;
  } catch (e) {
    if (e instanceof FindProblem) return e.message;
    throw e;
  }
}

/** Rust's `Captures::expand`: `$$` is a dollar sign, `$1`/`${1}` and `$name`/`${name}` a group (empty when there's none). */
export function expandRust(template: string, groups: (string | undefined)[], named: Record<string, string | undefined> | undefined): string {
  let out = '';
  for (let i = 0; i < template.length; i++) {
    const ch = template[i];
    if (ch !== '$') { out += ch; continue; }
    const rest = template.slice(i + 1);
    if (rest.startsWith('$')) { out += '$'; i++; continue; }
    const braced = /^\{([^}]*)\}/.exec(rest);
    const bare = /^[_0-9A-Za-z]+/.exec(rest);
    const name = braced ? braced[1] : bare?.[0];
    if (name === undefined) { out += '$'; continue; }
    out += (/^\d+$/.test(name) ? groups[Number(name)] : named?.[name]) ?? '';
    i += braced ? braced[0].length : name.length;
  }
  return out;
}

/** `text` with every match replaced, and whether there was one (Anki counts a note that matched, changed or not). */
export function replaceIn(text: string, search: RegExp, o: Pick<FindReplace, 'replace' | 'regex'>): { text: string; matched: boolean } {
  let matched = false;
  const out = text.replace(search, (...args: unknown[]) => {
    matched = true;
    if (!o.regex) return o.replace;
    const last = args[args.length - 1];
    const named = typeof last === 'object' && last !== null ? last as Record<string, string | undefined> : undefined;
    const groupCount = args.length - (named ? 3 : 2);
    return expandRust(o.replace, args.slice(0, groupCount) as (string | undefined)[], named);
  });
  return { text: out, matched };
}

export interface FieldChange { field: string; before: string; after: string }

/**
 * Find and Replace on notes' fields (all of them, or the field called `field` in each note type that has
 * one): each note's fields after, the ones it changes, and how many notes matched (what Anki reports).
 */
export function replaceInFields<N extends { id: string; fields: Record<string, string> }>(
  notes: N[], o: FindReplace, field?: string,
): { changed: { note: N; fields: Record<string, string>; changes: FieldChange[] }[]; matched: number } {
  const search = searchFor(o);
  const changed: { note: N; fields: Record<string, string>; changes: FieldChange[] }[] = [];
  let matched = 0;
  for (const note of notes) {
    const fields = { ...note.fields };
    const changes: FieldChange[] = [];
    let hit = false;
    for (const name of Object.keys(fields)) {
      if (field !== undefined && name !== field) continue;
      const r = replaceIn(fields[name], search, o);
      if (!r.matched) continue;
      hit = true;
      // Saved as Anki saves a note: its text in NFC.
      const after = r.text.normalize('NFC');
      if (after !== fields[name]) {
        changes.push({ field: name, before: fields[name], after });
        fields[name] = after;
      }
    }
    if (hit) matched++;
    if (changes.length) changed.push({ note, fields, changes });
  }
  return { changed, matched };
}

/**
 * Find and Replace on notes' tags (Anki's `find_and_replace_tag`): each tag on its own, a tag left empty
 * taken off; a replacement can't hold a space. The notes whose tags change, and how many matched.
 */
export function replaceInTags<N extends { id: string; tags: string[] }>(notes: N[], o: FindReplace): { changed: { note: N; tags: string[] }[]; matched: number } {
  if (/\s/.test(o.replace)) throw new FindProblem("A tag can't have a space in it.");
  const search = searchFor(o);
  const changed: { note: N; tags: string[] }[] = [];
  let matched = 0;
  for (const note of notes) {
    let hit = false;
    const tags = note.tags.map((t) => {
      const r = replaceIn(t, search, o);
      if (r.matched) hit = true;
      return r.text;
    }).filter((t) => t !== '');
    if (!hit) continue;
    matched++;
    if (tags.length !== note.tags.length || tags.some((t, i) => t !== note.tags[i])) changed.push({ note, tags });
  }
  return { changed, matched };
}
