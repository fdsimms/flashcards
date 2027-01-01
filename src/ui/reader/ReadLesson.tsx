import { setAudioModeAsync, useAudioPlayerStatus } from 'expo-audio';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import { ApiError, type Api, type AudioLesson, type Word } from '../../reader/api';
import { glossesOf, glossKey } from '../../reader/cardGlosses';
import { atEnd, skipTo } from '../../reader/lessons';
import { scriptOf } from '../../reader/lessonScript';
import { CardSentence } from '../CardSentence';
import { haptic } from '../haptics';
import { useOutputWake } from '../useOutputWake';
import { useLasting } from '../useLasting';
import { Button, Divider, ErrorNote, Group, NavRow, PageTitle, Screen, SECTION_GAP, Text } from '../kit';
import { SheetScroll } from '../SheetScroll';
import { SHEET_PAD } from '../TableSheet';
import { space, type, useTheme } from '../theme';
import type { CardGlossing, SentenceGloss } from '../useCardGlosses';
import { lessonAudioMode } from '../useLessonTurns';
import { endListening } from '../listeningActivity';
import { useReaderPlayerHost } from '../useReaderPlayer';
import { useAudioQueue } from '../useAudioQueue';
import { seekExactly } from '../seekExactly';
import { LessonTranscript } from './LessonTranscript';
import { LessonControls } from './LessonControls';
import { LessonTurnPanel } from './LessonTurnPanel';
import { lessonMenu } from './LessonMenu';
import { steadyBuild, type SteadyCache } from '../../core/steady';
import { waitHint } from '../../reader/lessonWaits';
import { recordPlanItem } from '../../tools/planStorage';

/**
 * A lesson, playing (docs/read-and-listen/architecture.md, Audio lessons): on the table, play or pause, skip back
 * or forward 15 seconds to hear a phrase again, and drag to any place in it (LessonControls); on the sheet under it, what's
 * been said so far (LessonTranscript), and the phrases behind a row, hidden until asked
 * for so the lesson can be heard first. Start over, and Loop, which plays it again from the start
 * each time it ends (useLessonLoop; off each time the lesson opens, unless it's the one playing).
 * The lock screen shows the lesson's controls. It plays on
 * Read & Listen's shared player (useReaderPlayer): leaving while it plays carries it on in the tab
 * bar's mini-player, and opening it from there picks it up where it is. What you say
 * aloud isn't recorded or checked. With Wait for my answer on (the header's ⋯ menu here, or Settings, Audio lessons),
 * it stops at each place you speak and Play becomes Continue (useLessonWaits). Once the phrases show, each is words to tap for their meanings, as a
 * card's example sentence is (the server's glosses; a phrase it has no answer for stays plain text).
 */
