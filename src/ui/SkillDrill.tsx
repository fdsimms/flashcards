import { useRouter } from 'expo-router';
import { scrolledUnderPill } from '../core/underPill';
import { useCardScrolled } from './LanguagePill';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, View, type ScrollViewInstance, type TextInputInstance } from 'react-native';
import { LANGUAGES } from '../reader/languages';
import type { Language } from '../reader/api';
import {
  drawRound, drillAnswer, GROUP_TITLES, orderResults, orderWords, heardRight, isSlow, medianMs, questionKey, questionNote, questionText, suggestedRating, TALK_STEPS, type DrillQuestion, type DrillStep, isFormStep, type ArticleStep, type ContrastStep, type FramesStep, type GrammarStep, type TalkStep,
} from '../tools/skills';
import { AspectChip } from './AspectChip';
import { tenseCue } from '../tools/tenseCue';
import { TenseCueFace } from './TenseCueFace';
import { FormBand } from './FormBand';
import { questionBand } from '../tools/formBand';
import { loadParticle } from './speakerPref';
import type { Particle } from '../reader/lessons';
import { frameQuestionKey, frameView, type FrameFiller, type FrameQuestion } from '../tools/frames';
import { lessonExamples } from '../tools/grammarCards';
import { frameLessonExamples, frameLessonHead } from '../tools/frameLesson';
import type { GroupLesson } from '../tools/conjugationTables';
import type { CardVerbs } from './useConjugationGate';
import { OwnVerbLesson, VerbGroupLesson, VerbGroupSection } from './VerbLesson';
import { askedVerb } from '../tools/verbLessons';
import { stepTenses } from '../tools/verbTeaching';
import { adjectiveMiss, groupMiss } from '../tools/groupMiss';
import { wholeEndings } from '../tools/verbTables';
import { grammarCue, grammarPoint } from '../core/grammar';
import { drillMissedMonths, drillMissedSentences, drillSeenFor, loadDrillSeen, noteDrillAsked, noteDrillMonth, noteDrillSentence } from '../tools/drillSeenStorage';
import { drillCleared, resumeOf, singleHadRight, type DrillMark } from '../tools/drillRound';
import { drillRightOf, drillRoundFor, keepDrillMarks, keepDrillRight, keepDrillRound, keepDrillSorted, keepDrillSwap, loadDrillRounds, markDrillRight, restoreDrillRound } from '../tools/drillRoundStorage';
import { insteadOf } from '../tools/oddSentence';
import { studyDayKey } from '../core/day';
import { haptic } from './haptics';
import { ListeningNote, SpeakButton } from './SpeakButton';
import { useAnswerScroll } from './useAnswerScroll';
import { useSpokenAnswer } from './useSpokenAnswer';
import { answerSpeech } from '../core/speaking';
import type { useDrillSound } from './useDrillSound';
import { Button, Card, Help, SectionTitle, Tag, Tappable, Text, TextButton } from './kit';
import { SpentBox } from './useKeyboardHold';
import { DrillAnswerRow } from './DrillAnswerRow';
import { SpellingFace, SpellingFooter } from './SkillSpelling';
import type { SpellingWord } from '../tools/spellingCards';
import { compareTyped } from '../core/typedCompare';
import { Reveal } from './motion';
import { hairline, radius, smooth, space, type, useTheme } from './theme';
import { AnswerButton } from './AnswerButton';
import { PaperPage } from './PaperPage';
import { ClockFace } from './tools/ClockFace';
import { AlsoSaid, AnswerContent, Status, ToolLanguage } from './tools/ToolScreen';
import { TapSentence } from './TapSentence';
import { useGlossAhead } from './useSentenceGloss';
import { ContrastChoices, ContrastSentenceView, ContrastVerdict } from './tools/ContrastParts';
import { contrastChip, contrastOf, showSentence } from '../tools/contrasts';
import { SORT_SIZE, sortSet } from '../tools/contrastSort';
import { ContrastLesson } from './SkillContrastLesson';
import { SortFace, SortFooter } from './SkillSort';
import { RoundPlay } from './RoundPlay';
import { PictureAnswers, PictureFace, PictureFooter } from './SkillPicture';
import type { SkillPicture } from './useSkillPicture';
import { dealPicture, isSaid } from '../tools/pictureCard/deal';
import type { PictureWords } from '../tools/pictureCard/words';
import { useSkillSort } from './useSkillSort';
import { READABLE_WIDTH } from '../core/wide';
import { RoundProgress } from './RoundProgress';
import { DrillScore } from './DrillScore';
import { GrammarExplanation } from './reader/GrammarExplanation';
import { useLessonGlossing } from './useLessonGlossing';
import { atThaiSize } from '../core/script';
import { useThaiTextSize } from './useThaiTextSize';
import { AnswerButtons, RomanizationButton, RomanizationProvider, useRomanShown } from './Romanization';
import { adjectiveQuestions } from '../tools/adjectiveDrills';
import { aspectRound } from '../tools/aspectExamples';
import { formLabel } from '../tools/personLabels';
import { wordFormTable } from '../tools/wordForms';
import { checkTense, compareTense, leadInAnswer, tenseGiven, tenseNudge, tenseQuestions, tenseRating, tenseRecord, type TenseVerb } from '../tools/tenseCards';
import { verbCardQuestions } from '../tools/verbCards';
import { takesQuestion, takesSegments, type TakesSentence } from '../tools/takesCards';
import { checkDigits } from '../tools/number';
import { earRight } from '../tools/earTraining/questions';
import { heardOf } from '../tools/hearingCards';
import { HeardFace, HeardFooter, OrderFooter, OrderNames } from './SkillSequenceParts';
import type { EarDrillStep } from '../tools/earTraining/cards';
import { EarCard, EarFooter } from './SkillEar';
import { MissedSounds, SoundFace, SoundFooter, type SkillHearing } from './SkillHearing';
import { unitTitleOf } from '../tools/courses';
import { voiced } from '../tools/phrase';
import { isTalkStep, nextTalk, talkRating, type TalkQuestion, type TalkReply } from '../tools/unitTalk';
import { otherTalk } from '../tools/unitTalkStorage';
import { ListeningFace, ListeningFooter } from './SkillListening';
import { ReplyingFace, ReplyingFooter } from './SkillReplying';
import { TalkMissing, TalkMissingFooter } from './TalkParts';
import type { SkillTalk } from './useSkillTalk';
import type { TalksOnCard } from './useUnitTalks';

/** A drill whose answers are typed forms of words: a tense or case card, a verb or noun card, or articles and adjectives. */
const isTyped = (step: DrillStep): boolean => isFormStep(step) || step.group === 'verbs' || step.group === 'nouns' || step.group === 'articles' || (step.group === 'numbers' && 'ear' in step);
import { answerReading, otherAnswers, type PracticeRecord, type Verdict } from '../core/forms';
import { FIXED_NOTE, settle, type Tried } from '../core/secondTry';
import { RetryNote, useSecondTry } from './useSecondTry';
import { AnswerCompare } from './AnswerCompare';
import { AnswerWord } from './AnswerWord';

/**
 * A skill card's drill in Review (src/tools/skills.ts): a few questions from its step, each shown,
 * then marked Missed it or Got it, and once the last is marked the card is revealed and the rating
 * buttons come up with one outlined. A drill of one question (a frame that takes its word as written)
 * has no marks: Show answer brings up the rating buttons, as on any card, with none outlined. A months or weekdays card
 * is the exception: its names are shown one at a time, the ones missed are tapped, and a rating is outlined from them. A Which word
 * fits card also has meanings to sort, before or after its questions (useSkillSort.ts). Those marks are only the drill's: the rating the learner taps
 * is what Review answers the card with, as for any card. Review places the pieces; this file holds
 * the drill's state, the card's face and the footer while the drill runs.
 */

/** A drill's step and language, and for dates the months (1 to 12) and days of the month whose words the deck knows: only those are asked about. */
export interface Drill { step: DrillStep; language: Language; months?: number[]; days?: number[]; /** Sentence frames and grammar points: the learner's words a slot can take (`frameFillers`). */ fillers?: FrameFiller[]; /** A grammar point's card that has settled: its negative and past sentences are asked too. */ later?: boolean; /** A grammar point's card, a frame's or a Which word fits card not yet answered: it opens with its lesson. */ lesson?: boolean;
  /** A tense card: the learner's verbs (`tenseVerbs`), their forms practice, and where each typed answer is kept. A verb card: its one verb. */
  verbs?: readonly TenseVerb[];
  /** A tense (case) card: whether a verb (noun) missed on an irregular form gets a card of its own (the deck adds them, and it has none). */
  newVerbCard?: (wordNoteId: string) => boolean;
  /** A verb card: the tenses it asks (`verbCardTenses`). A noun card: the cases. */
  tenses?: readonly string[];
  /** An articles and adjectives card: the cases taught so far (`cardLesson`). */
  cases?: readonly string[];
  /** A spelling card: its word, and whether it's new and so copied (spellingCards.ts). */
  spell?: { word: SpellingWord; copy: boolean };
  /** A takes card: its word and the sentences on it (takesCards.ts). */
  takes?: { word: { entry: string; takes: string }; sentences: readonly TakesSentence[] };
  /** A Picture card: the learner's words with a drawing (`pictureWordsIn`). */
  pictured?: PictureWords;
  /** A Listening or Replying card: what it can ask (useUnitTalks.ts). */
  talks?: TalksOnCard;
  practice?: readonly PracticeRecord[];
  /** A card that asks forms taught in groups: the lesson it waits for, and the verbs still to be shown (useConjugationGate.ts). */
  lessons?: CardVerbs;
  onPractice?: (record: PracticeRecord) => void;
  /** A typed answer marked correct, or taken back: its kept record turns right or wrong. */
  onMark?: (record: PracticeRecord, correct: boolean) => void;
}

/** An ear training card's drill (SkillEar.tsx): a step of its ladder and no language, so none of what a language's drill carries. */
export interface EarDrill { step: EarDrillStep; language?: undefined }

/**
 * The polite ending Thai lessons use (Speaking about yourself, in Settings, Speaking), which Sentence frames follow. Read from the phone once when a
 * drill starts and held here: it is loaded long before an answer is shown, and a change reaches the next card.
 */
let particle: Particle = 'khrap';
const endingOf = (_language: Language): Particle => particle;

/** The chip's symbol for each kind of drill. */
const GROUP_ICONS: Record<DrillStep['group'], 'clock' | 'photo' | 'number' | 'calendar' | 'banknote' | 'square.stack.3d.up' | 'text.badge.checkmark' | 'bubble.left.and.bubble.right' | 'text.book.closed' | 'character.cursor.ibeam' | 'textformat.abc' | 'tablecells' | 'textformat' | 'ear' | 'music.note'> = { order: 'calendar', articles: 'textformat', verbs: 'textformat.abc', nouns: 'textformat.abc', tenses: 'character.cursor.ibeam', declension: 'tablecells', grammar: 'text.book.closed', time: 'clock', numbers: 'number', dates: 'calendar', money: 'banknote', counting: 'square.stack.3d.up', contrast: 'text.badge.checkmark', frames: 'bubble.left.and.bubble.right', takes: 'textformat', spelling: 'textformat', hearing: 'ear', picture: 'photo', ear: 'music.note', listening: 'ear', replying: 'bubble.left.and.bubble.right' };

/**
 * What each card had right before each of its latest answers' showings, newest last, so an undo puts
 * it back, and the question an answer swapped for another. In memory only: undo reaches back through this session's answers and no further.
 */
const rightBefore = new Map<string, Before[]>();

interface Swap { from: DrillQuestion; to: DrillQuestion }
interface Before { right: string[]; swap?: Swap; /** The round as it was, which a new one may have replaced since. */ round?: DrillQuestion[]; /** Its meanings had been sorted. */ sorted?: boolean }

/** The question each card's latest answer decided by its rating alone, so changing that rating changes it too. */
const ratedSingle = new Map<string, DrillQuestion>();

const swapIn = (cardId: string, { from, to }: Swap) => keepDrillSwap(cardId, questionKey(from), to);

/**
 * A Listening card answered wrong comes back that day with another conversation, since what this one says has been read. Swaps
 * it in, and says what it swapped. A Replying card keeps its line, to be answered again with the correction in mind.
 */
function swapHeard(cardId: string, from: DrillQuestion): Swap | undefined {
  const to = from.kind === 'listening' ? otherTalk(from) : undefined;
  if (!to) return undefined;
  swapIn(cardId, { from, to });
  const step = TALK_STEPS.find((t) => t.group === to.kind && t.unit === to.unit)!;
  noteDrillAsked(step.language, step.id, questionKey(to));
  return { from, to };
}

