import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { Api, ReaderText } from '../../reader/api';
import { nextShadowLine, shadowStart, shadowTick } from '../../reader/shadow';
import { LISTENING_MODE } from '../listeningAudio';
import { useSelfRecording, type SelfRecording } from '../useSelfRecording';
import { useLineFile } from './useLineFile';
import type { Media } from './VideoPane';

/** What the player is doing for the shadowed line: playing it, playing it before your take (Both), or waiting for your turn. */
export type ShadowPhase = 'playing' | 'both' | 'turn';

export interface Shadowing {
  on: boolean;
  /** The line being shadowed; -1 while Shadow is off. */
  line: number;
  phase: ShadowPhase;
  rec: SelfRecording;
  /** A podcast's line as a file on the phone, for the pitch line and Compare; null for a video's, or until it's fetched. */
  clipUri: string | null;
  /** Why the podcast's clip couldn't be had; the line still plays from the episode. */
  clipError: string | null;
  toggle: () => void;
  /** Plays line `i` once, from its start, and stops for your turn. */
  playLine: (i: number) => void;
  /** A video's line, then your take (a podcast's Compare does this from the clip). */
  both: () => void;
  next: () => void;
  /** Called with the player's time: stops the line at its end. */
  onTime: (ms: number) => void;
}

/**
 * Shadowing in Watch (src/reader/shadow.ts): Shadow plays each line once and stops, Record yourself
 * makes a take (the microphone on only while it records, so Bluetooth headphones keep their quality),
 * and Next line moves on. A podcast's line is fetched as a clip (server/reader routes/clips.py) for the
 * pitch line and Compare; a video's sound can't be had from YouTube's player, so it compares by ear.
 */
export function useShadowing({ api, text, media, current }: {
  api: Api;
  text: ReaderText | null;
  media: RefObject<Media | null>;
  /** The line the player is in, where Shadow starts. */
  current: number;
}): Shadowing {
  const [on, setOn] = useState(false);
  const [line, setLine] = useState(-1);
  const [phase, setPhase] = useState<ShadowPhase>('turn');
  const live = useRef({ on, line, phase, begun: false });
  live.current = { ...live.current, on, line, phase };
  const times = text?.video?.times ?? text?.podcast?.times ?? [];
  const timesNow = useRef(times);
  timesNow.current = times;
  // A podcast's line as a file, for the pitch line and Compare (useLineFile).
  const podcast = on && !!text?.podcast && line >= 0;
  const { uri: clipUri, error: clipError } = useLineFile(api, podcast && text ? text.id : null, podcast ? line : null);

  const rec = useSelfRecording(on && text && line >= 0 ? `${text.id}:shadow:${line}` : null, LISTENING_MODE, {
    onBeforeAudio: () => media.current?.pause(),
    original: clipUri ? () => ({ source: { uri: clipUri } }) : null,
  });
  const recNow = useRef(rec);
  recNow.current = rec;

  const start = useCallback((i: number, next: ShadowPhase) => {
    const t = timesNow.current[i];
    if (!t) return;
    recNow.current.stopTake();
    live.current.begun = false;
    setLine(i);
    setPhase(next);
    media.current?.seek(t[0] / 1000);
    media.current?.play();
  }, [media]);

  const playLine = useCallback((i: number) => start(i, 'playing'), [start]);

  const toggle = useCallback(() => {
    if (live.current.on) {
      recNow.current.stop(false);
      setOn(false);
      setLine(-1);
      return;
    }
    const first = shadowStart(current, timesNow.current.length);
    if (first < 0) return;
    setOn(true);
    start(first, 'playing');
  }, [current, start]);

  const both = useCallback(() => {
    if (live.current.line >= 0) start(live.current.line, 'both');
  }, [start]);

  const next = useCallback(() => {
    const n = nextShadowLine(live.current.line, timesNow.current.length);
    if (n !== null) start(n, 'playing');
  }, [start]);

  const onTime = useCallback((ms: number) => {
    const now = live.current;
    if (!now.on || now.phase === 'turn') return;
    const tick = shadowTick(timesNow.current, now.line, now.begun, ms);
    now.begun = tick.begun;
    if (!tick.done) return;
    media.current?.pause();
    if (now.phase === 'both') recNow.current.playTake();
    setPhase('turn');
  }, [media]);

  return { on, line, phase, rec, clipUri, clipError, toggle, playLine, both, next, onTime };
}
