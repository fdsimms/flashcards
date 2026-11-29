/**
 * Tag upkeep as Anki does it (rslib's tags/matcher.rs `TagMatcher`, rename.rs, remove.rs, register.rs):
 * a tag matches itself and every subtag under it (`a` matches `a` and `a::b`), ignoring case, and
 * renaming one moves its subtags with it. Held to what Anki makes of the same notes by
 * tests/fixtures/anki/upkeep-vectors.json.
 */

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\\-]/g, '\\$&');

/** Anki's `TagMatcher` for space-separated tags. */
export class TagMatcher {
  private readonly regex: RegExp;

  constructor(spaceSeparated: string) {
    const tags = spaceSeparated.split(/\s+/).filter(Boolean).map(escapeRegex).join('|');
    // A tag, at the start or after a space, then `::` (a subtag) or a space or the end.
    this.regex = new RegExp(`(?:^| )(${tags})(?:(::)| |$)`, 'iu');
  }

  matches(tag: string): boolean {
    return this.regex.test(tag);
  }

  /** `tag` with the matched part renamed to `replacement`, its subtags kept, or undefined when it doesn't match. */
  renamed(tag: string, replacement: string): string | undefined {
    const m = this.regex.exec(tag);
    if (!m) return undefined;
    return tag.slice(0, m.index) + (m[2] ? `${replacement}::` : replacement) + tag.slice(m.index + m[0].length);
  }
}

/**
 * A tag name as Anki stores one (`normalize_tag_name`): each `::` part in NFC, without control characters
 * or spaces (an ideographic space too), trimmed, and an empty part called `blank`.
 */
export function normalizeTagName(name: string): string {
  return name.split('::').map((comp) => {
    // eslint-disable-next-line no-control-regex
    const out = comp.normalize('NFC').replace(/[\u0000-\u001f\u007f \u3000]/g, '').trim();
    return out || 'blank';
  }).join('::');
}

/** Why a tag can't be renamed to `name`, or undefined (Anki's `rename_tag` refuses a space and an empty name). */
export function renameProblem(name: string): string | undefined {
  if (/[ \u3000]/.test(name)) return "A tag can't have a space in it.";
  if (!name.trim()) return 'Type the new name.';
  return undefined;
}

/** Anki's `rename_tag` on one note's tags: the matching tags renamed, subtags kept; undefined when none matches. */
export function renameInTags(tags: string[], old: string, next: string): string[] | undefined {
  const m = new TagMatcher(old);
  if (!tags.some((t) => m.matches(t))) return undefined;
  return tags.map((t) => m.renamed(t, next) ?? t);
}

/** Anki's `remove_tags` on one note's tags: the matching tags and their subtags taken off; undefined when none matches. */
export function removeFromTags(tags: string[], remove: string): string[] | undefined {
  const m = new TagMatcher(remove);
  return tags.some((t) => m.matches(t)) ? tags.filter((t) => !m.matches(t)) : undefined;
}

/** Each tag in use, with how many notes have it, sorted as Anki sorts tags (ignoring case). */
export function tagCounts(notes: { tags: string[] }[]): { tag: string; notes: number }[] {
  const count = new Map<string, { tag: string; notes: number }>();
  for (const n of notes) {
    for (const t of new Set(n.tags.map((x) => x.toLowerCase()))) {
      const tag = n.tags.find((x) => x.toLowerCase() === t)!;
      const c = count.get(t);
      if (c) c.notes++;
      else count.set(t, { tag, notes: 1 });
    }
  }
  return [...count.values()].sort((a, b) => (a.tag.toLowerCase() < b.tag.toLowerCase() ? -1 : a.tag.toLowerCase() > b.tag.toLowerCase() ? 1 : 0));
}
