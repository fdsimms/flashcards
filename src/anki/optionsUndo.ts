import type { CollectionPrefs } from '../core/collectionPrefs';
import { CUSTOM_STUDY_DECK, isLimitChange, type CustomStudy } from '../core/customStudy';
import type { FilteredDeckConfig } from '../core/filteredDeck';
import type { PresetOptions } from '../core/presetOptions';
import type { RowScope } from '../db/rowSnapshot';
import { recorded } from './changeUndo';
import { saveCollectionPrefs } from './collectionPrefsService';
import { runCustomStudy } from './customStudyService';
import { emptyFilteredDeckNamed, rebuildFilteredDeck, saveFilteredDeckFor } from './filteredDeckService';
import type { NoteStore } from './noteService';
import { saveDeckOwn, savePreset, savePresetMore } from './presetService';
import type { PresetMore } from '../core/presetMore';
import type { DeckOwnChange } from './presetWrites';
import type { AnkiRowKeys } from './rowUndo';
import type { SyncDb } from './sync/collectionSync';

/**
 * Undo and Redo (src/anki/changeUndo.ts) for what changes a preset, the collection's preferences or a
 * filtered deck (#445): Anki options, Scheduling, building, rebuilding and emptying a filtered deck, and
 * Custom Study, each of which Anki can undo. Which cards they reach isn't known until they run (a filtered deck's
 * search, the decks a preset reaches), so they're read broadly and kept to the rows that changed
 * (`onlyChanged`).
 */

/**
 * Every card and deck, `presetId`'s row, and the review log rows added since the first call (a
 * retention change's "Rescheduled" rows), for a change read broadly.
 */
function broadKeys(presetId?: number) {
  let lastRevlog: number | undefined;
  return async (db: SyncDb, result?: unknown): Promise<AnkiRowKeys> => {
    lastRevlog ??= Number((await db.first<{ m: number | null }>('SELECT max(id) AS m FROM revlog'))?.m ?? 0);
    const ids = async (sql: string) => (await db.all<{ id: number }>(sql)).map((r) => [Number(r.id)]);
    return {
      cards: await ids('SELECT id FROM cards'),
      decks: await ids('SELECT id FROM decks'),
      ...(presetId === undefined ? {} : { deck_config: [[presetId]] }),
      ...(result === undefined ? {} : { revlog: await ids(`SELECT id FROM revlog WHERE id > ${lastRevlog}`) }),
    };
  };
}

/** Franki's copy of every card, and the decks' Anki settings by name (`extra`: names a change may add). */
async function broadScope(store: NoteStore, extra: string[] = []): Promise<RowScope> {
  const [notes, params] = await Promise.all([store.listNotes(), store.listDeckParams()]);
  return { noteIds: notes.map((n) => n.id), decks: [...new Set([...params.keys(), ...extra])], tables: ['cards', 'deck_params'] };
}

/** A deck's name and every one above it ("A::B::C" gives A, A::B and A::B::C), which building it may make. */
const withParents = (name: string) => name.split('::').map((_, i, parts) => parts.slice(0, i + 1).join('::'));

const cards = (n: number) => `${n.toLocaleString('en-US')} ${n === 1 ? 'card' : 'cards'}`;

/** Saves a deck's Anki options (`savePreset`), recorded for Undo with the cards a new retention reached. */
export async function savePresetRecorded(
  store: NoteStore, deck: string, presetId: number, options: PresetOptions,
  opts: { reschedule: boolean; refresh: () => Promise<void> }, now: Date = new Date(),
) {
  return recorded(store, {
    label: 'Save Anki options',
    franki: await broadScope(store),
    ankiKeys: broadKeys(presetId),
    onlyChanged: true,
  }, () => savePreset(store, deck, presetId, options, opts, now),
  (r) => (r.rescheduled ? `Saved the options and rescheduled ${cards(r.rescheduled)}.` : 'Saved the options.'), now);
}

/** The config values Scheduling's preferences are kept in (`collectionPrefsService.ts`'s KEYS). */
const PREF_KEYS = ['rollover', 'collapseTime', 'timeLim', 'newCardsIgnoreReviewLimit', 'applyAllParentLimits', 'loadBalancerEnabled', 'estTimes', 'dueCounts', 'flagLabels'];