interface DrillState {
  /** A spelling card: the letter Next letter gave. */
  hint?: string;
  key: string;
  question: DrillQuestion;
  /** How many questions this showing asks: the day's round, or only what was missed when the card returns. */
  total: number;
  /** The questions after this one. */
  upcoming: DrillQuestion[];
  /** The ones missed so far in this showing. */
  missed: DrillQuestion[];
  shown: boolean;
  results: boolean[];
  /** When the question came up, and how long each answer took to give (to Show answer, or to the end of speaking it). */
  askedAt: number;
  times: number[];
  /** Whether each answer in `times` was said aloud (`isSlow` gives those more time). */
  spoken: boolean[];
  /** What the phone heard, when the answer was said aloud, and whether it's the answer. */
  heard?: { text: string; right: boolean; /** It was typed (a picture's). */ typed?: boolean };
  /**
   * Which word fits, Hearing sounds and Listening: the word (or answer) tapped, by its index, -1 for I don't know. It's the answer to the question.
   * A picture's that is tapped or put in: 0 right the first time, 1 after a wrong try, -1 shown.
   */
  picked?: number;
  /** A Replying card: what was answered and how it was corrected. */
  reply?: TalkReply;
  /** That answer while its words are being changed, for Cancel to put back. The card isn't shown meanwhile. */
  changing?: TalkReply;
  /** A tense card: what was typed for this question and how it was judged, "almost" counted as right once the learner says so. */
  typed?: { given: string; verdict: Verdict; counted?: boolean; /** Spelled right on the second try: still a miss. */ fixed?: boolean; record?: PracticeRecord };
  /** Ear training: the steps tapped so far, in order; none after I don't know. */
  given?: readonly string[];
  /** Each marked question's verdict, with `results`: a tense card's accent slips outline Hard. */
  verdicts: Verdict[];
  /** A months or weekdays card: how many names are shown, and which of them (by place) were tapped as missed. */
  named: number;
  slipped: number[];
  /** The state at each earlier mark, newest last, so Back can return to a marked question to look at it again. */
  trail: DrillState[];
  /** The `questionKey`s of the ones skipped in this round. */
  skipped: string[];
}

/** Where a showing starts: `marks` are the ones made and not yet rated, `before` what had been had right before them, `sorted` whether its meanings were sorted. */
interface Start { marks: DrillMark[]; skipped: string[]; questions: DrillQuestion[]; at: number; before: string[]; sorted: boolean }

const fresh = (questions: DrillQuestion[]): Start => ({ marks: [], skipped: [], questions, at: Date.now(), before: [], sorted: false });

/** The showing's state: the first question to ask, or with none left the last one marked, after the marks already made. */
function startState(key: string, { marks, skipped, questions, at }: Start): DrillState {
  const all = [...marks.map((m) => m.question), ...questions];
  const results = marks.map((m) => m.right);
  const verdicts = marks.map((m) => m.verdict);
  const times = marks.map((m) => m.ms);
  const spoken = marks.map((m) => m.spoken);
  const base = { key, total: all.length, missed: [] as DrillQuestion[], shown: false, askedAt: at, named: 0, slipped: [] as number[], skipped };
  const trail: DrillState[] = [];
  marks.forEach((m, i) => {
    // As it was when it was marked, its answer showing, for Back.
    trail.push({ ...base, question: m.question, upcoming: all.slice(i + 1), missed: marks.slice(0, i).filter((x) => !x.right).map((x) => x.question), shown: true, typed: m.typed, picked: m.picked, given: m.given, results: results.slice(0, i), verdicts: verdicts.slice(0, i), times: times.slice(0, i + 1), spoken: spoken.slice(0, i + 1), trail: trail.slice() });
  });
  return { ...base, question: questions[0] ?? all[all.length - 1], upcoming: questions.slice(1), missed: marks.filter((m) => !m.right).map((m) => m.question), results, verdicts, times, spoken, trail };
}

/** Saves the marks made so far, so a card left before its rating comes back with them. */
function keepMarks(cardId: string, state: DrillState): void {
  keepDrillMarks(cardId, state.trail.map((t, i) => ({ question: t.question, right: state.results[i], verdict: state.verdicts[i], ms: state.times[i], spoken: state.spoken[i], typed: t.typed, picked: t.picked, given: t.given })), state.skipped);
}

/**
 * The drill of the card on screen, started afresh for each showing (`showing`, Review's). Its questions
 * are the card's for the study day (src/tools/drillRound.ts): the same however often the card comes
 * up, an undo included, without the ones already had right. A card left before its rating comes back with the marks it had.
 */