export function ReadLesson({ api, lesson, onDeleted, onAddToDeck, onPlayWord, onAddWord }: {
  api: Api; lesson: AudioLesson; onDeleted: () => void;
  /** Opens Add to deck for the lesson's phrases; left out when the language has no deck. */
  onAddToDeck?: () => void;
} & Pick<CardGlossing, 'onPlayWord' | 'onAddWord'>) {
  const host = useReaderPlayerHost();
  const player = host.player;
  const wake = useOutputWake();
  // Where Up Next stopped this lesson, if it's the one there: Play starts from it.
  const queued = useAudioQueue().queue.now;
  const resumeAt = queued?.kind === 'lesson' && queued.lesson.id === lesson.id ? queued.resume ?? 0 : 0;
  const live = useAudioPlayerStatus(player);
  const [showPhrases, setShowPhrases] = useState(false);
  const [showTranscript, setShowTranscript] = useState(true);
  const script = scriptOf(lesson);
  const turns = host.turns;
  const [error, setError] = useState<string | null>(null);
  // Whatever the shared player carries on in the mini-player (Play all, or this lesson) keeps going
  // while a lesson is only open; the lesson takes the player over (stops that one, and has the lock
  // screen and background playback) once it plays, and gives it up on the way out only then, so
  // leaving a lesson never stops Play all with the phone locked. `owned` is whether the player is
  // this lesson's: until then the screen shows a lesson at its start, not what the player holds.
    const owned = useRef(false);
  const menuCache = useRef<SteadyCache<React.ReactNode>>({});
  const [mine, setMine] = useState(false);
  // Stopped at a pause for the learner's answer (Wait for my answer, useLessonWaits); read on the way
  // out, so a lesson left while it waits carries on in the mini-player rather than stopping.
  const waits = host.waits;
  const held = mine && waits.held;
  const heldNow = useRef(false);
  heldNow.current = held;
  // Each phrase's and line's words by `glossKey`, asked for once the phrases are opened.
  const [glossed, setGlossed] = useState<Map<string, Word[]>>(new Map());
  useEffect(() => {
    if (!showPhrases) return;
    const request = {
      language: lesson.language,
      sentences: [...lesson.phrases, ...lesson.dialogue].map((l) => ({ text: l.text, english: l.english })),
    };
    let current = true;
    api.glosses(request.language, request.sentences).then((answer) => {
      if (current && answer.ready) setGlossed(glossesOf(request, answer.sentences));
    }, () => undefined);
    return () => { current = false; };
  }, [api, lesson, showPhrases]);
  const glossFor = (text: string): SentenceGloss | null => {
    const words = glossed.get(glossKey(lesson.language, text));
    return words ? { api, onPlayWord, onAddWord, language: lesson.language, words, english: [...lesson.phrases, ...lesson.dialogue].find((l) => l.text === text)?.english } : null;
  };

  // A start in flight (`toggle`), so a Pause or leaving the screen while it waits calls it off.
  const starting = useRef({ seq: 0, pending: false });
  useEffect(() => {
    // Opened from the mini-player: this lesson is already on the player, and plays on.
    const resumed = host.resumeLesson(lesson.id);
    owned.current = resumed;
    setMine(resumed);
    if (!resumed) host.lessonLoop.clear(lesson.id);
    return () => {
      starting.current = { seq: starting.current.seq + 1, pending: false };
      if (!owned.current) return;
      owned.current = false;
      // Playing carries on in the mini-player; a paused or finished lesson stops, as the reader's does,
      // and Up Next keeps where it stopped if it's the lesson there.
      if (player.playing || heldNow.current) host.handOffLesson(lesson);
      else host.putDown({ kind: 'lesson', id: lesson.id, seconds: Math.max(0, player.currentTime) });
    };
  }, [lesson.id]); // eslint-disable-line react-hooks/exhaustive-deps -- the host and its player are stable; the lesson is what changes

  const looping = host.lessonLoop.isOn(lesson.id);

  const takeOver = async () => {
    if (owned.current) return;
    owned.current = true;
    setMine(true);
    host.claim();
    host.watchLesson(lesson, api);
    player.replace(api.lessonAudio(lesson.id));
    // Play all leaves the player at its line's speed.
    player.setPlaybackRate(1, 'high');
    // Background playback is on once a lesson plays, so it goes on with the screen locked, and recording
    // too while a microphone setting needs it. The player host turns both off when the lesson stops.
    await setAudioModeAsync(lessonAudioMode(turns.wantsRecording())).catch(() => undefined);
    player.setActiveForLockScreen(true, { title: lesson.title, artist: 'Franki', albumTitle: 'Audio lessons' });
    // A text's Live Activity goes: a lesson has only iOS's own Now Playing card.
    endListening();
    if (resumeAt > 0) {
      await seekExactly(player, resumeAt).catch(() => undefined);
      waits.moved();
    }
  };

  // Asked to play, and not heard yet: the lesson is streamed from the server.
  const [awaitingSound, setAwaitingSound] = useState(false);
  useEffect(() => { if (awaitingSound && mine && (live.playing || live.error)) setAwaitingSound(false); }, [awaitingSound, mine, live.playing, live.error]);
  const loading = useLasting(awaitingSound);

  const status = mine ? live : { playing: false, currentTime: 0, duration: 0 };
  // Played to its end here: noted as heard, as the mini-player and Up Next note it (`logPlayed`), so a
  // later lesson can ask for its phrases. Once per opening, so Loop's passes don't send it again.
  const heardSent = useRef<number | null>(null);
  useEffect(() => {
    if (!mine || !live.didJustFinish || heardSent.current === lesson.id) return;
    heardSent.current = lesson.id;
    api.lessonHeard(lesson.id).catch(() => undefined);
    // Today's plan's Listen item (src/tools/plan.ts).
    recordPlanItem('listen', lesson.language);
  }, [mine, live.didJustFinish, lesson.id]); // eslint-disable-line react-hooks/exhaustive-deps -- `api` is the reader's, stable
  const duration = status.duration > 0 ? status.duration : lesson.duration_ms / 1000;

  const toggle = async () => {
    haptic.tap();
    if (held) {
      waits.goOn();
      return;
    }
    // A tap while a start is still waking the output, or its audio hasn't arrived, counts as Pause: the start is called off.
    if ((mine && status.playing) || starting.current.pending || awaitingSound) {
      starting.current = { seq: starting.current.seq + 1, pending: false };
      setAwaitingSound(false);
      player.pause();
      return;
    }
    const seq = starting.current.seq + 1;
    starting.current = { seq, pending: true };
    setAwaitingSound(true);
    try {
      await takeOver();
      if (atEnd(status.currentTime, status.duration)) await player.seekTo(0);
      // Bluetooth headphones that have been quiet lose the start of the next sound (useOutputWake).
      await wake();
      // Paused again or left while waking: the host has already put the lesson down, so nothing starts.
      if (starting.current.seq !== seq) return;
      player.play();
    } catch (e) {
      if (starting.current.seq === seq) setAwaitingSound(false);
      throw e;
    } finally {
      if (starting.current.seq === seq) starting.current = { seq, pending: false };
    }
  };
  const skip = (by: number) => {
    haptic.tap();
    if (!owned.current) return;
    waits.moved();
    player.seekTo(skipTo(status.currentTime, by, status.duration)).catch(() => undefined);
  };

  const startOver = async () => {
    haptic.tap();
    setAwaitingSound(true);
    try {
      await takeOver();
      host.lessonLoop.startOver();
    } catch (e) {
      setAwaitingSound(false);
      throw e;
    }
  };
  const toggleLoop = () => {
    haptic.select();
    host.lessonLoop.toggle(lesson.id);
  };

  const confirmDelete = () => {
    Alert.alert('Delete this lesson?', `"${lesson.title}" will be deleted from your server and this iPhone. This can't be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.deleteLesson(lesson.id);
            // A deleted lesson isn't carried on in the mini-player.
            if (owned.current) { owned.current = false; setMine(false); host.stop(); }
            onDeleted();
          } catch (e) {
            setError(e instanceof ApiError ? e.message : "Couldn't delete the lesson. Try again.");
          }
        },
      },
    ]);
  };

    // Re-rendered as the lesson plays, so the header is built once per change in what it shows.
  const menu = steadyBuild(menuCache.current, {
    wait: { on: waits.on, hint: waitHint(lesson), toggle: () => waits.setOn(!waits.on) },
    listen: waits.on ? { on: turns.listen, toggle: () => turns.setListen(!turns.listen) } : undefined,
    playBack: {
      on: turns.playBack,
      hint: scriptOf(lesson) !== null ? 'After each answer, then the lesson goes on' : 'This lesson was made before transcripts were kept, so it has no answers to play back.',
      toggle: () => turns.setPlayBack(!turns.playBack),
    },
    remove: confirmDelete,
  }, lessonMenu);

  return (
    <Screen toolbar={menu}>
      <SheetScroll
        gap={SECTION_GAP}
        top={(
          <View style={{ gap: space.l, paddingHorizontal: SHEET_PAD - space.l }}>
            <PageTitle>{lesson.title}</PageTitle>
            <LessonControls
              player={player}
              mine={mine}
              playing={status.playing}
              loading={loading}
              seconds={status.currentTime}
              duration={duration}
              held={held}
              looping={looping}
              turnHint={turns.recording && turns.listen ? 'Say it.' : 'Say it, then tap Continue.'}
              onToggle={toggle}
              onSkip={skip}
              onSeek={waits.moved}
              onStartOver={startOver}
              onLoop={toggleLoop}
            />
            {mine ? <LessonTurnPanel turns={turns} held={held} /> : null}
            {error ? <ErrorNote message={error} /> : null}
          </View>
        )}
      >
        {mine && onAddToDeck && atEnd(status.currentTime, status.duration) ? (
          <Button label="Add these phrases to your deck" onPress={onAddToDeck} />
        ) : null}

        <LessonTranscript entries={script} seconds={status.currentTime} language={lesson.language} shown={showTranscript} onShown={setShowTranscript} onSeek={(ms) => {
          if (!owned.current) return;
          waits.moved();
          seekExactly(player, ms / 1000).catch(() => undefined);
        }} />

        <Group>
          {onAddToDeck ? <NavRow first icon={{ name: 'plus' }} label="Add phrases to your deck" detail="Each opens in the note editor" onPress={onAddToDeck} /> : null}
          <NavRow
            first={!onAddToDeck}
            icon={{ name: 'list.bullet' }}
            label={showPhrases ? 'Hide the phrases' : 'Show the phrases'}
            detail={`${lesson.phrases.length} phrases and the conversation`}
            onPress={() => setShowPhrases((v) => !v)}
          />
        </Group>

        {showPhrases ? (
          <>
            <Group>
              {lesson.phrases.map((p, i) => (
                <PhraseRow key={`${p.text}-${i}`} first={i === 0} text={p.text} english={p.english} gloss={glossFor(p.text)} />
              ))}
            </Group>
            <Group>
              {lesson.dialogue.map((l, i) => (
                <PhraseRow key={`${l.text}-${i}`} first={i === 0} text={l.text} english={l.english} speaker={l.speaker} gloss={glossFor(l.text)} />
              ))}
            </Group>
          </>
        ) : null}
      </SheetScroll>
    </Screen>
  );
}

function PhraseRow({ text, english, speaker, first, gloss }: { text: string; english: string; speaker?: 'A' | 'B'; first?: boolean; gloss: SentenceGloss | null }) {
  const c = useTheme();
  const look = { ...type.body, color: c.text };
  return (
    <View style={{ paddingVertical: space.m, paddingHorizontal: space.l, gap: space.xs }}>
      {first ? null : <Divider inset={space.l} />}
      {gloss ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
          {speaker ? <Text style={[look, { paddingBottom: 5 }]}>{`${speaker}: `}</Text> : null}
          <View style={{ flex: 1 }}><CardSentence gloss={gloss} style={look} /></View>
        </View>
      ) : <Text style={look}>{speaker ? `${speaker}: ${text}` : text}</Text>}
      <Text style={{ ...type.footnote, color: c.textSecondary }}>{english}</Text>
    </View>
  );
}
