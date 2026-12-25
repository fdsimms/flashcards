import { Paths } from 'expo-file-system';
import { readJsonSafely, writeJsonSafely } from '../media/safeJson';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { countedSeconds, setRunning, stopped, type Stopwatch } from '../reader/activeTime';
import type { Api, ReaderText } from '../reader/api';
import {
  advance, back, backRestarts, clearNext, EMPTY_QUEUE, keepPlayingPick, keyOf, languageOf, listenLog, move as moveItem,
  parseQueue, playLater as queueLater, playNext as queueNext, playNow as queueNow, remove as removeItem, restoreNext,
  setResume, shelfItem, sleepDelay, type AudioQueue, type QueueItem, type RepeatMode, type SleepTimer,
} from '../reader/audioQueue';
import { holdsPlayAll } from '../reader/choices';
import { mayDownload, shelfCardFor } from '../reader/downloads';
import { atEnd, hasPlace } from '../reader/lessons';
import { firstLine } from '../reader/playback';
import { hasSlow, speedFor } from '../reader/prefs';
import type { MediaRate } from '../reader/playbackRate';
import { placeOf, startAt } from '../reader/episodePlaces';
import { prefs, savePrefs } from '../reader/storage';
import { failureText } from '../core/failure';
import { SERVER_SETTING } from '../core/serverCopy';
import { useApp } from './AppContext';
import { connection } from './connection';
import { downloads } from './reader/readerDownloads';
import { useHeardTime } from './useHeardTime';
import { useReaderPlayerHost, type Carried, type Position } from './useReaderPlayer';
import { useLasting } from './useLasting';
import { useKeepPlaying } from './reader/useKeepPlaying';
import { recordPlanItem } from '../tools/planStorage';
import { episodePlacesNow, finishEpisode, keepEpisodePlace, loadEpisodePlaces, unfinishEpisode } from './reader/useEpisodePlaces';
import { episodeDownloads } from './reader/episodeDownloadStore';

/**
 * Up Next (src/reader/audioQueue.ts has the rules): Read & Listen texts, audio lessons and podcast
 * episodes played one after another on the shared player, kept on the phone with where each stopped, so the queue and its
 * places survive the app being closed. The tab bar's mini-player, Now Playing and Up Next read it
 * from here. The player (useReaderPlayer.tsx) tells it, through `attachQueue`, when a screen hands
 * something over, when an item plays to its end (it goes on to the next, or repeats, or keeps playing
 * the shelf), and where playing stopped short. A text played to its end is logged as listened to
 * (`listenLog`); nothing here rates a card.
 */

const FILE = 'audio-queue.json';
/** How often a lesson's place is kept while it plays, in ms; a text's is kept at each line. */
const KEEP_EVERY_MS = 15_000;

let stored: AudioQueue = EMPTY_QUEUE;
let loading: Promise<AudioQueue> | null = null;

export function loadQueue(): Promise<AudioQueue> {
  loading ??= (async () => {
    try {
      stored = parseQueue(await readJsonSafely(Paths.document, FILE));
    } catch {
      // An unreadable file is an empty queue.
    }
    return stored;
  })();
  return loading;
}

function saveQueue(q: AudioQueue) {
  stored = q;
  try {
    writeJsonSafely(Paths.document, FILE, q);
  } catch {
    // Still played from memory; only its places are lost if the app is closed.
  }
}

