import { setAudioModeAsync, useAudioPlayerStatus } from 'expo-audio';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Api, ReaderText, Word } from '../../reader/api';
import { seriesOf } from '../../reader/audioQueue';
import { firstLine, nextLine, previousLine, nextRepeatCount, wrapsToStart } from '../../reader/playback';
import { linePosition } from '../../reader/handoff';
import { lineAudio } from '../../reader/lineAudio';
import { lineDetail } from '../../reader/listeningActivity';
import { NORMAL_RATE } from '../../reader/playbackRate';
import { hasSlow } from '../../reader/prefs';
import { withTimes } from '../../reader/spoken';
import { prefs, savePrefs } from '../../reader/storage';
import { beginListening, NO_CONTROLS, setListeningLoop, type ListeningControls } from '../listeningActivity';
import { idleMode, LISTENING_MODE } from '../listeningAudio';
import { LOOP_BREAK_SOURCE } from '../loopBreak';
import { useSelfRecording } from '../useSelfRecording';
import { useOutputWake } from '../useOutputWake';
import { useLasting } from '../useLasting';
import type { ReaderPlayerHost } from '../useReaderPlayer';
import { useSpokenWords } from './useSpokenWords';

/** Listening goes on with the screen locked or in another app, while the reader is open. */
const READER_AUDIO_MODE = LISTENING_MODE;

/**
 * The reader's audio, line by line (Reader.tsx's header says how it behaves): the shared player,
 * the line playing, Play all, the speed, repeats (a line's, and the whole text's), Start over, Record yourself for the line, and which words the
 * voice has reached. The screen hears about three things: a line starting or resuming (`onPlay`, to
 * count it as heard at that speed), a line played to its end or with no sound (`onLineHeard`), and
 * Play all reaching the end of the text (`onPlayedThrough`, told whether Loop text is on, which
 * counts only the first pass: the screen then stays on this text instead of moving to the next).
 *
 * Kept out of Reader.tsx so the screen holds what's read and this holds what's heard; the logic of
 * which line comes next is src/reader/playback.ts.
 */
