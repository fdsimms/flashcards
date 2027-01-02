import { Stack } from 'expo-router';
import * as Speech from 'expo-speech';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, Keyboard, Pressable, ScrollView, useColorScheme, View, type ViewInstance } from 'react-native';
import { showActionSheet } from './actionSheet';
import { flagLabel, flagName, flagNames, noteCards, type CardState } from '../core/cardState';
import { heldByAnother } from '../anki/ankiLock';
import { runBulkActionRecorded } from '../anki/browseActionService';
import { AGENT_FLAG, flagNoteOf, flagReasonOf, withFlagReason, withoutFlag } from '../core/agentFlag';
import { checkFix, chatFixRequest, fixRequest, withFix, type FixRequest, type FixResponse } from '../core/fixCard';
import { accentsOf, withAccentOnReading } from '../core/accentDictionary';
import { isNorwegian, toneChip, toneMark, tonesOf, withToneChip, withToneMark } from '../core/norwegianTones';
import { autoplayFor, canRecordYourself, isOmnilanguage, isSilentLanguage, playbackFor, renderCard, speechLangFor, wordPlayback } from '../core/cards';
import { DEFAULT_COLLECTION_SETTINGS } from '../core/config';
import { cardDeck, cardHomeDeck, deckCardFonts, isInDeck, untiered } from '../core/deckTree';
import { availableFont, availableFonts } from '../core/fontDownloads';
import { cardFontFor, englishChoice, isBundled, languageChoice, type AppFont } from '../core/fonts';
import { failureText, NOT_IN_ANKI, Refusal } from '../core/failure';
import { cardLanguage as glossCardLanguage } from '../reader/cardGlosses';
import { cardAnswerParams } from '../core/cardParams';
import { isSkillNote } from '../core/skillTag';
import { previewsOnly } from '../core/filteredDeck';
import { tableKind } from '../core/tableKind';
import { SkillStopStrip, useStopSuggestion } from './SkillStopStrip';
import { nextStudyDayStart, studyDayKey, studyDayStart } from '../core/day';
import { answerCounts, countKind, countsAfterAnswer, introducedTodayCards, isBuried, isDue, dueCounts, isInterdayLearning, nextLearningDue, siblingsToBury, studiable, studiedToday, type Queue, type StudiedToday } from '../core/queue';
import { ratingsShown, type AnswerButtons } from '../core/answerButtons';
import { becameLeech, DEFAULT_LEARN_STEPS, DEFAULT_LEECH, DEFAULT_RELEARN_STEPS, paramsForDeck, previewIntervals, previewLog, review, type AnswerContext, type RatingValue } from '../core/scheduler';
import { goodSkipsSteps } from '../core/stepSkip';
import { fuzzSeed } from '../core/ankiFuzz';
import { balancerFor, buildLoadSnapshot, forgetCard, loadDayIndex, recordAnswer, type LoadSnapshot } from '../core/loadBalance';
import { ankiToday, fnvHash, retrievability } from '../core/order';
import { saveLeechHint, saveNote, type NoteStore } from '../anki/noteService';
import { forgetCards, setDueDates, type Rescheduled } from '../anki/rescheduleService';
import { askReplay, NO_REPLAY, replayFor, replayPage } from '../core/replay';
import { dueDateLabel, type DueDateSpec } from '../core/reschedule';
import { DEFAULT_THAI_TEXT_SIZE, thaiTextStyle, type ThaiTextSize } from '../core/script';
import { bumpStudied, clockMs, currentCard, keepSessionOrder, nextUndo, sessionProgress, startClock, upNext, type AnswerRecord, type CardAction } from '../core/session';
import { sessionBuildSteps, type SessionBuildInput } from '../core/sessionBuild';
import { atOnce } from '../core/slices';
import { afterAnswer, answerTrail, comesBackToday, presentSession, sessionOf, type AnswerStep, type SessionQueue } from '../core/sessionQueue';
import { setCardStatesUndoable, undoCardAction } from '../anki/cardUndo';
import { ankiWrites, reviewWrites } from '../core/writeQueue';
import { DEFAULT_QUIET_CHOICE, isListeningCard, needsEars, quietEndsText, quietHolds, startQuiet, type QuietChoice } from '../core/quietMode';
import { vacationPlan } from '../core/vacation';
import type { CatchUpLimit } from '../core/catchUp';
import { loadCatchUpLimit } from './catchUpPrefs';
import { soundAlikesOf, withSoundAlikes } from '../core/soundAlikes';
import { soundAlikesIn, wantedLinesOf } from '../core/keptIndex';
import { cardDocument, pageAudioMessage, renderTemplateCard, sideAudio, soundFiles } from '../core/template';
import { useAutoAdvance } from './useAutoAdvance';
import { AutoAdvanceChip } from './AutoAdvanceChip';
import { Whiteboard } from './Whiteboard';
import { DEFAULT_GESTURES, GESTURE_ACTION_LABELS, gestureRating, gesturesFrom, tapThird, type GestureAction, type GestureSettings } from '../core/gestures';
import type { Stroke } from '../tools/ink';
import type { Card, CollectionSettings, DeckParams, DeckSettings, Note, NoteType } from '../core/types';
import type { AnkiLink } from '../db/ankiLink';
import type { Repo } from '../db/repo';
import { cardFontsBase } from '../media/cardFonts';
import { keyboardPadding } from './useKeyboardInset';
import { useReservedKeyboard } from './useReservedKeyboard';
import { useKeyboardHold } from './useKeyboardHold';
import { useShowingState } from './useShowingState';
import { LANGUAGES } from '../reader/languages';
import { useKeyboardScroll } from './useKeyboardScroll';
import { downloadedFontsBase } from './fontDownloads';
import { useAccentDictionary } from './accentDictionaryFile';
import { useNorwegianTones } from './norwegianTonesFile';
import { mediaBaseUri } from '../media/mediaFiles';
import { mathjaxUri } from '../media/mathjax';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CardFontScope, useFontSettings } from './AppFont';
import { useTextFont, useTextSize } from './textMenu';
import { textScale } from '../reader/fonts';
import { CardWebView } from './CardWebView';
import { ReviewTable, TableKindContext } from './ReviewTable';
import { FaceWarmup } from './FaceWarmup';
import { warmupText } from '../core/faceWarmup';
import { Side } from './CardSide';
import { CardBack } from './CardBack';
import { ClassifierChoices, useClassifierPick } from './ClassifierPick';
import { ReviewCheck } from './ReviewCheck';
import { NounBoxes } from './NounBoxes';
import { AskedAgain } from './AskedAgain';
import { PinnedWord } from './PinnedWord';
import { JumpPills, useCardJump } from './useCardJump';
import { askedLine, cardParts } from '../core/cardParts';
import { CardStateChips } from './CardStateChips';
import { cueLanguageFor } from '../core/languageCue';
import { LanguageCue } from './LanguageCue';
import { stateChip } from '../core/stateChip';
import { isLiveLeech } from '../core/leechRecovery';
import { useCardGlosses, type CardGlossing } from './useCardGlosses';
import { useReadingLines } from './useReadingLines';
import { lineWord, withReadingLine } from '../reader/readingLines';
import { capDays } from '../core/cram';
import { QuietChip } from './QuietChip';
import { chooseQuietLength } from './quietSheet';
import { saveQuiet, useQuiet } from './quietPrefs';
import { useSoundPrefs } from './soundPrefs';
import { useLoudVolume } from './useLoudVolume';
import { VolumeStrip } from './VolumeStrip';
import { useMaintainedDecks } from './maintainingPref';
import { useVacationPrefs } from './vacationPrefs';
import { useCrams } from './useCrams';
import { useStudyDay } from './useStudyDay';
import type { NoteEditorResult, NoteEditorTarget } from './AppContext';
import { practiceWords } from '../reader/practice';
import { headword } from '../core/forms';
import { pinnedLines } from '../core/pinnedWord';
import { AnswerExtras, useReviewForms } from './ReviewForms';
import type { Language } from '../reader/api';
import { useConjugationGate, type LessonCard } from './useConjugationGate';
import { useTableState } from './useTableState';
import { useSkillPicture } from './useSkillPicture';
import { useSkillTalk } from './useSkillTalk';
import { pictureWordsIn } from '../tools/pictureCard/waits';
import { pictureMissing } from '../tools/pictureCard/words';
import { useTalksAhead, useTalkSet } from './useUnitTalks';
import { SkillDrillCard, SkillDrillFooter, SkillLessonPage, useSkillDrill, type Drill, type EarDrill } from './SkillDrill';
import { AspectPartnerTyped, AspectQuestion, useAspectCheck } from './AspectCheck';
import { aspectCheckOn, aspectToCheck } from '../core/aspectCheck';
import { slowAnswerLine, slowAnswerRule, slowRating, wasSlow } from '../core/slowAnswer';
import { useSkillRelease } from './useSkillRelease';
import { earStepOf } from '../tools/earTraining/cards';
import { drillOfTags, isFormStep, skillCardOf, frameFillers, knownHeadwords, skillLanguageDeck, skillOffer, type ArticleStep, type ContrastStep, type GrammarStep } from '../tools/skills';
import { isTalkStep } from '../tools/unitTalk';
import { adjectiveMissing } from '../tools/adjectiveDrills';
import { aspectMissing } from '../tools/aspectExamples';
import type { PracticeRecord } from '../core/forms';
import { TENSE_KEEP_VERBS, tenseVerbCount, tenseVerbOf, tenseVerbs } from '../tools/tenseCards';
import { useVerbCards } from './useVerbCards';
import { takesCardOf, takesSentences, takesWord } from '../tools/takesCards';
import { spellingCardOf, spellingWord } from '../tools/spellingCards';
import { irregularQuestions, runningTenses, verbCardOf, verbCardTenses, verbStep, type WordCardKind } from '../tools/verbCards';
import { hasSentenceWords } from '../tools/oddSentence';
import { useOddSentence } from './useOddSentence';
import { isSettled } from '../core/progress';
import { cardAnswers } from '../core/grammarDrills';
import { knownDays, knownMonths } from '../tools/skillWords';
import { haptic } from './haptics';
import { idleRecording, RecordMicButton, RecordYourself } from './RecordYourself';
import { ReviewPitchLine } from './PitchLine';
import { usePageLookUp } from './PageLookUp';
import { htmlToText } from '../core/html';
import { isMarked, notePreview } from '../core/noteEditing';
import { AgentFlagSheet } from './AgentFlagSheet';
import { DueDateSheet } from './DueDateSheet';
import { RepositionSheet } from './RepositionSheet';
import { LeechHintSheet } from './LeechHintSheet';
import { AskCardSheet } from './AskCardSheet';
import { useAskChats } from './useAskChats';
import { useSheetQueue } from './useSheetQueue';
import { cardForClaude, withNotesAnswer, type AskTurn, type CardForClaude } from '../core/askCard';
import { addPendingHint, removePendingHint, removePendingHintForCard, type PendingHint } from '../core/pendingHints';
import { asksEarlyHint, canAddMnemonic, hasMnemonic, mnemonicQuestion, type MnemonicQuestion } from '../core/leechHint';
import { PLAY_BUTTON_CLEARANCE, PlayButton, playButtonScrollInsets } from './PlayButton';
import { missReasonsFor, missReminder } from '../core/misses';
import { askMissReason, MissReminder } from './MissMarks';
import { useMissMarks } from './useMissMarks';
import { CONFUSED_REASON } from '../core/confusedPairs';
import { canLinkConfused, ConfusedLinkSheet, ConfusedRow } from './ConfusedLink';
import { useConfusedPairs } from './useConfusedPairs';
import { OwnHookField, TypeItButton, useOwnHook } from './ReviewActive';
import { AskButtons, AskLine, useListenByItself } from './ReviewAsk';
import { useCardUp } from './useCardUp';
import { useFieldEdit } from './useFieldEdit';
import { useFirstWords } from './useFirstWords';
import { useSavedCards } from './useSavedCards';
import { useSenseContrast } from './useSenseContrast';
import { answeredSince } from '../core/senseMarks';
import { useSenseMarks } from './useSenseMarks';
import { SenseCount, SenseReminder } from './SenseMarks';
import { isSenseMiss, senseCountLabel } from '../core/senseMarks';
import { cardReading, readingCountLabel } from '../core/readings';
import type { AddWord } from './useAddMinedWord';
import { ListeningNote, SpeakButton } from './SpeakButton';
import { answerSpeech } from '../core/speaking';
import { answerKeyboard } from '../core/keyboardLanguage';
import { stripExpected } from '../core/typeAnswer';
import { useSpokenAnswer } from './useSpokenAnswer';
import { languageName } from '../core/voices';
import { SessionMissList, useSessionMisses, type PracticeRequest } from './SessionMisses';
import { useNewWordsStep } from './useNewWords';
import { reviewMenu } from './ReviewMenu';
import { useMiniCram } from './useMiniCram';
import { NextSteps, type NextStep } from './ReviewNextSteps';
import { asksOwnHook, nounAnswerOf, producedRight, spokenMiss, typedMiss, typeItAnswer, typeItAnswers } from '../core/activeRecall';
import { asksFirst } from '../core/answerFirst';
import { classifierRating } from '../core/classifierPick';
import { checkNounTyped, nounBoxes, nounRating, typedWordOf } from '../core/nounAnswer';
import { compareTyped, compareTypedAnswer } from '../core/typedCompare';
import { cardWordRuns } from '../core/furigana';
import { useFurigana } from './useFurigana';
import { Button, Icon, Loading, Screen, Text, TextInput } from './kit';
import { Pop, Reveal } from './motion';
import { FlipBackButton, LastAnswerLine, buttonHaptic, useLastAnswer, type LastAnswer } from './ChangeRating';
import { HoldStrip, useHoldOffer } from './HoldUndo';
import type { RecordedChange } from '../anki/changeUndo';
import { MissMnemonicCover, useMissMnemonic } from './MissMnemonic';
import { missMnemonic } from '../core/missMnemonic';
import { AnswerButton, MoreAnswersButton } from './AnswerButton';
import { AnswerTimer } from './AnswerTimer';
import { useAnswerClock } from './useAnswerClock';
import { ReviewCounts } from './ReviewCounts';
import { OnPaper } from './look';
import { useTimebox } from './useTimebox';
import { hairline, MIN_TAP, radius, smooth, space, type, useTheme, readable } from './theme';
import { useHeaderInset } from './useHeaderInset';

import { leadingEmoji, subdeckOf } from '../core/deckBadge';
import { useDeckTint } from './useDeckTint';
import type { CardLanguage } from './LanguagePill';
import { CardSurface, SwipeCard, type CardMotion } from './SwipeCard';
import { ReviewSkeleton } from './ReviewSkeleton';
import { ReviewFooter, FOOTER_BUTTON_HEIGHT, REVIEW_FOOTER_STYLE } from './ReviewFooter';
import { afterPaint, painted } from './afterPaint';
import { useAnswerTiming } from './useAnswerTiming';
import { MissingKeyboardNote } from './useMissingKeyboard';
import { READABLE_WIDTH } from '../core/wide';
import { steadyBuild, type SteadyCache } from '../core/steady';
import { SessionSummary } from './ReviewSessionSummary';
import { useDrillSound } from './useDrillSound';
import { useSkillHearing } from './SkillHearing';
import { useReviewSound } from './useReviewSound';
import { QuietPlayProvider } from './quietPlay';
import { drillClip } from './drillClips';
import { withHeardSentence } from '../reader/heardSentence';
import { JustTheWordChip } from './JustTheWordChip';
import { useHeardSentence } from './useHeardSentence';
export { CardSurface };

/** A sheet Review can raise (src/ui/useSheetQueue.ts); the key makes asking twice for the same one a single sheet. */
type ReviewSheet =
  | { key: string; kind: 'leech'; noteId: string; misses?: number; suspendedCardId?: string; step?: { n: number; of: number } }
  | { key: string; kind: 'confused'; noteId: string }
  | { key: string; kind: 'ask'; card: CardForClaude }
  | { key: string; kind: 'agentFlag'; noteId: string; cardId: string }
  | { key: string; kind: 'dueDate'; noteId: string; cardId: string }
  | { key: string; kind: 'reposition'; noteId: string; cardId: string };
const confusedSheetFor = (noteId: string): ReviewSheet => ({ key: `confused:${noteId}`, kind: 'confused', noteId });
/** No subdecks yet, before the queue is first built: one set, so the card's language isn't worked out again each render. */
const NO_SUBDECKS: ReadonlySet<string> = new Set();

/**
 * Studies `deck` and its subdecks. Each card is scheduled with its own deck's FSRS settings, and
 * every deck's daily limits apply (`treeQueue`). Omnilanguage cards render natively with TTS;
 * other note types render their Anki templates in a WebView.
 */