export function useSkillDrill(showing: string | undefined, asking: Drill | EarDrill | undefined, cardId: string | undefined, hardShown: boolean, dayStartsAtHour: number) {
  const step = asking?.step;
  // What only a language's drill has (a lesson, an answer said or typed, words of the deck's) reads `drill`, so ear training has none of it.
  const drill = asking?.language ? asking : undefined;
  const [state, setState] = useState<DrillState | null>(null);
  // A card already being answered isn't stopped for a lesson that becomes today's meanwhile.
  const waiting = !!drill?.lessons?.waiting && state?.key !== showing;
  const first = useMemo((): Start | undefined => {
    // Its questions are drawn once the lesson is practiced, so they can ask what it taught.
    if (!step || !showing || waiting) return undefined;
    void loadDrillSeen();
    void loadDrillRounds();
    void loadParticle().then((p) => { particle = p; });
    const day = studyDayKey(new Date(), dayStartsAtHour);
    const kept = cardId ? drillRoundFor(cardId, day, step.id) : undefined;
    // With nothing left of it to ask or show, the card came back all the same: a new round is drawn.
    const resumed = kept && resumeOf(kept);
    if (kept && resumed && (resumed.marks.length || resumed.unasked.length)) {
      const { marks, unasked, before } = resumed;
      return { marks, skipped: kept.skipped ?? [], questions: unasked, at: Date.now(), before, sorted: !!kept.sorted };
    }
    if (!drill) {
      const questions = drawRound(step);
      if (cardId) keepDrillRound(cardId, day, step.id, questions);
      return fresh(questions);
    }
    // A tense card's round is its verbs' forms, the ones missed lately first (`tenseQuestions`).
    // A verb card's is its verb's irregular forms, missed ones first (`verbCardQuestions`).
    // A case card's and a noun card's are the same, of nouns by case.
    // A takes card asks one of its sentences, the one not asked for longest.
    const taken = drill.takes && takesQuestion(drill.takes.word, drill.takes.sentences, drillSeenFor(drill.language, drill.step.id));
    // A Listening or Replying card asks the next of its unit's, once this phone has them.
    const talk = isTalkStep(drill.step) ? nextTalk(drill.talks?.set ?? [], drillSeenFor(drill.language, drill.step.id)) : undefined;
    const questions: DrillQuestion[] = isTalkStep(drill.step)
      ? (talk ? [talk] : [])
      : drill.step.group === 'spelling'
      ? (drill.spell ? [{ kind: 'spell', ...drill.spell.word }] : [])
      : drill.step.group === 'takes'
      ? (taken ? [{ kind: 'takes', ...taken } as DrillQuestion] : [])
      : drill.step.group === 'picture'
      ? (dealPicture(drill.language, drill.pictured, drillSeenFor(drill.language, drill.step.id)) ?? []).map((q): DrillQuestion => ({ kind: 'picture', ...q }))
      : isFormStep(drill.step)
      ? tenseQuestions(drill.language, drill.step.tense, drill.verbs ?? [], drill.practice ?? [], dayStartsAtHour, Math.random, undefined, drillSeenFor(drill.language, drill.step.id)).map((q): DrillQuestion => ({ kind: 'tense', ...q }))
      // Articles and adjectives: phrases of the learner's nouns and adjectives (after a preposition), or a Japanese adjective's forms.
      : drill.step.group === 'articles'
      ? adjectiveQuestions(drill.language, (drill.step as ArticleStep).rung, drill.verbs ?? [], drill.fillers ?? [], Math.random, undefined, drillSeenFor(drill.language, drill.step.id), drill.cases).map((q): DrillQuestion => ({ kind: 'tense', ...q }))
      // Aspect in the learner's own examples: sentences of their verbs, each carrying its pair.
      : (drill.step as ContrastStep).own
      ? aspectRound(drill.language, drill.verbs ?? [], Math.random, undefined, drillMissedSentences(drill.language, drill.step.id)).map((set): DrillQuestion => ({ kind: 'contrast', setId: set.id, index: 0, set }))
      : drill.step.group === 'verbs' || drill.step.group === 'nouns'
      ? (drill.verbs?.[0] ? verbCardQuestions(drill.language, drill.verbs[0], drill.tenses ?? [], drill.practice ?? [], dayStartsAtHour) : []).map((q): DrillQuestion => ({ kind: 'tense', ...q }))
      : drawRound(drill.step, Math.random, drill.language, { months: drill.months, days: drill.days }, drillSeenFor(drill.language, drill.step.id), drillMissedMonths(drill.language, drill.step.id), drill.fillers, drill.later, drillMissedSentences(drill.language, drill.step.id));
    if (!questions.length) return undefined;
    if (cardId) keepDrillRound(cardId, day, drill.step.id, questions);
    // Asked as far as the step's bag is concerned: the next card of the step leaves these for the others to come round first.
    for (const q of questions) noteDrillAsked(drill.language, drill.step.id, questionKey(q));
    return fresh(questions);
  }, [showing, step?.id, waiting, !!drill?.talks?.set?.length]); // eslint-disable-line react-hooks/exhaustive-deps
  // A grammar point's, a frame's or a Which word fits card's lesson: `intro` before a new card's first question, `again` when it's opened from the results (a frame's, from the card's menu).
  const [lessonState, setLesson] = useState<{ key: string; mode: 'intro' | 'again' | 'off' } | null>(null);
  // The verb group's lesson this showing waited for, still on the page once it's practiced.
  const [group, setGroup] = useState<{ key: string; lesson: GroupLesson } | null>(null);
  // The verbs of no group in the round whose tables are still to be shown, before its first question. Fixed for the round, since showing them marks them shown.
  const [ownRead, setOwnRead] = useState<string>();
  const own = useMemo(() => {
    const lessons = drill?.lessons;
    if (!lessons || !drill) return [];
    const asked = (first?.questions ?? []).flatMap((q) => askedVerb(q, drill) ?? []);
    return asked.filter((a, i) => asked.findIndex((b) => b.noteId === a.noteId && b.tense === a.tense) === i).flatMap(({ noteId, tense }) => lessons.own(noteId, tense) ?? []);
  }, [first]); // eslint-disable-line react-hooks/exhaustive-deps
  // A Which word fits card's set, where it has meanings to sort: its lesson is the words' rules, and the sort comes after them.
  const sortable = drill?.step.group === 'contrast' && sortSet((drill.step as ContrastStep).set) ? (drill.step as ContrastStep).set : undefined;
  const hasLesson = drill?.step.group === 'grammar' || drill?.step.group === 'frames' || !!sortable;
  // Answered already, by the practice the card waited for (lessonReview.ts): the lesson it waited on is done with.
  const answered = !!first?.marks.length && !first.questions.length;
  const reading = !drill || !showing ? 'off' : waiting ? 'intro' : lessonState?.key === showing && !(answered && lessonState.mode === 'intro') ? lessonState.mode : hasLesson && drill.lesson && !first?.marks.length && !first?.sorted ? 'intro' : 'off';
  const lesson = reading === 'off' && own.length && ownRead !== showing && state?.key !== showing ? 'own' : reading;
  // A card that waited for its lesson stays on it once it's practiced, until its button starts the questions and their timing.
  const groupLesson = drill?.lessons?.lesson;
  useEffect(() => {
    if (!waiting || !showing || !groupLesson) return;
    setLesson({ key: showing, mode: 'intro' });
    setGroup({ key: showing, lesson: groupLesson });
  }, [waiting, showing, groupLesson]);
  // Chosen for the round they open, so every kind of word it asks is shown first (`chooseExamples`).
  const chosen = useMemo((): FrameQuestion[] => {
    if (!drill || !showing) return [];
    const asked = (first?.questions ?? []).flatMap((q) => (q.kind === 'frame' ? [q] : []));
    if (drill.step.group === 'grammar') return lessonExamples(drill.language, (drill.step as GrammarStep).point, drill.fillers ?? [], asked);
    return drill.step.group === 'frames' ? frameLessonExamples(drill.language, (drill.step as FramesStep).frame, drill.fillers ?? [], asked) : [];
  }, [showing, drill?.step.id, waiting]); // eslint-disable-line react-hooks/exhaustive-deps
  // Not one said to be odd since, when the lesson is opened again.
  const examples = useMemo(() => {
    const odd = new Set(drill?.fillers?.flatMap((f) => (f.odd ?? []).map((frame) => frameQuestionKey({ frame, filler: f }))));
    return chosen.filter((q) => !odd.has(frameQuestionKey(q)));
  }, [chosen, drill?.fillers]);
  const live: DrillState | null = state && state.key === showing ? state : first && showing ? startState(showing, first) : null;
  // One question and no marks: the card is answered like any other, so showing the answer is the end of the drill. A word to hear is
  // picked, so it's right or wrong however few are left, and its choices stay up until Next to be compared. So is a chord or a note,
  // a picture, where a first wrong try can be put right, and a word that fits, since a miss brings the meanings to sort.
  const single = !!live && live.total === 1 && live.question.kind !== 'sound' && live.question.kind !== 'ear' && live.question.kind !== 'contrast' && live.question.kind !== 'picture';
  const sort = useSkillSort({ showing, cardId, setId: sortable, newCard: !!drill?.lesson, results: live?.results ?? [], total: live?.total ?? 0, kept: !!first?.sorted });
  const marked = !!live && live.results.length >= live.total;
  const done = !!live && ((marked && !sort.run) || (single && live.shown));
  const reveal = (heard?: string, typed = false) => {
    if (!live || live.shown || !drill || sort.run) return;
    setState({
      ...live, shown: true, times: [...live.times, Date.now() - live.askedAt], spoken: [...live.spoken, heard !== undefined && !typed],
      heard: heard === undefined ? undefined : { text: heard, right: heardRight(live.question, heard, drill.language, endingOf(drill.language)), ...(typed ? { typed } : {}) },
    });
  };
  const order = live && drill && live.question.kind === 'order' ? orderWords(live.question.list, drill.language).length : 0;
  // The sentence being asked: none on the lesson, or once the round's score is up.
  const sentence = live && live.question.kind === 'frame' && lesson === 'off' && (single || !done) ? live.question : undefined;
  // `to` in the place of `from`, in the day's round and on screen, asked afresh. False when `from` isn't on screen anymore.
  const swap = (from: FrameQuestion, to: DrillQuestion): boolean => {
    const key = questionKey({ kind: 'frame', ...from });
    if (!live || !sentence || questionKey(live.question) !== key) return false;
    if (cardId) keepDrillSwap(cardId, key, to);
    const given = live.shown ? -1 : undefined; // an answer already shown was timed: that time goes with its question
    setState({ ...live, question: to, shown: false, heard: undefined, askedAt: Date.now(), times: live.times.slice(0, given), spoken: live.spoken.slice(0, given) });
    return true;
  };
  /**
   * A mark is kept for the card's next round, which asks what was missed first: a dates drill's month (`nextMonth`), or a grammar
   * card's, a frame's or a Which word fits card's sentence (`missedSentences`). `right` undefined takes the last mark back, to be made again; `instead`
   * replaces one that was a mistake.
   */
  const noteMark = (question: DrillQuestion, right: boolean | undefined, instead = false) => {
    if (!drill) return;
    if (question.kind === 'date' && right !== undefined) noteDrillMonth(drill.language, drill.step.id, question.date.month, right);
    if (question.kind === 'frame' || question.kind === 'contrast') noteDrillSentence(drill.language, drill.step.id, questionKey(question), right && instead ? undefined : right, studyDayKey(new Date(), dayStartsAtHour));
  };
  // Whether the answer showing is right, where that's known without the learner saying: what Next marks, and the strip's segment fills with it at once.
  const checked = ((): boolean | undefined => {
    if (!live?.shown) return undefined;
    const q = live.question;
    if (q.kind === 'spell') return live.typed?.verdict === 'right' && !live.hint;
    if (q.kind === 'tense' || q.kind === 'heard') return live.typed ? !!live.typed.counted || live.typed.verdict !== 'wrong' : undefined;
    if (q.kind === 'contrast') return live.picked === (contrastOf(q)?.set.sentences[q.index]?.answer ?? 0);
    if (q.kind === 'sound') return live.picked === heardOf(q)?.target;
    if (q.kind === 'picture') return isSaid(q) ? undefined : live.picked === 0;
    return q.kind === 'ear' ? earRight(q, live.given ?? []) : undefined;
  })();
  return {
    drill,
    checked,
    /** `results` with the answer showing, once it's checked: the progress strip. */
    strip: !live ? [] : checked === undefined ? live.results : [...live.results, checked],
    /** What changes at each step of the drill, for timing each one on its own (useAnswerClock.ts). */
    steps: [state, lessonState, sort.step] as const,
    /** An ear training card's step; `drill` is a language's. */
    ear: asking && !asking.language ? asking.step : undefined,
    /** A Listening or Replying card with nothing on this phone to ask yet: its face says why. */
    unasked: !!drill && !!showing && isTalkStep(drill.step) && !live,
    /** A months or weekdays card: the names shown so far, and the places of the ones tapped as missed. */
    named: live?.named ?? 0,
    slipped: live?.slipped ?? [],
    /** Shows the next name; the last one is the end of the drill. */
    nameNext: () => {
      if (!live || !order || live.named >= order) return;
      const named = live.named + 1;
      setState({ ...live, named, shown: named >= order });
    },
    /** A shown name tapped: marked as missed, or the mark taken back. Open until the card is rated. */
    toggleMissed: (place: number) => {
      if (!live || place >= live.named) return;
      setState({ ...live, slipped: live.slipped.includes(place) ? live.slipped.filter((i) => i !== place) : [...live.slipped, place] });
    },
    /** Which word fits: the meanings to sort, while they're on the card (`slot`: before its first question, or after its last). */
    sort: lesson === 'off' && sort.run && sort.slot ? { run: sort.run, slot: sort.slot, finished: sort.finished, put: sort.put, readOn: sort.readOn } : undefined,
    /** The sort is done: the first question comes up, timed from now, or the drill is over. True when it's over. */
    endSort: (): boolean => {
      if (!live || !sort.finished) return false;
      sort.settle();
      if (sort.slot === 'before') setState({ ...live, askedAt: Date.now() });
      return sort.slot === 'after';
    },
    /** A grammar point's lesson, while it's on the card (`intro` before the first question, `again` from the results), and its examples. */
    lesson: lesson === 'off' || (!live && !waiting) ? undefined : lesson,
    examples,
    /** The card has a lesson to open again. */
    hasLesson,
    /** The card waits for its verb group's lesson: nothing is asked before it's practiced, or put off. */
    waiting,
    /** This card, for the lesson it waits for to count as its review. */
    lessonCard: cardId && step ? { cardId, stepId: step.id } : undefined,
    /** That lesson, while it's what the page shows: until it's practiced, and after, unless the card is new and has a lesson of its own. */
    groupLesson: waiting ? groupLesson : lesson === 'intro' && group?.key === showing && !(hasLesson && drill?.lesson) ? group?.lesson : undefined,
    /** `lesson` is `own`: the verbs of no group to show before the first question. */
    own,
    /** Not now: a card that can ask something without the lesson goes on to it, after its own lesson where it's new. */
    putOff: () => {
      if (showing) setLesson({ key: showing, mode: hasLesson && drill?.lesson ? 'intro' : 'off' });
      drill?.lessons?.putOff();
    },
    /** The lesson is read: the first question comes up, timed from now. */
    startPractice: () => {
      if (!showing || !live) return;
      setLesson({ key: showing, mode: 'off' });
      if (lesson === 'own') {
        setOwnRead(showing);
        drill?.lessons?.shown(own.map((o) => ({ noteId: o.verb.noteId, tense: o.tense })));
      }
      // Its own verbs' page comes next, where the round has any.
      if (lesson === 'own' || !own.length) setState({ ...live, askedAt: Date.now() });
    },
    openLesson: () => { if (showing) setLesson({ key: showing, mode: 'again' }); },
    closeLesson: () => { if (showing) setLesson({ key: showing, mode: 'off' }); },
    /** Each question marked so far with how it went, oldest first. */
    asked: live ? live.trail.map((t, i) => ({ question: t.question, right: live.results[i], typed: t.typed, picked: t.picked, given: t.given })) : [],
    question: live?.question,
    /** Every question of this showing, in order. */
    round: live ? [...live.trail.map((t) => t.question), ...(marked ? [] : [live.question]), ...live.upcoming] : [],
    /** The one after it, to make its sound ready. */
    next: live && !done ? live.upcoming[0] : undefined,
    /** A drill of one question: no Missed it or Got it, no score, and no rating outlined. */
    single,
    /** How many questions this showing asks. */
    total: live?.total ?? 0,
    shown: !!live?.shown,
    heard: live?.heard,
    results: live?.results ?? [],
    done,
    /** Right throughout but slow (`SLOW_MS`): the reason Hard is outlined. */
    slow: !!drill && done && !single && !isTyped(drill.step) && isSlow(live!.times, drill.step.group, live!.spoken),
    seconds: live ? Math.round((medianMs(live.times) ?? 0) / 1000) : 0,
    /** The rating to outline once the drill is done. */
    suggested: live && done && live.question.kind === 'spell' ? (checked ? 3 : 1) : live && done && isTalk(live.question) ? talkRating(live.question, live) : drill && done && order ? suggestedRating(orderResults(order, live!.slipped), [], drill.step.group, hardShown, []) : step && done && !single ? (isTyped(step) ? tenseRating(live!.verdicts, hardShown) : suggestedRating(live!.results, live!.times, step.group, hardShown, live!.spoken)) : undefined,
    /** A spelling card: the letter Next letter last gave. Asking for one means the word wasn't spelled from memory. */
    hint: live?.hint,
    giveHint: (letter: string) => { if (live && !live.shown) setState({ ...live, hint: letter }); },
    /** A tense card: what was typed for the question on screen and how it was judged. */
    typed: live?.typed,
    /** A tense card: the answer typed. It's judged and kept in the forms practice history, and the answer is shown. */
    check: (text: string, tried?: Tried) => {
      if (!live || live.shown || !drill || !text.trim()) return;
      // A heard number: the digits typed are right or wrong, and nothing about them is kept.
      if (live.question.kind === 'heard') {
        const right = checkDigits(text, { kind: 'number', n: live.question.n }, drill.language);
        setState({ ...live, shown: true, typed: { given: text.trim(), verdict: right ? 'right' : 'wrong' }, times: [...live.times, Date.now() - live.askedAt], spoken: [...live.spoken, false] });
        return;
      }
      if (live.question.kind === 'spell') {
        const verdict: Verdict = compareTyped(live.question.entry, text).exact ? 'right' : 'wrong';
        setState({ ...live, shown: true, typed: { given: text.trim(), verdict }, times: [...live.times, Date.now() - live.askedAt], spoken: [...live.spoken, false] });
        return;
      }
      if (live.question.kind !== 'tense') return;
      const { given, verdict, fixed } = settle(tried, text.trim(), checkTense(text, live.question));
      const record = tenseRecord(live.question, verdict, given, new Date());
      drill.onPractice?.(record);
      setState({ ...live, shown: true, typed: { given, verdict, fixed, record }, times: [...live.times, Date.now() - live.askedAt], spoken: [...live.spoken, false] });
    },
    /**
     * A typed answer marked correct, or taken back (a miss, or an accent slip): it counts as right in the rating the card
     * outlines and in its kept practice record. Only the learner's tap does this.
     */
    markCorrect: (correct: boolean) => {
      if (!live?.typed || live.typed.verdict === 'right' || !!live.typed.counted === correct) return;
      if (live.typed.record) drill?.onMark?.(live.typed.record, correct || live.typed.verdict === 'almost');
      setState({ ...live, typed: { ...live.typed, counted: correct } });
    },
    /** Which of the verb's other forms a wrong typed answer was ("imperfect · yo"). */
    typedForm: live?.typed && live.typed.verdict === 'wrong' && live.question.kind === 'tense' ? formLabel(drill?.language, tenseGiven(live.typed.given, live.question)) : undefined,
    /** A tense, case, verb or noun card's miss: what Show forms opens (`word-forms`), where the word has a table to show. */
    forms: missedForms(drill, live ?? undefined),
    show: () => { if (lesson === 'off') reveal(); },
    /** Which word fits, Hearing sounds and Listening: the word (or answer) picked, by its index (-1 for I don't know). */
    picked: live?.picked,
    /** The questions missed in this showing, oldest first. */
    missed: live?.missed ?? [],
    /** Which word fits, and Hearing sounds: a word tapped. It's the answer, so the question is shown with it; Next marks it. */
    pick: (index: number) => {
      if (!live || live.shown || !drill || sort.run) return;
      setState({ ...live, shown: true, picked: index, times: [...live.times, Date.now() - live.askedAt], spoken: [...live.spoken, false] });
    },
    /** Replying: what was answered and how it was corrected. */
    reply: live?.reply,
    /** Replying: the line was answered, or its example asked for (nothing in `reply`). Shown, with whatever came back. */
    replied: (reply: TalkReply) => {
      if (!live || live.shown || live.question.kind !== 'replying') return;
      // One given in place of another keeps the first one's time.
      const timed = live.changing ? null : { times: [...live.times, Date.now() - live.askedAt], spoken: [...live.spoken, !!reply.spoken] };
      setState({ ...live, shown: true, reply, changing: undefined, ...timed });
    },
    /** Replying: the answer being changed, while it is. */
    changing: live?.changing,
    /** Replying: the answer goes back to being asked for, to be said again or put right (`replied`), or kept after all (`keepReply`). */
    changeReply: () => { if (live?.shown && live.reply) setState({ ...live, shown: false, reply: undefined, changing: live.reply }); },
    keepReply: () => { if (live?.changing) setState({ ...live, shown: true, reply: live.changing, changing: undefined }); },
    /** Replying: the correction kept as `id` was no mistake, or that's taken back. It may come after the answer has been changed, and is then another one's. */
    notMistake: (id: number, dismissed: boolean) => {
      const marked = (r: TalkReply | undefined) => (r?.check?.correction === id ? { ...r, dismissed } : r);
      setState((s) => (s && s.key === showing ? { ...s, reply: marked(s.reply), changing: marked(s.changing) } : s));
    },
    /** Ear training: the steps tapped so far. */
    given: live?.given ?? [],
    /** Ear training: a step tapped. The last one the question asks for shows the answer; Next marks it. */
    give: (label: string) => {
      if (!live || live.shown || live.question.kind !== 'ear') return;
      const given = [...(live.given ?? []), label];
      setState(given.length < live.question.answer.length ? { ...live, given } : { ...live, given, shown: true, times: [...live.times, Date.now() - live.askedAt], spoken: [...live.spoken, false] });
    },
    /** Ear training: the step tapped last taken back, while there are more to tap. */
    takeBack: () => { if (live && !live.shown && live.given?.length) setState({ ...live, given: live.given.slice(0, -1) }); },
    /** Ear training: I don't know. The answer is shown with nothing tapped to compare it with. */
    giveUp: () => {
      if (!live || live.shown || live.question.kind !== 'ear') return;
      setState({ ...live, given: [], shown: true, times: [...live.times, Date.now() - live.askedAt], spoken: [...live.spoken, false] });
    },
    /** The answer said aloud, or `typed` for a picture: it's shown, with what was heard and whether that's it. */
    heardAnswer: (text: string, typed?: boolean) => reveal(text, typed),
    /** Marks the question; true when that ends the drill: it was the last, and no meanings are to be sorted after it. */
    mark: (right: boolean): boolean => {
      if (!live || !step || done || marked || sort.run) return false;
      const results = [...live.results, right];
      const verdict: Verdict = live.typed ? (live.typed.counted ? 'right' : live.typed.verdict) : right ? 'right' : 'wrong';
      const verdicts = [...live.verdicts, verdict];
      const last = results.length >= live.total;
      noteMark(live.question, right);
      if (cardId) markDrillRight(cardId, questionKey(live.question), right);
      const missed = right ? live.missed : [...live.missed, live.question];
      const next: DrillState = { named: 0, slipped: [], key: live.key, question: last ? live.question : live.upcoming[0], total: live.total, upcoming: last ? [] : live.upcoming.slice(1), missed, shown: false, results, verdicts, askedAt: Date.now(), times: live.times, spoken: live.spoken, trail: [...live.trail, live], skipped: live.skipped };
      if (cardId) keepMarks(cardId, next);
      setState(next);
      return last && !sort.owed(results);
    },
    /**
     * The question can't be asked (its word can't be played), so the round goes on without it: not marked, and not in the
     * score. True when that ends the round. Not for the only question of a round with nothing answered: there'd be nothing to rate.
     */
    skip: (): boolean => {
      if (!live || done || (!live.upcoming.length && !live.results.length)) return false;
      const last = !live.upcoming.length;
      const next = { ...live, question: last ? live.question : live.upcoming[0], upcoming: live.upcoming.slice(1), total: live.total - 1, askedAt: Date.now(), skipped: [...live.skipped, questionKey(live.question)] };
      if (cardId) keepMarks(cardId, next);
      setState(next);
      return last;
    },
    /** Whether `skip` has somewhere to go. */
    canSkip: !!live && !done && (live.upcoming.length > 0 || live.results.length > 0),
    /** The question marked last and how, while this showing has one: Review's Last answer line is about it instead of the previous card. */
    lastMark: live && step && live.trail.length > 0 ? { text: markedText(live.trail[live.trail.length - 1].question, drill?.language), right: live.results[live.results.length - 1] } : undefined,
    /** The question marked last is marked `right` instead, in place: the one on screen stays, and the rating that fits is worked out again. */
    changeMark: (right: boolean) => {
      if (!live || !live.trail.length) return;
      const i = live.results.length - 1;
      if (live.results[i] === right) return;
      const question = live.trail[i].question;
      noteMark(question, right, true);
      if (cardId) markDrillRight(cardId, questionKey(question), right);
      const results = live.results.map((r, j) => (j === i ? right : r));
      const verdicts = live.verdicts.map((v, j): Verdict => (j === i ? (right ? 'right' : 'wrong') : v));
      const next = { ...live, results, verdicts, missed: live.trail.map((t) => t.question).filter((_, j) => !results[j]) };
      // On the results already: changed to a miss there, it doesn't bring the meanings to sort.
      if (done) sort.settle();
      if (cardId) keepMarks(cardId, next);
      setState(next);
    },
    /** Back to the question marked last, its answer showing, to be marked again (the Last answer line's Undo). The question on screen is let go; the marks it replaces are taken back. */
    back: () => {
      if (!live || !live.trail.length) return;
      const previous = live.trail[live.trail.length - 1];
      if (cardId) markDrillRight(cardId, questionKey(previous.question), false);
      if (!live.results[live.results.length - 1]) noteMark(previous.question, undefined);
      const next = { ...previous, askedAt: Date.now(), trail: live.trail.slice(0, -1) };
      if (cardId) keepMarks(cardId, next);
      setState(next);
    },
    /** The sentence on screen with a word of the learner's in it, which can be said to be odd (useOddSentence.ts). */
    sentence,
    /** Another sentence in the odd one's place, returned when it's on screen: none when that one has gone, or the card has too few words left. */
    replaceOdd: (odd: FrameQuestion): FrameQuestion | undefined => {
      if (!drill || !live) return undefined;
      const round = (cardId && drillRoundFor(cardId, studyDayKey(new Date(), dayStartsAtHour), drill.step.id)?.round) || [...live.trail.map((t) => t.question), live.question, ...live.upcoming];
      // Not a verb whose table hasn't been shown, since the round has started.
      const tenses = drill.lessons ? stepTenses(drill.step, drill.language) : [];
      const shown = { ...drill, fillers: drill.fillers?.filter((f) => !tenses.some((tense) => drill.lessons?.own(f.id, tense))) };
      const to = insteadOf(odd, shown, round, drillSeenFor(drill.language, drill.step.id));
      if (to?.kind !== 'frame' || !swap(odd, to)) return undefined;
      noteDrillAsked(drill.language, drill.step.id, questionKey(to));
      return to;
    },
    /** Undo of `replaceOdd`: the first sentence back, if its replacement is still on screen. */
    putBack: (replacement: FrameQuestion, odd: FrameQuestion): boolean => swap(replacement, { kind: 'frame', ...odd }),
    /** Whether everything the card `id` was to ask today is had right, or will be with a Good on the question showing. */
    clears: (id: string): boolean => {
      const record = step ? drillRoundFor(id, studyDayKey(new Date(), dayStartsAtHour), step.id) : undefined;
      return drillCleared(record, id === cardId && live && single && !drill?.spell?.copy ? questionKey(live.question) : undefined);
    },
    /** The card was answered. Marked questions are already kept; a showing with no marks is decided here. */
    rated: (rating: number) => {
      if (!cardId || !step || !first) return;
      const record = drillRoundFor(cardId, studyDayKey(new Date(), dayStartsAtHour), step.id);
      const before: Before = { right: first.before, round: record?.round, sorted: !!record?.sorted };
      rightBefore.set(cardId, [...(rightBefore.get(cardId) ?? []), before]);
      ratedSingle.delete(cardId);
      // Rated: the next showing asks only what wasn't had right.
      keepDrillMarks(cardId, []);
      keepDrillSorted(cardId, false);
      // A word copied with it on screen wasn't recalled, so it isn't had right: the learning step still asks it from memory.
      if (!live || !single || drill?.spell?.copy) return;
      const typedRight = !!live.typed && (live.typed.verdict === 'right' || !!live.typed.counted);
      const right = singleHadRight(rating, typedRight, live.question.kind === 'order' && !live.slipped.length);
      ratedSingle.set(cardId, live.question);
      markDrillRight(cardId, questionKey(live.question), right);
      if (!right) before.swap = swapHeard(cardId, live.question);
    },
    /** A card's answer was changed to `rating` in place (Review's Change to Good or Again): a question its rating decided follows it. */
    redone: (redoneId: string, rating: number) => {
      const stack = rightBefore.get(redoneId) ?? [];
      const before: Before = { right: drillRightOf(redoneId) };
      const question = ratedSingle.get(redoneId);
      const swapped = stack[stack.length - 1]?.swap;
      rightBefore.set(redoneId, [...stack, before]);
      if (!question) return;
      const right = rating >= 3;
      // Right after all: the conversation it was swapped for goes, and the one answered is back to be marked.
      if (right && swapped?.from === question) {
        before.swap = { from: swapped.to, to: swapped.from };
        swapIn(redoneId, before.swap);
      }
      markDrillRight(redoneId, questionKey(question), right);
      if (!right && swapped?.from !== question) before.swap = swapHeard(redoneId, question);
    },
    /** An answer was undone: the card has right what it had before it. */
    undone: (undoneId: string) => {
      const stack = rightBefore.get(undoneId);
      const before = stack?.pop();
      if (!stack?.length) rightBefore.delete(undoneId);
      if (!before) return;
      if (before.swap) swapIn(undoneId, { from: before.swap.to, to: before.swap.from });
      // A new round drawn since (everything had been had right) goes, so the undone answer's questions are back.
      if (before.round) restoreDrillRound(undoneId, before.round, before.right, !!before.sorted);
      else keepDrillRight(undoneId, before.right);
    },
  };
}

