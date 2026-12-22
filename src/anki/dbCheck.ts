import { Refusal } from '../core/failure';
import { templateOrdinals } from '../core/template';
import type { NoteType } from '../core/types';
import { ankiDeckIdOrCreate, humanName, insertNormalDeck, isFiltered } from './deckEdits';
import { addCards, ankiNoteType, canonicalTags } from './noteWrites';
import { hasUnicase, type SyncDb } from './sync/collectionSync';
import { cleanField, sortFieldAndChecksum } from './sync/noteFields';
import { COL_MODIFIED_SQL, SCHEMA_CHANGED_SQL } from './writeback';

/**
 * Anki's Check Database (rslib dbcheck.rs, with the SQL it runs from storage/card, storage/revlog and
 * storage/dbcheck), on the kept collection: the file's own integrity check and optimize, then, in one
 * transaction, card properties out of range, cards whose note is gone, decks cards name that are gone, cards
 * marked filtered in a normal deck, each note against its note type (duplicate and template-less cards,
 * field count, fields normalized, tags re-registered, missing cards generated), the review log, missing
 * parent decks, the next new-card position, and ids in the future. As in Anki, the fixes that a normal
 * sync can't carry mark the schema changed (`scm`), so the next sync replaces one side's collection with the
 * other's. Held to what Anki's own check does to the same broken copies (tests/fixtures/anki/db-check-vectors.json).
 *
 * Not ported: recovering a note type that's gone (Franki refuses instead, `DbCheckRefused`) and fixing
 * text that isn't UTF-8 (SQLite on the phone reads it, so there's nothing to tell Anki's case from).
 */

export class DbCheckRefused extends Refusal {}

/** What the check found and fixed, by Anki's own headings (rslib `CheckDatabaseOutput`). */
export interface DbCheckReport {
  cardPropertiesInvalid: number;
  cardPositionTooHigh: number;
  cardsMissingNote: number;
  decksMissing: number;
  revlogPropertiesInvalid: number;
  templatesMissing: number;
  cardOrdsDuplicated: number;
  fieldCountMismatch: number;
  invalidIds: number;
  cardLastReviewTimeEmpty: number;
  /** A fix only a full sync can carry was made: the next sync replaces one side's collection. */
  schemaChanged: boolean;
}

