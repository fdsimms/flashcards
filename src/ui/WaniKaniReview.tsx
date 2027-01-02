import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { Stack, useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, Keyboard, Linking, Pressable, ScrollView, useColorScheme, useWindowDimensions, View, type TextInputInstance } from 'react-native';
import { showActionSheet } from './actionSheet';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { studyDayStart } from '../core/day';
import { steadyBuild, type SteadyCache } from '../core/steady';
import { checkMeaning, checkReading, type Verdict } from '../wanikani/answers';
import { problemText, WaniKaniError, type WaniKaniApi, type WaniKaniUser } from '../wanikani/api';
import { withPending } from '../wanikani/synonyms';
import { toKana } from '../core/kana';
import { offlineText } from '../wanikani/offline';
import { canSkip } from '../wanikani/skipped';
import { droppedText, lessonsToday } from '../wanikani/prefs';
import { audioFileName, audioFor } from '../wanikani/production';
import {
  buildSession, canAskLater, canMarkCorrect, canSaveMeaning, canUndo, currentQuestion, isTyped, questionMode, remaining, sessionItems, sessionProgress, startStudy, type QuestionKind, type Session, type TypedKinds,
  canCredit, dropItem, missedItems, studyAnswer, studyCredit, studyAskLater, studyFlush, studyUndo, wrongSoFar, lastAnswered, type Study,
} from '../wanikani/session';
import { nextStage, outcomeText, stageChange, type StageChange } from '../wanikani/srs';
import { stackSlots } from '../wanikani/stagePopups';
import { localAudioUri } from '../wanikani/storage';
import { madeOf, SUBJECT_TYPE_NAMES, withComponents, type Assignment, type Subject } from '../wanikani/subjects';
import { keyboardPadding } from './useKeyboardInset';
import { useCardUp } from './useCardUp';
import { useReservedKeyboard } from './useReservedKeyboard';
import { WaniKaniFooterSkeleton, WaniKaniSkeleton } from './WaniKaniSkeleton';
import { haptic } from './haptics';
import { AnswerButton } from './AnswerButton';
import { Button, Loading, Screen, Text, TextInput } from './kit';
import { LessonsPausedNote } from './LessonsPausedNote';
import { Reveal } from './motion';
import { CountCard, CountsRow } from './ReviewCounts';
import { buttonHaptic, LastAnswerLine, useLastAnswer, type LastAnswer } from './ChangeRating';
import { FOOTER_BUTTON_HEIGHT, REVIEW_FOOTER_STYLE } from './ReviewFooter';
import { cardMargins, useAnswerFlash } from './SwipeCard';
import type { WaniKaniState } from './useWaniKani';
import { useWaniKaniAnswers } from './waniKaniAnswers';
import { WaniKaniUpcoming } from './WaniKaniUpcoming';
import { buttonShape, hairline, radius, smooth, space, type, useTheme, readable, footerGap } from './theme';
import { useHeaderInset } from './useHeaderInset';

/** The room a note over the question band takes (up to two lines), kept clear under what's on the card. */
const noteRoom = (fontScale: number) => 2 * type.subhead.lineHeight * fontScale + 4 * space.s;

/** How opaque the answer flash starts on WaniKani's saturated subject-colored card (Review's neutral card uses the default). */
const WK_FLASH_PEAK = 0.8;
import { useMiniCram } from './useMiniCram';
import { startIdleSession } from './listeningAudio';
import { useOutputWake } from './useOutputWake';
import { trackPlayer, playTracked } from './useSoundingButton';
import { StagePopup } from './StagePopup';
import { useStagePopups } from './useStagePopups';
import { SessionTiles } from './ReviewSessionSummary';
import { WaniKaniMissList } from './WaniKaniMisses';
import { BAND_HEIGHT, hasMnemonicPanel, MnemonicsPanel, SubjectCard, type CornerLabels, type WrongActions } from './WaniKaniCard';

/** What a session is built from: WaniKani itself, or the offline copy when it can't be reached. */
interface Source {
  user: WaniKaniUser;
  reviews: Assignment[];
  lessons: Assignment[];
  started: number;
  apprentice: number;
  subjects: (ids: number[]) => Promise<Subject[]>;
  synonyms: (ids: number[]) => Promise<Map<number, string[]>>;
  /** When the offline copy was made, when the session comes from it. */
  savedAt?: Date;
}

/** How long the study screen waits on WaniKani before it says so and offers Try again, instead of showing a spinner with nothing behind it (ms). */
const LOAD_TIMEOUT_MS = 40_000;
/** How long the done screen waits before it reads the lessons a second time when the first read found none (ms). */
const LESSONS_RECHECK_MS = 3000;

/** `read`, or a `WaniKaniError('unavailable')` when it hasn't finished in `LOAD_TIMEOUT_MS`. */
function withTimeout<T>(read: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new WaniKaniError('unavailable')), LOAD_TIMEOUT_MS); });
  return Promise.race([read, late]).finally(() => clearTimeout(timer));
}

async function source(api: WaniKaniApi, wanikani: WaniKaniState): Promise<Source> {
  const copy = () => {
    const d = wanikani.offlineData();
    if (!d) return null;
    return {
      user: d.user, reviews: d.reviews, lessons: d.lessons, started: d.started, apprentice: d.apprentice, savedAt: d.savedAt,
      subjects: async (ids: number[]) => ids.flatMap((id) => d.subjects.get(id) ?? []),
      synonyms: async (ids: number[]) => new Map(ids.flatMap((id): [number, string[]][] => (d.synonyms.has(id) ? [[id, d.synonyms.get(id)!]] : []))),
    };
  };
  // Already known to be out of reach: no waiting on requests that won't be answered.
  if (wanikani.offline) {
    const d = copy();
    if (d) return d;
  }
  try {
    // Read before and after: one sent while WaniKani's list was being read may or may not be in it.
    const waitingBefore = wanikani.unsentAssignments();
    const user = wanikani.user ?? await api.user();
    const [reviews, lessons, started, apprentice] = await Promise.all([
      api.reviewsAvailable(user.maxLevel), api.lessonsAvailable(user.maxLevel),
      api.lessonsStartedSince(studyDayStart(new Date(), wanikani.dayStartsAtHour)),
      api.apprenticeCount(user.maxLevel),
    ]);
    // An answer still waiting to be sent hasn't reached WaniKani, which lists its item as up: it's
    // left out, as the offline copy leaves it out, so it isn't asked (and logged) a second time.
    const waiting = new Set([...waitingBefore, ...wanikani.unsentAssignments()]);
    return {
      user, reviews: reviews.filter((a) => !waiting.has(a.id)), lessons: lessons.filter((a) => !waiting.has(a.id)), started, apprentice,
      subjects: api.subjects, synonyms: api.synonyms,
    };
  } catch (e) {
    const d = e instanceof WaniKaniError && e.problem !== 'unavailable' ? null : copy();
    if (d) return d;
    throw e;
  }
}

