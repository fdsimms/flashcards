import type { CollectionPrefs } from '../core/collectionPrefs';
import { CUSTOM_STUDY_DECK, isLimitChange, type CustomStudy } from '../core/customStudy';
import type { GoalTarget } from '../core/dailyGoal';
import type { FilteredDeckConfig } from '../core/filteredDeck';
import type { PresetOptions } from '../core/presetOptions';
import { DECK_TABLES, type RowScope } from '../db/rowSnapshot';
import { recorded } from './changeUndo';
import { saveCollectionPrefs } from './collectionPrefsService';
import { runCustomStudy } from './customStudyService';
import { emptyFilteredDeckNamed, rebuildFilteredDeck, saveFilteredDeckFor } from './filteredDeckService';
import type { NoteStore } from './noteService';
import { saveDeckNewLimit, saveDeckOwn, savePreset, savePresetMore } from './presetService';
import { choosePreset, newPreset, renamePreset, useForSubdecks } from './presetsService';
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

/** Every card and deck, every preset (one may be added), and the review log rows added since the first call: a preset action read broadly. */
function presetsKeys() {
  const broad = broadKeys();
  return async (db: SyncDb, result?: unknown): Promise<AnkiRowKeys> => ({
    ...(await broad(db, result)),
    deck_config: (await db.all<{ id: number }>('SELECT id FROM deck_config')).map((r) => [Number(r.id)]),
  });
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

/**
 * Limits raised to what a deck's daily goal has time for (`write`), then the goal worked out again (`retune`) as part of
 * the same change, since it writes its new card limit to the same decks: recorded apart, it would leave Undo refusing the
 * raise as changed since. The raise stands if `retune` fails, so it still goes on Undo, and the failure comes back as `problem`.
 */
async function raiseRecorded(store: NoteStore, a: { label: string; said: string; write: () => Promise<void>; retune: () => Promise<unknown> }, now: Date) {
  let problem: unknown;
  const [params, settings] = await Promise.all([store.listDeckParams(), store.listDeckSettings()]);
  const { change } = await recorded(store, {
    label: a.label,
    // Every deck: in the daily time budget, the retune sets the others' new card limits too.
    franki: { decks: [...new Set([...params.keys(), ...settings.keys()])], tables: DECK_TABLES },
    ankiKeys: async (db) => ({ decks: (await db.all<{ id: number }>('SELECT id FROM decks')).map((r) => [Number(r.id)]) }),
    onlyChanged: true,
  }, async () => {
    await a.write();
    await a.retune().catch((e) => { problem = e; });
  }, () => a.said, now);
  return { change, problem };
}

/**
 * A deck's review limit raised to what its daily goal has time for (`GoalResult.reviewLimit`), for this deck
 * only: "This deck only" in Anki (`saveDeckOwn`), or Deck options' own limit for a deck with no preset (`target`).
 */
export async function raiseReviewLimitRecorded(
  store: NoteStore, deck: string, target: GoalTarget, limit: number,
  o: { refresh: () => Promise<void>; retune: () => Promise<unknown> }, now: Date = new Date(),
) {
  return raiseRecorded(store, {
    label: 'Raise review limit',
    said: `Raised ${deck}'s review limit to ${limit.toLocaleString('en-US')}.`,
    retune: o.retune,
    write: async () => {
      if (target === 'anki') await saveDeckOwn(store, deck, { reviewLimit: limit }, { reschedule: false, refresh: o.refresh }, now);
      else await store.saveDeckSettings(deck, { ...(await store.listDeckSettings()).get(deck), reviewsPerDay: limit });
    },
  }, now);
}

/**
 * The new card limits of the decks under a goal's deck raised to what the goal has time for (`GoalResult.subdeckLimits`),
 * each for that deck only, so the other decks on its preset keep theirs. `what` is what the message calls them ("tier limits").
 */
export async function raiseSubdeckLimitsRecorded(
  store: NoteStore, deck: string, decks: { deck: string; target: GoalTarget }[], limit: number, what: string,
  o: { retune: () => Promise<unknown> }, now: Date = new Date(),
) {
  return raiseRecorded(store, {
    label: `Raise ${what}`,
    said: `Raised ${deck}'s ${what} to ${limit.toLocaleString('en-US')} new cards a day.`,
    retune: o.retune,
    write: async () => {
      for (const d of decks) {
        if (d.target === 'anki') await saveDeckNewLimit(store, d.deck, limit, now);
        else await store.saveDeckSettings(d.deck, { ...(await store.listDeckSettings()).get(d.deck), newPerDay: limit });
      }
    },
  }, now);
}

const rescheduledLine = (n: number) => (n ? ` and rescheduled ${cards(n)}` : '');

/** Moves a deck to another preset (`choosePreset`), recorded for Undo. */
export async function choosePresetRecorded(store: NoteStore, deck: string, presetId: number, presetName: string, opts: { reschedule: boolean; refresh: () => Promise<void> }, now: Date = new Date()) {
  return recorded(store, { label: 'Change preset', franki: await broadScope(store), ankiKeys: presetsKeys(), onlyChanged: true },
    () => choosePreset(store, deck, presetId, opts, now), (r) => `${deck} uses "${presetName}" now${rescheduledLine(r.rescheduled)}.`, now);
}

/** A new preset (Anki's defaults, or a copy) that `deck` moves to (`newPreset`), recorded for Undo. */
export async function newPresetRecorded(store: NoteStore, deck: string, name: string, cloneOf: number | null, opts: { reschedule: boolean; refresh: () => Promise<void> }, now: Date = new Date()) {
  return recorded(store, { label: cloneOf === null ? 'New preset' : 'Clone preset', franki: await broadScope(store), ankiKeys: presetsKeys(), onlyChanged: true },
    () => newPreset(store, deck, name, cloneOf, opts, now), (r) => `Made "${name.trim()}" for ${deck}${rescheduledLine(r.rescheduled)}.`, now);
}

/** Renames a preset (`renamePreset`), recorded for Undo. */
export async function renamePresetRecorded(store: NoteStore, presetId: number, name: string, refresh: () => Promise<void>, now: Date = new Date()) {
  return recorded(store, { label: 'Rename preset', franki: await broadScope(store), ankiKeys: async () => ({ deck_config: [[presetId]] }), onlyChanged: true },
    () => renamePreset(store, presetId, name, refresh, now), () => `Renamed the preset "${name.trim()}".`, now);
}

/** "Use for subdecks" (`useForSubdecks`), recorded for Undo. */
export async function useForSubdecksRecorded(store: NoteStore, deck: string, opts: { reschedule: boolean; refresh: () => Promise<void> }, now: Date = new Date()) {
  return recorded(store, { label: 'Use for subdecks', franki: await broadScope(store), ankiKeys: presetsKeys(), onlyChanged: true },
    () => useForSubdecks(store, deck, opts, now), (r) => `${r.decks === 1 ? '1 subdeck uses' : `${r.decks} subdecks use`} ${deck}'s preset now${rescheduledLine(r.rescheduled)}.`, now);
}
