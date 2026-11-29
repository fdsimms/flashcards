import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { expandRust, FindProblem, findProblem, replaceInFields, replaceInTags, rustRegex, searchFor } from '../../src/core/findReplace';
import { removeFromTags, renameInTags, renameProblem, TagMatcher, tagCounts } from '../../src/core/tagMatcher';

/** What Anki 26.09 makes of Browse's upkeep tools on the same notes (make-upkeep-vectors.py). */
interface Case {
  name: string; kind: 'fields' | 'tags' | 'rename' | 'remove' | 'clearUnused'; count: number;
  find?: string; replace?: string; regex?: boolean; matchCase?: boolean; field?: string | null;
  old?: string; new?: string; tags?: string;
  notes: { fields: string[]; tags: string[] }[];
}
const V: { cases: Case[] } = JSON.parse(readFileSync(join(__dirname, '..', 'fixtures', 'anki', 'upkeep-vectors.json'), 'utf8'));
// The notes as Anki stored them (NFC text, its tag order): what Clear unused tags leaves alone.
const STORED = V.cases.find((c) => c.kind === 'clearUnused')!.notes;
const notes = () => STORED.map((n, i) => ({ id: String(i), fields: { Front: n.fields[0], Back: n.fields[1] }, tags: [...n.tags] }));
/** Tags in Anki's order: one of each, case aside, sorted ignoring case. */
const canonical = (tags: string[]) => [...new Map(tags.map((t) => [t.toLowerCase(), t])).values()].sort((a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : 1));

describe("Find and Replace, as Anki's", () => {
  for (const c of V.cases.filter((x) => x.kind === 'fields' || x.kind === 'tags')) {
    it(c.name, () => {
      const o = { find: c.find!, replace: c.replace!, regex: !!c.regex, matchCase: !!c.matchCase };
      const all = notes();
      if (c.kind === 'fields') {
        const { changed, matched } = replaceInFields(all, o, c.field ?? undefined);
        expect(matched).toBe(c.count);
        const after = new Map(changed.map((x) => [x.note.id, x.fields]));
        expect(all.map((n) => { const f = after.get(n.id) ?? n.fields; return [f.Front, f.Back]; })).toEqual(c.notes.map((n) => n.fields));
      } else {
        const { changed, matched } = replaceInTags(all, o);
        expect(matched).toBe(c.count);
        const after = new Map(changed.map((x) => [x.note.id, x.tags]));
        expect(all.map((n) => canonical(after.get(n.id) ?? n.tags))).toEqual(c.notes.map((n) => n.tags));
      }
    });
  }

  it("reads Rust's regular expressions and replacements", () => {
    expect(rustRegex('(?i)(?P<n>\\d+)').ignoreCase).toBe(true);
    expect(new RegExp(rustRegex('\\bchc\\w').source, 'u').test('I want chcę')).toBe(true);
    expect(expandRust('$$ $1 ${1}x $n ${n} $9 $', ['ab', 'a'], { n: 'N' })).toBe('$ a ax N N  $');
    expect(() => searchFor({ find: '(', regex: true, matchCase: false })).toThrow(FindProblem);
    expect(() => searchFor({ find: '', regex: false, matchCase: false })).toThrow('Type what to find.');
    expect(() => replaceInTags(notes(), { find: 'a', replace: 'b c', regex: false, matchCase: false })).toThrow('space');
  });
});

describe("tag upkeep, as Anki's", () => {
  for (const c of V.cases.filter((x) => x.kind === 'rename' || x.kind === 'remove')) {
    it(c.name, () => {
      const all = notes();
      const after = all.map((n) => (c.kind === 'rename' ? renameInTags(n.tags, c.old!, c.new!) : removeFromTags(n.tags, c.tags!)));
      expect(after.filter(Boolean).length).toBe(c.count);
      // Unlike tag Find and Replace, Anki's rename and remove keep a note's tags in their order.
      expect(all.map((n, i) => after[i] ?? n.tags)).toEqual(c.notes.map((n) => n.tags));
    });
  }

  it('matches a tag and its subtags, case aside, and nothing that only starts like it', () => {
    const m = new TagMatcher('foo');
    expect(['foo', 'FOO', 'foo::bar'].every((t) => m.matches(t))).toBe(true);
    expect(['foof', 'barfoo', 'bar::foo'].some((t) => m.matches(t))).toBe(false);
    expect(renameProblem('a b')).toContain('space');
    expect(renameProblem('')).toBe('Type the new name.');
    expect(tagCounts([{ tags: ['b', 'A'] }, { tags: ['a'] }])).toEqual([{ tag: 'A', notes: 2 }, { tag: 'b', notes: 1 }]);
  });
});

describe('what Find and Replace says about what was typed', () => {
  it('names the problem, or none', () => {
    const o = { find: 'kot', replace: 'cat', regex: false, matchCase: false };
    expect(findProblem(o, false)).toBeUndefined();
    expect(findProblem({ ...o, find: '' }, false)).toBe('Type what to find.');
    expect(findProblem({ ...o, find: '(', regex: true }, false)).toMatch(/^That isn't a regular expression/);
    expect(findProblem({ ...o, replace: 'a b' }, true)).toContain('space');
  });
});