export function Review({ repo, deck, onAnswered, practice, onPracticeForms, StepsList, suggestHints, askAboutCard, fixFlaggedCard, glossing, onAddWord, reloadKey, onDone, onEditNote, undoChange, recordChange, onPracticeMisses, onNextDeck, nextDeck, onEarlierDeck, earlierDeck, onCustomStudy, onSkillCards, onBrowse, onCardInfo, onSettings , agentFlags}: {
  repo: Repo & AnkiLink;
  deck: string;
  /** Whether a card can be flagged for Claude to check: only with sync on, which is how the MCP reaches the collection. */
  agentFlags: boolean;
  /**
   * Present when the deck is a Read & Listen language's (src/reader/practice.ts): once the session
   * ends, it offers a text that practices the words just studied.
   */
  practice?: { languageDeck: string; onRead: (words: string[]) => Promise<void> };
  /** Draws Keep going in place of `NextSteps`, with today's plan's next item as its first row (`PlanNextSteps`). */
  StepsList?: React.ComponentType<{ steps: NextStep[] }>;
  /** Present while Read & Listen is signed in: asks its server for memory hints, when a leech's hint sheet asks for them. */
  suggestHints?: (question: MnemonicQuestion) => Promise<string[]>;
  /** Present while Read & Listen is signed in: answers a question typed about the card on screen (AskCardSheet). */
  askAboutCard?: (card: CardForClaude, turns: AskTurn[]) => Promise<string>;
  /** Present while Read & Listen is signed in: suggests a fix for a flagged card (AgentFlagSheet's Fix with Claude now). */
  fixFlaggedCard?: (request: FixRequest) => Promise<FixResponse>;
  /** Present while Read & Listen is signed in: an example sentence's words can be tapped for their meanings (useCardGlosses). */
  glossing?: CardGlossing;
  /** Add to deck, as every screen offers it (useAddMinedWord): what Add does in a card's "not this word" box. */
  onAddWord?: (add: AddWord) => Promise<boolean>;
  /** Changes when something outside this screen may have changed the deck (custom study): loads the cards again. */
  reloadKey?: number;
  /** Leaves the screen: the deck is done. */
  onDone: () => void;
  /** After each answer that schedules (not a preview): a handed-off WaniKani word's answer is passed on to WaniKani (handoff.ts, `creditFor`). */
  onAnswered?: (note: Note, rating: number) => void;
  /** Opens the note editor over this screen, calling `onClose` with what happened. */
  onEditNote: (target: NoteEditorTarget, onClose: (result?: NoteEditorResult) => void) => void;
  /** Takes back a note saved or deleted from the note editor, on the app's Undo (useUndo.ts). True when it was. */
  undoChange: (change: RecordedChange) => Promise<boolean>;
  /** Puts a change made from the menu (Mark note, Reposition) on the app's Undo too (useUndo.ts). */
  recordChange: (change: RecordedChange) => void;
  /** Opens a tense's conjugation practice (ConjugationPractice.tsx), which a card asking it waits for. */
  onPracticeForms?: (language: Language, tense: string, group: string, deck: string, card?: LessonCard) => void;
  /** Opens Similar words (src/ui/tools/MixupsTool.tsx) on words missed this session. */
  onPracticeMisses?: (request: PracticeRequest) => void;
  /** Replaces this screen with the next deck in the list that has cards to study; absent when there is none. */
  onNextDeck?: () => void;
  /** That deck's name, for the button. */
  nextDeck?: string;
  /** Replaces this screen with the first deck at the top of the list that still has cards; only given when there is no next deck. */
  onEarlierDeck?: () => void;
  /** That deck's name, for the button. */
  earlierDeck?: string;
  /** Opens Custom Study for this deck (src/ui/CustomStudy.tsx), which can raise today's limits or pick more cards to study. */
  onCustomStudy: () => void;
  /** Add skill cards to the deck (SkillCards.tsx), offered at the end of a session when its language has some and it has none. */
  onSkillCards?: () => void;
  /** Opens Browse narrowed to this deck, from the end-of-session list and the card menu. */
  onBrowse: () => void;
  /** Opens Card Info (src/ui/CardInfo.tsx) for a card. */
  onCardInfo: (cardId: string) => void;
  /** Opens the card settings (Settings, Decks and cards) from the header's menu. */
  onSettings: () => void;
}) {
  const c = useTheme();
  const dark = useColorScheme() === 'dark';
  // Which font each card of a deck that cycles its fonts gets is worked out from the card and this number, so it holds while the screen is open and changes the next time.
  const [fontSession] = useState(() => Math.floor(Math.random() * 2 ** 31));
  const appFont = useFontSettings();
  const [cards, setCards] = useState<Card[] | null>(null);
  const [notes, setNotes] = useState<Map<string, Note>>(new Map());
  // The sheets Review raises, one at a time (src/core/sheetQueue.ts): iOS drops a sheet asked for
  // while another is on screen. A leech's hint sheet is asked for from the summary, one per leech
  // made in the session, and names the card when its answer suspended it, so saving a hint can bring
  // it back; it also opens from Write a mnemonic in the ⋯ menu, with no misses to report. The link sheet is for
  // words mixed up, and Ask Claude's is for the card it was opened for, as text.
  // A leech made in this session doesn't stop the review: it waits in `pendingHints` for the
  // summary's row, which raises one hint sheet after another (src/core/pendingHints.ts).
  const sheets = useSheetQueue<ReviewSheet>();
  // Ask Claude's chat for each note, kept so closing the sheet doesn't lose it (useAskChats.ts).
  const askChats = useAskChats();
  const [pendingHints, setPendingHints] = useState<PendingHint[]>([]);
  const [studied, setStudied] = useState<Map<string, StudiedToday>>(new Map());
  // Catching up (src/core/catchUp.ts), as read when the deck loaded.
  const [catchUpLimit, setCatchUpLimit] = useState<CatchUpLimit>();
  // The cards first answered today, here or on another device: a running cram paces its new words by them (`cramNewCards`).
  const [introduced, setIntroduced] = useState<Set<string>>(new Set());
  const [allParams, setAllParams] = useState<Map<string, DeckParams>>(new Map());
  // While "Read a text with these words" waits for the sync that sends today's answers first.
  const [openingText, setOpeningText] = useState(false);
  const sessionStart = useRef(new Date().toISOString()); // when this review session began (senseMarks' answeredSince)
  const openingRef = useRef(false); // set at once, where the state only shows after a render
  // The Anki collection's day start, learn-ahead limit and v3 options.
  const [collection, setCollection] = useState<CollectionSettings>(DEFAULT_COLLECTION_SETTINGS);
  const H = collection.dayStartsAtHour;
  // Anki's "Show next review time above answer buttons" and "Show remaining card count" (Card settings).
  const showIntervals = collection.showIntervals ?? true;
  const showRemaining = collection.showRemaining ?? true;
  const [answerButtons, setAnswerButtons] = useState<AnswerButtons>('all');
  const [swipeOn, setSwipeOn] = useState(false);
  // What a tap on each third of the card and a swipe each way do (Settings, Taps and swipes; src/core/gestures.ts).
  const [gestures, setGestures] = useState<GestureSettings>(DEFAULT_GESTURES);
  const [showHints, setShowHints] = useState(false);
  const [answerReadingOn, setAnswerReadingOn] = useState(true);
  // Answer before you see it, and whether it listens by itself (ReviewAsk.tsx).
  const [askFirst, setAskFirst] = useState<{ on: boolean; off: Language[]; listen: boolean }>({ on: true, off: [], listen: false });
  const [senseCountOn, setSenseCountOn] = useState(true);
  // Whether a noun's English prompt is underlined in its gender's color (Settings, Decks and cards).
  const [genderCueOn, setGenderCueOn] = useState(false);
  const [thaiSize, setThaiSize] = useState<ThaiTextSize>(DEFAULT_THAI_TEXT_SIZE);
  const furigana = useFurigana(repo, collection.dayStartsAtHour);
  // Bumped after the note editor saves or deletes, to load the cards and notes again.
  const [reloads, setReloads] = useState(0);
  const [noteTypes, setNoteTypes] = useState<Map<string, NoteType>>(new Map());
  const [deckSettings, setDeckSettings] = useState<Map<string, DeckSettings>>(new Map());
  // The showing whose answer is shown (below): any other card, whatever brought it on (an answer, a
  // reload after the note editor, a learning card coming due), starts with its question.
  const [revealedAt, setRevealedAt] = useState<string>();
  // How long the showing took to reach Show answer, for a deck's answer time limit (`slowAnswerRule`); undefined when it can't be measured.
  const [slowTook, setSlowTook] = useState<{ showing: string | undefined; ms?: number }>();
  const [now, setNow] = useState(() => new Date());
  const [history, setHistory] = useState<AnswerRecord[]>([]);
  // The whiteboard (Whiteboard.tsx): on for the session until Done, its strokes cleared for each card.
  const [board, setBoard] = useState<{ on: boolean; strokes: Stroke[] }>({ on: false, strokes: [] });
  // Where the native card sits on screen, for which third a tap lands in (`tapThird`).
  const cardBox = useRef<ViewInstance>(null);
  const cardFrame = useRef({ x: 0, width: 0 });
  const measureCard = useCallback(() => { cardBox.current?.measureInWindow((x, _y, width) => { cardFrame.current = { x, width }; }); }, []);
  // Replay audio's request to the card's page (CardWebView), counted, with the question's sounds to play first.
  const [replay, setReplay] = useState(NO_REPLAY);
  // What the menu did to cards (bury, suspend, flag, Set Due Date, Forget), for Undo alongside the answers (`nextUndo`).
  const [actions, setActions] = useState<CardAction[]>([]);
  // A card marked to come back a few more times this session (src/core/miniCram.ts): practice, never a rating.
  const cram = useMiniCram();
  const undone = useRef(new WeakSet<AnswerRecord>());
  // How many answer writes have failed, and the count the "answers after it" alert was last shown for.
  const failedWrites = useRef(0);
  const toldDropped = useRef(0);
  const [preferId, setPreferId] = useState<string>();
  // Just after an answer: the card the queue expected next (`upNext`) is shown at once, from the queue
  // as it was, and the queue is brought up to date with the answer once that card is on screen
  // (below), so even that doesn't hold it up. Held for the answer it followed (`at`, the answers given),
  // so an undo meanwhile drops it. `preferId` keeps that card on screen once the queue is rebuilt.
  const [settling, setSettling] = useState<{ at: number; next: Card; queue: Queue; cards: Card[]; now: Date; /** The header's counts with the answer in them (`countsAfterAnswer`), since `queue` is still from before it. */ counts: Pick<Queue, 'due' | 'fresh'> } | null>(null);
  const settle = settling && settling.at === history.length ? settling : null;
  useEffect(() => (settling ? afterPaint(() => setSettling(null)) : undefined), [settling]);
  // The cards whose emptied session has been given a frame to show the loader in before the whole queue is built again (`rebuilt`).
  const [finishedFor, setFinishedFor] = useState<Card[] | null>(null);
  // Answer timing, a diagnostic turned on in Settings, Decks and cards (useAnswerTiming.ts).
  const timing = useAnswerTiming();
  // The line above the answer buttons offering Undo, or to change the last answer to Good or Again (ChangeRating.tsx).
  const lastAnswer = useLastAnswer();
  const holdOffer = useHoldOffer();
  // The strip Quiet mode shows when it starts, with Undo to turn it off again.
  const quietStrip = useHoldOffer();
  // A missed card's mnemonic, held over the next card until Continue (MissMnemonic.tsx).
  const missCover = useMissMnemonic();
  // Anki's session time limit, from the collection's settings (useTimebox.ts).
  useTimebox(collection.timeLimitSecs, history.length, onDone);
  // Set while an answer or an undo is being written. A second tap during the await would
  // otherwise act on the same card again from its old state.
  const busy = useRef(false);
  // The card's motion (SwipeCard's): an answer flashes its color. An undone card just appears.
  const cardMotion = useRef<CardMotion | null>(null);
  // The offstage card's (below), so a card not on screen never takes over the flash.
  const offstageMotion = useRef<CardMotion | null>(null);
  const rating = useRef(false);
  // The card last answered, as it was shown. `busy` is cleared before React has drawn the next card,
  // so a tap landing in between still sees this one: it mustn't be answered twice from its old state.
  const lastAnswered = useRef<Card | null>(null);
  // Counts each write's start and end (an answer, an undo, a card change). A load that saw it move
  // read the cards from before that write, so it's read again rather than put back over the write.
  const writes = useRef(0);
  // The study day the last load counted today's answers for.
  const loadedDay = useRef<string | null>(null);
  // Anki's load balancer works from a snapshot of the days ahead, taken when the session is built.
  const loadSnapshot = useRef<LoadSnapshot>(new Map());

  const [loadError, setLoadError] = useState<string | null>(null);
  useEffect(() => {
    setLoadError(null);
    let stale = false;
    (async () => {
      const readFrom = performance.now();
      // Answers still being written (Review's queue) are in the database before it's read.
      await reviewWrites.idle();
      const seen = writes.current;
      const now = new Date();
      const cs = await repo.collectionSettings();
      const dayStart = studyDayStart(now, cs.dayStartsAtHour);
      const [c, n, reviews, revlog, params, types, settings, buttons, swipe, hints, thai, senseCount, gestureJson, cueOn, answerReading, askOn, askListen, askOff] = await Promise.all([
        // Every card, not only this deck's: a gate on a deck above this one counts its whole subtree.
        repo.listCards(), repo.listNotes(), repo.listReviews(dayStart), repo.ankiReviewLog(dayStart),
        repo.listDeckParams(), repo.listNoteTypes(), repo.listDeckSettings(), repo.answerButtons(), repo.swipeToRate(), repo.showCardHints(), repo.thaiTextSize(), repo.showSenseCount(), repo.gestures(), repo.showGenderCue(), repo.showAnswerReading(), repo.answerFirst(), repo.listenByItself(), repo.answerFirstOff(),
      ]);
      if (stale) return;
      if (writes.current !== seen) { setReloads((k) => k + 1); return; }
      // Anki's own counts of what each deck has studied today, which know where an answer was given (`studiedToday`).
      const ankiDay = ankiToday(now, cs.dayStartsAtHour, cs.collectionCreated, cs.creationOffset);
      const ankiCounters = ankiDay === undefined ? undefined : await repo.ankiDeckStudied(ankiDay);
      if (stale) return;
      const countFrom = performance.now();
      timing.opened('reads', countFrom - readFrom);
      const today = studiedToday({ notes: n, cards: c, reviews, revlog, now, dayStartsAtHour: cs.dayStartsAtHour, ankiCounters: ankiCounters?.length ? ankiCounters : undefined });
      const limit = await loadCatchUpLimit(repo, { notes: n, cards: c, now, dayStartsAtHour: cs.dayStartsAtHour });
      if (stale) return;
      if (writes.current !== seen) { setReloads((k) => k + 1); return; }
      loadedDay.current = studyDayKey(now, cs.dayStartsAtHour);
      setCatchUpLimit(limit);
      setCollection(cs);
      // The queue reads the day from `now`: a reload after a while away (or past the day's start) needs it fresh too.
      setNow(now);
      setAnswerButtons(buttons);
      setSwipeOn(swipe);
      setGestures(gesturesFrom(gestureJson));
      setShowHints(hints);
      setAnswerReadingOn(answerReading);
      setAskFirst({ on: askOn, off: askOff, listen: askListen });
      setSenseCountOn(senseCount);
      setGenderCueOn(cueOn);
      setThaiSize(thai);
      setDeckSettings(settings);
      setAllParams(params);
      setNoteTypes(types);
      setStudied(today);
      setIntroduced(introducedTodayCards({ cards: c, reviews, revlog, now, dayStartsAtHour: cs.dayStartsAtHour }));
      setNotes(new Map(n.map((x) => [x.id, x])));
      const deckOfNote = new Map(n.map((x) => [x.id, x.deck]));
      const dayNumber = ankiToday(now, cs.dayStartsAtHour, cs.collectionCreated, cs.creationOffset);
      loadSnapshot.current = buildLoadSnapshot(
        c, (card) => paramsForDeck(cardHomeDeck(card, deckOfNote.get(card.noteId) ?? ''), params)?.presetId,
        (card) => loadDayIndex(card, now, cs.dayStartsAtHour, dayNumber),
      );
      timing.opened('counts', performance.now() - countFrom);
      setCards(c);
    })().catch((e) => { if (!stale) setLoadError(failureText(e, { what: "Couldn't load this deck.", next: 'Try again.' })); });
    // A newer load (focus and the note editor closing both start one) supersedes this one.
    return () => { stale = true; };
  }, [repo, deck, reloads, reloadKey]);

  // Lookalikes (src/ui/ReviewForms.tsx): the cards held back when the queue is built, and the offer to show a card sooner.
  const forms = useReviewForms(repo, { cards: settle?.cards ?? cards, notes, deckSettings, now: settle?.now ?? now, dayStartsAtHour: H });
  // The reasons chosen on Again, and the "Last time" reminder they bring back (src/core/misses.ts).
  const misses = useMissMarks(repo);
  // Words linked as ones that get mixed up (src/core/confusedPairs.ts), and the sheet that links one.
  const confused = useConfusedPairs(repo);
  const vacation = useVacationPrefs();
  // A language being maintained (src/core/maintaining.ts) offers no new cards.
  const maintained = useMaintainedDecks();
  // Quiet mode (src/core/quietMode.ts): listening cards are left out of the queue and nothing plays.
  const quiet = useQuiet();
  // Running crams: a review of one of their words isn't put off past the cram's day (src/core/cram.ts).
  const { crams } = useCrams(repo as NoteStore);
  const deckOf = useMemo(() => new Map([...notes.values()].map((n) => [n.id, n.deck])), [notes]);
  // Groups of verbs, nouns and adjectives practiced, and whether today's new ones are used: the cards waiting on another are held.
  const { tables, shown: shownVerbs, putOff: putOffTable, markShown } = useTableState(repo);
  // The session's queue (src/core/sessionQueue.ts): built from every card (`treeQueue`) when the deck opens,
  // reloads, or anything but an answer changes the cards (undo, the menu, an edit), and after an answer only
  // changed by it (`afterAnswer`), as Anki keeps its queue. Building it held up the next card and Show answer
  // on a big collection. `inputs` are what a build reads that an answer doesn't change: one of them changing
  // builds it again. Each answer's change to `cards` is kept by the array it made (`answerSteps`, `answerTrail`),
  // so a build can tell an answer's cards from anything else's.
  const built = useRef<{ key: string; inputs: unknown[]; cards: Card[]; session: SessionQueue; queue: Queue; heldToday: number; quietToday: number; subdecks: Set<string>; /** The groups cards teach today (`heldForLessons`). */ picks: ReadonlySet<string>; /** The last answer emptied the session and the full build is waiting for a frame. */ finishing?: boolean } | undefined>(undefined);
  const answerSteps = useRef(answerTrail());
  const settledFirst = useFirstWords();
  const load = loadSnapshot.current;
  // Each thing a build reads, compared one by one to tell whether a queue built ahead is this session's (`useSavedCards`), so none may be new at every render.
  const firstWords = useCallback((n: Map<string, Note>, c: Card[]) => settledFirst(load, n, c), [load]); // eslint-disable-line react-hooks/exhaustive-deps
  const buildInput: SessionBuildInput | null = cards && tables !== undefined ? {
    deck, cards, notes, now, params: allParams, settings: deckSettings, collection, studied, startedToday: introduced, crams, vacation, catchUpLimit, maintained, quiet: quiet.active, noteTypes,
    tables: tables ?? undefined, recent: forms.recent, practice: forms.practice, firstWords,
  } : null;
  const savedCards = useSavedCards(buildInput, setCards, setNotes);
  const rebuilt = useMemo(() => {
    // The verb groups practiced say what a card may ask, so nothing comes up before they're read.
    if (!cards || settle || tables === undefined) return null;
    const started = performance.now();
    const key = `${deck}:${studyDayKey(now, H)}`;
    const inputs = [notes, allParams, crams, deckSettings, collection, vacation, catchUpLimit, maintained, quiet.active, noteTypes, deckOf, tables];
    const prev = built.current;
    // The answers since the last build; undefined when the cards were changed by anything else.
    const steps = prev && answerSteps.current.since(prev.cards, cards);
    if (prev && steps && prev.key === key && inputs.every((v, i) => v === prev.inputs[i])) {
      const session = steps.reduce(afterAnswer, prev.session);
      const queue = presentSession(session, now, collection.learnAheadMinutes);
      // Built again once its mixed stretch runs out, or there's nothing to show (the done screen and its counts):
      // a card a hold has since let in, or room a progress gate has freed, comes then, as on opening the deck.
      if ((session.main.length || !prev.session.main.length) && queue.order.length) {
        built.current = { ...prev, cards, session, queue };
        answerSteps.current.readTo(cards);
        timing.queueTook(performance.now() - started);
        return built.current;
      }
      // The last answer: the queue is built again from every card for the done screen's counts, which holds the
      // thread for a while on a big collection. A loader is drawn first (`finishedFor`), so the screen doesn't freeze on the last card.
      if (!queue.order.length && prev.queue.order.length && finishedFor !== cards) return { ...prev, cards, session, queue, finishing: true };
    }
    const holdsFrom = performance.now();
    let holdsTook = 0;
    // Built ahead for cards a pass has just saved (`useSavedCards`), else now.
    const build = savedCards.builtFor(buildInput!) ?? atOnce(sessionBuildSteps(buildInput!, () => { holdsTook = performance.now() - holdsFrom; }));
    // A card the rebuilt queue leaves out only because an answer used up a limit stays in the session (`keepSessionOrder`): still new, or still a due review, and not held, buried or suspended.
    const liveById = new Map(cards.map((cd) => [cd.id, cd]));
    const stillQueued = (old: Card) => {
      const cd = liveById.get(old.id);
      return cd && studiable([cd]).length && !isBuried(cd, now, H) && !build.held.has(cd.id) && (cd.sched.state === 0 || (cd.sched.state === 2 && isDue(cd, now, H))) ? cd : undefined;
    };
    const queue = keepSessionOrder(prev?.key === key ? prev.queue : undefined, build.queue, stillQueued);
    built.current = { key, inputs, cards, session: sessionOf(queue), queue, picks: build.picks, heldToday: build.heldToday, quietToday: build.quietToday, subdecks: build.subdecks };
    answerSteps.current.readTo(cards);
    timing.queueTook(performance.now() - started);
    timing.opened('holds', holdsTook);
    timing.opened('queue', performance.now() - started - holdsTook);
    return built.current;
  }, [cards, notes, allParams, crams, deckSettings, collection, deck, now, vacation, catchUpLimit, maintained, quiet.active, noteTypes, deckOf, tables, settle, finishedFor]); // eslint-disable-line react-hooks/exhaustive-deps
  const finishing = !!rebuilt?.finishing;
  useEffect(() => (finishing ? afterPaint(() => setFinishedFor(cards)) : undefined), [finishing, cards]);
  const queue = settle ? settle.queue : rebuilt?.queue ?? null;
  // The counts in the header: from the answer at once while the queue is being rebuilt from it.
  const headerCounts = settle ? settle.counts : queue;
  // While settling, as the queue being shown was built.
  const lastBuilt = rebuilt ?? built.current;
  const heldToday = lastBuilt?.heldToday ?? 0;
  const quietToday = lastBuilt?.quietToday ?? 0;
  // Quiet mode: start it for a length (the card's chip uses the default), turn it off, or pick (the header chip and the menu).
  const startQuietMode = (choice: QuietChoice) => {
    const when = new Date();
    saveQuiet(startQuiet(choice, when, H));
    setNow(when);
    haptic.success();
    quietStrip.show({ label: `Listening cards set aside ${choice === 'manual' ? 'until you turn it off' : choice === 'tomorrow' ? 'until tomorrow' : `for ${choice === 'hour' ? '1 hour' : '3 hours'}`}` });
  };
  const turnQuietOff = () => {
    saveQuiet(null);
    quietStrip.show(null);
    setNow(new Date());
  };
  const chooseQuiet = () => chooseQuietLength({ active: quiet.active, onStart: startQuietMode, onOff: turnQuietOff });
  // While settling, `queue` still holds the card just answered, so a bar worked out from it would move
  // once on that count and again when the queue is rebuilt. It holds still until the rebuilt queue is in.
  const progressRef = useRef(0);
  if (queue && !settle) progressRef.current = sessionProgress(history.length, queue.due.length + queue.fresh.length);
  useEffect(() => { timing.flush(); }, [rebuilt]); // eslint-disable-line react-hooks/exhaustive-deps

  const queueCurrent = settle ? settle.next : queue ? currentCard(queue, preferId) : undefined;
  // A mini cram return takes the screen until it's answered; the card is the one in `cards`, as its answer left it.
  const returned = cram.showing ? cards?.find((cd) => cd.id === cram.showing && !cd.suspended && !cd.retired && !isBuried(cd, now, H)) : undefined;
  const current = returned ?? queueCurrent;
  useCardUp(!loadError && (!queue || finishing || !!current));
  // Part of every showing's key: a return adds no answer to `history`, so the same card shown twice running would keep its WebView.
  const turn = history.length + cram.returnsAnswered;
  // The count the card on screen is in, underlined in the header's counts.
  const shownCount = current ? countKind(current) : undefined;
  const counts = headerCounts ? { due: dueCounts(headerCounts).reviews, again: dueCounts(headerCounts).learning, fresh: headerCounts.fresh.length } : undefined;
  // How many cards lie under this one on the table.
  const cardsUnder = counts ? Math.max(0, counts.due + counts.again + counts.fresh - 1) : 0;
  // Each showing of a card: the same card back again (after Again, with nothing else left, or an undo)
  // is a new showing, timed, spoken and faded in afresh, as the WebView's key below does for a template card.
  // `history.length` goes back down on an undo, so card:turn alone repeats an earlier showing's key (answer A, undo, A is "A:5" again)
  // and whatever was keyed to that one came back with it: a drill already marked three of three, with buttons that mark nothing.
  // A count of key changes makes every showing's key new.
  const turnKey = current ? `${current.id}:${turn}` : undefined;
  const showingSeq = useRef({ key: turnKey, n: 0 });
  if (showingSeq.current.key !== turnKey) showingSeq.current = { key: turnKey, n: showingSeq.current.n + 1 };
  const showing = turnKey && `${turnKey}#${showingSeq.current.n}`;
  const revealed = !!showing && revealedAt === showing;
  // The back is committed: time the flip to the frames after it (a no-op unless timing is on).
  useEffect(() => { if (revealed) timing.revealShown(); }, [revealed]); // eslint-disable-line react-hooks/exhaustive-deps
  const note = current ? notes.get(current.noteId) : undefined;
  // Tagged a leech and not recovered since (`isLiveLeech`): Anki's tag stays on a recovered word, the chip doesn't.
  const liveLeech = useMemo(() => !!note && isLiveLeech(note, cards?.filter((c) => c.noteId === note.id) ?? []), [note, cards]);
  // A skill card's drill (SkillDrill.tsx): its questions run in the card, then it's rated like any card.
  // A dates drill asks only about the months and days whose words the deck knows, settled cards (src/tools/skillWords.ts).
  // Verb cards made, released a couple a day, and set aside once learned (verbCards.ts): a card it adds joins the session.
  const verbCardsAuto = useVerbCards(repo, cards, notes, H, savedCards.take);
  // A tense card's typed answer, kept in the forms practice history as Forms practice keeps one, so missed forms come back first.
  const keepPractice = useCallback((record: PracticeRecord) => {
    forms.practiced(record);
    repo.addPractice(record).catch((e) => Alert.alert("Couldn't save this answer", failureText(e, { next: 'Your rating for the card still counts. Forms practice won\'t know about this answer.' })));
  }, [repo, forms.practiced]); // eslint-disable-line react-hooks/exhaustive-deps
  const markPractice = useCallback((record: PracticeRecord, correct: boolean) => {
    forms.marked(record, correct);
    repo.markPractice(record, correct).catch((e) => Alert.alert("Couldn't save this change", failureText(e, { next: 'Your rating for the card still counts. Forms practice won\'t know about it.' })));
  }, [repo, forms.marked]); // eslint-disable-line react-hooks/exhaustive-deps
  // Whether a verb (noun) missed on an irregular form gets a card of its own in `deck`: it adds them on its own, and the word has none yet.
  const newVerbCard = (deck: string, kind: WordCardKind) => {
    if (!verbCardsAuto(deck, kind)) return () => false;
    const have = new Set([...notes.values()].flatMap((n) => { const v = verbCardOf(n.tags); return v && v.kind === kind && isInDeck(n.deck, deck) ? [v.wordNoteId] : []; }));
    return (wordNoteId: string) => !have.has(wordNoteId);
  };
  const talks = useTalkSet(note);
  const drill = useMemo((): Drill | EarDrill | undefined => {
    // An ear training card asks what its step does, whatever else is in the collection.
    const ear = note ? earStepOf(note.tags) : undefined;
    if (ear) return { step: ear };
    // A verb (noun) card asks its word's irregular forms in the tenses (cases) its language's tense (case) cards have reached; with none to ask (the word's Forms emptied since) it shows as a plain card.
    const verbCard = note ? verbCardOf(note.tags) : undefined;
    if (verbCard) {
      const verbNote = notes.get(verbCard.wordNoteId);
      const verb = verbNote && tenseVerbOf(verbNote);
      if (!cards || !verb) return undefined;
      const tenses = verbCardTenses(verbCard.language, runningTenses(notes.values(), cards, skillLanguageDeck(note!.deck), verbCard.kind), verbCard.kind);
      return irregularQuestions(verbCard.language, verb, tenses).length ? { step: verbStep(verb.noteId, verb.entry, verbCard.kind), language: verbCard.language, verbs: [verb], tenses, practice: forms.practice, onPractice: keepPractice, onMark: markPractice } : undefined;
    }
    // A spelling card asks its word, copied while the card is new; with the word gone or no longer one word, it shows as a plain card.
    const spellCard = note ? spellingCardOf(note.tags) : undefined;
    if (spellCard) {
      const word = spellingWord(notes.get(spellCard.wordNoteId));
      return word ? { step: { id: `spell-${spellCard.wordNoteId}`, group: 'spelling', title: word.meaning, selfCheck: '' }, language: spellCard.language, spell: { word, copy: !!current && current.sched.state === 0 } } : undefined;
    }
    // A takes card asks one of its own sentences (takesCards.ts); with none, or its word's takes line gone, it shows as a plain card.
    const takesCard = note ? takesCardOf(note.tags) : undefined;
    if (takesCard) {
      const word = takesWord(notes.get(takesCard.wordNoteId));
      const sentences = takesSentences(note!.fields.Back ?? '');
      return word && sentences.length ? { step: { id: `takes-${takesCard.wordNoteId}`, group: 'takes', title: word.entry, selfCheck: '' }, language: takesCard.language, takes: { word, sentences } } : undefined;
    }
    const found = note ? drillOfTags(note.tags) : undefined;
    // A sentence frame's slot takes the deck's words tagged with a category it accepts; a card with too few to draw a round from (a deck edited since it was released) shows as a plain card, not a drill that repeats a word.
    if (found?.step.group === 'frames') {
      if (!cards) return undefined;
      const fillers = frameFillers(notes.values(), cards, skillLanguageDeck(note!.deck));
      return hasSentenceWords(found.step, found.language, fillers) ? { ...found, fillers, lesson: !!current && current.sched.state === 0 } : undefined;
    }
    // A grammar point's card asks its frames with the deck's words: the lesson first while the card is new, and its negative and past sentences once it has settled.
    if (found?.step.group === 'grammar') {
      if (!cards || !current) return undefined;
      const fillers = frameFillers(notes.values(), cards, skillLanguageDeck(note!.deck));
      return hasSentenceWords(found.step, found.language, fillers) ? { ...found, fillers, later: isSettled(current), lesson: current.sched.state === 0 } : undefined;
    }
    // A tense card asks the learner's verbs, missed forms first; with too few (a deck edited since it was released) it shows as a plain card.
    // A case card likewise asks the learner's nouns.
    if (found && isFormStep(found.step)) {
      if (!cards) return undefined;
      const verbs = tenseVerbs(notes.values(), cards, skillLanguageDeck(note!.deck));
      return tenseVerbCount(found.step.tense, verbs) >= TENSE_KEEP_VERBS ? { ...found, verbs, practice: forms.practice, onPractice: keepPractice, onMark: markPractice, newVerbCard: newVerbCard(skillLanguageDeck(note!.deck), found.step.group === 'declension' ? 'noun' : 'verb') } : undefined;
    }
    // Articles and adjectives ask the learner's nouns and adjectives; with too few (a deck edited since) it shows as a plain card.
    if (found?.step.group === 'articles') {
      if (!cards) return undefined;
      const deck = skillLanguageDeck(note!.deck);
      const verbs = tenseVerbs(notes.values(), cards, deck);
      const fillers = frameFillers(notes.values(), cards, deck);
      return adjectiveMissing(found.language, (found.step as ArticleStep).rung, verbs, fillers, true) ? undefined : { ...found, verbs, fillers };
    }
    // A Picture card shows the learner's words that have a drawing; with too few (words forgotten since, and the card not put back to waiting yet) it shows as a plain card.
    if (found?.step.group === 'picture') {
      if (!cards) return undefined;
      const pictured = pictureWordsIn(found.language, notes.values(), cards);
      return pictureMissing(found.language, pictured, true).length ? undefined : { ...found, pictured };
    }
    // Aspect in the learner's own examples asks their verbs' labeled sentences; with too few it shows as a plain card.
    if (found && (found.step as ContrastStep).own) {
      if (!cards) return undefined;
      const verbs = tenseVerbs(notes.values(), cards, skillLanguageDeck(note!.deck));
      return aspectMissing(found.language, verbs, true) ? undefined : { ...found, verbs };
    }
    // A Listening or Replying card asks one of what its unit has on this phone (useUnitTalks.ts).
    if (found && isTalkStep(found.step)) return { ...found, talks };
    // Which word fits opens with its words' rules while the card is new, then its meanings to sort.
    if (found?.step.group === 'contrast') return { ...found, lesson: !!current && current.sched.state === 0 };
    if (!found || found.step.group !== 'dates' || !cards) return found;
    const known = knownHeadwords(notes.values(), cards, skillLanguageDeck(note!.deck));
    return { ...found, months: knownMonths(found.language, known), days: knownDays(found.language, known) };
  }, [note, notes, cards, current?.id, forms.practice, verbCardsAuto, talks]); // eslint-disable-line react-hooks/exhaustive-deps
  const gated = useConjugationGate({ tables, shown: shownVerbs, picks: lastBuilt?.picks, drill, deck: note?.deck, notes, cards, practice: forms.practice, onPractice: onPracticeForms, onPutOff: (kind) => putOffTable(kind, now, H), onShown: markShown });
  const skill = useSkillDrill(showing, gated, current ? String(current.id) : undefined, ratingsShown(answerButtons).includes(2), H);
  // This sentence is odd (the "…" menu): the word is left out of the sentence on screen, and another is asked, its answer hidden again.
  const odd = useOddSentence(skill, current?.id, notes, () => setRevealedAt(undefined));
  // A skill drill of one question has no marks to finish it: once its answer is shown, by the button, a tap on the card or a spoken answer, the card is revealed for rating.
  const revealSkill = useRef<() => void>(() => undefined);
  // So does one left after its last mark and before its rating: it goes straight to its rating buttons.
  useEffect(() => { if (skill.done && !revealed) revealSkill.current(); }, [skill.done, revealed]);
  // What releasing wrote, taken into the open session: a step set aside leaves it, and a drill card brought into the week can come up.
  useSkillRelease(repo, cards, notes, deckSettings, allParams, H, savedCards.take);
  // What the Listening and Replying cards need soon, asked for from the server.
  useTalksAhead(repo, cards, notes, H);
  // After a drill card's sixth clean week, an offer to stop practicing its step (SkillStopStrip.tsx).
  const stopSuggestion = useStopSuggestion(repo, H, useCallback((n: Note, ids: string[]) => {
    setNotes((prev) => new Map(prev).set(n.id, n));
    const stopped = new Set(ids);
    setCards((prev) => prev && prev.map((cd) => (stopped.has(cd.id) ? { ...cd, suspended: true } : cd)));
  }, []));
  // The aspect check on a Russian or Polish verb's front (AspectCheck.tsx): optional, and only outlines a rating.
  const aspectCheck = useAspectCheck(showing, current && note && aspectCheckOn(note.deck, deckSettings) ? aspectToCheck(note, current) : undefined);
  // A miss on the aspect check suggests Hard; with Hard turned off it's Again, the button that's there.
  const slowRule = current && note ? slowAnswerRule(cardHomeDeck(current, note.deck), deckSettings) : undefined;
  const slowMs = revealed && slowTook?.showing === showing ? slowTook.ms : undefined;
  const slow = !!slowRule && slowMs !== undefined && wasSlow(slowRule, slowMs);
  // A slow answer outlines Again or Hard (`slowAnswer.ts`) when nothing else has a say; like the others, only the tap rates.
  const suggestedRating = skill.suggested ?? (aspectCheck.suggested === 2 && !ratingsShown(answerButtons).includes(2) ? 1 : aspectCheck.suggested)
    ?? (slow && slowRule ? slowRating(slowRule, ratingsShown(answerButtons)) : undefined);
  const glossFor = useCardGlosses(glossing, queue?.order, notes);
  // Look it up on an Anki-template card: a word held, or tapped on the answer side (PageLookUp.tsx).
  const pageLookUp = usePageLookUp(glossing, current, note);
  useEffect(() => { forms.showing({ card: current, note, revealed }); }, [current, note, revealed, forms.showing]); // eslint-disable-line react-hooks/exhaustive-deps
  // A deck that holds several languages (Languages: Polish, Thai, German...) marks each card with its own. A frequency tier ("Thai::Tier 3") is part of its language, not a language of its own, so it's looked past.
  const tintOf = useDeckTint();
  // The decks the cards are in, from the last build of the queue (above).
  const subdecks = lastBuilt?.subdecks ?? NO_SUBDECKS;
  const cardLanguage = useMemo((): CardLanguage | undefined => {
    const sub = current && note ? subdeckOf(untiered(cardHomeDeck(current, note.deck)), deck) : null;
    if (!sub || subdecks.size < 2) return undefined;
    const { emoji, rest } = leadingEmoji(sub.slice(sub.lastIndexOf('::') + 2));
    return { emoji, name: rest, wash: tintOf(sub) };
  }, [current, note, deck, subdecks, tintOf]);
  // The card's own deck decides its FSRS settings, not the deck being studied.
  // A drill card's maximum interval is a week or a month (`cardAnswerParams`), whatever its preset says, unless it is one thing to know (`drillMaxDays`).
  const cardParams = note && current ? cardAnswerParams(current, note, allParams) : undefined;
  const noteType = note && current?.kind.startsWith('t') && !isOmnilanguage(note) ? noteTypes.get(note.model) : undefined;
  // What's typed into a {{type:}} card's box, compared on the back once the answer is shown.
  const [typed, setTyped] = useShowingState(showing, '');
  // The learner marked the typed answer correct: the suggested rating becomes Good. Starts off with each showing.
  const [markedRight, setMarkedRight] = useState(false);
  // A typing box sits in the footer, so the screen is padded by the keyboard's height while it's up (`keyboardPadding`).
  const insets = useSafeAreaInsets();
  const header = useHeaderInset();
  // Editing a card's Notes or Mnemonic in place is the other way the keyboard comes up: the footer stays put under
  // it (padding the screen would lift the buttons and squeeze the card to a sliver), and the card scrolls the box clear.
  const cardScroll = useKeyboardScroll();
  // Clear of the language pill at the card's top edge.
  const cardJump = useCardJump(showing, revealed, cardScroll, space.xxl + space.xl);
  // The own-hook box on the back is a Mnemonic box too, so it takes the same layout (`typingInCard` below).
  const [hookFocused, setHookFocused] = useState(false);
  const typedShown = revealed ? typed : '';
  // The card's preset says whether its sounds play on their own (Anki's autoplay): a template card's sounds
  // and {{tts:}}, and an Omnilanguage card's recording or phone voice (`autoplayFor`).
  // Quiet mode plays nothing, whatever the preset says.
  const presetAutoplay = (cardParams?.autoplay ?? true) && !quiet.active;
  // The volume warning (src/core/volumeWarning.ts): a side that comes up while the speaker's volume is too loud
  // holds its sound, and VolumeStrip says so, until the volume comes down or the strip is closed for the session.
  // Latched per side, so turning the volume up after a card has played doesn't stop or replay it.
  const soundPrefs = useSoundPrefs();
  const [volumeClosed, setVolumeClosed] = useState(false);
  const loudVolume = useLoudVolume(quiet.active ? null : soundPrefs.warnAbove, volumeClosed);
  // The missed card's mnemonic cover (MissMnemonic.tsx) holds the next card's sound the same way: it plays on Continue, not underneath.
  const holdSound = loudVolume !== null || !!missCover.shown;
  const sideKey = showing ? `${showing}:${revealed ? 'back' : 'front'}` : '';
  const latch = useRef({ key: '', held: false });
  if (latch.current.key !== sideKey) latch.current = { key: sideKey, held: holdSound };
  else if (!holdSound) latch.current.held = false;
  const sideHeld = latch.current.held;
  const autoplay = presetAutoplay && !sideHeld;
  // The font this card is set in: its deck's cycle, else the font chosen for its language (the Text menu), else the app's font when cards use it, else the system font (`cardFontFor`).
  const fontOf = (card: Card, n: Note) => {
    const pool = availableFonts(deckCardFonts(cardHomeDeck(card, n.deck), deckSettings), appFont.installed);
    const chosen = languageChoice(appFont.settings, speechLangFor(n));
    return cardFontFor(pool, card.id, fontSession) ?? (chosen ? availableFont(chosen, appFont.installed) : undefined) ?? (appFont.settings.onCards ? appFont.font : 'system');
  };
  const cardFont = note && current ? fontOf(current, note) : appFont.settings.onCards ? appFont.font : 'system';
  // The English on a card takes the font chosen for it on that language's cards (Settings, Font), over the card's own.
  const englishOf = (n: Note) => {
    const chosen = englishChoice(appFont.settings, speechLangFor(n));
    return chosen ? availableFont(chosen, appFont.installed) : undefined;
  };
  const cardEnglish = note ? englishOf(note) : undefined;
  const pageFontOf = (id: AppFont) => ({ id, base: isBundled(id) ? cardFontsBase() : downloadedFontsBase() });
  // The Text menu's font rows, for the card's language. A deck with fonts of its own keeps them, so the menu has none for its cards.
  const [textSize, chooseTextSize] = useTextSize();
  // The card's font and text size, around whatever of the card is drawn natively.
  const fontScope = { font: cardFont, english: cardEnglish, scale: textScale(textSize) };
  const cardText = useTextFont(note ? speechLangFor(note) : undefined);
  const deckOwnsFont = !!note && !!current && deckCardFonts(cardHomeDeck(current, note.deck), deckSettings).length > 0;
  /**
   * A template card's sides as pages, or undefined for a card that renders natively. The card showing
   * and the one loaded ahead of it (below) both come from here, so the page loaded ahead is the very
   * page shown once that card comes up, and its WebView has nothing to load.
   */
  const templatePage = (card: Card | undefined, typedIn: string) => {
    const n = card && notes.get(card.noteId);
    const model = n && card.kind.startsWith('t') && !isOmnilanguage(n) && !skillCardOf(n) ? noteTypes.get(n.model) : undefined;
    if (!card || !n || !model) return undefined;
    const ord = Number(card.kind.slice(1));
    const { front, back, typeAnswer } = renderTemplateCard(n, model, ord, typedIn, card);
    const font = fontOf(card, n);
    const opts = {
      css: model.css, ord, dark, autoplay: (paramsForDeck(cardHomeDeck(card, n.deck), allParams)?.autoplay ?? true) && !quiet.active && (card === current ? !sideHeld : !holdSound),
      mediaBase: mediaBaseUri(), mathjax: mathjaxUri(),
      colors: { background: c.surface, text: c.text, cloze: c.countNew },
      font: font === 'system' ? undefined : pageFontOf(font),
      english: englishOf(n) ? pageFontOf(englishOf(n)!) : undefined,
      language: speechLangFor(n), thai: thaiTextStyle(thaiSize), scale: textScale(textSize), underPill: !!cardLanguage, pinned: !!pinnedLines(n, noteTypes.get(n.model)),
    };
    return { front: cardDocument(front, opts), back: cardDocument(back, opts), typeAnswer, frontAudio: sideAudio(front), backAudio: sideAudio(back), frontSounds: soundFiles(front) };
  };
  // This memo and aheadPage's below render the same page, so they take the same inputs: keep their dependency lists in step.
  const page = useMemo(() => templatePage(current, typedShown), [note, noteType, current?.id, current?.kind, dark, c, typedShown, autoplay, cardFont, cardEnglish, thaiSize, textSize, !!cardLanguage]); // eslint-disable-line react-hooks/exhaustive-deps
  // The next card's question, loaded out of sight while this one is studied, so a template card
  // comes up without a blank card while its page loads. After a native card too (a Basic skill card in a
  // Languages deck comes after word cards): the WebView slot below is then kept offstage just to hold it.
  // A drill card draws natively (SkillDrillCard), so it has no page to load. Not while settling: that
  // queue still has the card just answered in it.
  const upcoming = queue && !settle ? upNext(queue, current) : undefined;
  const upcomingNote = upcoming && notes.get(upcoming.noteId);
  const ahead = upcomingNote && !drillOfTags(upcomingNote.tags) && !earStepOf(upcomingNote.tags) ? upcoming : undefined;
  const aheadPage = useMemo(
    () => templatePage(ahead, ''),
    [ahead?.id, ahead?.kind, notes, noteTypes, allParams, deckSettings, dark, c, appFont, thaiSize, textSize, holdSound, !!cardLanguage], // eslint-disable-line react-hooks/exhaustive-deps
  );
  // Which word a reverse card wants when other notes share its meaning (synonyms.ts), from every note loaded.
  const wanted = useMemo(() => wantedLinesOf(notes.values()), [notes]);
  const readingLineFor = useReadingLines(glossing, queue?.order, notes);
  // The card as drawn, its answer side with a line from a text read under the note's own example (reader/readingLines.ts).
  // The Japanese accent dictionary, once downloaded (Settings, Speaking): a card's reading shows its accent.
  const accentDictionary = useAccentDictionary();
  // The Norwegian tone dictionary, shipped in the app: a Norwegian card's back shows its word's tone as a chip.
  const norwegianTones = useNorwegianTones(!!note && isNorwegian(speechLangFor(note)));
  // Words that sound identical (soundAlikes.ts): their listening cards play a sentence and name each other.
  const soundAlikes = useMemo(() => soundAlikesIn(notes.values()), [notes]);
  // A well-known word's listening card, and one of a word that sounds like another, plays its example sentence instead of the word (reader/heardSentence.ts).
  const heard = useHeardSentence({ showing, card: current, note, upcoming: queue?.order, notes, settings: deckSettings, glossFor, soundsLikeAnother: (n) => soundAlikesOf(soundAlikes, n, accentDictionary).length > 0, prepare: (text, speech) => { void drillClip(repo, glossing?.api ?? null, text, speech); } });
  const rendered = useMemo(() => {
    const plain = current && note && !page ? (skillCardOf(note) ?? renderCard(note, current.kind, wanted.get(note.id))) : undefined;
    if (!plain) return undefined;
    const marked = note ? withSoundAlikes(plain, current!.kind, soundAlikesOf(soundAlikes, note, accentDictionary)) : plain;
    const drawn = heard ? withHeardSentence(marked, heard, htmlToText(note!.fields.Entry ?? '')) : marked;
    const kana = accentDictionary && drawn.speechLang?.startsWith('ja') ? cardReading(note!.fields.KanaReading) : '';
    const accents = kana ? accentsOf(accentDictionary!, htmlToText(note!.fields.Entry ?? ''), kana) : [];
    const entry = htmlToText(note!.fields.Entry ?? '');
    const tones = norwegianTones && isNorwegian(drawn.speechLang) ? tonesOf(norwegianTones, entry) : [];
    // The tone as a chip on the answer, and written after the word itself (shown on the front once the answer is).
    const back = withToneMark(withToneChip(withAccentOnReading(withReadingLine(drawn.back.blocks, readingLineFor(current!, note!), lineWord(note!)), kana, accents), toneChip(tones)), entry, toneMark(tones));
    return { ...drawn, front: { ...drawn.front, blocks: withToneMark(drawn.front.blocks, entry, toneMark(tones)) }, back: { ...drawn.back, blocks: back } };
  }, [current, note, page, wanted, soundAlikes, heard, readingLineFor, accentDictionary, norwegianTones]);
  // The answer in parts (the word, Notes, Examples...), and the small question a card that asks for the word leaves above it.
  const backParts = useMemo(() => (rendered && note ? cardParts(rendered.back.blocks, isOmnilanguage(note)) : []), [rendered, note]);
  const asked = useMemo(() => (revealed && rendered && note && current ? askedLine(note, current.kind, rendered.front) : undefined), [revealed, rendered, note, current]);
  // A numbered Meaning's senses, tapped as missed on the answer and reminded about next time (src/core/senseMarks.ts).
  const senseMarks = useSenseMarks(showing, rendered, current ? misses.log.get(current.id) : undefined, current ? answeredSince(misses.times.get(current.id), sessionStart.current) : false);
  // The card's word with its reading over its kanji once the answer shows (Settings, Furigana), whichever side it's on.
  const wordRuns = rendered ? cardWordRuns([...rendered.front.blocks, ...rendered.back.blocks], furigana) : null;
  // The card's word, pinned over the answer once it scrolls away (PinnedWord.tsx). A tap on the bar takes a template card's page to its top.
  const pinned = useMemo(() => (note ? pinnedLines(note, noteTypes.get(note.model)) : undefined), [note, noteTypes]);
  const [pageTop, setPageTop] = useState(0);
  // The fuzz seed and load balancer for answering the current card, as Anki has them: the buttons show what an answer does.
  const baseContext = (card: Card, when: Date, params = cardParams): AnswerContext => {
    const seed = fuzzSeed(card.ankiId, card.sched.reps) ?? BigInt.asUintN(64, fnvHash(card.id) + BigInt(card.sched.reps));
    // A card in a filtered deck has no preset there, so Anki fuzzes it without balancing.
    const balance = collection.loadBalancer === false || card.filteredDeck ? undefined : balancerFor(loadSnapshot.current, card, {
      preset: params?.presetId, seed, easyDays: params?.easyDays, buryReviews: !!params?.bury?.reviews,
      nextDayAt: nextStudyDayStart(when, H),
    });
    return { seed, dayStartsAtHour: H, balance, capDays: capDays(crams, notes.get(card.noteId), when, H), goodGraduates: skill.clears(String(card.id)) || goodSkipsSteps(card, notes.get(card.noteId), cards ?? [], when, H) };
  };
  // The current card's context, worked out once per showing rather than on every render: the load balancer walks every
  // card due in the next 99 days, and the answer side asks for it several times a render (the buttons, the sooner offer).
  // A change to the snapshot (an answer, an undo, a reload) always comes with a new `current`.
  const clears = !!current && skill.clears(String(current.id));
  const skipsSteps = useMemo(() => !!current && goodSkipsSteps(current, note, cards ?? [], now, H), [current, note, cards, now, H]);
  const currentBase = useMemo(() => (current ? baseContext(current, now) : undefined), [current, now, cardParams, collection.loadBalancer, crams, notes, clears, skipsSteps]); // eslint-disable-line react-hooks/exhaustive-deps
  // What Good would bring the current card back in, counted from `from` (a lookalike) or its last review. Each `from` is worked out once.
  const goodFrom = useMemo(() => {
    const known = new Map<number | undefined, string>();
    return (from?: Date): string => {
      const at = from?.getTime();
      if (!known.has(at)) known.set(at, current && currentBase ? previewIntervals(current.sched, now, cardParams, { ...currentBase, countFrom: from })[3] : '');
      return known.get(at)!;
    };
  }, [current, now, cardParams, currentBase]);
  // A lookalike may have given the answer away: counted from when it was seen, unless turned off, or unless
  // that wouldn't change Good's interval (the offer isn't shown then, so it mustn't apply unseen).
  const soonerApplies = !!forms.countFrom && goodFrom(forms.countFrom) !== goodFrom();
  const answerContext = (card: Card, when: Date, params = cardParams): AnswerContext => ({
    ...baseContext(card, when, params), countFrom: card.id === current?.id && soonerApplies ? forms.countFrom : undefined,
  });
  const intervals = useMemo(
    () => (current && currentBase && revealed ? previewIntervals(current.sched, now, cardParams, { ...currentBase, countFrom: soonerApplies ? forms.countFrom : undefined }) : undefined),
    [current, currentBase, revealed, now, cardParams, soonerApplies, forms.countFrom],
  );

  // The card's sounds: its recording or the phone's voice, the example sentence, {{tts:}} tags and Record yourself (useReviewSound.ts).
  const { player, recordingUri, self, speak, sayPhrase, preparePhrase, speechLang, speakSentence, readAloud, stopCarried, playPageSide } = useReviewSound({ repo, rendered, current, quiet });
  // A drill card's sounds, held and silenced as the card's own are.
  const drillSound = useDrillSound({ showing, hold: holdSound, enabled: presetAutoplay, say: sayPhrase });
  const hearing = useSkillHearing({ skill, showing, repo, sound: drillSound });
  const talk = useSkillTalk({ skill, showing, repo, sound: drillSound, quiet: quiet.active, hideAnswer: () => setRevealedAt(undefined) });
  const picture = useSkillPicture(skill, showing);
  // The keyboard's room is kept for a reply's box as for the others.
  const talkAsking = !!talk.asked && !skill.shown;
  const pageAudio = page && (revealed ? page.backAudio : page.frontAudio);
  useEffect(() => {
    if (pageAudio) playPageSide({ ...pageAudio, revealed }, autoplay);
  }, [current?.id, revealed, autoplay]); // eslint-disable-line react-hooks/exhaustive-deps
  // A template card's sounds, as its page reports them (`pageAudioMessage`), for Auto Advance's "Wait for audio".
  const pageSound = useRef({ playing: false, endedAt: 0 });
  useEffect(() => { pageSound.current = { playing: false, endedAt: 0 }; }, [showing, revealed]);
  // A new card starts with a clean whiteboard; showing the answer keeps the writing, to compare.
  useEffect(() => { setBoard((b) => (b.strokes.length ? { ...b, strokes: [] } : b)); }, [showing]);
  const onPageMessage = (data: string) => {
    const audio = pageAudioMessage(data);
    if (audio) { pageSound.current = audio === 'start' ? { playing: true, endedAt: 0 } : { playing: false, endedAt: Date.now() }; return; }
    try {
      const i = JSON.parse(data)?.tts;
      const tag = typeof i === 'number' ? pageAudio?.tts[i] : undefined;
      // A tap on the card's own speak button: in Quiet mode it opens the choices, as every play button does.
      if (tag) { if (quiet.active) chooseQuiet(); else readAloud([tag]); }
    } catch { /* not a message of ours */ }
  };

  // The time Anki records against each answer, a drill's step by step.
  const answerClock = useAnswerClock(showing, skill.steps, cardParams);
  // When the card came up, for a slow answer's suggestion.
  const shownAt = useRef(Date.now());
  // The frame waiting to start the answer's sound (`reveal`), and the showing on screen now, so a sound that comes
  // due after an answer or a new card isn't played over the next one.
  const answerSound = useRef(0);
  const showingNow = useRef(showing);
  showingNow.current = showing;
  useEffect(() => () => cancelAnimationFrame(answerSound.current), []);
  // One warning per session if answers can't be written into the Anki collection.
  const warnedAnki = useRef(false);
  useEffect(() => { shownAt.current = Date.now(); leftApp.current = false; }, [showing]);
  // Whether the app was left while this card was up: that time isn't thinking time, so no slow answer is suggested for it.
  const leftApp = useRef(false);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => { if (state !== 'active') leftApp.current = true; });
    return () => sub.remove();
  }, []);
  // Each card, and each time a card comes back, starts with an empty box.
  // After a flip back (`flipBack`) the box keeps what was typed.
  const flippedFrom = useRef<string | undefined>(undefined);
  const keptTyped = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (revealed) return;
    setTyped(flippedFrom.current === showing ? keptTyped.current ?? '' : '');
    setMarkedRight(false);
    keptTyped.current = undefined;
  }, [showing, revealed]);
  // Type it (activeRecall.ts): the box a reverse card's word is typed into, opened from beside Show answer.
  const [typing, setTyping] = useShowingState(showing, false);
  // Whether the box was last filled by speaking (Answer by speaking, src/core/speaking.ts), for "You said".
  const [spokenIn, setSpokenIn] = useShowingState(showing, false);
  // An Omnilanguage card knows its language; an Anki type-in answer on another note type is read from its script.
  const typeInExpected = page?.typeAnswer?.expected;
  // A template card's answer is read by its script, kanji alone in a Japanese note as Japanese (`answerKeyboard`).
  const typedTag = rendered?.speechLang ?? (typeInExpected ? answerKeyboard(stripExpected(typeInExpected), note ? speechLangFor(note) : undefined) : undefined);
  // A box that takes focus by itself (a typed card, Type it, a tense drill) has the keyboard's room from its first frame.
  const tenseBox = !!drill && (skill.question?.kind === 'tense' || skill.question?.kind === 'spell' || skill.question?.kind === 'heard') && !skill.lesson && !skill.shown && !skill.done;
  const boxComing = !revealed && !spokenIn && (drill ? tenseBox || talk.typing || picture.typing : !!page?.typeAnswer || typing);
  const keyboard = useReservedKeyboard(boxComing ? `${showing}:${skill.results.length}` : '', drill?.language ? LANGUAGES[drill.language].speech : typedTag);
  // The keyboard stays up while a typed answer is rated, for the next typed card (useKeyboardHold.tsx).
  const keyboardHold = useKeyboardHold(drill?.language ? LANGUAGES[drill.language].speech : typedTag, skill.question?.kind === 'heard' ? 'number-pad' : undefined);
  // The next card waits behind Type it, which opens by itself for someone who was typing.
  const typeItNext = keyboardHold.held && !revealed && !typing && !!rendered && !!note && !!current && !!typeItAnswer(note, current);
  useEffect(() => { if (typeItNext) setTyping(true); }, [typeItNext]); // eslint-disable-line react-hooks/exhaustive-deps
  // A card with nothing to type puts the keyboard away, once it's known what the card asks.
  const cardReady = drill ? !!(skill.question || skill.lesson) : !!(rendered || page);
  // Not once a drill is done: its reveal, in an effect above, has just taken the keyboard to hold it.
  useEffect(() => {
    if (!revealed && !skill.done && cardReady && !boxComing && !typeItNext) keyboardHold.release();
  }, [showing, revealed, skill.done, cardReady, boxComing, typeItNext]); // eslint-disable-line react-hooks/exhaustive-deps
  // The card Answer by speaking started on: its saved audio becomes Record yourself's take only if that is still the card (`self.adopt`).
  const listenedFor = useRef<string | null>(null);
  // Whether this card's buttons ask for the word first (Say it or Type it, then a quieter Show answer).
  const asks = !!rendered && !!note && !!current && asksFirst(askFirst.on, askFirst.off, note.deck) && !!typeItAnswer(note, current);
  const saidAnswer = useRef<(text: string) => void>(() => undefined);
  const spoken = useSpokenAnswer(answerSpeech(rendered?.speechLang), {
    expected: rendered && note && current ? typeItAnswers(note, current) : undefined,
    onBeforeListen: () => { Keyboard.dismiss(); self.stop(false); listenedFor.current = current?.id ?? null; },
    // Where the card asks first, the box stays away while it listens, and the answer shows once what was said is in.
    onHeard: (text) => { if (asks && !typing) return; setTyping(true); setSpokenIn(true); setTyped(text); },
    onSaid: asks ? (text) => saidAnswer.current(text) : undefined,
    // One microphone for both: on a card with a recording to compare against, what's said is also the take.
    keepTake: !!rendered && canRecordYourself(rendered),
    onTake: (uri) => self.adopt(uri, listenedFor.current),
  });
  useEffect(() => { spoken.cancel(); spoken.clearProblem(); }, [showing, quiet.active]); // eslint-disable-line react-hooks/exhaustive-deps
  const ownHook = useOwnHook(repo, showing, useCallback((n: Note) => setNotes((prev) => new Map(prev).set(n.id, n)), []));
  const fieldEdit = useFieldEdit(repo, writes, useCallback((n: Note) => setNotes((prev) => new Map(prev).set(n.id, n)), []));
  // A Thai noun's classifier, picked from four before the answer (ClassifierPick.tsx).
  const classifier = useClassifierPick(showing, current, page ? undefined : note, notes);
  // The "not this word" box under an answer's Sense (useSenseContrast.ts).
  const contrast = useSenseContrast({
    repo, writes, card: current, note, decks: glossing?.decks, addWord: onAddWord,
    onOpenNote: (noteId, closed) => onEditNote({ noteId }, (result) => { if (result) closed(); }),
    onSaved: useCallback((n: Note) => setNotes((prev) => new Map(prev).set(n.id, n)), []),
  });
  // The session end's list of misses, and what of them Similar words can practice (SessionMisses.tsx).
  const sessionMisses = useSessionMisses(history, notes, cards, !!onPracticeMisses, noteTypes, confused.pairs, !current || !note || (!rendered && !page));
  const newWordsStep = useNewWordsStep(deck, c.teal);

  // A natively drawn card is on screen the frame after it's committed (a template card says so itself: CardWebView's onShown).
  useEffect(() => {
    if (!timing.on || !showing || page) return;
    const frame = requestAnimationFrame(() => timing.shown(showing));
    return () => cancelAnimationFrame(frame);
  }, [showing, timing.on]); // eslint-disable-line react-hooks/exhaustive-deps

  // The card whose sounds play by themselves. A drill card has none: it shows its own questions, not the note's
  // sides, and says its own answers (SkillDrill.tsx). Playing the note's here, even a silent one, cancels those.
  const soundCard = drill ? undefined : rendered;
  // Auto-speak the front when a card with audio appears.
  useEffect(() => {
    if (soundCard) speak(autoplayFor(soundCard, false, autoplay), { wait: true });
  }, [showing]); // eslint-disable-line react-hooks/exhaustive-deps
  // A side whose sound the volume warning held plays once the volume comes down or the strip is closed. A
  // template page does this itself, rebuilt with autoplay on (`page`).
  const heldBefore = useRef({ key: '', held: false });
  useEffect(() => {
    const before = heldBefore.current;
    heldBefore.current = { key: sideKey, held: sideHeld };
    if (before.key === sideKey && before.held && !sideHeld && soundCard) speak(autoplayFor(soundCard, revealed, presetAutoplay), { wait: true });
  }, [sideKey, sideHeld]); // eslint-disable-line react-hooks/exhaustive-deps
  // VolumeStrip shows only while a side's sound is actually held: one with nothing to play needs no warning.
  const sideWouldPlay = rendered
    ? !!soundCard && !!autoplayFor(soundCard, revealed, presetAutoplay)
    : !!pageAudio && presetAutoplay && (pageAudio.hasSound || pageAudio.mediaSound || pageAudio.tts.length > 0);
  const volumeWarning = (sideHeld && sideWouldPlay) || drillSound.waiting ? loudVolume : null;

  /** Whether a mini cram return may show this card: it's still there and not held back, as `changed` left it. */
  const usableAfter = (changed: Map<string, Card>, pool: Card[]) => (id: string) => {
    const cd = changed.get(id) ?? pool.find((x) => x.id === id);
    return !!cd && !cd.suspended && !cd.retired && !isBuried(cd, new Date(), H);
  };

  /** Missed it or Got it on a mini cram return: nothing is scheduled or written, and it isn't in undo. */
  const answerReturn = (card: Card, got: boolean) => {
    haptic.answer();
    cardMotion.current?.flash(got ? 3 : 1);
    cram.returned(card.id, got, !queueCurrent, usableAfter(new Map(), cards ?? []));
    setRevealedAt(undefined);
  };

  /**
   * Answers the card on screen. `redo` answers a card that isn't on screen instead: Change to Good or Again
   * answers the card it just undid, in the same step as the undo, so that card never comes back
   * to the screen between the two. The caller then holds `busy`, and `cards` is the list with that
   * card (and the siblings its first answer buried) put back as they were.
   */
  const answer = async (rating: RatingValue, miss?: string, redo?: { card: Card; note: Note; cards: Card[]; takenMs: number }, graded = false) => {
    // A mini cram return is practice: Missed it or Got it, with nothing written and nothing scheduled.
    if (!redo && returned && current === returned) { answerReturn(returned, rating > 1); return; }
    const cur = redo ? redo.card : current;
    const nt = redo ? redo.note : note;
    const params = redo ? cardAnswerParams(redo.card, redo.note, allParams) : cardParams;
    const pool = redo ? redo.cards : cards ?? [];
    if (!cur || !nt) return;
    if (!redo && (busy.current || cur === lastAnswered.current)) return;
    if (!redo) busy.current = true;
    if (redo) skill.redone(String(cur.id), rating);
    else skill.rated(rating);
    // A grammar card's sentences are kept as drill answers too, which Read & Listen's rotation and the Know it suggestion count. Never the rating.
    if (!redo && drill?.step.group === 'grammar' && skill.asked.length) {
      const point = (drill.step as GrammarStep).point;
      const results = skill.asked.map((a) => a.right);
      const at = new Date();
      void reviewWrites.add(async () => {
        for (const a of cardAnswers(point, String(cur.id), studyDayKey(at, H), results, at, await repo.listGrammarAnswers())) await repo.addGrammarAnswer(a);
      }).catch(() => undefined); // Practice's record only: the card's own answer is written apart from it.
    }
    // A reason is kept with Again only; a missed sense with whichever rating was pressed (senseMarks.ts). Neither reaches the scheduler.
    // With a sense marked and no reason chosen, the marks are the reason, for a button and a swipe alike.
    const said = miss ?? (redo ? undefined : senseMarks.miss);
    const keptMiss = said && (rating === 1 || isSenseMiss(said)) ? said : undefined;
    const timed = redo ? null : timing.pressed(`${cur.id}:${turn}`);
    if (!redo) haptic.answer();
    if (!redo) cardMotion.current?.flash(rating);
    try {
      // Working out the answer and drawing the next card block JS for a moment, and the haptic's
      // native call isn't sent until that's done. One frame here lets the haptic and the flash out first.
      if (!redo) await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const when = new Date();
      // A filtered deck that doesn't reschedule only previews: the card's schedule stays as it
      // was, and it goes home to its own deck (Anki would show it again after a short delay first).
      const filtered = cur.filteredDeck ? paramsForDeck(cur.filteredDeck, allParams)?.filtered : undefined;
      const preview = previewsOnly(filtered);
      // Again, Hard and Good show a previewed card again after the deck's delay; Easy, or a delay of 0, finishes it.
      const delay = preview ? [0, filtered.previewSecs?.again ?? 0, filtered.previewSecs?.hard ?? 0, filtered.previewSecs?.good ?? 0, 0][rating] : 0;
      const previewAgainAt = delay > 0 ? new Date(when.getTime() + delay * 1000) : undefined;
      const res = preview ? { sched: cur.sched, log: previewLog(cur, rating, when) } : review(cur.sched, rating, when, params, answerContext(cur, when, params));
      // A forgotten review can make the card a leech: its note is tagged, and the card suspended if the preset says so, as in Anki.
      const leech = params?.leech ?? DEFAULT_LEECH;
      const isLeech = !preview && becameLeech(cur.sched, res.sched, leech);
      const updated: Card = {
        ...cur, sched: res.sched, buriedAt: undefined, suspended: cur.suspended || (isLeech && leech.suspend),
        // Out of a filtered deck once it's a review (or a finished preview), as in Anki; still learning, it stays.
        // Its place in that deck (`filteredDue`) goes with it: left behind, the queue still reads the card as due whatever its due date.
        ...(!previewAgainAt && (preview || res.sched.state === 2) ? { filteredDeck: undefined, filteredDue: undefined } : {}),
        previewDue: previewAgainAt?.toISOString(),
        // Write-back stamps the Anki card's mod, which seeds Anki's review order.
        ankiMod: cur.ankiId ? Math.floor(when.getTime() / 1000) : cur.ankiMod,
      };
      // The note's other cards that its preset holds back until tomorrow, as Anki does.
      const siblings = preview ? [] : siblingsToBury(cur, pool, params?.bury, when, H);
      const buried = siblings.map((s): Card => ({ ...s, buriedAt: when.toISOString(), ankiMod: s.ankiId ? Math.floor(when.getTime() / 1000) : s.ankiMod }));
      // Counted in the deck the card is studied in, as Anki counts it (a filtered deck's answers count there).
      // Time capped at the preset's maximum answer time, as Anki caps it, so a phone put down mid-card doesn't swell the summary.
      // `reviewId` and `anki` are filled in by the write below; undo waits for it (`reviewWrites.idle()`).
      // Grade now answers with no time taken, as Anki's does (rslib's `grade_now`).
      const takenMs = redo ? redo.takenMs : graded ? 0 : clockMs(answerClock.current, when.getTime(), params);
      const record: AnswerRecord = {
        before: cur, deck: cardDeck(cur, nt.deck), buried: siblings,
        rating, takenMs, preview, counts: answerCounts(cur, when, H, !!preview, isSkillNote(nt)), ...(keptMiss ? { miss: keptMiss } : {}),
        // FSRS's prediction for a review card, for the session end's recall against expected.
        ...(cur.sched.state === 2 ? { recall: retrievability(cur, when, params?.weights ?? []) } : {}),
      };
      const stepCounts = { learn: (params?.learnSteps ?? DEFAULT_LEARN_STEPS).length, relearn: (params?.relearnSteps ?? DEFAULT_RELEARN_STEPS).length };
      const desiredRetention = params?.desiredRetention;
      const interday = !preview && isInterdayLearning(cur, H);
      const noteBefore = nt;

      // The next card shows now. The answer is written behind it, in order (below), so the screen
      // doesn't wait on the database. If a write fails, the answer is taken off the screen again.
      // Now a review, it weighs on the days the load balancer spreads later answers over, as in Anki.
      if (updated.sched.state === 2) recordAnswer(loadSnapshot.current, updated, params?.presetId, updated.sched.scheduledDays);
      // As a reload (`studiedToday`) counts it: a preview or an early review uses none.
      setStudied((s) => bumpStudied(s, record.deck, record.counts, 1));
      if (record.counts === 'new') setIntroduced((s) => new Set(s).add(cur.id));
      setHistory((h) => [...h, record]);
      misses.answered(cur.id, keptMiss);
      if (rating === 1 && miss === CONFUSED_REASON && canLinkConfused(nt)) sheets.request(confusedSheetFor(nt.id));
      // Reads the hook typed for this card, so it's called before the next card clears it.
      if (!redo) void ownHook.answered(nt);
      if (!redo && !preview) onAnswered?.(nt, rating);
      forms.answered({ cardId: cur.id, ...res.log });
      lastAnswered.current = cur;
      // The last answer stays on the line above the buttons until the next one, to undo or change. A
      // redo's card isn't the one `intervals` is for, so its buttons' intervals are worked out here.
      holdOffer.show(null);
      if (redo) stopSuggestion.withdraw(nt.id);
      else if (!preview) stopSuggestion.answered(cur, nt, rating, when);
      missCover.show(missMnemonic(nt, rating, !!preview) ?? null);
      lastAnswer.show(preview ? null : { cardId: cur.id, rating, interval: (redo || graded ? previewIntervals(cur.sched, when, params, answerContext(cur, when)) : intervals)?.[rating], word: headword(nt) });
      // The next card goes up now, from the queue as it was, and the queue is brought up to date once it's on
      // screen (`settling`). Not while the last answer is still settling (that queue still has its
      // card), nor for a Change to Good or Again's `redo` (its queue is from before the undo).
      const buriedIds = new Set(siblings.map((sb) => sb.id));
      const heldAfter = forms.holdsAfter({ cardId: cur.id, ...res.log }, when, [updated, ...buried]);
      // The session's queue after this answer (`afterAnswer`, applied when the queue is next read): the card
      // and its buried siblings leave it, so do the cards the answer holds back, and the card comes back if
      // it's one of today's learning steps now. Functional update: `cards` from this render's closure is stale
      // once the awaits return. Each array made is kept with its step, so the build knows it for an answer's.
      const step: AnswerStep = {
        changed: [updated, ...buried],
        leaves: (cd) => buriedIds.has(cd.id) || heldAfter(cd),
        returns: (cd) => comesBackToday(cd, { root: deck, noteDeck: deckOf.get(cd.noteId) ?? '', now: when, dayStartsAtHour: H }) && !quietHolds(cd, notes.get(cd.noteId), noteTypes, quiet.active),
      };
      const changed = new Map(step.changed.map((c) => [c.id, c]));
      setCards((prev) => {
        if (!prev) return prev;
        const next = prev.map((c) => changed.get(c.id) ?? c);
        answerSteps.current.add(prev, next, step);
        return next;
      });
      const next = !redo && queue && cards && !settle ? upNext(queue, cur, (cd) => buriedIds.has(cd.id) || heldAfter(cd) || quietHolds(cd, notes.get(cd.noteId), noteTypes, quiet.active)) : undefined;
      // A marked card whose return is due comes up before the queue's next card (the queue is rebuilt as usual).
      const comesBack = !redo && !preview ? cram.answered(cur.id, rating, !next, usableAfter(new Map([updated, ...buried].map((cd) => [cd.id, cd])), pool)) : undefined;
      setSettling(next && !comesBack && queue && cards ? { at: history.length + 1, next, queue, cards, now, counts: countsAfterAnswer(queue, cur, updated, buried, when, collection.learnAheadMinutes) } : null);
      // A Change to Good or Again answers a card that isn't on screen, so the card being looked at stays, on
      // the side it was showing: clearing the preference let the rebuilt queue put another card up.
      if (!redo) {
        setPreferId(next?.id);
        setRevealedAt(undefined);
      } else if (current) setPreferId(current.id);
      setNow(when);

      writes.current++;
      const failuresBefore = failedWrites.current;
      void reviewWrites.add(async () => {
        // An answer queued behind one whose write failed was worked out from cards as that answer
        // left them (the same card again, a sibling it buried), and that answer is being taken back.
        // Writing this one would stack it on a state that was never saved, so it's taken back too.
        if (failedWrites.current !== failuresBefore) {
          setHistory((h) => h.filter((r) => r !== record));
          setReloads((n) => n + 1);
          if (toldDropped.current !== failedWrites.current) {
            toldDropped.current = failedWrites.current;
            Alert.alert("The answers after it weren't saved either", 'Those cards will come back too: answer them again.');
          }
          writes.current++;
          return;
        }
        // Started once the next card is on screen: its database round trips share the JS thread with drawing it.
        await painted();
        // A sync or an import that holds the kept collection while this is written reads it back over
        // the cards saved here: noted so they're saved again once the collection has the answer.
        const lockAtStart = repo.ankiLockState();
        const ankiAnswer = {
          before: record.before, after: updated, rating, now: when,
          takenMs, desiredRetention, bury: siblings,
          preview: preview ? { again: previewAgainAt } : undefined,
          steps: stepCounts,
          weights: params?.weights ?? [],
        };
        let owedId: number | undefined;
        try {
          await repo.saveCard(updated);
          for (const b of buried) await repo.saveCard(b);
          // Kept as owed to the Anki collection before the review row is, so an app closed while the
          // collection is busy (a sync stuck on the network) still has it to write at the next launch.
          if (record.before.ankiId) owedId = await repo.oweAnkiAnswer({ answer: ankiAnswer, buried });
          // Whether it was a day-long step goes in the row, so today's counts read it back after a reload.
          // So does the deck it was answered in (a filtered deck sends a card home; a card can be
          // moved since): today's counts keep it there, as Anki's deck counter counts it.
          record.reviewId = await repo.addReview({
            cardId: record.before.id, ...res.log, interday,
            ...(keptMiss ? { miss: keptMiss } : {}),
            deck: record.deck,
          });
        } catch (e) {
          // The card may have been saved before its review row failed: put it and the siblings it
          // buried back as they were, or it would stay rescheduled with no answer on record and
          // "answer it again" would be false. Best effort, since the database just refused a write.
          try {
            await repo.saveCard(record.before);
            for (const s of siblings) await repo.saveCard(s);
            if (owedId !== undefined) await repo.forgetOwedAnkiAnswer(owedId);
          } catch {
            // Left as it is; the reload below shows what was saved.
          }
          // Taken off the screen, and the deck is read again so what's shown is what was saved.
          failedWrites.current++;
          setHistory((h) => h.filter((r) => r !== record));
          lastAnswer.show(null);
          setReloads((n) => n + 1);
          Alert.alert("Couldn't save this answer", failureText(e, { next: 'The card will come back: answer it again.' }));
          writes.current++;
          return;
        }
        // The rest waits for the kept collection, in a queue of its own (`ankiWrites`): a sync holds
        // the collection while it talks to the server, and the next answers' rows above mustn't
        // wait behind that. Queued from inside this job, so the two halves keep the answers' order.
        void ankiWrites.add(async () => {
          // Into the kept Anki collection too, so "Send to Anki" carries this answer. If that write
          // fails, the answer still counts here, and you're told rather than it going missing.
          try {
            record.anki = await repo.writeAnkiAnswer({ ...ankiAnswer, owedId });
            // The write waits on `lockAnki`. A sync that held it meanwhile read the kept collection,
            // which didn't have this answer yet, back over the rows saved above. Saved again now that
            // the collection has it, so both agree. Skipped when nothing else took the lock (the
            // usual case): this answer's own write is the one run counted after `lockAtStart`.
            if (heldByAnother(lockAtStart, repo.ankiLockState())) {
              await repo.saveCard(updated);
              for (const b of buried) await repo.saveCard(b);
            }
          } catch (e: any) {
            // Not tried again at the next launch: it was refused, not left waiting.
            if (owedId !== undefined) await repo.forgetOwedAnkiAnswer(owedId).catch(() => undefined);
            if (!warnedAnki.current) {
              warnedAnki.current = true;
              Alert.alert(
                "Couldn't save this answer for Anki",
                failureText(e, { next: NOT_IN_ANKI }),
              );
            }
          }
          timing.saved(timed);
          if (isLeech && !noteBefore.tags.includes('leech')) {
            try {
              const tagged = await saveNote(repo as NoteStore, { id: noteBefore.id, deck: noteBefore.deck, model: noteBefore.model, fields: noteBefore.fields, tags: [...noteBefore.tags, 'leech'] }, when);
              record.leechNoteId = noteBefore.id;
              setNotes((prev) => new Map(prev).set(tagged.id, tagged));
            } catch {
              // The answer stands; the tag just isn't added.
            }
          }
          // The fourth miss asks for a mnemonic too, well before the leech threshold, and tags nothing (`asksEarlyHint`).
          if ((isLeech && canAddMnemonic(noteBefore)) || (!preview && asksEarlyHint(noteBefore, cur.sched, res.sched, leech.threshold))) {
            setPendingHints((list) => addPendingHint(list, { noteId: noteBefore.id, cardId: record.before.id, misses: res.sched.lapses, ...(updated.suspended && !record.before.suspended ? { suspendedCardId: record.before.id } : {}) }));
          }
        }).finally(() => { writes.current++; });
      });
    } finally {
      if (!redo) busy.current = false;
    }
  };

  /** An answer from a button: the card leaves toward its rating, then the answer is written. */
  const rate = async (r: RatingValue, miss?: string) => {
    if (rating.current || busy.current || !current || current === lastAnswered.current) return;
    rating.current = true;
    try {
      await answer(r, miss);
    } finally {
      rating.current = false;
    }
  };

  /**
   * Grade now (Anki's, from the menu): the card answered with `r` without its answer shown, as an
   * answer button does it, the rating the learner's own choice, and no time taken.
   */
  const gradeNow = async (r: RatingValue) => {
    if (rating.current || busy.current || !current || current === lastAnswered.current) return;
    rating.current = true;
    try {
      await answer(r, undefined, undefined, true);
    } finally {
      rating.current = false;
    }
  };

  /**
   * Takes the last answer back. With `to`, the same card is then answered that rating in this same
   * step (Change to Good, Change to Again), so the card never comes back to the screen between the two.
   */
  const undo = async (to?: RatingValue): Promise<boolean> => {
    const last = history[history.length - 1];
    // `undone`: a second tap landing before the screen has drawn the first undo still sees its
    // record as the last, and would take that card back again while the newer list lost another.
    if (!last || busy.current || undone.current.has(last)) return false;
    busy.current = true;
    cram.clearShowing();
    writes.current++;
    buttonHaptic(to);
    try {
      // The answer's own writes finish first: they give the review row and the Anki write to take back.
      await reviewWrites.idle();
      if (last.reviewId === undefined) return false; // its write failed, and said so
      // Out of the Anki collection first: a synced answer is in the server's history, and taking
      // it back here alone would leave the two disagreeing. As in Anki, undo stops at the last sync.
      if (last.anki && !(await repo.undoAnkiAnswer(last.anki))) {
        setHistory([]);
        setActions([]);
        lastAnswer.show(null);
        Alert.alert("Couldn't undo that answer", 'It has already been synced to your Anki server. Undo only goes back to the last sync.');
        return false;
      }
      await repo.saveCard(last.before);
      for (const s of last.buried) await repo.saveCard(s);
      // The note as it is now, not as it was before the answer: a hint typed in the leech sheet
      // since then stays, and only the tag comes off.
      const n = last.leechNoteId ? await repo.getNote(last.leechNoteId) : undefined;
      if (n) {
        try {
          const restored = await saveNote(repo as NoteStore, { id: n.id, deck: n.deck, model: n.model, fields: n.fields, tags: n.tags.filter((t) => t !== 'leech') });
          setNotes((prev) => new Map(prev).set(restored.id, restored));
        } catch { /* the tag stays */ }
      }
      await repo.deleteReview(last.reviewId);
      misses.undone(last.before.id);
      skill.undone(String(last.before.id));
      stopSuggestion.withdraw(last.before.noteId);
      setPendingHints((list) => removePendingHintForCard(list, last.before.id));
      forgetCard(loadSnapshot.current, last.before.id);
      undone.current.add(last);
      setHistory((h) => h.filter((r) => r !== last));
      forms.undone(last.before.id);
      setStudied((s) => bumpStudied(s, last.deck, last.counts, -1));
      if (last.counts === 'new') setIntroduced((s) => { const next = new Set(s); next.delete(last.before.id); return next; });
      const restored = new Map([last.before, ...last.buried].map((c) => [c.id, c]));
      setCards((prev) => prev && prev.map((c) => restored.get(c.id) ?? c));
      // The card shown again is the very one answered: it can be answered again now.
      lastAnswered.current = null;
      lastAnswer.show(null);
      const noteOf = n ?? notes.get(last.before.noteId);
      if (to && noteOf) {
        await answer(to, isSenseMiss(last.miss) ? last.miss : undefined, { card: last.before, note: noteOf, cards: (cards ?? []).map((c) => restored.get(c.id) ?? c), takenMs: last.takenMs });
        lastAnswer.announce(to === 3 ? 'good' : 'again');
        return true;
      }
      lastAnswer.announce('undone');
      setPreferId(last.before.id);
      setRevealedAt(undefined);
      setNow(new Date());
      return true;
    } catch (e) {
      Alert.alert("Couldn't undo that answer", failureText(e, { next: 'Try again.' }));
      return false;
    } finally {
      busy.current = false;
      writes.current++;
    }
  };

  // Partway through a drill card's questions the Last answer line is about the last question marked (`LastAnswer.sentence`): Undo goes back
  // to it, and Change to Got it or Missed it marks it again in place. On the first question it stays about the previous card.
  const sentenceMark = drill ? skill.lastMark : undefined;
  const lineLast: LastAnswer | null = sentenceMark && current ? { cardId: String(current.id), rating: sentenceMark.right ? 3 : 1, word: sentenceMark.text || undefined, sentence: true } : lastAnswer.last;
  const undoLine = () => {
    if (!sentenceMark) { void undo(); return; }
    buttonHaptic();
    skill.back();
    setRevealedAt(undefined);
    lastAnswer.announce('undone');
  };
  const changeLine = (to: RatingValue) => {
    if (!sentenceMark) { void changeLast(to); return; }
    buttonHaptic(to);
    skill.changeMark(to === 3);
    lastAnswer.announce(to === 3 ? 'got' : 'missed');
  };

  // Change to Good or Again: take the last answer back and answer the same card again, in one step.
  const changeLast = async (to: RatingValue) => {
    const o = lastAnswer.last;
    const last = history[history.length - 1];
    if (!o || !last || last.before.id !== o.cardId) { lastAnswer.show(null); return; }
    await undo(to);
  };

  // A session that runs past the day's start counts the new day's answers from nothing, with the
  // load balancer's days read afresh: the cards are loaded again once the clock crosses it.
  useEffect(() => {
    if (loadedDay.current && studyDayKey(now, H) !== loadedDay.current) setReloads((n) => n + 1);
  }, [now, H]);
  // The clock is read again when the day starts with the screen open (nothing left to answer, say)
  // or the app comes back after it, so "All done" left overnight finds the new day's cards.
  const today = useStudyDay(H);
  useEffect(() => {
    if (loadedDay.current && today !== loadedDay.current) setNow(new Date());
  }, [today]);

  // Out of cards with a learning card still to come: wake when it's within the learn-ahead limit
  // instead of declaring the deck done, which left it waiting until the deck was reopened.
  // Not while vacation mode is paused: the queue offers nothing then, so the card would never come.
  const waitingFor = !current && cards && !vacationPlan(vacation, now, H)?.paused
    ? nextLearningDue(cards.filter((c) => isInDeck(cardDeck(c, deckOf.get(c.noteId) ?? ''), deck)), { dayStartsAtHour: H })
    : undefined;
  useEffect(() => {
    if (!waitingFor) return;
    const wake = waitingFor.getTime() - collection.learnAheadMinutes * 60000 - Date.now();
    const id = setTimeout(() => setNow(new Date()), Math.max(0, wake) + 1000);
    return () => clearTimeout(id);
  }, [waitingFor?.getTime()]); // eslint-disable-line react-hooks/exhaustive-deps

  // Clearing the deck by answering its last card is worth a tap; opening one with nothing due isn't.
  const cleared = !!cards && !current && !waitingFor && history.length > 0;
  useEffect(() => { if (cleared) haptic.success(); }, [cleared]);

  const title = deck.split('::').pop() ?? deck;
  const sheet = sheets.head;
  const sheetNote = sheet && sheet.kind !== 'ask' ? notes.get(sheet.noteId) : undefined;
  const question = sheetNote ? mnemonicQuestion(sheetNote) : undefined;
  // The one sheet to show, in the same place whichever way the screen is drawn below, so finishing the deck doesn't remount it.
  let sheetHost: React.ReactNode = null;
  if (sheet?.kind === 'leech' && sheetNote) {
    sheetHost = (
      <LeechHintSheet
        key={sheet.key}
        visible={sheets.visible}
        onDismiss={() => sheets.dismissed(sheet.key)}
        word={htmlToText(sheetNote.fields.Entry ?? '')}
        translit={htmlToText(sheetNote.fields.Transliteration ?? '') || undefined}
        gloss={htmlToText(sheetNote.fields.Meaning ?? '') || undefined}
        misses={sheet.misses}
        suspended={!!sheet.suspendedCardId}
        step={sheet.step}
        suggest={suggestHints && question ? () => suggestHints(question) : undefined}
        onSkip={() => { setPendingHints((list) => removePendingHint(list, sheet.noteId)); sheets.close(sheet.key); }}
        onSkipRest={() => {
          // The ones still waiting are dropped from the queue, then this one is closed.
          for (const p of pendingHints) sheets.close(`leech:${p.noteId}`);
          setPendingHints([]);
        }}
        onSave={async (hint) => {
          // The card as it is now, captured before the awaits: still suspended, or nothing to bring back.
          const suspended = cards?.find((c) => c.id === sheet.suspendedCardId && c.suspended);
          const when = new Date();
          writes.current++;
          let result: Awaited<ReturnType<typeof saveLeechHint>>;
          try {
            result = await saveLeechHint(repo as NoteStore & AnkiLink, sheetNote, hint, suspended, when, H);
          } finally {
            writes.current++;
          }
          const { note: saved, card, cardError, ankiError } = result;
          setNotes((prev) => new Map(prev).set(saved.id, saved));
          if (card) {
            setCards((prev) => prev && prev.map((c) => (c.id === card.id ? card : c)));
            setNow(when);
          }
          setPendingHints((list) => removePendingHint(list, sheet.noteId));
          sheets.close(sheet.key);
          if (cardError) {
            Alert.alert("Couldn't unsuspend this card", failureText(cardError, { next: 'Your mnemonic is saved. To study this card again, unsuspend it in the note editor.' }));
          } else if (ankiError) {
            Alert.alert("Couldn't save this change for Anki", failureText(ankiError, { next: NOT_IN_ANKI }));
          }
        }}
      />
    );
  } else if (sheet?.kind === 'confused' && sheetNote && cards) {
    sheetHost = (
      <ConfusedLinkSheet
        key={sheet.key}
        visible={sheets.visible}
        onDismiss={() => sheets.dismissed(sheet.key)}
        note={sheetNote}
        notes={notes}
        cards={cards}
        pairs={confused.pairs}
        onLink={(partnerId) => confused.link(sheetNote.id, partnerId)}
        onUnlink={(partnerId) => confused.unlink(sheetNote.id, partnerId)}
        onClose={() => sheets.close(sheet.key)}
      />
    );
  } else if (sheet?.kind === 'agentFlag' && sheetNote) {
    // The card and note this sheet was raised for, read again at each write: the screen may have moved on.
    const flagged = cards?.find((c) => c.id === sheet.cardId);
    // Writes the note (when it changes) and then the card's purple flag; the sheet closes itself once this returns.
    const writeFlag = async (flag: number, edit?: { tags: string[]; fields?: Record<string, string> }) => {
      const target = cards?.find((c) => c.id === sheet.cardId);
      if (!target) throw new Refusal("This card isn't loaded anymore. Close this and open it again.");
      if (busy.current) throw new Refusal('Another change is still saving. Try again in a moment.');
      if (edit) {
        writes.current++;
        try {
          const saved = await saveNote(repo as NoteStore, { id: sheetNote.id, deck: sheetNote.deck, model: sheetNote.model, fields: edit.fields ?? sheetNote.fields, tags: edit.tags });
          setNotes((prev) => new Map(prev).set(saved.id, saved));
        } finally {
          writes.current++;
        }
      }
      await setStates([target], (s) => ({ ...s, flag }));
    };
    sheetHost = (
      <AgentFlagSheet
        key={sheet.key}
        visible={sheets.visible}
        onDismiss={() => sheets.dismissed(sheet.key)}
        word={notePreview(sheetNote).front}
        reason={flagged?.flag === AGENT_FLAG ? flagReasonOf(sheetNote.tags) : null}
        note={flagged?.flag === AGENT_FLAG ? flagNoteOf(sheetNote.tags) : ''}
        onSave={(reason, text) => writeFlag(AGENT_FLAG, { tags: withFlagReason(sheetNote.tags, reason, text) })}
        onRemove={flagged?.flag === AGENT_FLAG ? () => writeFlag(0) : undefined}
        fix={fixFlaggedCard ? async (reason, text, thread) => checkFix(sheetNote, await fixFlaggedCard(fixRequest(sheetNote, reason, text, thread))) : undefined}
        onApply={(proposal) => writeFlag(0, { tags: withoutFlag(sheetNote.tags), fields: withFix(sheetNote.fields, proposal) })}
        onClose={() => sheets.close(sheet.key)}
      />
    );
  } else if (sheet?.kind === 'ask') {
    // Read from the note each render, so a change applied in the chat shows in the next question, not the card as the sheet opened.
    const askCard = (note && current ? cardForClaude(note, noteTypes.get(note.model), current.kind) : undefined) ?? sheet.card;
    sheetHost = (
      <AskCardSheet
        key={sheet.key}
        visible={sheets.visible}
        onDismiss={() => sheets.dismissed(sheet.key)}
        card={askCard}
        savedTurns={askChats.get(note?.id)}
        onTurns={(turns) => askChats.set(note?.id, turns)}
        ask={askAboutCard ? (turns) => askAboutCard(askCard, turns) : undefined}
        // Added to the note's Notes field, as an edit made in the note editor would be.
        onSaveAnswer={note && isOmnilanguage(note) ? async (answer) => {
          writes.current++;
          try {
            const saved = await saveNote(repo as NoteStore, { id: note.id, deck: note.deck, model: note.model, fields: withNotesAnswer(note.fields, answer), tags: note.tags });
            setNotes((prev) => new Map(prev).set(saved.id, saved));
          } finally {
            writes.current++;
          }
        } : undefined}
        // Asked from the chat: the server suggests new field values, and nothing is saved until Apply. Not for a grammar
        // point's card: the chat is about its lesson, and the note's Front is the app's own, written for its step.
        fix={askAboutCard && fixFlaggedCard && note && !askCard.grammar ? async (turns) => checkFix(note, await fixFlaggedCard(chatFixRequest(note, turns))) : undefined}
        onApplyFix={note ? async (proposal) => {
          writes.current++;
          try {
            const saved = await saveNote(repo as NoteStore, { id: note.id, deck: note.deck, model: note.model, fields: withFix(note.fields, proposal), tags: note.tags });
            setNotes((prev) => new Map(prev).set(saved.id, saved));
          } finally {
            writes.current++;
          }
        } : undefined}
        // Add a word from the chat, as Add to deck does. The sheet closes first: the note editor (what opens when the server can't fill the word in) can't open over it, and iOS shows no alert over one that's leaving.
        onAddWord={onAddWord && note && current && askAboutCard ? (word, meaning) => {
          const language = glossing?.decks ? glossCardLanguage(current, note, glossing.decks) : null;
          const wordDeck = (language && glossing?.decks?.[language]) || untiered(cardHomeDeck(current, note.deck));
          sheets.close(sheet.key);
          setTimeout(() => {
            onAddWord({ word, meaning, deck: wordDeck, language: language ?? undefined })
              .catch((e) => Alert.alert(`Couldn't add ${word}`, failureText(e, { next: 'Try again.' })));
          }, 600);
        } : undefined}
        onClose={() => sheets.close(sheet.key)}
      />
    );
  } else if (sheet?.kind === 'dueDate') {
    sheetHost = (
      <DueDateSheet
        key={sheet.key}
        visible={sheets.visible}
        onDismiss={() => sheets.dismissed(sheet.key)}
        several={false}
        now={new Date()}
        dayStartsAtHour={H}
        onSet={(spec) => setDueDateOf(sheet.cardId, spec)}
        onClose={() => sheets.close(sheet.key)}
      />
    );
  } else if (sheet?.kind === 'reposition') {
    sheetHost = (
      <RepositionSheet
        key={sheet.key}
        visible={sheets.visible}
        onDismiss={() => sheets.dismissed(sheet.key)}
        position={cards?.find((c) => c.id === sheet.cardId)?.position}
        onMove={(start, shift) => repositionTo(sheet.noteId, sheet.cardId, start, shift)}
        onClose={() => sheets.close(sheet.key)}
      />
    );
  }
  // Auto Advance (useAutoAdvance.ts). Its actions are this render's reveal, rate and bury, set below once they're defined.
  const autoActs = useRef<{ showAnswer: () => void; answer: (r: 1 | 2 | 3) => void; bury: () => void }>({ showAnswer: () => {}, answer: () => {}, bury: () => {} });
  const autoAdvance = useAutoAdvance({
    settings: cardParams?.autoAdvance,
    sideKey: showing ? `${showing}:${revealed ? 'answer' : 'question'}` : undefined,
    revealed,
    paused: !!sheet || !!missCover.shown || !!skill.lesson || !!skill.sort || talk.replying,
    // A recording, the phone's voice, or a template card's sound; a short gap between one sound and the next counts as playing.
    audioPlaying: async () => !!player.current?.playing || talk.sounding || pageSound.current.playing || Date.now() - pageSound.current.endedAt < 400 || Speech.isSpeakingAsync(),
    onShowAnswer: () => autoActs.current.showAnswer(),
    onAnswer: (r) => autoActs.current.answer(r),
    onBury: () => autoActs.current.bury(),
  });
  useListenByItself({
    on: asks && askFirst.listen && spoken.available && !quiet.active, showing, revealed, spoken,
    // Not over a sheet or a missed card's mnemonic, once a word is being typed or written by hand, or on a front that plays a sound of its own.
    ready: !revealed && !typing && !board.on && !sheet && !missCover.shown && !(soundCard && autoplayFor(soundCard, false, autoplay)),
  });
  // A sheet whose note is gone (or whose cards aren't loaded) can't show, and mustn't hold up the ones behind it.
  useEffect(() => {
    if (sheet && !sheetHost) { sheets.close(sheet.key); sheets.dismissed(sheet.key); }
  }, [sheet, sheetHost]); // eslint-disable-line react-hooks/exhaustive-deps
  // The header's buttons and menu, built again only when what they show changes, not on every render (src/core/steady.ts):
  // a new toolbar is handed to the navigator, which rebuilds the native header before the frame is drawn, and Show answer
  // renders this screen several times. Refs here, ahead of the returns below; filled where each toolbar is drawn.
  const doneToolbar = useRef<SteadyCache<React.ReactNode>>({});
  const cardToolbar = useRef<SteadyCache<React.ReactNode>>({});
  if (!cards) return <ReviewSkeleton header={header} title={title} error={loadError} onRetry={() => setReloads((n) => n + 1)} />;

  // Undo takes back the latest thing done, an answer or a menu action, as Anki's does.
  const undoNext = nextUndo(history.length, actions);
  const undoProps = undoNext
    ? { label: undoNext === 'action' ? `Undo: ${actions[actions.length - 1].label}` : 'Undo the last answer', onPress: () => (undoNext === 'action' ? undoAction() : undo()) }
    : undefined;
  const undoButton = (u: typeof undoProps) => (u ? <Stack.Toolbar.Button icon="arrow.uturn.backward" accessibilityLabel={u.label} onPress={u.onPress} /> : null);
  const quietProps = quiet.active ? { label: `Quiet mode is on ${quiet.prefs ? quietEndsText(quiet.prefs, now) : ''}. Change it`, color: c.accent, onPress: chooseQuiet } : undefined;
  const quietButton = (q: typeof quietProps) => (q ? <Stack.Toolbar.Button icon="speaker.slash.fill" tintColor={q.color} accessibilityLabel={q.label} onPress={q.onPress} /> : null);

  if (finishing) return <Screen title={title} largeTitle={false}><Loading /></Screen>;

  if (!current || !note || (!rendered && !page)) {
    const minutes = waitingFor ? Math.max(1, Math.ceil((waitingFor.getTime() - Date.now()) / 60000) - collection.learnAheadMinutes) : 0;
    const studiedWords = practice ? practiceWords(history.map((h) => ({ noteId: h.before.noteId, deck: h.deck })), notes, practice.languageDeck) : [];
    const reading = !!(studiedWords.length && practice);
    // What can be done with the session just finished: rows in the list, so the footer stays two buttons.
    const steps: NextStep[] = [
      ...(pendingHints.length ? [{
        key: 'hints', label: 'Write mnemonics for cards you keep missing', detail: pendingHints.length === 1 ? '1 card' : `${pendingHints.length} cards`, icon: { name: 'lightbulb' as const, color: c.accent },
        onPress: () => pendingHints.forEach((p, i) => sheets.request({ key: `leech:${p.noteId}`, kind: 'leech', noteId: p.noteId, misses: p.misses, ...(p.suspendedCardId ? { suspendedCardId: p.suspendedCardId } : {}), step: { n: i + 1, of: pendingHints.length } })),
      }] : []),
      ...sessionMisses.practice.map((p) => ({
        key: p.key, label: p.label, icon: { name: p.request.tool === 'hearing' ? 'ear' as const : 'shuffle' as const, color: c.violet }, onPress: () => onPracticeMisses?.(p.request),
      })),
      ...(reading ? [{
        key: 'read', label: 'Read a text with these words', icon: { name: 'book' as const, color: c.easy }, busy: openingText,
        onPress: () => {
          if (openingRef.current) return;
          openingRef.current = true;
          setOpeningText(true);
          practice!.onRead(studiedWords).catch(() => undefined).finally(() => { openingRef.current = false; setOpeningText(false); });
        },
      }] : []),
      ...(newWordsStep ? [newWordsStep] : []),
      ...(onSkillCards && !paramsForDeck(deck, allParams)?.filtered ? (() => {
        const language = skillOffer(deck, notes.values());
        return language ? [{ key: 'skills', label: `Add skill cards for ${language}`, icon: { name: 'square.stack.3d.up' as const, color: c.teal }, onPress: onSkillCards }] : [];
      })() : []),
    ];
    // Browse cards and Custom study, the same after every session, are the header's ⋯ menu. An Anki filtered deck has no limits or notes of its own to browse or add to.
    const deckMenu = paramsForDeck(deck, allParams)?.filtered ? undefined : { onBrowse, onCustomStudy };
    // The next deck, or back to the top, is the one thing to do next; Done is always there.
    const footer = (
      <>
        {/* Rise in one after another once the summary has settled. */}
        {onNextDeck ? <Reveal rise={12} delay={820}><Button label={`Next up: study ${nextDeck}`} onPress={onNextDeck} /></Reveal> : null}
        {onEarlierDeck ? <Reveal rise={12} delay={onNextDeck ? 910 : 820}><Button label={`Back to the top: ${earlierDeck}`} variant={onNextDeck ? 'secondary' : 'primary'} onPress={onEarlierDeck} /></Reveal> : null}
        <Reveal rise={12} delay={820 + (onNextDeck ? 90 : 0) + (onEarlierDeck ? 90 : 0)}><Button label="Done" variant={onNextDeck || onEarlierDeck ? 'secondary' : 'primary'} onPress={onDone} /></Reveal>
      </>
    );
    return (
      <>
      <OnPaper>{sheetHost}</OnPaper>
      <Screen
        title={title}
        largeTitle={false}
        toolbar={steadyBuild(doneToolbar.current, { undo: undoProps, quiet: quietProps, menu: deckMenu }, (p) => (p.undo || p.quiet || p.menu ? (
          <Stack.Toolbar placement="right">
            {quietButton(p.quiet)}
            {undoButton(p.undo)}
            {p.menu ? (
              <Stack.Toolbar.Menu icon="ellipsis.circle" accessibilityLabel="More for this deck: browse its cards or custom study">
                <Stack.Toolbar.MenuAction icon="magnifyingglass" onPress={p.menu.onBrowse}>Browse cards</Stack.Toolbar.MenuAction>
                <Stack.Toolbar.MenuAction icon="slider.horizontal.3" onPress={p.menu.onCustomStudy}>Custom study</Stack.Toolbar.MenuAction>
              </Stack.Toolbar.Menu>
            ) : null}
          </Stack.Toolbar>
        ) : undefined))}
        footer={footer}
      >
        <View style={{ flex: 1 }}>
          {/* Scrolls when the summary, the forms check and the next steps outgrow the space above the buttons.
              Starts at the top rather than centering: the centering box counts the header's inset, so a long
              summary got a gap above the checkmark that pushed its last rows under the buttons. */}
          <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, flexGrow: 1, alignItems: 'center', gap: space.s, padding: space.xl }}>
          {/* The end of a session arrives in order: the mark, the words, the figures, then what to do next. */}
          <Pop from={0} bounciness={10}>
            <Icon name={waitingFor ? 'clock' : 'checkmark.circle.fill'} size={56} color={waitingFor ? c.textTertiary : c.countDue} weight="regular" />
          </Pop>
          <Reveal rise={8} delay={380}>
            <Text style={{ ...type.title, color: c.text, textAlign: 'center', marginTop: space.s }}>
              {waitingFor ? 'Nothing due right now' : 'All done for now'}
            </Text>
          </Reveal>
          {/* A finished deck's title says it all; a wait says how long. */}
          {waitingFor ? (
            <Reveal rise={8} delay={460}>
              <Text style={{ ...type.body, color: c.textSecondary, textAlign: 'center' }}>
                {`The next card comes back in about ${minutes} min.`}
              </Text>
            </Reveal>
          ) : null}
          {heldToday && !waitingFor ? (
            <Reveal rise={8} delay={500}>
              <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>
                {`${heldToday} ${heldToday === 1 ? 'review waits' : 'reviews wait'} until tomorrow, apart from a lookalike you saw today.`}
              </Text>
            </Reveal>
          ) : null}
          {quietToday && !waitingFor ? (
            <Reveal rise={8} delay={520}>
              <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>
                {`Quiet mode is holding ${quietToday} ${quietToday === 1 ? 'listening card' : 'listening cards'}. They're due again when it ends.`}
              </Text>
            </Reveal>
          ) : null}
          {history.length ? <Reveal rise={8} delay={560} style={{ alignSelf: 'stretch' }}><SessionSummary history={history} delay={560} /></Reveal> : null}
          {sessionMisses.rows.length || steps.length || StepsList ? (
            <Reveal rise={8} delay={760} style={{ alignSelf: 'stretch', gap: space.s }}>
              <SessionMissList
                rows={sessionMisses.rows}
                onOpen={(noteId) => onEditNote({ noteId }, (result) => {
                  if (!result) return;
                  editorClosed(result);
                  setReloads((n) => n + 1);
                })}
              />
              {StepsList ? <StepsList steps={steps} /> : <NextSteps steps={steps} />}
            </Reveal>
          ) : null}
          </ScrollView>
        </View>
      </Screen>
      </>
    );
  }

  // Turns an answered-looking card back to its front (the flip back button), keeping what was typed for when it's shown again.
  const flipBack = () => {
    haptic.select();
    Keyboard.dismiss();
    flippedFrom.current = showing;
    keptTyped.current = typed;
    setRevealedAt(undefined);
  };
  /** Shows the answer. `said`: what was spoken has just come in, which `typing` doesn't say yet. */
  const showAnswer = (said: boolean) => {
    timing.revealPressed();
    if (!keyboardHold.hold()) Keyboard.dismiss();
    // Still listening: what it would hear is the answer.
    spoken.cancel();
    // A take made from memory ends here, quietly, so the answer's own recording plays.
    self.stop(false);
    // The previous card's sound, still finishing under this one, ends here instead of delaying the answer's.
    stopCarried();
    // Typed and spoken answers take their own time, so they aren't measured.
    // Turning back to the front and showing the answer again isn't a slower answer: the first measurement stands.
    if (flippedFrom.current === showing) flippedFrom.current = undefined;
    // A sentence takes longer to hear out than the word the deck's limit was set for.
    else setSlowTook({ showing, ms: leftApp.current || !!talk.asked || !!heard || said || typing || !!typeInExpected ? undefined : Date.now() - shownAt.current });
    setRevealedAt(showing);
    // The answer's own side: held if the volume is too loud now, whatever the question's side did.
    // Started after the back has painted: setting up the player runs on the JS thread and held the flip up.
    if (soundCard) {
      const what = autoplayFor(soundCard, true, presetAutoplay && !holdSound);
      const from = showing;
      cancelAnimationFrame(answerSound.current);
      answerSound.current = requestAnimationFrame(() => {
        answerSound.current = requestAnimationFrame(() => { if (showingNow.current === from) speak(what, { wait: true }); });
      });
    }
  };
  const reveal = () => showAnswer(false);
  revealSkill.current = reveal;
  saidAnswer.current = (text) => {
    if (revealed) return;
    setTyping(true);
    setSpokenIn(true);
    setTyped(text);
    showAnswer(true);
  };
  // Type it and the learner's own hook (activeRecall.ts), for a native Omnilanguage card.
  const typeItWord = rendered ? typeItAnswer(note, current) : undefined;
  // A noun's answer has parts (nounAnswer.ts): the word is compared letter by letter as any word is, and its article
  // and extras each on their own. Typed only: a spoken answer is compared whole, as before.
  const nounTyping = typing && typeItWord ? nounAnswerOf(note, current) : undefined;
  const nounAsk = spokenIn ? undefined : nounTyping;
  // A noun with forms to type has a box for each (NounBoxes.tsx), which stand in for the front's line of blanks.
  const boxes = nounTyping ? nounBoxes(nounTyping) : [];
  // The classifier's choices stand in for its blank. They give way to Type it's own classifier box, unless one was picked first.
  const classifierAsked = drill || (typing && !spokenIn && !classifier.picked) ? undefined : classifier.question;
  const front = rendered && (boxes.length || classifierAsked) ? { ...rendered.front, blocks: rendered.front.blocks.filter((b) => b.role !== 'asks') } : rendered?.front;
  const typedWord = nounAsk ? typedWordOf(nounAsk, typed) : typed;
  const nounCheck = nounAsk && typed.trim() ? checkNounTyped(nounAsk, typed, typeItAnswers(note, current)) : undefined;
  // The footer's one microphone: Answer by speaking where the card asks for a typed word and iOS can hear the language
  // (which also keeps the take, `keepTake` above), else Record yourself on a card with a recording to compare against.
  // None in Quiet mode, which is for where nothing can be said aloud either.
  const footerMic = quiet.active ? null : typeItWord && spoken.available
    ? <SpeakButton spoken={spoken} />
    : rendered && canRecordYourself(rendered) ? <RecordMicButton rec={self} label="Record" /> : null;
  const asksHook = !!rendered && ownHook.on && asksOwnHook(note, current, noteCards(current, cards));
  // A word typed wrong (Type it, or a template card's type-in box) is a miss, whatever it felt like (`typedMiss`); a
  // spoken one only when it was nothing like the word (`spokenMiss`), since the recognizer mishears.
  const typedMissed = revealed && !!typed.trim() && (
    typing && typeItWord ? (spokenIn ? spokenMiss : typedMiss)(compareTypedAnswer(typeItAnswers(note, current), typedWord, rendered?.speechLang))
      : typeInExpected && !spokenIn ? typedMiss(compareTyped(stripExpected(typeInExpected), typed)) : false);
  const typedWrong = typedMissed && !markedRight;
  // The word typed right (a noun's article and extras too), or heard right: Good is outlined.
  const typedRight = revealed && typing && !!typeItWord && producedRight(compareTypedAnswer(typeItAnswers(note, current), typedWord, rendered?.speechLang))
    && (!nounCheck || nounRating(nounCheck) === undefined);
  // Right under the word: what was typed or said against it. A take's pitch and buttons move from the front
  // into the same box, so everything about how it was said is in one place.
  const voiceInCheck = revealed && !page && !drill && typing && !!typeItWord && !idleRecording(self);
  const check = revealed ? (
    <ReviewCheck
      voice={voiceInCheck ? { rec: self, recordingUri, speechLang, note, buttons: !!rendered && canRecordYourself(rendered) && !quiet.active } : undefined}
      comparison={typing && typeItWord ? compareTypedAnswer(typeItAnswers(note, current), typedWord, rendered?.speechLang) : undefined}
      spoken={spokenIn}
      lang={rendered?.speechLang}
      mark={typedMissed ? { marked: markedRight, onMark: setMarkedRight } : undefined}
      slow={slow && slowRule && slowMs !== undefined ? slowAnswerLine(slowRule, slowMs) : undefined}
      partner={typing && typeItWord ? <AspectPartnerTyped note={note} card={current} answers={typeItAnswers(note, current)} typed={typedWord} /> : null}
      parts={nounCheck?.parts}
    />
  ) : null;
  const classifierChoices = classifierAsked ? <ClassifierChoices question={classifierAsked} picked={classifier.picked} revealed={revealed} onPick={classifier.pick} /> : null;
  // At the end of the answer: the offer to show the card sooner, the words it's mixed up with, and the hook.
  const extras = revealed ? (
    <>
      <AnswerExtras
        word={headword(note)}
        offer={forms.offerView(goodFrom)}
        onSooner={forms.setSooner}
      />
      <ConfusedRow note={note} partners={confused.partners} notes={notes} onPress={() => sheets.request(confusedSheetFor(note.id))} />
      {asksHook ? <OwnHookField value={ownHook.text} onChange={ownHook.setText} onFocusChange={setHookFocused} /> : null}
    </>
  ) : null;
  const shown = ratingsShown(answerButtons);
  // Again's menu of what can go wrong, for the languages that have one; other cards get a plain Again.
  const missReasons = note ? missReasonsFor(note) : [];
  const reminder = current && missReasons.length ? missReminder(misses.log.get(current.id) ?? [], missReasons) : null;
  const buttons = ([
    { r: 1, label: 'Again' },
    { r: 2, label: 'Hard' },
    { r: 3, label: 'Good' },
    { r: 4, label: 'Easy' },
  ] as { r: RatingValue; label: string }[]).filter((b) => shown.includes(b.r));

  // Hard and Easy, when turned on, and Again's reasons (src/core/misses.ts) are the More menu's: a sense marked as missed already says what went wrong.
  const askReason = missReasons.length > 0 && !senseMarks.miss;

  // With a sense marked as missed, or the word typed wrong, Again is outlined as the rating that fits; the tap still decides.
  // A noun's word right with its article or an extra missed outlines Hard (`nounRating`), since the word was recalled. All of it right outlines Good.
  const typedRating = revealed && nounCheck ? nounRating(nounCheck, shown.includes(2)) ?? (typedRight ? 3 : undefined) : typedWrong ? 1 : typedMissed || typedRight ? 3 : undefined;
  // A wrong classifier outlines Hard where nothing typed says otherwise, over the Good of a right word.
  const pickedRating = revealed && current && classifierAsked ? classifierRating(classifierAsked, classifier.picked, current.kind, shown.includes(2)) : undefined;
  const suggested = suggestedRating ?? (senseMarks.miss ? 1 : pickedRating && (typedRating ?? 3) === 3 ? pickedRating : typedRating);
  // More's menu: Hard and Easy as the buttons setting allows, then Again with a reason. A suggested Hard or Easy outlines More and is named in the menu.
  const moreRatings = buttons.filter((b) => b.r === 2 || b.r === 4);
  const moreOptions = [
    ...moreRatings.map((b) => ({ label: `${b.label}${showIntervals && intervals?.[b.r] ? ` (${intervals[b.r]})` : ''}${suggested === b.r ? ', suggested' : ''}`, run: () => rate(b.r) })),
    ...(askReason ? [{ label: 'Again, and say what went wrong', run: () => askMissReason(missReasons, (miss) => rate(1, miss)) }] : []),
  ];
  const suggestedInMore = moreRatings.some((b) => b.r === suggested);
  const openMore = () => {
    haptic.tap();
    const options = [...moreOptions.map((o) => o.label), 'Cancel'];
    showActionSheet({ title: 'More answers', options, cancelButtonIndex: options.length - 1 }, (i) => { if (i < moreOptions.length) moreOptions[i].run(); });
  };
  // A skill drill goes back through its own questions instead (the Last answer line's Undo), and re-shows its answer on its own.
  const canFlipBack = revealed && !drill && (!!rendered || !!page);
  // The typed-answer box is up with the keyboard: its return key checks the answer, so the Check button goes (`typingUp`).
  const fieldUp = keyboard > 0 && !revealed && !!(page?.typeAnswer || (typing && typeItWord));
  // The front of a card that asks for the word first, before anything is typed (ReviewAsk.tsx).
  const askingFirst = asks && !revealed && !typing;
  const spokenLanguage = rendered?.speechLang ? languageName(rendered.speechLang.split('-')[0]) : 'the word';
  // What the footer's typing box takes, or each of a noun's boxes.
  const typedInput = {
    keyboardLanguage: typedTag, autoCapitalize: 'none', autoCorrect: false, spellCheck: false,
    placeholderTextColor: c.textTertiary, selectionColor: c.accent, keyboardAppearance: dark ? 'dark' : 'light',
    style: {
      ...type.body, color: c.text, backgroundColor: c.surface, ...smooth, borderRadius: radius.m,
      borderWidth: hairline, borderColor: c.border, paddingHorizontal: space.m, paddingVertical: space.s, minHeight: MIN_TAP,
    },
  } as const;
  // A frame's lesson opened from the answer ends with Back to the card, in the rating buttons' place.
  const footer = revealed && drill?.step.group === 'frames' && skill.lesson ? (
    <SkillDrillFooter skill={skill} hearing={hearing} talk={talk} picture={picture} onFinished={reveal} onBury={() => autoActs.current.bury()} autoSay={drillSound.autoSay} keyboardUp={keyboard > 0} />
  ) : revealed && returned ? (
    <Reveal rise={6} style={{ flexDirection: 'row', gap: space.s }}>
      {([{ r: 1, kind: 'again', label: 'Missed it' }, { r: 3, kind: 'good', label: 'Got it' }] as const).map((b) => (
        <AnswerButton key={b.r} kind={b.kind} label={b.label} onPress={() => rate(b.r)} accessibilityLabel={`${b.label}. Extra pass, nothing is scheduled`} />
      ))}
    </Reveal>
  ) : revealed ? (
    <Reveal rise={6} style={{ flexDirection: 'row', gap: space.s }}>
      {/* Again and Good are the buttons; Hard and Easy, and Again's reasons, are behind More, so Good is the one to reach for. */}
      {/* More answers sits left of Again by the owner's choice (22 December 2026). */}
      {moreOptions.length ? <MoreAnswersButton suggested={suggestedInMore} quieter={!!suggestedRating && !suggestedInMore} onPress={openMore} /> : null}
      {buttons.filter((b) => b.r === 1 || b.r === 3).map((b) => (
        <AnswerButton
          key={b.r}
          kind={b.r === 1 ? 'again' : 'good'}
          label={b.label}
          interval={showIntervals ? intervals?.[b.r] : undefined}
          suggested={suggested === b.r}
          // After a skill card's drill, the rating it suggests is outlined and the others quieter; the tap is still the learner's.
          quieter={!!suggestedRating && suggestedRating !== b.r}
          wide={b.r === 3}
          onPress={() => rate(b.r)}
          // Pressing and holding Again asks what went wrong; a sense marked as missed already says.
          onLongPress={b.r === 1 && askReason ? () => askMissReason(missReasons, (miss) => rate(1, miss)) : undefined}
          accessibilityLabel={`${b.label}${showIntervals ? `, next in ${intervals?.[b.r] ?? ''}` : ''}${suggested === b.r ? ', suggested' : ''}`}
          accessibilityHint={b.r === 1 && askReason ? 'Touch and hold to say what went wrong' : undefined}
        />
      ))}
    </Reveal>
  ) : drill && (skill.question || skill.unasked || skill.lesson) ? (
    <SkillDrillFooter skill={skill} hearing={hearing} talk={talk} picture={picture} onFinished={reveal} onBury={() => autoActs.current.bury()} autoSay={drillSound.autoSay} keyboardUp={keyboard > 0} />
  ) : (
    <>
      {/* Goes once answered, for the rating buttons; the keyboard stays (useKeyboardHold.tsx). */}
      {boxes.length ? (
        <NounBoxes key={current.id} labels={boxes} typed={typed} onChange={(t) => { setTyped(t); setSpokenIn(false); }} onDone={reveal} autoFocus={!spokenIn} input={typedInput} />
      ) : page?.typeAnswer || (typing && typeItWord) ? (
        <TextInput
          key={current.id}
          {...typedInput}
          value={typed}
          onChangeText={(t) => { setTyped(t); setSpokenIn(false); }}
          onSubmitEditing={reveal}
          submitBehavior="submit"
          autoFocus={!spokenIn}
          returnKeyType="done"
          placeholder={page?.typeAnswer ? 'Type the answer' : 'Type the word'}
          accessibilityLabel={page?.typeAnswer ? 'Type the answer' : 'Type the word'}
        />
      ) : null}
      {page?.typeAnswer || (typing && typeItWord) ? <MissingKeyboardNote speechTag={typedTag} /> : null}
      {typeItWord && typing ? <ListeningNote spoken={spoken} language={spokenLanguage} /> : null}
      {askingFirst ? (
        <AskButtons
          spoken={spoken}
          canSay={spoken.available && !quiet.active}
          recordMic={footerMic}
          onType={() => { spoken.cancel(); spoken.clearProblem(); setTyping(true); }}
          onShow={reveal}
        />
      ) : typeItWord && !typing ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
          <TypeItButton onPress={() => setTyping(true)} />
          {footerMic}
          <Button label="Show answer" onPress={reveal} style={{ flex: 1, minHeight: FOOTER_BUTTON_HEIGHT }} />
        </View>
      ) : typeItWord ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
          {footerMic}
          {fieldUp ? null : <Button label="Check" onPress={() => { spoken.cancel(); reveal(); }} style={{ flex: 1, minHeight: FOOTER_BUTTON_HEIGHT }} />}
        </View>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
          {footerMic}
          {fieldUp ? null : <Button label={typing ? 'Check' : 'Show answer'} onPress={reveal} style={{ flex: 1, minHeight: FOOTER_BUTTON_HEIGHT }} />}
        </View>
      )}
    </>
  );

  // Suspend, bury or flag cards from the menu: in Franki first, then in the kept collection, as Anki writes it.
  // `label` says what was done, which puts it in Undo (`actions`); `strip` also floats Undo over the next
  // card for a few seconds (HoldUndo.tsx), for a change that takes the card off screen.
  // What an action's label says it was done to: the word, so Undo (the strip and the menu) names it.
  const named = (what: 'card' | 'note', verb: string, rest = '') => {
    const word = note ? headword(note) : '';
    const shown = word.length > 30 ? `${word.slice(0, 29)}…` : word;
    return `${verb} ${what}${shown ? ` "${shown}"` : ''}${rest}`;
  };
  const setStates = async (targets: Card[], change: (s: CardState) => CardState, label?: string, strip = false) => {
    if (busy.current || !targets.length) return;
    busy.current = true;
    writes.current++;
    try {
      // An answer still being written saves its card again once it has the Anki lock, which would put
      // back the state this changes: it finishes first.
      await reviewWrites.idle();
      const when = new Date();
      const { cards: updated, anki, ankiError } = await setCardStatesUndoable(repo as NoteStore, targets, change, when, H);
      if (ankiError) {
        Alert.alert("Couldn't save this change for Anki", failureText(ankiError, { next: NOT_IN_ANKI }));
      }
      const byId = new Map(updated.map((u) => [u.id, u]));
      setCards((prev) => prev && prev.map((c) => byId.get(c.id) ?? c));
      setRevealedAt(undefined);
      setNow(when);
      haptic.success();
      if (label) addAction({ kind: 'state', label, before: targets, anki }, strip);
    } catch (e) {
      Alert.alert("Couldn't change this card", failureText(e, { next: 'Try again.' }));
    } finally {
      busy.current = false;
      writes.current++;
    }
  };
  // A note saved or deleted in the note editor joins Undo, latest first, as the menu's actions do. A
  // delete that isn't on Undo (it couldn't be recorded) leaves its cards' answers with nothing to undo
  // them onto, so Undo starts over.
  const editorClosed = (result: NoteEditorResult) => {
    const change = 'change' in result ? result.change : undefined;
    if (change) addAction({ kind: 'change', label: change.summary, before: [], change, noteDeleted: 'deleted' in result }, true);
    else if ('deleted' in result) { setHistory([]); setActions([]); lastAnswer.show(null); }
  };
  // A menu action joins Undo. The last answer's line goes, so its Undo can't take back an answer from
  // under a later action: Undo always takes back the latest thing first.
  const addAction = (a: Omit<CardAction, 'afterAnswers'>, strip: boolean) => {
    setActions((list) => [...list, { ...a, afterAnswers: history.length }]);
    lastAnswer.show(null);
    holdOffer.show(strip ? { label: a.label } : null);
  };
  // Undo of the latest menu action: the cards go back as they were, in the kept collection too, and the
  // first comes back on screen. As in Anki, undo stops at the last sync.
  const undoAction = async () => {
    const last = actions[actions.length - 1];
    holdOffer.show(null);
    if (!last || busy.current) return;
    busy.current = true;
    writes.current++;
    haptic.select();
    try {
      await reviewWrites.idle(); // as in setStates above
      const when = new Date();
      if (last.change) {
        // The app's Undo says why when it can't; a delete it couldn't take back leaves its cards' answers with nothing to undo onto.
        const done = await undoChange(last.change);
        if (done) odd.undone(last.change);
        setActions((list) => list.filter((x) => x !== last));
        if (!done && last.noteDeleted) { setHistory([]); setActions([]); }
        setReloads((n) => n + 1);
        return;
      }
      const restored = await undoCardAction(repo as NoteStore, last, cards ?? [], when);
      if (!restored) {
        setActions([]);
        setHistory([]);
        Alert.alert("Couldn't undo this", 'It has already been synced to your Anki server. Undo only goes back to the last sync.');
        return;
      }
      setActions((list) => list.filter((x) => x !== last));
      const byId = new Map(restored.map((u) => [u.id, u]));
      setCards((prev) => prev && prev.map((c) => byId.get(c.id) ?? c));
      setPreferId(last.before[0].id);
      setRevealedAt(undefined);
      setNow(when);
    } catch (e) {
      Alert.alert("Couldn't undo this", failureText(e, { next: 'Try again.' }));
    } finally {
      busy.current = false;
      writes.current++;
    }
  };
  // Mark note and Reposition: a change recorded on the app's Undo (src/anki/changeUndo.ts), which Review's Undo takes back too.
  // `strip` shows the floating Undo as well, and `then` runs once it's saved.
  const menuChange = async (work: () => Promise<RecordedChange | undefined>, label: string, o: { strip?: boolean; then?: (change?: RecordedChange) => void } = {}) => {
    if (busy.current) return;
    busy.current = true;
    writes.current++;
    try {
      await reviewWrites.idle(); // as in setStates above
      const change = await work();
      haptic.success();
      const named = change && { ...change, summary: label };
      if (named) {
        recordChange(named);
        addAction({ kind: 'change', label, before: [], change: named }, !!o.strip);
      }
      o.then?.(named);
      setPreferId(current?.id);
      setReloads((n) => n + 1);
    } catch (e) {
      Alert.alert("Couldn't change this card", failureText(e, { next: 'Try again.' }));
    } finally {
      busy.current = false;
      writes.current++;
    }
  };
  // Anki's Mark note: the `marked` tag on the note, any case.
  const marked = !!note && isMarked(note);
  const toggleMark = () => {
    if (!note) return;
    const on = marked;
    void menuChange(async () => (await runBulkActionRecorded(repo as NoteStore, [note.id], { kind: on ? 'removeTags' : 'addTags', tags: ['marked'] }, { now: new Date(), dayStartsAtHour: H })).change,
      on ? 'Unmarked this note' : 'Marked this note');
  };
  const { offer: oddOffer } = odd;
  const sayOdd = oddOffer && (() => void menuChange(
    async () => (await runBulkActionRecorded(repo as NoteStore, [oddOffer.noteId], { kind: 'addTags', tags: [oddOffer.tag] }, { now: new Date(), dayStartsAtHour: H })).change,
    oddOffer.label, { strip: true, then: oddOffer.then }));
  // Anki's Reposition, for a new card: where it goes among the new cards, and whether the ones there move along (RepositionSheet).
  const chooseReposition = () => {
    if (!current || !note) return;
    sheets.request({ key: `reposition:${current.id}`, kind: 'reposition', noteId: note.id, cardId: current.id });
  };
  const repositionTo = (noteId: string, cardId: string, start: number, shift: boolean) => {
    void menuChange(async () => (await runBulkActionRecorded(repo as NoteStore, [noteId], { kind: 'reposition', start, step: 1, randomize: false, shift, cardIds: [cardId] }, { now: new Date(), dayStartsAtHour: H })).change,
      `Moved this card to position ${start}`);
  };
  // Replay audio: the side's sounds again, after the question's on the answer side unless the preset skips them (Anki's replay).
  const replayQuestion = (current && note ? paramsForDeck(cardHomeDeck(current, note.deck), allParams)?.replayQuestion : undefined) ?? true;
  const replayAudio = quiet.active || !current ? undefined
    : page ? (pageAudio?.hasSound || pageAudio?.tts.length ? () => {
      if (pageAudio.hasSound) setReplay((r) => askReplay(r, replayPage(current.id, turn, revealed ? 'back' : 'front'), revealed && replayQuestion ? page.frontSounds : []));
      else readAloud([...(revealed && replayQuestion ? page.frontAudio.tts : []), ...pageAudio.tts]);
    } : undefined)
    : rendered && playbackFor(rendered, revealed) ? () => speak(playbackFor(rendered, revealed)) : undefined;
  // Taps and swipes (Settings, Taps and swipes): what each third of the card and each swipe is set to.
  const answerTapsOff = gestures.answerTaps.every((a) => a === 'none');
  const doGesture = (action: GestureAction, swiped = false) => {
    if (action === 'none' || !current) return;
    const r = gestureRating(action);
    if (r) {
      // A rating only on the answer, as a button gives it; a swipe has already flown the card off.
      if (revealed) void (swiped ? answer(r) : rate(r));
      return;
    }
    haptic.select();
    if (action === 'showAnswer') { if (!revealed) reveal(); }
    else if (action === 'undo') { if (undoNext) void (undoNext === 'action' ? undoAction() : undo()); }
    else if (action === 'replay') replayAudio?.();
    else if (action === 'bury') void setStates([current], (s) => ({ ...s, buried: true }), named('card', 'Buried', ' until tomorrow'), true);
    else if (action === 'flagRed') { const flag = current.flag === 1 ? 0 : 1; void setStates([current], (s) => ({ ...s, flag }), flagLabel(flag, collection.flagLabels)); }
    else if (action === 'mark') toggleMark();
  };
  const tapAt = (across: number) => doGesture((revealed ? gestures.answerTaps : gestures.questionTaps)[tapThird(across, 1)]);
  // Which ways the answer swipes (SwipeCard's 3 right, 1 left), what each edge says, and what a swipe does.
  const swipeShown: RatingValue[] = [...(gestures.swipeLeft !== 'none' ? [1 as RatingValue] : []), ...(gestures.swipeRight !== 'none' ? [3 as RatingValue] : [])];
  const swipeWords = { left: GESTURE_ACTION_LABELS[gestures.swipeLeft], right: GESTURE_ACTION_LABELS[gestures.swipeRight] };
  const onSwipe = async (r: RatingValue) => doGesture(r === 3 ? gestures.swipeRight : gestures.swipeLeft, true);
  const boardLayer = board.on ? (
    <Whiteboard strokes={board.strokes} onChange={(strokes) => setBoard((b) => ({ ...b, strokes }))} onDone={() => setBoard({ on: false, strokes: [] })} />
  ) : null;
  autoActs.current = {
    showAnswer: () => { if (!revealed && !talk.giveUp()) reveal(); },
    answer: (r) => void rate(r),
    bury: () => { if (current) void setStates([current], (s) => ({ ...s, buried: true }), named('card', 'Buried', ' until tomorrow'), true); },
  };
  const chooseFlag = () => {
    const names = flagNames(collection.flagLabels);
    const options = [...names, ...(current.flag ? ['Remove flag'] : []), 'Cancel'];
    showActionSheet({ title: 'Flag this card', options, cancelButtonIndex: options.length - 1 }, (i) => {
      if (i === options.length - 1) return;
      const flag = i < names.length ? i + 1 : 0;
      setStates([current], (s) => ({ ...s, flag }), flagLabel(flag, collection.flagLabels));
    });
  };
  // Flag for an agent (through the Franki MCP): the purple flag on the card, a flag::<reason> tag on the note and, when one is typed, a flagnote:: tag. AgentFlagSheet asks for them.
  const chooseAgentFlag = () => {
    if (!current || !note) return;
    sheets.request({ key: `agentFlag:${current.id}`, kind: 'agentFlag', noteId: note.id, cardId: current.id });
  };
  // Forget and Set Due Date: in the kept collection as Anki does them, then in Franki (rescheduleService.ts).
  const reschedule = async (run: (when: Date) => Promise<Rescheduled>, failure: string, label: string, before: Card[]) => {
    if (busy.current) return;
    busy.current = true;
    writes.current++;
    try {
      await reviewWrites.idle(); // as in setStates above
      const when = new Date();
      const { cards: updated, anki } = await run(when);
      const byId = new Map(updated.map((u) => [u.id, u]));
      setCards((prev) => prev && prev.map((c) => byId.get(c.id) ?? c));
      setRevealedAt(undefined);
      setNow(when);
      haptic.success();
      addAction({ kind: 'schedule', label, before, anki }, true);
    } catch (e) {
      Alert.alert(failure, failureText(e, { next: 'Nothing was changed. Try again.' }));
    } finally {
      busy.current = false;
      writes.current++;
    }
  };
  const chooseForget = () => {
    const options = ['Forget', 'Forget and reset counts', 'Cancel'];
    showActionSheet({
      title: 'Forget this card?',
      message: 'It goes back to being a new card, in its old place. Forget and reset counts also sets its review and lapse counts to zero.',
      options, cancelButtonIndex: 2, destructiveButtonIndex: 0,
    }, (i) => {
      if (i === 2) return;
      const target = current;
      reschedule((when) => forgetCards(repo as NoteStore, [target], { resetCounts: i === 1 }, when), "Couldn't forget this card", 'Forgot this card', [target]);
    });
  };
  // Set due date (DueDateSheet), for the card the sheet was opened on, as it is when Set is tapped.
  const chooseDueDate = () => {
    if (!current || !note) return;
    sheets.request({ key: `dueDate:${current.id}`, kind: 'dueDate', noteId: note.id, cardId: current.id });
  };
  const setDueDateOf = (cardId: string, spec: DueDateSpec) => {
    const target = cards?.find((c) => c.id === cardId);
    if (!target) { Alert.alert("Couldn't set the due date", "This card isn't loaded anymore. Open it again and set it there."); return; }
    void reschedule((when) => setDueDates(repo as NoteStore, [target], spec, when), "Couldn't set the due date", dueDateLabel(spec), [target]);
  };
  // Ask Claude, from the ⋯ menu or a grammar card's lesson (SkillLessonPage).
  const askClaude = () => {
    const card = cardForClaude(note, noteTypes.get(note.model), current.kind);
    if (card) sheets.request({ key: 'ask', kind: 'ask', card });
    else Alert.alert("Can't ask about this card", 'This card has no text to ask about. Open its note to see the fields.');
  };
  // A question being typed with the keyboard up: the counts, progress bar and Last answer line step aside and the footer is just the field,
  // so the card keeps the room (the keyboard's own key checks the answer). They come back with the answer.
  const typingUp = keyboard > 0 && !revealed && !fieldEdit.editing && !hookFocused;
  // An answered card whose keyboard isn't held drops its room in the same frame: the rating buttons appear where they stay, under
  // the closing keyboard. Padded until it had gone, they appeared above it, then moved down and flickered.
  return (
    <>
    <OnPaper>{sheetHost}</OnPaper>
    <QuietPlayProvider active={quiet.active} onChoose={chooseQuiet}>
    <View ref={header.ref} onLayout={header.onLayout} style={{ flex: 1, ...header.hold, paddingTop: header.top, paddingBottom: (revealed && !keyboardHold.held) || fieldEdit.editing || hookFocused ? 0 : keyboardPadding(keyboard, insets.bottom) }}>
    {keyboardHold.box}
    <TableKindContext.Provider value={tableKind({
      preview: previewsOnly(current.filteredDeck ? paramsForDeck(current.filteredDeck, allParams)?.filtered : undefined),
      skill: isSkillNote(note),
      fresh: current.sched.state === 0,
    })}>
    <ReviewTable />
    <Screen
      title={title}
      largeTitle={false}
      // The stack's swipe-back would take a rightward drag before the card's own swipe, or a meaning or a picture's piece being dragged, sees it.
      lockGesture={(swipeOn && revealed && (!!page || !!rendered || !!drill)) || board.on || !!skill.sort || picture.placing}
      toolbar={steadyBuild(cardToolbar.current, {
        flag: current.flag ? { color: c.flags[current.flag], label: `Flagged ${flagName(current.flag, collection.flagLabels)}. Change the flag`, onPress: chooseFlag } : undefined,
        quiet: quietProps,
        undo: undoProps,
        onEditNote: () => onEditNote({ noteId: note.id }, (result) => {
          if (!result) return;
          if (!('deleted' in result)) setPreferId(current.id);
          editorClosed(result);
          setReloads((n) => n + 1);
        }),
        menu: {
          text: deckOwnsFont ? { ...cardText, code: undefined } : cardText,
          textSize: { value: textSize, onChange: chooseTextSize },
          flag: current.flag ?? 0,
          flagNames: flagNames(collection.flagLabels),
          marked,
          onMark: toggleMark,
          onReplay: replayAudio,
          onReposition: current.sched.state === 0 ? chooseReposition : undefined,
          onGradeNow: (r) => void gradeNow(r),
          whiteboardOn: board.on,
          onWhiteboard: () => { haptic.select(); setBoard((b) => ({ on: !b.on, strokes: [] })); },
          autoAdvanceOn: autoAdvance.on,
          onAutoAdvance: autoAdvance.toggle,
          // The deck is loaded again when Card Info closes: the same card stays on screen.
          onPreviousCardInfo: history.length ? () => { setPreferId(current.id); onCardInfo(history[history.length - 1].before.id); } : undefined,
          onMnemonic: canAddMnemonic(note) ? () => sheets.request({ key: `leech:${note.id}`, kind: 'leech', noteId: note.id }) : undefined,
          onLinkConfused: canLinkConfused(note) ? () => sheets.request(confusedSheetFor(note.id)) : undefined,
          cramOn: !!cram.entry(current.id),
          onCram: isSkillNote(note) ? undefined : () => { haptic.select(); cram.toggle(current.id, history.some((h) => h.before.id === current.id)); },
          onLesson: drill?.step.group === 'frames' && !revealed && !skill.lesson ? () => { haptic.select(); skill.openLesson(); } : undefined,
          onAskClaude: askClaude,
          onOddSentence: sayOdd,
          onFlag: (flag) => setStates([current], (s) => ({ ...s, flag }), flagLabel(flag, collection.flagLabels)),
          onAgentFlag: agentFlags ? chooseAgentFlag : undefined,
          onBuryCard: () => setStates([current], (s) => ({ ...s, buried: true }), named('card', 'Buried', ' until tomorrow'), true),
          onBuryNote: () => setStates(noteCards(current, cards ?? []), (s) => ({ ...s, buried: true }), named('note', 'Buried', ' until tomorrow'), true),
          onSuspend: () => setStates([current], (s) => ({ ...s, suspended: true }), named('card', 'Suspended'), true),
          onSuspendNote: () => setStates(noteCards(current, cards ?? []), (s) => ({ ...s, suspended: true }), named('note', 'Suspended'), true),
          onDueDate: chooseDueDate,
          onForget: chooseForget,
          // The deck is loaded again when Card Info closes: the same card stays on screen.
          onCardInfo: () => { setPreferId(current.id); onCardInfo(current.id); },
          onBrowse: paramsForDeck(deck, allParams)?.filtered ? undefined : onBrowse,
          quietOn: quiet.active,
          onQuiet: chooseQuiet,
          onSettings,
        } satisfies Parameters<typeof reviewMenu>[0],
      }, (p) => (
        <Stack.Toolbar placement="right">
          {p.flag ? <Stack.Toolbar.Button icon="flag.fill" tintColor={p.flag.color} accessibilityLabel={p.flag.label} onPress={p.flag.onPress} /> : null}
          {quietButton(p.quiet)}
          {undoButton(p.undo)}
          <Stack.Toolbar.Button icon="square.and.pencil" accessibilityLabel="Edit this card's note" onPress={p.onEditNote} />
          {reviewMenu(p.menu)}
        </Stack.Toolbar>
      ))}
      footerStyle={REVIEW_FOOTER_STYLE}
      footer={(
        <ReviewFooter compact={typingUp} passing={!revealed && (typing || talk.typing || picture.typing || !!spoken.problem)} kind={hearing.asked ? `hearing-${hearing.asked.words.length}` : talkAsking && talk.asked?.kind === 'listening' ? `listening-${talk.asked.talk.choices.length}` : skill.ear ? 'ear' : drill ? `drill-${skill.question?.kind}` : page?.typeAnswer ? 'type' : 'plain'}>
          <JumpPills
            on={revealed && !!rendered && !drill && !board.on && !fieldEdit.editing && !hookFocused}
            card={showing}
            jump={cardJump.jump}
            parts={backParts}
            onGo={cardJump.go}
            end={<FlipBackButton onPress={flipBack} />}
          >
            {typeItWord && !revealed && !typing && (spoken.listening || spoken.problem) ? <AskLine spoken={spoken} language={spokenLanguage} />
              : !typingUp && ((lineLast && !talkAsking) || lastAnswer.notice || canFlipBack) ? <LastAnswerLine last={talkAsking ? null : lineLast} notice={lastAnswer.notice} onUndo={undoLine} onChange={changeLine} onFlipBack={canFlipBack ? flipBack : undefined} /> : null}
          </JumpPills>
          {footer}
        </ReviewFooter>
      )}
      floating={volumeWarning !== null ? <VolumeStrip volume={volumeWarning} onQuiet={chooseQuiet} onClose={() => setVolumeClosed(true)} /> : holdOffer.offer ? <HoldStrip offer={holdOffer.offer} onUndo={undoAction} /> : quietStrip.offer ? <HoldStrip offer={quietStrip.offer} onUndo={turnQuietOff} /> : contrast.offer ? <HoldStrip offer={contrast.offer} onUndo={contrast.undo} /> : stopSuggestion.offer ? <SkillStopStrip offer={stopSuggestion.offer} onStop={() => void stopSuggestion.stop()} onDismiss={stopSuggestion.dismiss} /> : null}
    >
      {autoAdvance.on ? <AutoAdvanceChip secsLeft={autoAdvance.secsLeft} reminder={autoAdvance.reminder} onStop={autoAdvance.stop} /> : null}
      {counts && !typingUp ? (
        <ReviewCounts
          counts={showRemaining ? counts : undefined}
          current={shownCount}
          timer={cardParams?.showTimer ? <AnswerTimer key={showing} clock={answerClock} revealed={revealed} params={cardParams} /> : null}
          progress={progressRef.current}
        />
      ) : null}
      {timing.line && !typingUp ? <Text style={{ ...type.caption, color: c.textSecondary, textAlign: 'center', marginHorizontal: space.l, marginTop: space.s }}>{timing.line}</Text> : null}
      {drill && skill.lesson ? (
        <CardFontScope {...fontScope}><SkillLessonPage romanShown={showHints} skill={skill} say={drillSound.say} onAsk={askClaude} /></CardFontScope>
      ) : null}
      {drill && (skill.unasked || (skill.question && !skill.lesson)) ? (
        <SwipeCard waiting={cardsUnder} enabled={swipeOn && revealed && !board.on && swipeShown.length > 0} language={cardLanguage} cardKey={`${current.id}:${turn}`} shown={swipeShown} words={swipeWords} motion={cardMotion} onRate={onSwipe}>
          <CardFontScope {...fontScope}><SkillDrillCard skill={skill} sound={drillSound} hearing={hearing} talk={talk} picture={picture} revealed={revealed} say={drillSound.say} autoSay={drillSound.autoSay} prepare={preparePhrase} romanShown={showHints} quietChip={!revealed && !quiet.active && needsEars(current, note, noteTypes) ? <QuietChip onStart={() => startQuietMode(DEFAULT_QUIET_CHOICE)} onChoose={chooseQuiet} /> : null} /></CardFontScope>
          {boardLayer}
        </SwipeCard>
      ) : null}
      {page && !drill ? <CardStateChips chip={stateChip(current, { learn: cardParams?.learnSteps ?? DEFAULT_LEARN_STEPS, relearn: cardParams?.relearnSteps ?? DEFAULT_RELEARN_STEPS })} leech={liveLeech} mnemonic={!revealed && hasMnemonic(note)} style={{ marginTop: space.m }} /> : null}
      {(page && !drill) || aheadPage ? (
        // A template card's answer swipes too: the pan claims only a clearly sideways drag (SwipeCard), so the page still scrolls.
        <SwipeCard waiting={cardsUnder} enabled={swipeOn && revealed && !!page && !drill && !board.on && swipeShown.length > 0} offstage={!page || !!drill} header={page && !drill ? <PinnedWord jump={cardJump.jump} on={revealed && !board.on} lines={pinned} language={cardLanguage} onTop={() => setPageTop((n) => n + 1)} /> : undefined} language={cardLanguage} cardKey={`${current.id}:${turn}`} shown={swipeShown} words={swipeWords} motion={page && !drill ? cardMotion : offstageMotion} onRate={onSwipe}>
          {/* The pages fill this box (CardWebView is absolute), which leaves the foot of the card to what's under them. */}
          <View style={{ flex: 1 }}>
            {/* Each side has its WebView, the back loaded out of sight, so Show answer swaps them with nothing left to load (a typed
                answer's card keeps one, loading its back with the front still showing). A front hidden by Show answer isn't paused: its sound plays on
                under the answer on purpose (the owner's choice, 22 December 2026). Keyed to the card and the answers given, so a card shown
                again (after Again, or an undo) starts fresh instead of showing its back while its front loads.
                The last, hidden, is keyed as the next card's front will be once this one is answered: when that card comes
                up, React keeps that WebView, already loaded, and shows it. While a native or drill card is on screen
                this card is offstage and holds only that second one, in the same place, so it's kept the same way. */}
            {[
              ...(page && !drill ? (page.typeAnswer
                // A typed answer's back holds what was typed, so it can't load ahead: the one WebView loads it on Show answer.
                ? [<CardWebView key={`${current.id}:${turn}:front`} html={revealed ? page.back : page.front} word={pinned?.word} onWordGone={cardJump.jump.paged} onScrolled={cardJump.jump.pageScrolled} topKey={pageTop} onShown={timing.on ? () => timing.shown(`${current.id}:${turn}`) : undefined} onMessage={onPageMessage} onTap={revealed && answerTapsOff ? undefined : tapAt} onLookUp={pageLookUp.onLookUp} replay={replayFor(replay, replayPage(current.id, turn, revealed ? 'back' : 'front'))} />]
                // The back loads out of sight while the question is up, so Show answer swaps the two pages instead of navigating one: a page that loads
                // after the tap flickers and jumps (blank frames, then a layout settling), whether or not it has an image.
                : [
                  <CardWebView key={`${current.id}:${turn}:front`} hidden={revealed} html={page.front} onScrolled={cardJump.jump.pageScrolled} onShown={timing.on ? () => timing.shown(`${current.id}:${turn}`) : undefined} onMessage={onPageMessage} onTap={tapAt} onLookUp={pageLookUp.onLookUp} replay={replayFor(replay, replayPage(current.id, turn, 'front'))} />,
                  <CardWebView key={`${current.id}:${turn}:back`} hidden={!revealed} html={page.back} word={pinned?.word} onWordGone={cardJump.jump.paged} onScrolled={cardJump.jump.pageScrolled} topKey={pageTop} onShown={timing.on ? () => timing.shown(`${current.id}:${turn}`) : undefined} onMessage={onPageMessage} onTap={answerTapsOff ? undefined : tapAt} onLookUp={pageLookUp.onLookUp} replay={replayFor(replay, replayPage(current.id, turn, 'back'))} />,
                ]) : []),
              ahead && aheadPage ? <CardWebView key={`${ahead.id}:${turn + 1}:front`} hidden html={aheadPage.front} onScrolled={cardJump.jump.pageScrolled} onMessage={onPageMessage} onTap={tapAt} onLookUp={pageLookUp.onLookUp} /> : null,
            ]}
            {pageLookUp.popover}
            {/* Over the page's foot, so the card doesn't change size when it goes at the reveal. */}
            {page && !drill && !revealed && !quiet.active && needsEars(current, note, noteTypes) ? (
              <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: space.l }}>
                <QuietChip onStart={() => startQuietMode(DEFAULT_QUIET_CHOICE)} onChoose={chooseQuiet} />
              </View>
            ) : null}
          </View>
          {/* Inside the card's foot, so the card keeps its size at Show answer and the page above scrolls (the owner's choice from a
              mock, 1 January 2027, over a strip floating over the page). No vertical padding: on most cards nothing in here draws,
              and the empty View's gap is the room below what does. */}
          {page && extras && !drill ? (
            <ScrollView style={{ flexGrow: 0, maxHeight: '45%' }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: space.m, gap: space.m }}>{check}{extras}<View /></ScrollView>
          ) : null}
          {page && !drill ? boardLayer : null}
        </SwipeCard>
      ) : null}
      {page || drill ? null : rendered ? (
        <View style={{ flex: 1 }}>
        {/* Lays the back's faces out while the front shows, so the flip doesn't pay for loading them (src/core/faceWarmup.ts). */}
        {revealed ? null : <FaceWarmup font={cardFont} english={cardEnglish} text={warmupText(rendered.back.blocks)} />}
        <SwipeCard waiting={cardsUnder} header={<PinnedWord jump={cardJump.jump} on={revealed && !board.on && !fieldEdit.editing && !hookFocused} lines={pinned} language={cardLanguage} onTop={cardJump.go} />} enabled={swipeOn && revealed && !fieldEdit.editing && !board.on && swipeShown.length > 0} language={cardLanguage} cardKey={`${current.id}:${turn}`} shown={swipeShown} words={swipeWords} motion={cardMotion} onRate={onSwipe}>
          {/* Tapping the card does what its third is set to (showing the answer, by default). Not an accessibility element itself: the card's text stays readable, and Show answer is the control VoiceOver uses. */}
          <Pressable ref={cardBox} accessible={false} disabled={revealed && answerTapsOff} onLayout={measureCard} onPress={(e) => tapAt(cardFrame.current.width ? (e.nativeEvent.pageX - cardFrame.current.x) / cardFrame.current.width : 0.5)} style={{ flex: 1 }}>
          <ScrollView {...cardJump.scrollProps} scrollIndicatorInsets={playButtonScrollInsets(!!playbackFor(rendered, revealed))} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space.xl, paddingTop: asked && !cardLanguage ? space.xl : space.xxl + space.xl, paddingBottom: (playbackFor(rendered, revealed) ? PLAY_BUTTON_CLEARANCE : space.xl) + (fieldEdit.editing || hookFocused ? cardScroll.bottomPadding : 0), gap: asked ? space.s : space.xl, flexGrow: 1, justifyContent: 'center', width: '100%', maxWidth: READABLE_WIDTH, alignSelf: 'center' }}>
            {/* Keyed to the showing, so each card, and a card shown again, fades in rather than swapping. Quickly: until it's in, the next card reads as slow to arrive. */}
            <Reveal key={showing} rise={6} duration={140} style={{ gap: space.l }}>
              <CardStateChips chip={stateChip(current, { learn: cardParams?.learnSteps ?? DEFAULT_LEARN_STEPS, relearn: cardParams?.relearnSteps ?? DEFAULT_RELEARN_STEPS })} leech={liveLeech} mnemonic={!revealed && hasMnemonic(note)} />
              <CardFontScope {...fontScope}>{asked ? <AskedAgain asked={asked} /> : <Side key={current.id} side={front!} which="front" markWord={rendered.frontShowsWord || !note || !isOmnilanguage(note) ? cardJump.jump : undefined} revealed={revealed} genderCue={genderCueOn} showHints={showHints || revealed} thaiSize={thaiSize} speechLang={speechLang} speakSentence={speechLang && !isSilentLanguage(speechLang) ? speakSentence : undefined} {...(revealed ? { furigana, wordRuns } : {})} />}</CardFontScope>
              {/* Under the word or meaning while it's asked, then under the answer's word (`check`, below). */}
              {revealed ? null : classifierChoices}
              {asked ? null : <LanguageCue kind={current.kind} speechLang={note ? cueLanguageFor(note, speechLang) : speechLang} />}
              {/* Record yourself's mic is in the footer; once a take is made or being made, its capsule takes a row here. */}
              {reminder ? <MissReminder text={reminder} /> : null}
              {senseCountOn && !revealed && (readingCountLabel(senseMarks.readingCount) || (!senseMarks.reminder && senseCountLabel(senseMarks.count))) ? (
                <View style={{ gap: space.xs }}>
                  {!senseMarks.reminder && senseCountLabel(senseMarks.count) ? <SenseCount text={senseCountLabel(senseMarks.count)!} /> : null}
                  {readingCountLabel(senseMarks.readingCount) ? <SenseCount text={readingCountLabel(senseMarks.readingCount)!} /> : null}
                </View>
              ) : null}
              {senseMarks.reminder && !revealed ? <SenseReminder key={current.id} {...senseMarks.reminder} /> : null}
              {canRecordYourself(rendered) && !quiet.active && !idleRecording(self) && !voiceInCheck ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.s }}>
                  <RecordYourself rec={self} label="Record" size="card" />
                </View>
              ) : null}
              {heard ? <JustTheWordChip onPlay={() => speak(wordPlayback(rendered, revealed))} /> : null}
              {isListeningCard(current) && !quiet.active && !revealed ? <QuietChip onStart={() => startQuietMode(DEFAULT_QUIET_CHOICE)} onChoose={chooseQuiet} /> : null}
              {voiceInCheck ? null : <ReviewPitchLine rec={self} recordingUri={recordingUri} speechLang={speechLang} note={note} />}
            </Reveal>
            {revealed ? (
              <Reveal rise={14} style={{ gap: space.xl }}>
                {/* Not `border`: the card takes a tint while it's swiped, and `border` is too close to a dark tinted card to show. The small question (AskedAgain) needs no line under it. */}
                <View {...cardJump.mark} style={asked ? { marginBottom: -space.xl } : { height: hairline, backgroundColor: c.textTertiary, opacity: 0.6 }} />
                <CardBack key={current.id} markWord={rendered.frontShowsWord || !note || !isOmnilanguage(note) ? undefined : cardJump.jump} parts={backParts} check={<>{check}{classifierChoices}</>} jump={cardJump.jump} scope={fontScope} showHints={showHints} openWordReading={answerReadingOn} thaiSize={thaiSize} speechLang={speechLang} gloss={note ? glossFor(current, note) : null} speakSentence={speechLang && !isSilentLanguage(speechLang) ? speakSentence : undefined} furigana={furigana} wordRuns={wordRuns} onEditField={note ? (field, text) => fieldEdit.save(note.id, field, text) : undefined} onEditing={fieldEdit.setEditing} contrast={contrast.actions} senseMarking={senseMarks.marking} />
                {extras}
                {typing ? null : <AspectQuestion check={aspectCheck} revealed={revealed} inline />}
              </Reveal>
            ) : null}
          </ScrollView>
          {/* A band along the card's foot, not in the footer: the footer holds the tallest height it has shown (ReviewFooter.tsx). */}
          {typing ? null : <AspectQuestion check={aspectCheck} revealed={revealed} />}
          </Pressable>
          {boardLayer}
        </SwipeCard>
        {/* Fixed in the card's bottom right corner, so it's under the thumb whatever the card's length. */}
        {playbackFor(rendered, revealed) ? (
          <PlayButton
            lift={typing ? 0 : aspectCheck.bandHeight}
            onPlay={() => speak(playbackFor(rendered, revealed))}
            speech={rendered.speechLang}
            label={heard && !heard.wordFirst ? 'Play the sentence' : undefined}
          />
        ) : null}
        </View>
      ) : null}
    </Screen>
    </TableKindContext.Provider>
    {missCover.shown ? <MissMnemonicCover shown={missCover.shown} onContinue={() => { shownAt.current = Date.now(); answerClock.current = startClock(shownAt.current); missCover.hide(); }} /> : null}
    </View>
    </QuietPlayProvider>
    </>
  );
}
