import { useAudioPlayer } from 'expo-audio';
import { Stack } from 'expo-router';
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Keyboard, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { failureText } from '../../core/failure';
import type { SituationFeedback, SituationTurn } from '../../reader/api';
import { readFont, scaledFontSize } from '../../reader/fonts';
import { useReadingFont } from '../reader/useReadingFont';
import { LANGUAGES } from '../../reader/languages';
import { useSpeakingTime } from '../useSpeakingTime';
import { ageText, answered, canFinish, canSend, conversationOf, finishedOf, gettingLong, linesToCheck, needsSetup, readTurn, startedBy, titleOf, tryAgain, withMine, withoutMine, withSetup, withTheirs, yourOpening, type Chat } from '../../reader/situations';
import { canCarryOn, NOTHING_SINCE, sinceThen, wholeChat } from '../../reader/carryOn';
import { outcomesOf } from '../../reader/corrections';
import { onlyHesitation } from '../../reader/hesitation';
import { gameOf, inPicture, isTutorGame, nameOver, nameWaitedFor } from '../../reader/picture/games';
import { linesShow } from '../../reader/picture/fit';
import { TUTOR, type Tap } from '../../reader/picture/lesson';
import { withMoreSince, type DrillUse } from '../../reader/picture/drill';
import { justBack, playTitle, withDrawnSince } from '../../reader/picture/play';
import { inSentence } from '../../reader/picture/meeting';
import { saleNow } from '../../reader/picture/selling';
import { withTriedSince, wordWent } from '../../reader/trying';
import { keepTrying, TRYING_AGAIN } from '../../reader/keepTrying';
import { isSlow, NORMAL_RATE, SLOW_RATE } from '../../reader/playbackRate';
import { speedFor } from '../../reader/prefs';
import { loadParticle } from '../speakerPref';
import { prefs } from '../../reader/storage';
import { haptic } from '../haptics';
import { ErrorNote, Help, Screen, Text, TextButton } from '../kit';
import { space, type, usePaper, useTheme } from '../theme';
import { soundStarted, useSoundWait, useTrackedPlayer, playTracked } from '../useSoundingButton';
import { startIdleSession } from '../listeningAudio';
import { useOutputWake } from '../useOutputWake';
import { useHeaderInset } from '../useHeaderInset';
import { useKeyboardScroll } from '../useKeyboardScroll';
import { keyboardPadding } from '../useKeyboardInset';
import type { ToolScreenProps } from './index';
import { MyLine, SituationResult, TheirLine } from './SituationParts';
import { MakingBody } from '../MakingCard';
import { WorkingLine } from '../WorkingMark';
import { HoldToTalk, ListeningNote } from '../SpeakButton';
import { usePhoneSpeech } from '../usePhoneSpeech';
import { useSpokenAnswer } from '../useSpokenAnswer';
import { useWordInDeck } from '../useWordInDeck';
import { HowEarlierWent } from './SituationEarlier';
import { mistakesFound } from '../mistakesFound';
import { PaperPage } from '../PaperPage';
import { CheckAmounts, useCheck } from './CheckAmounts';
import { PictureEnd, PictureEndButtons } from './PictureEnd';
import { PictureSoFar } from './PictureSoFar';
import { PictureTop } from './PictureTop';
import { BackAtTable } from './PlayTalk';
import { AskHow, PointedRow } from './PointedRow';
import { FootButton } from './PracticeCard';
import { TryToSay } from './TryToSay';
import { TutorHelpButton, useTutorHelp } from './TutorHelp';
import { SquareButton } from './SquareButton';
import { HandsFreeBar } from './HandsFreeBar';
import { LineBox } from './LineBox';
import { useHandsFree } from './useHandsFree';
import { usePointing } from './usePointing';
import { useDrill } from './useDrill';
import { usePlay, wentThere } from './usePlay';
import { useSpotting } from './useSpotting';
import { useSituationTakes } from './useSituationTakes';
import { useCorrectedVoice } from './useCorrectedVoice';
import type { FeedbackLine } from './useLineMarks';
import { useLevelLines } from './useLevelLines';
import { SituationAsk } from './SituationAsk';
import { SituationLesson } from './SituationLesson';
import { SituationOpening } from './SituationOpening';
import { SituationRetry } from './SituationRetry';
import { missedLines } from '../../core/cramMissed';
import { gameRef } from '../../tools/planGames';
import { recordPlanItem } from '../../tools/planStorage';
import { forget, withRemembered } from '../../reader/justTalk';
import { loadMemory, saveMemory } from '../../reader/justTalkStorage';
import { JustTalkRemember } from './JustTalkRemember';

export type Api = NonNullable<ToolScreenProps['readerApi']>;

