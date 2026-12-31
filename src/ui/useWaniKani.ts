import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { studyDayStart } from '../core/day';
import { hasMedia, readMedia, writeMedia } from '../media/mediaFiles';
import { afterSynonymFlush, flushSynonyms, queueSynonym, withPending, type SynonymChange } from '../wanikani/synonyms';
import { API_BASE, createWaniKaniApi, WaniKaniError, type WaniKaniApi, type WaniKaniProblem, type WaniKaniUser } from '../wanikani/api';
import { logOutcomes, type LogEntry } from '../wanikani/log';
import { offlineData, wantedAudio, type OfflineData, type Snapshot } from '../wanikani/offline';
import { makeSnapshot } from '../wanikani/offlineService';
import { DEFAULT_PREFS, flushOutbox, lessonsToday, type WaniKaniPrefs } from '../wanikani/prefs';
import { audioFileName, audioFor, suggestedDeck } from '../wanikani/production';
import { creditFor, handedOffSubjects, withoutHandedOff } from '../wanikani/handoff';
import { makeProductionNotes } from '../wanikani/productionService';
import type { Outcome } from '../wanikani/session';
import { skipWord, unskipWord, withoutSkipped, type SkippedWord } from '../wanikani/skipped';
import type { Assignment, Subject } from '../wanikani/subjects';
import type { Note } from '../core/types';
import { DEFAULT_SRS, type SrsSystem } from '../wanikani/srs';
import { clearOffline, clearToken, keepAudio, loadPrefs, loadSnapshot, loadState, loadToken, savePrefs, saveSnapshot, saveState, saveToken } from '../wanikani/storage';
import type { WaniKaniReport, WaniKaniStats } from '../wanikani/stats';
import type { Api as ReaderApi } from '../reader/api';
import type { AppRepo } from './AppContext';
import { guardedFetch, useBackOnline } from './connection';
import { FORCED_AGAIN_MS, useWaniKaniStats } from './useWaniKaniStats';
import { noteWaniKaniAnswers } from './waniKaniAnswers';

/** The deck list asks again at most this often; opening WaniKani or tapping sync asks right away. */
const COUNTS_EVERY_MS = 60_000;
/** The offline copy is made again at most this often, unless a session just closed or the app just opened. */
const COPY_EVERY_MS = 10 * 60_000;
/** Words at Guru are looked for, to hand off, at most this often. */
const PRODUCTION_EVERY_MS = 10 * 60_000;