/** The question marked last, as the Last answer line names it. A picture's by its answer: several of a round ask "What's this?". */
const markedText = (q: DrillQuestion, language: Language | undefined): string => (q.kind === 'picture' && language ? drillAnswer(q, language)?.everyday.text : undefined) ?? questionText(q, language);

const isTalk = (q: DrillQuestion): q is TalkQuestion => q.kind === 'listening' || q.kind === 'replying';

export type SkillDrillState = ReturnType<typeof useSkillDrill>;

/**
 * A grammar point's, a frame's or a Which word fits card's lesson, as a page of its own rather than on the card: a textbook page reads
 * top to bottom and scrolls, which the card's fixed face never gave a table room to do.
 */
export function SkillLessonPage({ skill, say, onAsk, romanShown }: { skill: SkillDrillState; say: (text: string, speech: string) => void; /** Settings, Show romanization and translation. */ romanShown: boolean; /** Ask Claude about a grammar card's point, from its lesson. */ onAsk?: () => void }) {
  const { drill } = skill;
  const glossing = useLessonGlossing(drill?.language);
  if (!drill) return null;
  return (
    <PaperPage>
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: space.l, paddingBottom: space.xl, width: '100%', maxWidth: READABLE_WIDTH, alignSelf: 'center' }}>
      <RomanizationProvider always={romanShown} face={drill.step.id}>
        {skill.lesson === 'own' ? <OwnVerbLesson language={drill.language} verbs={skill.own} /> : skill.groupLesson ? <VerbGroupLesson language={drill.language} lesson={skill.groupLesson} glossing={glossing} /> : drill.step.group === 'frames' ? <FrameLesson skill={skill} say={say} romanShown={romanShown} /> : drill.step.group === 'grammar' ? <GrammarLesson skill={skill} say={say} romanShown={romanShown} onAsk={onAsk} />
          : drill.step.group === 'contrast' ? <ContrastLesson set={(drill.step as ContrastStep).set} language={drill.language} asked={skill.round} say={say} onBack={skill.lesson === 'again' ? skill.closeLesson : undefined} /> : null}
      </RomanizationProvider>
    </ScrollView>
    </PaperPage>
  );
}