export interface DbCheckContext {
  now: Date;
  /** Anki's day number today (`ankiDayNumber`). */
  today: number;
  /** Franki's copy of the collection's note types, by name: their templates decide which cards a note generates. */
  noteTypes: Map<string, NoteType>;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** `PRAGMA quick_check`, then `vacuum; reindex; analyze`, outside the check's transaction as Anki runs them. */
async function integrityAndOptimize(db: SyncDb): Promise<void> {
  const row = await db.first<Record<string, string>>('PRAGMA quick_check');
  if (!row || Object.values(row)[0] !== 'ok') {
    throw new DbCheckRefused("The collection file is damaged, so Check database can't fix it. Download the server's collection from Settings, Sync, or restore a backup.");
  }
  await db.run('VACUUM');
  await db.run('REINDEX');
  await db.run('ANALYZE');
}

/** rslib storage/card's fix_*.sql: positions, due days, intervals and ordinals out of range. */
async function fixCardProperties(db: SyncDb, today: number, mtime: number, report: DbCheckReport): Promise<void> {
  const changes = async (sql: string, ...args: (number | boolean)[]) => {
    await db.run(sql, ...args.map((a) => (typeof a === 'boolean' ? Number(a) : a)));
    return Number((await db.first<{ n: number }>('SELECT changes() AS n'))!.n);
  };
  report.cardPositionTooHigh += await changes(
    'UPDATE cards SET due = (CASE WHEN type = 0 AND queue != 4 THEN 1000000 + due % 1000000 ELSE due END), mod = ?, usn = -1 '
    + 'WHERE due != (CASE WHEN type = 0 AND queue != 4 THEN 1000000 + due % 1000000 ELSE due END) AND due >= 1000000', mtime);
  report.cardPropertiesInvalid += await changes(
    'UPDATE cards SET due = (CASE WHEN queue = 2 AND due > 100000 THEN ?1 ELSE min(max(round(due), -2147483648), 2147483647) END), mod = ?2, usn = -1 '
    + 'WHERE due != (CASE WHEN queue = 2 AND due > 100000 THEN ?1 ELSE min(max(round(due), -2147483648), 2147483647) END)', today, mtime);
  // v1 scheduling is long gone: ?3 is false.
  report.cardPropertiesInvalid += await changes(
    'UPDATE cards SET odue = (CASE WHEN odue > 0 AND (type = 1 OR queue = 2) AND NOT odid THEN 0 ELSE min(max(round(odue), -2147483648), 2147483647) END), mod = ?, usn = -1 '
    + 'WHERE odue != (CASE WHEN odue > 0 AND (type = 1 OR queue = 2) AND NOT odid THEN 0 ELSE min(max(round(odue), -2147483648), 2147483647) END)', mtime);
  report.cardPropertiesInvalid += await changes(
    'UPDATE cards SET ivl = min(max(round(ivl), 0), 2147483647), mod = ?, usn = -1 WHERE ivl != min(max(round(ivl), 0), 2147483647)', mtime);
  report.cardPropertiesInvalid += await changes('UPDATE cards SET mod = cast(mod AS integer) WHERE mod != cast(mod AS integer)');
  report.cardPropertiesInvalid += await changes(
    'UPDATE cards SET ord = max(0, min(30000, ord)), mod = ?, usn = -1 WHERE ord != max(0, min(30000, ord))', mtime);

  // Each studied card's last review time (data.lrt) from its log (memory_state.rs `get_last_revlog_info`),
  // written without touching mod or usn, as Anki's storage-level update_card does.
  const log = await db.all<{ id: number; cid: number; ease: number; type: number; factor: number }>('SELECT id, cid, ease, type, factor FROM revlog ORDER BY cid, id');
  const last = new Map<number, number | undefined>();
  for (const e of log) {
    const cid = Number(e.cid);
    if (e.ease > 0 && !(e.type === 3 && e.factor === 0)) last.set(cid, Math.floor(Number(e.id) / 1000));
    else if (e.type === 4 && e.factor === 0) last.set(cid, undefined);
    else if (!last.has(cid)) last.set(cid, undefined);
  }
  for (const [cid, lrt] of last) {
    const card = await db.first<{ type: number; data: string }>('SELECT type, data FROM cards WHERE id = ?', cid);
    if (!card || card.type === 0) continue;
    let data: Record<string, unknown> = {};
    try { const parsed = JSON.parse(card.data || '{}'); if (parsed && typeof parsed === 'object') data = parsed; } catch { /* Anki reads bad data as empty */ }
    const current = typeof data.lrt === 'number' ? data.lrt : undefined;
    if (current === lrt) continue;
    await db.run('UPDATE cards SET data = ? WHERE id = ?', withLastReview(card.data, lrt), cid);
    report.cardLastReviewTimeEmpty++;
  }
}

/**
 * A card's data JSON with `lrt` set (or taken out), edited in the text rather than parsed and written again,
 * so the other values keep the form Anki wrote them in (`1.0` stays `1.0`, which JSON.stringify would make `1`).
 * `lrt` goes where Anki's CardData puts it: after the FSRS values, before custom data (`cd`).
 */
export function withLastReview(data: string, lrt: number | undefined): string {
  const text = data && data.trim().startsWith('{') ? data.trim() : '{}';
  const without = text.replace(/,?"lrt":-?\d+(\.\d+)?/, '').replace(/^\{,/, '{');
  if (lrt === undefined) return without;
  const cd = without.indexOf('"cd":');
  const at = cd >= 0 ? cd : without.length - 1;
  const before = without.slice(0, at).replace(/,$/, '');
  const sep = before === '{' ? '' : ',';
  return `${before}${sep}"lrt":${lrt}${cd >= 0 ? `,${without.slice(at)}` : without.slice(at)}`;
}

/** The collection's notes whose note type is gone: Anki recovers one as a new note type, which Franki doesn't. */
async function notesWithoutType(db: SyncDb): Promise<number> {
  return Number((await db.first<{ n: number }>('SELECT COUNT(*) AS n FROM notes WHERE mid NOT IN (SELECT id FROM notetypes)'))!.n);
}

/**
 * Each note against its note type, as `check_notetypes` does: duplicate card ordinals and cards past the
 * last template (a normal note type) deleted, the field count fixed (tagged db-check), the modified time
 * pulled back from the future, fields normalized with the sort field and checksum worked out again (mod and
 * usn kept, as Anki's storage write keeps them), tags re-registered, and a card added for each template the
 * note generates and has none for.
 */
async function checkNotes(db: SyncDb, ctx: DbCheckContext, report: DbCheckReport): Promise<void> {
  const nowSecs = Math.floor(ctx.now.getTime() / 1000);
  const normalize = await configBool(db, 'normalizeNoteText', true);
  const expanded = (await db.all<{ tag: string }>('SELECT tag FROM tags WHERE collapsed = 0')).map((r) => r.tag);
  await db.run('DELETE FROM tags');
  const types = await db.all<{ id: number; name: string }>('SELECT id, name FROM notetypes NOT INDEXED');
  const notes = await db.all<{ id: number; mid: number; mod: number; tags: string; flds: string }>('SELECT id, mid, mod, tags, flds FROM notes ORDER BY mid, id');
  for (const t of types) {
    const group = notes.filter((n) => Number(n.mid) === Number(t.id));
    if (!group.length) continue;
    const franki = ctx.noteTypes.get(t.name);
    if (!franki) throw new DbCheckRefused(`Franki doesn't have the note type "${t.name}" yet. Sync, then try again.`);
    const nt = (await ankiNoteType(db, t.name, franki.fields))!;
    for (const n of group) {
      const cards = await db.all<{ id: number; ord: number }>('SELECT id, ord FROM cards WHERE nid = ? ORDER BY ord, id', n.id);
      const seen = new Set<number>();
      for (const c of cards) {
        if (seen.has(c.ord)) {
          await db.run('DELETE FROM cards WHERE id = ?', c.id);
          report.cardOrdsDuplicated++;
          continue;
        }
        seen.add(c.ord);
        if (franki.kind !== 'cloze' && c.ord >= franki.templates.length) {
          await db.run('DELETE FROM cards WHERE id = ?', c.id);
          report.templatesMissing++;
          seen.delete(c.ord);
        }
      }
      let values = n.flds.split('\x1f');
      let tags = n.tags.split(/[ 　]+/).filter(Boolean);
      const want = Math.max(nt.fieldNames.length, 1);
      if (values.length !== want) {
        while (values.length < want) values.push('');
        while (values.length > want && values.length > 1) { const lastField = values.pop()!; values[values.length - 1] += `; ${lastField}`; }
        tags = [...tags, 'db-check'];
        report.fieldCountMismatch++;
      }
      values = values.map((v) => (normalize ? cleanField(v).normalize('NFC') : cleanField(v)));
      const { sfld, csum } = sortFieldAndChecksum(values, nt.sortFieldIdx);
      const canonical = await canonicalTags(db, tags, true);
      await db.run('UPDATE notes SET flds = ?, sfld = ?, csum = ?, tags = ?, mod = ? WHERE id = ?', values.join('\x1f'), sfld, csum, canonical, Math.min(Number(n.mod), nowSecs), n.id);

      const fields = Object.fromEntries(nt.fieldNames.map((name, i) => [name, values[i] ?? '']));
      let ords = templateOrdinals({ id: String(n.id), deck: '', model: t.name, fields, tags: [] }, franki);
      // Anki's `ensure_not_empty`: a note left with no card at all gets its first.
      if (!ords.length && !seen.size) ords = [0];
      const missing = ords.filter((o) => !seen.has(o));
      if (missing.length) {
        const home = await db.first<{ did: number }>('SELECT CASE odid WHEN 0 THEN did ELSE odid END AS did FROM cards WHERE nid = ? ORDER BY ord LIMIT 1', n.id);
        await addCards(db, Number(n.id), Number(home?.did ?? 1), missing, ctx.now);
      }
    }
  }
  for (const tag of expanded) await db.run('UPDATE tags SET collapsed = 0 WHERE tag = ?', tag);
}

async function configBool(db: SyncDb, key: string, fallback: boolean): Promise<boolean> {
  const row = await db.first<{ val: Uint8Array | string }>('SELECT val FROM config WHERE KEY = ?', key);
  if (!row) return fallback;
  const text = typeof row.val === 'string' ? row.val : new TextDecoder().decode(row.val);
  return text.trim() === 'true' ? true : text.trim() === 'false' ? false : fallback;
}

/** Ids past tomorrow moved back, in notes, cards and the review log (rslib storage/dbcheck invalid_ids_*.sql). */
async function fixInvalidIds(db: SyncDb, now: Date): Promise<number> {
  const cutoff = now.getTime() + DAY_MS;
  const count = Number((await db.first<{ n: number }>(
    'SELECT (SELECT COUNT(*) FROM notes WHERE id > ?1) + (SELECT COUNT(*) FROM cards WHERE id > ?1) + (SELECT COUNT(*) FROM revlog WHERE id > ?1) AS n', cutoff,
  ))!.n);
  if (!count) return 0;
  for (const [source, foreign] of [['notes', ['cards', 'nid']], ['cards', ['revlog', 'cid']], ['revlog', undefined]] as const) {
    await db.run('DROP TABLE IF EXISTS invalid_ids');
    await db.run(
      `CREATE TEMPORARY TABLE invalid_ids AS WITH max_existing_valid_id AS (SELECT coalesce(max(id), 0) AS max_id FROM ${source} WHERE id <= ${cutoff}), `
      + `first_new_id AS (SELECT CASE WHEN ${now.getTime()} > (SELECT max_id FROM max_existing_valid_id) THEN ${now.getTime()} ELSE (SELECT max_id FROM max_existing_valid_id) + 1 END AS id) `
      + `SELECT id, (SELECT id FROM first_new_id) + row_number() OVER (ORDER BY id) - 1 AS new_id FROM ${source} WHERE id > ${cutoff}`,
    );
    for (const [table, column] of [[source, 'id'], ...(foreign ? [foreign] : [])] as const) {
      await db.run(`UPDATE ${table} SET ${column} = (SELECT invalid_ids.new_id FROM invalid_ids WHERE invalid_ids.id = ${table}.${column} LIMIT 1) WHERE ${table}.${column} IN (SELECT invalid_ids.id FROM invalid_ids)`);
    }
  }
  await db.run('DROP TABLE IF EXISTS invalid_ids');
  return count;
}

/** Runs Check Database on the kept collection. Call it inside `lockAnki`, with no sync running. */
export async function checkAnkiDatabase(db: SyncDb, ctx: DbCheckContext): Promise<DbCheckReport> {
  if (!(await hasUnicase(db))) throw new DbCheckRefused("This build of Franki can't check your Anki collection. Rebuild the app, or run Check Database in Anki and sync.");
  const orphanedNotes = await notesWithoutType(db);
  if (orphanedNotes) {
    throw new DbCheckRefused(`${orphanedNotes === 1 ? 'A note has' : `${orphanedNotes} notes have`} a note type the collection no longer has. Franki can't recover it: run Check Database in Anki on a computer, then sync.`);
  }
  await integrityAndOptimize(db);
  const report: DbCheckReport = {
    cardPropertiesInvalid: 0, cardPositionTooHigh: 0, cardsMissingNote: 0, decksMissing: 0, revlogPropertiesInvalid: 0, templatesMissing: 0,
    cardOrdsDuplicated: 0, fieldCountMismatch: 0, invalidIds: 0, cardLastReviewTimeEmpty: 0, schemaChanged: false,
  };
  const mtime = Math.floor(ctx.now.getTime() / 1000);
  await db.transaction(async () => {
    // check_card_properties
    await fixCardProperties(db, ctx.today, mtime, report);
    let schema = report.cardLastReviewTimeEmpty > 0;

    // check_orphaned_cards
    await db.run('DELETE FROM cards WHERE nid NOT IN (SELECT id FROM notes)');
    report.cardsMissingNote = Number((await db.first<{ n: number }>('SELECT changes() AS n'))!.n);
    if (report.cardsMissingNote) schema = true;

    // check_missing_deck_ids
    for (const r of await db.all<{ did: number }>('SELECT DISTINCT did FROM cards WHERE did NOT IN (SELECT id FROM decks)')) {
      await insertNormalDeck(db, `recovered${r.did}`, ctx.now, Number(r.did));
      report.decksMissing++;
    }

    // check_filtered_cards: a card marked filtered in a normal deck.
    const filteredDecks = new Set((await db.all<{ id: number; kind: Uint8Array }>('SELECT id, kind FROM decks')).filter((d) => isFiltered(d.kind)).map((d) => Number(d.id)));
    let wrong = 0;
    for (const c of await db.all<{ id: number; did: number }>('SELECT id, did FROM cards WHERE odid > 0')) {
      if (filteredDecks.has(Number(c.did))) continue;
      const exists = await db.first('SELECT 1 FROM decks WHERE id = ?', c.did);
      if (!exists) continue;
      await db.run('UPDATE cards SET odid = 0, odue = 0 WHERE id = ?', c.id);
      wrong++;
    }
    if (wrong) { report.cardPropertiesInvalid += wrong; schema = true; }

    // check_notetypes
    await checkNotes(db, ctx, report);
    if (report.cardOrdsDuplicated || report.fieldCountMismatch || report.templatesMissing) schema = true;

    // check_revlog
    await db.run(
      'UPDATE revlog SET ivl = min(max(round(ivl), -2147483648), 2147483647), lastIvl = min(max(round(lastIvl), -2147483648), 2147483647), '
      + 'time = min(max(round(time), 0), 2147483647), type = (CASE WHEN type = 0 AND time = 0 AND ease = 0 THEN 5 ELSE type END) '
      + 'WHERE ivl != min(max(round(ivl), -2147483648), 2147483647) OR lastIvl != min(max(round(lastIvl), -2147483648), 2147483647) '
      + 'OR time != min(max(round(time), 0), 2147483647) OR type != (CASE WHEN type = 0 AND time = 0 AND ease = 0 THEN 5 ELSE type END)',
    );
    report.revlogPropertiesInvalid = Number((await db.first<{ n: number }>('SELECT changes() AS n'))!.n);
    if (report.revlogPropertiesInvalid) schema = true;

    // check_missing_deck_names: each deck's immediate parent, made when it's missing.
    const names = (await db.all<{ name: string }>('SELECT name FROM decks ORDER BY name')).map((d) => d.name);
    const parents = new Set<string>();
    for (const name of names) {
      parents.add(name.toLowerCase());
      const cut = name.lastIndexOf('\x1f');
      if (cut < 0) continue;
      const parent = name.slice(0, cut);
      if (parents.has(parent.toLowerCase())) continue;
      await ankiDeckIdOrCreate(db, humanName(parent), ctx.now);
      parents.add(parent.toLowerCase());
      report.decksMissing++;
    }

    // update_next_new_position
    // Written only when it differs, as Anki's set_config leaves an unchanged value alone.
    const pos = Number((await db.first<{ p: number | null }>('SELECT max(due) + 1 AS p FROM cards WHERE type = 0'))?.p ?? 0);
    const stored = await db.first<{ val: Uint8Array | string }>("SELECT val FROM config WHERE KEY = 'nextPos'");
    const storedText = stored ? (typeof stored.val === 'string' ? stored.val : new TextDecoder().decode(stored.val)) : undefined;
    if (storedText === undefined || Number(storedText) !== pos) {
      await db.run("INSERT OR REPLACE INTO config (KEY, usn, mtime_secs, val) VALUES ('nextPos', -1, ?, ?)", mtime, new TextEncoder().encode(String(pos)));
    }

    // maybe_fix_invalid_ids
    report.invalidIds = await fixInvalidIds(db, ctx.now);
    if (report.invalidIds) schema = true;

    report.schemaChanged = schema;
    if (schema) await db.run(SCHEMA_CHANGED_SQL, ctx.now.getTime());
    await db.run(COL_MODIFIED_SQL, ctx.now.getTime());
  });
  return report;
}

/** The report as lines for a person, one per problem found, as Anki's Check Database words them; none when all was well. */
export function reportLines(r: DbCheckReport): string[] {
  const n = (count: number, one: string, many: string) => (count ? [count === 1 ? one : many.replace('{n}', count.toLocaleString('en-US'))] : []);
  return [
    ...n(r.cardPropertiesInvalid, 'Fixed 1 invalid card property.', 'Fixed {n} invalid card properties.'),
    ...n(r.cardPositionTooHigh, 'Fixed 1 new card with a position over 1,000,000.', 'Fixed {n} new cards with a position over 1,000,000.'),
    ...n(r.cardsMissingNote, 'Deleted 1 card with a missing note.', 'Deleted {n} cards with a missing note.'),
    ...n(r.decksMissing, 'Fixed 1 missing deck.', 'Fixed {n} missing decks.'),
    ...n(r.revlogPropertiesInvalid, 'Fixed 1 review history entry with invalid properties.', 'Fixed {n} review history entries with invalid properties.'),
    ...n(r.templatesMissing, 'Deleted 1 card with a missing template.', 'Deleted {n} cards with a missing template.'),
    ...n(r.cardOrdsDuplicated, 'Deleted 1 duplicate card.', 'Deleted {n} duplicate cards.'),
    ...n(r.fieldCountMismatch, 'Fixed 1 note with the wrong field count. It was tagged db-check.', 'Fixed {n} notes with the wrong field count. They were tagged db-check.'),
    ...n(r.invalidIds, 'Fixed 1 item with a timestamp in the future.', 'Fixed {n} items with a timestamp in the future.'),
    ...n(r.cardLastReviewTimeEmpty, 'Filled in the last review time of 1 card.', 'Filled in the last review time of {n} cards.'),
  ];
}