/** WaniKani as every screen sees it, in `useApp()`'s value. What changes with each answer is `useWaniKaniAnswers` instead. */
export interface WaniKaniState {
  /** Null until the Keychain has been read; false while there's no token. */
  on: boolean | null;
  api: WaniKaniApi | null;
  user: WaniKaniUser | null;
  /** Reviews up now, and lessons left to offer today (none while the Apprentice limit holds them back); null until read. */
  counts: { reviews: number; lessons: number } | null;
  /** Lessons up on WaniKani, whatever the limits allow today; 0 until read. */
  lessonsAvailable: number;
  /** Items at Apprentice as last read; null until read. */
  apprentice: number | null;
  /** Stage counts, the level's progress and the reviews coming up, as last read (kept offline); null until read. */
  stats: WaniKaniStats | null;
  /** What dundundun is sent, from a read made since launch; null until then (never the saved stats'). */
  readNow: WaniKaniReport | null;
  /** Reads the stats again now, for the stats screen. */
  refreshStats: () => void;
  /** Why the last read or send failed; null when it worked. */
  problem: WaniKaniProblem | null;
  prefs: WaniKaniPrefs;
  setPrefs: (change: Partial<WaniKaniPrefs>) => void;
  /** Checks the token with WaniKani and saves it. Throws a WaniKaniError when it doesn't work. */
  signIn: (token: string) => Promise<void>;
  signOut: () => void;
  /** Reads the counts again (at most once a minute unless `force`), sends any waiting answers, and hands off words at Guru. */
  refresh: (force?: boolean) => Promise<void>;
  /** WaniKani's SRS systems by id, for the intervals over the answer buttons. */
  srs: Map<number, SrsSystem>;
  /** Hands answers to WaniKani, keeping them to try again if it can't be reached. */
  send: (outcomes: Outcome[]) => void;
  /** Saves a meaning synonym (or takes one back), held and sent later when WaniKani can't be reached. */
  changeSynonym: (change: SynonymChange) => void;
  /** A word's synonyms with the changes not yet sent applied. */
  synonymsWithPending: (subjectId: number, synonyms: readonly string[]) => string[];
  /** The assignments of the answers that haven't reached WaniKani yet, which it still lists as up until they do. */
  unsentAssignments: () => Set<number>;
  /** The deck handed-off words go in: the one chosen, or the Japanese deck. */
  productionDeck?: string;
  /** The hand-off at Guru: how many words still wait to be sent to the note queue, and why none could be. */
  production: { waiting: number; refused?: string };
  /** WaniKani couldn't be reached and the offline copy is standing in for it. */
  offline: boolean;
  /** The offline copy as it stands now (answers since removed), or null when none has been made. */
  offlineData: () => OfflineData | null;
  /** When the offline copy was made, or null when there's none. */
  offlineSavedAt: Date | null;
  /** Marks that many refused answers as shown, once a screen has said so. */
  seenDropped: (n: number) => void;
  /** Lessons done since the study day began, here or on WaniKani. */
  startedToday: number;
  dayStartsAtHour: number;
  /** Words skipped for good: left out of lessons, reviews and counts on this phone (skipped.ts). */
  skipped: SkippedWord[];
  /** Skips a word for good; `assignmentId` is the lesson or review it came up in. */
  skip: (subject: Subject, assignmentId: number, lesson: boolean) => void;
  /** Skips a handed-off word Claude judged not worth keeping, from the note queue, where there's no assignment at hand. */
  skipQueued: (subjectId: number, characters: string, meaning: string) => void;
  unskip: (subjectId: number) => void;
  /**
   * Lessons or reviews as this phone studies them: without skipped words, and without what's been handed
   * off to Franki (handoff.ts). Study screens and counts go through this, so they agree.
   */
  shown: <T extends Assignment>(assignments: T[]) => T[];
  /** After an answer in Franki on a handed-off word's card: sends WaniKani its review when one is up (`creditFor`). */
  credit: (note: Pick<Note, 'tags'>, rating: number) => void;
}

/**
 * WaniKani's side of the app-wide state, called in one line by AppContext: the token and options,
 * the deck list's counts, answers waiting to be sent, and the hand-off at Guru. Off, and silent on
 * the network, until a token is entered in WaniKani's settings.
 */