const pointCue = (id: string): string => {
  const point = grammarPoint(id);
  return (point && grammarCue(point)) ?? GROUP_TITLES.grammar;
};

/**
 * The chip naming the card's step, or `label` for a question that names its own language and tense (tenseCue.ts).
 * With `onLesson`, the chip of a grammar point, a frame or a Which word fits set opens its lesson.
 * `asking`: an answer is still to be given. A grammar point's name is often the very word being asked for
 * ("กำลัง"), so until the answer is shown its chip says what the point does instead (`grammarCue`).
 */
function DrillChip({ drill, label, asking, onLesson }: { drill: Drill; label?: string; asking?: boolean; onLesson?: () => void }) {
  const c = useTheme();
  if (onLesson && (drill.step.group === 'grammar' || drill.step.group === 'frames' || drill.step.group === 'contrast')) {
    const name = drill.step.group === 'grammar' ? drill.step.title : drill.step.group === 'contrast' ? contrastChip((drill.step as ContrastStep).set) : GROUP_TITLES.frames;
    const [color, fill] = drill.step.group === 'grammar' ? [c.violetInk, c.violetFill] : [c.accentInk, c.accentFill];
    return (
      <Tappable onPress={() => { haptic.select(); onLesson(); }} hitSlop={space.m} accessibilityRole="button" accessibilityLabel={`${name}, see the lesson`}>
        <Tag text={name} color={color} fill={fill} icon={GROUP_ICONS[drill.step.group]} trailingIcon="chevron.right" />
      </Tappable>
    );
  }
  return label
    ? <Tag text={label} color={c.accentInk} fill={c.accentFill} icon={GROUP_ICONS[drill.step.group]} />
    : drill.step.group === 'grammar'
    ? <Tag text={asking ? pointCue((drill.step as GrammarStep).point) : drill.step.title} color={c.violetInk} fill={c.violetFill} icon={GROUP_ICONS.grammar} />
    : isTalkStep(drill.step)
    ? (
      <>
        <Tag text={GROUP_TITLES[drill.step.group]} color={drill.step.group === 'replying' ? c.violetInk : c.accentInk} fill={drill.step.group === 'replying' ? c.violetFill : c.accentFill} icon={GROUP_ICONS[drill.step.group]} />
        <Tag text={unitTitleOf(drill.language, (drill.step as TalkStep).unit) ?? drill.step.title} color={c.accentInk} fill={c.accentFill} />
      </>
    )
    : drill.step.group === 'verbs' || drill.step.group === 'nouns'
    ? <Tag text={drill.step.title} color={c.accentInk} fill={c.accentFill} icon={GROUP_ICONS[drill.step.group]} />
    : isFormStep(drill.step) || drill.step.group === 'articles'
    ? (
      <>
        <Tag text={LANGUAGES[drill.language].name} color={c.accentInk} fill={c.accentFill} />
        <Tag text={drill.step.title} color={c.accentInk} fill={c.accentFill} icon={GROUP_ICONS[drill.step.group]} />
      </>
    )
    : <Tag text={drill.step.group === 'contrast' ? contrastChip((drill.step as ContrastStep).set) : GROUP_TITLES[drill.step.group]} color={c.accentInk} fill={c.accentFill} icon={GROUP_ICONS[drill.step.group]} />;
}

/** The card's face: a language's drill, or an ear training card's (SkillEar.tsx), which plays sounds of its own by `sound`'s rules. */
export function SkillDrillCard({ sound, quietChip, ...props }: Parameters<typeof LanguageCard>[0] & { sound: ReturnType<typeof useDrillSound>; /** "Can't listen now", on a drill that is only heard: at the card's foot, whatever the drill draws above it. */ quietChip?: React.ReactNode }) {
  const c = useTheme();
  const card = props.skill.ear
    ? <EarCard skill={props.skill} revealed={props.revealed} sound={sound} chip={<Tag text={GROUP_TITLES.ear} color={c.accentInk} fill={c.accentFill} icon={GROUP_ICONS.ear} />} />
    : <LanguageCard {...props} />;
  // The same tree with and without the chip, so the card isn't remounted when it goes at the reveal.
  return (
    <View style={{ flex: 1 }}>
      {card}
      {quietChip ? <View style={{ paddingVertical: space.m }}>{quietChip}</View> : null}
    </View>
  );
}

/** A language's drill: the step's chip, then the question and its answer, or once done, how it went. */
function LanguageCard({ skill, hearing, talk, picture, revealed, say, autoSay, prepare, romanShown }: { skill: SkillDrillState; /** A Hearing sounds card's words, played (SkillHearing.tsx). */ hearing: SkillHearing; /** A Listening or Replying card's sound, and its reply (useSkillTalk.ts). */ talk: SkillTalk; /** A Picture card's typing box (useSkillPicture.ts). */ picture: SkillPicture; revealed: boolean; /** A play button's tap. */ say: (text: string, speech: string) => void; /** A sound nobody asked for, silent when the preset's "Play audio on its own" is off. */ autoSay: (text: string, speech: string) => void; /** Readies what `say` will be asked for. */ prepare: (text: string, speech: string) => void; /** Settings, Show romanization and translation. */ romanShown: boolean }) {
  const c = useTheme();
  const { drill, question } = skill;
  const scroll = useRef<ScrollViewInstance>(null);
  const cardScrolled = useCardScrolled();
  // How tall the card is, for a picture to fit in.
  const [room, setRoom] = useState<number>();
  const answerScroll = useAnswerScroll(scroll, question ? `${questionKey(question)} ${skill.results.length}` : undefined, skill.shown, space.xxl + space.l);
  // The answer Show answer will say, asked for as the question comes up. A step with its own sentences says something else.
  const next = drill && question && question.kind !== 'contrast' && question.kind !== 'order' && question.kind !== 'tense' ? drillAnswer(question, drill.language, endingOf(drill.language))?.everyday : undefined;
  const upcoming = next && voiced(next);
  const upcomingSpeech = drill ? LANGUAGES[drill.language].speech : undefined;
  useEffect(() => { if (upcoming && upcomingSpeech) prepare(upcoming, upcomingSpeech); }, [upcoming, upcomingSpeech, prepare]);
  // The sentence the answer will draw with words to tap (FrameAnswer, TenseFace), asked for now. Which word fits asks in ContrastSentenceView.
  const frame = drill && question?.kind === 'frame' ? frameView(drill.language, question, endingOf(drill.language)) : undefined;
  const tense = question?.kind === 'tense' ? question : undefined;
  const cue = drill && tense ? tenseCue(drill.language, tense) : undefined;
  const cueBand = drill && tense ? questionBand(drill.language, tense) : undefined;
  const cueInk = cueBand ? c.formInks[cueBand.hue] : undefined;
  useGlossAhead(drill?.language,
    frame ? `${frame.before}${frame.slot}${frame.after}` : tense?.sentence ? `${tense.sentence.before}${tense.answers[0]}${tense.sentence.after}` : '',
    frame?.english ?? tense?.sentence?.translation ?? '');
  if (drill && skill.unasked) {
    return (
      <View style={{ flex: 1, padding: space.xl, gap: space.xl, alignItems: 'center', justifyContent: 'center', width: '100%', maxWidth: READABLE_WIDTH, alignSelf: 'center' }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.s }}><DrillChip drill={drill} /></View>
        <TalkMissing talks={drill.talks} />
      </View>
    );
  }
  if (!drill || !question) return null;
  if (skill.sort) return <SortFace key={skill.sort.run.setId} sort={skill.sort} chip={<DrillChip drill={drill} asking />} autoSay={autoSay} prepare={prepare} romanShown={romanShown} />;
  const answer = skill.shown ? drillAnswer(question, drill.language, endingOf(drill.language)) : undefined;
  const answer0 = drillAnswer(question, drill.language, endingOf(drill.language));
  const speech = LANGUAGES[drill.language].speech;
  // A list of names and a picture take what room there is.
  const wide = question.kind === 'order' || question.kind === 'picture';
  // A picture stays where it is while what's under it changes.
  const pictured = question.kind === 'picture' && !(revealed && skill.done);
  // A form question's name is in its own color right over the question (`FormBand`), in place of the chip at the top.
  const named = revealed && skill.done && !skill.single ? undefined : cueBand;
  return (
    // The top padding clears the language pill CardSurface draws at the card's top edge in a mixed deck; the chip sits in the flow below it, never pinned to the same spot.
    // Tapping the card shows the answer, as on any card. Not an accessibility element itself: Show answer is the control VoiceOver uses.
    <Pressable accessible={false} disabled={skill.shown || skill.done || question.kind === 'order' || question.kind === 'contrast' || question.kind === 'tense' || question.kind === 'spell' || question.kind === 'heard' || question.kind === 'sound' || isTalk(question) || (question.kind === 'picture' && (!isSaid(question) || picture.typing))} onPress={() => { haptic.select(); skill.show(); if (answer0 && speech) autoSay(voiced(answer0.everyday), speech); }} style={{ flex: 1 }}>
    <ScrollView ref={scroll} {...answerScroll.scrollProps} onLayout={(e) => { answerScroll.scrollProps.onLayout(); setRoom(e.nativeEvent.layout.height); }} onScroll={(e) => cardScrolled(scrolledUnderPill(e.nativeEvent.contentOffset.y))} scrollEventThrottle={16} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: wide ? space.l : space.xl, paddingTop: space.xxl + space.l, gap: wide ? space.m : space.xl, flexGrow: 1, justifyContent: pictured ? 'flex-start' : 'center', width: '100%', maxWidth: READABLE_WIDTH, alignSelf: 'center' }}>
      {named ? null : <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: space.s }}>
        {/* A frame's lesson only once its sentence is shown: before that, the pattern would give the answer away. */}
        <DrillChip drill={drill} label={question.kind === 'spell' && drill.spell?.copy ? 'Spelling: copy it' : cue?.label} asking={!skill.shown && !skill.done} onLesson={skill.hasLesson && ((revealed && skill.done && !skill.single) || (answer && question.kind === 'frame')) ? skill.openLesson : undefined} />
        {frame?.aspect && !(revealed && skill.done && !skill.single) ? <AspectChip aspect={frame.aspect} /> : null}
      </View>}
      {revealed && skill.done && !skill.single ? (
        <Reveal key="done" rise={6} style={{ alignItems: 'center', gap: space.m }}>
          <DrillScore results={skill.results} total={skill.total} allRight={skill.suggested !== 2 ? undefined : skill.slow ? `All correct, but slow (about ${skill.seconds} seconds each).` : isTyped(drill.step) ? 'All correct, with an accent or a mark missed.' : undefined} />
          {drill.step.group === 'grammar' ? <AskedSentences skill={skill} /> : null}
          <MissedSounds skill={skill} hearing={hearing} />
          <PictureAnswers skill={skill} say={say} romanShown={romanShown} />
          {skill.missed.map((q) => <MissedSentence key={questionKey(q)} question={q} />)}
          {skill.asked.filter((a) => a.typed?.verdict === 'wrong').map((a) => <MissedForm key={questionKey(a.question)} language={drill.language} question={a.question} given={a.typed!.given} />)}
        </Reveal>
      ) : (
        // Not keyed to the question: a remount dropped the whole face (text and progress bar) to opacity 0 on every Next, which read as a flicker. It fades in once, when the drill opens.
        <Reveal rise={6} duration={140} style={{ alignItems: 'center', gap: wide ? space.m : space.l, ...(pictured ? { flexGrow: 1 } : null) }}>
          {skill.single ? null : <View style={{ alignSelf: 'stretch' }}><RoundProgress results={skill.strip} total={skill.total} at={skill.results.length} /></View>}
          <RomanizationProvider always={romanShown} face={`${questionKey(question)} ${skill.results.length}`}>
          {question.kind === 'contrast' ? <ContrastFace key={questionKey(question)} skill={skill} autoSay={autoSay} /> : null}
          {question.kind === 'contrast' ? null : question.kind === 'time' ? <ClockFace time={question.time} size={answer ? 120 : 180} /> : null}
          {question.kind === 'heard' ? <HeardFace skill={skill} say={say} /> : null}
          {question.kind === 'sound' ? <SoundFace skill={skill} hearing={hearing} mark={answerScroll.mark} /> : null}
          {question.kind === 'picture' ? <PictureFace skill={skill} question={question} picture={picture} say={say} autoSay={autoSay} scroll={scroll} room={room} mark={answerScroll.mark} /> : null}
          {question.kind === 'listening' ? <ListeningFace key={talk.key} skill={skill} talk={talk} mark={answerScroll.mark} /> : null}
          {question.kind === 'replying' ? <ReplyingFace key={talk.key} skill={skill} talk={talk} mark={answerScroll.mark} /> : null}
          {question.kind === 'contrast' || isTalk(question) || question.kind === 'heard' || question.kind === 'sound' || question.kind === 'picture' || question.kind === 'takes' || question.kind === 'spell' || cue ? null : <Text selectable accessibilityLanguage={LANGUAGES[drill.language].speech} maxFontSizeMultiplier={1.5} style={{ ...type.largeTitle, fontSize: question.kind === 'time' ? (question.use ? 28 : 34) : question.kind === 'date' || question.kind === 'frame' || question.kind === 'tense' || question.kind === 'order' ? 30 : 44, color: c.text, fontVariant: ['tabular-nums'], textAlign: 'center' }}>{questionText(question, drill.language)}</Text>}
          {named ? <FormBand band={named} /> : null}
          {cue && tense ? <TenseCueFace cue={cue} language={drill.language} entry={tense.entry} meaning={tense.meaning} sentence={!!tense.sentence} ink={cueInk} filled={skill.typed ? tense.answers[0]?.slice(leadInAnswer(tense).length) : undefined} /> : null}
          {!cue && questionNote(question, drill.language) ? <Text style={{ ...type.reading, color: c.textBody, textAlign: 'center' }}>{questionNote(question, drill.language)}</Text> : null}
          {question.kind === 'tense' ? <TenseFace skill={skill} mark={answerScroll.mark} /> : null}
          {question.kind === 'spell' ? <SpellingFace key={question.entry} word={question} copy={!!drill.spell?.copy} language={drill.language} hint={skill.hint} typed={skill.typed?.given} autoSay={autoSay} mark={answerScroll.mark} play={speech ? <RoundPlay label="Play the word" onPress={() => say(question.entry, speech)} /> : null} /> : null}
          {question.kind === 'takes' ? <TakesFace mark={answerScroll.mark} question={question} language={drill.language} shown={skill.shown} heard={skill.heard} say={say} /> : null}
          {answer && question.kind === 'frame' ? <FrameAnswer question={question} language={drill.language} heard={skill.heard} say={say} play={speech ? <RoundPlay label="Play the answer" onPress={() => say(voiced(answer.everyday), speech)} /> : null} /> : null}
          {question.kind === 'order' ? <OrderNames skill={skill} say={say} scroll={scroll} /> : null}
          {answer && question.kind !== 'contrast' && question.kind !== 'frame' && question.kind !== 'tense' && question.kind !== 'order' && question.kind !== 'takes' && question.kind !== 'spell' && question.kind !== 'picture' ? (
            <View style={{ alignSelf: 'stretch', gap: space.l }}>
              <View {...answerScroll.mark} style={{ height: 1, backgroundColor: c.textTertiary, opacity: 0.6 }} />
              {skill.heard ? (
                <View style={{ alignItems: 'center', gap: space.xs }}>
                  <Status tone={skill.heard.right ? 'good' : 'bad'}>{skill.heard.right ? 'Right.' : 'Not quite.'}</Status>
                  <Text accessibilityLanguage={LANGUAGES[drill.language].speech} style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{`Heard: ${skill.heard.text || 'nothing'}`}</Text>
                </View>
              ) : null}
              <ToolLanguage.Provider value={drill.language}><AnswerContent centered answer={answer} onPlay={(p) => { if (speech) say(voiced(p), speech); }} play={speech ? <RoundPlay label="Play the answer" onPress={() => say(voiced(answer.everyday), speech)} /> : undefined} /></ToolLanguage.Provider>
            </View>
          ) : null}
          </RomanizationProvider>
        </Reveal>
      )}
    </ScrollView>
    </Pressable>
  );
}

