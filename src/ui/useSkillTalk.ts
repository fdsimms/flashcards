import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard } from 'react-native';
import { OfflineError } from '../core/connection';
import { failureText, Refusal } from '../core/failure';
import { TURN_ON_SERVER } from '../core/serverCopy';
import { AUTOPLAY_WAIT_MS, sounding, whenQuiet } from '../core/sounding';
import { hasSoundTurn, takeSoundTurn } from '../core/soundTurn';
import type { Repo } from '../db/repo';
import { LANGUAGES } from '../reader/languages';
import { COURSES } from '../tools/courses';
import { MAX_REPLY, mistakesAfter, sameReply, secondsToSay, talkKey, talkUnit, type TalkLine, type TalkQuestion, type TalkReply } from '../tools/unitTalk';
import { otherTalk } from '../tools/unitTalkStorage';
import { useApp } from './AppContext';
import { useOffline } from './connection';
import { drillClip, voiceClip } from './drillClips';
import { haptic } from './haptics';
import { startIdleSession } from './listeningAudio';
import { mistakesFound } from './mistakesFound';
import { sayNotAMistake } from './NotAMistake';
import type { SkillDrillState } from './SkillDrill';
import { loadParticle } from './speakerPref';
import type { useDrillSound } from './useDrillSound';
import { useLasting } from './useLasting';
import { useOutputWake } from './useOutputWake';
import { stopSpeechIfRunning, usePhoneSpeech } from './usePhoneSpeech';
import { trackPlayer, playTracked } from './useSoundingButton';
import { recordTalk } from './useUnitTalks';

/**
 * A Listening or Replying card's sound, and a Replying card's reply (src/tools/unitTalk.ts). Review holds it, as it does a
 * Hearing sounds card's (SkillHearing.tsx), since the card's face and the footer under it both use it. Off for every other card.
 *
 * Each line is a recording in its speaker's own voice, made the first time through the server and played from the phone
 * after. When one can't be had, the phone's voice says all of what was asked for, so a conversation is never half in each.
 */

/** What one of the card's play buttons plays: the whole conversation, one of its lines, or a line of a Replying card. */
type Sound = 'all' | `line-${number}` | 'text' | 'example' | 'corrected' | 'reply';

/** How long a line may take to be recorded before the phone's voice says it. */
const RECORDING_WAIT_MS = 8_000;
/** How long a recording may take to start before it's given up on: iOS now and then takes one and never plays it. */
const START_WAIT_MS = 5_000;
/** A player that stops at the end of a recording can say it stopped just before it says it finished. */
const FINISH_GRACE_MS = 250;

/** What's being played, from the tap (or the card coming up) to its end. */
interface Playing { key: string | undefined; turn: number; sound: Sound; /** The line of a conversation being said, by its index. */ line: number; /** How long it is; none while its recording is on its way. */ seconds?: number }

const NOTHING: readonly TalkLine[] = [];

