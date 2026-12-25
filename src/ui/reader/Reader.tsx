import { Stack, usePreventRemove } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, ScrollView, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import { ApiError, type Api, type GlossLanguage, type GrammarChoice, type Language, type Length, type PastText, type ReaderText, type Settings, type TextStage, type Word } from '../../reader/api';
import { heardIn } from '../../reader/heardLine';
import { countOutsideDeck, isName, isOutsideDeck, underFloor } from '../../reader/deckWords';
import { marksIn, withMark, type HideableMark, type Mark } from '../../reader/marks';
import { lineSide, scrollTarget, type Box } from '../../reader/follow';
import { saidAs } from '../../reader/wordAudio';
import { readFont, scaledFontSize, type TextSize } from '../../reader/fonts';
import { useTextFont, textRows } from '../textMenu';
import { useReadingFont } from './useReadingFont';
import type { AppFont } from '../../core/fonts';
import { glossInfo, spokenLanguage } from '../../reader/languages';
import { firstLine, paragraphs, playableNear, rangeOf } from '../../reader/playback';
import { nextInOrder, playOrder, stepLength, upNextOrder, type GrammarStep, type LengthStep } from '../../reader/shelf';
import { shelfCards } from '../../reader/downloads';
import { untranslated, UNTRANSLATED_NOTE } from '../../reader/ownText';
import { activeSeconds, answerQuiz, heard, isFlagged, listenedOnly, lookUp, setActive, setHidden, startSession, toggleFlag, toLog, type Session } from '../../reader/session';
import { locate, phraseRange, phrasePart, phraseText, type PhrasePick } from '../../reader/phrase';
import { textPhrase } from '../../reader/phraseSource';
import { choicesView, holdsPlayAll } from '../../reader/choices';
import { buildCheck, loggedScore, type CheckPicks, type CheckQuestion } from '../../reader/check';
import { tapMode } from '../../reader/guess';
import { allHeard, listensFirst, listensNeeded } from '../../reader/listenFirst';
import { isUnitText, linesToHear, openingQuestions, readingQuestions } from '../../reader/unitText';
import { prefs, savePrefs } from '../../reader/storage';
import { besideNumber, wrapGroups } from '../../reader/wordLayout';
import { haptic } from '../haptics';
import { ReadRecap } from './ReadRecap';
import { LineExplanation } from './ReaderExplain';
import { RegisterChip } from './RegisterChip';
import { ReaderJumpToLine } from './ReaderJumpToLine';
import { PhraseExplanation, type PhraseAnchor, type PhraseMining } from './ReaderPhrase';
import { SIDE_PANEL_WIDTH, sidePanelFits } from '../../core/wide';
import { steadyBuild, type SteadyCache } from '../../core/steady';
import { ReadChoices } from './ReadChoices';
import { ReaderAsks } from './ReaderAsks';
import { ReaderCheck } from './ReaderCheck';
import { endHasSheet, ReaderEnd, type EndSteer } from './ReaderEnd';
import { ReaderOpening, ReaderPage } from './ReaderPage';
import { usePhraseDrag } from './usePhraseDrag';
import type { NewWordsStep } from '../../reader/difficulty';
import { createSteer } from '../../reader/steer';
import { useSteer } from './ReadSteerRow';
import type { GrammarMemory } from './ReadGrammarDial';
import type { NewWordsMemory } from './ReadNewWordsDial';
import { ReaderFormQuiz } from './ReaderFormQuiz';
import { useFormQuiz } from './useFormQuiz';
import { PracticeWordPill, TintPill } from './PracticeWordPill';
import { WordView } from './ReadWord';
import { ReaderKey } from './ReaderKey';
import { ReaderXray } from './ReaderXray';
import { WelcomeBack } from './ReadStorySoFar';
import { welcomeBackDue } from '../../reader/welcomeBack';
import { Speaker, speakerSize } from './ReadSpeaker';
import { useKeepPlaying } from './useKeepPlaying';
import { useLinePlayback } from './useLinePlayback';
import { LinePitchLine } from './LinePitchLine';
import { useConnectionProblem } from '../connection';
import { recordExtraRead } from '../../tools/extrasStorage';
import type { ReaderPlayerHost } from '../useReaderPlayer';
import { Button, Help, Screen, Tappable, Text, TextButton } from '../kit';
import { OnPaper } from '../look';
import { sheetFooter } from '../SheetScroll';
import { SHEET_PAD } from '../TableSheet';
import { footerGap, hairline, MIN_TAP, space, type, usePaper, useTheme, readable } from '../theme';
import { GlossPopover, type Tapped } from './GlossPopover';
import { PlayerBar } from './PlayerBar';
import { ReaderByEar, ReaderEarResult } from './ReaderByEar';
import { ChipRow, LineLink, LinePlay, ToggleRow } from './ReaderParts';
import { useByEar } from './useByEar';
import { useUnitText } from './useUnitText';
import { earQuestions, isEarText, knownShare } from '../../reader/byEar';
import { recordPlanItem } from '../../tools/planStorage';
import { grammarOf, phraseHeard, practicedGrammar } from '../../reader/textParts';

/**
 * The reader: a text split into words by the server, a gloss on tap, audio line by line, and a
 * check after it (docs/read-and-listen/architecture.md, Client). Nothing here answers a card.
 *
 * Layout: on the card table, the text is one page of paper that scrolls between the header and the player
 * (ReaderPage.tsx): the title, practice words, the lines (each with
 * a play mark at its right, and quiet Translation and Explain links under its words: Translation shows that line's English
 * alone, Explain opens Claude's note on its grammar and vocabulary under it), then Done. The player lies on the
 * table under it. Done swaps the page for the end view (ReaderEnd.tsx: the check, how it went,
 * words marked unknown). Sheets and popups are paper too, so each is drawn in `OnPaper`. The gloss popover is a
 * transparent Modal, so a tap's page coordinates place it directly.
 *
 * Reading options (Show English, Paragraphs, and Text for the font and size) are one header menu, so the text
 * starts right under the practice words. The key to the marks on words, with a switch for each, is a
 * sheet that a button beside that menu opens (ReaderKey.tsx).
 *
 * From the shelf: a text already written opens straight away, and the end view steers the next
 * ones (length, more or fewer like this) and offers the next text on the shelf. Play all plays the
 * shelf's texts one after another, logging each as read once its last line has played.
 *
 * Reading again: a past text opens here with nothing logged (no Done, no marking words unknown),
 * since a second reading isn't recorded. It can be played with the text hidden straight away.
 *
 * An easy text to listen to (Today's plan, reader/byEar.ts) opens with its words hidden whatever the
 * setting, and asks its questions once every line has played, before the words show (ReaderByEar.tsx).
 *
 * A text written for a course unit (a story's episode, or one on the unit's scene: reader/unitText.ts, useUnitText.ts)
 * does that with its first lines only, then reads as any other. Done goes straight into the questions on the rest
 * (ReaderCheck), then a character asks the learner two (ReaderAsks.tsx). The first two pass the unit check's Listening and Reading.
 *
 * Listen only: the end view offers to play a finished text again with the text hidden (brief,
 * design principle 6). The lines show who's speaking instead, and Show the text
 * brings the words back. The reading is logged as listen-only.
 *
 * A story written with paragraph marks reads as continuous text (`paragraphs`): a gap between
 * paragraphs, no per-line rows or buttons, the playing line shaded, and previous/next line in the
 * player. English then comes only from Show English. The Paragraphs option (shown only for such a
 * story, kept in prefs) turns it off for a row per line, as for every other text.
 *
 * Audio (useLinePlayback.ts): one player is reused for every line. Play runs the text from the current line to the end
 * (`nextLine`), and round again from the first line with Loop text on (only its first pass counts as the
 * text played through); Start over plays from the first line; a line's replay button plays that line alone. Speed is Slow or Normal, and
 * Slow is its own recording spoken slowly by Azure (`startLine`), not the player stretching the
 * normal one. The audio session stays active between
 * lines (`keepAudioSessionActive`), or iOS can suspend the app in the gap with the screen locked,
 * and plays in the background while this screen is open. A line that fails to load counts as
 * finished, so Play moves on. When the playing line changes, the text scrolls to it if it's out of
 * view (`scrollTarget`).
 *
 * Loading: `/next` answers 202 while the server writes a text, so `load` asks again every few
 * seconds. `loadId` and `mounted` make a load that's been superseded (Next, then Back) drop its result.
 */

