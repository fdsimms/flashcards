import { normalizeTagName, TagMatcher } from '../core/tagMatcher';
import { Refusal } from '../core/failure';
import { hasUnicase, registerTag, type SyncDb } from './sync/collectionSync';
import { COL_MODIFIED_SQL } from './writeback';

/**
 * Tag upkeep in the kept collection, as Anki does it (rslib's tags/rename.rs, remove.rs, register.rs):
 * renaming a tag (its subtags with it) or removing one rewrites every note that has it, in its own order
 * (usn -1, so a sync sends them), takes the old tags off the tag list and adds the new ones; clearing
 * unused tags takes off the list every tag no note has. The tag list is collated, so each needs Anki's
 * collation (`hasUnicase`). Each runs in one transaction; call it inside `lockAnki`.
 */

export class TagRefused extends Refusal {}

const NO_COLLATION = 'This version of Franki can\'t change the tag list. Update it, then try again.';

/** A note's tags as the collection keeps them: space-separated, with a space at each end. */
const splitTags = (s: string) => s.split(/[ 　]+/).filter(Boolean);
const joinTags = (tags: string[]) => (tags.length ? ` ${tags.join(' ')} ` : '');

/** rslib's `adjusted_case_for_parents`: a new tag's parent part in the case its nearest existing parent tag has. */
async function parentCased(db: SyncDb, tag: string): Promise<string> {
  for (let parent = tag; parent.includes('::');) {
    parent = parent.slice(0, parent.lastIndexOf('::'));
    const found = await db.first<{ tag: string }>('SELECT tag FROM tags WHERE tag = ?', parent);
    if (found) return [found.tag, ...tag.split('::').slice(found.tag.split('::').length)].join('::');
  }
  return tag;
}

/** The notes whose tags `matcher` matches, and the registered tags it matches. */
async function matching(db: SyncDb, matcher: TagMatcher) {
  const notes = (await db.all<{ id: number; tags: string }>('SELECT id, tags FROM notes')).filter((n) => splitTags(n.tags).some((t) => matcher.matches(t)));
  const registered = (await db.all<{ tag: string }>('SELECT tag FROM tags')).filter((r) => matcher.matches(r.tag)).map((r) => r.tag);
  return { notes, registered };
}

/** Renames `old` (and its subtags) to `next` on every note, as Anki's Rename does. How many notes changed. */
export async function renameAnkiTag(db: SyncDb, old: string, next: string, now: Date): Promise<number> {
  if (!(await hasUnicase(db))) throw new TagRefused(NO_COLLATION);
  const matcher = new TagMatcher(old);
  let count = 0;
  await db.transaction(async () => {
    const name = await parentCased(db, normalizeTagName(next));
    const { notes, registered } = await matching(db, matcher);
    count = notes.length;
    if (!count) return;
    for (const tag of registered) await db.run('DELETE FROM tags WHERE tag = ?', tag);
    const secs = Math.floor(now.getTime() / 1000);
    const added = new Set<string>();
    for (const n of notes) {
      const tags = splitTags(n.tags).map((t) => {
        const r = matcher.renamed(t, name);
        if (r !== undefined) added.add(r);
        return r ?? t;
      });
      await db.run('UPDATE notes SET tags = ?, mod = ?, usn = -1 WHERE id = ?', joinTags(tags), secs, n.id);
    }
    for (const tag of added) await registerTag(db, tag, -1);
    await db.run(COL_MODIFIED_SQL, now.getTime());
  });
  return count;
}

/** Takes `tags` (space-separated, each with its subtags) off every note and the tag list, as Anki's Remove does. How many notes changed. */
export async function removeAnkiTags(db: SyncDb, tags: string, now: Date): Promise<number> {
  if (!(await hasUnicase(db))) throw new TagRefused(NO_COLLATION);
  const matcher = new TagMatcher(tags);
  let count = 0;
  await db.transaction(async () => {
    const { notes, registered } = await matching(db, matcher);
    count = notes.length;
    for (const tag of registered) await db.run('DELETE FROM tags WHERE tag = ?', tag);
    const secs = Math.floor(now.getTime() / 1000);
    for (const n of notes) {
      await db.run('UPDATE notes SET tags = ?, mod = ?, usn = -1 WHERE id = ?', joinTags(splitTags(n.tags).filter((t) => !matcher.matches(t))), secs, n.id);
    }
    if (count || registered.length) await db.run(COL_MODIFIED_SQL, now.getTime());
  });
  return count;
}

/** The registered tags no note has: what Clear unused tags takes off the list. */
export async function unusedAnkiTags(db: SyncDb): Promise<string[]> {
  const used = new Set<string>();
  for (const n of await db.all<{ tags: string }>('SELECT tags FROM notes')) for (const t of splitTags(n.tags)) used.add(t.toLowerCase());
  return (await db.all<{ tag: string }>('SELECT tag FROM tags')).map((r) => r.tag).filter((t) => !used.has(t.toLowerCase()));
}

/** Takes every tag no note has off the tag list, as Anki's Clear Unused Tags does. How many it took off. */
export async function clearUnusedAnkiTags(db: SyncDb, now: Date): Promise<number> {
  if (!(await hasUnicase(db))) throw new TagRefused(NO_COLLATION);
  let count = 0;
  await db.transaction(async () => {
    const unused = await unusedAnkiTags(db);
    count = unused.length;
    for (const tag of unused) await db.run('DELETE FROM tags WHERE tag = ?', tag);
    if (count) await db.run(COL_MODIFIED_SQL, now.getTime());
  });
  return count;
}
