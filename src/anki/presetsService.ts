import { nextStudyDayStart } from '../core/day';
import { ankiToday } from '../core/order';
import { presetNameProblem } from '../core/presetNames';
import { NO_COLLECTION, type NoteStore } from './noteService';
import {
  addAnkiPresetFor, countMoveReschedule, DEFAULT_PRESET_ID, moveDecksToPreset, readAnkiPresets, removeAnkiPreset, renameAnkiPreset,
  type PresetMove,
} from './presetEdits';
import { presetIdOf, PresetRefused } from './presetService';
import { countRescheduleIn } from './retentionWrites';
import { readAnkiDeckRef } from './presetWrites';
import type { SyncDb } from './sync/collectionSync';

/**
 * The Presets page (DeckPresets.tsx): every preset in the kept collection, the one a deck uses, and
 * Anki's deck options' preset actions on them (src/anki/presetEdits.ts), each under `lockAnki`, then
 * Franki's decks read in again from the collection (`refresh`, refreshFromKeptCollection). For a change
 * a person makes on a screen, call the recorded versions in optionsUndo.ts, so it joins Undo.
 */

export interface PresetsView {
  /** The preset the deck opened is studied with. */
  current: number;
  presets: { id: number; name: string; decks: string[] }[];
}

const NO_DECK = (deck: string) => `Anki doesn't have a deck called ${deck} yet. Sync with your Anki server, then try again.`;
const NO_DAY = "Franki doesn't know when your Anki collection was created. Sync once, then try again.";
const NO_PRESET = "Anki doesn't have that preset anymore. Sync, then try again.";

export async function loadPresets(store: NoteStore, deck: string): Promise<PresetsView> {
  const current = await presetIdOf(store, deck);
  return { current, presets: await store.withSyncConnection(readAnkiPresets) };
}

type Opts = { reschedule: boolean; refresh: () => Promise<void> };

/** Anki's day, for a move that may reschedule. */
async function moveOf(store: NoteStore, reschedule: boolean, now: Date): Promise<PresetMove> {
  const cs = await store.collectionSettings();
  const today = ankiToday(now, cs.dayStartsAtHour, cs.collectionCreated, cs.creationOffset);
  if (reschedule && today === undefined) throw new PresetRefused(NO_DAY);
  return { reschedule, today: today ?? 0, nextDayStartSecs: Math.floor(nextStudyDayStart(now, cs.dayStartsAtHour).getTime() / 1000) };
}

/** Runs `write` on the kept collection under the lock. */
async function inAnki<T>(store: NoteStore, write: (db: SyncDb) => Promise<T>): Promise<T> {
  if (!(await store.keptCollection())) throw new PresetRefused(NO_COLLECTION);
  return store.lockAnki(() => store.withSyncConnection(write));
}

async function deckId(db: SyncDb, deck: string): Promise<number> {
  const ref = await readAnkiDeckRef(db, deck);
  if (!ref) throw new PresetRefused(NO_DECK(deck));
  return ref.id;
}

/** A deck's id and every subdeck's, by name. */
async function withSubdecks(db: SyncDb, deck: string): Promise<number[]> {
  const native = deck.split('::').join('\x1f');
  const rows = await db.all<{ id: number; name: string }>('SELECT id, name FROM decks NOT INDEXED');
  return rows.filter((r) => r.name === native || r.name.startsWith(`${native}\x1f`)).map((r) => Number(r.id));
}

/** How many cards moving `deck` to `presetId` would reschedule: what choosing it asks about. */
export async function countChooseReschedule(store: NoteStore, deck: string, presetId: number): Promise<number> {
  return inAnki(store, async (db) => countMoveReschedule(db, [await deckId(db, deck)], presetId));
}

/** Moves `deck` to another preset (`moveDecksToPreset`). */
export async function choosePreset(store: NoteStore, deck: string, presetId: number, opts: Opts, now: Date = new Date()): Promise<{ rescheduled: number }> {
  const move = await moveOf(store, opts.reschedule, now);
  const moved = await inAnki(store, async (db) => moveDecksToPreset(db, [await deckId(db, deck)], presetId, move, now));
  if (!moved) throw new PresetRefused(NO_PRESET);
  await opts.refresh();
  return { rescheduled: moved.rescheduled };
}

/** How many cards a new preset (`cloneOf` copied, or Anki's defaults) would reschedule once `deck` moves to it. */
export async function countNewReschedule(store: NoteStore, deck: string, cloneOf: number | null): Promise<number> {
  return inAnki(store, async (db) => countMoveReschedule(db, [await deckId(db, deck)], { newFrom: cloneOf }));
}