const POLL_MS = 3_000;
// Three attempts and the audio rarely take more than two minutes; past this, something is wrong.
const WRITE_WAIT_MS = 4 * 60_000;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// How long Play all waits on the server between two texts. iOS can drop a connection while the app
// is in the background, and a request that never answers would leave Play all stuck for good.
const BETWEEN_TEXTS_MS = 15_000;
const within = <T,>(work: Promise<T>, ms: number): Promise<T> => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('Timed out')), ms);
  work.then((v) => { clearTimeout(timer); resolve(v); }, (e) => { clearTimeout(timer); reject(e); });
});

/**
 * A text from the shelf (`order`: the shelf's texts as they were listed, for Next; `playAll`: play
 * them one after another), a new text on a topic (practicing `words` when given, the cards just
 * studied), a course unit's text, or a past text to read again.
 */
export type ReaderSource =
  // `resume`: opened from Now Playing on a text Up Next stopped partway: it plays from that line.
  | { kind: 'shelf'; textId: number; order: number[]; playAll?: boolean; resume?: number }
  // `about`: what really happened, which a text on `words` is written from (a cram's facts).
  | { kind: 'topic'; topic: { id: number; name: string }; words?: string[]; about?: string }
  // A course unit's text on its scene, from its words being studied, in a language with no story to carry them (unitStory.ts).
  | { kind: 'unit'; language: Language; unit: string; scene: string; words: string[] }
  // `listen`: heard through with the words hidden, starting now, and counted as a listen on the
  // server; it holds the texts to play after this one, none when this is the last.
  | { kind: 'past'; text: PastText; listen?: PastText[]; resume?: number };

type UpNext = { id: number; title: string; lines: number; order: number[] };

