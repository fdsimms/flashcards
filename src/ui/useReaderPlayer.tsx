import { idleMode, LISTENING_MODE } from './listeningAudio';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { Api, AudioLesson } from '../reader/api';
import { episodeKey, type QueuedEpisode } from '../reader/audioQueue';
import { afterLine, linePosition, lineShown, skipTo, voicedLineAt, type Handoff } from '../reader/handoff';
import { firstLine } from '../reader/playback';
import { lineAudio } from '../reader/lineAudio';
import { LOOP_BREAK_SOURCE } from './loopBreak';
import { useOutputWake } from './useOutputWake';
import { seekExactly } from './seekExactly';
import { SKIP_SECONDS, skipTo as skipLessonTo } from '../reader/lessons';
import { EPISODE_BACK_SECONDS, EPISODE_FORWARD_SECONDS } from '../reader/podcasts';
import { createPreloader, type Preloader } from '../reader/preload';
import { preloadFiles } from './preloadFiles';
import { attachListeningPlayer, beginListening, endListening, NO_CONTROLS, setListeningDetail, setListeningLoop, type ListeningControls } from './listeningActivity';
import { lineDetail } from '../reader/listeningActivity';
import { lessonAudioMode, useLessonTurns, type LessonTurns } from './useLessonTurns';
import { onTrackCommand, setTrackCommands } from './trackCommands';
import { useLessonLoop, type LessonLoop } from './useLessonLoop';
import { useLessonWaits, type LessonWaits } from './useLessonWaits';

/**
 * The one audio player Read & Listen's reader plays lines on, kept above the router so that Play
 * all can carry on after the reader is closed: the mini-player on the tab bar shows what's playing
 * and steps through the rest of the text (src/reader/handoff.ts has the rules). The reader owns the
 * player while it's open (`claim`), and hands over only when it closes with Play all running.
 * An audio lesson plays on the same player and is handed over the same way: leaving the lesson's
 * screen while it plays keeps it going on the tab bar, with back and forward 15 seconds, and a tap
 * on the pill reopens the lesson where it is (`resumeLesson`).
 *
 * Up Next (useAudioQueue.ts) plays through on this player too: it starts a text, a lesson or a
 * podcast episode here (`playText`, `playLesson`, `playEpisode`) and hears, through `attachQueue`, when one is handed over, plays to its
 * end, or is stopped short, so it can go on to the next and keep where each stopped. While it plays
 * here, the lock screen's and headphones' next and previous buttons go to the next or previous item.
 *
 * The line-by-line playing here is imperative (a listener on the player, not a status hook), so a
 * line ending or a progress tick never re-renders the app; only what the pill shows does.
 */

/** What the pill shows, and what a tap on it opens. */
export type MiniPlayer =
  | {
    kind: 'text';
    textId: number;
    title: string;
    playing: boolean;
    /** Asked to play, and its audio hasn't arrived. */
    loading: boolean;
    /** "Line n of m", among the lines that have audio. */
    line: { n: number; of: number };
    /** The line playing, for Now Playing; null when the lines came without their words. */
    shown: { text: string; english: string } | null;
    /** The line's index, so a line with no audio between two (same "n") still updates `shown`. */
    current: number;
  }
  | {
    kind: 'lesson';
    /** The lesson as its screen was given it, so a tap on the pill opens that screen again. */
    lesson: AudioLesson;
    title: string;
    playing: boolean;
    loading: boolean;
  }
  | {
    kind: 'episode';
    episode: QueuedEpisode;
    title: string;
    playing: boolean;
    loading: boolean;
  };

/** What the player carries on with: a text line by line, or a lesson. */
export type Carried = { kind: 'text'; handoff: Handoff } | { kind: 'lesson'; lesson: AudioLesson } | { kind: 'episode'; episode: QueuedEpisode; duration: number | null };

/** Where what's carried is: a text's line (and its first line with audio), or a lesson's seconds. */
export type Position =
  | { kind: 'text'; textId: number; line: number; first: number }
  | { kind: 'lesson'; id: number; seconds: number }
  /** `key` is the episode's queue key (audioQueue.ts keyOf); `duration` is null until the player knows it. */
  | { kind: 'episode'; key: string; seconds: number; duration: number | null };