/** `readerApi` is Read & Listen's, while it's on: words at Guru go to its note queue, and it writes their meanings. */
export function useWaniKani(repo: AppRepo | null, dayStartsAtHour: number, readerApi: ReaderApi | null): WaniKaniState {
  // Read through a ref, so `produce` keeps its identity when Read & Listen signs in or out.
  const readerApiRef = useRef(readerApi);
  readerApiRef.current = readerApi;
  const [token, setToken] = useState<string | null>();
  const [prefs, setPrefsState] = useState<WaniKaniPrefs>(DEFAULT_PREFS);
  const [user, setUser] = useState<WaniKaniUser | null>(null);
  const [counts, setCounts] = useState<{ available: number; reviews: number; apprentice: number } | null>(null);
  const [startedToday, setStartedToday] = useState(0);
  const [problem, setProblem] = useState<WaniKaniProblem | null>(null);
  const [srs, setSrs] = useState<Map<number, SrsSystem>>(DEFAULT_SRS);
  const [production, setProduction] = useState<{ waiting: number; refused?: string }>({ waiting: 0 });
  // The words handed off to Franki (handoff.ts), read from the collection at each refresh.
  const [handedOff, setHandedOff] = useState<ReadonlySet<number>>(new Set());
  const handedOffRef = useRef<ReadonlySet<number>>(handedOff);
  const [decks, setDecks] = useState<string[]>([]);
  const [offline, setOffline] = useState(false);
  const [offlineSavedAt, setOfflineSavedAt] = useState<Date | null>(null);
  const [skipped, setSkipped] = useState<SkippedWord[]>([]);
  // What's kept in the state file, read once; written back on every change.
  const stored = useRef<{ outbox: Outcome[]; sent: Outcome[]; made: Set<number>; log: LogEntry[]; dropped: number; skipped: SkippedWord[]; synonymChanges: SynonymChange[] } | null>(null);
  // The offline copy: read at launch, replaced each time WaniKani is reached.
  const snapshot = useRef<Snapshot | null>(null);
  const lastCopy = useRef(0);
  const copying = useRef(false);
  const lastCounts = useRef(0);
  const lastProduction = useRef(0);
  const flushing = useRef<Promise<void> | null>(null);
  const producing = useRef(false);
  // The words at Guru a production run read. While runs leave words waiting, the next runs make the
  // rest from this list rather than reading every page of it again (each refresh, once a minute).
  const backlog = useRef<{ api: WaniKaniApi; at: number; list: Assignment[] } | null>(null);

  useEffect(() => {
    Promise.all([loadToken(), loadPrefs(), loadState(), loadSnapshot()]).then(([t, p, s, copy]) => {
      stored.current = { outbox: s.outbox, sent: s.sent, made: new Set(s.made), log: s.log, dropped: s.dropped, skipped: s.skipped, synonymChanges: s.synonymChanges };
      snapshot.current = copy;
      setOfflineSavedAt(copy ? new Date(copy.savedAt) : null);
      noteWaniKaniAnswers({ log: s.log, unsent: s.outbox.length, dropped: s.dropped });
      setSkipped(s.skipped);
      setPrefsState(p);
      setToken(t ?? null);
    }, () => setToken(null));
  }, []);

  const api = useMemo(() => (token ? createWaniKaniApi(token, guardedFetch(API_BASE)) : null), [token]);
  const { stats, readNow, readStats } = useWaniKaniStats(api);
  const readStatsRef = useRef(readStats);
  readStatsRef.current = readStats;
  const persist = () => {
    const s = stored.current;
    if (s) saveState({ outbox: s.outbox, sent: s.sent, made: [...s.made], log: s.log, dropped: s.dropped, skipped: s.skipped, synonymChanges: s.synonymChanges });
  };

  const setPrefs = useCallback((change: Partial<WaniKaniPrefs>) => {
    setPrefsState((before) => {
      const next = { ...before, ...change };
      savePrefs(next);
      return next;
    });
  }, []);

  /** Sends whatever is waiting, one run at a time. */
  const flush = useCallback(async () => {
    if (!api || !stored.current) return;
    if (flushing.current) return flushing.current;
    flushing.current = (async () => {
      const s = stored.current!;
      // Synonyms saved or taken back, first: a typed answer can depend on them.
      if (s.synonymChanges.length) {
        const batch = [...s.synonymChanges];
        const result = await flushSynonyms(batch, (c) => (c.remove ? api.removeSynonym(c.subjectId, c.synonym) : api.addSynonym(c.subjectId, c.synonym)));
        s.synonymChanges = afterSynonymFlush(s.synonymChanges, batch, result.left);
        persist();
        if (result.problem) {
          setProblem(result.problem);
          return;
        }
      }
      while (s.outbox.length) {
        const batch = [...s.outbox];
        const result = await flushOutbox(batch, (o) => api.send(o));
        // Anything added while this ran stays, after what's left of the batch.
        s.outbox = [...result.left, ...s.outbox.slice(batch.length)];
        // The offline copy still lists these items; they're left out of it (offline.ts).
        s.sent = [...s.sent, ...result.sent, ...result.dropped];
        // Kept until a screen has said so, rather than lost without a word.
        s.dropped += result.dropped.length;
        persist();
        noteWaniKaniAnswers({ unsent: s.outbox.length, dropped: s.dropped });
        if (result.problem) {
          setProblem(result.problem);
          break;
        }
      }
    })().finally(() => { flushing.current = null; });
    return flushing.current;
  }, [api]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = useCallback((outcomes: Outcome[]) => {
    if (!outcomes.length || !stored.current) return;
    stored.current.outbox.push(...outcomes);
    // Logged once final (handed over to send), so an answer taken back with Undo never counts.
    stored.current.log = logOutcomes(stored.current.log, outcomes, new Date());
    persist();
    noteWaniKaniAnswers({ log: stored.current.log, unsent: stored.current.outbox.length });
    flush();
  }, [flush]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Saves a synonym (or takes one back) on WaniKani, now if it can be reached and otherwise when it can. */
  const changeSynonym = useCallback((change: SynonymChange) => {
    const s = stored.current;
    if (!s) return;
    s.synonymChanges = queueSynonym(s.synonymChanges, change);
    persist();
    flush();
  }, [flush]); // eslint-disable-line react-hooks/exhaustive-deps

  /** A word's synonyms with the changes WaniKani hasn't been told yet applied. */
  const synonymsWithPending = useCallback((subjectId: number, synonyms: readonly string[]) => withPending(subjectId, synonyms, stored.current?.synonymChanges ?? []), []);

  const productionDeck = prefs.productionDeck ?? suggestedDeck(decks);

  const produce = useCallback(async (maxLevel: number, deckNames: string[]) => {
    const deck = prefs.productionDeck ?? suggestedDeck(deckNames);
    if (!api || !repo || !stored.current || producing.current || !prefs.production || !deck) return;
    if (Date.now() - lastProduction.current < PRODUCTION_EVERY_MS) return;
    producing.current = true;
    lastProduction.current = Date.now();
    try {
      const media = repo.mediaSyncState();
      const passedVocabulary = async (level: number) => {
        const kept = backlog.current;
        if (kept && kept.api === api && Date.now() - kept.at < PRODUCTION_EVERY_MS) return kept.list;
        const list = await api.passedVocabulary(level);
        backlog.current = { api, at: Date.now(), list };
        return list;
      };
      const reader = readerApiRef.current;
      // The WaniKani words already waiting in the queue count against the batch, so an unread queue stops growing.
      const inQueue = reader ? (await reader.noteQueue()).items.filter((n) => n.wanikani_id != null).length : 0;
      const result = await makeProductionNotes({
        api: { passedVocabulary, subjects: api.subjects, download: api.download },
        notes: () => repo.listNotes(),
        media: { exists: hasMedia, read: readMedia, write: writeMedia, recorded: (n) => media.recorded(n), setPending: (n, s) => media.setPending(n, s) },
        queue: reader ? async (entries) => { await reader.queueNotes('ja', deck, entries); } : undefined,
        senses: reader ? reader.wanikaniSenses : undefined,
      }, { maxLevel, made: stored.current.made, inQueue });
      for (const id of result.made) stored.current.made.add(id);
      if (result.made.length) persist();
      setProduction({ waiting: result.waiting, refused: result.refused });
      // More words than one batch: the next refresh makes the next lot, from the same list.
      if (result.waiting && !result.refused) lastProduction.current = 0;
      else backlog.current = null;
    } catch {
      // WaniKani or the collection couldn't be reached: tried again at the next refresh.
      backlog.current = null;
    } finally {
      producing.current = false;
    }
  }, [api, repo, prefs.production, prefs.productionDeck]); // eslint-disable-line react-hooks/exhaustive-deps

  // Read through refs, so `refresh` keeps its identity when the options or SRS systems change
  // (the deck list runs it from a focus effect that depends on it).
  const produceRef = useRef(produce);
  produceRef.current = produce;
  const srsRead = useRef(false);

  const seenDropped = useCallback((n: number) => {
    const s = stored.current;
    if (!s || n <= 0) return;
    s.dropped = Math.max(0, s.dropped - n);
    persist();
    noteWaniKaniAnswers({ dropped: s.dropped });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const skip = useCallback((subject: Subject, assignmentId: number, lesson: boolean) => {
    const s = stored.current;
    if (!s) return;
    s.skipped = skipWord(s.skipped, subject, assignmentId);
    persist();
    setSkipped(s.skipped);
    // The deck list's count leaves it out at once.
    setCounts((c) => (c ? (lesson ? { ...c, available: Math.max(0, c.available - 1) } : { ...c, reviews: Math.max(0, c.reviews - 1) }) : c));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const skipQueued = useCallback((subjectId: number, characters: string, meaning: string) => {
    const s = stored.current;
    if (!s || s.skipped.some((w) => w.subjectId === subjectId)) return;
    // No assignment at hand: `assignmentId` only took one word out of the counts at once, which the next refresh does.
    s.skipped = [...s.skipped, { subjectId, assignmentId: 0, characters, meaning }];
    persist();
    setSkipped(s.skipped);
    lastCounts.current = 0;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = useCallback(<T extends Assignment>(assignments: T[]) => withoutHandedOff(withoutSkipped(assignments, skipped), handedOff), [skipped, handedOff]);

  const unskip = useCallback((subjectId: number) => {
    const s = stored.current;
    if (!s) return;
    s.skipped = unskipWord(s.skipped, subjectId);
    persist();
    setSkipped(s.skipped);
    // Its review or lesson (if one is up) comes back into the count on the next read.
    lastCounts.current = 0;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const unsentAssignments = useCallback(() => new Set((stored.current?.outbox ?? []).map((o) => o.assignmentId)), []);

  /** The offline copy as it stands: answers given or sent since it was made are left out. */
  const copyData = useCallback((): OfflineData | null => {
    const copy = snapshot.current;
    const s = stored.current;
    return copy && s ? offlineData(copy, [...s.sent, ...s.outbox], new Date(), dayStartsAtHour) : null;
  }, [dayStartsAtHour]);

  // The reviews up are the offline copy's (answers since it was made left out), so this works offline too: the review waits in the outbox.
  const credit = useCallback((note: Pick<Note, 'tags'>, rating: number) => {
    const up = copyData()?.reviews ?? [];
    const outcome = creditFor(note, rating, up, unsentAssignments(), new Date());
    if (outcome) send([outcome]);
  }, [copyData, unsentAssignments, send]);

  /** Reads what a session needs and keeps it, so one can be studied with no connection. Recordings follow, in the background. */
  // Bumped by signOut: a copy or a refresh begun before it must not write what it read after it.
  const generation = useRef(0);
  const makeCopy = useCallback(async (u: WaniKaniUser, apprentice: number, started: number, force: boolean) => {
    if (!api || !stored.current || copying.current) return;
    const gen = generation.current;
    // Even a forced copy isn't made again moments after the last: closing a session forces one just after the reviews-to-lessons step did.
    if (snapshot.current && Date.now() - lastCopy.current < (force ? FORCED_AGAIN_MS : COPY_EVERY_MS)) return;
    copying.current = true;
    lastCopy.current = Date.now();
    // Answers sent before this read began are already out of what it reads; later ones stay listed.
    const cut = stored.current.sent.length;
    try {
      const next = await makeSnapshot({ api }, { user: u, apprentice, started, previous: snapshot.current, now: new Date() });
      if (gen !== generation.current) return;
      await saveSnapshot(next);
      if (gen !== generation.current) { clearOffline(); return; }
      snapshot.current = next;
      setOfflineSavedAt(new Date(next.savedAt));
      if (stored.current) {
        stored.current.sent = stored.current.sent.slice(cut);
        persist();
      }
      const audioOf = (subject: Subject) => {
        const a = audioFor(subject);
        return a ? { name: audioFileName(subject.id, a), url: a.url } : undefined;
      };
      keepAudio(wantedAudio(next, audioOf), api.download).catch(() => undefined);
    } catch {
      // Not reached, or the file couldn't be written: the last copy stays, and the next refresh tries again.
      lastCopy.current = 0;
    } finally {
      copying.current = false;
    }
  }, [api]); // eslint-disable-line react-hooks/exhaustive-deps
  const makeCopyRef = useRef(makeCopy);
  makeCopyRef.current = makeCopy;

  const refresh = useCallback(async (force = false) => {
    // Not before the collection is open: without it nothing handed off to Franki would be left out.
    if (!api || !repo) return;
    if (!force && Date.now() - lastCounts.current < COUNTS_EVERY_MS) return;
    lastCounts.current = Date.now();
    const gen = generation.current;
    try {
      await flush();
      const u = await api.user();
      const [c, started] = await Promise.all([
        api.counts(u.maxLevel),
        api.lessonsStartedSince(studyDayStart(new Date(), dayStartsAtHour)),
      ]);
      // The counts are of what's up on WaniKani; skipped and handed-off words are left out, as the study screen leaves them out.
      const skippedNow = stored.current?.skipped ?? [];
      const handed = await readHandedOff(repo);
      handedOffRef.current = handed;
      setHandedOff(handed);
      const leaveOut = <T extends Assignment>(list: T[]) => withoutHandedOff(withoutSkipped(list, skippedNow), handed);
      let held = 0;
      let heldLessons = 0;
      // Radicals past Guru are always left out, so the reviews up are read whenever there's anything to leave out.
      const [up, lessonsUp] = await Promise.all([api.reviewsAvailable(u.maxLevel), api.lessonsAvailable(u.maxLevel)]);
      held = up.length - leaveOut(up).length;
      heldLessons = lessonsUp.length - leaveOut(lessonsUp).length;
      if (gen !== generation.current) return;
      setUser(u);
      setCounts({ available: Math.max(0, c.lessons - heldLessons), reviews: Math.max(0, c.reviews - held), apprentice: c.apprentice });
      setStartedToday(started);
      setProblem(null);
      setOffline(false);
      makeCopyRef.current(u, c.apprentice, started, force);
      readStatsRef.current(u, c.apprentice, leaveOut, { available: Math.max(0, c.lessons - heldLessons), started }, force);
      if (!srsRead.current) {
        srsRead.current = true;
        api.srsSystems().then((list) => { if (list.length) setSrs(new Map(list.map((s) => [s.id, s]))); }, () => { srsRead.current = false; });
      }
      const names = (await repo.ankiDecks()).map((d) => d.name);
      if (gen !== generation.current) return;
      setDecks(names);
      produceRef.current(u.maxLevel, names);
    } catch (e) {
      if (gen !== generation.current) return;
      const why = e instanceof WaniKaniError ? e.problem : 'unavailable';
      setProblem(why);
      // Out of reach: the offline copy gives the counts, less what was answered since it was made.
      const copy = why === 'unavailable' ? copyData() : null;
      setOffline(!!copy);
      if (copy) {
        setUser((before) => before ?? copy.user);
        const leaveOut = <T extends Assignment>(list: T[]) => withoutHandedOff(withoutSkipped(list, stored.current?.skipped ?? []), handedOffRef.current);
        setCounts({ available: leaveOut(copy.lessons).length, reviews: leaveOut(copy.reviews).length, apprentice: copy.apprentice });
        setStartedToday(copy.started);
      }
    }
  }, [api, flush, repo, dayStartsAtHour, copyData]);

  // At launch (once the collection is open), and whenever the token changes.
  useEffect(() => { if (api && repo) refresh(true); }, [api, repo]); // eslint-disable-line react-hooks/exhaustive-deps
  // And when the connection comes back, which sends the answers given offline.
  useBackOnline(() => { if (api) void refresh(true); });

  const refreshStats = useCallback(() => {
    if (user && counts) readStatsRef.current(user, counts.apprentice, <T extends Assignment>(list: T[]) => withoutHandedOff(withoutSkipped(list, stored.current?.skipped ?? []), handedOffRef.current), { available: counts.available, started: startedToday }, true);
  }, [user, counts, startedToday]);

  const signIn = useCallback(async (value: string) => {
    const t = value.trim();
    const u = await createWaniKaniApi(t, guardedFetch(API_BASE)).user();
    await saveToken(t);
    setUser(u);
    setProblem(null);
    setToken(t);
  }, []);

  const signOut = useCallback(() => {
    generation.current++;
    clearToken().catch(() => undefined);
    setToken(null);
    setUser(null);
    setCounts(null);
    setProblem(null);
    setOffline(false);
    snapshot.current = null;
    setOfflineSavedAt(null);
    clearOffline();
  }, []);

  return useMemo(() => ({
    on: token === undefined ? null : !!token,
    api, user,
    counts: counts ? { reviews: counts.reviews, lessons: lessonsToday(counts.available, prefs.newPerDay, startedToday, counts.apprentice, prefs.maxApprentice) } : null,
    lessonsAvailable: counts?.available ?? 0,
    apprentice: counts ? counts.apprentice : null,
    stats, readNow, refreshStats,
    problem, prefs, setPrefs, signIn, signOut, refresh, srs, send, changeSynonym, synonymsWithPending, unsentAssignments, productionDeck, production, startedToday, dayStartsAtHour,
    offline, offlineData: copyData, offlineSavedAt, seenDropped, skipped, skip, skipQueued, unskip, shown, credit,
  }), [token, api, user, counts, stats, readNow, refreshStats, problem, prefs, setPrefs, signIn, signOut, refresh, srs, send, changeSynonym, synonymsWithPending, unsentAssignments, productionDeck, production, startedToday, dayStartsAtHour, offline, copyData, offlineSavedAt, seenDropped, skipped, skip, skipQueued, unskip, shown, credit]);
}

/** The words handed off to Franki (handoff.ts), from the collection's notes and cards. Once a review's write has landed, so an answer just given counts. */
async function readHandedOff(repo: AppRepo): Promise<Set<number>> {
  const [notes, cards] = await Promise.all([repo.listNotes(), repo.listCards()]);
  return handedOffSubjects(notes, cards);
}