/**
 * Makes a preset called `name`, Anki's defaults or a copy of `cloneOf`, and moves `deck` to it, as Anki's
 * Add preset and Clone preset do. Refused when the name is empty or taken.
 */
export async function newPreset(store: NoteStore, deck: string, name: string, cloneOf: number | null, opts: Opts, now: Date = new Date()): Promise<{ id: number; rescheduled: number }> {
  const move = await moveOf(store, opts.reschedule, now);
  const out = await inAnki(store, async (db) => {
    const problem = presetNameProblem(name, await readAnkiPresets(db));
    if (problem) throw new PresetRefused(problem);
    const added = await addAnkiPresetFor(db, name.trim(), cloneOf, await deckId(db, deck), move, now);
    if (!added) throw new PresetRefused(NO_PRESET);
    return added;
  });
  await opts.refresh();
  return out;
}

/** Renames a preset; refused when the name is empty or another preset's. */
export async function renamePreset(store: NoteStore, presetId: number, name: string, refresh: () => Promise<void>, now: Date = new Date()): Promise<void> {
  await inAnki(store, async (db) => {
    const problem = presetNameProblem(name, await readAnkiPresets(db), presetId);
    if (problem) throw new PresetRefused(problem);
    if (!(await renameAnkiPreset(db, presetId, name.trim(), now))) throw new PresetRefused(NO_PRESET);
  });
  await refresh();
}

/** How many cards "Use for subdecks" would reschedule. */
export async function countSubdecksReschedule(store: NoteStore, deck: string): Promise<number> {
  const presetId = await presetIdOf(store, deck);
  return inAnki(store, async (db) => countMoveReschedule(db, await withSubdecks(db, deck), presetId, await deckId(db, deck)));
}

/**
 * Anki's "Save to all subdecks": every deck under `deck` moves to its preset and takes its own limits and
 * retention. How many decks that reached, and the cards it rescheduled.
 */
export async function useForSubdecks(store: NoteStore, deck: string, opts: Opts, now: Date = new Date()): Promise<{ decks: number; rescheduled: number }> {
  const presetId = await presetIdOf(store, deck);
  const move = await moveOf(store, opts.reschedule, now);
  const out = await inAnki(store, async (db) => {
    const ids = await withSubdecks(db, deck);
    const moved = await moveDecksToPreset(db, ids, presetId, move, now, { ownFrom: await deckId(db, deck) });
    if (!moved) throw new PresetRefused(NO_PRESET);
    return { decks: ids.length - 1, rescheduled: moved.rescheduled };
  });
  await opts.refresh();
  return out;
}

/** How many cards removing a preset would reschedule, its decks moving to Default. */
export async function countRemoveReschedule(store: NoteStore, presetId: number): Promise<number> {
  return inAnki(store, async (db) => {
    const on = (await readAnkiPresets(db)).find((p) => p.id === presetId);
    const ids = await Promise.all((on?.decks ?? []).map((d) => deckId(db, d)));
    return countMoveReschedule(db, ids, DEFAULT_PRESET_ID);
  });
}

/**
 * Removes a preset (`removeAnkiPreset`): its decks move to Default, and the next sync has to replace one
 * collection with the other. Default can't be removed. It isn't in Undo: the schema change can't be taken back.
 */
export async function removePreset(store: NoteStore, presetId: number, opts: Opts, now: Date = new Date()): Promise<{ rescheduled: number }> {
  if (presetId === DEFAULT_PRESET_ID) throw new PresetRefused("Anki's Default preset can't be removed.");
  const move = await moveOf(store, opts.reschedule, now);
  const moved = await inAnki(store, (db) => removeAnkiPreset(db, presetId, move, now));
  if (!moved) throw new PresetRefused(NO_PRESET);
  await opts.refresh();
  return { rescheduled: moved.rescheduled };
}

/** How many cards new FSRS weights for `deck`'s preset would reschedule: the review cards of every deck on it. */
export async function countWeightsReschedule(store: NoteStore, deck: string): Promise<number> {
  const presetId = await presetIdOf(store, deck);
  return inAnki(store, async (db) => {
    const on = (await readAnkiPresets(db)).find((p) => p.id === presetId);
    return countRescheduleIn(db, await Promise.all((on?.decks ?? []).map((d) => deckId(db, d))));
  });
}