/** Up Next's say in what the player does (useAudioQueue.ts). */
export interface QueueHooks {
  /** A screen handed over what it was playing (the reader on Play all, a lesson left playing). */
  carried: (what: Carried) => void;
  /** What was carried played to its end. True when Up Next plays on, so the player keeps its session for that. */
  ended: (what: Carried) => boolean;
  /** Whether the sleep timer is set to stop at the end of what's playing, so it doesn't loop or go round again. */
  sleepsAtEnd: () => boolean;
  /** A screen opened that plays from here: an item still loading must not start over it. */
  claimed: () => void;
  /** Playing stopped short of the end (a screen took the player over, Stop, a failure): where, to start again from. */
  stopped: (at: Position) => void;
  /** The lock screen's or the headphones' next or previous button, while this player has them. */
  track: (step: -1 | 1) => void;
  /** A lesson or an episode couldn't be played (no connection, or the show's site didn't answer): it has stopped. */
  failed: (what: 'lesson' | 'episode') => void;
}

export interface ReaderPlayerHost {
  /** Plays the reader's lines. Shared, so the reader never creates one of its own. */
  player: AudioPlayer;
  /** Fetches the next line while one plays; shared so a line fetched in the reader is there for the mini-player. */
  preloader: Preloader;
  /** What's playing after the reader was closed on Play all; null when nothing is. */
  mini: MiniPlayer | null;
  /** The reader (or a lesson that's about to play) opened: whatever was carrying on stops, and it plays from here. */
  claim: () => void;
  /** A lesson's screen closed while it played (or waited at a pause for the learner): carry on from where it is. */
  handOffLesson: (lesson: AudioLesson) => void;
  /** A lesson's screen opened: true when it's the lesson carrying on, which then plays on under the screen instead of stopping. */
  resumeLesson: (id: number) => boolean;
  /**
   * The reader closed on Play all: carry on from `handoff`. `start`: its line hadn't begun sounding
   * yet (closed in the gap between two lines), so the host starts it; the reader has dropped its own start.
   */
  handOff: (api: Api, handoff: Handoff, breakTo?: number, start?: boolean) => void;
  /** The reader closed without Play all: stop what it was playing. */
  release: () => void;
  toggle: () => void;
  /** The previous or next line, 15 seconds back or forward in a lesson, or 15 back and 30 forward in an episode. */
  skip: (step: -1 | 1) => void;
  /** Plays the text's `n`th line with audio (0-based), from Now Playing's scrubber. */
  seekLine: (n: number) => void;
  stop: () => void;
  /** Wait for my answer: a lesson on this player stops at each place the learner speaks (useLessonWaits). */
  waits: LessonWaits;
  /** The learner's turns: listening for the end of an answer, playing it back, Again (useLessonTurns). */
  turns: LessonTurns;
  /** Loop for a lesson: played to its end, it starts again (useLessonLoop). */
  lessonLoop: LessonLoop;
  /** A lesson is now on the player (or none, null): its pauses are waited at and its turns followed. */
  watchLesson: (lesson: AudioLesson | null, api?: Api | null) => void;
  /** Up Next: plays a text from `handoff.current`, on here (no screen). */
  playText: (api: Api, handoff: Handoff) => Promise<void>;
  /** Up Next: plays a lesson from `at` seconds, on here (no screen). */
  playLesson: (api: Api, lesson: AudioLesson, at: number) => Promise<void>;
  /** Up Next: plays a podcast episode from `at` seconds at `rate`, on here (no screen). */
  /** `source` is a downloaded file to play in place of the show's site (episodeDownloadStore.ts). */
  playEpisode: (episode: QueuedEpisode, at: number, rate: number, source?: string | null) => Promise<void>;
  /** Up Next: the episode playing here at another speed, from where it is. */
  setEpisodeRate: (rate: number) => void;
  /** Up Next: the text playing here at another speed, from the start of its line. */
  setTextRate: (rate: number) => void;
  pause: () => void;
  /** Where what's carried is, or null when nothing is. */
  position: () => Position | null;
  /** A lesson's screen closed with the lesson paused: where it was, for Up Next, and then it stops. */
  putDown: (at: Position) => void;
  /** Up Next tells the player what to say to it; set once. */
  attachQueue: (hooks: QueueHooks) => void;
}