/**
 * Studies WaniKani, as a deck: today's reviews, then, once they're done and the answers are sent and
 * the counts read again, today's lessons (the Apprentice limit is checked against that fresh count, so
 * the reviews just finished are counted). The two are separate sessions on screen but one flow: lessons
 * follow the reviews without a tap. Answers are typed or rated
 * (WaniKani's options), checked here, and sent to WaniKani as each item finishes, the latest held
 * back so it can be undone (src/wanikani/session.ts). WaniKani does the scheduling.
 */
export function WaniKaniReview({ wanikani, onDone, onOptions }: { wanikani: WaniKaniState; onDone: () => void; onOptions: () => void }) {
  const c = useTheme();
  const { fontScale } = useWindowDimensions();
  const dark = useColorScheme() === 'dark';
  const { api, prefs, srs, send, seenDropped, skip, changeSynonym, synonymsWithPending } = wanikani;
  const [subjects, setSubjects] = useState<Map<number, Subject>>(new Map());
  const [synonyms, setSynonyms] = useState<Map<number, string[]>>(new Map());
  const [study, setStudy] = useState<Study | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loads, setLoads] = useState(0);
  // Reviews and lessons are separate sessions: the lessons one follows the reviews on its own (see "from reviews into lessons").
  const [lessonsOnly, setLessonsOnly] = useState(false);
  const [kind, setKind] = useState<'reviews' | 'lessons'>('reviews');
  // What the lessons are, once this session is done: how many are offered, and whether the Apprentice limit holds them back.
  const [next, setNext] = useState<{ lessons: number; held: boolean; apprentice: number }>({ lessons: 0, held: false, apprentice: 0 });
  // The current question's state: the answer shown, what was typed, and how it was judged.
  const [revealed, setRevealed] = useState(false);
  const [typed, setTyped] = useState('');
  // What the box holds right now, written by the keystroke itself. A Check tap that lands before the screen has
  // re-rendered runs `check` from the previous render, where `typed` is still the text from before the last keys.
  const typedNow = useRef('');
  // Set when a check has judged the current question, so a second tap on the same render can't judge it again.
  const judged = useRef(false);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [retry, setRetry] = useState<string | null>(null);
  // An item marked to come back a few more times this session, by assignment id (src/core/miniCram.ts), and the
  // question it was last asked, which its returns ask again. Practice: nothing is sent to WaniKani or kept for undo.
  const cram = useMiniCram();
  const cramKind = useRef(new Map<string, QuestionKind>());
  // When the offline copy this session was built from was made; null when it came from WaniKani.
  const [copySavedAt, setCopySavedAt] = useState<Date | null>(null);
  const dropped = useWaniKaniAnswers('dropped');
  // How many refused answers this screen has said were dropped: marked seen as it closes.
  const shownDropped = useRef(0);
  // The stage popups for the latest answers: a new one stacks over the ones still showing, each on its own timer.
  const popups = useStagePopups();
  // The popup a typed answer showed when it was judged, so a different answer can take it down again.
  const checkPopup = useRef<number | null>(null);
  const showStage = (change: StageChange) => popups.show(change);
  // What a button on the Last answer line just did, said there for a moment (ChangeRating.tsx). The line itself is read from the study.
  const lastLine = useLastAnswer();
  // A miss that moves the item into a lower group says so at once, not when the item finally finishes.
  // A second miss shows again only if it drops a further group.
  const missPopup = (assignmentId: number, from: Study | null = study): number | null => {
    const it = from?.session.items[assignmentId];
    if (!from || !it || it.lesson) return null;
    const sys = srs.get(subjects.get(it.subjectId)?.srsId ?? 1);
    const w = wrongSoFar(from.session, assignmentId);
    const change = stageChange(it.srsStage, w + 1, sys);
    const before = stageChange(it.srsStage, w, sys);
    return change && change.group !== before?.group ? showStage(change) : null;
  };

  // Whatever is held when the screen closes goes to WaniKani then, and the deck list's counts are read again.
  const studyRef = useRef(study);
  studyRef.current = study;
  useEffect(() => () => {
    // Before sending, so any refused in this last send are still shown on the deck list.
    seenDropped(shownDropped.current);
    if (studyRef.current) send(studyFlush(studyRef.current).send);
    wanikani.refresh(true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // And when the app is left: the held answer is only in this screen's memory, so one closed from
  // the app switcher (or dropped by iOS in the background) lost it, and the item came back as a
  // review. Once it's sent it can't be undone, so leaving the app ends Undo for that answer.
  const sendRef = useRef(send);
  sendRef.current = send;
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'background' || !studyRef.current?.held) return;
      const closed = studyFlush(studyRef.current);
      sendRef.current(closed.send);
      setStudy(closed.study);
    });
    return () => sub.remove();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!api) return;
    let gone = false;
    setError(null);
    (async () => {
      try {
        const src = await withTimeout(source(api.urgent(), wanikani));
        const { user, started, apprentice } = src;
        // Skipped and handed-off words are left out of both (`shown`), so a skipped word's lesson isn't offered either.
        const reviews = wanikani.shown(src.reviews);
        const lessons = wanikani.shown(src.lessons);
        // Reviews first; lessons only when none are up or they were asked for.
        const lessonKind = lessonsOnly || reviews.length === 0;
        const offered = lessonsToday(lessons.length, prefs.newPerDay, started);
        const lessonCount = lessonsToday(lessons.length, prefs.newPerDay, started, apprentice, prefs.maxApprentice);
        const held = lessonCount === 0 && offered > 0;
        // With the radicals and kanji they're made of, for the "Made of" row: one more batched read.
        const own = await withTimeout(src.subjects((lessonKind ? lessons : reviews).map((a) => a.subjectId)));
        const read = new Map((await withTimeout(withComponents(own, src.subjects))).map((s) => [s.id, s]));
        const items = lessonKind ? sessionItems([], lessons, read, lessonCount) : sessionItems(reviews, [], read, 0);
        // The user's own synonyms count as right answers when typing; without them, only WaniKani's do.
        const typed: TypedKinds = { meaning: prefs.typeMeaning, reading: prefs.typeReading };
        const syn = typed.meaning ? await withTimeout(src.synonyms(items.map((i) => i.subjectId))).catch(() => new Map<number, string[]>()) : new Map<number, string[]>();
        if (gone) return;
        setSubjects(read);
        // Saved on this phone and not sent yet counts too.
        setSynonyms(new Map(items.map((i): [number, string[]] => [i.subjectId, synonymsWithPending(i.subjectId, syn.get(i.subjectId) ?? [])])));
        setCopySavedAt(src.savedAt ?? null);
        setKind(lessonKind ? 'lessons' : 'reviews');
        setNext({ lessons: lessonKind ? 0 : lessonCount, held, apprentice });
        setStudy(startStudy(buildSession(items, { mode: questionMode(typed, prefs.separate), lessonBatch: user.lessonBatch }), typed));
      } catch (e) {
        if (gone) return;
        const why = e instanceof WaniKaniError ? e.problem : 'unavailable';
        setError(why === 'unavailable' && !wanikani.offlineData() ? `${problemText(why)} No offline copy has been saved yet: Franki makes one each time it reaches WaniKani.` : problemText(why));
      }
    })();
    return () => { gone = true; };
  }, [api, loads, lessonsOnly]); // eslint-disable-line react-hooks/exhaustive-deps

  // The typing box sits in the footer, so the screen is padded by the keyboard, as in Review.
  const insets = useSafeAreaInsets();
  const header = useHeaderInset();

  // One player for WaniKani's recordings, released when the screen closes. It reports to `sounding`,
  // which is how `wake` tells a word played right after another from one after a quiet stretch.
  const player = useRef<AudioPlayer | null>(null);
  const untrackPlayer = useRef<(() => void) | null>(null);
  useEffect(() => () => { untrackPlayer.current?.(); untrackPlayer.current = null; player.current?.remove(); player.current = null; }, []);
  const wake = useOutputWake();
  // Only the latest request plays: one still waiting on the headphones to wake gives way to a newer one.
  const playSeq = useRef(0);
  // The recording kept on this phone when there is one (offline.ts), else WaniKani's.
  const audioUrl = (s: Subject | undefined) => {
    const a = s && audioFor(s);
    return a ? localAudioUri(audioFileName(s.id, a)) ?? a.url : undefined;
  };
  const play = useCallback(async (url: string | undefined) => {
    if (!url) return;
    // Bluetooth headphones that have been quiet lose the start of the next sound, all of a word (useOutputWake).
    const mine = ++playSeq.current;
    await wake();
    if (mine !== playSeq.current) return;
    await startIdleSession();
    if (mine !== playSeq.current) return;
    if (!player.current) {
      player.current = createAudioPlayer(null, { keepAudioSessionActive: true });
      untrackPlayer.current = trackPlayer(player.current);
    }
    player.current.replace({ uri: url });
    playTracked(player.current);
  }, [wake]);

  const session = study?.session;
  const question = session ? currentQuestion(session) : undefined;
  useCardUp(!!question);
  const item = question && session ? session.items[question.assignmentId] : undefined;
  const subject = item ? subjects.get(item.subjectId) : undefined;
  const progress = question && session ? session.progress[question.assignmentId] : undefined;
  const left = session ? remaining(session) : { reviews: 0, lessons: 0 };

  // ==== from reviews into lessons ====
  // When the last review is answered: send what's held, read WaniKani again, and only then decide how many
  // lessons fit under the Apprentice limit. The counts the session was built from are from before these
  // reviews, so using them said "25 of 25" when the reviews had just moved items to Guru.
  const advancing = useRef<Study | null>(null);
  // Not the effect's own cleanup: replacing the study above re-runs the effect, which must not cancel this read.
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);
  const [advanced, setAdvanced] = useState(false);
  useEffect(() => {
    if (!api || !study || question || kind !== 'reviews' || advancing.current === study) return;
    // The held answer goes now, so Undo ends for it: the study is replaced by the flushed one, which is not run again.
    const flushed = studyFlush(study);
    advancing.current = flushed.study;
    setStudy(flushed.study);
    (async () => {
      send(flushed.send);
      await wanikani.refresh(true);
      try {
        // WaniKani can take a few seconds to list the lessons these reviews unlocked, so an empty answer is read once more.
        let src = await withTimeout(source(api.urgent(), wanikani));
        if (!wanikani.shown(src.lessons).length) {
          await new Promise((resolve) => setTimeout(resolve, LESSONS_RECHECK_MS));
          if (!mounted.current) return;
          src = await withTimeout(source(api.urgent(), wanikani));
        }
        const lessons = wanikani.shown(src.lessons);
        const offered = lessonsToday(lessons.length, prefs.newPerDay, src.started);
        const count = lessonsToday(lessons.length, prefs.newPerDay, src.started, src.apprentice, prefs.maxApprentice);
        if (!mounted.current) return;
        // The done screen offers them (Start lessons); they don't begin on their own.
        setNext({ lessons: count, held: count === 0 && offered > 0, apprentice: src.apprentice });
      } catch {
        // Not reached: the done screen stays, and the next visit reads the counts again.
      }
      if (mounted.current) setAdvanced(true);
    })();
  }, [study, question, kind]); // eslint-disable-line react-hooks/exhaustive-deps
  // Lessons have no step after them, so when the last one is done the held answer goes and the counts are read again here, rather than only as the screen closes.
  const lessonsFlushed = useRef<Study | null>(null);
  useEffect(() => {
    if (!api || !study || question || kind !== 'lessons' || lessonsFlushed.current === study) return;
    const flushed = studyFlush(study);
    lessonsFlushed.current = flushed.study;
    setStudy(flushed.study);
    send(flushed.send);
    void wanikani.refresh(true);
  }, [study, question, kind]); // eslint-disable-line react-hooks/exhaustive-deps
  const lesson = question?.kind === 'lesson';
  const asksMeaning = question?.kind === 'meaning' || question?.kind === 'both';
  const asksReading = question?.kind === 'reading' || question?.kind === 'both';
  // The answer side shows only what this question asked. An item's meaning and reading are separate
  // questions, and showing one's answer on the other's card gives that answer away when it comes up
  // (a missed question is asked again a few cards later), even if this item has already had it right.
  const showMeaning = lesson || (revealed && asksMeaning);
  const showReading = lesson || (revealed && asksReading);

  // A typed question keeps the keyboard up through its verdict and into the next typed question. It is
  // dismissed only by a question that isn't typed (Show answer), and comes back with the next typed one, which
  // has its room from the start (`useReservedKeyboard`).
  const typedQuestion = !!question && !lesson && isTyped(study!.typed, question.kind);
  const questionKey = question && session ? `${question.assignmentId}:${question.kind}:${session.finished.length}` : '';
  // Not animated: the card and the footer go straight to their places.
  const keyboard = useReservedKeyboard(typedQuestion && !revealed ? questionKey : '', 'wanikani', false);
  const keyboardPad = keyboardPadding(keyboard, insets.bottom);

  // ==== keeping the keyboard up ====
  // One answer box serves every typed question, and anything that takes focus from it is undone: iOS drops the
  // keyboard when a box unmounts, when a sheet or alert opens over it, and when the screen is left and come back to.
  const answerBox = useRef<TextInputInstance>(null);
  // True while one of this screen's own sheets or alerts is open: focus is not pulled back until it closes.
  const modalOpen = useRef(false);
  const screenFocused = useRef(true);
  const wantsKeyboard = useRef(false);
  wantsKeyboard.current = typedQuestion;
  const refocus = useCallback(() => {
    requestAnimationFrame(() => {
      if (wantsKeyboard.current && screenFocused.current && !modalOpen.current) answerBox.current?.focus();
    });
  }, []);
  // A sheet that gives focus back when it closes, whichever button closed it. `onPick` returns false when the
  // pick leaves the screen or the app, which has nothing to focus.
  const showSheet = (config: Parameters<typeof showActionSheet>[0], onPick: (i: number) => boolean | void) => {
    modalOpen.current = true;
    showActionSheet(config, (i) => {
      modalOpen.current = false;
      if (onPick(i) !== false) refocus();
    });
  };
  useFocusEffect(useCallback(() => {
    screenFocused.current = true;
    refocus();
    return () => { screenFocused.current = false; };
  }, [refocus]));
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') refocus(); });
    return () => sub.remove();
  }, [refocus]);
  // The next typed question starts empty in the same box, so any text the keyboard is still holding back goes too.
  useEffect(() => {
    answerBox.current?.clear();
    refocus();
  }, [questionKey, refocus]);

  // The mnemonics panel over the card; it belongs to one question, so every move to another closes it.
  const [panel, setPanel] = useState(false);
  const resetQuestion = () => {
    setPanel(false);
    setRevealed(false);
    setTyped('');
    typedNow.current = '';
    judged.current = false;
    setVerdict(null);
    setRetry(null);
  };

  // Time on each item, for Stats: from when each question came up to its answer, at most a minute
  // a question (as Anki caps an answer's time), added up over the item's questions.
  const shownAt = useRef(Date.now());
  const itemMs = useRef(new Map<number, number>());
  useEffect(() => { shownAt.current = Date.now(); }, [question, study?.session.queue.length]);

  // The session last answered from: two taps before a re-render would both answer it, sending the
  // held answer to WaniKani and logging it twice.
  const answeredFrom = useRef<Study | null>(null);
  // The card washes green or red as an answer is given, as Review's does. Its card is a saturated subject
  // color (blue, pink, purple), where Review's neutral peak barely shows, so it starts stronger.
  const answerFlash = useAnswerFlash(WK_FLASH_PEAK);
  // `back` is the study with the last answer taken off, for Change to Good or Again: that question is answered again in the same step.
  const answer = (correct: boolean, back?: Study) => {
    if (!study || answeredFrom.current === study) return;
    const from = back ?? study;
    const asked = currentQuestion(from.session);
    if (!asked) return;
    answeredFrom.current = study;
    if (back) buttonHaptic(correct ? 3 : 1);
    else haptic.answer();
    // A typed answer flashed when it was checked; flash again only when this answer differs from that verdict (or none was typed).
    const shownAtCheck = !back && !!verdict && verdict.result === (correct ? 'correct' : 'wrong');
    if (!shownAtCheck) answerFlash.flash(correct ? 3 : 1);
    // A changed answer's time was counted when it was first given.
    const ms = (itemMs.current.get(asked.assignmentId) ?? 0) + (back ? 0 : Math.min(60_000, Date.now() - shownAt.current));
    itemMs.current.set(asked.assignmentId, ms);
    const r = studyAnswer(from, correct, new Date());
    // The outcome this answer made (if it finished an item) is the one now held: it gets the item's time.
    const held = r.study.held ? { ...r.study.held, takenMs: ms } : null;
    send(r.send);
    setStudy({ ...r.study, held });
    // An item that crossed into another stage group says so, by what WaniKani will do with this answer.
    const outcome = r.study.held;
    const change = outcome?.kind === 'review' ? stageChange(outcome.srsStage, outcome.wrongMeaning + outcome.wrongReading, srs.get(subjects.get(outcome.subjectId)?.srsId ?? 1)) : null;
    // A typed answer already showed its popup when it was judged (a rise when it finished the item, a
    // drop when it missed): leave that one up. A marked-correct answer or a button press shows it now.
    // The popup of the check, if there was one and this answer differs from it, comes down.
    const shownBefore = back ? null : checkPopup.current;
    checkPopup.current = null;
    if (!shownAtCheck) {
      if (shownBefore !== null) popups.hide(shownBefore);
      if (change?.up) showStage(change);
      else if (!correct) missPopup(asked.assignmentId, from);
    }
    if (!currentQuestion(r.study.session)) haptic.success();
    else if (change) change.burned ? haptic.success() : haptic.select();
    // A marked item whose return is due comes up before the next question.
    const id = String(asked.assignmentId);
    cramKind.current.set(id, asked.kind);
    const due = cram.answered(id, correct ? 3 : 1, !currentQuestion(r.study.session), cramUsable(r.study.session));
    // A change made from the line leaves the question on screen as it was (what's typed, a verdict), when it's still the one up.
    const now = currentQuestion(r.study.session);
    const stays = !!back && !due && !cram.showing && !!question && now?.assignmentId === question.assignmentId && now.kind === question.kind;
    if (!stays) resetQuestion();
  };

  /** Whether a return may show this item: it's still in the session and its word is loaded. */
  const cramUsable = (sess: Session) => (id: string) => {
    const it = sess.items[Number(id)];
    return !!it && subjects.has(it.subjectId);
  };

  /** Missed it or Got it on a return: nothing is sent or scheduled, and it isn't in undo. */
  const answerReturn = (id: string, got: boolean) => {
    if (!study) return;
    haptic.answer();
    answerFlash.flash(got ? 3 : 1);
    cram.returned(id, got, !currentQuestion(study.session), cramUsable(study.session));
    resetQuestion();
  };

  /** Takes the last answer off the study, with whatever it did besides. Null when there's nothing to take back. */
  const takeBack = (): Study | null => {
    // Not from the session an answer was just given from (a tap landing before the screen has
    // drawn that answer): its held outcome has gone to WaniKani, and undoing from it would take
    // back the answer before, which can't be taken back.
    if (study && answeredFrom.current === study) return null;
    const back = study && studyUndo(study);
    if (!back) return null;
    // Undoing the answer that saved a synonym takes the synonym back too.
    const saved = savedFrom.current;
    if (saved && back.session.queue === saved.queue) {
      savedFrom.current = null;
      changeSynonym({ subjectId: saved.subjectId, synonym: saved.synonym, remove: true });
      setSynonyms((m) => new Map(m).set(saved.subjectId, withPending(saved.subjectId, m.get(saved.subjectId) ?? [], [{ subjectId: saved.subjectId, synonym: saved.synonym, remove: true }])));
    }
    cram.clearShowing();
    checkPopup.current = null;
    popups.hideAll();
    return back;
  };

  const undo = () => {
    const back = takeBack();
    if (!back) return;
    haptic.tap();
    answeredFrom.current = null;
    setStudy(back);
    resetQuestion();
  };

  // ==== the Last answer line ====
  const answered = study ? lastAnswered(study) : null;
  const answeredSubject = answered ? subjects.get(study!.session.items[answered.assignmentId].subjectId) : undefined;
  const last: LastAnswer | null = answered ? {
    cardId: String(answered.assignmentId), rating: answered.correct ? 3 : 1,
    word: answeredSubject?.characters ?? answeredSubject?.meanings[0]?.meaning,
  } : null;
  const undoLine = () => {
    buttonHaptic();
    undo();
    lastLine.announce('undone');
  };
  // Change to Good or Again: take the last answer back and answer the same question again, in one step.
  const changeLine = (to: number) => {
    const back = takeBack();
    if (!back) return;
    answer(to === 3, back);
    lastLine.announce(to === 3 ? 'good' : 'again');
  };
  // Over the buttons, and there when empty, so the card keeps one height.
  const withLine = (buttons: React.ReactNode) => (
    <View style={{ gap: footerGap(c) }}>
      <LastAnswerLine last={last} notice={lastLine.notice} onUndo={undoLine} onChange={changeLine} />
      {buttons}
    </View>
  );

  // Moves the question to the back of its pile without answering it, so nothing is counted wrong.
  const later = () => {
    if (!study) return;
    answeredFrom.current = null;
    // From the study as it is now, not this render's: leaving the app with the menu open sends the
    // held answer, and the older study would bring it back to be sent and logged twice.
    setStudy((s) => (s ? studyAskLater(s) : s));
    resetQuestion();
  };

  const reveal = () => {
    Keyboard.dismiss();
    setRevealed(true);
    if (prefs.autoplay && asksReading) play(audioUrl(subject));
  };

  // A lesson shows the answer at once, so a word's recording plays as it comes up, as it does on reveal.
  const lessonKey = lesson && subject && session ? `${subject.id}:${session.finished.length}:${session.queue.length}` : null;
  useEffect(() => {
    if (lessonKey && prefs.autoplay) play(audioUrl(subject));
  }, [lessonKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const check = () => {
    if (!subject || !question) return;
    if (verdict) return answer(verdict.result === 'correct');
    if (judged.current) return;
    const typed = typedNow.current;
    // Check stays tappable even when `typed` is empty: iOS can hold text from the Japanese keyboard back
    // until it's confirmed, so an empty `typed` doesn't mean an empty field. Say what to do instead of dimming.
    if (!typed.trim()) {
      setRetry(question.kind === 'reading' ? 'Type the reading, then press Check.' : 'Type the meaning, then press Check.');
      return;
    }
    const own = synonyms.get(subject.id) ?? [];
    const v = question.kind === 'reading' ? checkReading(subject, typed, own) : checkMeaning(subject, own, typed);
    if (v.result === 'retry') {
      // The right answer to the item's other question, typed in this box: that question counts as answered
      // when it is still waiting, and this one stays up.
      if (study && v.credit && canCredit(study.session, v.credit)) {
        const credit = v.credit;
        setStudy((s) => (s ? studyCredit(s, credit) : s)); // the study as it is now, as `later` does
        setTyped('');
        typedNow.current = '';
        setRetry(v.credit === 'reading' ? 'Counted as the reading. Now type the meaning.' : 'Counted as the meaning. Now type the reading.');
        return;
      }
      setRetry(v.message);
      return;
    }
    setRetry(null);
    judged.current = true;
    setVerdict(v);
    setRevealed(true);
    // The flash comes with the check, not with the Next press after it.
    answerFlash.flash(v.result === 'correct' ? 3 : 1);
    if (v.result === 'correct') {
      haptic.select();
      // The stage popup comes with the right answer, not with the Next press after it.
      const q = question;
      const it = study?.session.items[q.assignmentId];
      const pr = study?.session.progress[q.assignmentId];
      const finishesItem = q.kind === 'both' || (q.kind === 'meaning' ? pr?.reading : pr?.meaning);
      if (study && it && !it.lesson && finishesItem) {
        const change = stageChange(it.srsStage, wrongSoFar(study.session, it.assignmentId), srs.get(subjects.get(it.subjectId)?.srsId ?? 1));
        if (change?.up) checkPopup.current = showStage(change);
      }
    } else {
      checkPopup.current = missPopup(question.assignmentId);
    }
    if (prefs.autoplay && question.kind === 'reading') play(audioUrl(subject));
  };

  // A wrong typed answer the learner knows was right (a typo, a slip of the keys) is counted right from the
  // icons in a column down the card's right edge (`CardTools`), and for a meaning optionally kept as a synonym on WaniKani too.
  // The save counts at once here and is sent when WaniKani can be reached (useWaniKani's `changeSynonym`).
  // `savedFrom` is the queue the saving answer was given from, so undoing that answer takes the synonym back.
  const savedFrom = useRef<{ queue: Study['session']['queue']; subjectId: number; synonym: string } | null>(null);
  const saveMeaning = () => {
    if (!study || !question || !subject) return;
    const text = typed.trim();
    if (!text || !canSaveMeaning(question)) return;
    savedFrom.current = { queue: study.session.queue, subjectId: subject.id, synonym: text };
    changeSynonym({ subjectId: subject.id, synonym: text });
    setSynonyms((m) => new Map(m).set(subject.id, [...(m.get(subject.id) ?? []), text]));
    answer(true);
  };
  // The answer is shown as wrong but not counted yet, so it can be put back in the pile to decide later.
  const askLaterAfterMiss = () => {
    later();
    checkPopup.current = null;
    popups.hideAll();
  };

  // The word is left out of this session and every later one, as a lesson or a review; WaniKani still has it, and the options list it to bring it back.
  const confirmSkip = () => {
    if (!study || !question || !subject) return;
    const assignmentId = question.assignmentId;
    const isLesson = !!study.session.items[assignmentId]?.lesson;
    const word = subject;
    const name = word.characters ?? word.meanings[0]?.meaning ?? 'this word';
    modalOpen.current = true;
    const closeAlert = () => { modalOpen.current = false; refocus(); };
    Alert.alert(
      `Skip ${name} for good?`,
      "It won't come up in lessons or reviews on this iPhone again. WaniKani still lists it, so it stays on wanikani.com. You can bring it back in WaniKani's options.",
      [
        { text: 'Cancel', style: 'cancel', onPress: closeAlert },
        {
          text: 'Skip',
          style: 'destructive',
          onPress: () => {
            // Only a question of this word is cleared: the screen may have moved on while the alert was open.
            const onIt = studyRef.current && currentQuestion(studyRef.current.session)?.assignmentId === assignmentId;
            skip(word, assignmentId, isLesson);
            setStudy((s) => (s ? dropItem(s, assignmentId) : s));
            if (onIt) resetQuestion();
            checkPopup.current = null;
            popups.hideAll();
            closeAlert();
          },
        },
      ],
      { onDismiss: closeAlert },
    );
  };

  const title = 'WaniKani';
  // With the keyboard up the card is short, so the screen gives it the room the count takes: the count
  // moves into the title and the progress bar sits right over the card.
  const compact = keyboardPad > 0;
  const countTitle = kind === 'reviews' ? `${left.reviews} left` : `${left.lessons} new`;
  const waiting = (kind === 'reviews' ? left.reviews : left.lessons) - 1;
  const countsRow = (progress: number) => (
    <CountsRow progress={progress}>
      {compact ? null : kind === 'reviews' ? <CountCard value={left.reviews} label="remaining" color={c.countDue} /> : <CountCard value={left.lessons} label="new" color={c.countNew} />}
    </CountsRow>
  );
  // Only before the question is answered or its answer is shown, so it can't be used to dodge a miss.
  const askable = !!session && canAskLater(session) && !verdict && !revealed;
  const menu = useMemo(() => (subject ? () => {
    const skippable = canSkip(subject) && !!question;
    const id = question && !lesson ? String(question.assignmentId) : undefined;
    const marked = id ? !!cram.entry(id) : false;
    const options = [...(askable ? ['Ask later'] : []), ...(id ? [marked ? 'Stop cramming this word' : 'Cram this word'] : []), ...(skippable ? ['Skip this word for good'] : []), 'Open on wanikani.com', 'WaniKani options', 'Cancel'];
    showSheet({ options, cancelButtonIndex: options.length - 1 }, (i) => {
      const picked = options[i];
      if (picked === 'Ask later') later();
      if (picked === 'Cram this word' || picked === 'Stop cramming this word') {
        if (!id || !question || !progress) return;
        cramKind.current.set(id, question.kind);
        cram.toggle(id, progress.meaning || progress.reading || progress.wrongMeaning > 0 || progress.wrongReading > 0);
      }
      if (picked === 'Skip this word for good') confirmSkip();
      if (picked === 'Open on wanikani.com' && subject.url) Linking.openURL(subject.url).catch(() => undefined);
      if (picked === 'WaniKani options') onOptions();
      return picked !== 'Open on wanikani.com' && picked !== 'WaniKani options';
    });
  } : undefined), [subject, onOptions, askable, study, lesson, question, cram.entry]); // eslint-disable-line react-hooks/exhaustive-deps
  // Built again only when the buttons shown change, not on every render (each keystroke in the answer box is one): a
  // new toolbar is handed to the navigator, which rebuilds the native header before the frame is drawn (src/core/steady.ts).
  const toolbarCache = useRef<SteadyCache<React.ReactNode>>({});
  const returnToolbarCache = useRef<SteadyCache<React.ReactNode>>({});
  const toolbar = steadyBuild(toolbarCache.current, { undo: study && canUndo(study) ? undo : undefined, menu: menu ?? undefined }, (p) => (
    <Stack.Toolbar placement="right">
      {p.undo ? <Stack.Toolbar.Button icon="arrow.uturn.backward" accessibilityLabel="Undo the last answer" onPress={p.undo} /> : null}
      {p.menu ? <Stack.Toolbar.Button icon="ellipsis.circle" accessibilityLabel="More: ask later, cram this word, skip this word, open on wanikani.com or WaniKani's options" onPress={p.menu} /> : null}
    </Stack.Toolbar>
  ));

  // Refused answers are said with the session and at its end; those said are marked seen as the screen closes.
  const droppedNote = () => {
    if (!dropped) return null;
    shownDropped.current = dropped;
    return <Text style={{ ...type.subhead, color: c.warning, textAlign: 'center', marginTop: space.s, marginHorizontal: space.l }}>{droppedText(dropped)}</Text>;
  };

  if (!api) {
    return (
      <Screen title={title} largeTitle={false} footer={<Button label="WaniKani options" onPress={onOptions} />}>
        <View style={{ flex: 1, justifyContent: 'center', padding: space.xl }}>
          <Text style={{ ...type.body, color: c.textSecondary, textAlign: 'center' }}>WaniKani is off. Enter a token in its options to study it here.</Text>
        </View>
      </Screen>
    );
  }

  if (error) {
    return (
      <Screen title={title} largeTitle={false} footer={<Button label="Done" variant="secondary" onPress={onDone} />}>
        <Loading error={error} onRetry={() => setLoads((n) => n + 1)} />
      </Screen>
    );
  }
  if (!study) {
    return (
      <View ref={header.ref} onLayout={header.onLayout} style={{ flex: 1, ...header.hold, paddingTop: header.top }}>
        <Screen title={title} largeTitle={false} footer={<WaniKaniFooterSkeleton typed={prefs.typeMeaning} />} footerStyle={REVIEW_FOOTER_STYLE}>
          <WaniKaniSkeleton />
        </Screen>
      </View>
    );
  }

  // A mini cram return takes the screen before the next question, or the end of the session.
  const returnItem = cram.showing ? study.session.items[Number(cram.showing)] : undefined;
  const returnSubject = returnItem ? subjects.get(returnItem.subjectId) : undefined;
  if (cram.showing && returnItem && returnSubject) {
    const id = cram.showing;
    const asked = cramKind.current.get(id) ?? 'meaning';
    const showM = revealed && (asked === 'meaning' || asked === 'both');
    const showR = revealed && (asked === 'reading' || asked === 'both');
    const returnMenu = () => {
      const options = ['Stop cramming this word', 'Open on wanikani.com', 'WaniKani options', 'Cancel'];
      showActionSheet({ options, cancelButtonIndex: options.length - 1 }, (i) => {
        const picked = options[i];
        if (picked === 'Stop cramming this word') { cram.toggle(id, true); resetQuestion(); }
        if (picked === 'Open on wanikani.com' && returnSubject.url) Linking.openURL(returnSubject.url).catch(() => undefined);
        if (picked === 'WaniKani options') onOptions();
      });
    };
    const returnToolbar = steadyBuild(returnToolbarCache.current, { undo: canUndo(study) ? undo : undefined, menu: returnMenu }, (p) => (
      <Stack.Toolbar placement="right">
        {p.undo ? <Stack.Toolbar.Button icon="arrow.uturn.backward" accessibilityLabel="Undo the last answer" onPress={p.undo} /> : null}
        <Stack.Toolbar.Button icon="ellipsis.circle" accessibilityLabel="More: stop cramming this word, open on wanikani.com or WaniKani's options" onPress={p.menu} />
      </Stack.Toolbar>
    ));
    const revealReturn = () => { Keyboard.dismiss(); setRevealed(true); if (prefs.autoplay && (asked === 'reading' || asked === 'both')) play(audioUrl(returnSubject)); };
    const returnFooter = revealed ? (
      <Reveal rise={6} style={{ flexDirection: 'row', gap: space.s }}>
        <AnswerButton kind="again" label="Missed it" interval="Extra pass" accessibilityLabel="Missed it. Extra pass" onPress={() => answerReturn(id, false)} />
        <AnswerButton kind="good" label="Got it" interval="Extra pass" accessibilityLabel="Got it. Extra pass" onPress={() => answerReturn(id, true)} />
      </Reveal>
    ) : <Button label="Show answer" onPress={revealReturn} style={{ minHeight: FOOTER_BUTTON_HEIGHT }} />;
    return (
      <View ref={header.ref} onLayout={header.onLayout} style={{ flex: 1, ...header.hold, paddingTop: header.top, paddingBottom: keyboardPad }}>
        <Screen title={compact ? countTitle : title} largeTitle={false} toolbar={returnToolbar} footer={withLine(returnFooter)} footerStyle={REVIEW_FOOTER_STYLE}>
          {countsRow(sessionProgress(study.session))}
          {/* Tapping the card shows the answer. Not an accessibility element itself: Show answer is the control VoiceOver uses. */}
          <Pressable accessible={false} disabled={revealed} onPress={() => { haptic.select(); revealReturn(); }} style={{ flex: 1 }}>
            <SubjectCard
              subject={returnSubject}
              labels={[SUBJECT_TYPE_NAMES[returnSubject.type], `Level ${returnSubject.level}`]}
              parts={madeOf(returnSubject, subjects)}
              showMeaning={showM}
              showReading={showR}
              synonyms={synonyms.get(returnSubject.id) ?? []}
              lesson={false}
              compact={compact}
              contentKey={`${id}:${cram.returnsAnswered}`}
              kind={asked === 'lesson' ? 'both' : asked}
              // An extra pass isn't one of the items left, so all of them are still under it.
              waiting={waiting + 1}
            >
              {answerFlash.overlay}
            </SubjectCard>
          </Pressable>
        </Screen>
      </View>
    );
  }

  if (!question || !item || !subject) {
    const done = study.session.finished.length;
    // Time on the items still standing (an undone one has left `finished`), as the Anki summary adds up its answers.
    const sessionMs = study.session.finished.reduce((sum, id) => sum + (itemMs.current.get(id) ?? 0), 0);
    // While the counts are read again for the lessons that follow, the footer says so, so leaving now isn't mistaken for
    // having nothing left to do. Done stays, in the place Start lessons will take over, so nothing moves when it arrives.
    const checking = kind === 'reviews' && !advanced;
    // Lessons are offered once the reviews are done; they begin on a tap, and the screen stays until they're loaded.
    const lessonsNext = kind === 'reviews' && advanced && next.lessons > 0;
    const tall = { minHeight: FOOTER_BUTTON_HEIGHT };
    const footer = checking || lessonsNext ? (
      <View style={{ flexDirection: 'row', gap: space.s }}>
        <Button label="Done" variant="secondary" onPress={onDone} style={{ ...tall, minWidth: 104 }} />
        {checking
          ? <Button label="Start lessons" busy busyLabel="Checking for lessons" onPress={() => {}} style={{ ...tall, flex: 1 }} />
          : <Button label="Start lessons" busy={lessonsOnly} onPress={() => setLessonsOnly(true)} style={{ ...tall, flex: 1 }} />}
      </View>
    ) : <Button label="Done" onPress={onDone} style={tall} />;
    // The tiles say how many items there were, when there's a time to show beside them.
    const timed = done > 0 && sessionMs > 0;
    return (
      <Screen title={title} largeTitle={false} toolbar={toolbar} footer={footer}>
        <Reveal style={{ flex: 1 }}>
          <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, flexGrow: 1, gap: space.s, padding: space.l }}>
          <Text accessibilityRole="header" style={{ ...type.hero, color: c.text, textAlign: 'center' }}>{kind === 'lessons' ? 'Lessons done' : 'Reviews done'}</Text>
          {timed ? null : (
            <Text style={{ ...type.body, color: c.textSecondary, textAlign: 'center' }}>
              {done ? `${done} ${done === 1 ? 'item' : 'items'} this session` : 'Nothing due right now'}
            </Text>
          )}
          {lessonsNext ? <Text style={{ ...type.body, color: c.textSecondary, textAlign: 'center' }}>{`${next.lessons} ${next.lessons === 1 ? 'lesson' : 'lessons'} next`}</Text> : null}
          {droppedNote()}
          {timed ? <SessionTiles answered={done} again={missedItems(study.session).length} takenMs={sessionMs} unit="item" againLabel="Missed" /> : null}
          {/* Not while `checking`: `next` still holds the counts from before these reviews, and the note would show them and then change. */}
          {!checking && next.held && prefs.maxApprentice !== null ? <LessonsPausedNote apprentice={next.apprentice} limit={prefs.maxApprentice} /> : null}
          {!checking ? <WaniKaniUpcoming wanikani={wanikani} lessonsOffered={lessonsNext} /> : null}
          <WaniKaniMissList missed={missedItems(study.session)} subjects={subjects} />
          </ScrollView>
        </Reveal>
      </Screen>
    );
  }

  const kindName = SUBJECT_TYPE_NAMES[subject.type];
  const labels: CornerLabels = [lesson ? `New ${kindName.toLowerCase()}` : kindName, item.lesson && !lesson ? 'Lesson quiz' : `Level ${subject.level}`];
  const system = srs.get(subject.srsId);
  const wrong = wrongSoFar(study.session, item.assignmentId);
  // Whether a right answer now finishes the item (and so what Good does to it).
  const finishes = question.kind === 'both' || (question.kind === 'meaning' ? progress?.reading : progress?.meaning);
  // A lesson quiz's miss only asks again; a review's moves the item down.
  const againDetail = item.lesson ? 'Asked again' : outcomeText(nextStage(item.srsStage, wrong + 1, system), system);

  let footer: React.ReactNode;
  // A note on the typed answer floats over the card's foot instead of joining the footer, which would move the answer box.
  let typedNote: React.ReactNode = null;
  let tapToShow = false;
  let wrongActions: WrongActions | undefined;
  if (lesson) {
    // The last lesson of a batch leads into its quiz.
    footer = <Button label={study.session.queue[1]?.kind === 'lesson' ? 'Next' : 'Start the quiz'} onPress={() => answer(true)} style={{ minHeight: FOOTER_BUTTON_HEIGHT }} />;
  } else if (isTyped(study.typed, question.kind)) {
    const result = verdict?.result;
    // What a wrong answer can still become, as icons in a column down the card's right edge (`CardTools`), so nothing is added above the box.
    const onSave = canSaveMeaning(question) && typed.trim() ? saveMeaning : undefined;
    const onAskLater = canAskLater(study.session) ? askLaterAfterMiss : undefined;
    if (result === 'wrong' && canMarkCorrect(question)) wrongActions = { typed: typed.trim(), onCountRight: () => answer(true), onSave, onAskLater };
    // Floats over the card's foot, on its own surface so it reads on any card color. While the question is still open it sits above the
    // band, which says what's asked; once it's answered it covers the band, so the answer stays in view.
    const noteBox = (text: string, color: string, bottom: number) => (
      <View style={{ marginHorizontal: cardMargins(c).side + space.m, marginBottom: cardMargins(c).bottom + bottom, paddingHorizontal: space.m, paddingVertical: space.s, backgroundColor: c.raised, borderRadius: radius.m, ...smooth, borderWidth: hairline, borderColor: c.raisedEdge }}>
        <Text accessibilityLiveRegion="polite" style={{ ...type.subhead, color, textAlign: 'center' }}>{text}</Text>
      </View>
    );
    typedNote = retry
      ? noteBox(retry, c.warning, BAND_HEIGHT + space.s)
      : verdict?.result === 'correct' && verdict.close
        ? noteBox('Close enough: check the spelling.', c.textSecondary, space.xs)
        : null;
    footer = (
      // The box and its button side by side, one row, so the card keeps the height.
      <View style={{ flexDirection: 'row', gap: space.s }}>
        <TextInput
          ref={answerBox}
          value={typed}
          onChangeText={(t) => { if (!verdict && !judged.current) { const v = question.kind === 'reading' ? toKana(t) : t; typedNow.current = v; setTyped(v); } }}
          // Still editable once judged so the keyboard stays up for the whole session: the text is held
          // (onChangeText ignores it) and the caret hidden, and return goes to the next question. The same
          // box serves every typed question (no `key`, which unmounted it and dropped the keyboard on each
          // answer), and a blur that isn't one of our own sheets opening takes focus straight back.
          caretHidden={!!verdict}
          onBlur={() => { if (!modalOpen.current) refocus(); }}
          onSubmitEditing={check}
          submitBehavior="submit"
          autoFocus
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          returnKeyType="done"
          placeholder={question.kind === 'reading' ? 'Reading' : 'Meaning'}
          accessibilityLabel={question.kind === 'reading' ? 'Type the reading' : 'Type the meaning'}
          placeholderTextColor={result ? c.onRating : c.textTertiary}
          selectionColor={c.accent}
          keyboardAppearance={dark ? 'dark' : 'light'}
          style={{
            fontSize: type.reading.fontSize, fontWeight: '500', textAlign: 'center', ...buttonShape(c), borderWidth: 1, flex: 1, minWidth: 0, minHeight: FOOTER_BUTTON_HEIGHT,
            paddingHorizontal: space.m, paddingVertical: space.s,
            color: result ? c.onRating : c.text,
            backgroundColor: result === 'correct' ? c.good : result === 'wrong' ? c.again : c.surface,
            borderColor: result ? 'transparent' : c.controlEdge,
          }}
        />
        <Button label={verdict ? 'Next' : 'Check'} onPress={check} style={{ minWidth: 104, minHeight: FOOTER_BUTTON_HEIGHT }} />
      </View>
    );
  } else if (!revealed) {
    footer = <Button label="Show answer" onPress={reveal} style={{ minHeight: FOOTER_BUTTON_HEIGHT }} />;
    tapToShow = true;
  } else {
    const goodDetail = finishes ? outcomeText(nextStage(item.srsStage, wrong, system), system) : question.kind === 'meaning' ? 'Then the reading' : 'Then the meaning';
    footer = (
      <Reveal rise={6} style={{ flexDirection: 'row', gap: space.s }}>
        <AnswerButton kind="again" label="Again" interval={againDetail} accessibilityLabel={`Again. ${againDetail}`} onPress={() => answer(false)} />
        <AnswerButton kind="good" label="Good" interval={goodDetail} accessibilityLabel={`Good. ${goodDetail}`} onPress={() => answer(true)} />
      </Reveal>
    );
  }

  const slots = stackSlots(popups.stack);
  return (
    <View ref={header.ref} onLayout={header.onLayout} style={{ flex: 1, ...header.hold, paddingTop: header.top, paddingBottom: keyboardPad }}>
      <Screen title={compact ? countTitle : title} largeTitle={false} toolbar={toolbar} footer={withLine(footer)} footerStyle={REVIEW_FOOTER_STYLE} floating={typedNote}>
        {countsRow(sessionProgress(study.session))}
        {copySavedAt || wanikani.offline ? (
          <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center', marginTop: space.s, marginHorizontal: space.l }}>
            {`${copySavedAt ? `${offlineText(copySavedAt, new Date(), wanikani.dayStartsAtHour)}.` : 'Offline.'} Answers are sent when you're back online.`}
          </Text>
        ) : null}
        {droppedNote()}
        {/* Tapping the card shows the answer where the footer says Show answer (not a typed question, a lesson or the rating step). Not an accessibility element itself: Show answer is the control VoiceOver uses. */}
        <Reveal key={kind} style={{ flex: 1 }}>
        <Pressable accessible={false} disabled={!tapToShow} onPress={() => { haptic.select(); reveal(); }} style={{ flex: 1 }}>
        <SubjectCard
          subject={subject}
          labels={labels}
          parts={madeOf(subject, subjects)}
          showMeaning={showMeaning}
          showReading={showReading}
          synonyms={synonyms.get(subject.id) ?? []}
          lesson={lesson}
          compact={compact}
          contentKey={`${subject.id}:${question.kind}`}
          kind={question.kind}
          waiting={waiting}
          noteRoom={retry ? noteRoom(fontScale) : 0}
          wrong={wrongActions}
          onPlay={showReading && audioUrl(subject) ? () => { haptic.tap(); play(audioUrl(subject)); } : undefined}
          onMnemonics={!lesson && hasMnemonicPanel(subject, showMeaning, showReading) ? () => { haptic.tap(); setPanel(true); } : undefined}
        >
          {panel ? <MnemonicsPanel subject={subject} showMeaning={showMeaning} showReading={showReading} onClose={() => setPanel(false)} /> : null}
          {answerFlash.overlay}
        </SubjectCard>
        {/* The stage popup rests at the card's foot, just above the question band (or the card's edge in a lesson, which has none), clear of the header. Outside the card, which clips. */}
        <View pointerEvents="none" style={{ position: 'absolute', bottom: cardMargins(c).bottom + (question.kind !== 'lesson' ? BAND_HEIGHT : 0) + space.m, left: 0, right: 0 }}>
          {popups.stack.map((e, i) => <StagePopup key={e.id} change={e.change} slot={slots[i]} animate={prefs.stageAnimation} />)}
        </View>
        </Pressable>
        </Reveal>
      </Screen>
    </View>
  );
}