export interface AudioQueueHost {
  queue: AudioQueue;
  /** Whether the one playing is on the player now (else it waits, paused, for Play). */
  live: boolean;
  playing: boolean;
  /** Asked to play, and its audio hasn't arrived: Play shows a spinner, and a tap on it calls the start off. */
  loading: boolean;
  /** "Line 6 of 18" while a text plays; null otherwise. */
  line: { n: number; of: number } | null;
  /** The line playing, in the language and in English, while a text plays; null otherwise. */
  shown: { text: string; english: string } | null;
  /** The speed the text playing is at, and whether its language offers Slow; null for a lesson. */
  speed: { rate: number; slowOffered: boolean } | null;
  /** Why the last item couldn't start, written for a person; null when it did. */
  problem: string | null;
  playNow: (item: QueueItem) => void;
  /** Play Now from `from` (a line or seconds) in place of where it stopped; undefined keeps that. */
  playAt: (item: QueueItem, from: number | undefined) => void;
  /** Puts `item` in the mini player without playing it; its Play starts it from where it stopped. */
  setNow: (item: QueueItem) => void;
  playNext: (item: QueueItem) => void;
  playLater: (item: QueueItem) => void;
  remove: (key: string) => void;
  move: (from: number, to: number) => void;
  /** Empties Up Next; returns Undo. */
  clear: () => () => void;
  toggle: () => void;
  /** Whether the mini player was closed with its X: it stays hidden for that item until it's played again. */
  hidden: boolean;
  /** Stops what is playing and takes it out of Up Next (its place is kept), and hides the mini player. */
  dismiss: () => void;
  /** The next or previous item (previous starts the one playing again past its start). */
  next: () => void;
  previous: () => void;
  /** Marks the episode playing now as played, or as not played; marking it played stops it, so its place isn't kept over the mark. */
  setPlayed: (played: boolean) => void;
  setRepeat: (mode: RepeatMode) => void;
  setKeepPlaying: (on: boolean) => void;
  sleep: SleepTimer | null;
  setSleep: (timer: SleepTimer | null) => void;
  setRate: (rate: number) => void;
  /** A podcast episode's speed (every episode's), and the speed button's step to the next. */
  podcastRate: MediaRate;
  setPodcastRate: (rate: MediaRate) => void;
}

