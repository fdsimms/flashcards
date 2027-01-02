import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Alert, AppState, LayoutAnimation, Linking, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { steadyBuild, type SteadyCache } from '../../core/steady';
import { nextRepeat } from '../../reader/audioQueue';
import { useReduceMotion } from '../motion';
import { useSleepTimer } from './PlayerExtras';
import { watchToolbar } from './watchToolbar';
import { showActionSheet } from '../actionSheet';
import { failureText } from '../../core/failure';
import { type Api, type GlossLanguage, type ReaderText, type Word } from '../../reader/api';
import { heardIn } from '../../reader/heardLine';
import { markKey } from '../../reader/heardWords';
import { locate, phraseRange, phrasePart, phraseText, type PhrasePick } from '../../reader/phrase';
import { textPhrase } from '../../reader/phraseSource';
import { phraseHeard } from '../../reader/textParts';
import { readFont, scaledFontSize } from '../../reader/fonts';
import { glossInfo, spokenLanguage } from '../../reader/languages';
import { prefs, savePrefs } from '../../reader/storage';
import { shadowTick } from '../../reader/shadow';
import { lineAt, loopBack, videoLength, youtubeLink } from '../../reader/video';
import { type MediaRate, PODCAST_RATES, VIDEO_RATES } from '../../reader/playbackRate';
import { ROMANIZED, searchTranscript } from '../../reader/transcriptSearch';
import { saidAs } from '../../reader/wordAudio';
import { besideNumber } from '../../reader/wordLayout';
import { useApp } from '../AppContext';
import { haptic } from '../haptics';
import { Button, ErrorNote, Field, Help, Loading, Screen, Text } from '../kit';
import { OnPaper } from '../look';
import { sheetFooter } from '../SheetScroll';
import { LookContext, readable, space, type, usePaper } from '../theme';
import { useConnectionProblem } from '../connection';
import { GlossPopover, type Tapped } from './GlossPopover';
import { TranscribingAgain } from './TranscribingAgain';
import { TranslatingAgain } from './TranslatingAgain';
import { PhraseExplanation, type PhraseAnchor, type PhraseMining } from './ReaderPhrase';
import { usePhraseDrag } from './usePhraseDrag';
import { WordView, type ReadTextStyle } from './ReadWord';
import { useReadingFont } from './useReadingFont';
import { useHeaderInset } from '../useHeaderInset';
import { useReaderPlayerHost } from '../useReaderPlayer';
import { EpisodePane } from './EpisodePane';
import { useKeepVideoPlace, useVideoStart } from './useVideoPlace';
import { useFollowPlayer } from './useFollowPlayer';
import { watchedEpisode } from '../../reader/episodePlaces';
import { useAudioQueue } from '../useAudioQueue';
import { useWatchPlaylist } from './useWatchPlaylist';
import { WatchPlaylistBar } from './WatchPlaylistBar';
import type { QueueItem } from '../../reader/watchPlaylist';
import { useHeardTime } from '../useHeardTime';
import { useReadingTime } from './useReadingTime';
import { WatchControls } from './WatchControls';
import { WatchHidden } from './WatchHidden';
import { WatchLine } from './WatchLine';
import { WatchPage } from './WatchPage';
import { WatchWords } from './WatchWords';
import { WatchBarSkeleton, WatchSkeleton } from './WatchSkeleton';
import { isEpisodeText, textFor } from './episodeTextStore';
import { ShadowPanel } from './ShadowPanel';
import { useShadowing } from './useShadowing';
import { useTheater } from './useTheater';
import { useTranscribeAgain } from './useTranscribeAgain';
import { VideoPane, VideoPaneBlank, type Media } from './VideoPane';
import { WATCH_PLAY_CLEARANCE, WatchPlayButton } from './WatchPlayButton';
import { JUMP_CLEARANCE, ReaderJumpToLine } from './ReaderJumpToLine';
import { useWatchScroll } from './useWatchScroll';
import { WatchTheater } from './WatchTheater';
import { HeardWordNote } from './HeardWordNote';
import { HeardWordsCard } from './HeardWordsCard';
import { HeardWordsSheet } from './HeardWordsSheet';
import { useHeardWords } from './useHeardWords';
import { recordExtraRead } from '../../tools/extrasStorage';
import { recordPlanItem } from '../../tools/planStorage';
import { setVideoWatched } from './useWatchedVideos';

