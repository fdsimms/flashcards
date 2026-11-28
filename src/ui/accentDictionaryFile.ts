import { Directory, File, Paths } from 'expo-file-system';
import { useEffect, useState } from 'react';
import { ACCENT_DICTIONARY, parseAccents, type AccentDictionary } from '../core/accentDictionary';
import { Refusal } from '../core/failure';
import { connection } from './connection';

/**
 * The phone's side of the Japanese accent dictionary (src/core/accentDictionary.ts): Kanjium's file in
 * the documents folder, downloaded once as a Japanese font is (src/ui/fontDownloads.ts), read into memory
 * the first time something asks, and shared by every screen that shows an accent.
 */

/** How long the download may go without receiving anything before it's given up. */
const STALLED_MS = 15_000;

const folder = () => new Directory(Paths.document, ACCENT_DICTIONARY.dir);
const file = () => new File(folder(), ACCENT_DICTIONARY.name);

let loaded: Promise<AccentDictionary | null> | null = null;
const listeners = new Set<() => void>();
const changed = () => { for (const l of listeners) l(); };

/** Whether the whole file is on the phone. */
export function hasAccentDictionary(): boolean {
  try {
    const f = file();
    return f.exists && f.size === ACCENT_DICTIONARY.bytes;
  } catch {
    return false;
  }
}

/** The dictionary, read the first time it's asked for; null while it isn't downloaded. */
export function loadAccentDictionary(): Promise<AccentDictionary | null> {
  if (!hasAccentDictionary()) return Promise.resolve(null);
  loaded ??= file().text().then(parseAccents, () => { loaded = null; return null; });
  return loaded;
}

/**
 * Downloads the file. `onProgress` gets 0 to 1. Given up when nothing arrives for STALLED_MS, and a file of
 * the wrong size is thrown away, so a half-written one never passes for the dictionary.
 */
export async function downloadAccentDictionary(onProgress: (done: number) => void): Promise<void> {
  if (connection.get().path === 'none') throw new Refusal("You're offline. Connect to the internet and try again.");
  const dir = folder();
  dir.create({ idempotent: true, intermediates: true });
  const part = new File(dir, `${ACCENT_DICTIONARY.name}.part`);
  const abort = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const idle = () => { clearTimeout(timer); timer = setTimeout(() => abort.abort(), STALLED_MS); };
  idle();
  try {
    await File.downloadFileAsync(ACCENT_DICTIONARY.url, part, {
      idempotent: true,
      signal: abort.signal,
      onProgress: (p) => { idle(); onProgress(p.bytesWritten / ACCENT_DICTIONARY.bytes); },
    });
    if (part.size !== ACCENT_DICTIONARY.bytes) throw new Refusal("The accent dictionary didn't download completely. Try again.");
    await part.move(file(), { overwrite: true });
  } catch (e) {
    try { if (part.exists) part.delete(); } catch { /* already gone */ }
    if (abort.signal.aborted) throw new Refusal('The download stopped. Check your connection, then try again.');
    throw e;
  } finally {
    clearTimeout(timer);
  }
  loaded = null;
  changed();
}

/** Deletes the file; accents stop showing. */
export function removeAccentDictionary(): void {
  try {
    const f = file();
    if (f.exists) f.delete();
  } catch {
    // Already gone.
  }
  loaded = null;
  changed();
}

/** The dictionary for a screen, once read; null while it isn't downloaded (or is still being read). */
export function useAccentDictionary(): AccentDictionary | null {
  const [dictionary, setDictionary] = useState<AccentDictionary | null>(null);
  useEffect(() => {
    let live = true;
    const read = () => { void loadAccentDictionary().then((d) => { if (live) setDictionary(d); }); };
    read();
    listeners.add(read);
    return () => { live = false; listeners.delete(read); };
  }, []);
  return dictionary;
}