/** Saves collection preferences (`saveCollectionPrefs`), recorded for Undo. */
export async function saveCollectionPrefsRecorded(store: NoteStore, change: Partial<CollectionPrefs>, now: Date = new Date()) {
  return recorded(store, {
    label: 'Change scheduling settings',
    franki: { settingKeys: ['collection_settings'], tables: ['settings'] },
    ankiKeys: async () => ({ config: PREF_KEYS.map((k) => [k]) }),
  }, () => saveCollectionPrefs(store, change, now), () => 'Saved the scheduling settings.', now);
}

/** Makes or changes a filtered deck and builds it (`saveFilteredDeckFor`), recorded for Undo. */
export async function saveFilteredDeckRecorded(
  store: NoteStore, existing: string | undefined, config: FilteredDeckConfig, refresh: () => Promise<void>, now: Date = new Date(),
) {
  return recorded(store, {
    label: existing === undefined ? 'New filtered deck' : 'Change filtered deck',
    franki: await broadScope(store, withParents(config.name)),
    ankiKeys: broadKeys(),
    onlyChanged: true,
  }, () => saveFilteredDeckFor(store, existing, config, refresh, now), (r) => `Built ${r.name} with ${cards(r.count)}.`, now);
}

/** Rebuilds a filtered deck (`rebuildFilteredDeck`), recorded for Undo: Undo puts back the cards it held, in their order. */
export async function rebuildFilteredDeckRecorded(store: NoteStore, deck: string, refresh: () => Promise<void>, now: Date = new Date()) {
  return recorded(store, {
    label: 'Rebuild',
    franki: await broadScope(store),
    ankiKeys: broadKeys(),
    onlyChanged: true,
  }, () => rebuildFilteredDeck(store, deck, refresh, now), (n) => `Rebuilt ${deck} with ${cards(n)}.`, now);
}

/** Empties a filtered deck (`emptyFilteredDeckNamed`), recorded for Undo. */
export async function emptyFilteredDeckRecorded(store: NoteStore, deck: string, refresh: () => Promise<void>, now: Date = new Date()) {
  return recorded(store, {
    label: 'Empty',
    franki: await broadScope(store),
    ankiKeys: broadKeys(),
    onlyChanged: true,
  }, () => emptyFilteredDeckNamed(store, deck, refresh, now), (n) => `Emptied ${deck}: ${cards(n)} went back to their own decks.`, now);
}

/** Custom Study (`runCustomStudy`): today's limits raised, or cards gathered into its session deck, recorded for Undo. */
export async function runCustomStudyRecorded(store: NoteStore, deck: string, study: CustomStudy, refresh: () => Promise<void>, now: Date = new Date()) {
  return recorded(store, {
    label: 'Custom study',
    franki: await broadScope(store, [deck, CUSTOM_STUDY_DECK]),
    ankiKeys: broadKeys(),
    onlyChanged: true,
  }, () => runCustomStudy(store, deck, study, refresh, now), (r) => (r.kind === 'deck'
    ? `Moved ${cards(r.moved)} into ${r.deck}.`
    : isLimitChange(study) && study.kind === 'moreNew' ? `Raised today's new card limit for ${deck}.` : `Raised today's review limit for ${deck}.`), now);
}

/** One of Anki options' other groups saved (`savePresetMore`), recorded for Undo; `named` is the group's `named` (PRESET_GROUPS). */
export async function savePresetMoreRecorded(store: NoteStore, deck: string, presetId: number, change: Partial<PresetMore>, named: string, refresh: () => Promise<void>, now: Date = new Date()) {
  return recorded(store, {
    label: `Change ${named}`,
    franki: await broadScope(store),
    ankiKeys: broadKeys(presetId),
    onlyChanged: true,
  }, () => savePresetMore(store, deck, presetId, change, refresh, now), () => `Saved the ${named}.`, now);
}

/** "This deck only" saved (`saveDeckOwn`), recorded for Undo with the cards its own retention rescheduled. */
export async function saveDeckOwnRecorded(
  store: NoteStore, deck: string, change: DeckOwnChange,
  opts: { reschedule: boolean; refresh: () => Promise<void> }, now: Date = new Date(),
) {
  return recorded(store, {
    label: "Change this deck's own settings",
    franki: await broadScope(store),
    ankiKeys: broadKeys(),
    onlyChanged: true,
  }, () => saveDeckOwn(store, deck, change, opts, now),
  (r) => (r.rescheduled ? `Saved ${deck}'s own settings and rescheduled ${cards(r.rescheduled)}.` : `Saved ${deck}'s own settings.`), now);
}