/** A lesson's lock screen: 15 seconds back and forward, as its screen has. */
const LESSON_LOCK_SCREEN = { showSeekBackward: true, showSeekForward: true, seekBackwardIntervalSeconds: SKIP_SECONDS, seekForwardIntervalSeconds: SKIP_SECONDS };

const EPISODE_LOCK_SCREEN = { showSeekBackward: true, showSeekForward: true, seekBackwardIntervalSeconds: EPISODE_BACK_SECONDS, seekForwardIntervalSeconds: EPISODE_FORWARD_SECONDS };

const BACKGROUND_MODE = LISTENING_MODE;

/** The player's length for what it holds, in seconds, or null before it has read it. */
const knownDuration = (p: AudioPlayer): number | null => (Number.isFinite(p.duration) && p.duration > 0 ? p.duration : null);

function useReaderPlayer(): ReaderPlayerHost {
  const player = useRef<AudioPlayer | null>(null);
  player.current ??= createAudioPlayer(null, { keepAudioSessionActive: true });
  attachListeningPlayer(player.current);
  const preloader = useRef<Preloader | null>(null);
  preloader.current ??= createPreloader(preloadFiles);
  /** `breakTo`: the first line a looped text goes on to once its break has played. */
  const carrying = useRef<{ api: Api; handoff: Handoff; breakTo?: number } | null>(null);
  // The lesson carrying on after its screen was closed; never set together with `carrying`.
  const carryingLesson = useRef<AudioLesson | null>(null);
  // The podcast episode Up Next is playing; never set together with either of the two above.
  const carryingEpisode = useRef<QueuedEpisode | null>(null);
  const listener = useRef<{ remove: () => void } | null>(null);
  // Counts line starts: a slow line is fetched before it plays, and a newer start wins.
  const starting = useRef(0);
  // The line being fetched to play next, or null once it's on the player. Paused meanwhile, it isn't started, and Play fetches it again.
  const fetching = useRef<number | null>(null);
  // Paused here, so a player that still says it's buffering isn't taken as playing.
  const paused = useRef(false);
  const [mini, setMini] = useState<MiniPlayer | null>(null);
  const queue = useRef<QueueHooks | null>(null);
  const waits = useLessonWaits(player.current);
  const turns = useLessonTurns(player.current, waits);
  const lessonLoop = useLessonLoop(player.current, waits, () => carryingLesson.current !== null && !!queue.current?.sleepsAtEnd());
  const lessonLoopNow = useRef(lessonLoop);
  lessonLoopNow.current = lessonLoop;
  const wantsRecording = useRef(turns.wantsRecording);
  wantsRecording.current = turns.wantsRecording;
  const watchLesson = useCallback((lesson: AudioLesson | null, api?: Api | null) => {
    waits.watch(lesson);
    turns.watch(lesson, api);
    lessonLoop.watch(lesson);
  }, [waits.watch, turns.watch, lessonLoop.watch]); // eslint-disable-line react-hooks/exhaustive-deps -- all three are stable

  const show = useCallback((playing: boolean, loading = false) => {
    const c = carrying.current;
    const lesson = carryingLesson.current;
    const episode = carryingEpisode.current;
    if (episode) {
      setMini((prev) => (prev?.kind === 'episode' && prev.episode === episode && prev.playing === playing && prev.loading === loading ? prev : { kind: 'episode', episode, title: episode.title, playing, loading }));
      return;
    }
    if (!c && !lesson) { setMini(null); return; }
    if (!c) {
      setMini((prev) => (prev?.kind === 'lesson' && prev.lesson.id === lesson!.id && prev.playing === playing && prev.loading === loading ? prev : { kind: 'lesson', lesson: lesson!, title: lesson!.title, playing, loading }));
      return;
    }
    const { textId, title } = c.handoff;
    const line = linePosition(c.handoff);
    const current = c.handoff.current;
    setMini((prev) => (prev?.kind === 'text' && prev.textId === textId && prev.playing === playing && prev.loading === loading && prev.line.n === line.n && prev.current === current ? prev : { kind: 'text', textId, title, playing, loading, line, current, shown: lineShown(c.handoff) }));
  }, []);

  /** `show`, from what the player says it's doing. */
  const showStatus = useCallback((status: { playing: boolean; isBuffering: boolean }) => {
    const loading = !paused.current && (fetching.current !== null || (!status.playing && status.isBuffering));
    show(status.playing || loading, loading);
  }, [show]);

  const position = useCallback((): Position | null => {
    const c = carrying.current;
    if (c) return { kind: 'text', textId: c.handoff.textId, line: c.handoff.current, first: firstLine(c.handoff.lines) ?? 0 };
    const episode = carryingEpisode.current;
    if (episode) return { kind: 'episode', key: episodeKey(episode.feed, episode.guid), seconds: Math.max(0, player.current!.currentTime), duration: knownDuration(player.current!) };
    const lesson = carryingLesson.current;
    return lesson ? { kind: 'lesson', id: lesson.id, seconds: Math.max(0, player.current!.currentTime) } : null;
  }, []);

  // `finished`: played to its end, so there's no place to keep; anything else tells Up Next where it stopped.
  const end = useCallback((pause: boolean, finished = false) => {
    const at = finished ? null : position();
    if (at) queue.current?.stopped(at);
    setTrackCommands(false);
    listener.current?.remove();
    listener.current = null;
    carrying.current = null;
    carryingLesson.current = null;
    carryingEpisode.current = null;
    starting.current++;
    fetching.current = null;
    if (pause) player.current!.pause();
    player.current!.clearLockScreenControls();
    endListening();
    preloader.current!.clear();
    watchLesson(null);
    setMini(null);
    setAudioModeAsync(idleMode()).catch(() => undefined);
  }, [watchLesson, position]);

  // Bluetooth headphones that have been quiet lose the start of the next sound (useOutputWake), so what
  // someone starts (`wakeFirst`) waits for them; a line following straight on from the last doesn't.
  const wake = useOutputWake();
  const resuming = useRef(0);
  const playLine = useCallback(async (line: number, wakeFirst = false) => {
    const c = carrying.current;
    if (!c) return;
    const mine = ++starting.current;
    c.breakTo = undefined;
    fetching.current = line;
    paused.current = false;
    show(true, true);
    const { api, handoff } = c;
    const audio = (await preloader.current!.take(handoff.textId, line, handoff.rate)) ?? (await lineAudio(api, handoff.textId, line, handoff.rate));
    if (starting.current !== mine || carrying.current !== c) return;
    if (wakeFirst) {
      await wake();
      if (starting.current !== mine || carrying.current !== c) return;
    }
    fetching.current = null;
    c.handoff = { ...handoff, current: line, played: 1 };
    player.current!.replace(audio.source);
    player.current!.setPlaybackRate(audio.stretch, 'high');
    player.current!.play();
    player.current!.setActiveForLockScreen(true, { title: handoff.title, artist: 'Franki', albumTitle: 'Texts' });
    setTrackCommands(true);
    show(true, true);
    setListeningDetail(lineDetail(linePosition(c.handoff)));
    // The line after this one's last repeat, fetched while this plays (a line repeated forever has none).
    const after = Number.isFinite(c.handoff.repeat) ? afterLine({ ...c.handoff, played: c.handoff.repeat }) : null;
    if (after?.kind === 'line') preloader.current!.prefetch(api, handoff.textId, after.line, handoff.rate);
  }, [show, wake]);

  // What's carried played to its end: Up Next goes on to the next item, or it all stops.
  const finished = useCallback(() => {
    const c = carrying.current;
    const lesson = carryingLesson.current;
    const episode = carryingEpisode.current;
    const what: Carried | null = c ? { kind: 'text', handoff: c.handoff }
      : lesson ? { kind: 'lesson', lesson }
      : episode ? { kind: 'episode', episode, duration: knownDuration(player.current!) }
      : null;
    if (what && queue.current?.ended(what)) return;
    end(false, true);
  }, [end]);

  const onStatus = useCallback((status: { didJustFinish: boolean; playing: boolean; isBuffering: boolean; error?: unknown }) => {
    const c = carrying.current;
    if (!c) return;
    if (status.error) {
      // A line with no sound is passed over, as the reader does. Not around to the first line: a text whose only voiced line fails would loop forever.
      const step = afterLine({ ...c.handoff, repeat: 1, loop: false });
      if (step.kind === 'line') void playLine(step.line); else finished();
      return;
    }
    if (status.didJustFinish) {
      if (c.breakTo !== undefined) {
        // The break (loopBreak.ts) has played: round again from the first line.
        const line = c.breakTo;
        c.breakTo = undefined;
        void playLine(line);
        return;
      }
      const step = afterLine(c.handoff);
      if (step.kind === 'wrap' && !queue.current?.sleepsAtEnd()) {
        // A chime and a pause before the text starts again, not straight back to the first line.
        c.breakTo = step.line;
        starting.current++;
        player.current!.replace(LOOP_BREAK_SOURCE);
        player.current!.setPlaybackRate(1, 'high');
        player.current!.play();
      } else if (step.kind === 'again') {
        c.handoff = { ...c.handoff, played: c.handoff.played + 1 };
        player.current!.seekTo(0).then(() => player.current!.play(), () => undefined);
      } else if (step.kind === 'line') void playLine(step.line);
      else finished();
      return;
    }
    showStatus(status);
  }, [playLine, finished, showStatus]);

  // The lesson is one recording, so there is no next line: it carries on until it ends or is stopped,
  // or with Loop on, starts again as it ends (useLessonLoop does that).
  const onLessonStatus = useCallback((status: { didJustFinish: boolean; playing: boolean; isBuffering: boolean; error?: unknown }) => {
    const lesson = carryingLesson.current;
    if (!lesson) return;
    if (status.error) { end(false); queue.current?.failed('lesson'); return; }
    // With Loop on, useLessonLoop starts it again, unless the sleep timer ends here; otherwise Up Next goes on to the next item.
    if (status.didJustFinish && (!lessonLoopNow.current.isOn(lesson.id) || queue.current?.sleepsAtEnd())) { finished(); return; }
    showStatus(status);
  }, [end, finished, showStatus]);

  // An episode is one recording too, with no Loop: it plays to its end, then Up Next goes on.
  const onEpisodeStatus = useCallback((status: { didJustFinish: boolean; playing: boolean; isBuffering: boolean; error?: unknown }) => {
    if (!carryingEpisode.current) return;
    if (status.error) { end(false); queue.current?.failed('episode'); return; }
    if (status.didJustFinish) { finished(); return; }
    showStatus(status);
  }, [end, finished, showStatus]);

  const claim = useCallback(() => {
    queue.current?.claimed();
    if (!carrying.current && !carryingLesson.current && !carryingEpisode.current) return;
    end(true);
  }, [end]);

  const handOffLesson = useCallback((lesson: AudioLesson) => {
    listener.current?.remove();
    carrying.current = null;
    carryingLesson.current = lesson;
    paused.current = false;
    listener.current = player.current!.addListener('playbackStatusUpdate', onLessonStatus);
    // Recording stays allowed while a microphone setting needs it: iOS won't start a recording in the background otherwise.
    setAudioModeAsync(lessonAudioMode(wantsRecording.current())).catch(() => undefined);
    // Playing, or stopped at a pause waiting for the learner, where Play goes on.
    show(player.current!.playing);
    setTrackCommands(true);
    queue.current?.carried({ kind: 'lesson', lesson });
  }, [onLessonStatus, show]);

  const resumeLesson = useCallback((id: number) => {
    if (carryingLesson.current?.id !== id) return false;
    // The lesson's screen takes the listening and the lock screen's controls over as they are.
    listener.current?.remove();
    listener.current = null;
    carryingLesson.current = null;
    setMini(null);
    return true;
  }, []);

  const handOff = useCallback((api: Api, handoff: Handoff, breakTo?: number, start = false) => {
    listener.current?.remove();
    carryingLesson.current = null;
    carrying.current = { api, handoff, breakTo };
    paused.current = false;
    listener.current = player.current!.addListener('playbackStatusUpdate', onStatus);
    // The reader's own switch to background playing is undone as it closes; carrying on needs it kept.
    setAudioModeAsync(BACKGROUND_MODE).catch(() => undefined);
    show(true);
    beginListening({ title: handoff.title, detail: lineDetail(linePosition(handoff)), looping: handoff.loop }, () => buttons.current);
    setTrackCommands(true);
    queue.current?.carried({ kind: 'text', handoff });
    // Closed between two lines: the next one is this host's to start, with the lock screen's buttons its own.
    if (start) void playLine(handoff.current);
  }, [onStatus, show, playLine]);

  const playText = useCallback((api: Api, handoff: Handoff) => {
    listener.current?.remove();
    carryingLesson.current = null;
    carryingEpisode.current = null;
    watchLesson(null);
    preloader.current!.clear();
    carrying.current = { api, handoff };
    listener.current = player.current!.addListener('playbackStatusUpdate', onStatus);
    setAudioModeAsync(BACKGROUND_MODE).catch(() => undefined);
    beginListening({ title: handoff.title, detail: lineDetail(linePosition(handoff)), looping: handoff.loop }, () => buttons.current);
    return playLine(handoff.current, true);
  }, [onStatus, playLine, watchLesson]);

  const playLesson = useCallback(async (api: Api, lesson: AudioLesson, at: number) => {
    const p = player.current!;
    listener.current?.remove();
    carrying.current = null;
    carryingEpisode.current = null;
    preloader.current!.clear();
    starting.current++;
    fetching.current = null;
    paused.current = false;
    carryingLesson.current = lesson;
    endListening();
    watchLesson(lesson, api);
    p.replace(api.lessonAudio(lesson.id));
    p.setPlaybackRate(1, 'high');
    listener.current = p.addListener('playbackStatusUpdate', onLessonStatus);
    await setAudioModeAsync(lessonAudioMode(wantsRecording.current())).catch(() => undefined);
    if (carryingLesson.current !== lesson) return;
    p.setActiveForLockScreen(true, { title: lesson.title, artist: 'Franki', albumTitle: 'Audio lessons' }, LESSON_LOCK_SCREEN);
    setTrackCommands(true);
    if (at > 0) {
      await seekExactly(p, at).catch(() => undefined);
      waits.moved();
    }
    if (carryingLesson.current !== lesson) return;
    await wake();
    if (carryingLesson.current !== lesson) return;
    p.play();
    show(true, true);
  }, [onLessonStatus, show, watchLesson, waits, wake]);

  // Played from the show's own site, which Watch drives too (EpisodePane), with its show and artwork on the lock screen.
  const playEpisode = useCallback(async (episode: QueuedEpisode, at: number, rate: number, source?: string | null) => {
    const p = player.current!;
    listener.current?.remove();
    carrying.current = null;
    carryingLesson.current = null;
    watchLesson(null);
    preloader.current!.clear();
    starting.current++;
    fetching.current = null;
    paused.current = false;
    carryingEpisode.current = episode;
    endListening();
    p.replace({ uri: source ?? episode.audio });
    p.setPlaybackRate(rate, 'high');
    listener.current = p.addListener('playbackStatusUpdate', onEpisodeStatus);
    await setAudioModeAsync(BACKGROUND_MODE).catch(() => undefined);
    if (carryingEpisode.current !== episode) return;
    p.setActiveForLockScreen(true, { title: episode.title, artist: episode.show, albumTitle: 'Podcasts', artworkUrl: episode.artwork || undefined }, EPISODE_LOCK_SCREEN);
    setTrackCommands(true);
    if (at > 0) await seekExactly(p, at).catch(() => undefined);
    if (carryingEpisode.current !== episode) return;
    await wake();
    if (carryingEpisode.current !== episode) return;
    p.play();
    show(true, true);
  }, [onEpisodeStatus, show, watchLesson, wake]);

  const setEpisodeRate = useCallback((rate: number) => {
    if (carryingEpisode.current) player.current!.setPlaybackRate(rate, 'high');
  }, []);

  const setTextRate = useCallback((rate: number) => {
    const c = carrying.current;
    if (!c || c.handoff.rate === rate) return;
    c.handoff = { ...c.handoff, rate };
    preloader.current!.clear();
    void playLine(c.handoff.current);
  }, [playLine]);

  const pause = useCallback(() => {
    resuming.current++;
    if (fetching.current !== null) starting.current++;
    paused.current = true;
    player.current!.pause();
    show(false);
  }, [show]);

  const putDown = useCallback((at: Position) => {
    queue.current?.stopped(at);
    end(true, true);
  }, [end]);

  const attachQueue = useCallback((hooks: QueueHooks) => { queue.current = hooks; }, []);

  const release = useCallback(() => {
    preloader.current!.clear();
    player.current!.pause();
    player.current!.clearLockScreenControls();
    setTrackCommands(false);
    endListening();
  }, []);

  const toggle = useCallback(() => {
    const p = player.current!;
    // Held at a lesson's pause, Play is Continue: on past the rest of the silence.
    if (waits.held) waits.goOn();
    // Its audio still on the way is playing as far as the buttons say (`showStatus`), so this pauses it too.
    else if (p.playing || (!paused.current && (fetching.current !== null || p.isBuffering))) pause();
    // The line that was being fetched when it was paused is asked for again.
    else if (fetching.current !== null) void playLine(fetching.current, true);
    else {
      paused.current = false;
      // Play after a pause waits for the headphones too; a pause meanwhile drops it.
      const mine = ++resuming.current;
      void wake().then(() => { if (resuming.current === mine) p.play(); });
    }
  }, [waits, wake, playLine, pause]);

  const skip = useCallback((step: -1 | 1) => {
    if (carryingEpisode.current) {
      const p = player.current!;
      p.seekTo(skipLessonTo(p.currentTime, step < 0 ? -EPISODE_BACK_SECONDS : EPISODE_FORWARD_SECONDS, p.duration)).catch(() => undefined);
      return;
    }
    if (carryingLesson.current) {
      const p = player.current!;
      waits.moved();
      p.seekTo(skipLessonTo(p.currentTime, step * SKIP_SECONDS, p.duration)).catch(() => undefined);
      return;
    }
    const c = carrying.current;
    if (!c) return;
    const to = skipTo(c.handoff, step);
    if (to !== null) void playLine(to, true);
  }, [playLine, waits]);

  const seekLine = useCallback((n: number) => {
    const c = carrying.current;
    if (!c) return;
    const to = voicedLineAt(c.handoff, n);
    if (to !== null) void playLine(to, true);
  }, [playLine]);

  // The Live Activity's Start over and Loop, for a text the mini-player carries on.
  const startOver = useCallback(() => {
    const c = carrying.current;
    if (!c) return;
    const first = firstLine(c.handoff.lines);
    if (first !== null) void playLine(first, true);
  }, [playLine]);

  const toggleLoop = useCallback(() => {
    const c = carrying.current;
    if (!c) return;
    c.handoff = { ...c.handoff, loop: !c.handoff.loop };
    setListeningLoop(c.handoff.loop);
  }, []);

  const stop = useCallback(() => end(true), [end]);
  // What the Live Activity's buttons do once the mini-player carries on (the reader's screen answers them while open).
  const buttons = useRef<ListeningControls>(NO_CONTROLS);
  buttons.current = { startOver, previous: () => skip(-1), toggle, next: () => skip(1), loop: toggleLoop };

  // The lock screen's and headphones' next and previous buttons, while this player has them (setTrackCommands).
  useEffect(() => onTrackCommand((step) => queue.current?.track(step)), []);

  useEffect(() => () => { listener.current?.remove(); player.current?.remove(); }, []);

  return {
    player: player.current, preloader: preloader.current, mini, claim, handOff, handOffLesson, resumeLesson, release, toggle, skip, seekLine, stop, waits, turns, lessonLoop, watchLesson,
    playText, playLesson, playEpisode, setEpisodeRate, setTextRate, pause, position, putDown, attachQueue,
  };
}

const Host = createContext<ReaderPlayerHost | null>(null);

/** Holds the shared player above the router, so it outlives the reader screen. */
export function ReaderPlayerProvider({ children }: { children: React.ReactNode }) {
  const host = useReaderPlayer();
  return <Host.Provider value={host}>{children}</Host.Provider>;
}

export function useReaderPlayerHost(): ReaderPlayerHost {
  const host = useContext(Host);
  if (!host) throw new Error('useReaderPlayerHost needs a ReaderPlayerProvider above it.');
  return host;
}