export function useLinePlayback({ api, playerHost, text, through, queueAs, onPlay, onLineHeard, onPlayedThrough }: {
  api: Api;
  playerHost: ReaderPlayerHost;
  text: ReaderText | null;
  /** How many of its first lines there are to play for now: a course unit's text is heard only that far before its words show (reader/unitText.ts). Left out, all of them. */
  through?: number;
  /** How Up Next logs the text once played to its end, if this closes on Play all (`Handoff.from`), read as it closes. */
  queueAs: () => 'shelf' | 'past' | null;
  onPlay: (rate: number) => void;
  onLineHeard: (line: number) => void;
  onPlayedThrough: (looping: boolean) => void;
}) {
  const player = playerHost.player;
  const lines = useMemo(() => (text && through !== undefined ? text.lines.slice(0, through) : text?.lines ?? []), [text, through]);
  const queueAsRef = useRef(queueAs);
  queueAsRef.current = queueAs;
  // The reader opening takes over from a Play all that carried on after the last one closed.
  useEffect(() => { playerHost.claim(); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, as it opens
  const status = useAudioPlayerStatus(player);
  const [current, setCurrent] = useState<number | null>(null);
  const [playingAll, setPlayingAll] = useState(false);
  // A line has been asked for and hasn't started sounding yet (its audio is loading). With the gap after
  // a line ends, this is when the player isn't playing but the reader is still going: the play button
  // keeps showing Pause through it instead of flashing to Play between lines.
  const [awaitingSound, setAwaitingSound] = useState(false);
  // The break before a looped text starts again (loopBreak.ts) is playing, and the first line it goes on to.
  const [breakTo, setBreakTo] = useState<number | null>(null);
  const loading = useLasting(awaitingSound && !status.playing);
  const sounding = status.playing || awaitingSound || (playingAll && status.didJustFinish);
  useEffect(() => { if (status.playing) setAwaitingSound(false); }, [status.playing]);
  // The line to shade: the one sounding now. `current` stays set after a pause or the end of a line
  // (Play and the "Line n of m" label need it), so shading it would leave a stopped line lit. Between
  // two lines of Play all the player is briefly not playing, so that gap keeps the shade too.
  const shaded = breakTo === null && (status.playing || status.isBuffering || (playingAll && status.didJustFinish)) ? current : null;
  const [chosenRate, setRate] = useState(prefs().rate);
  // The speed played at: the one chosen, or normal in a language that doesn't offer Slow (Settings).
  const slowOffered = text ? hasSlow(prefs(), text.language) : true;
  const rate = slowOffered ? chosenRate : NORMAL_RATE;
  // Slow recordings' word times by `<text id>:<line>`, and whether the line sounding now is the slow
  // one (null before any line has played). `playedRate` is the speed the player's line was started at.
  const [slowTimed, setSlowTimed] = useState<Record<string, (Word['time'] | null)[]>>({});
  const [playedSlow, setPlayedSlow] = useState<boolean | null>(null);
  const playedRate = useRef(rate);
  // Counts line starts: a slow line is fetched before it plays, and a tap on another line meanwhile wins.
  const starting = useRef(0);
  // The start still waiting for its line's audio (`startLine`), or null once it's sounding.
  const loadingStart = useRef<number | null>(null);
  // Record yourself, for shadowing: a take of the line that's playing or last played.
  const self = useSelfRecording(text && current !== null ? `${text.id}:${current}` : null, READER_AUDIO_MODE, {
    onBeforeAudio: () => player.pause(),
    // Compare plays the line as it was played (the speed chosen), then the take.
    original: text && current !== null && text.lines[current]?.audio
      ? async () => {
        const audio = await lineAudio(api, text.id, current, playedRate.current, slowTimed[`${text.id}:${current}`]);
        return { source: audio.source, rate: audio.stretch };
      }
      : null,
  });

  // READER_AUDIO_MODE while the reader is open. Review's card audio doesn't need background
  // playback, so it's turned off again on the way out, unless Play all is running: that carries on
  // on the tab bar's mini-player, which keeps the mode (see `leaving` in Reader.tsx). Declared after Record
  // yourself, so this cleanup runs after the one that puts the reader's mode back when it closes mid-take.
  useEffect(() => {
    setAudioModeAsync(READER_AUDIO_MODE).catch(() => undefined);
    return () => {
      const l = carryOn.current;
      // A line still loading (closed in the gap between lines, or while a slow recording is made) is
      // dropped here: the host starts it on a hand-off, so it plays with the host's lock screen
      // controls rather than this closed reader's.
      const loading = loadingStart.current === starting.current;
      starting.current++;
      if (l.text && l.playingAll && l.current !== null && l.playing) {
        playerHost.handOff(api, { textId: l.text.id, title: l.text.title, language: l.text.language, lines: l.text.lines, current: l.current, repeat: l.repeat, played: l.played, loop: l.loop, rate: l.rate, from: queueAsRef.current(), ...seriesOf(l.text) }, l.breakTo ?? undefined, loading);
        return;
      }
      playerHost.release();
      setAudioModeAsync(idleMode()).catch(() => undefined);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- reads the latest values from `carryOn` as it closes

  const [silentLine, setSilentLine] = useState<number | null>(null);
  // Plays per line (1 is off, Infinity is until turned off) and how many the current line has had in this round.
  const [repeat, setRepeat] = useState<number>(1);
  const [played, setPlayed] = useState(1);
  // Loop text: after the last line, Play all starts again from the first. Off each time a text opens, like the repeat count.
  const [loopText, setLoopText] = useState(false);
  // As of the latest render, for a line started from an await; the activity shows it filled while on.
  const loopNow = useRef(false);
  loopNow.current = loopText;
  useEffect(() => { setListeningLoop(loopText); }, [loopText]);
  // The first time a loop wraps counts as the text played through; later passes count nothing.
  const countedLoop = useRef(false);
  // What the mini-player needs to carry on, as of the latest render, for when this closes.
  const carryOn = useRef({ text: null as ReaderText | null, current: null as number | null, playingAll: false, playing: false, repeat: 1, played: 1, loop: false, rate: NORMAL_RATE, breakTo: null as number | null });
  // Only a text playing to its end carries on: a unit's opening stops where its questions come.
  carryOn.current = { text, current, playingAll: playingAll && lines.length === text?.lines.length, playing: status.playing || status.isBuffering || (playingAll && status.didJustFinish), repeat, played, loop: loopText, rate: playedRate.current, breakTo };
  // The words being spoken in the line playing, lit as the voice reaches them (useSpokenWords.ts),
  // unless that's turned off in Read & Listen's settings. Read from prefs on each render rather than
  // kept in state, so a change made there shows here without reopening the text.
  // Only the line sounding now (`shaded`), so a paused or finished line doesn't keep a word lit.
  const playingWords = text && shaded !== null && prefs().followWords ? text.lines[shaded]?.words ?? null : null;
  // A slow recording is timed apart from the normal one (`api.slowTimes`, fetched when a line is first
  // played slowly), so those times light the words while it plays. `playingWords` itself stays the
  // text's, since what's lit is found by index. A line with no slow times (the fetch failed, and it was
  // played stretched instead) keeps the normal ones.
  const slowTimes = playedSlow !== null && text && shaded !== null ? slowTimed[`${text.id}:${shaded}`] : undefined;
  const timedWords = useMemo(() => (playingWords && slowTimes && playedSlow ? withTimes(playingWords, slowTimes) : playingWords), [playingWords, slowTimes, playedSlow]);
  const spokenNow = useSpokenWords(player, timedWords, status.playing);
  const spoken = new Set(playingWords ? spokenNow.map((i) => playingWords[i]) : []);

  // What the activity's buttons do, through the ref so they act on the latest render's state.
  const buttons = useRef<ListeningControls>(NO_CONTROLS);

  // Bluetooth headphones that have been quiet lose the start of the next sound (useOutputWake), so a line
  // someone starts waits for them; one following straight on from the last (`continuing`) doesn't.
  const wake = useOutputWake();
  // Plays a line at `r`. A slow line is recorded by the server the first time (`api.slowTimes` waits for
  // that and brings its word times); if that fails, the normal recording plays stretched instead.
  const startLine = async (i: number, r: number, continuing: boolean) => {
    if (!text) return;
    const mine = ++starting.current;
    loadingStart.current = mine;
    const key = `${text.id}:${i}`;
    setAwaitingSound(true);
    // The line fetched while the last one played, when this is it; else loaded now.
    let audio;
    try {
      audio = (await playerHost.preloader.take(text.id, i, r)) ?? (await lineAudio(api, text.id, i, r, slowTimed[key]));
    } catch (e) {
      if (starting.current === mine) { setAwaitingSound(false); loadingStart.current = null; }
      throw e;
    }
    if (starting.current !== mine) return;
    if (!continuing) {
      await wake();
      if (starting.current !== mine) return;
    }
    loadingStart.current = null;
    if (audio.times) setSlowTimed((prev) => ({ ...prev, [key]: audio.times! }));
    setPlayedSlow(audio.slow);
    playedRate.current = r;
    player.replace(audio.source);
    player.setPlaybackRate(audio.stretch, 'high');
    player.play();
    // Now Playing, on the lock screen and in Control Center: the text's title, with play and pause. The progress bar there is the line's.
    player.setActiveForLockScreen(true, { title: text.title, artist: 'Franki', albumTitle: 'Texts' });
    // The same on the lock screen and in the Dynamic Island, with buttons that work without opening the app.
    beginListening({ title: text.title, detail: lineDetail(linePosition({ lines: text.lines, current: i })), looping: loopNow.current }, () => buttons.current);
  };

  // While a line plays in Play all, the next one is fetched (src/reader/preload.ts), so it can start as
  // soon as this ends. That's the line after the last repeat of this one (the first line again, after
  // the last, while looping); a line repeated forever has no next. Asking again for the held line does nothing, and a line asked for that isn't it (another line
  // tapped, the speed changed) loads as usual. Marking a line heard stays with `didJustFinish` below.
  useEffect(() => {
    if (!text || current === null || !playingAll || !(status.playing || status.isBuffering)) return;
    if (!Number.isFinite(repeat)) return;
    const next = nextLine(lines, current, true, repeat, repeat, loopText);
    if (next !== null && next !== current) playerHost.preloader.prefetch(api, text.id, next, rate, slowTimed[`${text.id}:${next}`]);
  }, [text, lines, current, playingAll, status.playing, status.isBuffering, repeat, loopText, rate]); // eslint-disable-line react-hooks/exhaustive-deps -- `slowTimed` only saves asking for times again

  const playLine = (i: number, all: boolean, r = rate, continuing = false) => {
    if (!text) return;
    self.stop(false);
    self.stopTake();
    setSilentLine(null);
    setBreakTo(null);
    startLine(i, r, continuing);
    setCurrent(i);
    setPlayed(1);
    setPlayingAll(all);
    onPlay(r);
  };

  // Previous and next line, for a story with no play button on each line. Plays on from there.
  const skip = (step: -1 | 1) => {
    if (!text) return;
    const to = current === null ? firstLine(lines) : step < 0 ? previousLine(lines, current) : firstLine(lines, current + 1);
    if (to !== null) playLine(to, true);
  };

  // Pause, including in the gap between lines: a line still loading is dropped, not started.
  const pause = () => {
    starting.current++;
    setAwaitingSound(false);
    player.pause();
  };

  const togglePlay = () => {
    if (!text) return;
    self.stop(false);
    self.stopTake();
    if (sounding) {
      pause();
    } else if (current !== null && !status.didJustFinish && status.currentTime < status.duration) {
      // A line paused partway: on at the same speed, or again from its start at a speed chosen while paused.
      if (playedRate.current === rate) {
        const mine = ++starting.current;
        void wake().then(() => { if (starting.current === mine) player.play(); });
        onPlay(rate);
      } else playLine(current, playingAll);
    } else {
      const start = firstLine(lines, current === null ? 0 : current + 1) ?? firstLine(lines);
      if (start !== null) playLine(start, true);
    }
  };


  // The speed is a different recording, so a line playing starts again at the new one.
  const changeRate = (next: number) => {
    savePrefs({ rate: next });
    setRate(next);
    if (status.playing && current !== null) playLine(current, playingAll, next);
  };

  // The repeat chip: the next count, starting the current line's round over.
  const cycleRepeat = () => {
    setRepeat((r) => nextRepeatCount(r));
    setPlayed(1);
  };

  // Loop text, on or off.
  const toggleLoop = () => setLoopText((on) => !on);

  // Start over: Play all from the text's first line, whatever is playing or has been played.
  const startOver = () => {
    if (!text) return;
    const first = firstLine(lines);
    if (first !== null) playLine(first, true);
  };

  buttons.current = { startOver, previous: () => skip(-1), toggle: togglePlay, next: () => skip(1), loop: toggleLoop };

  // A new text: nothing playing and no line chosen.
  const reset = () => {
    countedLoop.current = false;
    pause();
    setBreakTo(null);
    playerHost.preloader.clear();
    setCurrent(null);
    setPlayingAll(false);
    setSilentLine(null);
  };

  useEffect(() => {
    if (!status.didJustFinish || current === null || !text) return;
    if (breakTo !== null) {
      // The break has played: round again from the first line, unless Loop text was turned off during it.
      setBreakTo(null);
      if (loopText) playLine(breakTo, true, rate, true);
      else { setPlayingAll(false); setAwaitingSound(false); }
      return;
    }
    onLineHeard(current);
    const next = nextLine(lines, current, playingAll, repeat, played, loopText);
    const wraps = wrapsToStart(lines, current, playingAll, repeat, played, loopText);
    if (wraps && !countedLoop.current) {
      countedLoop.current = true;
      onPlayedThrough(true);
    }
    if (wraps && next !== null) {
      // Not straight back to the first line: a chime and a pause first, with the text scrolled back to the top.
      // `current` moves now, so the screen follows it; the break's end starts the line (above).
      setBreakTo(next);
      setCurrent(next);
      setPlayed(1);
      starting.current++;
      player.replace(LOOP_BREAK_SOURCE);
      player.setPlaybackRate(1, 'high');
      player.play();
      return;
    }
    if (next === current) {
      // The same source again: rewind rather than reload it. A one-line text looping is a new round, not another play.
      setPlayed((n) => (wraps ? 1 : n + 1));
      player.seekTo(0).then(() => player.play(), () => undefined);
      return;
    }
    if (next !== null) playLine(next, true, rate, true);
    else {
      setPlayingAll(false);
      setAwaitingSound(false);
      if (playingAll) onPlayedThrough(false);
    }
  }, [status.didJustFinish]); // eslint-disable-line react-hooks/exhaustive-deps -- reacts to a line ending only

  // A line whose audio didn't load (the server had none for it): note it and move on.
  useEffect(() => {
    if (!status.error || current === null || !text) return;
    setSilentLine(current);
    onLineHeard(current); // nothing to wait for on a line with no sound
    const next = nextLine(lines, current, playingAll);
    if (next !== null) playLine(next, true, rate, true);
    else { setPlayingAll(false); setAwaitingSound(false); }
  }, [status.error]); // eslint-disable-line react-hooks/exhaustive-deps -- reacts to a load error only

  return {
    player, status, sounding, loading, current, shaded, rate, slowOffered, repeat, played, loopText, breaking: breakTo !== null, silentLine, self, spoken,
    playLine, skip, pause, togglePlay, changeRate, cycleRepeat, toggleLoop, startOver, reset,
  };
}