export function useSkillTalk({ skill, showing, repo, sound, quiet, hideAnswer }: {
  skill: SkillDrillState;
  showing: string | undefined;
  repo: Repo;
  /** Review's rules for a sound that plays by itself. */
  sound: ReturnType<typeof useDrillSound>;
  /** Quiet mode: nothing is played, and a reply is typed. */
  quiet: boolean;
  /** Takes Review back to the question, for an answer that's being changed. */
  hideAnswer: () => void;
}) {
  const { api } = useApp().reader;
  const offline = useOffline();
  const { drill, question } = skill;
  const asked: TalkQuestion | undefined = question?.kind === 'listening' || question?.kind === 'replying' ? question : undefined;
  const speech = drill ? LANGUAGES[drill.language].speech : undefined;
  const key = asked && `${showing} ${talkKey(asked)}`;
  // What the card is by the time something it waited for comes: read after each await.
  const now = useRef({ key, skill, api, offline });
  now.current = { key, skill, api, offline };

  const phone = usePhoneSpeech(repo);
  const wake = useOutputWake();
  const player = useRef<AudioPlayer | null>(null);
  const untrack = useRef<(() => void) | null>(null);
  const turnTaken = useRef(-1);
  const [playing, setPlaying] = useState<Playing | null>(null);
  // How many of the conversation's lines have been heard through, so its bars stay filled and a paused one goes on from its line.
  const [heard, setHeard] = useState<{ key: string | undefined; lines: number }>({ key: undefined, lines: 0 });
  const heardLines = heard.key === key ? heard.lines : 0;

  /** Plays a recording. Resolves true once it's heard through, false when something stopped it. */
  const playClip = useCallback((uri: string, onStart: (seconds: number) => void) => new Promise<boolean>((resolve) => {
    if (!player.current) {
      player.current = createAudioPlayer(null, { keepAudioSessionActive: true });
      untrack.current = trackPlayer(player.current);
    }
    const p = player.current;
    let started = false;
    let stopped: ReturnType<typeof setTimeout> | undefined;
    const sub = p.addListener('playbackStatusUpdate', (status) => {
      if (status.didJustFinish) end(true);
      else if (status.playing) {
        clearTimeout(stopped);
        stopped = undefined;
        if (!started) { started = true; clearTimeout(late); onStart(status.duration); }
      } else if (started && !stopped) stopped = setTimeout(() => end(false), FINISH_GRACE_MS);
    });
    const end = (whole: boolean) => { clearTimeout(stopped); clearTimeout(late); sub.remove(); resolve(whole); };
    const late = setTimeout(() => end(false), START_WAIT_MS);
    p.replace({ uri });
    playTracked(p);
  }), []);

  /** Stops what this card is saying, or was about to. */
  const stop = useCallback(() => {
    if (!hasSoundTurn(turnTaken.current)) return;
    takeSoundTurn();
    player.current?.pause();
    phone.cancelPending();
    void stopSpeechIfRunning();
    setPlaying(null);
  }, [phone]);
  useEffect(() => () => { stop(); untrack.current?.(); untrack.current = null; player.current?.remove(); player.current = null; }, [stop]);

  /** Says `lines` one after the other, from the line `from`. `wait`: nobody pressed for it, so the last card's sound finishes first. */
  const say = useCallback(async (which: Sound, lines: readonly TalkLine[], { from = 0, wait = false }: { from?: number; wait?: boolean } = {}) => {
    if (!speech || quiet) return;
    const mine = now.current.key;
    const turn = turnTaken.current = takeSoundTurn();
    const live = () => hasSoundTurn(turn);
    phone.cancelPending();
    if (wait) await whenQuiet(sounding, AUTOPLAY_WAIT_MS);
    if (!live()) return;
    await stopSpeechIfRunning();
    if (!live()) return;
    sounding.stop();
    setPlaying({ key: mine, turn, sound: which, line: from });
    try {
      const rest = lines.slice(from);
      const clips = await Promise.race([
        Promise.all(rest.map((l) => (l.voice ? voiceClip(now.current.api, l.text, l.voice, speech) : drillClip(repo, now.current.api, l.text, speech)))),
        new Promise<undefined>((resolve) => { setTimeout(() => resolve(undefined), RECORDING_WAIT_MS); }),
      ]);
      const recorded = clips?.every((uri) => uri) ? clips as string[] : undefined;
      for (let i = 0; i < rest.length; i++) {
        if (!live()) return;
        const began = (seconds: number) => { if (live()) setPlaying({ key: mine, turn, sound: which, line: from + i, seconds: seconds || secondsToSay(rest[i].text) }); };
        if (recorded) {
          // Bluetooth headphones that have been quiet lose the start of the next sound (useOutputWake).
          await wake();
          if (!live()) return;
          await startIdleSession();
          if (!live()) return;
        } else began(secondsToSay(rest[i].text));
        const whole = await (recorded ? playClip(recorded[i], began) : phone.sayLineToEnd(rest[i].text, speech, false));
        if (!whole || !live()) return;
        if (which === 'all') setHeard({ key: mine, lines: from + i + 1 });
      }
    } finally {
      setPlaying((p) => (p?.turn === turn ? null : p));
    }
  }, [speech, quiet, repo, phone, wake, playClip]);

  const { auto, dropHeld } = sound;
  const conversation = asked?.kind === 'listening' ? asked.talk : undefined;
  const opener = asked?.kind === 'replying' ? asked.opener : undefined;
  const spoken = conversation?.lines.map((l): TalkLine => ({ text: l.text, voice: conversation.people[l.speaker].voice })) ?? NOTHING;
  /** What each button says. */
  const linesOf = (which: Sound): readonly TalkLine[] => {
    if (which === 'all') return spoken;
    if (which.startsWith('line-')) return spoken.slice(Number(which.slice(5)), Number(which.slice(5)) + 1);
    const check = skill.reply?.check;
    if (which === 'corrected') return check ? [{ text: check.corrected }] : NOTHING;
    if (!opener) return NOTHING;
    if (which === 'example') return [{ text: opener.example }];
    return [{ text: which === 'text' ? opener.text : check ? check.reply : opener.reply, voice: opener.voice }];
  };

  // The card comes up: its conversation, or the line said to the learner, plays by itself.
  useEffect(() => {
    if (!key || skill.shown) return;
    auto(() => void say(conversation ? 'all' : 'text', linesOf(conversation ? 'all' : 'text'), { wait: true }));
    return () => { stop(); dropHeld(); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  // A reply is answered back, and the example plays when there's nothing to answer: after Review has shown the answer, which ends what was sounding.
  // Once for each answer: one put back by Cancel has been heard.
  const answeredBack = useRef<object | undefined>(undefined);
  useEffect(() => {
    if (!key || !skill.shown || !skill.reply) return;
    const given = skill.reply.check ?? skill.reply;
    if (answeredBack.current === given) return;
    answeredBack.current = given;
    const which = skill.reply.check ? 'reply' : 'example';
    const lines = linesOf(which);
    if (lines[0]?.text) auto(() => void say(which, lines));
  }, [key, skill.shown]); // eslint-disable-line react-hooks/exhaustive-deps
  // A conversation answered wrong comes back later today as another one (`otherTalk`): its recordings are made meanwhile.
  useEffect(() => {
    if (!skill.shown || !conversation || skill.picked === conversation.answer || !api || quiet) return;
    const next = otherTalk(asked!);
    if (next) void recordTalk(repo, api, drill!.language, next);
  }, [key, skill.shown]); // eslint-disable-line react-hooks/exhaustive-deps
  // Quiet mode turned on: what's playing stops.
  useEffect(() => { if (quiet) stop(); }, [quiet, stop]);

  const mineNow = playing?.key === key ? playing : null;
  const fetching = useLasting(!!mineNow && mineNow.seconds === undefined);

  // The reply being corrected, and the box Type it opened.
  const [checking, setChecking] = useState<string>();
  const [typing, setTyping] = useState<string>();
  const [hearing, setHearing] = useState<string>();
  // Why a changed reply wasn't checked. It stays in its box, and the answer it was to replace stays Cancel's.
  const [problem, setProblem] = useState<{ key: string; text: string }>();
  const answered = (reply: TalkReply) => now.current.skill.replied(reply);
  /** Puts the answer being changed back as it was. */
  const keepReply = () => { Keyboard.dismiss(); stop(); setProblem(undefined); skill.keepReply(); };

  /** Listening: a choice picked (-1 for I don't know). The conversation stops, and its lines are shown. */
  const pick = (index: number) => {
    if (!conversation) return;
    stop();
    dropHeld();
    if (index === conversation.answer) haptic.right(); else haptic.wrong();
    skill.pick(index);
  };
  /** Shows the example answer without a reply. */
  const showExample = () => { stop(); dropHeld(); setTyping(undefined); answered({}); };

  return {
    /** The card's question, when it's one of these, and the asking of it: another card, or the same one come back, has another key. */
    asked,
    key,
    /** Answers the card without an answer, for Auto Advance. False when the card isn't one of these. */
    giveUp: (): boolean => {
      if (!asked || skill.shown) return false;
      if (skill.changing) keepReply(); else if (conversation) pick(-1); else showExample();
      return true;
    },
    /** Something on the card is playing, or about to. */
    sounding: !!mineNow,
    /** A reply is being said, typed or corrected: Auto Advance waits for it. */
    replying: !!key && (typing === key || checking === key || hearing === key || !!skill.changing),
    /** The microphone opened for a reply, or closed. */
    onHearing: (on: boolean) => setHearing(on ? key : undefined),
    /** Whether the card can be heard: not in Quiet mode. */
    audible: !quiet,
    /** One of the card's play buttons: whether it's playing or waiting on its recording, and what a tap does. */
    button: (which: Sound) => {
      const on = mineNow?.sound === which;
      return {
        playing: on && mineNow!.seconds !== undefined,
        loading: on && fetching,
        onPress: () => {
          haptic.tap();
          dropHeld();
          if (on) { stop(); return; }
          // A conversation stopped partway goes on from the line it stopped in.
          const from = which === 'all' && heardLines < spoken.length ? heardLines : 0;
          if (which === 'all' && !from) setHeard({ key, lines: 0 });
          void say(which, linesOf(which), { from });
        },
      };
    },
    /** How a line's bar stands while the words are hidden, and how long it takes to fill. */
    bar: (line: number): { state: 'waiting' | 'playing' | 'heard'; seconds: number } => {
      const on = mineNow?.sound === 'all' && mineNow.line === line && mineNow.seconds !== undefined;
      return { state: on ? 'playing' : line < heardLines ? 'heard' : 'waiting', seconds: on ? mineNow!.seconds! : 0 };
    },
    /** The sound waits for a tap: the deck's cards don't play by themselves, or the volume is being asked about. */
    waitsForTap: !quiet && !sound.playsAlone && !heardLines && !mineNow,
    pick,
    offline: offline || !api,
    /** The typing box is up. A changed answer's is there from the start, but not while it's being said again or checked. */
    typing: !!key && (typing === key || (!!skill.changing && hearing !== key && checking !== key)),
    openTyping: () => { stop(); setTyping(key); },
    closeTyping: () => setTyping(undefined),
    /** Change what I said: the answer given, while its words are being changed, and why the new ones weren't checked. */
    changing: skill.changing,
    problem: problem && problem.key === key ? problem.text : undefined,
    changeReply: () => { stop(); dropHeld(); setProblem(undefined); skill.changeReply(); hideAnswer(); },
    keepReply,
    /** The reply is on its way to be corrected. */
    checking: !!key && checking === key,
    /** Before the microphone opens. */
    quietDown: () => { stop(); dropHeld(); },
    showExample,
    /**
     * The reply given, said or typed: corrected by the server, or set beside the example when it can't be. One given in place of
     * another replaces it once it's corrected, and until then that one is still there to go back to. `aloud`: the words are the phone's.
     */
    send: async (text: string, aloud: boolean) => {
      const said = text.trim();
      const before = skill.changing;
      const unit = opener && COURSES[drill!.language]?.find((u) => u.id === asked!.unit);
      if (!said || !opener || !unit || !key || skill.shown || checking === key) return;
      stop();
      dropHeld();
      setTyping(undefined);
      setProblem(undefined);
      if (before && !aloud && sameReply(before, said)) { keepReply(); return; }
      const given = { spoken: aloud || !!before, wrote: aloud ? said : undefined };
      /** Why it wasn't checked, then what to do: compare it with the example, or for a changed one `again`. */
      const unchecked = (why: string, again: string) => {
        if (before) setProblem({ key, text: `${why} ${again}` });
        else answered({ said, ...given, problem: `${why} ${COMPARE}` });
      };
      if (!api) { unchecked("Your server is off, so your reply wasn't checked.", TURN_ON_SERVER); return; }
      if (offline) { unchecked(OFFLINE, ONCE_ONLINE); return; }
      if (said.length > MAX_REPLY) { unchecked(`Your reply wasn't checked, since it's longer than ${MAX_REPLY} characters.`, 'Make it shorter and try again.'); return; }
      setChecking(key);
      const still = () => now.current.key === key && !now.current.skill.shown;
      try {
        const check = await api.checkReply({
          language: drill!.language, unit: talkUnit(unit), who: opener.who, place: opener.place, gender: opener.gender, text: opener.text, english: opener.english,
          said, spoken: aloud, particle: drill!.language === 'th' ? await loadParticle() : undefined,
        });
        // Kept by the server whether or not the card is still showing.
        const { counts, takeOut } = mistakesAfter(before, check);
        if (counts) mistakesFound(api, drill!.language, [check.mistake]);
        if (takeOut) void sayNotAMistake(api, drill!.language, takeOut, true, 'The correction to your earlier answer is still in Mistakes. Tap Not a mistake on it there.');
        if (!still()) return;
        if (check.missed) haptic.wrong(); else haptic.right();
        answered({ said: check.said || said, ...given, check });
      } catch (e) {
        if (!still()) return;
        if (e instanceof OfflineError) {
          if (now.current.offline) unchecked(OFFLINE, ONCE_ONLINE); else unchecked("Your server can't be reached, so your reply wasn't checked.", 'Try again in a moment.');
        } else {
          const text = failureText(e, { what: "Couldn't check your reply.", next: before ? 'Try again.' : COMPARE });
          if (before) setProblem({ key, text }); else answered({ said, ...given, problem: e instanceof Refusal ? `${text} ${COMPARE}` : text });
        }
      } finally {
        setChecking((k) => (k === key ? undefined : k));
      }
    },
  };
}

const COMPARE = 'Compare it with this one.';
const OFFLINE = "You're offline, so your reply wasn't checked.";
const ONCE_ONLINE = "Try again once you're connected.";

export type SkillTalk = ReturnType<typeof useSkillTalk>;
