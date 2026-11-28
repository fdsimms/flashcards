import { Directory, File, Paths } from 'expo-file-system';
import { useEffect, useState } from 'react';
import { APP_GROUP_ID, INBOX_FILE, mergeShares, parseShares, type SharedItem } from '../core/shareInbox';

/**
 * The shares waiting on this phone (src/core/shareInbox.ts): taken out of the App Group the share
 * extension writes to, and kept in the documents folder until one is added, cancelled or dismissed.
 * Taking copies them here before deleting the App Group's file, so the file is never the only copy
 * of a share the app has read (dundundun's shared links learned this). Nothing here reaches a server.
 */
const keptFile = () => new File(Paths.document, 'share-inbox.json');

let items: SharedItem[] = [];
let loaded: Promise<void> | null = null;
const listeners = new Set<(items: SharedItem[]) => void>();

function publish(next: SharedItem[]): void {
  items = next;
  for (const l of listeners) l(items);
  try {
    const f = keptFile();
    if (!items.length) {
      if (f.exists) f.delete();
      return;
    }
    if (!f.exists) f.create();
    f.write(JSON.stringify(items));
  } catch {
    // The shares stay in memory for this run; a later change tries the file again.
  }
}

async function readJson(file: File): Promise<unknown> {
  try {
    return file.exists ? JSON.parse(await file.text()) : [];
  } catch {
    return [];
  }
}

function load(): Promise<void> {
  loaded ??= readJson(keptFile()).then((raw) => { items = mergeShares(parseShares(raw), items); });
  return loaded;
}

/** The App Group's file, or null in a build made before the share extension (no App Group entitlement). */
function inboxFile(): File | null {
  try {
    const group = Paths.appleSharedContainers[APP_GROUP_ID];
    return group ? new File(group, INBOX_FILE) : null;
  } catch {
    return null;
  }
}

/** Where a shared photo or book is kept once taken, until its share is done with. */
const photosFolder = () => new Directory(Paths.document, 'shared-photos');
const booksFolder = () => new Directory(Paths.document, 'shared-books');

/**
 * A photo or a book the extension left in the App Group (its `file` a path there), moved into the app's
 * own documents, so the share no longer depends on the App Group; the share as taken, or null when its
 * file is gone (dropped, since there's nothing to read).
 */
async function movePhoto(item: SharedItem): Promise<SharedItem | null> {
  if ((item.kind !== 'photo' && item.kind !== 'book') || !item.file || item.file.startsWith('file:')) return item;
  try {
    const group = Paths.appleSharedContainers[APP_GROUP_ID];
    if (!group) return null;
    const from = new File(group, item.file);
    if (!from.exists) return null;
    const folder = item.kind === 'book' ? booksFolder() : photosFolder();
    if (!folder.exists) folder.create({ intermediates: true });
    const to = new File(folder, `${item.id}.${item.kind === 'book' ? 'epub' : 'jpg'}`);
    if (to.exists) to.delete();
    await from.move(to);
    return { ...item, file: to.uri };
  } catch {
    return null;
  }
}

function deletePhoto(item: SharedItem | undefined): void {
  if ((item?.kind !== 'photo' && item?.kind !== 'book') || !item.file?.startsWith('file:')) return;
  try {
    const f = new File(item.file);
    if (f.exists) f.delete();
  } catch {
    // Left in the documents folder; nothing points at it any more.
  }
}

export const shareInbox = {
  /** Takes whatever the extension left since last time, keeps it, and returns every share waiting. */
  async take(): Promise<SharedItem[]> {
    await load();
    const file = inboxFile();
    if (!file?.exists) return items;
    const kept = new Set(items.map((s) => s.id));
    const taken: SharedItem[] = [];
    for (const s of parseShares(await readJson(file))) {
      if (kept.has(s.id)) continue;
      const moved = await movePhoto(s);
      if (moved) taken.push(moved);
    }
    publish(mergeShares(items, taken));
    try {
      file.delete();
    } catch {
      // Taken again next time; the merge keeps each share once.
    }
    return items;
  },
  get(id: string | undefined): SharedItem | undefined {
    return id ? items.find((s) => s.id === id) : undefined;
  },
  /** Done with: added, cancelled from its screen, or dismissed on Today. */
  remove(id: string): void {
    if (!items.some((s) => s.id === id)) return;
    deletePhoto(items.find((s) => s.id === id));
    publish(items.filter((s) => s.id !== id));
  },
  /** Every share waiting, following each change. */
  use(): SharedItem[] {
    const [now, setNow] = useState(items);
    useEffect(() => {
      let live = true;
      listeners.add(setNow);
      load().then(() => { if (live) setNow(items); });
      return () => { live = false; listeners.delete(setNow); };
    }, []);
    return now;
  },
};