/** A takes card: the word and a sentence in English to say in the language, then the sentence, with what the word takes marked and named. */
function TakesFace({ question, language, shown, heard, say, mark }: { /** Scrolls the answer into view. */ mark: ReturnType<typeof useAnswerScroll>['mark']; question: DrillQuestion & { kind: 'takes' }; language: Language; shown: boolean; heard?: { text: string; right: boolean }; say: (text: string, speech: string) => void }) {
  const c = useTheme();
  const speech = LANGUAGES[language].speech;
  return (
    <View style={{ alignSelf: 'stretch', alignItems: 'center', gap: space.l }}>
      <Text accessibilityLanguage={speech} style={{ ...type.title, color: shown ? c.textSecondary : c.text, textAlign: 'center' }}>{question.entry}</Text>
      <Text style={{ ...type.subhead, color: c.textSecondary }}>{`Say it in ${LANGUAGES[language].name}`}</Text>
      <Text style={{ ...type.cardBack, color: c.text, textAlign: 'center' }}>{question.english}</Text>
      {shown ? (
        <View style={{ alignSelf: 'stretch', alignItems: 'center', gap: space.l }}>
          <View {...mark} style={{ alignSelf: 'stretch', height: 1, backgroundColor: c.textTertiary, opacity: 0.6 }} />
          {heard ? (
            <View style={{ alignItems: 'center', gap: space.xs }}>
              <Status tone={heard.right ? 'good' : 'bad'}>{heard.right ? 'Right.' : 'Not quite.'}</Status>
              <Text accessibilityLanguage={speech} style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{`Heard: ${heard.text || 'nothing'}`}</Text>
            </View>
          ) : null}
          <Text selectable accessibilityLanguage={speech} style={{ ...type.cardBack, color: c.text, textAlign: 'center' }}>
            {takesSegments(question.html).map((s, i) => <Text key={i} style={s.marked ? { color: c.accentInk } : undefined}>{s.text}</Text>)}
          </Text>
          <Tag text={`Takes ${question.takes}`} color={c.accentInk} fill={c.accentFill} />
          {speech ? <RoundPlay label="Play the answer" onPress={() => say(takesSegments(question.html).map((s) => s.text).join(''), speech)} /> : null}
        </View>
      ) : null}
    </View>
  );
}

/** A frame's sentence with the slot's word shaded, as the answer shows it. */
function FrameLine({ view, language, size }: { view: NonNullable<ReturnType<typeof frameView>>; language: Language; size: 'body' | 'headline' }) {
  const c = useTheme();
  const thaiSize = useThaiTextSize();
  const base = { ...type[size], color: c.text };
  // A lesson's examples are read, not glanced at: Thai takes the Thai text size setting there.
  const style = size === 'headline' ? atThaiSize(base, view.text, thaiSize) : base;
  return (
    <TapSentence language={language} english={view.english} style={style} segments={frameSegments(view)}>
      <Text selectable accessibilityLanguage={LANGUAGES[language].speech} style={style}>
        {view.before}<Text style={{ color: c.accentInk, backgroundColor: c.accentFill }}>{view.slot}</Text>{view.after}
      </Text>
    </TapSentence>
  );
}

/** A frame's sentence as TapSentence takes it, the slot's word marked. */
function frameSegments(view: NonNullable<ReturnType<typeof frameView>>) {
  return [{ text: view.before, marked: false }, { text: view.slot, marked: true }, { text: view.after, marked: false }];
}

/**
 * A grammar point's lesson on its card: what the point is for and how it's formed (the catalog's explanation, which is
 * in the app, so it reads offline), then a few sentences made from the point's own frames and the deck's words, each
 * with its sound and its English behind a tap.
 */
function GrammarLesson({ skill, say, romanShown, onAsk }: { skill: SkillDrillState; say: (text: string, speech: string) => void; /** Settings, Show romanization and translation. */ romanShown: boolean; onAsk?: () => void }) {
  const c = useTheme();
  const { drill } = skill;
  const glossing = useLessonGlossing(drill?.language);
  if (!drill || drill.step.group !== 'grammar') return null;
  const point = grammarPoint((drill.step as GrammarStep).point);
  return (
    <View style={{ alignSelf: 'stretch', gap: space.m }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {/* The lesson is drawn outside SwipeCard, so has no language pill: its tag names the language. */}
        <Tag text={`${skill.lesson === 'intro' && drill.lesson ? 'New ' : ''}${LANGUAGES[drill.language].name} grammar`} color={c.countNew} fill={c.countNewFill} icon={GROUP_ICONS.grammar} />
        {point?.jlpt ? <Tag text={`N${point.jlpt}`} color={c.textSecondary} fill={c.fill} /> : null}
      </View>
      <Text accessibilityRole="header" style={{ ...type.largeTitle, color: c.text }}>{drill.step.title}</Text>
      {point ? (
        <>
          <SectionTitle>How it works</SectionTitle>
          <GrammarExplanation language={drill.language} explanation={point.explanation} page={point.written ? undefined : point.id} glossing={glossing} />
        </>
      ) : null}
      <TableSection skill={skill} />
      <LessonExamples skill={skill} say={say} romanShown={romanShown} />
      {onAsk ? <TextButton label="Ask Claude about this" icon="sparkles" onPress={onAsk} style={{ alignSelf: 'flex-start' }} /> : null}
      {skill.lesson === 'again' ? <Button label="Back to your answers" onPress={skill.closeLesson} /> : null}
    </View>
  );
}

/** The verb group practiced last, on the lesson of a card that asks its tense. */
function TableSection({ skill }: { skill: SkillDrillState }) {
  const { drill } = skill;
  const lesson = drill?.lessons?.lesson;
  return lesson ? <VerbGroupSection language={drill.language} lesson={lesson} onPractice={() => drill.lessons?.open(lesson)} /> : null;
}

/** A lesson's examples: sentences made from the deck's words, each with its sound, and its romanization and English behind taps of its own. */
function LessonExamples({ skill, say, romanShown }: { skill: SkillDrillState; say: (text: string, speech: string) => void; /** Settings, Show romanization and translation. */ romanShown: boolean }) {
  const c = useTheme();
  const [translated, setTranslated] = useState<readonly number[]>([]);
  const [romanized, setRomanized] = useState<readonly number[]>([]);
  const { drill } = skill;
  if (!drill) return null;
  const speech = LANGUAGES[drill.language].speech;
  return (
    <>
      {skill.examples.length ? <SectionTitle>Examples</SectionTitle> : null}
      <View>
        {skill.examples.map((q, i) => {
          const view = frameView(drill.language, q, endingOf(drill.language));
          if (!view) return null;
          const shown = translated.includes(i);
          const read = romanShown || romanized.includes(i);
          return (
            <View key={i}>
              {i > 0 ? <View style={{ height: hairline, backgroundColor: c.border }} /> : null}
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.m, paddingVertical: space.l }}>
                <View><RoundPlay label={`Play ${view.text}`} onPress={() => say(view.text, speech)} /></View>
                <View style={{ flex: 1, gap: space.s }}>
                  <FrameLine view={view} language={drill.language} size="headline" />
                  {view.roman && read ? <Text selectable style={{ ...type.footnote, color: c.textSecondary }}>{`${view.roman.before}${view.roman.slot}${view.roman.after}`}</Text> : null}
                  {shown ? <Text selectable style={{ ...type.subhead, color: c.textSecondary }}>{view.english}</Text> : null}
                  {(view.roman && !read) || !shown ? (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
                      {view.roman && !read ? <TextButton small label="Show romanization" onPress={() => setRomanized([...romanized, i])} /> : null}
                      {shown ? null : <TextButton small label="Show translation" onPress={() => setTranslated([...translated, i])} />}
                    </View>
                  ) : null}
                </View>
              </View>
            </View>
          );
        })}
      </View>
    </>
  );
}

/**
 * A frame's lesson on its card: the pattern with its slot left blank and what it means, what to know about it when its pattern
 * has a `lesson` written, then examples made from the deck's words. Shown while the card is new, and again from the card's menu.
 */