export function Reader({ api, playerHost, source, settings, onSettings, onPlayWord, onNext, onDone, onOpenGrammar, miningFor }: {
  api: Api;
  /** The shared audio player, which keeps playing on the tab bar when this is closed on Play all (useReaderPlayer). */
  playerHost: ReaderPlayerHost;
  source: ReaderSource;
  /** Opens a grammar point's page, from a line's explanation. */
  onOpenGrammar: (id: string) => void;
  /** Adding a word or selected phrase to the deck, asked with the text's own language; undefined when there's no deck for it (useMiningFor). */
  miningFor?: (language: GlossLanguage | undefined) => PhraseMining | undefined;
  /** Plays a tapped word: its deck recording, else the phone's voice (useWordAudio). */
  onPlayWord: (word: string, language: GlossLanguage, say?: string) => void;
  /** Read & Listen's settings, for the length new texts are written at; null until loaded. */
  settings: Settings | null;
  onSettings: (settings: Settings) => void;
  /** Opens another shelf text in this reader (Next, and Play all moving on). */
  onNext: (source: ReaderSource) => void;
  onDone: () => void;
}) {
  const review = source.kind === 'past';
  // What this draws itself lies on the page; the player and the end view take the table's own colors.
  const c = usePaper();
  const table = useTheme();
  const [text, setText] = useState<ReaderText | null>(null);
  // Add to deck goes into the deck of the text on screen's language, whatever the reader's own setting says.
  const mining = miningFor?.(text?.language);
  const toolbarCache = useRef<SteadyCache<React.ReactNode>>({});
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [english, setEnglish] = useState(false);
  const [keyOpen, setKeyOpen] = useState(false);
  const [xrayOpen, setXrayOpen] = useState(false);
  // Welcome back: a story's episode opened after a week or more away starts on the recap, once per opening.
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  // Lines whose English was shown on their own, while Show English is off.
  const [lineEnglish, setLineEnglish] = useState<number[]>([]);
  // Lines whose explanation is open (each asks the server when it opens; the server keeps the answer).
  const [explained, setExplained] = useState<number[]>([]);
  const [listenOnly, setListenOnly] = useState(false);
  const [highlight, setHighlight] = useState(prefs().highlight);
  const [markNames, setMarkNames] = useState(prefs().markNames);
  const [hiddenMarks, setHiddenMarks] = useState(prefs().hiddenMarks);
  const [paragraphMode, setParagraphMode] = useState(prefs().paragraphs);
  const [textSize, setTextSize] = useState(prefs().textSize);
  const { width: windowWidth } = useWindowDimensions();
  // The font chosen for this text's language (Text menu), else the app's; the same one Review and Cram show it in.
  const readingFont = useReadingFont(text?.language ?? 'th');
  const textFont = useTextFont(text?.language ?? 'th');
  // The fill-in slots on a few known words (reader/formQuiz.ts), and whether they're shown.
  const [formQuizOn, setFormQuizOn] = useState(prefs().formQuiz);
  const quiz = useFormQuiz(text, formQuizOn);
  const [tapped, setTapped] = useState<Tapped | null>(null);
  // A phrase being selected (its last word not reached yet) or selected, explained beside it; it can run over several lines.
  const [phrase, setPhrase] = useState<PhrasePick | null>(null);
  // The phrase popup opens with its question field ready: set by a gloss's Ask Claude, cleared whenever the phrase goes away.
  const [askOnOpen, setAskOnOpen] = useState(false);
  useEffect(() => { if (!phrase) setAskOnOpen(false); }, [phrase]);
  // Grammar points marked from the popover while reading, by id (ReadGrammarNote).
  const [grammarChosen, setGrammarChosen] = useState<Record<string, GrammarChoice>>({});
  const chooseGrammar = (id: string, state: GrammarChoice) => setGrammarChosen((prev) => ({ ...prev, [id]: state }));
  const [ended, setEnded] = useState(false);
  // The check after reading (ReaderCheck): its questions, built at Done; what was picked for each,
  // null until it's started; and whether it's showing in place of the end view.
  const [check, setCheck] = useState<CheckQuestion[]>([]);
  const [checkPicks, setCheckPicks] = useState<CheckPicks | null>(null);
  const [checking, setChecking] = useState(false);
  // Which way the screen is being left while the reading is logged, for that button's spinner.
  const [leaving, setLeaving] = useState<'next' | 'back' | null>(null);
  const [writing, setWriting] = useState(false);
  // Where the server has got to in writing the text asked for, for the making card.
  const [writeStage, setWriteStage] = useState<TextStage | undefined>(undefined);
  // Offline the text and its audio come from the phone, and the reading is held to send later
  // (reader/offlineApi.ts); what needs the server is left out of the end view.
  const problem = useConnectionProblem();
  // The "For the next ones" rows (reader/steer.ts). The New words and Grammar dials remount when a
  // drill replaces the end view; these keep theirs.
  const lengthSteer = useRef(createSteer<LengthStep>('same'));
  const newWordsMemory = useRef<NewWordsMemory>({ base: null, steer: createSteer<NewWordsStep>('same') });
  const grammarMemory = useRef<GrammarMemory>({ base: null, steer: createSteer<GrammarStep>('same'), list: null });
  const lengthRow = useSteer(lengthSteer.current);
  const newWordsRow = useSteer(newWordsMemory.current.steer);
  const grammarRow = useSteer(grammarMemory.current.steer);
  // Once a row has been tapped the card stays through a lost connection, so a failed save is seen.
  const steered = [lengthRow, newWordsRow, grammarRow].some((r) => r.status !== null || r.failed !== null);
  // A story episode's pick for what happens next (an index into text.choices), and why saving it failed.
  const [chosen, setChosen] = useState<number | null>(null);
  const [choiceError, setChoiceError] = useState<string | null>(null);
  const choiceSeq = useRef(0);
  // The length new texts were written at when this text opened, so Shorter and Longer step from it.
  const baseLength = useRef<Length>(settings?.lines ?? 8);
  const autoPlayed = useRef(false);
  // The past text in view has been counted as heard again (heardThrough), once however it ends.
  const listenLogged = useRef(false);
  // Listen before reading (reader/listenFirst.ts): the words stay hidden until every line has played
  // to its end, once or twice (`listenGate` is how many times: 0 when the words show). `heardLines`
  // is how many times each line has, in this text.
  const [listenGate, setListenGate] = useState<0 | 1 | 2>(0);
  const heardLines = useRef(new Map<number, number>());
  // An easy text to listen to (reader/byEar.ts): once heard, its questions, before its words show.
  const byEar = useByEar();
  const earText = !!text && isEarText(text, review);
  const unitText = useUnitText(text, review);
  // What there is to play: the lines heard before the words show while they're hidden, then all of them.
  const toHear = !text ? [] : listenGate ? linesToHear(text, review, prefs().listenFirst) : text.lines;
  const logged = useRef(false);
  const mounted = useRef(true);
  const loadId = useRef(0);
  useEffect(() => () => { mounted.current = false; }, []);

  const keepPlaying = useKeepPlaying();
  // The audio, line by line (useLinePlayback.ts): this screen counts what's heard and moves on.
  const { player, sounding, loading, current, shaded, rate, slowOffered, repeat, played, loopText, breaking, silentLine, self, spoken, playLine, skip, pause: pausePlayback, togglePlay, changeRate, cycleRepeat, toggleLoop, startOver, reset: resetPlayback } = useLinePlayback({
    api,
    playerHost,
    text,
    // A unit's text plays no further than its opening until its words show.
    through: listenGate ? toHear.length : undefined,
    // Played to its end in Up Next after this closes: logged as listened to, unless it's logged here already or ends on a choice.
    queueAs: () => (!text || logged.current || listenLogged.current || holdsPlayAll(text, review) ? null : review ? 'past' : 'shelf'),
    onPlay: (r) => {
      if (text && (source.kind === 'shelf' || source.kind === 'past')) keepPlaying(text.id, text.language ?? 'th', source.kind === 'past');
      setSession((s) => (s ? heard(s, r) : s));
    },
    onLineHeard: (line) => markHeard(line),
    onPlayedThrough: (looping) => {
      if (!text) return;
      // Play all: the whole text has played, so it counts as read; on to the next one, unless Loop text
      // is on (it goes round this text again, and only that first pass reaches here).
      // An episode that ends on a choice holds Play all, so the choice isn't skipped past.
      if (!looping && source.kind === 'shelf' && source.playAll && !listenOnly && !holdsPlayAll(text, review)) playNext();
      // A past text played through with its words hidden counts as heard again.
      if (review && listenOnly) heardThrough();
    },
  });

  // A story's paragraphs (`marked` is null for a dialogue, or a story written before paragraphs):
  // read as continuous text with no buttons of their own, while the Paragraphs switch is on.
  // Everything else is a row per line.
  const marked = text ? paragraphs(text.lines) : null;
  const paras = paragraphMode ? marked : null;
  // The marks this text uses, for the key. Marking a word unknown changes the session, so it's read again then.
  const keyMarks = useMemo(() => (text ? marksIn(text, (w) => (session ? isFlagged(session, w) : false)) : []), [text, session]);

  const scroller = useRef<ScrollViewInstance>(null);
  const lineBoxes = useRef<Box[]>([]);
  const scrollY = useRef(0);
  const viewHeight = useRef(0);

  // Which way the current line lies from what's on screen, for the button that scrolls back to it.
  const [lineOff, setLineOff] = useState<'above' | 'below' | null>(null);
  const currentBox = () => {
    const at = current === null ? -1 : paras ? rangeOf(paras, current) : current;
    return at < 0 ? undefined : lineBoxes.current[at];
  };
  const updateLineOff = () => {
    const box = currentBox();
    const side = listenOnly || !box || !viewHeight.current ? null : lineSide(box, scrollY.current, viewHeight.current);
    setLineOff((prev) => (prev === side ? prev : side));
  };
  const followCurrent = () => {
    const box = currentBox();
    if (!box || !viewHeight.current) return;
    const y = scrollTarget(box, scrollY.current, viewHeight.current);
    if (y !== null) scroller.current?.scrollTo({ y, animated: true });
  };

  useEffect(() => {
    // Listening without the text there's nothing to follow: the rows are only labels.
    if (listenOnly) return;
    followCurrent();
    updateLineOff();
  }, [current]);

  const load = async () => {
    const id = ++loadId.current;
    const stillWanted = () => mounted.current && id === loadId.current;
    resetPlayback();
    setText(null);
    setError(null);
    setEnded(false);
    setCheck([]);
    setCheckPicks(null);
    setChecking(false);
    setWriting(false);
    setWriteStage(undefined);
    setLineEnglish([]);
    // The next text is a different one: an explanation left open would ask the server for the
    // same line of it, and a gloss would sit over a word that's gone.
    setExplained([]);
    setTapped(null);
    setPhrase(null);
    setListenOnly(false);
    lengthSteer.current = createSteer<LengthStep>('same');
    newWordsMemory.current = { base: null, steer: createSteer<NewWordsStep>('same') };
    grammarMemory.current = { base: null, steer: createSteer<GrammarStep>('same'), list: null };
    setChosen(null);
    setChoiceError(null);
    choiceSeq.current++;
    autoPlayed.current = false;
    listenLogged.current = false;
    heardLines.current = new Map();
    setListenGate(0);
    byEar.reset();
    unitText.stopAsking();
    baseLength.current = settings?.lines ?? 8;
    lineBoxes.current = [];
    scrollY.current = 0;
    logged.current = false;
    try {
      if (source.kind === 'past' || source.kind === 'shelf') {
        const opened = await api.text(source.kind === 'past' ? source.text.id : source.textId);
        if (!stillWanted()) return;
        openText(opened);
        setChosen(opened.chosen ?? null);
        setSession(startSession(opened, Date.now()));
        return;
      }
      const deadline = Date.now() + WRITE_WAIT_MS;
      // A unit's text is a dialogue, so it's two voices to listen to, as its check's was.
      const ask = () => (source.kind === 'unit'
        ? api.unitCheckText(source.language, source.scene, source.words, 'dialogue', setWriteStage, source.unit)
        : api.nextText(source.topic.id, source.words, setWriteStage, source.about));
      let next = await ask();
      while (next === null) {
        if (!stillWanted()) return;
        setWriting(true);
        if (Date.now() > deadline) throw new ApiError('Writing this text is taking longer than usual. Try again in a minute.', 0);
        await wait(POLL_MS);
        if (!stillWanted()) return;
        next = await ask();
      }
      if (!stillWanted()) return;
      openText(next);
      setSession(startSession(next, Date.now()));
    } catch (e) {
      if (stillWanted()) setError(e instanceof ApiError ? e.message : "Couldn't get a text. Try again.");
    }
  };

  // The word popover and the phrase popup are Modals. A Modal closed while the app is in the
  // background (Play all moving on to the next text) can stay on screen as an invisible layer that
  // takes every tap, so they're closed on the way out instead.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') return;
      setTapped(null);
      setPhrase(null);
    });
    return () => sub.remove();
  }, []);

  // The time logged for a text is the time it was in front of the learner or sounding, not the time
  // since it opened: left open in the background with nothing playing, the clock stops (activeTime.ts).
  const [front, setFront] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => setFront(state === 'active'));
    return () => sub.remove();
  }, []);
  useEffect(() => {
    setSession((s) => (s ? setActive(s, front || sounding, Date.now()) : s));
  }, [front, sounding, session?.textId]);
  useEffect(() => {
    setSession((s) => (s ? setHidden(s, listenOnly, Date.now()) : s));
  }, [listenOnly, session?.textId]);

  useEffect(() => { load(); }, [source]); // eslint-disable-line react-hooks/exhaustive-deps -- loads once per source

  // A line has played to its end (or has no sound): once every line has, the words appear.
  const markHeard = (line: number) => {
    if (!listenGate || !text) return;
    heardLines.current.set(line, (heardLines.current.get(line) ?? 0) + 1);
    if (!allHeard(toHear, heardLines.current, listenGate)) return;
    if (unitText.on && byEar.ask(() => openingQuestions(text))) return;
    if (earText) {
      if (byEar.ask(() => earQuestions(text))) return;
      setSession((s) => (s ? listenedOnly(s) : s));
    }
    showText();
  };

  const showText = () => {
    setListenGate(0);
    setListenOnly(false);
    scrollY.current = 0; // the lines' scroll view is mounted fresh, at the top
  };

  // A new text opens with its words hidden, with the setting on, or if it was written to be heard first, a unit's opening included.
  // The gate is set in the same batch as the text itself: set in an effect after it, the first frame drew the whole text.
  const openText = (opened: typeof text & object) => {
    setText(opened);
    const { listenFirst } = prefs();
    // One resumed partway was past its opening, so that isn't heard again first.
    const opening = isUnitText(opened, review) && !(source.kind === 'shelf' && source.resume !== undefined);
    if (!listensFirst(listenFirst, isEarText(opened, review) || opening, source.kind, source.kind === 'shelf' && !!source.playAll, firstLine(linesToHear(opened, review, listenFirst)) !== null)) return;
    setListenGate(listensNeeded(prefs().listenTwice));
    setListenOnly(true);
  };

  // Only an episode opened by hand: Play all and a resumed text start playing as soon as they open.
  useEffect(() => {
    const byHand = source.kind === 'shelf' && !source.playAll && source.resume === undefined;
    setWelcomeOpen(!!text && byHand && welcomeBackDue(text.so_far));
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps -- once per text

  // A past text played through with the words hidden counts as heard again, however
  // it was started: a Past texts row's button, or the text's own button. A
  // listen-again run then moves on to its next text, in place, so Back still returns where it began.
  const heardThrough = async () => {
    if (!text || source.kind !== 'past' || listenLogged.current) return;
    listenLogged.current = true;
    try {
      await api.logListen(text.id, session ? activeSeconds(session, Date.now()) : undefined);
    } catch {
      // Not counted: it's offered again, which is the better way to be wrong.
    }
    const [next, ...rest] = source.listen ?? [];
    if (next && mounted.current) onNext({ kind: 'past', text: next, listen: rest });
  };

  // Play all, a listen-again run, and a text Up Next stopped partway start playing as soon as it's open
  // (the last from the line it stopped at).
  useEffect(() => {
    if (!text || autoPlayed.current) return;
    if ((source.kind === 'shelf' || source.kind === 'past') && source.resume !== undefined) {
      autoPlayed.current = true;
      const start = firstLine(text.lines, source.resume) ?? firstLine(text.lines);
      if (start !== null) playLine(start, true);
      return;
    }
    if (source.kind === 'past' && source.listen !== undefined) {
      autoPlayed.current = true;
      listenWithoutText();
      return;
    }
    if (source.kind !== 'shelf' || !source.playAll) return;
    autoPlayed.current = true;
    const start = firstLine(text.lines);
    if (start !== null) playLine(start, true);
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps -- once per text

  // What Next opens: the next text in the shelf's order, else whatever the shelf has now (a text
  // written since). Looked up when the end view shows, and when Play all moves on. Play all goes
  // through Up next's texts only (`upNextOrder`): the story's episode has its own card and isn't
  // part of it. Throws when the shelf can't be reached, so the end view can say so rather than look
  // like there's nothing next.
  const findNext = async (playingAll = false): Promise<UpNext | null> => {
    if (source.kind !== 'shelf' || !text) return null;
    const shelf = await api.shelf();
    const order = (playingAll ? upNextOrder(shelf) : playOrder(shelf)).filter((id) => id !== text.id);
    const listed = nextInOrder(source.order, text.id);
    const id = listed !== null && order.includes(listed) ? listed : (order[0] ?? null);
    const card = shelfCards(shelf).find((t) => t.id === id);
    return card ? { id: card.id, title: card.title, lines: card.lines, order } : null;
  };

  // Saves the pick as it's made, since the server writes the next episode from it once this one is read.
  const choose = (index: number) => {
    if (!text) return;
    const seq = ++choiceSeq.current;
    const before = chosen;
    setChosen(index);
    setChoiceError(null);
    api.chooseNext(text.id, index).catch((e) => {
      // A later tap, or another text, has taken over since: leave its state alone.
      if (!mounted.current || seq !== choiceSeq.current) return;
      setChosen(before);
      setChoiceError(e instanceof ApiError ? e.message : "Couldn't save your choice. Try again.");
    });
  };

  const playNext = async () => {
    if (!text || !session || logged.current || source.kind !== 'shelf') return;
    logged.current = true;
    try {
      await within(api.logReading(text.id, toLog(session, Date.now(), true)), BETWEEN_TEXTS_MS);
    } catch {
      // The reading is lost, not your place: carry on either way.
    }
    const next = await within(findNext(true), BETWEEN_TEXTS_MS).catch(() => null);
    if (!mounted.current) return;
    if (next) onNext({ kind: 'shelf', textId: next.id, order: next.order, playAll: true });
    else setEnded(true);
  };

  const chooseLength = (step: LengthStep) => {
    const lines = stepLength(baseLength.current, step);
    void lengthSteer.current.choose(step, async () => onSettings(await api.updateSettings({ lines })));
  };

  // Finishing a text (Done) logs it once, which also takes it off the ready queue. Backing out
  // before Done logs nothing, so the same text is waiting next time instead of a new one.
  const finish = async (then: 'next' | 'back', leaveWith?: () => void) => {
    // How the screen is left: the router's own continuation when the swipe or Back button asked
    // (it also turns the guard off), else turning the guard off and going back.
    const leave = leaveWith ?? (() => { stopGuarding(); onDone(); });
    pausePlayback();
    if (leaving) {
      // Back while Next text is still logging: drop the load that would follow it.
      if (then === 'back') {
        loadId.current++;
        leave();
      }
      return;
    }
    // A listen-only pass is only offered after Done, so it counts as finished too. Reading a past
    // text again is never logged.
    const finished = ended || (session?.listenOnly ?? false);
    if (text && session && finished && !review && !logged.current) {
      logged.current = true;
      setLeaving(then);
      try {
        await api.logReading(text.id, toLog(session, Date.now(), true, checkPicks ? loggedScore(check, checkPicks) : null, byEar.result));
        // Counts toward Today's plan's Read item for this language (extras.ts), which Toki Pona has none of.
        const read = spokenLanguage(text.language ?? 'th');
        if (read) recordExtraRead(read);
        if (read && earText) recordPlanItem('ear', read);
      } catch {
        // The reading is lost, not your place: carry on either way.
      } finally {
        if (mounted.current) setLeaving(null);
      }
    }
    if (!mounted.current) return;
    if (then === 'back') leave();
    else load();
  };

  // A finished text is logged before the screen goes, however it goes: the Back button, the swipe,
  // or Back to topics. Without this a swipe skipped the log and the text stayed queued.
  const needsLog = !!text && !!session && (ended || session.listenOnly) && !review && !logged.current;
  const stopGuarding = usePreventRemove(needsLog || leaving !== null, ({ repeat }) => { finish('back', repeat); });

  const tap = (word: Word, x: number, y: number) => {
    if (!session || !text) return;
    if (quiz.begin(word)) return;
    openWord(word, x, y);
  };

  // Shows a word's popover. A word whose meaning waits to be asked for (guess first) isn't a lookup
  // until it's shown (`onReveal`); any other is one now.
  const openWord = (word: Word, x: number, y: number) => {
    if (!session) return;
    const mode = tapMode(word, text, prefs().guessFirst, prefs().quizKnown);
    // A quiz already answered on this reading isn't asked again: its choices and pick come back as
    // the record (its lookup, if the answer was a miss, was logged then).
    const before = mode?.quiz ? session.quizAnswers[word.text] : undefined;
    if (mode && before) { setTapped({ word, x, y, guess: { kind: mode.kind, quiz: before.quiz }, answered: { picked: before.picked } }); return; }
    if (!mode) setSession(lookUp(session, word.text));
    setTapped({ word, x, y, guess: mode });
  };

  // A practice word's pill opens the same popover as the word in the text.
  const openPracticeWord = (text_: string, x: number, y: number) => {
    if (!session || !text) return;
    const word = text.lines.flatMap((l) => l.words).find((w) => w.text === text_);
    if (!word) return;
    openWord(word, x, y);
  };

  // Holding a word and dragging to the last word of a phrase; held without dragging, it's a tap.
  const phraseDrag = usePhraseDrag({ lines: text?.lines ?? null, setPhrase, onHeld: tap });

  // A word's part in the phrase: where it sits in the selected phrase.
  const phraseLook = (line: number, word: Word, words: Word[]) => {
    const range = phrase ? phraseRange(phrase) : null;
    const here = range && line >= range.from.line && line <= range.to.line ? words.indexOf(word) : -1;
    return { phrasePart: here >= 0 ? phrasePart(phrase, line, here) : null };
  };

  const toggleLineEnglish = (i: number) => {
    setLineEnglish((shown) => (shown.includes(i) ? shown.filter((n) => n !== i) : [...shown, i]));
  };

  const toggleExplained = (i: number) => {
    setExplained((open) => (open.includes(i) ? open.filter((n) => n !== i) : [...open, i]));
  };

  const listenWithoutText = () => {
    if (!text) return;
    setSession((s) => (s ? listenedOnly(s) : s));
    setListenOnly(true);
    setPhrase(null);
    setEnded(false);
    scrollY.current = 0; // the lines' scroll view is mounted fresh, at the top
    const start = firstLine(text.lines);
    if (start !== null) playLine(start, true);
  };

  const turnOnParagraphs = (on: boolean) => {
    savePrefs({ paragraphs: on });
    setParagraphMode(on);
  };

  const chooseTextSize = (size: TextSize) => {
    savePrefs({ textSize: size });
    setTextSize(size);
  };

  const turnOnFormQuiz = (on: boolean) => {
    savePrefs({ formQuiz: on });
    setFormQuizOn(on);
  };

  const turnOnHighlight = (on: boolean) => {
    savePrefs({ highlight: on });
    setHighlight(on);
  };

  const turnOnMarkNames = (on: boolean) => {
    savePrefs({ markNames: on });
    setMarkNames(on);
  };

  // The key's switches: the first two marks have their own settings, the rest share a list.
  const showMark = (mark: Mark, on: boolean) => {
    if (mark === 'highlight') return turnOnHighlight(on);
    if (mark === 'name') return turnOnMarkNames(on);
    const next = withMark(hiddenMarks, mark, on);
    savePrefs({ hiddenMarks: next });
    setHiddenMarks(next);
  };
  const markShown = (mark: Mark) => mark === 'highlight' ? highlight : mark === 'name' ? markNames : !hiddenMarks.includes(mark as HideableMark);

  // Where the finished phrase is on screen, for its popup to open beside. Measured once the phrase is
  // complete and no longer dragged; the popup is a modal, so the text can't scroll under it.
  const [phraseAnchor, setPhraseAnchor] = useState<PhraseAnchor | null>(null);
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

  // Opens on its lines as bars, with questions before the words show (ReaderByEar).
  const heardFirst = earText || unitText.on;
  const seconds = session ? activeSeconds(session, Date.now()) : 0;
  const hasAudio = text ? firstLine(text.lines) !== null : false;
  // A wide window (an iPad in landscape) keeps the tapped word in a panel beside the text while it's being read.
  const wordPanel = sidePanelFits(windowWidth) && !!text && !!session && !ended && !listenOnly;
  // Built again only when what it shows changes, not on each line played: a new toolbar is handed to the navigator,
  // which rebuilds the native header, this menu included, before the frame is drawn (src/core/steady.ts).
  const toolbar = steadyBuild(toolbarCache.current, text && !ended && !listenOnly ? {
    xray: text.xray?.length ? () => { haptic.tap(); setXrayOpen(true); } : undefined,
    key: keyMarks.length > 0 ? () => { haptic.tap(); setKeyOpen(true); } : undefined,
    english: { on: english, toggle: () => setEnglish(!english) },
    formQuiz: quiz.any ? { on: formQuizOn, toggle: () => turnOnFormQuiz(!formQuizOn) } : undefined,
    paragraphs: marked ? { on: paragraphMode, toggle: () => turnOnParagraphs(!paragraphMode) } : undefined,
    textFont,
    textSize: { value: textSize, onChange: chooseTextSize },
  } : undefined, (p) => (p ? (
    <Stack.Toolbar placement="right">
      {p.xray ? <Stack.Toolbar.Button icon="person.2" accessibilityLabel="Characters" onPress={p.xray} /> : null}
      {p.key ? <Stack.Toolbar.Button icon="questionmark.circle" accessibilityLabel="Key to the marks on words" onPress={p.key} /> : null}
      <Stack.Toolbar.Menu icon="gearshape" accessibilityLabel="Reading options">
        <Stack.Toolbar.MenuAction isOn={p.english.on} onPress={p.english.toggle}>Show English</Stack.Toolbar.MenuAction>
        {p.formQuiz ? (
          <Stack.Toolbar.MenuAction isOn={p.formQuiz.on} onPress={p.formQuiz.toggle}>Practice word forms</Stack.Toolbar.MenuAction>
        ) : null}
        {p.paragraphs ? (
          <Stack.Toolbar.MenuAction isOn={p.paragraphs.on} onPress={p.paragraphs.toggle}>Paragraphs</Stack.Toolbar.MenuAction>
        ) : null}
        <Stack.Toolbar.Menu title="Text" icon="textformat.size">
          {textRows(p.textFont, p.textSize)}
        </Stack.Toolbar.Menu>
      </Stack.Toolbar.Menu>
    </Stack.Toolbar>
  ) : undefined));

  // The end view: what it steers, and the buttons that leave it, on its sheet when there is one.
  const steer: EndSteer | null = source.kind === 'shelf' && !earText && (!problem || steered)
    ? { api, length: lengthRow, onLength: chooseLength, newWords: newWordsMemory, grammar: grammarMemory } : null;
  const unsent = source.kind === 'shelf' ? problem : null;
  const leave = (
    <View style={{ gap: footerGap(table) }}>
      {source.kind !== 'shelf' && source.kind !== 'unit' ? <Button label="Next text" onPress={() => finish('next')} busy={leaving === 'next'} /> : null}
      <Button variant="secondary" label={review ? 'Back to the list' : earText || unitText.on ? 'Done' : 'Back to Read'} onPress={() => finish('back')} busy={leaving === 'back'} />
    </View>
  );
  const controls = text && hasAudio ? (
    <PlayerBar playing={sounding} loading={loading} current={current} total={toHear.length} skippable={paras !== null} onSkip={skip} onSeekLine={(i) => { const to = playableNear(toHear, i); if (to !== null) playLine(to, true); }}
      rate={rate} slowOffered={slowOffered} repeat={repeat} played={played} loopText={loopText} breaking={breaking} silentLine={silentLine} onToggle={togglePlay} onRate={changeRate} onRepeat={cycleRepeat} onLoop={toggleLoop} onStartOver={startOver}
      rec={current !== null ? self : null}
      pitch={<LinePitchLine api={api} rec={current !== null ? self : null} textId={text.id} line={current} speechLang={glossInfo(text.language).speech} hasAudio={current !== null && !!text.lines[current]?.audio} realSpeaker={!!text.podcast} />} />
  ) : <Help>No audio for this text.</Help>;
  const footer = !text || (ended && checking) ? {}
    : !ended ? { footer: controls, footerStyle: { paddingHorizontal: SHEET_PAD, paddingTop: space.l } }
      : session && endHasSheet(session, unsent, steer) ? sheetFooter(c, leave) : { footer: leave };

  // A unit's text, read and checked: its character's questions have the screen until they're answered or left.
  if (text && ended && !checking && unitText.asks && unitText.language) {
    return (
      <ReaderAsks
        api={api}
        text={text}
        asks={unitText.asks}
        language={unitText.language}
        textStyle={readStyle(text, readingFont, textSize)}
        onSkip={unitText.stopAsking}
        onDone={() => finish('back')}
        leaving={leaving === 'back'}
      />
    );
  }

  return (
    <Screen
      largeTitle={false}
      {...footer}
      // The swipe back would take the touch from a phrase drag that starts near the left edge or
      // runs left to right. iOS decides whether a touch can be a back swipe when the finger lands,
      // so locking it once the long press has fired (`phraseDrag.dragging`) was too late: it is off
      // for as long as the words can be selected. The Back button and Back to topics still leave.
      lockGesture={!!text && !!session && !ended && !listenOnly}
      toolbar={toolbar}
    >
      {!text ? <ReaderOpening error={error} onRetry={load} writing={writing} title={source.kind === 'topic' ? source.topic.name : source.kind === 'unit' ? source.scene : 'A new text'} stage={writeStage} /> : null}

      <OnPaper>
      {welcomeOpen && text?.so_far && text.episode ? (
        <WelcomeBack
          soFar={text.so_far}
          episode={text.episode}
          onClose={() => setWelcomeOpen(false)}
        />
      ) : null}

      {xrayOpen && text?.xray ? <ReaderXray characters={text.xray} episode={text.episode} onClose={() => setXrayOpen(false)} /> : null}

      {keyOpen && text ? (
        <ReaderKey examples={keyMarks} language={text.language ?? 'th'} textStyle={readStyle(text, readingFont, textSize)} shown={markShown} onChange={showMark} onClose={() => setKeyOpen(false)} />
      ) : null}
      </OnPaper>

      {text && session && !ended && heardFirst && listenGate ? (
        <ReaderPage>
        <ReaderByEar
          text={text}
          lines={toHear}
          unit={unitText.on}
          textStyle={readStyle(text, readingFont, textSize)}
          questions={byEar.questions}
          heard={heardLines.current}
          needed={listenGate}
          playing={shaded}
          onPlayLine={(i) => (shaded === i ? togglePlay() : playLine(i, false))}
          onShow={showText}
          onAnswered={(picks) => {
            const result = byEar.answered(picks);
            if (unitText.on) { if (result) unitText.heard(result); }
            // An easy text heard and answered is listening, whatever is read of it after, and logged however the screen is left.
            else setSession((s) => (s ? listenedOnly(s) : s));
            showText();
          }}
        />
        </ReaderPage>
      ) : null}

      {text && session && !ended && !(heardFirst && listenGate) ? (
        <ReaderPage dock={wordPanel ? SIDE_PANEL_WIDTH : 0}>
        <ScrollView
          ref={scroller}
          // Room under the last control for the jump-to-line pill (ReaderJumpToLine), which floats over the bottom edge.
          contentContainerStyle={{ ...readable, paddingBottom: space.l + space.m + MIN_TAP }}
          onLayout={(e) => { viewHeight.current = e.nativeEvent.layout.height; }}
          onScroll={(e) => { scrollY.current = e.nativeEvent.contentOffset.y; updateLineOff(); }}
          scrollEventThrottle={100}
          // Off while a phrase is dragged, or the scroll takes the finger back on its first move.
          scrollEnabled={!phraseDrag.dragging}
        >
          <View style={{ paddingHorizontal: space.l, paddingTop: space.xl, paddingBottom: space.l, gap: space.l }}>
            <View style={{ gap: space.xs }}>
              <Text accessibilityRole="header" style={{ ...type.cardBack, fontWeight: '700', color: c.text }}>{text.title}</Text>
              <Text style={{ ...type.subhead, color: c.textSecondary }}>
                {earText ? knownShare(text.coverage) : (text.reason === 'own'
                  // A pasted text's topic is its own title, and its coverage is whatever it is, so it's always said.
                  ? ['Your text', listenOnly ? '' : `${Math.round(text.coverage * 100)}% words known`]
                  : [
                    text.episode ? `${text.topic}\nEpisode ${text.episode}` : (text.topic ?? (source.kind === 'topic' ? source.topic.name : source.kind === 'unit' ? source.scene : source.kind === 'past' ? source.text.topic : '')),
                    !listenOnly && underFloor(text) ? `${Math.round(text.coverage * 100)}% words known` : '',
                  ]).filter(Boolean).join('\n')}
              </Text>
              {untranslated(text) ? <Help>{UNTRANSLATED_NOTE}</Help> : null}
              {text.last_time ? (
                <ReadRecap
                  recap={text.last_time.recap}
                  line={text.last_time.line}
                  language={text.language}
                  tapped={tapped?.word ?? null}
                  onTap={(word, x, y) => { haptic.tap(); setTapped({ word, x, y }); }}
                />
              ) : null}
            </View>
            {byEar.result ? <ReaderEarResult result={byEar.result} playing={shaded} onPlayLine={(i) => (shaded === i ? togglePlay() : playLine(i, false))} /> : null}
            {text.stretch.length > 0 || practicedGrammar(text).length > 0 ? (
              <View style={{ gap: space.m }}>
                {text.stretch.length > 0 ? (
                  <ChipRow label="Practice words">
                    {text.stretch.map((w) => <PracticeWordPill key={w} word={w} selected={tapped?.word.text === w} onPress={(x, y) => openPracticeWord(w, x, y)} />)}
                  </ChipRow>
                ) : null}
                {practicedGrammar(text).length > 0 ? (
                  <ChipRow label="Grammar">
                    {practicedGrammar(text).map((g) => <TintPill key={g.id} text={g.name} bg={c.speakerB} fg={c.onSpeakerB} />)}
                  </ChipRow>
                ) : null}
              </View>
            ) : null}
            {text.roles.A || text.roles.B ? (
              <View style={{ gap: space.s }}>
                <Text style={{ ...type.footnote, fontWeight: '600', color: c.textSecondary }}>In this text</Text>
                {(['A', 'B'] as const).map((who) => text.roles[who] ? (
                  <View key={who} style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
                    <Speaker text={text} who={who} size={speakerSize(text, who, true)} />
                    <Text style={{ ...type.body, color: c.text, flexShrink: 1 }}>{text.roles[who]}</Text>
                  </View>
                ) : null)}
              </View>
            ) : null}
            {source.kind === 'past' && !listenOnly && hasAudio ? (
              <ToggleRow label="Hear it again">
                <TextButton label="Listen without the text" onPress={listenWithoutText} />
              </ToggleRow>
            ) : null}
            {listenOnly ? (
              <ToggleRow label={listenGate ? `Listen first. The words show once every line has played ${listenGate === 2 ? 'twice' : 'through'}.` : 'Listening without the text'}>
                <TextButton label={listenGate ? 'Show the text now' : 'Show the text'} onPress={showText} />
              </ToggleRow>
            ) : (
              <>
                {highlight && countOutsideDeck(text) === 0 ? (
                  <Text style={{ ...type.footnote, color: c.textSecondary }}>Every word in this text is in your deck.</Text>
                ) : null}
              </>
            )}
          </View>
          {paras ? paras.map((range, g) => {
            // Listening without the text, a paragraph has nothing to show or tap: no placeholder.
            if (listenOnly) return null;
            const lines = text.lines.slice(range.start, range.end + 1);
            return (
              <View
                key={g}
                onLayout={(e) => {
                  const { y, height } = e.nativeEvent.layout;
                  lineBoxes.current[g] = { y, height };
                }}
                style={{ paddingHorizontal: space.l, paddingBottom: space.l }}
              >
                <View {...phraseDrag.lineProps} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>
                  {lines.map((l, k) => (
                    <React.Fragment key={k}>
                      {wrapGroups(l.words).map((chunk, j, chunks) => (
                        <View key={j} style={{ flexDirection: 'row', alignItems: 'center' }}>
                          {chunk.map((word, m) => (
                            <WordView
                              key={m}
                              word={word}
                              besideNumber={besideNumber(l.words, word)}
                              textStyle={readStyle(text, readingFont, textSize)}
                              grammar={grammarOf(text, word)}
                              flagged={isFlagged(session, word.text)}
                              highlighted={highlight && isOutsideDeck(word)}
                              named={markNames && isName(word)}
                              selected={tapped?.word === word}
                              hidden={hiddenMarks}
                              {...phraseLook(range.start + k, word, l.words)}
                              playing={shaded === range.start + k}
                              spoken={spoken.has(word)}
                              slot={quiz.view(word)}
                              onPress={tap}
                              onLongPress={phraseDrag.begin}
                              viewRef={phraseDrag.wordRef(word)}
                            />
                          ))}
                          {/* The gap before the next sentence trails this one's last chunk, never starts a row of its own:
                              a lone spacer that wrapped to a new row indented that row. */}
                          {j === chunks.length - 1 && k < lines.length - 1
                            ? <View style={{ width: readStyle(text, readingFont, textSize).fontSize * 0.5 }} /> : null}
                        </View>
                      ))}
                    </React.Fragment>
                  ))}
                </View>
                {english ? (
                  <Text style={{ ...type.subhead, color: c.textSecondary, marginTop: space.xs }}>{lines.map((l) => l.english).join(' ')}</Text>
                ) : null}
              </View>
            );
          }) : text.lines.map((line, i) => (
            <View
              key={i}
              onLayout={(e) => {
                const { y, height } = e.nativeEvent.layout;
                lineBoxes.current[i] = { y, height };
              }}
              style={{
                flexDirection: 'row', gap: space.m, paddingHorizontal: space.l, paddingVertical: space.m,
                borderBottomWidth: hairline, borderBottomColor: c.border,
                backgroundColor: shaded === i ? c.fill : undefined,
              }}
            >
              {line.speaker === 'N' ? null : (
                // Centered on the first line of words, which is a word's line height plus its
                // padding and underline border (4.5) tall; the speaker's mark is `speakerSize` tall.
                <View style={{ paddingTop: listenOnly ? 0 : Math.max(0, (readStyle(text, readingFont, textSize).lineHeight + 4.5 - speakerSize(text, line.speaker)) / 2) }}>
                  <Speaker text={text} who={line.speaker} />
                </View>
              )}
              <View style={{ flex: 1 }}>
                {listenOnly ? (
                  // As tall as the speaker's mark beside it, with the name centered in that height.
                  <View style={{ minHeight: line.speaker === 'N' ? undefined : speakerSize(text, line.speaker), justifyContent: 'center', paddingVertical: line.speaker === 'N' ? space.s : 0 }}>
                    <Text style={{ ...type.subhead, color: c.textSecondary }}>
                      {(line.speaker !== 'N' && text.roles[line.speaker]) || `Line ${i + 1}`}
                    </Text>
                  </View>
                ) : (
                  <View {...phraseDrag.lineProps} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>
                    {wrapGroups(line.words).map((group, j) => (
                      // A line breaks only between groups, so punctuation never wraps away from its word.
                      <View key={j} style={{ flexDirection: 'row', alignItems: 'center' }}>
                        {group.map((word, k) => (
                          <WordView
                            key={k}
                            word={word}
                            besideNumber={besideNumber(line.words, word)}
                            textStyle={readStyle(text, readingFont, textSize)}
                            grammar={grammarOf(text, word)}
                            flagged={isFlagged(session, word.text)}
                            highlighted={highlight && isOutsideDeck(word)}
                            named={markNames && isName(word)}
                            selected={tapped?.word === word}
                            hidden={hiddenMarks}
                            {...phraseLook(i, word, line.words)}
                            spoken={spoken.has(word)}
                            slot={quiz.view(word)}
                            onPress={tap}
                            onLongPress={phraseDrag.begin}
                            viewRef={phraseDrag.wordRef(word)}
                          />
                        ))}
                      </View>
                    ))}
                  </View>
                )}
                {/* The translation sits right under the words, above the quiet links. Tap the English again
                    to hide it. With Show English on it's always shown. */}
                {!listenOnly && (english || lineEnglish.includes(i)) ? (
                  <Tappable
                    onPress={() => { haptic.tap(); toggleLineEnglish(i); }}
                    disabled={english}
                    accessibilityRole="button"
                    accessibilityLabel={`Hide translation for line ${i + 1}`}
                    style={{ alignSelf: 'flex-start', marginTop: space.xs }}
                  >
                    <Text style={{ ...type.subhead, color: c.textSecondary }}>{line.english}</Text>
                  </Tappable>
                ) : null}
                {!listenOnly ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s }}>
                    {english || lineEnglish.includes(i) ? null : (
                      <LineLink filled={shaded === i} label="Translation" accessibilityLabel={`Show translation for line ${i + 1}`} onPress={() => toggleLineEnglish(i)} />
                    )}
                    <LineLink
                      filled={shaded === i}
                      label="Explain"
                      accessibilityLabel={explained.includes(i) ? `Hide explanation for line ${i + 1}` : `Explain line ${i + 1}`}
                      expanded={explained.includes(i)}
                      onPress={() => toggleExplained(i)}
                    />
                    <RegisterChip register={line.register} filled={shaded === i} />
                  </View>
                ) : null}
                {!listenOnly && explained.includes(i) ? <LineExplanation api={api} textId={text.id} line={i} grammarChosen={grammarChosen} onGrammarChosen={chooseGrammar} onOpenGrammar={onOpenGrammar} /> : null}
              </View>
              {line.audio ? (
                <LinePlay
                  playing={shaded === i}
                  accessibilityLabel={shaded === i ? `Pause line ${i + 1}` : `Play line ${i + 1}`}
                  onPress={() => (shaded === i ? togglePlay() : playLine(i, false))}
                />
              ) : null}
            </View>
          ))}
          {!listenOnly && choicesView(text, review) ? (
            <View style={{ paddingHorizontal: space.l, paddingBottom: space.l }}>
              <ReadChoices choices={text.choices ?? []} chosen={chosen} textStyle={readStyle(text, readingFont, textSize)} onChoose={review ? null : choose} error={choiceError} showEnglish={english} />
            </View>
          ) : null}
          {review ? null : (
            <View style={{ padding: space.l }}>
              {/* With the words hidden, nothing has been read, so Done waits for some audio to have played. */}
              <Button label="Done" disabled={listenOnly && session.audioSpeed === null} onPress={() => {
                const end = () => {
                  pausePlayback();
                  if (listenOnly) setSession((s) => (s ? listenedOnly(s) : s));
                  const questions = unitText.on ? readingQuestions(text) : byEar.result ? [] : buildCheck(text, session);
                  setCheck(questions);
                  setEnded(true);
                  // A unit's text goes straight on to its questions: they're the unit check's Reading.
                  if (unitText.on && questions.length) { setCheckPicks({}); setChecking(true); }
                  else if (unitText.willAsk(!!problem)) unitText.ask();
                };
                // Finishing a story's episode logs it as read, and the server then writes the next
                // one, so a stray tap on Done is asked about first.
                if (source.kind === 'shelf' && (text.episode ?? 0) > 0) {
                  Alert.alert(`Finish episode ${text.episode}?`, `This saves it as read and starts writing episode ${(text.episode ?? 0) + 1}.`, [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Finish', onPress: end },
                  ]);
                } else end();
              }} />
            </View>
          )}
        </ScrollView>
        {!listenOnly && lineOff && current !== null ? <ReaderJumpToLine line={current + 1} side={lineOff} onPress={followCurrent} /> : null}
        </ReaderPage>
      ) : null}

      {text && session && ended && checking ? (
        <ReaderCheck
          api={api}
          text={text}
          questions={check}
          picks={checkPicks ?? {}}
          textStyle={readStyle(text, readingFont, textSize)}
          onPick={(key, pick) => setCheckPicks((prev) => ({ ...prev, [key]: pick }))}
          onPlayWord={onPlayWord}
          doneLabel={unitText.willAsk(!!problem) ? 'Next' : undefined}
          onDone={() => {
            setChecking(false);
            if (!unitText.on) return;
            unitText.read(check, checkPicks ?? {});
            if (unitText.willAsk(!!problem)) unitText.ask();
          }}
        />
      ) : null}

      {text && session && ended && !checking ? (
        <ReaderEnd text={text} session={session} seconds={seconds} check={check} picks={checkPicks} problem={unsent} steer={steer} onStartCheck={() => { setCheckPicks((prev) => prev ?? {}); setChecking(true); }} />
      ) : null}

      <OnPaper>
      <GlossPopover
        tapped={tapped}
        sentence={tapped ? text?.lines.find((l) => l.words.includes(tapped.word))?.words : undefined}
        docked={wordPanel}
        characters={text?.xray}
        onXray={text?.xray?.length ? () => { setTapped(null); setXrayOpen(true); } : undefined}
        language={spokenLanguage(text?.language)}
        wordLanguage={text?.language}
        // The line the word is in tells Claude which sense is meant; a recap's word is in "Last time"'s line.
        meaningLookup={text ? (word) => api.wordMeaning(text.language, word.text, text.lines.find((l) => l.words.includes(word))?.english ?? (text.last_time?.line?.words.includes(word) ? text.last_time.line.english : undefined)) : undefined}
        grammar={tapped && text ? grammarOf(text, tapped.word) : null}
        api={api}
        grammarChosen={grammarChosen}
        onGrammarChosen={chooseGrammar}
        flagged={tapped && session ? isFlagged(session, tapped.word.text) : false}
        // The phrase popup on this one word: its explanation in this line, with the question field open. The popover is a modal, so it closes first.
        onAsk={text && tapped && !problem && !listenOnly && locate(text.lines, tapped.word) ? () => {
          const at = locate(text.lines, tapped.word);
          setTapped(null);
          if (at) setPhrase({ start: at, end: at });
          setAskOnOpen(true);
        } : null}
        onToggleFlag={review ? null : () => { if (tapped) setSession((s) => (s ? toggleFlag(s, tapped.word.text) : s)); }}
        onReveal={() => { if (tapped) setSession((s) => (s ? lookUp(s, tapped.word.text) : s)); }}
        onQuizAnswer={(right, picked) => { if (tapped?.guess?.quiz) { const answer = { quiz: tapped.guess.quiz, picked }; setSession((s) => (s ? answerQuiz(s, tapped.word.text, right, answer) : s)); } }}
        onPlay={() => {
          if (!tapped || !text) return;
          // The word and the line would talk over each other.
          pausePlayback();
          onPlayWord(tapped.word.text, text.language, saidAs(text.language, tapped.word.text, tapped.word.translit));
        }}
        // A word of "Last time" isn't in the text's lines, so there's no phrase to start from it.
        noDeckFor={mining || !text ? undefined : glossInfo(text.language).name}
        onAddToDeck={mining && tapped && !tapped.word.deck && tapped.word.status !== 'name' ? () => {
          // The popover is a modal, so it closes before the note editor opens over the reader.
          const word = tapped.word.text;
          setTapped(null);
          // The line it was read in goes with it, with the line's recording (src/reader/heardLine.ts).
          const line = text ? text.lines.findIndex((l) => l.words.includes(tapped.word)) : -1;
          const heard = text && line >= 0 ? heardIn(text, line, text.lines[line].words.indexOf(tapped.word)) : null;
          void mining.onAdd(word, tapped.word.gloss ?? "", tapped.word, heard).then((saved) => {
            // In the deck now, so no longer marked unknown.
            if (saved) setSession((s) => (s && isFlagged(s, word) ? toggleFlag(s, word) : s));
          });
        } : null}
        onClose={() => setTapped(null)}
      />
      {quiz.current ? (
        <ReaderFormQuiz key={quiz.current.key} api={api} language={spokenLanguage(text?.language) ?? 'th'} textId={quiz.current.textId} line={quiz.current.line} word={quiz.current.word} before={quiz.current.before} after={quiz.current.after} onSettle={quiz.settle} onClose={quiz.close} />
      ) : null}
      {/* The selected phrase's explanation, keyed by the phrase so a new one asks again. */}
      {text && phrase && phraseAnchor && !listenOnly && !phraseDrag.dragging ? (
        <PhraseExplanation
          key={`${phraseRange(phrase).from.line}:${phraseRange(phrase).to.line}:${phraseText(text.lines, phrase)}`}
          source={textPhrase(api, text.id, phraseRange(phrase).from.line, phraseRange(phrase).to.line, phraseText(text.lines, phrase))}
          phrase={phraseText(text.lines, phrase)}
          heard={phraseHeard(text, phrase)}
          anchor={phraseAnchor}
          mining={mining}
          dock={wordPanel ? SIDE_PANEL_WIDTH : 0}
          askFirst={askOnOpen}
          onClose={() => setPhrase(null)}
        />
      ) : null}
      </OnPaper>
    </Screen>
  );
}

/** The reading size for a text's language. */
export function readStyle(text: ReaderText, font: AppFont, textSize: TextSize) {
  const language = text.language ?? 'th';
  const info = glossInfo(language);
  const fontSize = scaledFontSize(info.fontSize, textSize);
  return { fontSize, lineHeight: fontSize * info.lineHeight, font: readFont(language, font) };
}