/**
 * Watch (docs/read-and-listen/architecture.md, "Videos" and "Podcasts"): a text made from a YouTube
 * video's subtitles or a podcast episode's transcript, read under it as it plays (server/reader
 * video.py, podcast.py). The video plays in YouTube's own embedded player (VideoPane), the episode
 * from its show's site on the tab bar's player (EpisodePane), with Up Next's controls; a video stops whatever Up Next was playing. The line being said is
 * shaded and kept in view (not while Search is on, which shows only the lines holding what was typed, highlighted: src/reader/transcriptSearch.ts), a tap on a line's time jumps there, each line's own play button plays just that line, a floating button pauses and plays the video (a podcast has its player under the lines, EpisodePane), Loop line plays it again and again,
 * the speed button's menu slows or speeds it (SpeedMenu), and Hide text keeps the lines out of sight to listen first, and English (off until tapped) shows each line's translation. Shadow plays
 * each line once and stops for you to say it back (useShadowing, ShadowPanel). A word's tap
 * opens its gloss, with Add to deck as the reader has it, and holding a word and dragging to the last
 * word of a phrase has Claude explain it, with questions, as in the reader (usePhraseDrag, PhraseExplanation). Finished logs it as read, as the reader
 * does, which takes it off the shelf. Theater turns the phone to landscape with the video filling it and
 * Franki's own subtitles and controls over it (WatchTheater, useTheater). Nothing here grades a card.
 */