function FrameLesson({ skill, say, romanShown }: { skill: SkillDrillState; say: (text: string, speech: string) => void; /** Settings, Show romanization and translation, for the examples. */ romanShown: boolean }) {
  const c = useTheme();
  // The pattern's own romanization, opened by the button under it. Each example has its own.
  const headShown = useRomanShown();
  const { drill } = skill;
  const glossing = useLessonGlossing(drill?.language);
  if (!drill || drill.step.group !== 'frames') return null;
  const head = frameLessonHead(drill.language, (drill.step as FramesStep).frame);
  if (!head) return null;
  const speech = LANGUAGES[drill.language].speech;
  const blank = <Text style={{ color: c.accentInk, backgroundColor: c.accentFill }}>{' ___ '}</Text>;
  return (
    <View style={{ alignSelf: 'stretch', gap: space.m }}>
      <View style={{ alignSelf: 'center', alignItems: 'center', gap: space.s }}>
        {/* The lesson is drawn outside SwipeCard, so has no language pill: its tag names the language. */}
        <Tag text={`${skill.lesson === 'intro' && drill.lesson ? 'New ' : ''}${LANGUAGES[drill.language].name} frame`} color={c.countNew} fill={c.countNewFill} icon={GROUP_ICONS.frames} />
        <Text accessibilityRole="header" accessibilityLanguage={speech} style={{ ...type.title, color: c.text, textAlign: 'center' }}>{head.before}{blank}{head.after}</Text>
        {head.roman && headShown ? <Text style={{ ...type.callout, color: c.textSecondary, textAlign: 'center' }}>{head.roman.before}{blank}{head.roman.after}</Text> : null}
        {head.roman ? <RomanizationButton /> : null}
        <Text style={{ ...type.callout, color: c.textSecondary, textAlign: 'center' }}>{head.english}</Text>
      </View>
      {head.lesson ? <GrammarExplanation language={drill.language} explanation={head.lesson} glossing={glossing} /> : null}
      <TableSection skill={skill} />
      <LessonExamples skill={skill} say={say} romanShown={romanShown} />
    </View>
  );
}

/** A grammar card's sentences once they're all marked, each with how it went. */
function AskedSentences({ skill }: { skill: SkillDrillState }) {
  const c = useTheme();
  const { drill } = skill;
  if (!drill) return null;
  return (
    <View style={{ alignSelf: 'stretch', gap: space.s }}>
      {skill.asked.map(({ question, right }, i) => {
        const view = question.kind === 'frame' ? frameView(drill.language, question, endingOf(drill.language)) : undefined;
        if (!view) return null;
        return (
          <View key={i} style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.s }}>
            <View style={{ flex: 1 }}><FrameLine view={view} language={drill.language} size="body" /></View>
            <Text style={{ ...type.footnote, fontWeight: '600', color: right ? c.goodInk : c.danger }}>{right ? 'Got it' : 'Missed it'}</Text>
          </View>
        );
      })}
    </View>
  );
}

/** A sentence frame's answer: the language's own sentence with the fixed words plain and the slot's word marked, the same romanized below it, and the other ways to say it, each with its sound. */
function FrameAnswer({ question, language, heard, say, play }: { question: DrillQuestion; language: Language; heard?: { text: string; right: boolean }; say: (text: string, speech: string) => void; play: React.ReactNode }) {
  const c = useTheme();
  const romanShown = useRomanShown();
  if (question.kind !== 'frame') return null;
  const view = frameView(language, question, endingOf(language));
  if (!view) return null;
  const speech = LANGUAGES[language].speech;
  return (
    <View style={{ alignSelf: 'stretch', gap: space.m, alignItems: 'center' }}>
      <View style={{ height: 1, alignSelf: 'stretch', backgroundColor: c.textTertiary, opacity: 0.6 }} />
      {heard ? (
        <View style={{ alignItems: 'center', gap: space.xs }}>
          <Status tone={heard.right ? 'good' : 'bad'}>{heard.right ? 'Right.' : 'Not quite.'}</Status>
          <Text accessibilityLanguage={speech} style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{`Heard: ${heard.text || 'nothing'}`}</Text>
        </View>
      ) : null}
      <TapSentence language={language} english={view.english} style={{ ...type.largeTitle, fontSize: 34, color: c.text }} center segments={frameSegments(view)}>
        <Text selectable accessibilityLanguage={speech} maxFontSizeMultiplier={1.5} style={{ ...type.largeTitle, fontSize: 34, color: c.text, textAlign: 'center' }}>
          {view.before}<Text style={{ color: c.accentInk, backgroundColor: c.accentFill }}>{view.slot}</Text>{view.after}
        </Text>
      </TapSentence>
      {view.roman && romanShown ? (
        <Text selectable style={{ ...type.body, color: c.textSecondary, textAlign: 'center' }}>
          {view.roman.before}<Text style={{ color: c.accentInk, fontWeight: '700' }}>{view.roman.slot}</Text>{view.roman.after}
        </Text>
      ) : null}
      {view.infinitive ? (
        <Text selectable accessibilityLanguage={speech} style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{`Infinitive: ${view.infinitive}`}</Text>
      ) : null}
      <AnswerButtons play={play} romanized={!!view.roman} />
      <AlsoSaid language={language} phrases={view.also} say={say} />
    </View>
  );
}

/** Which word fits' question on the card: the sentence with its gap, and once a word is picked, the verdict, the sentence filled in and the rule. The words to pick from sit under it, in the card, where the eye already is. */
function ContrastFace({ skill, autoSay }: { skill: SkillDrillState; autoSay: (text: string, speech: string) => void }) {
  const q = skill.question;
  if (q?.kind !== 'contrast') return null;
  const found = contrastOf(q);
  const shown = found && showSentence(found.set, q.index, found.language);
  if (!shown) return null;
  const answered = skill.picked !== undefined;
  const speech = LANGUAGES[found.language].speech;
  const answer = found.set.sentences[q.index].answer;
  return (
    <View style={{ alignSelf: 'stretch', gap: space.xl }}>
      <ContrastSentenceView language={found.language} shown={shown} answered={answered} verdict={answered ? <ContrastVerdict right={skill.picked === answer} answer={shown.answer.word} /> : undefined} missed={answered && skill.picked !== answer ? found.set.words[skill.picked!] : undefined} />
      <ContrastChoices
        set={found.set}
        language={found.language}
        answer={answer}
        picked={skill.picked}
        onPick={(i) => {
          if (i === answer) haptic.right(); else haptic.wrong();
          skill.pick(i);
          autoSay(shown.filled, speech);
        }}
      />
    </View>
  );
}

/** The `word-forms` sheet's params for a typed form that wasn't right, or undefined: an article or adjective phrase, or no table. */
function missedForms(drill: Drill | undefined, live: { question: DrillQuestion; typed?: { given: string; verdict: Verdict } } | undefined) {
  const q = live?.question;
  if (!drill || !live?.typed || live.typed.verdict === 'right' || q?.kind !== 'tense' || q.prompt) return undefined;
  const note = drill.verbs?.find((v) => v.noteId === q.noteId)?.note;
  const typed = live.typed.verdict === 'wrong' ? tenseGiven(live.typed.given, q) : undefined;
  if (!note || !wordFormTable(note, drill.language, q.key, typed)) return undefined;
  return { noteId: q.noteId, language: drill.language, key: q.key, ...(typed ? { typed } : {}) };
}

/**
 * A tense question's sentence (the note's example with the form taken out, filled in once answered) and, once the typed
 * answer is checked, what it was: right, almost or not quite (the form it was instead), each with Mark correct.
 */
function TenseFace({ skill, mark }: { skill: SkillDrillState; /** Scrolls the result into view, in the room the keyboard leaves. */ mark: ReturnType<typeof useAnswerScroll>['mark'] }) {
  const c = useTheme();
  const router = useRouter();
  const q = skill.question;
  if (q?.kind !== 'tense' || !skill.drill) return null;
  const speech = LANGUAGES[skill.drill.language].speech;
  const band = questionBand(skill.drill.language, q);
  const ink = band ? c.formInks[band.hue] : undefined;
  const typed = skill.typed;
  const reading = answerReading(q.answers);
  // A typed miss, or one marked correct, is drawn against the answer (`AnswerCompare`).
  const compared = typed && typed.verdict !== 'right' && !typed.fixed ? compareTense(typed.given, q, speech) : undefined;
  const others = compared ? compared.also : otherAnswers(q.answers);
  const { forms } = skill;
  // An ending of another verb group ("barrimos" for barremos), or of another kind of adjective: said under the two compared.
  const { language, step, verbs = [] } = skill.drill;
  const wrong = typed?.verdict === 'wrong' && !skill.typedForm ? typed.given : undefined;
  const verb = q.prompt ? undefined : verbs.find((v) => v.noteId === q.noteId);
  const mixedUp = wrong === undefined ? undefined : step.group === 'articles' ? adjectiveMiss(language, verbs, q, wrong) : verb && groupMiss(language, verb, q.key, q.answers[0], wrong);
  // A miss's buttons: Show forms, where there's a table, beside Mark correct.
  const missButtons = (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s, marginTop: space.xs }}>
      {forms ? <Button label="Show forms" variant="tinted" size="small" onPress={() => { haptic.select(); router.push({ pathname: '/word-forms', params: forms }); }} style={{ flexGrow: 1 }} /> : null}
      <Button label="Mark correct" variant="tinted" size="small" onPress={() => { haptic.select(); skill.markCorrect(true); }} style={{ flexGrow: 1 }} />
    </View>
  );
  return (
    <View style={{ alignSelf: 'stretch', gap: space.m }}>
      {q.sentence ? (
        <View style={{ gap: space.xs }}>
          {typed ? (
            <TapSentence language={skill.drill.language} english={q.sentence.translation ?? ''} style={{ ...type.title, fontWeight: '400', color: c.text }} markStyle={{ fontWeight: '700', color: c.text }} center segments={[{ text: q.sentence.before, marked: false }, { text: q.answers[0], marked: true }, { text: q.sentence.after, marked: false }]}>
              <Text selectable accessibilityLanguage={speech} style={{ ...type.title, fontWeight: '400', color: c.text, textAlign: 'center' }}>
                {q.sentence.before}<Text style={{ fontWeight: '700' }}>{q.answers[0]}</Text>{q.sentence.after}
              </Text>
            </TapSentence>
          ) : (
            <Text selectable accessibilityLanguage={speech} style={{ ...type.title, fontWeight: '400', color: c.text, textAlign: 'center' }}>
              {q.sentence.before}{leadInAnswer(q)}<Text style={{ fontWeight: '700', color: ink ?? c.textTertiary }}>___</Text>{q.sentence.after}
            </Text>
          )}
          {q.sentence.translation ? <Text selectable style={{ ...type.reading, color: c.textBody, textAlign: 'center' }}>{q.sentence.translation}</Text> : null}
        </View>
      ) : null}
      {typed ? (
        // On the review card, which is the same color as a Card, so the result takes the quieter fill and a visible edge to read as its own block.
        <View {...mark}>
        <Card style={{ gap: space.xs, backgroundColor: c.fill, borderColor: c.raisedEdge, ...((typed.verdict === 'right' || typed.counted) && c.cards ? { backgroundColor: c.cards.rightFace, borderColor: c.cards.rightEdge } : null) }}>
          {typed.verdict === 'right' ? (
            <>
              <Status tone="good">Right.</Status>
              <AnswerWord word={q.answers[0]} reading={reading} speech={speech} />
            </>
          ) : typed.counted ? (
            <>
              <Status tone="good">Marked correct</Status>
              {compared ? <AnswerCompare compared={compared} speech={speech} /> : null}
              <Button label="Undo" variant="tinted" size="small" onPress={() => { haptic.select(); skill.markCorrect(false); }} style={{ marginTop: space.xs }} />
            </>
          ) : typed.fixed ? (
            <>
              <Status tone="warn">{reading ? 'Right on the second try' : `Right on the second try: ${q.answers[0]}`}</Status>
              {reading ? <AnswerWord word={q.answers[0]} reading={reading} speech={speech} /> : null}
              <Help>{FIXED_NOTE}</Help>
              {missButtons}
            </>
          ) : (
            <>
              <Status tone={typed.verdict === 'almost' ? 'warn' : 'bad'}>{typed.verdict === 'almost' ? 'Almost' : 'Not quite'}</Status>
              {compared ? <AnswerCompare compared={compared} speech={speech} /> : null}
              {typed.verdict === 'almost' ? <Help>Only an accent or a mark differs, and that can make it a different form.</Help> : null}
              {mixedUp ? <Help>{wholeEndings(mixedUp)}</Help> : null}
              {typed.verdict === 'wrong' && q.takes ? <Help>{skill.typedForm ? `${q.takes} You had the ${skill.typedForm}.` : q.takes}</Help> : typed.verdict === 'wrong' && skill.typedForm ? <Help>{`${typed.given} is ${skill.typedForm}.`}</Help> : null}
              {typed.verdict === 'wrong' && q.irregular && skill.drill.newVerbCard?.(q.noteId) ? <Help>{`${q.entry} gets a card of its own, so its irregular forms come back on their own schedule.`}</Help> : null}
              {missButtons}
            </>
          )}
          {typed.verdict !== 'right' && !typed.counted && others.length ? <Help>{`Also right: ${others.join(', ')}`}</Help> : null}
        </Card>
        </View>
      ) : null}
    </View>
  );
}