function useAudioQueueHost(): AudioQueueHost {
  const host = useReaderPlayerHost();
  const api = useApp().reader.api;
  const apiRef = useRef<Api | null>(api);
  apiRef.current = api;
  const [queue, setQueue] = useState<AudioQueue>(stored);
  const queueRef = useRef(queue);
  const [problem, setProblem] = useState<string | null>(null);
  // The item the mini player was closed on: the pill stays hidden while it's the one playing.
  const [hiddenKey, setHiddenKey] = useState<string | null>(null);
  const unhide = useCallback((item: QueueItem) => setHiddenKey((k) => (k === keyOf(item) ? null : k)), []);
  const [sleep, setSleepState] = useState<SleepTimer | null>(null);
  const sleepRef = useRef(sleep);
  sleepRef.current = sleep;
  // The text playing as the server gave it (for an episode's choice), and the time it has played, for the log's seconds.
  const playingText = useRef<ReaderText | null>(null);
  const began = useRef<{ key: string; watch: Stopwatch; logged: boolean } | null>(null);
  // Counts starts: a text is fetched before it plays, and a newer start wins. `callOff` is for what ends
  // the wait with no start of its own (closing the player, skipping while paused, a reader opening).
  const starting = useRef(0);
  const callOff = useCallback(() => { starting.current++; setStart(false); }, []);
  // The start still waiting to sound, so skipping past it plays the next one; `inStart` is the same for the screens.
  const loading = useRef<number | null>(null);
  const [inStart, setStart] = useState(false);
  const keepWhilePlaying = useKeepPlaying();
  // A podcast episode's speed, the same for every episode (prefs.podcastRate).
  const [podcastRate, setPodcastRateState] = useState<MediaRate>(prefs().podcastRate);
  const podcastRateRef = useRef(podcastRate);
  podcastRateRef.current = podcastRate;

  const update = useCallback((change: (q: AudioQueue) => AudioQueue) => {
    const next = change(queueRef.current);
    if (next === queueRef.current) return;
    queueRef.current = next;
    setQueue(next);
    saveQueue(next);
  }, []);

  useEffect(() => {
    void loadQueue().then((q) => {
      // Anything changed before the file was read wins over it.
      if (queueRef.current !== EMPTY_QUEUE) return;
      queueRef.current = q;
      setQueue(q);
    });
  }, []);

  /** Whether the player is carrying `item` now. */
  const carryingNow = useCallback((item: QueueItem | null): boolean => {
    const at = host.position();
    if (!item || !at) return false;
    if (item.kind === 'episode') return at.kind === 'episode' && at.key === keyOf(item);
    return item.kind === 'text' ? at.kind === 'text' && at.textId === item.textId : at.kind === 'lesson' && at.id === item.lesson.id;
  }, [host]);

  const load = useCallback(async (mine: number, item: QueueItem, from?: number) => {
    const server = apiRef.current;
    setProblem(null);
    if (item.kind === 'episode') {
      // From the show's site, or its download when it's kept, so it needs no server. It starts where it stopped, however it was played before (episodePlaces.ts).
      playingText.current = null;
      began.current = { key: keyOf(item), watch: stopped(), logged: false };
      await Promise.all([loadEpisodePlaces(), episodeDownloads.load()]);
      if (starting.current !== mine) return;
      // The kept place is the newest (Watch keeps it too, and the queue's copy can be older), so it comes first.
      const place = placeOf(episodePlacesNow(), item.feed, item.guid);
      const at = from ?? (place ? startAt(place) : item.resume ?? 0);
      await host.playEpisode(item, item.seconds && atEnd(at, item.seconds) ? 0 : at, podcastRateRef.current, episodeDownloads.localUri(item.feed, item.guid));
      return;
    }
    if (!server) {
      setProblem(`Up Next plays texts and lessons from your server, which needs its passphrase. Enter it in ${SERVER_SETTING}.`);
      return;
    }
    const key = keyOf(item);
    if (began.current?.key !== key) began.current = { key, watch: stopped(), logged: false };
    if (item.kind === 'lesson') {
      playingText.current = null;
      const at = from ?? item.resume ?? 0;
      await host.playLesson(server, item.lesson, atEnd(at, item.lesson.duration_ms / 1000) ? 0 : at);
      return;
    }
    let text: ReaderText;
    try {
      text = await server.text(item.textId);
    } catch (e) {
      if (starting.current === mine) setProblem(failureText(e, { next: 'Check your connection, then try again.' }));
      return;
    }
    if (starting.current !== mine) return;
    const first = firstLine(text.lines);
    if (first === null) {
      setProblem(`"${text.title}" has no recording yet. Open it on the Read tab to read it instead.`);
      return;
    }
    playingText.current = text;
    // Kept on the phone as it plays, as the reader keeps a text it plays (useKeepPlaying).
    if (item.from !== null) keepWhilePlaying(text.id, text.language, item.from === 'past');
    await host.playText(server, {
      textId: text.id, title: text.title, language: text.language, lines: text.lines,
      current: firstLine(text.lines, from ?? item.resume ?? first) ?? first,
      repeat: 1, played: 1, loop: false, rate: speedFor(prefs(), text.language), from: item.from,
    });
  }, [host, keepWhilePlaying]);

  /** Plays `item` on the player, from where it stopped or from `from` (a line or seconds). */
  const start = useCallback(async (item: QueueItem, from?: number) => {
    const mine = ++starting.current;
    loading.current = mine;
    setStart(true);
    try {
      await load(mine, item, from);
    } finally {
      if (loading.current === mine) loading.current = null;
      if (starting.current === mine) setStart(false);
    }
  }, [load]);

  /** Logs a text played through, once per time it's started: as read by listening, or heard again. A lesson is noted as heard. */
  const logPlayed = useCallback((item: QueueItem, what: Carried) => {
    const server = apiRef.current;
    if (!server || began.current?.logged) return;
    // A lesson played to the end is only noted as heard, so a later lesson can ask for its phrases; withOffline holds it when the server can't be reached.
    if (item.kind === 'lesson' && what.kind === 'lesson') {
      if (began.current) began.current.logged = true;
      server.lessonHeard(item.lesson.id).catch(() => undefined);
      // Today's plan's Listen item (src/tools/plan.ts).
      recordPlanItem('listen', item.lesson.language);
      return;
    }
    if (item.kind !== 'text' || what.kind !== 'text') return;
    const from = what.handoff.from === undefined ? item.from : what.handoff.from;
    const text = playingText.current?.id === item.textId ? playingText.current : null;
    const seconds = began.current?.key === keyOf(item) ? countedSeconds(began.current.watch, Date.now()) : 0;
    const log = listenLog({ ...item, from }, seconds, what.handoff.rate, text ? holdsPlayAll(text, from === 'past') : false);
    if (began.current) began.current.logged = true;
    // withOffline holds it to send later when the server can't be reached; anything else is let go, as the reader does.
    if (log?.kind === 'reading') server.logReading(item.textId, log.log).catch(() => undefined);
    else if (log?.kind === 'listen') server.logListen(item.textId, seconds).catch(() => undefined);
  }, []);

  /** Once Up Next runs out after a shelf text: that language's next shelf text, if Keep playing the shelf is on. */
  const keepPlaying = useCallback(async (finished: QueueItem) => {
    const server = apiRef.current;
    if (!server) return false;
    try {
      const shelf = await server.shelf(languageOf(finished));
      const pick = keepPlayingPick(queueRef.current, finished, shelf);
      if (!pick || queueRef.current.now) return false;
      const item = shelfItem(pick, shelf.language);
      update((q) => queueNow(q, item));
      await start(item);
      return true;
    } catch {
      return false;
    }
  }, [start, update]);

  // The player's side: what it hands over, plays through and stops.
  useEffect(() => {
    host.attachQueue({
      carried: (what) => {
        const item: QueueItem = what.kind === 'lesson' ? { kind: 'lesson', lesson: what.lesson }
          : what.kind === 'episode' ? what.episode
          : { kind: 'text', textId: what.handoff.textId, title: what.handoff.title, language: what.handoff.language, from: what.handoff.from ?? null, ...(what.handoff.series ? { series: what.handoff.series } : {}) };
        const key = keyOf(item);
        // The queue's own copy keeps the text's form and length for its row.
        update((q) => {
          const known = [q.now, ...q.next].find((i) => i && keyOf(i) === key);
          const merged = known && known.kind === 'text' && item.kind === 'text' ? { ...known, ...(item.series ? { series: item.series } : {}), from: item.from } : item;
          const moved = queueNow(q, merged);
          return what.kind === 'text' ? setResume(moved, key, what.handoff.current) : moved;
        });
        if (began.current?.key !== key) began.current = { key, watch: stopped(), logged: false };
        if (what.kind !== 'text') playingText.current = null;
      },
      ended: (what) => {
        const q = queueRef.current;
        const now = q.now;
        if (!now) return false;
        logPlayed(now, what);
        // Played to its end: it starts from the beginning next time, and its show's list says Played.
        if (what.kind === 'episode') finishEpisode(what.episode, what.duration);
        const sleeps = sleepRef.current?.kind === 'item';
        if (sleeps) setSleepState(null);
        // Repeat one plays it again; it was logged the first time through, and isn't again.
        if (q.repeat === 'one') {
          if (sleeps) {
            // Stays in the mini player, to start from its beginning, as a new time through.
            began.current = null;
            update((x) => setResume(x, keyOf(now), null));
            return false;
          }
          void start(now, 0);
          return true;
        }
        // Played again later (from Recently played), it's a new time through, logged again.
        began.current = null;
        const after = advance(q);
        update(() => after);
        if (sleeps) return false;
        if (after.now) {
          void start(after.now);
          return true;
        }
        if (!q.keepPlaying || now.kind !== 'text' || now.from !== 'shelf') return false;
        // The player stays on (and the app awake in the background) while the shelf is asked.
        void keepPlaying(now).then((played) => { if (!played) host.stop(); });
        return true;
      },
      sleepsAtEnd: () => sleepRef.current?.kind === 'item',
      claimed: callOff,
      stopped: (at: Position) => {
        const q = queueRef.current;
        const now = q.now;
        if (!now || !hasPlace(at)) return;
        if (at.kind === 'text' && now.kind === 'text' && now.textId === at.textId) {
          update((x) => setResume(x, keyOf(now), at.line > at.first ? at.line : null));
        } else if (at.kind === 'lesson' && now.kind === 'lesson' && now.lesson.id === at.id) {
          const done = atEnd(at.seconds, now.lesson.duration_ms / 1000);
          update((x) => setResume(x, keyOf(now), at.seconds > 1 && !done ? at.seconds : null));
        } else if (at.kind === 'episode' && now.kind === 'episode' && keyOf(now) === at.key) {
          keepEpisodePlace(now, at.seconds, at.duration);
          const done = at.duration !== null && atEnd(at.seconds, at.duration);
          update((x) => setResume(x, keyOf(now), at.seconds > 1 && !done ? at.seconds : null));
        }
      },
      track: (step) => { (step > 0 ? nextRef : previousRef).current(); },
      // Said on the mini-player and in Now Playing, where Play tries again.
      failed: (what) => setProblem(what === 'episode'
        ? "Couldn't play the episode from the show's site. Check your connection, then try again."
        : "Couldn't play the lesson. Check your connection, then try again."),
    });
  }, [host.attachQueue, callOff, logPlayed, start, update, keepPlaying]); // eslint-disable-line react-hooks/exhaustive-deps -- host.stop is stable

  // Each line a text reaches is where it starts again; a lesson's place is kept every few seconds.
  const lineNow = host.mini?.kind === 'text' ? host.mini.line.n : null;
  useEffect(() => {
    const at = host.position();
    const now = queueRef.current.now;
    if (at?.kind === 'text' && now?.kind === 'text' && now.textId === at.textId) update((q) => setResume(q, keyOf(now), at.line > at.first ? at.line : null));
  }, [lineNow]); // eslint-disable-line react-hooks/exhaustive-deps -- only when the line moves
  // The seconds logged for a text are the time it was playing, not the time since it began: paused, or
  // left in Up Next, it adds nothing to the This week card (activeTime.ts).
  useEffect(() => {
    const b = began.current;
    if (b) b.watch = setRunning(b.watch, host.mini !== null && host.mini.playing && !host.mini.loading, Date.now());
  }, [host.mini]);
  // An episode's time is listening, wherever it was started: every one plays here.
  const episode = host.mini?.kind === 'episode' && queue.now?.kind === 'episode' ? queue.now : null;
  useHeardTime(api, episode ? { language: episode.language, kind: 'podcast' } : null, !!episode && !!host.mini?.playing);
  const secondsPlaying = (host.mini?.kind === 'lesson' || host.mini?.kind === 'episode') && host.mini.playing;
  useEffect(() => {
    if (!secondsPlaying) return;
    const timer = setInterval(() => {
      const at = host.position();
      const now = queueRef.current.now;
      if (at && !hasPlace(at)) return;
      if (at?.kind === 'lesson' && now?.kind === 'lesson' && now.lesson.id === at.id) update((q) => setResume(q, keyOf(now), at.seconds > 1 ? at.seconds : null));
      if (at?.kind === 'episode' && now?.kind === 'episode' && keyOf(now) === at.key) {
        keepEpisodePlace(now, at.seconds, at.duration);
        update((q) => setResume(q, keyOf(now), at.seconds > 1 ? at.seconds : null));
      }
    }, KEEP_EVERY_MS);
    return () => clearInterval(timer);
  }, [secondsPlaying, host, update]);

  // The sleep timer: pauses when it's due (End of item is the player's, in `ended`).
  useEffect(() => {
    const delay = sleepDelay(sleep, Date.now());
    if (delay === null) return;
    const timer = setTimeout(() => {
      host.pause();
      setSleepState(null);
    }, delay);
    return () => clearTimeout(timer);
  }, [sleep, host]);

  /**
   * What's added to Up Next is downloaded, under the same setting as the shelf's texts, so the queue
   * plays offline: a lesson, and a text not kept already (readerDownloads' `saveText`, as the reader's
   * useKeepPlaying keeps one).
   */
  const serverApi = useApp().reader.serverApi;
  const serverRef = useRef(serverApi);
  serverRef.current = serverApi;
  const keep = useCallback((item: QueueItem) => {
    const server = serverRef.current;
    // An episode is downloaded only when asked (its menu, or its show's Download new episodes): they're large.
    if (item.kind === 'episode') return;
    if (!server || !mayDownload(prefs().offlineDownloads, connection.get().path)) return;
    const kept = downloads.get();
    if (item.kind === 'lesson') {
      if (kept.lessons.some((l) => l.lesson.id === item.lesson.id && l.complete)) return;
      downloads.saveLesson(server, item.lesson).catch(() => undefined);
      return;
    }
    if (kept.texts.some((t) => t.id === item.textId && t.complete)) return;
    // As the reader keeps a text: a Reread one as a past text, a shelf one with its card from the shelf.
    const source = item.from === 'past' ? item.textId : shelfCardFor(kept, item.textId);
    if (source !== null) downloads.saveText(server, source, hasSlow(prefs(), item.language)).catch(() => undefined);
  }, []);

  const playAt = useCallback((item: QueueItem, from: number | undefined) => {
    unhide(item);
    const current = queueRef.current.now;
    if (current && keyOf(current) === keyOf(item) && carryingNow(current)) {
      if (!host.player.playing) host.toggle();
      return;
    }
    // Stopping first keeps the place of what was playing; it goes back to the top of Up Next.
    if (carryingNow(queueRef.current.now)) host.stop();
    update((q) => queueNow(q, item));
    keep(item);
    const now = queueRef.current.now;
    if (now) void start(now, from);
  }, [carryingNow, host, keep, start, unhide, update]);
  const playNow = useCallback((item: QueueItem) => playAt(item, undefined), [playAt]);

  // Makes `item` the one in the mini player without playing it: it waits, paused, for Play.
  const setNow = useCallback((item: QueueItem) => {
    unhide(item);
    const current = queueRef.current.now;
    if (current && keyOf(current) === keyOf(item)) return;
    callOff();
    if (carryingNow(current)) host.stop();
    update((q) => queueNow(q, item));
    keep(item);
  }, [callOff, carryingNow, host, keep, unhide, update]);

  const playNext = useCallback((item: QueueItem) => { unhide(item); update((q) => queueNext(q, item)); keep(item); }, [keep, unhide, update]);
  const playLater = useCallback((item: QueueItem) => { unhide(item); update((q) => queueLater(q, item)); keep(item); }, [keep, unhide, update]);

  // Stops the one playing and takes it out; the next waits, paused.
  const stopNow = useCallback(() => {
    const now = queueRef.current.now;
    if (!now) return;
    callOff();
    if (carryingNow(now)) host.stop();
    update((q) => removeItem(q, keyOf(now)));
    setProblem(null);
  }, [callOff, carryingNow, host, update]);

  const remove = useCallback((key: string) => {
    const now = queueRef.current.now;
    if (now && keyOf(now) === key) stopNow();
    else update((q) => removeItem(q, key));
  }, [stopNow, update]);

  const move = useCallback((from: number, to: number) => update((q) => moveItem(q, from, to)), [update]);

  const clear = useCallback(() => {
    const { queue: cleared, removed } = clearNext(queueRef.current);
    update(() => cleared);
    return () => update((q) => restoreNext(q, removed));
  }, [update]);

  const toggle = useCallback(() => {
    const now = queueRef.current.now;
    if (!now) return;
    unhide(now);
    // Not heard yet: a tap calls the start off, and the next one starts it again from the same place.
    if (loading.current !== null && loading.current === starting.current) {
      callOff();
      if (carryingNow(now)) host.stop();
    } else if (!carryingNow(now)) void start(now);
    else if (host.mini?.loading) host.pause();
    else host.toggle();
  }, [callOff, carryingNow, host, start, unhide]);

  // Closing the mini player stops the sound and hides the pill. Up Next is untouched, and the pill
  // stays hidden for this item until it's played again (from its page, say). Other items still show.
  const dismiss = useCallback(() => {
    const now = queueRef.current.now;
    if (!now) return;
    callOff();
    if (carryingNow(now)) host.stop();
    setHiddenKey(keyOf(now));
  }, [callOff, carryingNow, host]);

  const next = useCallback(() => {
    const q = queueRef.current;
    if (!q.now) return;
    const live = carryingNow(q.now);
    const wasPlaying = loading.current === starting.current || (live && (host.player.playing || host.waits.held));
    callOff();
    if (live) host.stop();
    // Skipped, not finished: it's in Recently played, but not logged as listened to.
    update(advance);
    const now = queueRef.current.now;
    // Skipping while paused leaves the next one waiting, paused, as a podcast app does.
    if (now && wasPlaying) void start(now);
  }, [callOff, carryingNow, host, start, update]);

  const setPlayed = useCallback((played: boolean) => {
    const now = queueRef.current.now;
    if (!now || now.kind !== 'episode') return;
    if (!played) { unfinishEpisode(now); return; }
    // Stopped first: stopping keeps the place it stopped at, which the mark must come after.
    callOff();
    if (carryingNow(now)) host.stop();
    finishEpisode(now, null);
    update((x) => setResume(x, keyOf(now), null));
  }, [callOff, carryingNow, host, update]);

  const previous = useCallback(() => {
    const q = queueRef.current;
    if (!q.now) return;
    const live = carryingNow(q.now);
    const at = live ? host.position() : null;
    const restarts = at ? backRestarts(at.kind === 'text' ? { kind: 'text', line: at.line, first: at.first } : { kind: at.kind, seconds: at.seconds }) : false;
    // Stopped first, so the one playing keeps its place as it goes back to Up Next.
    if (live) host.stop();
    const went = restarts ? null : back(queueRef.current);
    if (!went) {
      // Nothing played before, or past the start: the one playing again from its start.
      update((x) => setResume(x, keyOf(q.now!), null));
      void start(queueRef.current.now!, 0);
      return;
    }
    update(() => went);
    void start(went.now!);
  }, [carryingNow, host, start, update]);

  const nextRef = useRef(next);
  nextRef.current = next;
  const previousRef = useRef(previous);
  previousRef.current = previous;

  const setRepeat = useCallback((mode: RepeatMode) => update((q) => ({ ...q, repeat: mode })), [update]);
  const setKeepPlaying = useCallback((on: boolean) => update((q) => ({ ...q, keepPlaying: on })), [update]);
  const setSleep = useCallback((timer: SleepTimer | null) => setSleepState(timer), []);

  const live = carryingNow(queue.now) && host.mini !== null;
  const waiting = useLasting(inStart || (live && (host.mini?.loading ?? false)));
  const [rate, setRateState] = useState(prefs().rate);
  const setRate = useCallback((r: number) => {
    savePrefs({ rate: r });
    setRateState(r);
    host.setTextRate(r);
  }, [host]);
  const setPodcastRate = useCallback((r: MediaRate) => {
    savePrefs({ podcastRate: r });
    podcastRateRef.current = r;
    setPodcastRateState(r);
    host.setEpisodeRate(r);
  }, [host]);
  const speed = queue.now?.kind === 'text'
    ? { rate: speedFor({ ...prefs(), rate }, queue.now.language), slowOffered: hasSlow(prefs(), queue.now.language) }
    : null;

  const hidden = queue.now !== null && hiddenKey === keyOf(queue.now);
  return useMemo(() => ({
    queue,
    live,
    playing: live && (host.mini?.playing ?? false),
    loading: waiting,
    line: live && host.mini?.kind === 'text' ? host.mini.line : null,
    shown: live && host.mini?.kind === 'text' ? host.mini.shown : null,
    speed,
    problem,
    hidden, dismiss,
    playNow, playAt, setNow, playNext, playLater, remove, move, clear, toggle, next, previous, setPlayed, setRepeat, setKeepPlaying, sleep, setSleep, setRate,
    podcastRate, setPodcastRate,
  }), [queue, live, waiting, host.mini, speed?.rate, speed?.slowOffered, problem, hidden, dismiss, playNow, playAt, setNow, playNext, playLater, remove, move, clear, toggle, next, previous, setPlayed, setRepeat, setKeepPlaying, sleep, setSleep, setRate, podcastRate, setPodcastRate]); // eslint-disable-line react-hooks/exhaustive-deps -- `speed` is read through its parts
}

const Queue = createContext<AudioQueueHost | null>(null);

/** Up Next for every screen; inside ReaderPlayerProvider, whose player it plays on. */
export function AudioQueueProvider({ children }: { children: React.ReactNode }) {
  const value = useAudioQueueHost();
  return <Queue.Provider value={value}>{children}</Queue.Provider>;
}

export function useAudioQueue(): AudioQueueHost {
  const value = useContext(Queue);
  if (!value) throw new Error('useAudioQueue needs an AudioQueueProvider above it.');
  return value;
}