export function Talk({ api, repo, chat, onChat, heardOnly, handsFree, feedback, partway, at, onFeedback, onBack, onCarryOn, onOver, onMarkLine, onGoal, onDrill, onTryAgain, onSamePicture, onTell, onWanted, onAgain, onNothing, onDelete, onDone }: {
  api: Api;
  repo: ToolScreenProps['repo'];
  chat: Chat;
  onChat: (chat: Chat) => void;
  heardOnly: boolean;
  handsFree: boolean;
  feedback: SituationFeedback | null;
  /** The feedback is how it's going: the conversation goes on from the same place afterwards (src/reader/carryOn.ts), and is kept for later until then. */
  partway: boolean;
  /** `said` is the conversation it's about, with a line that was still being said when it was asked for. `partway`: it isn't over. */
  onFeedback: (f: SituationFeedback, said: Chat, partway: boolean) => void;
  /** When the feedback came. */
  at: number | undefined;
  /** Feedback on a role-play that the learner is back from, to go over with the tutor (src/reader/picture/play.ts): the conversation as it goes on. */
  onBack: (f: SituationFeedback, said: Chat) => Chat;
  /** One of a role-play's goals got done after all, or didn't. */
  onGoal: (goal: number) => void;
  /** Keep talking, from where it was. */
  onCarryOn: () => void;
  /** Finish, after feedback partway: How it went, with nothing asked for again. */
  onOver: () => void;
  /** A line of How it went is said to be no mistake, or that's taken back. */
  onMarkLine: (line: FeedbackLine, dismissed: boolean) => void;
  /** How it went: the conversation goes back to just before the owner's line at this index. */
  onTryAgain: (index: number) => void;
  /** Tells the same picture again, from the start. */
  onSamePicture: () => void;
  /** After a drill: another with only these uses. */
  onDrill: (uses: DrillUse[]) => void;
  /** After an evening at the bar or with the tutor: calls the friend to tell them about it. Not for one from Past conversations. After a drill: to use what was drilled. */
  onTell?: () => void;
  /** A word they were missing was added from a question about their line. */
  onWanted: (word: { word: string; english: string }) => void;
  onAgain: () => void;
  /** Finish with nothing new said. */
  onNothing: (partway: boolean) => void;
  /** Deletes the conversation: only for one from Past conversations, as it was. */
  onDelete?: () => void;
  onDone: () => void;
}) {
  const c = useTheme();
  const paper = usePaper();
  const info = LANGUAGES[chat.language];
  const { textSize } = prefs();
  const readingFont = useReadingFont(chat.language);
  const fontSize = scaledFontSize(info.fontSize, textSize);
  const look = { fontSize, lineHeight: fontSize * info.lineHeight, fontFamily: readFont(chat.language, readingFont).fontFamily };
  // Read when an alert's button is tapped, which can be a turn later.
  const chatRef = useRef(chat);
  chatRef.current = chat;
  const [draft, setDraft] = useState('');
  // Hold to talk (Answer by speaking): what's heard fills the box, and letting go sends it once listening has ended.
  const [typingMode, setTypingMode] = useState(false);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const sendWhenHeard = useRef(false);
  // What was said is kept until How it went, to play back beside a corrected line (useSituationTakes).
  const takes = useSituationTakes();
  const heardNow = useRef('');
  // Whether what's in the box was typed, or fixed by hand, so its spelling is the owner's own and not the phone's.
  const typed = useRef(false);
  const spoken = useSpokenAnswer(info.speech, {
    continuous: true,
    onBeforeListen: () => { hush(); setDraft(''); heardNow.current = ''; typed.current = false; },
    onHeard: (heard) => { setDraft(heard); heardNow.current = heard; typed.current = false; },
    keepTake: true,
    onTake: (uri) => takes.heard(uri, heardNow.current),
  });
  const holding = spoken.available && !typingMode;
  // A thing in the picture the owner has picked, which goes with their next line.
  const pointing = usePointing();
  const spotting = useSpotting({ chat, onChat, pointing });
  const playing = usePlay({ chat, now: () => chatRef.current, api, onChat, over: !!feedback }), { play } = playing;
  useDrill({ chat, now: () => chatRef.current, api, onChat, over: !!feedback });
  const [waiting, setWaiting] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const meeting = chat.picture?.game === 'meet' ? chat.picture : null, lesson = chat.picture?.game === 'lesson';
  // At the bar, the waiter has said what it all comes to, and the learner picks out how much (CheckAmounts.tsx): nothing listens meanwhile.
  const check = useCheck({ chat, meeting, onChat, onShown: () => toEnd() });
  // The server isn't answering, and the request is being made again (keepTrying).
  const [retrying, setRetrying] = useState(false);
  // Talk hands-free: their line plays, the microphone opens, and the owner's line is sent once they've been quiet a while.
  const hands = useHandsFree({
    on: handsFree && !feedback && !chat.done && !finishing && !check && !playing.before,
    speech: info.speech,
    sendAfter: prefs().handsFreeSend,
    onSend: (line) => sendText(line),
    onFix: (line) => { setDraft(line); typed.current = false; },
    onTake: takes.heard,
  });
  // In a lesson: the button for help, and the page that says why.
  const tutor = useTutorHelp({ chat, hands, hush: () => hush(), say: (text, tap) => sendText(text, tap) });
  // What went wrong, and what Try again does: none when the owner's line went back in the box to send again.
  const [problem, setProblem] = useState<{ message: string; retry?: () => void } | null>(null);
  const [added, setAdded] = useState<Record<string, 'adding' | 'added' | 'failed'>>({});
  const [deck, setDeck] = useState<string | null | undefined>(undefined);
  // Just talk: what the friend took from this call, kept as the feedback arrives; one forgotten here leaves the list.
  const [remembered, setRemembered] = useState<string[]>([]);
  // Counts requests: an answer that comes back after the screen moved on (Finish, Again, Back) is dropped.
  const asking = useRef(0);
  const saying = useRef(0);
  const player = useAudioPlayer(null, { keepAudioSessionActive: true });
  useTrackedPlayer(player);
  const wake = useOutputWake();
  const phone = usePhoneSpeech(repo);
  const correctedVoice = useCorrectedVoice({ repo, readerApi: api, language: chat.language });
  const levelLines = useLevelLines({ repo, readerApi: api, language: chat.language, takes, finished: !!feedback });
  const wordInDeck = useWordInDeck(repo);
  useEffect(() => () => { asking.current++; saying.current++; phone.stop(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // The conversation's time, for the weekly review's speaking time: until its feedback shows.
  useSpeakingTime(api, chat.language, !feedback);
  // Their line, aloud: Azure's recording when one was made (the setting is on), else the phone's voice
  // (also when Azure failed, so the button always plays). A slow line asks the server for a slow
  // recording, and falls back to stretching the normal one if there isn't one. Settles once it's heard,
  // for the play button's spinner.
  const say = async (line: SituationTurn) => {
    hush();
    const mine = ++saying.current;
    const slow = isSlow(speedFor(prefs(), chat.language));
    if (!line.audio) { phone.sayLine(line.line, info.speech, slow); return; }
    let key = line.audio;
    let stretch = NORMAL_RATE;
    if (slow) {
      try {
        const got = await api.situationSlow(chat.language, line.voice ?? (line.roles ?? chat.roles)?.gender ?? 'male', line.line);
        if (got.audio) key = got.audio; else stretch = SLOW_RATE;
      } catch {
        stretch = SLOW_RATE;
      }
      if (saying.current !== mine) return;
    }
    // Bluetooth headphones that have been quiet lose the start of the next sound (useOutputWake).
    await wake();
    if (saying.current !== mine) return;
    await startIdleSession();
    if (saying.current !== mine) return;
    player.replace(api.situationAudio(key));
    player.setPlaybackRate(stretch, 'high');
    playTracked(player);
    await soundStarted(player);
  };
  // The other person's newest line plays by itself as it arrives, and its audio can take a moment to follow.
  const byItself = useSoundWait();
  // A corrected line about to play stops theirs (useCorrectedVoice's `claim`).
  const stopSaying = useCallback(() => { saying.current++; player.pause(); phone.stop(); }, [player, phone]);
  // Whatever is being said stops, theirs or a question.
  const hush = () => { correctedVoice.claim(stopSaying); stopSaying(); };
  const { scrollProps, bottomPadding: keyboard } = useKeyboardScroll();
  const insets = useSafeAreaInsets();
  // The cards sit in a fixed layout, which the native header would otherwise cover (see useHeaderInset).
  const header = useHeaderInset();
  // scrollToEnd on content shorter than the view scrolls past the top inset, leaving the first line
  // under the header, so it's only called once the conversation overflows.
  const sizes = useRef({ view: 0, content: 0 });
  // Picked up again from the middle, it opens at the end, where the owner's turn is.
  const landed = useRef(!chat.retry);
  const land = () => {
    if (landed.current || !sizes.current.view || sizes.current.content <= sizes.current.view) return;
    landed.current = true;
    scrollProps.ref.current?.scrollToEnd({ animated: false });
  };

  // Under a picture, what's over the microphone can leave the lines no room (linesShow).
  const [squeezed, setSqueezed] = useState(false);
  const toEnd = () => { setTimeout(() => { if (sizes.current.content > sizes.current.view) scrollProps.ref.current?.scrollToEnd({ animated: true }); }, 50); };

  // For keepTrying: a request goes on being made while this is still the one wanted, and the screen says so.
  const trying = (mine: number) => ({ wanted: () => asking.current === mine, onWait: () => setRetrying(true) });
  // A chat that was sent off for an answer, with what was done about it on the screen meanwhile.
  const since = (from: Chat): Chat => withMoreSince(withDrawnSince(withTriedSince(from, chatRef.current), chatRef.current), chatRef.current);
  const turn = async (from: Chat) => {
    const mine = ++asking.current;
    setWaiting(true);
    setProblem(null);
    try {
      const said = conversationOf(from, await loadParticle());
      const got = readTurn(from, await keepTrying(() => api.situationTurn(said, prefs().situationsAzure), trying(mine)));
      if (asking.current !== mine) return;
      onChat(withTheirs(since(from), got));
      byItself.wait(say(got));
      hands.replied();
      toEnd();
    } catch (e) {
      if (asking.current !== mine) return;
      // A line of the owner's whose reply failed goes back in the box, so nothing typed is lost.
      // What was said last in a role-play's place has been answered by coming back from it.
      const back = justBack(from) ? null : withoutMine(since(from));
      if (back) {
        onChat(back.chat);
        setDraft(back.text);
        typed.current = !!back.typed;
        pointing.setThing(back.about);
        takes.back(back.chat.lines.length);
        setProblem({ message: failureText(e, { what: "Couldn't get the next line.", next: 'Your line is back in the box: send it again.' }) });
        hands.failed();
      } else {
        hands.pause();
        setProblem({ message: failureText(e, { what: from.lines.length ? "Couldn't get the next line." : "Couldn't start the conversation.", next: 'Try again.' }), retry: () => { hands.handOver(); void turn(from); } });
      }
    } finally {
      if (asking.current === mine) { setWaiting(false); setRetrying(false); }
    }
  };
  // A scene the owner starts: who they're talking to and why they're there, before their first line.
  const setScene = async (from: Chat) => {
    const mine = ++asking.current;
    setWaiting(true);
    setProblem(null);
    try {
      const said = conversationOf(from, await loadParticle());
      const got = await keepTrying(() => api.situationSetup(said), trying(mine));
      if (asking.current !== mine) return;
      onChat(withSetup(since(from), got));
      hands.begin();
    } catch (e) {
      if (asking.current !== mine) return;
      hands.pause();
      setProblem({ message: failureText(e, { what: "Couldn't set the scene.", next: 'Try again.' }), retry: () => void setScene(from) });
    } finally {
      if (asking.current === mine) { setWaiting(false); setRetrying(false); }
    }
  };
  // Where a conversation goes on from: the first line, theirs or the owner's, or their last one said again.
  const goOn = (from: Chat) => {
    const last = from.lines[from.lines.length - 1];
    if (from.picture?.game === 'play' && !from.picture.there) {
      // The tutor says to picture it. The first line is asked for once they go (goThere).
      if (from.picture.ready) byItself.wait(say(from.picture.ready));
    } else if (justBack(from)) void turn(from);
    else if (last?.speaker === 'them') {
      byItself.wait(say(last.turn));
      hands.replied();
      toEnd();
    } else if (needsSetup(from)) void setScene(from);
    else if (yourOpening(from)) hands.begin();
    else void turn(from);
  };
  const readDeck = () => { api.settings().then((s) => setDeck(s.decks?.[chat.language] ?? null), () => setDeck(null)); };
  useEffect(() => {
    if (!feedback) { goOn(chat); return; }
    // Opened from Past conversations, or gone back to: its words can still be added.
    readDeck();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const goThere = () => {
    if (!play) return;
    haptic.tap();
    hush();
    const next = { ...chatRef.current, picture: withDrawnSince({ picture: wentThere(play) }, chatRef.current).picture };
    hands.handOver();
    onChat(next);
    void turn(next);
  };
  // Back to the tutor's table, where what wasn't right is gone over once there's feedback on it.
  const goBackToTutor = () => { playing.setLeaving(true); void finish(false, true); };
  // The owner would rather the other person said the first line after all.
  const haveThemStart = () => {
    const next = startedBy(chat, 'them');
    setDraft('');
    hands.handOver();
    onChat(next);
    void turn(next);
  };
  // In the middle of a conversation: back to just before one of the owner's lines, to say it again. A reply on its
  // way is dropped, and so are the recordings of what's taken out.
  const goBack = (index: number) => {
    const next = finishing ? null : tryAgain(chatRef.current, index, null);
    if (!next) return;
    asking.current++;
    hush();
    setWaiting(false);
    setRetrying(false);
    setProblem(null);
    playing.setLeaving(false);
    setDraft('');
    pointing.clear();
    takes.keepOnly([...linesToCheck(next).keys()]);
    hands.handOver();
    onChat(next);
    goOn(next);
  };
  const offerGoBack = (index: number) => {
    if (finishing) return;
    Alert.alert('Try again from here?', 'The conversation goes back to just before this line. What came after it is taken out.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Try again', onPress: () => goBack(index) },
    ]);
  };

  // Once a hold is let go and listening has ended, what was heard is sent (or nothing, if nothing was).
  useEffect(() => {
    if (spoken.listening || !sendWhenHeard.current) return;
    sendWhenHeard.current = false;
    sendText(draftRef.current);
  }, [spoken.listening]); // eslint-disable-line react-hooks/exhaustive-deps
  const send = () => { sendText(draft, tutor.looked, typed.current); };
  // Whether it was sent: hands-free puts a line that wasn't in the box to fix.
  const sendText = (text: string, tap: Tap | undefined = tutor.looked, byHand = false): boolean => {
    if (!canSend(chat, text) || waiting) return false;
    haptic.tap();
    const next = withMine(chat, text, pointing.thing, tap, byHand);
    pointing.clear();
    takes.sent(chat.lines.length, text);
    setDraft('');
    hands.sent();
    onChat(next);
    void turn(next);
    return true;
  };
  // Hands-free, a line said just before Finish or Pause is still waiting out its quiet: it counts as said.
  const unsent = handsFree && !onlyHesitation(hands.state.line) && canSend(chat, hands.state.line) ? hands.state.line : null;
  const said = unsent ? withMine(chat, unsent, pointing.thing, tutor.looked) : chat;
  // `pausing`: to see how it's going and keep talking afterwards, where there's anything left to say.
  // `back`: from a role-play, to go over it.
  const finish = async (pausing: boolean, back = false) => {
    const goesOn = pausing && canCarryOn(said);
    if (!canFinish(said)) { playing.setLeaving(false); onNothing(goesOn); return; }
    // A lesson that put every line right as it was said has nothing left to ask about.
    // Nor has going over a role-play.
    if (!linesToCheck(said).size) { asking.current++; hush(); if (deck === undefined) readDeck(); onFeedback(NOTHING_SINCE, said, goesOn); return; }
    const mine = ++asking.current;
    hush();
    Keyboard.dismiss();
    setWaiting(true);
    setFinishing(true);
    setRetrying(false);
    setProblem(null);
    levelLines.start(linesToCheck(said).keys());
    try {
      const [got, settings] = await Promise.all([loadParticle().then((particle) => keepTrying(() => api.situationFeedback(finishedOf(said, goesOn, particle)), trying(mine))), keepTrying(() => api.settings(), trying(mine)).catch(() => null)]);
      if (asking.current !== mine) return;
      setDeck(settings?.decks?.[chat.language] ?? null);
      if (chat.friend?.remember && got.remember?.length) void remember(got.remember);
      mistakesFound(api, chat.language, got.lines.map((l) => (l.dismissed ? null : l.mistake)));
      if (unsent) { takes.sent(chat.lines.length, unsent); onChat(said); }
      await levelLines.judge(got.lines, linesToCheck(said));
      if (asking.current !== mine) return;
      // Today's plan's Speak item (src/tools/plan.ts).
      recordPlanItem('speak', chat.language);
      if (back) {
        const next = onBack(got, since(said));
        playing.setLeaving(false);
        setFinishing(false);
        setDraft('');
        hands.handOver();
        void turn(next);
        return;
      }
      onFeedback(got, since(said), goesOn);
      const game = chat.picture && gameOf(chat.picture);
      if (game && !isTutorGame(game)) recordPlanItem(gameRef(game), chat.language);
    } catch (e) {
      if (asking.current !== mine) return;
      playing.setLeaving(false);
      setProblem({ message: failureText(e, { what: "Couldn't get feedback on your lines.", next: 'Try again.' }), retry: () => { if (back) goBackToTutor(); else void finish(pausing); } });
    } finally {
      if (asking.current === mine) { setWaiting(false); setFinishing(false); setRetrying(false); }
    }
  };
  // The status line and any error sit below the lines: bring them into view so a tap on Finish visibly does something.
  useEffect(() => {
    if (waiting || problem) setTimeout(() => scrollProps.ref.current?.scrollToEnd({ animated: true }), 50);
  }, [waiting, problem]); // eslint-disable-line react-hooks/exhaustive-deps
  // Kept as soon as it arrives, so leaving How it went keeps it; a failed save says so rather than looking kept.
  const remember = async (texts: string[]) => {
    try {
      saveMemory(withRemembered(await loadMemory(), chat.language, texts, Date.now()));
      setRemembered(texts);
    } catch (e) {
      Alert.alert("Couldn't save what to remember", failureText(e, { next: 'Your feedback is still here.' }));
    }
  };
  const forgetOne = async (text: string) => {
    try {
      saveMemory(forget(await loadMemory(), chat.language, text));
      setRemembered((r) => r.filter((t) => t !== text));
    } catch (e) {
      Alert.alert("Couldn't save this change", failureText(e, { next: 'Try again.' }));
    }
  };
  const add = async (w: { word: string; english: string }) => {
    if (!deck) return;
    setAdded((a) => ({ ...a, [w.word]: 'adding' }));
    try {
      await api.queueNotes(chat.language, deck, [{ entry: w.word, meaning: w.english }], chat.language === 'th' ? await loadParticle() : undefined);
      setAdded((a) => ({ ...a, [w.word]: 'added' }));
      haptic.success();
    } catch {
      setAdded((a) => ({ ...a, [w.word]: 'failed' }));
    }
  };

  const lastLine = chat.lines[chat.lines.length - 1];
  // Whoever is speaking, or whose answer is next.
  const name = lastLine?.speaker === 'them' ? inSentence(nameOver(chat, chat.lines.length - 1)) : nameWaitedFor(chat);
  const stall = chat.picture?.game === 'shop' ? chat.picture : null;
  // Said under the picture already.
  const paid = !!stall && saleNow(chat, stall).paid;
  const opening = yourOpening(chat);
  const reply = `${opening ? 'Your first line' : 'Your reply'}, in ${info.name}`;
  // The box to type a line in, with Send: the footer when not holding to talk, and hands-free's while a line is fixed.
  const typingBox = (
            <>
            <LineBox
              value={draft}
              onChange={(text) => { typed.current = true; setDraft(text); }}
              canSend={canSend(chat, draft) && !waiting}
              onSend={send}
              placeholder={reply}
              speech={info.speech}
              autoFocus={handsFree}
              onSpeak={spoken.available && !handsFree ? () => { haptic.select(); setTypingMode(false); } : undefined}
            />
            {keyboard && (pointing.thing || pointing.how || pointing.menu) ? null : <Text style={{ ...type.caption, color: c.textSecondary }}>{"Don't know a word? Write it in English in [brackets]. Tap a word in their line for its meaning."}</Text>}
            </>
  );
  // A question or a corrected line, said over whatever of theirs is playing.
  const sayLine = (text: string) => { stopSaying(); return correctedVoice.play(text); };
  const adding = { added, inDeck: (word: string) => wordInDeck(deck ?? undefined, word), onAdd: deck ? (w: { word: string; english: string }) => void add(w) : null };
  const retryNote = chat.retry ? (
    <SituationRetry
      key={`retry-${chat.retry.from}`}
      retry={chat.retry}
      waiting={chat.retry.from === chat.lines.length}
      look={look}
      lang={info.speech}
      onPlay={sayLine}
    />
  ) : null;
  if (feedback) {
    // With everything from before it was last carried on.
    const whole = wholeChat(chat);
    // Going over a role-play has no feedback of its own, so what there is stays about all of it.
    const shown = play ? whole : chat;
    return (
      <Screen
        title={partway ? "How it's going" : 'How it went'}
        largeTitle={false}
        // The swipe back would take a phrase being dragged from near the left edge (Reader.tsx).
        lockGesture
        toolbar={partway ? (
          <Stack.Toolbar placement="right">
            <Stack.Toolbar.Button accessibilityLabel="Finish the conversation here" onPress={onOver}>Finish</Stack.Toolbar.Button>
          </Stack.Toolbar>
        ) : onDelete ? (
          <Stack.Toolbar placement="right">
            <Stack.Toolbar.Button icon="trash" accessibilityLabel="Delete this conversation" onPress={onDelete} />
          </Stack.Toolbar>
        ) : undefined}
        footer={partway ? (
          <View style={{ flexDirection: 'row', gap: space.s }}>
            <FootButton variant="secondary" label="Done for now" style={{ flex: 1 }} onPress={onDone} />
            <FootButton label="Keep talking" style={{ flex: 1 }} onPress={onCarryOn} />
          </View>
        ) : chat.picture ? <PictureEndButtons chat={whole} picture={chat.picture} feedback={feedback} onSame={onSamePicture} onNew={onAgain} onDone={onDone} /> : (
          <View style={{ flexDirection: 'row', gap: space.s }}>
            <FootButton variant="secondary" label={chat.friend ? 'Talk again' : 'Play it again'} style={{ flex: 1 }} onPress={onAgain} />
            <FootButton label="Done" style={{ flex: 1 }} onPress={onDone} />
          </View>
        )}
      >
        <View ref={header.ref} onLayout={header.onLayout} style={{ flex: 1, ...header.hold, paddingTop: header.top }}>
          <PaperPage>
            <SituationAsk api={api} chat={shown} feedback={feedback} onWanted={onWanted}>
              {(dragging) => (
                <ScrollView scrollEnabled={!dragging} contentContainerStyle={{ padding: space.xl, gap: space.m }}>
                  {!chat.picture ? null : partway ? <PictureSoFar chat={chat} picture={chat.picture} feedback={feedback} look={look} lang={info.speech} voice={correctedVoice} {...adding} />
                    : <PictureEnd chat={whole} picture={chat.picture} feedback={feedback} look={look} lang={info.speech} voice={correctedVoice} at={at} onTell={onTell} onGoal={onGoal} onDrill={onDrill} {...adding} />}
                  <HowEarlierWent language={chat.language} outcomes={outcomesOf(whole.earlier ?? [], feedback)} word={wordWent(whole, partway)} partway={partway} />
                  <SituationResult
                    chat={shown}
                    feedback={feedback}
                    partway={partway}
                    language={chat.language}
                    look={look}
                    lang={info.speech}
                    voice={correctedVoice}
                    takeOf={takes.of}
                    levelOf={levelLines.of}
                    onMark={onMarkLine}
                    lesson={<SituationLesson language={chat.language} lines={missedLines(sinceThen(shown, feedback).lines, linesToCheck(shown))} />}
                    {...adding}
                    onPlay={say}
                    onTryAgain={onTryAgain}
                  />
                  {chat.friend ? <JustTalkRemember language={chat.language} texts={remembered} onForget={(t) => void forgetOne(t)} /> : null}
                </ScrollView>
              )}
            </SituationAsk>
          </PaperPage>
        </View>
      </Screen>
    );
  }
  return (
    <View style={{ flex: 1, paddingBottom: keyboardPadding(keyboard, insets.bottom) }}>
      <Screen
        title={play ? playing.leaving ? TUTOR.name : playTitle(play) : chat.picture?.game ? chat.scene : 'Conversation'}
        largeTitle={false}
        lockGesture={chat.lines.some((l) => l.speaker === 'you')}
        toolbar={playing.before ? undefined : (
          <Stack.Toolbar placement="right">
            <Stack.Toolbar.Button accessibilityLabel="Finish the conversation and get feedback" onPress={() => void finish(!handsFree && !chat.done && !play)}>Finish</Stack.Toolbar.Button>
          </Stack.Toolbar>
        )}
        footer={playing.before ? <FootButton label="Go there" onPress={goThere} /> : playing.there && (chat.done || playing.leaving) ? (
          <FootButton label={`Back to ${TUTOR.name}`} busy={waiting} onPress={goBackToTutor} />
        ) : chat.done ? (
          <FootButton label="See how you did" busy={waiting} onPress={() => void finish(false)} />
        ) : check ? <CheckAmounts {...check} /> : (
          <View style={{ gap: space.s }}>
            <PointedRow chat={chat} pointing={pointing} name={name} differs={waiting ? undefined : spotting.differs} keyboard={keyboard} look={look} lang={info.speech} onPlay={sayLine} onHear={say} />
            <TryToSay chat={chat} onChange={(to) => onChat(to(chatRef.current))} away={finishing || !!pointing.thing || !!pointing.fact || pointing.menu || pointing.how} keyboard={keyboard} look={look} lang={info.speech} onPlay={sayLine} />
            {finishing || waiting ? null : <TutorHelpButton help={tutor} />}
            {playing.there && canFinish(said) ? <TextButton label={`Back to ${TUTOR.name}`} onPress={goBackToTutor} style={{ alignSelf: 'center' }} /> : null}
            {handsFree ? (
              <HandsFreeBar run={hands} name={name} lang={info.speech} look={look} typing={typingBox} opening={opening} status={retrying && !finishing ? TRYING_AGAIN : waiting && !chat.lines.length ? "The microphone turns on when it's your turn." : undefined} idle={finishing} onSee={canFinish(said) && !play ? () => void finish(true) : undefined} />
            ) : holding ? (
              <>
                {draft ? <Text accessibilityLanguage={info.speech} style={{ ...type.body, color: c.text }}>{draft}</Text> : null}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
                  <View style={{ flex: 1 }}>
                    <HoldToTalk spoken={spoken} disabled={waiting || !canSend(chat, 'x')} onRelease={() => { sendWhenHeard.current = true; }} />
                  </View>
                  <SquareButton icon="keyboard" label="Type instead" onPress={() => { haptic.select(); setTypingMode(true); }} />
                </View>
                <ListeningNote spoken={spoken} language={info.name} />
                <Text style={{ ...type.caption, color: c.textSecondary }}>Hold to talk, let go to send. To write a word in [brackets], type instead.</Text>
              </>
            ) : typingBox}
            {chat.picture && !playing.there ? null : <AskHow language={chat.language} pointing={pointing} keyboard={keyboard} look={look} lang={info.speech} onPlay={sayLine} />}
          </View>
        )}
      >
        <View ref={header.ref} onLayout={header.onLayout} style={{ flex: 1, ...header.hold, paddingTop: header.top }}>
          <PaperPage>
            {chat.picture ? <PictureTop chat={chat} picture={chat.picture} keyboard={keyboard} pointing={pointing} busy={waiting || chat.done || !!check} note={spotting.note} tutor={tutor} away={playing.away} onWord={sayLine} /> : null}
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space.l, gap: space.m }} {...scrollProps}
              style={squeezed ? { opacity: 0 } : undefined}
              accessibilityElementsHidden={squeezed}
              onLayout={(e) => {
                const { height } = e.nativeEvent.layout;
                // Under a picture there's room for about one line, which what's being said would push out of sight.
                if (chat.picture && height < sizes.current.view) toEnd();
                sizes.current.view = height;
                setSqueezed(!!chat.picture && !linesShow(height));
                land();
              }}
              onContentSizeChange={(_w, h) => { sizes.current.content = h; land(); }}
            >
              {chat.picture ? null : <Text selectable style={{ ...type.sheetTitle, color: paper.text, textAlign: 'center' }}>{titleOf(chat)}</Text>}
              {chat.roles && chat.picture?.game === 'meet' && ageText(chat.roles) ? (
                <Text style={{ ...type.footnote, color: paper.textSecondary, textAlign: 'center' }}>{`${name} is ${ageText(chat.roles)}.`}</Text>
              ) : null}
              {chat.roles && !chat.friend && !chat.picture ? (
                <Text style={{ ...type.footnote, color: paper.textSecondary, textAlign: 'center' }}>{`You're ${chat.roles.you}. ${name} is ${chat.roles.them}${ageText(chat.roles) ? `, ${ageText(chat.roles)}` : ''}.`}</Text>
              ) : null}
              {chat.again ? <Text style={{ ...type.footnote, color: paper.textSecondary, textAlign: 'center' }}>One thing is different this time.</Text> : null}
              {play?.ready && playing.before ? <TheirLine turn={play.ready} name={TUTOR.name} language={chat.language} look={look} lang={info.speech} heardOnly={heardOnly} answered={false} loading={byItself.loading} onPlay={() => say(play.ready!)} /> : null}
              {opening && !waiting ? <SituationOpening chat={chat} onHaveThemStart={haveThemStart} /> : null}
              {chat.lines.map((l, i) => (
                <Fragment key={i}>
                  {play?.back && play.back.at === i ? <BackAtTable /> : null}
                  {chat.retry?.from === i ? retryNote : null}
                  {l.speaker === 'them'
                    ? <TheirLine turn={l.turn} name={nameOver(chat, i)} language={chat.language} look={look} lang={info.speech} heardOnly={heardOnly} answered={answered(chat, i)} hidden={check?.index === i} loading={byItself.loading && i === chat.lines.length - 1} onPlay={() => say(l.turn)} />
                    : <MyLine text={l.text} about={l.about && inPicture({ ...chat, lines: chat.lines.slice(0, i) }, l.about)} look={look} lang={info.speech} onPress={() => offerGoBack(i)} />}
                </Fragment>
              ))}
              {play?.back && play.back.at === chat.lines.length ? <BackAtTable /> : null}
              {chat.retry?.from === chat.lines.length ? retryNote : null}
              {waiting && (finishing || !chat.lines.length) ? (
                <View style={{ paddingVertical: space.l }}>
                  <MakingBody
                    title={playing.leaving ? 'Looking through your lines' : finishing ? 'Getting feedback' : play ? 'Going there' : stall ? 'Walking up to the stall' : meeting ? 'Sitting down at the bar' : lesson ? `Sitting down with ${name}` : chat.friend || chat.picture ? `Calling ${name}` : 'Setting the scene'}
                    detail={retrying ? TRYING_AGAIN : finishing ? 'Going through your lines and picking out what to fix.' : needsSetup(chat) ? 'Choosing who you are talking to and why you are there.' : meeting ? 'Someone is about to say hello.' : chat.friend || chat.picture ? `${name} is about to say hello.` : 'Choosing who you are talking to and writing their first line.'}
                  />
                </View>
              ) : null}
              {waiting && !finishing && chat.lines.length ? (
                <WorkingLine text={retrying ? TRYING_AGAIN : `${name} is answering`} />
              ) : null}
              {chat.done && !waiting && !paid && !play ? <Help>{spotting.foundAll ? "You found everything that's different." : `${name} ended the conversation.`}</Help> : null}
              {problem ? <ErrorNote centered={!chat.lines.length} message={problem.message} onRetry={problem.retry} /> : null}
              {gettingLong(chat) ? <Help>This conversation is getting long. Finish when you're ready to see how it went.</Help> : null}
            </ScrollView>
          </PaperPage>
        </View>
      </Screen>
    </View>
  );
}