/** A form missed in a tense card, with the answer and what was typed, on the card's back once the drill is done. */
function MissedForm({ language, question, given }: { language: Language; question: DrillQuestion; given: string }) {
  const c = useTheme();
  if (question.kind !== 'tense') return null;
  const speech = LANGUAGES[language].speech;
  return (
    <View style={{ alignSelf: 'stretch', gap: space.xs, backgroundColor: c.dangerFill, borderRadius: radius.m, ...smooth, paddingHorizontal: space.m, paddingVertical: space.s }}>
      <Text selectable style={{ ...type.body, color: c.text }}>{questionText(question, language)}</Text>
      <AnswerCompare compared={compareTense(given, question, speech)} speech={speech} />
    </View>
  );
}

/** A sentence missed in this drill, filled in, on the card's back once the drill is done. */
function MissedSentence({ question }: { question: DrillQuestion }) {
  const c = useTheme();
  if (question.kind !== 'contrast') return null;
  const found = contrastOf(question);
  const shown = found && showSentence(found.set, question.index, found.language);
  if (!shown) return null;
  return (
    <View style={{ alignSelf: 'stretch', gap: space.xs, backgroundColor: c.dangerFill, borderRadius: radius.m, ...smooth, paddingHorizontal: space.m, paddingVertical: space.s }}>
      <TapSentence language={found.language} english={shown.english} style={{ ...type.body, color: c.text }} markStyle={{ fontWeight: '700' }} segments={[{ text: shown.before, marked: false }, { text: shown.fill, marked: true }, { text: shown.after, marked: false }]}>
        <Text selectable accessibilityLanguage={LANGUAGES[found.language].speech} style={{ ...type.body, color: c.text }}>{shown.before}<Text style={{ fontWeight: '700' }}>{shown.fill}</Text>{shown.after}</Text>
      </TapSentence>
      <Text selectable style={{ ...type.footnote, color: c.textSecondary }}>{shown.english}</Text>
    </View>
  );
}

/** The footer while the drill runs. */
export function SkillDrillFooter(props: Parameters<typeof LanguageFooter>[0]) {
  return props.skill.ear ? <EarFooter skill={props.skill} onFinished={props.onFinished} /> : <LanguageFooter {...props} />;
}

/** The button that starts the questions, after a lesson or a sort. */
const practiceLabel = (sentences: number): string => `Practice ${sentences} ${sentences === 1 ? 'sentence' : 'sentences'}`;

/** A language's drill: Show answer, then Missed it and Got it, filled like Review's Again and Good. */
function LanguageFooter({ skill, hearing, talk, picture, onFinished, onBury, autoSay, keyboardUp }: { skill: SkillDrillState; hearing: SkillHearing; talk: SkillTalk; picture: SkillPicture; onFinished: () => void; /** Buries the card until tomorrow, for a round whose words can't be played, or a card with nothing to ask yet. */ onBury: () => void; /** Every sound from the footer comes with showing something, so follows "Play audio on its own". */ autoSay: (text: string, speech: string) => void; /** The keyboard is up (Review's own reading of it), so a typed footer shrinks in the same layout pass as the card. */ keyboardUp: boolean }) {
  const { drill, question } = skill;
  const speech = drill ? LANGUAGES[drill.language].speech : undefined;
  const answer = drill && question ? drillAnswer(question, drill.language, endingOf(drill.language)) : undefined;
  // Answer by speaking (Settings, Speaking): what's heard is checked against every way of saying it, and the answer shown.
  const spoken = useSpokenAnswer(answerSpeech(speech), {
    expected: answer ? [answer.everyday.text, ...answer.also.map((p) => p.text)] : undefined,
    // The answer is said as it shows, as for Show answer.
    onHeard: (text, final) => {
      if (!final) return;
      skill.heardAnswer(text);
      if (answer && speech) autoSay(voiced(answer.everyday), speech);
    },
  });
  // The card can be tapped to show the answer, which ends any listening the mic button started.
  useEffect(() => { if (skill.shown) spoken.cancel(); }, [skill.shown]); // eslint-disable-line react-hooks/exhaustive-deps
  if (skill.unasked) return <TalkMissingFooter onBury={onBury} />;
  if (!drill) return null;
  if (skill.lesson) {
    const waited = skill.waiting ? skill.groupLesson : undefined;
    if (waited) return (
      <View style={{ gap: space.m }}>
        <Button label="Practice the forms" onPress={() => { haptic.select(); drill.lessons?.open(waited, skill.lessonCard); }} />
        <Button variant="secondary" label="Not now" onPress={() => { haptic.select(); skill.putOff(); }} />
      </View>
    );
    if (skill.lesson === 'own') return <Button label={`Practice ${skill.total} ${question?.kind === 'frame' ? 'sentence' : 'form'}${skill.total === 1 ? '' : 's'}`} onPress={() => { haptic.select(); skill.startPractice(); }} />;
    if (skill.groupLesson) return <Button label="Continue" onPress={() => { haptic.select(); skill.startPractice(); }} />;
    // A frame's lesson ends with Got it before the card, or Back to the card when it was opened from the menu.
    if (drill.step.group === 'frames') return <Button label={skill.lesson === 'again' ? 'Back to the card' : 'Got it'} onPress={() => { haptic.select(); if (skill.lesson === 'again') skill.closeLesson(); else skill.startPractice(); }} />;
    if (drill.step.group === 'contrast') return <Button label={`Sort ${SORT_SIZE} meanings`} onPress={() => { haptic.select(); skill.startPractice(); }} />;
    return <Button label={practiceLabel(skill.total)} onPress={() => { haptic.select(); skill.startPractice(); }} />;
  }
  if (!question) return null;
  if (skill.sort) return <SortFooter sort={skill.sort} next={skill.sort.slot === 'before' ? practiceLabel(skill.total) : 'Next'} onNext={() => { haptic.select(); if (skill.endSort()) onFinished(); }} />;
  if (question.kind === 'contrast') {
    const found = contrastOf(question);
    if (!found) return null;
    return (
      <View style={{ flexDirection: 'row', gap: space.s }}>
        {skill.shown ? <Button label="Next" style={{ flex: 1 }} onPress={() => { haptic.select(); if (skill.mark(!!skill.checked)) onFinished(); }} /> : null}
      </View>
    );
  }
  if (question.kind === 'spell') return <SpentBox spent={skill.shown}><SpellingFooter word={question} copy={!!drill.spell?.copy} language={drill.language} onHint={skill.giveHint} onCheck={skill.check} /></SpentBox>;
  if (question.kind === 'tense') return <TenseFooter skill={skill} onFinished={onFinished} keyboardUp={keyboardUp} />;
  if (question.kind === 'heard') return <HeardFooter skill={skill} onFinished={onFinished} say={autoSay} />;
  if (question.kind === 'sound') return <SoundFooter skill={skill} hearing={hearing} onFinished={onFinished} onBury={onBury} />;
  // One that's said or typed is marked as any other question, by the two buttons at the end.
  if (question.kind === 'picture' && !(skill.shown && isSaid(question))) return <PictureFooter key={picture.face} skill={skill} picture={picture} spoken={spoken} onFinished={onFinished} sayAnswer={() => { if (answer && speech) autoSay(voiced(answer.everyday), speech); }} />;
  if (question.kind === 'listening') return <ListeningFooter talk={talk} />;
  if (question.kind === 'replying') return <ReplyingFooter key={talk.key} skill={skill} talk={talk} />;
  if (question.kind === 'order') return <OrderFooter skill={skill} say={autoSay} />;
  if (!skill.shown) {
    return (
      <View style={{ gap: space.s }}>
        <View style={{ flexDirection: 'row', gap: space.s }}>
          <SpeakButton spoken={spoken} label="Say the answer" />
          <Button
            label="Show answer"
            style={{ flex: 1 }}
            onPress={() => {
              spoken.cancel();
              skill.show();
              if (answer && speech) autoSay(voiced(answer.everyday), speech);
            }}
          />
        </View>
        <ListeningNote spoken={spoken} language={LANGUAGES[drill.language].name} />
      </View>
    );
  }
  // After a spoken answer, the mark it suggests is outlined and the other quieter, as Review's suggested rating is.
  const hint = skill.heard ? skill.heard.right : undefined;
  const mark = (right: boolean) => {
    haptic.select();
    if (skill.mark(right)) onFinished();
  };
  return (
    <View style={{ flexDirection: 'row', gap: space.s }}>
      {([{ right: false, kind: 'again', label: 'Missed it' }, { right: true, kind: 'good', label: 'Got it' }] as const).map((b) => (
        <AnswerButton key={b.kind} kind={b.kind} label={b.label} suggested={hint === b.right} quieter={hint !== undefined && hint !== b.right} onPress={() => mark(b.right)} />
      ))}
    </View>
  );
}

/** A tense card's footer: the answer typed and checked, then Next (See how you did on the last question). */
function TenseFooter({ skill, onFinished, keyboardUp }: { skill: SkillDrillState; onFinished: () => void; keyboardUp: boolean }) {
  const [text, setText] = useState('');
  const input = useRef<TextInputInstance>(null);
  // With the keyboard up the field is all the footer holds until it's checked: the keyboard's return key checks, and the card keeps the room (Review's `typingUp`).
  // `keyboardUp` comes from Review's own listener, not a second one here: two listeners rendered separately, so the layout
  // animation Review starts for the card covered only one of them and the footer's label and button vanished in a jump of their own.
  const { drill, question } = skill;
  // A new question starts with an empty field, focused again if a tap on the card had put the keyboard away.
  const retry = useSecondTry();
  useEffect(() => { setText(''); retry.clear(); input.current?.focus(); }, [question]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!drill || question?.kind !== 'tense') return null;
  const speech = LANGUAGES[drill.language].speech;
  const check = (sent = text, show = false) => {
    if (!sent.trim()) return;
    const verdict = checkTense(sent, question);
    if (!show && retry.hold(sent, tenseNudge(sent, question, verdict, drill.language))) return;
    if (settle(retry.tried, sent, verdict).verdict === 'right') haptic.right(); else haptic.wrong();
    skill.check(sent, retry.tried);
  };
  const last = skill.results.length + 1 >= skill.total;
  const next = () => {
    haptic.select();
    setText('');
    // Here too, or the last question's second-try note shows for a frame over the next one.
    retry.clear();
    // Marked correct counts in the score too, not only in the rating outlined.
    if (skill.mark(skill.checked ?? true)) onFinished();
  };
  // After the last question's answer the box is out of sight, not gone: Review hands the keyboard on from it.
  const ended = skill.shown && last;
  const typed = skill.shown ? skill.typed : undefined;
  const row = (
    <DrillAnswerRow
      input={input}
      label="Your answer"
      placeholder="Type the answer"
      compact={keyboardUp}
      value={typed && !typed.fixed ? typed.given : text}
      onChangeText={setText}
      verdict={!typed ? undefined : typed.counted || typed.verdict === 'right' ? 'good' : typed.fixed || typed.verdict === 'almost' ? 'near' : 'bad'}
      warn={!typed && !!retry.tried}
      marking={!typed && retry.tried?.nudge === 'mark'}
      keyboardLanguage={speech}
      onSubmit={skill.shown ? next : () => check()}
      button={skill.shown ? { label: 'Next', onPress: next } : keyboardUp ? undefined : { label: 'Check', onPress: () => check(), disabled: !text.trim() || text.trim() === retry.tried?.given }}
    />
  );
  return (
    <View style={{ gap: ended ? 0 : space.s }}>
      <SpentBox spent={ended}>{row}</SpentBox>
      {ended ? <View style={{ flexDirection: 'row' }}><Button label="See how you did" style={{ flex: 1 }} onPress={next} /></View> : null}
      {!skill.shown && retry.tried ? <RetryNote tried={retry.tried} language={speech} onShow={() => check(retry.tried!.given, true)} /> : null}
    </View>
  );
}