export function ReadWatch({ api, textId, at, list, autoplay = false, onSwitch, onFollow, onOpenList, onPlayWord, miningFor, onDone }: {
  api: Api;
  textId: number;
  /** The playlist or channel list it was opened from, for the playlist bar (WatchPlaylistBar). */
  list?: string;
  /** Starts the video at once: the next one of a list. */
  autoplay?: boolean;
  /** Switches to another video of the list, with its text or without. */
  onSwitch: (item: QueueItem, autoplay: boolean) => void;
  /** The player moved on from this episode: to another's text, or (null) to something with none. */
  onFollow: (textId: number | null) => void;
  onOpenList: () => void;
  /** Where an episode starts, in seconds (a show's page), else where it stopped; where a video starts (its lines were ready while it played). */
  at?: number;
  onPlayWord: (word: string, language: GlossLanguage, say?: string) => void;
  /** Add to deck, asked with the text's own language; undefined without a deck for it (useMiningFor). */
  miningFor?: (language: GlossLanguage) => PhraseMining | undefined;
  onDone: () => void;
}) {
  const paper = usePaper();
  const { reader } = useApp();
  const [text, setText] = useState<ReaderText | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [line, setLine] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [looping, setLooping] = useState<number | null>(null);
  const [rate, setRate] = useState<MediaRate>(prefs().watchRate);
  const [hidden, setHidden] = useState(false);
  const [english, setEnglish] = useState(false);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const header = useHeaderInset();
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [tapped, setTapped] = useState<Tapped | null>(null);
  const [finishing, setFinishing] = useState(false);
  // Finished with words started lately in it: the sheet listing them is up, and Watch closes when it does.
  const [cameUp, setCameUp] = useState(false);
  // A phrase being selected or selected, explained beside it (it can run over several lines); the popup opens with its question field ready after a gloss's Ask Claude.
  const [phrase, setPhrase] = useState<PhrasePick | null>(null);
  const [askOnOpen, setAskOnOpen] = useState(false);
  useEffect(() => { if (!phrase) setAskOnOpen(false); }, [phrase]);
  const [phraseAnchor, setPhraseAnchor] = useState<PhraseAnchor | null>(null);
  const phraseNow = useRef<PhrasePick | null>(null);
  phraseNow.current = phrase;
  const problem = useConnectionProblem();
  // Theater mode: the video fills the landscape screen with its own subtitles and controls (WatchTheater).
  const theater = useTheater();
  const theaterOn = useRef(false);
  theaterOn.current = theater.on;
  const [position, setPosition] = useState({ ms: 0, durationMs: 0 });
  const durationMs = useRef(0);
  // A word tapped while theater is playing pauses the video, and closing its pop-up plays it again.
  const resumeAfterGloss = useRef(false);
  const media = useRef<Media | null>(null);
  const bind = useCallback((m: Media) => { media.current = m; }, []);
  // An episode's player is small once the lines are dragged (EpisodePane). The lines following the audio don't count.
  const [smallPlayer, setSmallPlayer] = useState(false);
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const router = useRouter();
  const sleepTimer = useSleepTimer();
  const toolbarCache = useRef<SteadyCache<React.ReactNode>>({});
  // The one line a line's own play button is playing: it stops at that line's end (src/reader/shadow.ts, shadowTick).
  const [once, setOnce] = useState<number | null>(null);
  const onceNow = useRef<{ line: number; begun: boolean } | null>(null);
  const looped = useRef<number | null>(null);
  looped.current = looping;
  const glossed = useRef(new Set<string>());
  // The time it plays is listening, counted here for a video and by Up Next for an episode (useAudioQueue); the rest of it on screen is reading.
  const readingSeconds = useReadingTime(playing);
  useHeardTime(api, text?.video ? { language: text.language, kind: 'video' } : null, playing);
  const readingFont = useReadingFont(text?.language ?? 'th');
  // A prepared episode plays on the tab bar's player (EpisodePane). One from a server too old to say
  // which episode it is goes by its audio's address.
  const episode = useMemo(() => {
    const p = text?.podcast;
    if (!text || !p) return null;
    return watchedEpisode(text) ?? watchedEpisode({ ...text, podcast: { ...p, feed: p.audio, guid: `text:${text.id}` } });
  }, [text?.id]); // eslint-disable-line react-hooks/exhaustive-deps -- the same text read again is the same episode
  const queue = useAudioQueue();
  // A video has its own player, so Up Next's stops: two sounds would talk over each other.
  const host = useReaderPlayerHost();
  useEffect(() => { if (text?.video) host.claim(); }, [text?.video?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // Hide text stays as it was left for episodes.
  useEffect(() => { if (text?.podcast) setHidden(prefs().episodeTextHidden); }, [text?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggleHidden = () => {
    if (text?.podcast) savePrefs({ episodeTextHidden: !hidden });
    setHidden(!hidden);
  };

  const load = useCallback(async () => {
    setError(null);
    try {
      setText(await api.text(textId));
    } catch (e) {
      setError(failureText(e, { what: "Couldn't open the text.", next: 'Try again.' }));
    }
  }, [api, textId]);
  useEffect(() => { void load(); }, [load]);

  // While the server transcribes or translates it again, ask how far it has got every few seconds, and show the
  // new lines and English once they're in (the text read then has neither `transcribing_again` nor `retranslating`).
  const transcribing = useTranscribeAgain({ api, text, setText });
  const beingRedone = !!text?.transcribing_again || !!text?.retranslating;
  useEffect(() => {
    if (!beingRedone) return;
    const timer = setInterval(() => {
      api.text(textId).then(setText, () => undefined);
    }, 3000);
    return () => clearInterval(timer);
  }, [api, textId, beingRedone]);

  const times = text?.video?.times ?? text?.podcast?.times ?? [];
  const timesNow = useRef(times);
  timesNow.current = times;

  const shadow = useShadowing({ api, text, media, current: line });
  // Heard in the wild: the words started lately that come up here, underlined, listed above the lines and after Finished.
  const heard = useHeardWords(text);
  const shadowNow = useRef(shadow);
  shadowNow.current = shadow;

  // Where the video is is kept as it plays, for the mini player's way back to it (useKeepVideoPlace).
  const begin = useVideoStart(text?.video?.id, at);
  const keepTime = useKeepVideoPlace(text?.video ? { id: text.video.id, textId: text.id, title: text.title, channel: text.video.channel, language: text.language, list: list ?? null } : null);

  // The player's time: a shadowed line stops at its end, a looped line goes back to its start, and
  // otherwise the line it's in is shaded.
  const playlistTime = useRef<(ms: number, length?: number) => void>(() => undefined);
  const onTime = useCallback((ms: number, length?: number) => {
    if (length) durationMs.current = length;
    keepTime(ms, length);
    playlistTime.current(ms, length);
    if (theaterOn.current) setPosition({ ms, durationMs: durationMs.current });
    shadowNow.current.onTime(ms);
    const one = onceNow.current;
    if (one) {
      const tick = shadowTick(timesNow.current, one.line, one.begun, ms);
      one.begun = tick.begun;
      if (tick.done) { onceNow.current = null; setOnce(null); media.current?.pause(); return; }
    }
    const loop = looped.current;
    if (loop !== null) {
      const back = loopBack(timesNow.current, loop, ms);
      if (back !== null) { media.current?.seek(back); return; }
    }
    // A looped line stays the shaded one: the player runs a moment past its end before it's sent back,
    // and by then the next line has begun.
    const now = loop !== null ? loop : lineAt(timesNow.current, ms);
    setLine((prev) => (prev === now ? prev : now));
  }, [keepTime]);

  const scroll = useWatchScroll({ line, english, hidden, covered: searching || theater.on, still: () => !!phraseNow.current });
  const toggleEnglish = () => { scroll.hold(); setEnglish((e) => !e); };
  // Shadow's own buttons pick its lines.
  useEffect(() => { if (shadow.line >= 0) scroll.resume(); }, [shadow.line]); // eslint-disable-line react-hooks/exhaustive-deps
  /** How far the player is into a line that starts at `start`. */
  const lineMs = (start: number) => { const ms = media.current?.at?.() ?? null; return ms === null ? null : ms - start; };

  const chooseRate = (r: MediaRate) => { setRate(r); savePrefs({ watchRate: r }); };
  const stopOnce = () => { onceNow.current = null; setOnce(null); };
  // A line's own play button: plays that line once and stops at its end; tapped again while it plays, pauses.
  const playOnce = (i: number) => {
    haptic.select();
    const t = times[i];
    if (!t) return;
    if (once === i && playing) { stopOnce(); media.current?.pause(); return; }
    setLooping(null);
    onceNow.current = { line: i, begun: false };
    setOnce(i);
    scroll.resume();
    media.current?.seek(t[0] / 1000);
    media.current?.play();
  };
  const togglePlaying = () => {
    stopOnce();
    if (playing) media.current?.pause(); else media.current?.play();
  };
  const toggleLoop = () => {
    stopOnce();
    setLooping((l) => (l === null && line >= 0 ? line : null));
  };
  const jump = (i: number) => {
    haptic.select();
    stopOnce();
    if (shadow.on) { shadow.playLine(i); return; }
    setLooping((l) => (l === null ? null : i));
    const t = times[i];
    if (!t) return;
    scroll.resume();
    media.current?.seek(t[0] / 1000);
    media.current?.play();
  };

  // Listening isn't reading (the owner's choice, 31 December 2026): a video or an episode played to its end
  // checks off Today's plan's Watch item and is never logged as read. Only Finished does that.
  const playedThrough = () => {
    const spoken = text && spokenLanguage(text.language);
    if (spoken) recordPlanItem('watch', spoken);
  };
  // Logged once.
  const logged = useRef(false);
  const logFinished = async () => {
    if (!text || logged.current) return;
    logged.current = true;
    try {
      await api.logReading(text.id, {
        finished: true,
        words_glossed: [...glossed.current],
        words_flagged: [],
        audio_speed: text.podcast ? queue.podcastRate : rate,
        listen_only: false,
        seconds: readingSeconds(),
      });
    } catch (e) {
      logged.current = false;
      throw e;
    }
    // Today's plan's Watch and Read items: a video or an episode marked Finished counts as a text read.
    const read = spokenLanguage(text.language);
    if (read) recordExtraRead(read);
  };
  const playlist = useWatchPlaylist({ api, videoId: text?.video?.id, language: text?.language, list, onSwitch, finished: () => { if (text?.video) setVideoWatched(text.video.id, true); playedThrough(); } });
  playlistTime.current = playlist.onTime;
  useFollowPlayer(episode, onFollow, playedThrough);

  const finish = async () => {
    if (!text || finishing) return;
    setFinishing(true);
    try {
      await logFinished();
      haptic.success();
      if (heard.words.length) setCameUp(true); else onDone();
    } catch (e) {
      setError(failureText(e, { what: "Couldn't mark it as finished.", next: 'Try again.' }));
      setFinishing(false);
    }
  };

  const [askingAgain, setAskingAgain] = useState(false);
  const translateAgain = async () => {
    if (!text || askingAgain) return;
    setAskingAgain(true);
    try {
      await api.translateAgain(text.id);
      // Reading it again picks up `retranslating`, which starts the progress bar and its polling.
      setText(await api.text(text.id));
    } catch (e) {
      Alert.alert("Couldn't translate again", failureText(e, { next: 'Try again.' }));
    } finally {
      setAskingAgain(false);
    }
  };

  // Holding a word and dragging to the last word of a phrase; held without dragging, it's a tap (tap, below).
  const tapRef = useRef<(word: Word, x: number, y: number) => void>(() => undefined);
  const phraseDrag = usePhraseDrag({ lines: text?.lines ?? null, setPhrase, onHeld: (word, x, y) => tapRef.current(word, x, y) });

  // The popups are Modals: one closed while the app is in the background can stay on screen as an invisible layer that takes every tap, so they close on the way out.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') return;
      setTapped(null);
      setPhrase(null);
    });
    return () => sub.remove();
  }, []);
  // Hiding the text takes the lines the phrase is in off the screen.
  useEffect(() => { if (hidden || theater.on) setPhrase(null); }, [hidden, theater.on]);

  // Where the finished phrase is on screen, for its popup to open beside: measured once it is complete and no longer dragged.
  const phraseKey = phrase ? `${phrase.start.line}:${phrase.start.index}:${phrase.end.line}:${phrase.end.index}` : null;
  useEffect(() => {
    setPhraseAnchor(null);
    const range = phrase && text && !phraseDrag.dragging ? phraseRange(phrase) : null;
    if (!phrase || !text || !range) return;
    const first = text.lines[range.from.line]?.words[range.from.index];
    const last = text.lines[range.to.line]?.words[range.to.index];
    if (!first || !last) return;
    let current = true;
    Promise.all([phraseDrag.measureWord(first), phraseDrag.measureWord(last)]).then(([a, b]) => {
      if (current && a && b) setPhraseAnchor({ top: a.y, bottom: b.y + b.height });
    });
    return () => { current = false; };
    // Only when the phrase or the drag changes: the text sits still under the popup.
  }, [phraseKey, phraseDrag.dragging]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!text && error) {
    return (
      <Screen title="Watch" largeTitle={false}>
        {/* Not in a ScrollView: its automatic header inset pushes the content down, so the note sat below the middle. */}
        <Loading error={error} onRetry={() => load()} />
      </Screen>
    );
  }
  if (!text) {
    const on = queue.queue.now;
    const opening = on?.kind === 'episode' && textFor(on) === textId ? on : null;
    // A video's lines have its player over them, an episode's have its under them. One opened from a list is a video.
    const isVideo = !!list || !(opening || isEpisodeText(textId));
    const under = list ? <WatchBarSkeleton /> : null;
    return (
      <Screen title={opening?.title ?? 'Watch'} largeTitle={false} {...sheetFooter(paper, under)}>
        <View ref={header.ref} onLayout={header.onLayout} style={{ flex: 1, ...header.hold, paddingTop: header.top }}>
          <WatchSkeleton video={isVideo} listed={!!list} episode={opening} language={opening?.language ?? reader.settings?.language ?? 'th'} rate={isVideo ? rate : queue.podcastRate} />
        </View>
      </Screen>
    );
  }
  const video = text.video;
  const language = text.language;
  const info = glossInfo(language);
  const fontSize = scaledFontSize(info.fontSize, prefs().textSize);
  // Search on: only the lines holding the query, each still known by its place in the whole text so a tap plays from the right time.
  const matches = searching && query.trim() ? searchTranscript(text.lines, query, language) : null;
  const shown = matches?.map((m) => m.line) ?? text.lines.map((_, i) => i);
  const found = new Map(matches?.map((m) => [m.line, m]));
  const searchHint = ROMANIZED.includes(language) ? `${info.name}, romanization or English` : language === 'ja' ? `${info.name}, romaji or English` : `${info.name} or English`;
  const textStyle: ReadTextStyle = { fontSize, lineHeight: fontSize * info.lineHeight, font: readFont(language, readingFont) };
  const tap = (word: Word, x: number, y: number) => {
    glossed.current.add(word.text);
    if (theater.on && playing) { media.current?.pause(); resumeAfterGloss.current = true; }
    setTapped({ word, x, y });
  };
  tapRef.current = tap;
  const closeGloss = () => {
    setTapped(null);
    if (resumeAfterGloss.current) { resumeAfterGloss.current = false; media.current?.play(); }
  };
  const tappedLine = tapped ? text.lines.find((l) => l.words.includes(tapped.word)) : undefined;
  const isHeard = (i: number, word: Word) => heard.marked.has(markKey(i, text.lines[i]?.words.indexOf(word) ?? -1));
  // The tapped word's Heard in the wild lines, when it's one of them.
  const tappedAt = tapped ? locate(text.lines, tapped.word) : null;
  const tappedNote = tappedAt ? heard.noteAt.get(markKey(tappedAt.line, tappedAt.index)) : undefined;
  const tappedHeard = tappedNote ? heard.words.find((w) => w.noteId === tappedNote) : undefined;
  const mining = miningFor?.(language);
  const canAdd = tapped && mining && !tapped.word.deck && tapped.word.status !== 'name';
  const phraseSpan = phrase ? phraseRange(phrase) : null;
  const resizePlayer = (small: boolean) => {
    if (!reduceMotion) LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setSmallPlayer(small);
  };
  const controls = (
    <WatchControls
      rate={episode ? queue.podcastRate : rate}
      rates={episode ? PODCAST_RATES : VIDEO_RATES}
      onRate={episode ? queue.setPodcastRate : chooseRate}
      looping={looping !== null}
      loopDisabled={shadow.on || (looping === null && line < 0)}
      onLoop={toggleLoop}
      shadowOn={shadow.on}
      shadowDisabled={!times.length}
      onShadow={() => { stopOnce(); setLooping(null); shadow.toggle(); }}
      searching={searching}
      onSearch={() => { setSearching((on) => !on); setQuery(''); }}
      hidden={hidden}
      onHidden={toggleHidden}
      english={english}
      onEnglish={toggleEnglish}
      onTheater={video ? theater.enter : undefined}
      theaterDisabled={!!playerError}
    />
  );

  // Finished is at the end of the lines (the owner's choice, 30 December 2026, over pinned under them), so they get its room.
  const finishedButton = (
    <View style={{ gap: space.s, paddingTop: space.l }}>
      {error ? <ErrorNote message={error} /> : null}
      <Button label="Finished" variant="secondary" onPress={() => void finish()} busy={finishing} />
    </View>
  );
  // Only a video from a list has anything under it. The footer is there from the start for one, shown or not: adding it
  // later would rebuild the screen around the player.
  const under = list ? <View>{playlist.bar ? <WatchPlaylistBar title={playlist.bar.title} position={playlist.bar.position} onOpen={onOpenList} onSwitch={playlist.switchTo} /> : null}</View> : null;
  // The screen's bottom edge, which the lines clear themselves where there's no bar under them.
  const bottomInset = playlist.bar ? 0 : insets.bottom;
  // Its progress bar comes up as it's asked for, before the server has a line to count.
  const again = text.retranslating ?? (askingAgain ? { done: 0, total: text.lines.length } : null);
  // What's on the page over the lines, which then start under it instead of under the page's rounded top.
  const overLines = !!playerError || (searching && !hidden) || !!again || transcribing.busy || (shadow.on && shadow.line >= 0);

  const toolbar = steadyBuild(toolbarCache.current, {
    episode: episode ? {
      show: episode.show,
      onShow: () => router.push({ pathname: '/show', params: { feed: episode.feed, language: episode.language } }),
      sleepLabel: sleepTimer.sleep ? `Sleep timer: ${sleepTimer.label}` : 'Sleep timer',
      sleeping: sleepTimer.sleep !== null,
      onSleep: sleepTimer.choose,
      repeat: queue.queue.repeat,
      onRepeat: () => { haptic.tap(); queue.setRepeat(nextRepeat(queue.queue.repeat)); },
      onUpNext: () => router.push('/up-next'),
    } : null,
    onTranslateAgain: () => void translateAgain(),
    onTranscribeAgain: transcribing.ask,
  }, watchToolbar);

  return (
    <Screen
      title={text.title}
      largeTitle={false}
      toolbar={toolbar}
      hideHeader={theater.on}
      titleDetail={text.podcast?.show}
      lockGesture={theater.on}
      // On the same paper as the lines. Hidden in theater mode rather than left out: the screen's layout, and the player in it, stay as they are through the turn.
      {...sheetFooter(paper, under, theater.on || !playlist.bar ? { display: 'none' } : undefined)}
    >
      <StatusBar hidden={theater.on} />
      <View ref={header.ref} onLayout={header.onLayout} style={{ flex: 1, ...header.hold, paddingTop: theater.on ? 0 : header.top }}>
      {video ? (begin.ready ? <VideoPane id={video.id} rate={rate} autoplay={autoplay} start={begin.start} fill={theater.on} bind={bind} onTime={onTime} onPlaying={setPlaying} onEnded={playlist.onEnded} onError={setPlayerError} /> : <VideoPaneBlank fill={theater.on} />) : null}
      <View style={{ flex: 1, display: theater.on ? 'none' : 'flex' }}>
        {video ? <View style={{ ...readable, padding: space.m }}>{controls}</View> : null}
        <WatchPage sheet={!!video}>
        <View style={{ ...readable, flex: 1, paddingTop: overLines ? space.l : 0 }}>
        {playerError && video ? (
          <View style={{ paddingHorizontal: space.l, gap: space.s }}>
            <ErrorNote message={playerError} />
            <Button label="Open in YouTube" variant="secondary" onPress={() => void Linking.openURL(youtubeLink(video.id))} />
          </View>
        ) : null}
        {searching && !hidden ? (
          <View style={{ paddingHorizontal: space.l, paddingBottom: space.s, gap: space.xs }}>
            <Field label="Search the transcript" value={query} onChangeText={setQuery} placeholder={searchHint} autoCapitalize="none" autoCorrect={false} autoFocus returnKeyType="search" clearButtonMode="while-editing" keyboardLanguage={info.speech} />
            {matches ? <Help>{matches.length === 0 ? 'No line has that.' : matches.length === 1 ? '1 line' : `${matches.length} lines`}</Help> : null}
          </View>
        ) : null}
        {transcribing.busy ? <TranscribingAgain /> : again ? <TranslatingAgain {...again} /> : null}
        <ShadowPanel shadow={shadow} count={text.lines.length} video={!!video} />
        {hidden ? (
          <WatchHidden title={text.title} episode={episode}>{finishedButton}</WatchHidden>
        ) : (
          <ScrollView {...scroll.scrollProps} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" scrollEnabled={!phraseDrag.dragging} onScrollBeginDrag={() => { scroll.scrollProps.onScrollBeginDrag(); if (episode && !smallPlayer) resizePlayer(true); }} contentContainerStyle={{ paddingHorizontal: space.m, paddingTop: overLines ? 0 : space.l, paddingBottom: video ? bottomInset + (shadow.on ? JUMP_CLEARANCE : space.xl + WATCH_PLAY_CLEARANCE) : JUMP_CLEARANCE, gap: space.xs }}>
            {matches ? null : <HeardWordsCard words={heard.words} video={!!video} times={times} onJump={jump} />}
            {video?.generated ? <Text style={{ ...type.footnote, color: paper.textSecondary, paddingHorizontal: space.s, paddingBottom: space.xs }}>Automatic subtitles, so a word may be misheard.</Text> : null}
            {shown.map((i) => { const l = text.lines[i]; return (
              <WatchLine
                key={i}
                time={videoLength((times[i]?.[0] ?? 0) / 1000)}
                now={i === line}
                alone={once === i && playing}
                onJump={() => jump(i)}
                onPlay={shadow.on || !times[i] ? undefined : () => playOnce(i)}
                english={english || matches ? l.english || null : null}
                found={found.get(i)?.english ?? []}
                lineProps={phraseDrag.lineProps}
                viewRef={scroll.rowRef(i)}
                onBox={(box) => scroll.onBox(i, box)}
              >
                <WatchWords
                  words={l.words}
                  at={i === line && times[i] ? () => lineMs(times[i][0]) : null}
                  draw={(word, key, spoken) => (
                    <WordView
                      key={key}
                      word={word}
                      besideNumber={besideNumber(l.words, word)}
                      textStyle={textStyle}
                      grammar={null}
                      flagged={false}
                      highlighted={false}
                      named={false}
                      selected={tapped?.word === word}
                      heard={isHeard(i, word)}
                      found={found.get(i)?.words.has(l.words.indexOf(word))}
                      spoken={spoken}
                      shaded
                      phrasePart={phrase && phraseSpan && i >= phraseSpan.from.line && i <= phraseSpan.to.line ? phrasePart(phrase, i, l.words.indexOf(word)) : null}
                      onPress={tap}
                      onLongPress={phraseDrag.begin}
                      viewRef={phraseDrag.wordRef(word)}
                    />
                  )}
                />
              </WatchLine>
            ); })}
            {finishedButton}
          </ScrollView>
        )}
        {scroll.side && !hidden ? <ReaderJumpToLine label="Current line" spoken="Scroll to the current line" side={scroll.side} inset={video ? bottomInset : 0} onPress={scroll.follow} /> : null}
        {video && !shadow.on ? <WatchPlayButton playing={playing} inset={bottomInset} onPress={togglePlaying} /> : null}
        </View>
        </WatchPage>
        {episode ? <View style={readable}><EpisodePane episode={episode} at={at} bind={bind} onTime={onTime} onPlaying={setPlaying} controls={controls} small={smallPlayer ? { onExpand: () => resizePlayer(false), looping: looping !== null, loopDisabled: shadow.on || (looping === null && line < 0), onLoop: toggleLoop, english, onEnglish: toggleEnglish } : null} /></View> : null}
      </View>
      {video && theater.on ? (
        // Off the card table: its buttons and subtitles are over the video, where the table's ink wouldn't show.
        <LookContext.Provider value="plain">
        <WatchTheater
          line={line >= 0 ? text.lines[line] ?? null : null}
          isHeard={(word) => isHeard(line, word)}
          textStyle={textStyle}
          tappedWord={tapped?.word ?? null}
          english={english}
          textHidden={hidden}
          playing={playing}
          looping={looping !== null}
          loopDisabled={shadow.on || (looping === null && line < 0)}
          shadowOn={shadow.on}
          shadowDisabled={!times.length}
          rate={rate}
          positionMs={position.ms}
          durationMs={position.durationMs}
          onTapWord={tap}
          onSeek={(f) => media.current?.seek((f * position.durationMs) / 1000)}
          onPrev={() => jump(Math.max(0, line - 1))}
          onNext={() => jump(Math.min(times.length - 1, line + 1))}
          onPlayPause={togglePlaying}
          onLoop={toggleLoop}
          onShadow={() => { setLooping(null); shadow.toggle(); }}
          onRate={chooseRate}
          onEnglish={toggleEnglish}
          onText={() => setHidden((h) => !h)}
          onMore={() => showActionSheet(
            { options: ['Translate again', 'Cancel'], cancelButtonIndex: 1 },
            (i) => { if (i === 0) void translateAgain(); },
          )}
          onExit={theater.exit}
        />
        </LookContext.Provider>
      ) : null}
      </View>
      <OnPaper>
      <GlossPopover
        tapped={tapped}
        sentence={tappedLine?.words}
        language={spokenLanguage(language)}
        wordLanguage={language}
        meaningLookup={(word) => api.wordMeaning(language, word.text, tappedLine?.english)}
        grammar={null}
        api={api}
        grammarChosen={{}}
        onGrammarChosen={() => undefined}
        flagged={false}
        onToggleFlag={null}
        about={tappedHeard && tappedAt ? (
          <HeardWordNote
            word={tappedHeard}
            line={tappedAt.line}
            video={!!video}
            times={times}
            dayStartsAtHour={heard.dayStartsAtHour}
            onJump={(l) => { resumeAfterGloss.current = false; setTapped(null); jump(l); }}
          />
        ) : undefined}
        // The phrase popup on this one word, with its question field open. The popover is a modal, so it closes first.
        onAsk={problem !== 'offline' && tapped && locate(text.lines, tapped.word) ? () => {
          const at = locate(text.lines, tapped.word);
          setTapped(null);
          if (at) setPhrase({ start: at, end: at });
          setAskOnOpen(true);
        } : null}
        onPlay={() => {
          if (playing) media.current?.pause();
          if (tapped) onPlayWord(tapped.word.text, language, saidAs(language, tapped.word.text, tapped.word.translit));
        }}
        noDeckFor={mining ? undefined : glossInfo(language).name}
        onAddToDeck={canAdd ? () => {
          const word = tapped!.word;
          closeGloss();
          // The line it was heard in goes with it, with the line's clip where there is one (src/reader/heardLine.ts).
          const line = tappedLine ? text.lines.indexOf(tappedLine) : -1;
          mining!.onAdd(word.text, word.gloss ?? '', word, line >= 0 ? heardIn(text, line, tappedLine!.words.indexOf(word)) : null);
        } : null}
        onClose={closeGloss}
      />
      {/* The selected phrase's explanation, keyed by the phrase so a new one asks again. */}
      {phrase && phraseAnchor && !phraseDrag.dragging && !theater.on ? (
        <PhraseExplanation
          key={`${phraseRange(phrase).from.line}:${phraseRange(phrase).to.line}:${phraseText(text.lines, phrase)}`}
          source={textPhrase(api, text.id, phraseRange(phrase).from.line, phraseRange(phrase).to.line, phraseText(text.lines, phrase))}
          phrase={phraseText(text.lines, phrase)}
          heard={phraseHeard(text, phrase)}
          anchor={phraseAnchor}
          mining={mining}
          askFirst={askOnOpen}
          onClose={() => setPhrase(null)}
        />
      ) : null}
      {cameUp ? (
        <HeardWordsSheet
          words={heard.words}
          title={text.title}
          times={times}
          playingLine={once !== null && playing ? once : null}
          onPlay={playOnce}
          onDone={() => { setCameUp(false); onDone(); }}
        />
      ) : null}
      </OnPaper>
    </Screen>
  );
}

