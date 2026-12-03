import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { isInDeck } from '../core/deckTree';
import { Refusal } from '../core/failure';
import { ankiGuids, type NoteStore } from '../anki/noteService';
import { exportTsv } from '../import/exportTsv';
import { buildDeckPackage } from '../anki/transfer';
import { reviewWrites } from '../core/writeQueue';
import type { AnkiLink } from '../db/ankiLink';

/**
 * Shares a deck's notes, and its subdecks', as Anki text files through the share sheet, one file per
 * note type (src/import/exportTsv.ts). Written to the caches folder, which iOS clears. Returns how
 * many notes were shared; the share sheet is the person's to dismiss, so a file they back out of
 * still counts. Throws a `Refusal` when there's nothing to share or the share sheet isn't there.
 */
export async function shareDeckNotes(repo: NoteStore, deck: string): Promise<number> {
  const [all, noteTypes, cards] = await Promise.all([repo.listNotes(), repo.listNoteTypes(), repo.listCards()]);
  const notes = all.filter((n) => isInDeck(n.deck, deck));
  if (!notes.length) throw new Refusal(`"${deck}" has no notes to export.`);
  if (!(await Sharing.isAvailableAsync())) throw new Refusal("Couldn't open the share sheet on this device, so nothing was exported.");
  const ids = new Set(notes.map((n) => n.id));
  const guids = await ankiGuids(repo, cards.filter((c) => ids.has(c.noteId)));
  for (const f of exportTsv(notes, noteTypes, deck.replace(/::/g, ' - '), guids)) {
    const file = new File(Paths.cache, f.name);
    file.create({ overwrite: true });
    await file.write(f.text);
    await Sharing.shareAsync(file.uri, { UTI: 'public.plain-text', mimeType: 'text/plain', dialogTitle: `Export ${f.name}` });
  }
  return notes.length;
}

/**
 * Shares a deck, with its subdecks, as an Anki deck package (.apkg) through the share sheet
 * (src/anki/apkgExport.ts): with its study history, or with every card new for giving to someone
 * else. Only for a deck in the kept Anki collection (`canPackageDeck`). The answers Review is still
 * writing go in first. Returns how many notes went into it.
 */
export async function shareDeckPackage(repo: AnkiLink, deck: string, withScheduling: boolean): Promise<number> {
  if (!(await Sharing.isAvailableAsync())) throw new Refusal("Couldn't open the share sheet on this device, so nothing was exported.");
  await reviewWrites.idle();
  const { file, notes } = await repo.lockAnki(() => buildDeckPackage(repo, deck, withScheduling));
  await Sharing.shareAsync(file.uri, { mimeType: 'application/octet-stream', dialogTitle: `Export "${deck}"` });
  return notes;
}
