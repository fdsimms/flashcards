import { SPELL_CARDS_A_DAY, SPELL_LANGUAGES, type SpellingWord } from './spellingCards';
import { genderOf, leadingArticle } from '../core/gender';
import { regularPlural } from '../core/plural';
import { aspectOfTags } from '../core/aspectTags';
import type { Language } from '../reader/api';
import type { Particle } from '../reader/lessons';
import { SHOW_MEANING, speechLangFor, thaiCountingWords } from '../core/cards';
import { THAI_COUNTING_WORDS } from '../core/thaiCounting';
import { studyDayStart } from '../core/day';
import { cardReading } from '../core/readings';
import { isInDeck } from '../core/deckTree';
import { atOnce } from '../core/slices';
import { answersOf, headword } from '../core/forms';
import { grammarPoint } from '../core/grammar';
import { htmlToText } from '../core/html';
import { saidBy } from '../core/speaker';
import { DRILL_MAX_INTERVAL_DAYS, FORMS_MAX_INTERVAL_DAYS, GRAMMAR_STEP_PREFIX, NUMBERS_EAR_STEP, PICTURE_STEP_PREFIX, setAsideOf, SKILL_ASK_CLASS, SKILL_DRILL_TAG, SKILL_TAG, SPELL_CARD_TAG, SKILL_UNCHECKED_TAG, SKILLS_SUBDECK, type SetAside } from '../core/skillTag';
import { fitsSentences, isSettled } from '../core/progress';
import type { Card, Note, RenderedCard, RenderedSide } from '../core/types';
import { LANGUAGE_ORDER, LANGUAGES } from '../reader/languages';
import { courseFramePosition, courseUnitOf, TALK_KINDS, unitsStarted, unitTitleOf, type TalkKind } from './courses';
import type { NumberQuestion, NumberSaying } from './number';
import type { Phrase } from './phrase';
import { pickOther } from './random';
import { sayTimeSentence, TIME_SENTENCE_ENGLISH, type TimeUse } from './timeSentence';
import { clockText, randomTime, type ClockTime, type MinuteStep, type TimeSaying } from './time';
import { CASE_LANGUAGES, caseName, caseRule, governorId } from './cases';
import { randomDate, weekdayOf, type CalendarDate, type DateParts, type DateScope } from './date';
import { CURRENCIES, randomAmount, type MoneyMax } from './money';
import { CLASS_COLORS, CLASS_NAMES, CONSONANTS, VOWELS, vowelSteps, vowelSyllable } from './thai/letters';
import { askName, askSound, letterCardOrder, namePrompt, questionLetter, startSound, type LetterQuestion } from './thai/letterQuiz';
import { drawUnseen } from './drillSeen';
import { RELATIONS } from './pictureCard/cast';
import { PICTURE_QUESTIONS, pictureKey, pictureSaid, pictureText, type PictureQuestion } from './pictureCard/deal';
import { SCENE_LANGUAGES } from './pictureCard/sentences';
import { cardSets, cardTips, drawPair, HEARING_CARDS, HEARING_QUESTIONS, hearingRound, soundKey, type SoundQuestion } from './hearingCards';
import type { EarDrillStep } from './earTraining/cards';
import { answerInKey, EAR_QUESTIONS, earRound, type EarTrainingQuestion } from './earTraining/questions';
import { MONTHS as THAI_MONTHS, WEEKDAYS as THAI_WEEKDAYS } from './thai/date';
import { WEEKDAYS as JA_WEEKDAYS } from './japanese/date';
import { MONTH_WORDS, moreWords, stepNeeds, stillNeeded, WEEKDAY_WORDS, wordDrafts, type KnownWords, type SkillWordDraft } from './skillWords';
import { waitsForWords } from './oddPairs';
import { countEnding, knownCountNouns, nounGloss, type CountQuestion } from './counting';
import { COUNTING, CURRENCY_OF, DATE_SAYERS, MONEY_SAYERS, NUMBER_SAYERS, TIME_SAYERS } from './tools';
import { englishNounOf } from './englishNouns';
import { CATEGORY_LABELS, ENGLISH_SLOT, GAP, englishOverride, isTransitive, oddFrames, lacksEnglishNoun, FRAME_CATEGORIES, FRAME_PATTERNS, FRAME_THEMES, FRAMES_STEP_PREFIX, KEEP_FILLERS, MIN_FILLERS, onFramesChanged, speakerForms, givenPattern, FRAMES, PLURAL_FORM, withDerivedForms, formsAsked, linesFor, categoriesOf, drawFrameQuestion, fillersFor, frameQuestionKey, frameSaying, frameView, framesIn, joinedRoman, type FrameCategory, type FrameFiller, type FrameQuestion, type FrameThemeId } from './frames';
import { SLOT_MARK } from './userFrames';
import { isTalkStep, TALK_CARDS, talkKey, type TalkQuestion } from './unitTalk';
import { TAKES_CARD_TAG, takesKey, takesSegments, type TakesQuestion } from './takesCards';
import { GRAMMAR_QUESTIONS, drawPointQuestion, framePoint, framesOfPoint, pointFrames, pointMissing, sentenceCount } from './grammarCards';
import { TENSE_LADDERS, TENSE_QUESTIONS, VERB_QUESTIONS, TENSE_STEP_PREFIX, tenseMissing, tenseSelfCheck, tenseStepId, tenseTitle, tenseVerbs, type TenseQuestion, type TenseVerb } from './tenseCards';
import { ADJECTIVE_RUNGS, adjectiveMissing } from './adjectiveDrills';
import { cantStart, lessonStepId, neededPoints, pointInLine } from './lessonFirst';
import { formLabel } from './personLabels';
import { tenseLine } from './tenseCue';
import { CASE_LADDERS, CASE_STEP_PREFIX, caseMissing, caseSelfCheck, caseStepId, caseTitle } from './caseCards';
import { ASPECT_LANGUAGES, aspectMissing, aspectOwnId } from './aspectExamples';
import { IMPERFECTIVE_RULE, PERFECTIVE_RULE } from './contrastBuild';
import { CONTRAST_SETS, CONTRAST_STEP_PREFIX, GAP_SHOWN, contrastKey, contrastOf, contrastSet, contrastTitle, drawSentence, showSentence, type ContrastQuestion } from './contrasts';

/**
 * Skill cards' drills: a skill with endless questions (any time, any number) as a ladder of steps,
 * each of which becomes one card in the collection. When the card comes up, its drill asks a few
 * questions drawn from the step (here), and the rating the learner taps for the card schedules the
 * skill. Nothing here rates, schedules or writes a card: `suggestedRating` only says which button to
 * outline (src/ui/SkillDrill.tsx), and the learner's tap is what reaches FSRS.
 */

export type DrillGroup = 'time' | 'numbers' | 'dates' | 'money' | 'counting' | 'contrast' | 'frames' | 'grammar' | 'tenses' | 'verbs' | 'declension' | 'nouns' | 'articles' | 'order' | 'hearing' | 'picture' | 'takes' | 'spelling' | 'ear' | 'listening' | 'replying';

export interface DrillStep {
  /** Stable across versions: it's written into the card (`SkillId`) and read back to find the drill. */
  id: string;
  group: DrillGroup;
  title: string;
  /** The step before, which settles first: this one is added suspended and released after it. */
  after?: string;
  /**
   * Asks everything every earlier step of its ladder asks (any minute takes in the hour and the quarters;
   * a date with the weekday is the day and month with one more word), so once it has settled the earlier
   * ones are set aside (`coverable`) and a week's practice is one card, not the whole ladder.
   */
  coversEarlier?: true;
  /** What Anki on the computer shows, where there's no drill: something to do without the app, then rate. */
  selfCheck: string;
}

/** `sentence`: the time is asked inside a sentence (It's 06:00, The movie starts at 06:00), alternating, at any minute. */
interface TimeStep extends DrillStep { group: 'time'; minutes: 'hours' | 'quarters' | MinuteStep; sentence?: true }
/** `ear` is the step that plays the number: it is heard and typed as digits, not shown and said (`drawQuestion` makes a `heard` question). */
interface NumberStep extends DrillStep { group: 'numbers'; min: number; max: number; ear?: true }
/** A list said in order from memory: its months or its weekdays. */
interface OrderStep extends DrillStep { group: 'order'; list: OrderList }
interface DateStep extends DrillStep { group: 'dates'; parts: DateParts }
interface MoneyStep extends DrillStep { group: 'money'; max: MoneyMax }
/** `ending` is which numbers the step draws: one noun form each, or any number to 100 (the last digits then decide the form). */
interface CountStep extends DrillStep { group: 'counting'; ending: 'one' | 'few' | 'many' | 'any' }
/**
 * One set of Which word fits (contrasts.ts): its own language, and a card of its own, waiting for the set's words. `own` is
 * aspect in the learner's own examples (aspectExamples.ts), whose sentences come from the deck's verbs, not a set.
 */
export interface ContrastStep extends DrillStep { group: 'contrast'; language: Language; set: string; own?: true }
/** One frame (frames.ts) in one language, and a card of its own: its slot takes the learner's words of the frame's categories. */
export interface FramesStep extends DrillStep { group: 'frames'; language: Language; frame: string; theme: FrameThemeId }

/**
 * One grammar point (grammarCards.ts) in one language, and a card of its own: it asks the point's frames, and its first
 * showing is the point's lesson. Points start in the order they're learned, each once the ones before it have settled.
 * `forms`: one of its sentences changes the word's form (`FramePattern.form`: a past tense, a case), so knowing the
 * pattern isn't knowing every word in it, and the card is never put off more than a month (`drillMaxDays`).
 */
export interface GrammarStep extends DrillStep { group: 'grammar'; language: Language; point: string; forms?: true }

/** One sound of a language to tell apart by ear (hearingCards.ts), and a card of its own: words played, not shown. */
export interface HearingStep extends DrillStep { group: 'hearing'; language: Language; sound: string }

/** Where things are in a picture of the learner's words (pictureCard/deal.ts), and a card of its own in each language with the sentences for it. */
export interface PictureStep extends DrillStep { group: 'picture'; language: Language }

/** One course unit's Listening or Replying card (unitTalk.ts): a conversation to follow, or a line to answer. */
export interface TalkStep extends DrillStep { group: TalkKind; language: Language; unit: string }

export const TIME_STEPS: TimeStep[] = [
  { id: 'time-hours', group: 'time', title: "O'clock and half past", minutes: 'hours', selfCheck: 'Say three times aloud: one on the hour, one at half past, one in the evening.' },
  { id: 'time-quarters', group: 'time', title: 'Quarter past and to', minutes: 'quarters', after: 'time-hours', selfCheck: 'Say three times aloud at a quarter past or a quarter to the hour, morning and afternoon.' },
  { id: 'time-five', coversEarlier: true, group: 'time', title: 'Five-minute steps', minutes: 5, after: 'time-quarters', selfCheck: 'Say three times aloud on five-minute steps, such as 10:25 or 16:50.' },
  { id: 'time-any', coversEarlier: true, group: 'time', title: 'Any minute', minutes: 1, after: 'time-five', selfCheck: 'Say three times aloud at any minute, such as 07:13 or 21:48.' },
  { id: 'time-sentence', group: 'time', title: 'In a sentence', minutes: 1, sentence: true, after: 'time-any', selfCheck: 'Say aloud "It\'s 07:13" and "The movie starts at 21:48", one of each.' },
];

export const NUMBER_STEPS: NumberStep[] = [
  { id: 'numbers-10', group: 'numbers', title: '1 to 10', min: 1, max: 10, selfCheck: 'Count from 1 to 10 aloud, then say 3, 7 and 9 on their own.' },
  { id: 'numbers-99', group: 'numbers', title: '11 to 99', min: 11, max: 99, after: 'numbers-10', selfCheck: 'Say three numbers between 11 and 99 aloud, such as 17, 40 and 85.' },
  { id: 'numbers-999', group: 'numbers', title: 'Hundreds', min: 100, max: 999, after: 'numbers-99', selfCheck: 'Say three numbers between 100 and 999 aloud, such as 105, 360 and 999.' },
  { id: 'numbers-big', group: 'numbers', title: 'Thousands and up', min: 1000, max: 999_999, after: 'numbers-999', selfCheck: 'Say three numbers in the thousands aloud, such as 2,400, 15,031 and 680,000.' },
  { id: NUMBERS_EAR_STEP, ear: true, group: 'numbers', title: 'Hearing numbers', min: 1, max: 99, after: 'numbers-99', selfCheck: 'Have someone say three numbers up to 99, or play them in Practice, Numbers, Listen, and write each one down.' },
];

export type OrderList = 'months' | 'weekdays';

/** The languages whose week is said from Sunday, as their calendars print it (the word tables start every week on Sunday). */
const SUNDAY_FIRST: readonly Language[] = ['th', 'ja'];

/** Where an order card's list is said from in `language` (the weekday it starts on, as its calendar does): `rotate` moves a Sunday-first table to it. */
const weekStart = (language: Language) => (SUNDAY_FIRST.includes(language) ? { name: 'Sunday', rotate: 0 } : { name: 'Monday', rotate: 1 });
const fromWeekStart = <T,>(days: readonly T[], language: Language): T[] => [...days.slice(weekStart(language).rotate), ...days.slice(0, weekStart(language).rotate)];

/** The names of an order card's list in `language`, in the order they are said: January first, and the week from the day its calendar starts on. */
export function orderWords(list: OrderList, language: Language): readonly string[] {
  return list === 'months' ? MONTH_WORDS[language] ?? [] : fromWeekStart(WEEKDAY_WORDS[language] ?? [], language);
}

/** The reading of each name `orderWords` gives, for the languages whose names aren't read off the letters (Thai's romanization, Japanese's kana); empty for the others. */
export function orderReadings(list: OrderList, language: Language): readonly string[] {
  if (language === 'th') return list === 'months' ? THAI_MONTHS.map(([full]) => full[1]) : fromWeekStart(THAI_WEEKDAYS, language).map(([full]) => `wan ${full[1]}`);
  if (language === 'ja') return list === 'months' ? JA_MONTH_READINGS : fromWeekStart(JA_WEEKDAYS, language).map(([full]) => full[1]);
  return [];
}

const JA_MONTH_READINGS = ['いちがつ', 'にがつ', 'さんがつ', 'しがつ', 'ごがつ', 'ろくがつ', 'しちがつ', 'はちがつ', 'くがつ', 'じゅうがつ', 'じゅういちがつ', 'じゅうにがつ'];

/** What an order card says under its name: where the list starts, since a week starts on Sunday in some calendars and Monday in others. */
export const orderStart = (list: OrderList, language: Language): string => `Say all ${list === 'months' ? 12 : 7} in order, starting with ${list === 'months' ? 'January' : weekStart(language).name}.`;

/** The button that shows the next name of an order card's list, `named` of them shown so far: the first one by its name ("Show January"). */
export const orderNextLabel = (list: OrderList, language: Language, named: number): string =>
  named ? `Next ${list === 'months' ? 'month' : 'day'}` : `Show ${list === 'months' ? 'January' : weekStart(language).name}`;

/** An order card's names as right or wrong, one each: the ones the learner tapped as missed are wrong. What its rating is suggested from. */
export const orderResults = (count: number, missed: readonly number[]): boolean[] => Array.from({ length: count }, (_, i) => !missed.includes(i));

export const ORDER_STEPS: OrderStep[] = [
  { id: 'order-months', group: 'order', title: 'Months', list: 'months', selfCheck: 'Say the 12 months in order aloud, starting with January.' },
  { id: 'order-weekdays', group: 'order', title: 'Weekdays', list: 'weekdays', selfCheck: 'Say the 7 days of the week in order aloud, from the day your calendar starts on.' },
];

export const DATE_STEPS: DateStep[] = [
  { id: 'dates-day', group: 'dates', title: 'Day and month', parts: { weekday: false, year: false }, selfCheck: "Say today's date aloud, then your birthday, then the first of next month." },
  { id: 'dates-weekday', coversEarlier: true, group: 'dates', title: 'With the weekday', parts: { weekday: true, year: false }, after: 'dates-day', selfCheck: "Say today's date aloud with its weekday, then the same for a week from now." },
  { id: 'dates-year', coversEarlier: true, group: 'dates', title: 'With the weekday and year', parts: { weekday: true, year: true }, after: 'dates-weekday', selfCheck: 'Say aloud the full date of today, of your birthday this year, and of New Year\'s Day.' },
];

export const MONEY_STEPS: MoneyStep[] = [
  { id: 'money-100', group: 'money', title: 'Prices up to 100', max: 100, selfCheck: 'Say three small prices aloud, such as a coffee, a snack and a bus fare.' },
  { id: 'money-1000', coversEarlier: true, group: 'money', title: 'Prices up to 1,000', max: 1000, after: 'money-100', selfCheck: 'Say three prices up to 1,000 aloud, such as a meal, a shirt and a taxi.' },
  { id: 'money-10000', coversEarlier: true, group: 'money', title: 'Prices up to 10,000', max: 10000, after: 'money-1000', selfCheck: 'Say three prices up to 10,000 aloud, such as a phone, a flight and a month\'s rent.' },
];

/** Polish and Russian: the noun's form follows the number (dwa koty, pięć kotów; два кота, пять котов), one form per step. */
export const COUNT_STEPS: CountStep[] = [
  { id: 'counting-one', group: 'counting', title: '1 with the noun', ending: 'one', selfCheck: 'Say 1 with three nouns aloud, one of each gender, such as a cat, a book and an apple.' },
  { id: 'counting-few', group: 'counting', title: '2 to 4', ending: 'few', after: 'counting-one', selfCheck: 'Say 2, 3 and 4 with a noun aloud, and 2 with a feminine noun.' },
  { id: 'counting-many', group: 'counting', title: '5 and up', ending: 'many', after: 'counting-few', selfCheck: 'Say 5, 11 and 20 with a noun aloud.' },
  { id: 'counting-any', coversEarlier: true, group: 'counting', title: 'Any number to 100', ending: 'any', after: 'counting-many', selfCheck: 'Say 21, 22 and 25 with a noun aloud, then any other number to 100.' },
];

/** Which word fits: a step per set, in each language's own order. The id leads with `contrast-`, then the set's (which leads with its language). */
export const CONTRAST_STEPS: ContrastStep[] = (Object.entries(CONTRAST_SETS) as [Language, NonNullable<(typeof CONTRAST_SETS)[Language]>][]).flatMap(([language, sets]) => sets.map((set): ContrastStep => ({
  id: `${CONTRAST_STEP_PREFIX}${set.id}`,
  group: 'contrast',
  language,
  set: set.id,
  title: contrastTitle(set),
  selfCheck: 'Say a sentence aloud with each word, then check it against the rules on the back.',
})));

/** Whether a step's round is made whole from the learner's words, never drawn a question at a time (`drawQuestion`): typed forms, aspect in their own examples, and a picture with its questions. A Listening or Replying card's question isn't drawn either: it's the next one kept on the phone (`nextTalk`). */
export const isOwnRound = (step: DrillStep): boolean => isFormStep(step) || step.group === 'verbs' || step.group === 'nouns' || step.group === 'articles' || step.group === 'picture' || !!(step as ContrastStep).own || isTalkStep(step);

/** Aspect in the learner's own examples (aspectExamples.ts): after the hand-written sets, in Russian and Polish. */
export const ASPECT_OWN_STEPS: ContrastStep[] = ASPECT_LANGUAGES.map((language): ContrastStep => ({
  id: `${CONTRAST_STEP_PREFIX}${aspectOwnId(language)}`,
  group: 'contrast',
  language,
  set: aspectOwnId(language),
  own: true,
  title: 'Aspect in your own examples',
  selfCheck: 'Read the examples of a verb with its aspect partner aloud, and say why each takes the aspect it does.',
}));

/** What a frames card asks of the learner, with the label of the first kind of word its slot takes (`CATEGORY_LABELS`). */
export const frameSelfCheck = (category: string): string => `Say it aloud with three different ${category} words from your deck.`;

/** The same for a frame said with names of its own (`FramePattern.names`). */
export const NAMES_SELF_CHECK = 'Say it aloud with your own name, then with a friend\'s.';

/**
 * Frames: a step per frame a language says, each independent (none waits on another), in the order of `FRAMES`. A step's
 * title is its card's front, which Anki and the MCP match a card by, so no two in a language may share one: the slot's
 * article is left off ("Where is ___?"), unless that makes the title an earlier frame's, when it stays ("It's the ___."
 * beside "It's ___."). Titles already in use never change.
 */
const framesSteps = (): FramesStep[] => (Object.keys(FRAME_PATTERNS) as Language[]).flatMap((language) => {
  const taken = new Set<string>();
  return framesIn(language).map((saying): FramesStep => {
    const bare = saying.english.replace(ENGLISH_SLOT, SLOT_MARK);
    const title = taken.has(bare) ? saying.english.replace('{}', SLOT_MARK) : bare;
    taken.add(title);
    return {
      id: `${FRAMES_STEP_PREFIX}${language}-${saying.frame.id}`,
      group: 'frames',
      language,
      frame: saying.frame.id,
      theme: saying.frame.theme,
      title,
      selfCheck: saying.pattern.names ? NAMES_SELF_CHECK : frameSelfCheck(CATEGORY_LABELS[saying.slot[0]]),
    };
  });
});
/**
 * One tense of one language (tenseCards.ts), and a card of its own: it asks forms of the learner's own verbs in that tense,
 * typed. A language's tenses come in the order they're learned, each once the one before has settled.
 */
export interface TenseStep extends DrillStep { group: 'tenses'; language: Language; tense: string }

export const TENSE_STEPS: TenseStep[] = (Object.entries(TENSE_LADDERS) as [Language, readonly string[]][]).flatMap(([language, ladder]) => ladder.map((tense, i): TenseStep => ({
  id: tenseStepId(language, tense),
  group: 'tenses',
  language,
  tense,
  title: tenseTitle(language, tense),
  ...(i ? { after: tenseStepId(language, ladder[i - 1]) } : {}),
  selfCheck: tenseSelfCheck(language, tense),
})));

/**
 * One case of one language (caseCards.ts), and a card of its own: it asks forms of the learner's own nouns in that case,
 * typed, as a tense card asks verbs (`tense` is the case, so the tense card's questions ask it). Each once the one before has settled.
 */
export interface CaseStep extends DrillStep { group: 'declension'; language: Language; tense: string }

export const CASE_STEPS: CaseStep[] = (Object.entries(CASE_LADDERS) as [Language, readonly string[]][]).flatMap(([language, ladder]) => ladder.map((kase, i): CaseStep => ({
  id: caseStepId(language, kase),
  group: 'declension',
  language,
  tense: kase,
  title: caseTitle(kase),
  ...(i ? { after: caseStepId(language, ladder[i - 1]) } : {}),
  selfCheck: caseSelfCheck(kase),
})));

/**
 * One card of a language's articles and adjectives (adjectiveDrills.ts): German's articles and endings, a phrase of an
 * adjective and a noun after a preposition in Polish, Russian and Greek, Norwegian's en/et and definite, and a Japanese
 * adjective's own forms, all typed. Each once the one before it in its language has settled.
 */
export interface ArticleStep extends DrillStep { group: 'articles'; language: Language; rung: string }
export const ARTICLE_STEP_PREFIX = 'articles-';
const articleStepId = (language: Language, rung: string): string => `${ARTICLE_STEP_PREFIX}${language}-${rung}`;
export const ARTICLE_STEPS: ArticleStep[] = ADJECTIVE_RUNGS.map((r, i): ArticleStep => {
  const before = ADJECTIVE_RUNGS[i - 1];
  return {
    id: articleStepId(r.language, r.rung),
    group: 'articles',
    language: r.language,
    rung: r.rung,
    title: r.title,
    ...(before?.language === r.language ? { after: articleStepId(before.language, before.rung) } : {}),
    selfCheck: r.selfCheck,
  };
});

/** A step whose drill asks typed forms of the learner's words, a tense's or a case's. */
export const isFormStep = (step: DrillStep): step is TenseStep | CaseStep => step.group === 'tenses' || step.group === 'declension';

/** Hearing sounds: a step per sound, none waiting on another, since telling two sounds apart needs no words and no other pair first. */
export const HEARING_STEPS: HearingStep[] = HEARING_CARDS.map((card): HearingStep => ({
  ...card,
  group: 'hearing',
  selfCheck: 'Have someone say one word from each pair on the back, or play them in Practice, Hearing sounds, and say which it was.',
}));

/** Picture: one step in each language, waiting for enough words that have a drawing (`pictureMissing`). */
export const PICTURE_STEPS: PictureStep[] = (Object.keys(SCENE_LANGUAGES) as Language[]).map((language): PictureStep => ({
  id: `${PICTURE_STEP_PREFIX}${language}`,
  group: 'picture',
  language,
  title: 'Where things are',
  selfCheck: 'Look around the room. Name three things aloud, then say where one of them is.',
}));

/** Listening and Replying: a step per course unit, each waiting for its unit's words (`unitsStarted`). */
export const TALK_STEPS: TalkStep[] = TALK_CARDS.map((card): TalkStep => ({ ...card }));

export const FRAMES_STEPS: FramesStep[] = framesSteps();

/** What a grammar card asks of the learner on Anki on the computer, where there's no drill. */
export const GRAMMAR_SELF_CHECK = 'Say three short sentences aloud with it, each with a different word from your deck.';

/** Grammar points: a step per point a language's patterns name, in the order the points are learned. The title is the point's name, which is its card's front. */
const grammarSteps = (): GrammarStep[] => (Object.keys(FRAME_PATTERNS) as Language[]).flatMap((language) => pointFrames(language).map((p): GrammarStep => ({
  id: `${GRAMMAR_STEP_PREFIX}${p.point}`,
  group: 'grammar',
  language,
  point: p.point,
  title: p.title,
  ...([...p.base, ...p.later].some((id) => FRAME_PATTERNS[language]?.[id]?.form) ? { forms: true } : {}),
  selfCheck: GRAMMAR_SELF_CHECK,
})));
export const GRAMMAR_STEPS: GrammarStep[] = grammarSteps();

const OTHER_STEPS: DrillStep[] = [...TIME_STEPS, ...NUMBER_STEPS, ...DATE_STEPS, ...MONEY_STEPS, ...COUNT_STEPS, ...ORDER_STEPS, ...CONTRAST_STEPS, ...ASPECT_OWN_STEPS, ...TENSE_STEPS, ...CASE_STEPS, ...ARTICLE_STEPS, ...HEARING_STEPS, ...PICTURE_STEPS, ...TALK_STEPS];
export const DRILL_STEPS: DrillStep[] = [...OTHER_STEPS, ...FRAMES_STEPS, ...GRAMMAR_STEPS];

/** Where each step is in `DRILL_STEPS`, by id (the first, should two share one): the queue looks one up for every skill card, many times over, among more than a thousand. */
const placesOf = (steps: readonly DrillStep[]): Map<string, number> => {
  const places = new Map<string, number>();
  steps.forEach((s, i) => { if (!places.has(s.id)) places.set(s.id, i); });
  return places;
};
let stepPlaces = placesOf(DRILL_STEPS);
/** `coveringSteps`' answers, until the steps change. */
const covering = new Map<string, DrillStep[]>();

/** Whether a frames step's frame is a grammar point's in its language: the point's card asks it, so it gets no card of its own. */
export const frameStepPoint = (step: DrillStep): string | undefined => (step.group === 'frames' ? framePoint((step as FramesStep).language, (step as FramesStep).frame) : undefined);

// The owner's frames (userFrames.ts) are read once the collection is, and replace the frames in use: the steps follow, in
// place, so every module holding these lists sees the change.
onFramesChanged(() => {
  FRAMES_STEPS.length = 0;
  FRAMES_STEPS.push(...framesSteps());
  GRAMMAR_STEPS.length = 0;
  GRAMMAR_STEPS.push(...grammarSteps());
  DRILL_STEPS.length = 0;
  DRILL_STEPS.push(...OTHER_STEPS, ...FRAMES_STEPS, ...GRAMMAR_STEPS);
  stepPlaces = placesOf(DRILL_STEPS);
  covering.clear();
});

/** Whether `step` is asked in `language`: every step is, but one of a language's own (a Which word fits set, a tense) only in its own. */
export const stepIn = (step: DrillStep, language: Language): boolean => (step.group !== 'contrast' && step.group !== 'frames' && step.group !== 'grammar' && step.group !== 'articles' && step.group !== 'hearing' && step.group !== 'picture' && !isTalkStep(step) && !isFormStep(step)) || (step as ContrastStep | FramesStep | GrammarStep | TenseStep | CaseStep | ArticleStep | HearingStep | PictureStep | TalkStep).language === language;

export const GROUP_TITLES: Record<DrillGroup, string> = { time: 'Telling the time', numbers: 'Numbers', dates: 'Saying dates', money: 'Counting money', counting: 'Counting things', contrast: 'Which word fits', frames: 'Sentence frames', grammar: 'Grammar', tenses: 'Tenses', verbs: 'Verbs', declension: 'Cases', nouns: 'Nouns', articles: 'Articles and adjectives', order: 'Saying in order', hearing: 'Hearing sounds', picture: 'Picture', takes: 'What your words take', spelling: 'Spelling', ear: 'Ear training', listening: 'Listening', replying: 'Replying' };

export const drillStep = (id: string): DrillStep | undefined => DRILL_STEPS[stepPlaces.get(id) ?? -1];

/** Whether the language has the drills of a group (a saying for each question). */
/** The languages whose noun changes form with the number: the others' counting is a classifier or a plural to know, not a ladder. */
const COUNT_LADDER_LANGUAGES: readonly Language[] = ['pl', 'ru'];

export function hasDrills(group: DrillGroup, language: Language): boolean {
  if (group === 'time') return !!TIME_SAYERS[language];
  if (group === 'numbers') return !!NUMBER_SAYERS[language];
  if (group === 'dates') return !!DATE_SAYERS[language];
  if (group === 'counting') return COUNT_LADDER_LANGUAGES.includes(language) && !!COUNTING[language];
  if (group === 'order') return !!MONTH_WORDS[language] && !!WEEKDAY_WORDS[language];
  if (group === 'contrast') return !!CONTRAST_SETS[language]?.length;
  if (group === 'frames') return framesIn(language).length > 0;
  if (group === 'grammar') return GRAMMAR_STEPS.some((s) => s.language === language);
  if (group === 'tenses') return TENSE_STEPS.some((s) => s.language === language);
  // Verb cards come one per verb (verbCards.ts), not as a group of their own: Tenses switches them on and off.
  if (group === 'verbs') return false;
  // Takes cards come one per word, their sentences written by Claude (takesCards.ts).
  if (group === 'takes') return false;
  // Spelling cards come one per word too (spellingCards.ts).
  if (group === 'spelling') return false;
  if (group === 'declension') return CASE_STEPS.some((s) => s.language === language);
  // Noun cards, likewise: Cases switches them on and off.
  if (group === 'nouns') return false;
  if (group === 'articles') return ARTICLE_STEPS.some((s) => s.language === language);
  if (group === 'hearing') return HEARING_STEPS.some((s) => s.language === language);
  if (group === 'picture') return PICTURE_STEPS.some((s) => s.language === language);
  if (group === 'listening' || group === 'replying') return TALK_STEPS.some((s) => s.language === language);
  return !!MONEY_SAYERS[language] && !!CURRENCY_OF[language];
}

/**
 * How many questions a drill asks before the card is rated. A grammar point's card asks one more (`GRAMMAR_QUESTIONS`),
 * since its sentences go round several patterns. A frame whose slot takes the word as it is written asks one: the words
 * are ones the learner knows, so a second sentence is the first again with another word, and the card is answered like
 * any flashcard (the owner's choice, 2 December 2026). A frame that asks for a form of the word (`form`: a Japanese
 * te-form, a Spanish preterite) keeps three, since each verb forms it by its own rule.
 */
export const DRILL_QUESTIONS = 3;
export function drillQuestions(step: DrillStep): number {
  if (step.group === 'grammar') return GRAMMAR_QUESTIONS;
  if (step.group === 'hearing') return HEARING_QUESTIONS;
  if (step.group === 'picture') return PICTURE_QUESTIONS;
  if (step.group === 'ear') return EAR_QUESTIONS;
  // The whole list is one thing to know, so the card is answered like any flashcard.
  if (step.group === 'order' || step.group === 'takes' || step.group === 'spelling') return 1;
  // One conversation, or one line answered: each takes a minute, and the next showing asks another.
  if (isTalkStep(step)) return 1;
  if (isFormStep(step) || step.group === 'articles') return TENSE_QUESTIONS;
  if (step.group === 'verbs' || step.group === 'nouns') return VERB_QUESTIONS;
  if (step.group === 'frames') return frameSaying((step as FramesStep).language, (step as FramesStep).frame)?.form ? DRILL_QUESTIONS : 1;
  return DRILL_QUESTIONS;
}

export type DrillQuestion =
  /** `use`: asked in a sentence, "is" (It's 06:00) or "at" (The movie starts at 06:00), not as the bare time. */
  | { kind: 'time'; time: ClockTime; use?: TimeUse }
  | { kind: 'number'; question: NumberQuestion }
  /** A number played, not shown: typed as digits, then the answer shows. */
  | { kind: 'heard'; n: number }
  | { kind: 'order'; list: OrderList }
  | { kind: 'date'; date: CalendarDate; parts: DateParts }
  | { kind: 'money'; amount: number }
  | { kind: 'count'; question: CountQuestion }
  | ({ kind: 'contrast' } & ContrastQuestion)
  | ({ kind: 'frame' } & FrameQuestion)
  | ({ kind: 'tense' } & TenseQuestion)
  /** A word played, not shown: the learner picks which of its pair it was. */
  | ({ kind: 'sound' } & SoundQuestion)
  | ({ kind: 'takes' } & TakesQuestion)
  | ({ kind: 'spell' } & SpellingWord)
  /** Ear training (src/tools/earTraining): a note or chord to name in a key, one of a round that is never drawn a question at a time. */
  | ({ kind: 'ear' } & EarTrainingQuestion)
  /** Something to name, find or say the place of in a picture, or to put in it. */
  | ({ kind: 'picture' } & PictureQuestion)
  /** A conversation played with a question about it, or a line to answer. */
  | TalkQuestion;

/**
 * The most days a drill card is put off, or undefined for no cap. A week (`DRILL_MAX_INTERVAL_DAYS`) for one that asks a few
 * questions drawn from many, so a Good says less than it does of a word (a time, a date, a frame that conjugates its word).
 * A month (`FORMS_MAX_INTERVAL_DAYS`) for a grammar point whose sentences change the word's form. A grammar point that takes its words as
 * written and a frame of one sentence are one thing to know, and are spaced like a word. So are Listening and Replying cards: a
 * course has 48, which at one a week each would take most of a small goal. A drill tag this version doesn't know keeps the week.
 */
export function drillMaxDays(tags: readonly string[]): number | undefined {
  const step = drillOfTags(tags)?.step;
  if (!step) return DRILL_MAX_INTERVAL_DAYS;
  if (step.group === 'grammar') return (step as GrammarStep).forms ? FORMS_MAX_INTERVAL_DAYS : undefined;
  return isTalkStep(step) || (step.group === 'frames' && drillQuestions(step) === 1) ? undefined : DRILL_MAX_INTERVAL_DAYS;
}

/** Whether a drill card keeps the weekly cap: only those have a run of clean weeks (`cleanWeeks`), and are offered Stop practicing. */
export const drillCapped = (tags: readonly string[]): boolean => drillMaxDays(tags) === DRILL_MAX_INTERVAL_DAYS;

/** A question's key, so the same one isn't asked twice in a row. */
export function questionKey(q: DrillQuestion): string {
  switch (q.kind) {
    case 'time': return q.use ? `${q.use}:${clockText(q.time)}` : clockText(q.time);
    case 'number': return String(q.question.kind === 'phone' ? q.question.written : q.question.n);
    case 'heard': return `heard:${q.n}`;
    case 'order': return q.list;
    case 'date': return `${q.date.year}-${q.date.month}-${q.date.day}`;
    case 'money': return String(q.amount);
    case 'count': return `${q.question.noun}:${q.question.n}`;
    case 'contrast': return contrastKey(q);
    case 'frame': return frameQuestionKey(q);
    case 'tense': return `${q.noteId}|${q.key}`;
    case 'takes': return takesKey(q);
    case 'spell': return `spell:${q.entry}`;
    case 'sound': return soundKey(q);
    case 'picture': return pictureKey(q);
    case 'listening':
    case 'replying': return talkKey(q);
    // Its place in the round: asked again after a miss it has another key, and maybe another answer.
    case 'ear': return `ear:${q.n}`;
  }
}

/** Whether `n` is in a counting step's range: 1 alone (21 and 31 are in Any number), 2 to 4 (and 22 to 24...), or the rest (5 to 20, 25 to 30...). */
const countStepFits = (ending: CountStep['ending'], n: number): boolean => {
  if (ending === 'any') return true;
  if (ending === 'one') return n === 1;
  const e = countEnding(n);
  return ending === 'few' ? e === '2-4' : e === 'many' || e === 'teen';
};

/** A count for a counting step: a noun and a number from its range, never `previous` again. */
function drawCount(step: CountStep, previous: CountQuestion | undefined, random: () => number, language: Language | undefined): CountQuestion {
  const nouns = COUNTING[language && COUNT_LADDER_LANGUAGES.includes(language) ? language : 'pl']?.nouns.length ?? 1;
  const pool = Array.from({ length: 100 }, (_, i) => i + 1).filter((n) => countStepFits(step.ending, n));
  const at = previous && previous.noun < nouns ? pool.indexOf(previous.n) : -1;
  const i = pickOther(nouns * pool.length, at >= 0 ? previous!.noun * pool.length + at : undefined, random);
  return { noun: Math.floor(i / pool.length), n: pool[i % pool.length] };
}

/**
 * A question for `step` in `language`, never `previous` again, and one not in `recent` (the keys the step
 * asked lately, drillSeen.ts) while the step has others. `only` limits a date to the months and days the learner knows.
 */
export function drawQuestion(step: DrillStep, previous?: DrillQuestion, random: () => number = Math.random, language?: Language, only?: DateScope, recent?: readonly string[], fillers?: readonly FrameFiller[], later = false, inRound: readonly DrillQuestion[] = []): DrillQuestion {
  return drawUnseen(() => drawOnce(step, previous, random, language, only, fillers, later, inRound), questionKey, recent);
}

function drawOnce(step: DrillStep, previous: DrillQuestion | undefined, random: () => number, language: Language | undefined, only: DateScope | undefined, fillers: readonly FrameFiller[] | undefined, later: boolean, inRound: readonly DrillQuestion[]): DrillQuestion {
  if (isFormStep(step) || step.group === 'verbs' || step.group === 'nouns' || step.group === 'articles') throw new Error('A tense card\'s round is drawn from the learner\'s verbs by tenseQuestions, not one question at a time.');
  if (isTalkStep(step)) throw new Error('A Listening or Replying card asks one of its unit\'s questions kept on the phone (nextTalk).');
  if (isOwnRound(step)) throw new Error('Aspect in the learner\'s own examples is drawn from their verbs by aspectRound, not one question at a time.');
  if (step.group === 'spelling') throw new Error('A spelling card\'s word is its note\'s (spellingWord).');
  if (step.group === 'takes') throw new Error('A takes card\'s sentence is drawn from its note by takesQuestion.');
  if (step.group === 'ear') throw new Error('An ear training card\'s questions are drawn as a round by earRound, not one at a time.');
  if (step.group === 'grammar') {
    const s = step as GrammarStep;
    const drawn = drawPointQuestion(s.language, s.point, fillers ?? [], later, previous?.kind === 'frame' ? previous : undefined, random, inRound.flatMap((q) => (q.kind === 'frame' ? [frameQuestionKey(q)] : [])));
    if (!drawn) throw new Error(`No words to draw ${s.point} from: a grammar card is released only once the deck has some (missingByCard).`);
    return { kind: 'frame', ...drawn };
  }
  if (step.group === 'frames') {
    const s = step as FramesStep;
    const drawn = drawFrameQuestion(s.language, s.frame, fillers ?? [], previous?.kind === 'frame' ? previous : undefined, random);
    if (!drawn) throw new Error(`No ${s.frame} words to draw from: a frames card is released only once the deck has some (missingByCard).`);
    return { kind: 'frame', ...drawn };
  }
  if (step.group === 'contrast') {
    const s = step as ContrastStep;
    const set = contrastSet(s.set)?.set;
    const last = previous?.kind === 'contrast' && previous.setId === s.set ? previous.index : undefined;
    return { kind: 'contrast', setId: s.set, index: set ? drawSentence(set, last, speakerForms(), random) : 0 };
  }
  if (step.group === 'dates') {
    const s = step as DateStep;
    return { kind: 'date', date: randomDate(previous?.kind === 'date' ? previous.date : undefined, random, only), parts: s.parts };
  }
  if (step.group === 'money') {
    const s = step as MoneyStep;
    const currency = CURRENCIES[(language && CURRENCY_OF[language]) || 'EUR'];
    return { kind: 'money', amount: randomAmount(currency, s.max, previous?.kind === 'money' ? previous.amount : undefined, random) };
  }
  if (step.group === 'order') return { kind: 'order', list: (step as OrderStep).list };
  if (step.group === 'hearing') {
    const s = step as HearingStep;
    return { kind: 'sound', ...drawPair(s.language, s.sound, previous?.kind === 'sound' ? previous.pair : undefined, random) };
  }
  if (step.group === 'counting') {
    const s = step as CountStep;
    return { kind: 'count', question: drawCount(s, previous?.kind === 'count' ? previous.question : undefined, random, language) };
  }
  if (step.group === 'time') {
    const s = step as TimeStep;
    const last = previous?.kind === 'time' ? previous.time : undefined;
    if (s.minutes === 'hours') return { kind: 'time', time: randomTime(30, last, random) };
    if (s.minutes === 'quarters') {
      // Only a quarter past or to: the hour and the half were the step before.
      const slot = pickOther(48, last && (last.minute === 15 || last.minute === 45) ? last.hour * 2 + (last.minute === 45 ? 1 : 0) : undefined, random);
      return { kind: 'time', time: { hour: Math.floor(slot / 2), minute: slot % 2 ? 45 : 15 } };
    }
    if (s.sentence) {
      // Each kind of sentence in turn, so three questions ask both.
      const previousUse = previous?.kind === 'time' ? previous.use : undefined;
      const use: TimeUse = previousUse ? (previousUse === 'is' ? 'at' : 'is') : random() < 0.5 ? 'is' : 'at';
      return { kind: 'time', time: randomTime(1, last, random), use };
    }
    return { kind: 'time', time: randomTime(s.minutes, last, random) };
  }
  const s = step as NumberStep;
  if (s.ear) {
    const lastHeard = previous?.kind === 'heard' ? previous.n : undefined;
    return { kind: 'heard', n: s.min + pickOther(s.max - s.min + 1, lastHeard !== undefined && lastHeard >= s.min && lastHeard <= s.max ? lastHeard - s.min : undefined, random) };
  }
  const last = previous?.kind === 'number' && previous.question.kind === 'number' ? previous.question.n : undefined;
  const span = s.max - s.min + 1;
  // Thousands and up: a few digits more often than not, so 4,500 comes up as often as 845,302.
  const n = s.max >= 100_000
    ? (() => { const digits = 4 + Math.floor(random() * 3); const lo = 10 ** (digits - 1); return lo + pickOther(10 ** digits - lo, last !== undefined && last >= lo && last < 10 ** digits ? last - lo : undefined, random); })()
    : s.min + pickOther(span, last !== undefined && last >= s.min && last <= s.max ? last - s.min : undefined, random);
  return { kind: 'number', question: { kind: 'number', n } };
}

/**
 * A card's round for one study day: `drillQuestions` questions from `step`, none the one before it and
 * none that `recent` (what the step asked lately, drillSeen.ts) holds while the step has others. The
 * round is drawn once and kept (drillRound.ts), so it is the same every time the card comes up that day.
 * A dates round picks each question's month first (`nextMonth`), from `missedMonths` among others.
 * `later` lets a grammar point's card ask its negative and past sentences too (the card has settled).
 * `missed` are the keys of the sentences missed on an earlier day, which start the round (`missedSentences`).
 */
export function drawRound(step: DrillStep, random: () => number = Math.random, language?: Language, only?: DateScope, recent: readonly string[] = [], missedMonths: readonly number[] = [], fillers?: readonly FrameFiller[], later = false, missed: readonly string[] = []): DrillQuestion[] {
  // Ear training's answers and keys are spread over the round.
  if (step.group === 'ear') return earRound((step as EarDrillStep).mode, (step as EarDrillStep).step, random).map((q): DrillQuestion => ({ kind: 'ear', ...q }));
  // A sound's few pairs come round in turn, which is worked out for the round as a whole.
  if (step.group === 'hearing') return hearingRound((step as HearingStep).language, (step as HearingStep).sound, recent, random).map((q): DrillQuestion => ({ kind: 'sound', ...q }));
  // A grammar card with fewer different sentences than questions would ask one twice: it asks as many as there are.
  const count = step.group === 'grammar' && language
    ? Math.max(1, Math.min(drillQuestions(step), sentenceCount(language, (step as GrammarStep).point, fillers ?? [], later)))
    : drillQuestions(step);
  const round: DrillQuestion[] = missedSentences(step, missed, fillers ?? [], later).slice(0, count);
  for (let i = round.length; i < count; i++) {
    // The round's own questions count as asked, so a small step doesn't repeat one within the round.
    const asked = [...recent, ...round.map(questionKey)];
    const months = only?.months?.length ? only.months : ALL_MONTHS;
    const scope = step.group === 'dates' ? { ...only, months: [nextMonth(months, asked, missedMonths.filter((m) => !round.some((q) => q.kind === 'date' && q.date.month === m)), random)] } : only;
    round.push(drawQuestion(step, round[i - 1], random, language, scope, asked, fillers, later, round));
  }
  return round;
}

/**
 * The sentences of `missed` (keys, oldest miss first) that `step`'s round starts with: a grammar point's card, a frame
 * that changes its word's form and a Which word fits card come back sooner for a sentence missed, so that sentence is what
 * they ask, not others the learner had right all along. One that can't be asked now is passed over and keeps its place: its
 * word isn't known well enough at the moment, was said to be odd there, its pattern waits for the card to settle (`later`), or
 * it's written for the other speaker. Aspect in the learner's own examples does the same in `aspectRound`.
 */
export function missedSentences(step: DrillStep, missed: readonly string[], fillers: readonly FrameFiller[], later: boolean): DrillQuestion[] {
  if (!missed.length) return [];
  if (step.group === 'contrast') {
    const setId = (step as ContrastStep).set;
    const said = new Map((contrastSet(setId)?.set.sentences ?? []).flatMap((s, index): [string, ContrastQuestion][] => (saidBy(s, speakerForms()) ? [[contrastKey({ setId, index }), { setId, index }]] : [])));
    return missed.flatMap((key) => { const q = said.get(key); return q ? [{ kind: 'contrast', ...q } as const] : []; });
  }
  if (step.group !== 'grammar' && step.group !== 'frames') return [];
  const { language } = step as GrammarStep | FramesStep;
  const frames = step.group === 'grammar' ? framesOfPoint(language, (step as GrammarStep).point, later) : [(step as FramesStep).frame];
  const askable = new Map(frames.flatMap((frame) => {
    const saying = frameSaying(language, frame);
    return saying ? fillersFor(fillers, saying).map((filler): [string, FrameQuestion] => [frameQuestionKey({ frame, filler }), { frame, filler }]) : [];
  }));
  return missed.flatMap((key) => { const q = askable.get(key); return q ? [{ kind: 'frame', ...q } as const] : []; });
}

const ALL_MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);

/** The month (1 to 12) of a dates drill's question key (`questionKey`: year-month-day), or undefined for any other key. */
const monthOfKey = (key: string): number | undefined => {
  const m = /^\d+-(\d+)-\d+$/.exec(key);
  return m ? Number(m[1]) : undefined;
};

/**
 * The month a dates drill asks about next, of the `months` the deck knows: one the step hasn't asked
 * lately (a month just learned comes first, rather than waiting for chance to draw it), then one missed
 * lately (`missed`, oldest miss first), then the one asked longest ago. So every known month comes round
 * in turn, which a few random questions a week didn't do. `recent` is the step's asked keys, least recent first.
 */
export function nextMonth(months: readonly number[], recent: readonly string[], missed: readonly number[], random: () => number = Math.random): number {
  const lastAsked = new Map<number, number>();
  recent.forEach((k, i) => { const m = monthOfKey(k); if (m !== undefined) lastAsked.set(m, i); });
  const fresh = months.filter((m) => !lastAsked.has(m));
  if (fresh.length) return fresh[Math.floor(random() * fresh.length)];
  const miss = missed.find((m) => months.includes(m));
  if (miss !== undefined) return miss;
  return [...months].sort((a, b) => lastAsked.get(a)! - lastAsked.get(b)!)[0];
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** How a question reads on the card: its digits ("14:45", "2,400"), the date in English with the parts asked, or the price as the language writes it. */
export function questionText(q: DrillQuestion, language?: Language): string {
  switch (q.kind) {
    case 'time': return q.use ? TIME_SENTENCE_ENGLISH[q.use](clockText(q.time)) : clockText(q.time);
    case 'number': return q.question.kind === 'phone' ? q.question.written : q.question.n.toLocaleString('en-US');
    case 'heard': return String(q.n);
    case 'order': return q.list === 'months' ? 'The months' : 'The weekdays';
    case 'date': {
      const day = `${MONTHS[q.date.month - 1]} ${q.date.day}`;
      const withDay = q.parts.weekday ? `${WEEKDAYS[weekdayOf(q.date)]}, ${day}` : day;
      return q.parts.year ? `${withDay}, ${q.date.year}` : withDay;
    }
    case 'takes': return q.english;
    case 'spell': return q.meaning;
    case 'ear': return answerInKey(q);
    // The word that was played: nothing shows it before the answer.
    case 'sound': return q.word;
    case 'picture': return pictureText(q);
    case 'listening': return q.talk.question;
    case 'replying': return q.opener.text;
    case 'money': return (language && MONEY_SAYERS[language]?.(q.amount).written.text) ?? String(q.amount);
    case 'count': return `${q.question.n} ${(language && COUNTING[language]?.nouns[q.question.noun]?.cue.text) ?? ''}`.trim();
    case 'contrast': {
      const found = contrastOf(q);
      const shown = found && showSentence(found.set, q.index, found.language);
      return shown ? `${shown.before}${GAP_SHOWN}${shown.after}` : '';
    }
    // The English to say in the language: the answer is the language's own sentence (`drillAnswer`).
    case 'frame': return (language && frameView(language, q)?.english) ?? '';
    // Who says which verb ("yo + tener"); a case or a form that has no person is named in full.
    case 'tense': return q.prompt ?? tenseLine(language, q) ?? `${q.entry}, ${formLabel(language, `${q.tense} · ${q.person}`)}`;
  }
}


/** What goes under a count question: its noun's reading where the language has one, and its meaning in English. Nothing for the other questions. */
export function questionNote(q: DrillQuestion, language?: Language): string | undefined {
  if (q.kind === 'order') return language ? orderStart(q.list, language) : undefined;
  // A tense question's verb in English, unless its sentence says what the verb is doing.
  if (q.kind === 'tense') return q.sentence ? undefined : q.meaning;
  if (q.kind !== 'count') return undefined;
  const noun = language && COUNTING[language]?.nouns[q.question.noun];
  return noun ? [noun.cue.roman, nounGloss(noun)].filter(Boolean).join('\n') : undefined;
}

/** A question's answer in `language`: the usual way to say it, the other ways heard, and a formal or written form where there is one. */
export function drillAnswer(q: DrillQuestion, language: Language, particle?: Particle): { everyday: Phrase; also: Phrase[]; last?: { title: string; phrase: Phrase } } | undefined {
  if (q.kind === 'time' && q.use) return sayTimeSentence(language, q.time, q.use);
  if (q.kind === 'time') {
    const s: TimeSaying | undefined = TIME_SAYERS[language]?.(q.time);
    return s && { everyday: s.everyday, also: s.also, last: { title: 'Formal', phrase: s.formal } };
  }
  if (q.kind === 'date') {
    const s = DATE_SAYERS[language]?.(q.date, q.parts);
    return s && { everyday: s.everyday, also: s.also, last: { title: 'As written', phrase: s.written } };
  }
  if (q.kind === 'money') {
    const s = MONEY_SAYERS[language]?.(q.amount);
    return s && { everyday: s.everyday, also: s.also };
  }
  if (q.kind === 'contrast') {
    const found = contrastOf(q);
    const shown = found && showSentence(found.set, q.index, found.language);
    return shown && { everyday: { text: shown.filled, roman: shown.roman }, also: [], last: { title: shown.answer.word, phrase: { text: shown.answer.rule } } };
  }
  if (q.kind === 'frame') {
    const view = frameView(language, q, particle);
    return view && { everyday: { text: view.text, ...(view.roman ? { roman: joinedRoman(view.roman) } : {}) }, also: view.also };
  }
  if (q.kind === 'tense') return { everyday: { text: q.answers[0] }, also: q.answers.slice(1).map((text) => ({ text })) };
  if (q.kind === 'picture') return pictureSaid(language, q);
  // Which of the pair it was is picked and marked, not said.
  if (q.kind === 'sound' || q.kind === 'ear') return undefined;
  // A choice is picked, and a line has no one answer.
  if (q.kind === 'listening' || q.kind === 'replying') return undefined;
  if (q.kind === 'spell') return { everyday: { text: q.entry, ...(q.roman ? { roman: q.roman } : {}) }, also: [] };
  if (q.kind === 'takes') return { everyday: { text: takesSegments(q.html).map((s) => s.text).join('') }, also: [] };
  if (q.kind === 'order') {
    const list = orderWords(q.list, language);
    const readings = orderReadings(q.list, language);
    return list.length ? { everyday: { text: list.join(', '), ...(readings.length ? { roman: readings.join(', ') } : {}) }, also: [] } : undefined;
  }
  if (q.kind === 'heard') {
    const s: NumberSaying | undefined = NUMBER_SAYERS[language]?.({ kind: 'number', n: q.n });
    return s && { everyday: s.everyday, also: s.also };
  }
  if (q.kind === 'count') {
    const counting = COUNTING[language];
    if (!counting) return undefined;
    const said = counting.say(q.question.noun, q.question.n);
    const rule = counting.rule(q.question.noun, q.question.n);
    return { everyday: said.everyday, also: said.also, ...(rule ? { last: { title: 'Rule', phrase: { text: rule } } } : {}) };
  }
  const s: NumberSaying | undefined = NUMBER_SAYERS[language]?.(q.question);
  return s && { everyday: s.everyday, also: s.also };
}

/**
 * The rating to suggest once a drill is done, as a button's number (1 Again, 2 Hard, 3 Good): all
 * right is Good, one miss Hard, more Again. Only a suggestion: the learner taps the rating, and
 * Easy is theirs to choose. With Hard turned off (`hardShown` false) it must name a button that
 * is there: one miss is Again (Hard would tell FSRS it was remembered), and right but slow is Good.
 */
export function suggestedRating(results: readonly boolean[], thinkMs: readonly number[] = [], group?: DrillGroup, hardShown = true, spoken: readonly boolean[] = []): 1 | 2 | 3 {
  const missed = results.filter((r) => !r).length;
  // One miss is Hard only when something else was right: a single question missed is Again.
  if (missed) return missed === 1 && results.length > 1 && hardShown ? 2 : 1;
  return group && hardShown && isSlow(thinkMs, group, spoken) ? 2 : 3;
}

/**
 * How long answering may take, per question, before an all-right drill counts as slow: telling the
 * time or a price is about speed as much as being right, so a right answer worked out slowly is Hard.
 * The time is from the question coming up to Show answer, or to the end of speaking it; a spoken
 * answer gets `SPOKEN_EXTRA_MS` more, since saying "twenty-three forty-five" takes time a tap doesn't
 * (the owner's choice, 28 November 2026, #684). Ear training has no limit: playing the question again is part of it. Nor does a picture, which has to be looked over.
 */
export const SLOW_MS: Record<DrillGroup, number> = { time: 6000, numbers: 5000, dates: 9000, money: 7000, counting: 6000, contrast: 12000, frames: 10000, grammar: 10000, tenses: 15000, verbs: 15000, declension: 15000, nouns: 15000, articles: 15000, order: 20000, takes: 15000, spelling: Infinity, hearing: 10000, picture: Infinity, ear: Infinity, listening: Infinity, replying: Infinity };
export const SPOKEN_EXTRA_MS = 2000;

/** The middle of the times taken: one long pause (a distraction) doesn't make a drill slow. */
export function medianMs(times: readonly number[]): number | undefined {
  if (!times.length) return undefined;
  const sorted = [...times].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** `spoken[i]`: whether question i was answered aloud, which gets `SPOKEN_EXTRA_MS` more. */
export function isSlow(times: readonly number[], group: DrillGroup, spoken: readonly boolean[]): boolean {
  const m = medianMs(times.map((t, i) => (spoken[i] ? t - SPOKEN_EXTRA_MS : t)));
  return m !== undefined && m > SLOW_MS[group];
}

// ==== Answering aloud ====

const squeezed = (s: string) => s.normalize('NFC').toLocaleLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '');

/** The digits a question can be said back as by the phone's recognizer, which often writes numbers as digits ("1350", "14 45"). None for a date. */
function questionDigits(q: DrillQuestion): string[] {
  switch (q.kind) {
    case 'time': {
      // A sentence isn't answered with the digits of its time.
      if (q.use) return [];
      const h12 = q.time.hour % 12 || 12;
      const mm = String(q.time.minute).padStart(2, '0');
      return [`${q.time.hour}${mm}`, `${h12}${mm}`, ...(q.time.minute ? [] : [String(q.time.hour), String(h12)])];
    }
    case 'number': return q.question.kind === 'phone' ? [q.question.written.replace(/\D/g, '')] : [String(q.question.n)];
    case 'money': {
      const major = Math.floor(q.amount / 100);
      const minor = q.amount % 100;
      return minor ? [`${major}${String(minor).padStart(2, '0')}`] : [String(major), `${major}00`];
    }
    case 'date': return [];
    case 'heard': return [String(q.n)];
    case 'order': return [];
    // A count is said with its noun; the recognizer may write the number as digits before it (see `heardRight`).
    case 'count': return [];
    case 'contrast': return [];
    case 'frame': return [];
    case 'tense': return [];
    case 'takes': return [];
    case 'spell': return [];
    case 'sound': return [];
    case 'picture': return [];
    case 'ear':
    case 'listening':
    case 'replying': return [];
  }
}

/**
 * Whether what the phone heard is the answer: any accepted way of saying it, with spaces and
 * punctuation ignored, or the question's own digits when the recognizer wrote the number out as
 * digits. Only a suggestion for the drill's own mark; the learner still taps Missed it or Got it.
 */
export function heardRight(q: DrillQuestion, heard: string, language: Language, particle?: Particle): boolean {
  const said = squeezed(heard);
  if (!said) return false;
  const answer = drillAnswer(q, language, particle);
  const ways = answer ? [answer.everyday, ...answer.also, ...(answer.last ? [answer.last.phrase] : [])] : [];
  if (ways.some((p) => squeezed(p.text) === said)) return true;
  // "5 kotów": the number as digits, then the noun as the answer ends with it.
  if (q.kind === 'count' && answer && squeezed(`${q.question.n}${answer.everyday.text.split(' ').pop()}`) === said) return true;
  const digits = heard.replace(/\D/g, '');
  return !!digits && digits === heard.replace(/[^\d\p{L}]/gu, '') && questionDigits(q).includes(digits);
}

// ==== Waiting for vocabulary ====

/** Whether a step is added suspended and released later: it comes after another step or a lesson, or waits for words. A grammar point's and a tense's always are: they wait for words (a tense for verbs). */
export const stepWaits = (step: DrillStep, language: Language): boolean => !!step.after || step.group === 'grammar' || isFormStep(step) || step.group === 'articles' || step.group === 'picture' || isTalkStep(step) || !!(step as ContrastStep).own || !!lessonBefore(step, language) || stepNeeds(step.id, language).length > 0;

// ==== Skill cards in the collection ====

/**
 * Skill cards are Basic notes (Front, Back) in a `<deck>::Skills` subdeck, told apart by their tags:
 * `skill`, the group or drill step (`skill::drill::time-hours`, `skill::consonants`) and the language
 * (`skill::lang::th`). A note type of their own would need a full upload of the collection, since the
 * phone never sends note types; Basic is in every Anki collection, and Anki on the computer shows the
 * card as it is written here.
 */
export { SKILL_TAG };
export const SKILL_NOTE_TYPE = 'Basic';
export { SKILLS_SUBDECK };

/** A theme of Sentence frames is a skill group of its own (`frames-order`), so each can be switched off. */
export type FrameGroup = `frames-${FrameThemeId}`;
export const frameGroupId = (theme: FrameThemeId): FrameGroup => `frames-${theme}`;
/** The theme a skill group id names, or undefined for any other group. */
export const frameGroupTheme = (group: SkillGroup): FrameThemeId | undefined => FRAME_THEMES.find((t) => frameGroupId(t.id) === group)?.id;

export type SkillGroup = DrillGroup | FrameGroup | 'consonants' | 'vowels' | 'letters' | 'cases' | 'classifiers';

/** Every skill group, for reading a saved list of them back (src/anki/skillSettings.ts) without trusting it. */
export const SKILL_GROUP_IDS: readonly SkillGroup[] = ['time', 'numbers', 'dates', 'money', 'counting', 'consonants', 'vowels', 'letters', 'cases', 'classifiers', 'contrast', 'grammar', 'tenses', 'declension', 'articles', 'order', 'hearing', 'picture', 'spelling', ...TALK_KINDS, ...FRAME_THEMES.map((t) => frameGroupId(t.id))];

/** The languages that count with a classifier or counter, and what it's called. */
/** The English plurals that aren't the noun and an s, among the counting nouns. */
const IRREGULAR_PLURALS: Record<string, string> = { fish: 'fish', child: 'children' };
/** What a counter or classifier card asks: "How do you say 3 umbrellas?". */
export const countAsk = (meaning: string): string => `How do you say 3 ${IRREGULAR_PLURALS[meaning] ?? `${meaning}s`}?`;

const CLASSIFIER_NAMES: Partial<Record<Language, { one: string; title: string }>> = { th: { one: 'classifier', title: 'Classifiers' }, ja: { one: 'counter', title: 'Counters' } };

const LETTERS_TITLE = 'Letter sounds and names';

export interface SkillGroupInfo {
  id: SkillGroup;
  title: string;
  /** What adding it puts in the deck, in a line. */
  detail: string;
  /** How many cards it adds. */
  count: number;
}

/** The language a deck is in, read from its name as Review reads a card's (`speechLangFor`), with its name; undefined when the name doesn't give one. */
export function languageOfDeck(deck: string): { language: Language; name: string } | undefined {
  if (!deckLanguages.has(deck)) deckLanguages.set(deck, readLanguageOfDeck(deck));
  return deckLanguages.get(deck);
}

/** Each deck name's language, worked out once: a pass over the words of a collection asks it for every one of them. */
const deckLanguages = new Map<string, { language: Language; name: string } | undefined>();

function readLanguageOfDeck(deck: string): { language: Language; name: string } | undefined {
  const speech = speechLangFor({ id: '', deck, model: '', fields: {}, tags: [] });
  const language = LANGUAGE_ORDER.find((l) => LANGUAGES[l].speech === speech);
  return language ? { language, name: LANGUAGES[language].name } : undefined;
}

/**
 * Groups a language no longer offers because its meaning → word cards ask the same thing of every noun:
 * Thai's classifiers (src/core/nounAnswer.ts). Cards made before are set aside (`retiredGroupCards`).
 */
export const RETIRED_GROUPS: Partial<Record<Language, SkillGroup[]>> = { th: ['classifiers'] };

/** The cards of a group its language no longer offers (`RETIRED_GROUPS`) that aren't set aside yet. */
export function retiredGroupCards(cards: readonly Card[], notes: ReadonlyMap<string, Note>): Card[] {
  return cards.filter((card) => {
    const tags = notes.get(card.noteId)?.tags ?? [];
    if (card.retired || setAsideOf(tags)) return false;
    return (Object.entries(RETIRED_GROUPS) as [Language, SkillGroup[]][]).some(([language, groups]) =>
      tags.includes(`${SKILL_TAG}::lang::${language}`) && groups.some((g) => tags.includes(`${SKILL_TAG}::${g}`)));
  });
}

const TALK_DETAIL: Record<TalkKind, string> = {
  listening: 'a short conversation to listen to, then a question about it',
  replying: 'someone says something to you, and you say or type an answer',
};

/** The groups a language has, in the order they're offered. */
export function skillGroups(language: Language): SkillGroupInfo[] {
  const out: SkillGroupInfo[] = [];
  const steps = (ladder: DrillStep[]) => ladder.map((s) => s.title.charAt(0).toLowerCase() + s.title.slice(1)).join(', ');
  if (hasDrills('time', language)) out.push({ id: 'time', title: GROUP_TITLES.time, detail: `${TIME_STEPS.length} drill cards: ${steps(TIME_STEPS)}`, count: TIME_STEPS.length });
  if (hasDrills('numbers', language)) out.push({ id: 'numbers', title: GROUP_TITLES.numbers, detail: `${NUMBER_STEPS.length} drill cards: ${steps(NUMBER_STEPS)}`, count: NUMBER_STEPS.length });
  if (hasDrills('dates', language)) out.push({ id: 'dates', title: GROUP_TITLES.dates, detail: `${DATE_STEPS.length} drill cards: ${steps(DATE_STEPS)}`, count: DATE_STEPS.length });
  if (hasDrills('money', language)) out.push({ id: 'money', title: GROUP_TITLES.money, detail: `${MONEY_STEPS.length} drill cards: ${steps(MONEY_STEPS)}`, count: MONEY_STEPS.length });
  if (hasDrills('counting', language)) out.push({ id: 'counting', title: GROUP_TITLES.counting, detail: `${COUNT_STEPS.length} drill cards: ${steps(COUNT_STEPS)}`, count: COUNT_STEPS.length });
  if (hasDrills('order', language)) out.push({ id: 'order', title: GROUP_TITLES.order, detail: `${ORDER_STEPS.length} drill cards: ${steps(ORDER_STEPS)}`, count: ORDER_STEPS.length });
  const sounds = HEARING_STEPS.filter((s) => s.language === language);
  if (sounds.length) out.push({ id: 'hearing', title: GROUP_TITLES.hearing, detail: `${sounds.length} cards, one per sound, each playing ${HEARING_QUESTIONS} words to tell apart`, count: sounds.length });
  if (hasDrills('picture', language)) out.push({ id: 'picture', title: GROUP_TITLES.picture, detail: `1 card: a picture made of words you know, and ${PICTURE_QUESTIONS} questions about it`, count: 1 });
  if (language === 'th') {
    out.push({ id: 'consonants', title: 'Consonant classes', detail: `${CONSONANTS.length} cards, one per consonant`, count: CONSONANTS.length });
    out.push({ id: 'vowels', title: 'Vowel length', detail: `${VOWELS.length} cards, one per vowel`, count: VOWELS.length });
    out.push({ id: 'letters', title: LETTERS_TITLE, detail: `${letterCardOrder().length} cards: each letter's sound, and the letter from its name`, count: letterCardOrder().length });
  }
  const counting = COUNTING[language];
  const cls = CLASSIFIER_NAMES[language];
  if (counting && cls && !RETIRED_GROUPS[language]?.includes('classifiers')) out.push({ id: 'classifiers', title: cls.title, detail: `${counting.nouns.length} cards, one per noun, asking its ${cls.one}`, count: counting.nouns.length });
  const cases = CASE_LANGUAGES[language];
  if (cases) out.push({ id: 'cases', title: 'Which case', detail: `${cases.governors.length} cards, one per preposition or verb`, count: cases.governors.length });
  const contrasts = [...CONTRAST_STEPS, ...ASPECT_OWN_STEPS].filter((s) => s.language === language);
  if (contrasts.length) out.push({ id: 'contrast', title: GROUP_TITLES.contrast, detail: `${contrasts.length} cards, one per set of words easily mixed up`, count: contrasts.length });
  const tenses = TENSE_STEPS.filter((s) => s.language === language);
  if (tenses.length) out.push({ id: 'tenses', title: GROUP_TITLES.tenses, detail: `${tenses.length} cards, one per tense, each asking ${TENSE_QUESTIONS} forms of verbs you know, typed`, count: tenses.length });
  const caseSteps = CASE_STEPS.filter((s) => s.language === language);
  if (caseSteps.length) out.push({ id: 'declension', title: GROUP_TITLES.declension, detail: `${caseSteps.length} cards, one per case, each asking ${TENSE_QUESTIONS} forms of nouns you know, typed`, count: caseSteps.length });
  const rungs = ARTICLE_STEPS.filter((s) => s.language === language);
  // A Japanese card asks an adjective's own forms, not a phrase.
  const what = language === 'ja' ? 'forms of your own adjectives' : 'phrases with your own nouns';
  if (rungs.length) out.push({ id: 'articles', title: GROUP_TITLES.articles, detail: `${rungs.length} cards: ${steps(rungs)}, each asking ${TENSE_QUESTIONS} ${what}, typed`, count: rungs.length });
  const points = GRAMMAR_STEPS.filter((s) => s.language === language);
  if (points.length) out.push({ id: 'grammar', title: GROUP_TITLES.grammar, detail: `${points.length} ${points.length === 1 ? 'card' : 'cards'}, one per grammar point: a lesson, then short sentences said with words from your deck`, count: points.length });
  for (const kind of TALK_KINDS) {
    const units = TALK_STEPS.filter((s) => s.group === kind && s.language === language).length;
    if (units) out.push({ id: kind, title: GROUP_TITLES[kind], detail: `${units} cards, one per course unit: ${TALK_DETAIL[kind]}`, count: units });
  }
  for (const theme of FRAME_THEMES) {
    // A frame a grammar point's card asks gets no card of its own.
    const frames = FRAMES_STEPS.filter((s) => s.language === language && s.theme === theme.id && !frameStepPoint(s));
    if (frames.length) out.push({ id: frameGroupId(theme.id), title: `${GROUP_TITLES.frames}: ${theme.title}`, detail: `${frames.length} ${frames.length === 1 ? 'card' : 'cards'}, one per sentence pattern, each said with words from your deck`, count: frames.length });
  }
  if (SPELL_LANGUAGES.includes(language)) out.push({ id: 'spelling', title: GROUP_TITLES.spelling, detail: `Type words you know well. ${SPELL_CARDS_A_DAY} new a day while cards are added automatically`, count: 0 });
  return out;
}

/**
 * The languages whose Skill cards offer Sentence frames: every app language but English, which the frames are asked in.
 * The app has patterns for each, and the learner writes more of their own (New frame, on the Sentence frames screen),
 * or Claude does (add_frames); their cards are added like the app's, with
 * Add now or by the server's automatic adding. English still gets the screen where it has a frame (one added through the MCP).
 */
export const FRAME_LANGUAGES: readonly Language[] = LANGUAGE_ORDER.filter((l) => l !== 'en');

/** What Skill cards' Sentence frames row says for a language ("12 frames in 3 themes"); undefined where it has no row. */
export function framesRowDetail(language: Language): string | undefined {
  const themes = skillGroups(language).filter((g) => frameGroupTheme(g.id));
  if (!themes.length) return undefined;
  const n = themes.reduce((sum, g) => sum + g.count, 0);
  return `${n} ${n === 1 ? 'frame' : 'frames'} in ${themes.length} ${themes.length === 1 ? 'theme' : 'themes'}`;
}

/** A skill card's two sides as Review draws them natively (`skillCardOf`): the same facts as the note's Front and Back, as the blocks every card is drawn from. */
export interface SkillFace { front: RenderedSide['blocks']; back: RenderedSide['blocks']; frontSpeak?: string; backSpeak?: string }

export interface SkillDraft {
  fields: { Front: string; Back: string };
  /** The card as drawn natively. A note whose Front isn't found among these (one the learner rewrote) is drawn from its HTML instead. */
  face?: SkillFace;
  tags: string[];
  /** Added suspended: a drill step whose step before hasn't settled yet. */
  suspended: boolean;
}

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** A Thai play button: the phone's voice reads `text` (Anki's [anki:tts], so Anki on a computer reads it too). */
const thaiSpeech = (text: string) => `<div>[anki:tts lang=th_TH]${esc(text)}[/anki:tts]</div>`;

/** The same for a language with a locale of the phone's voice (`LANGUAGES[language].speech`, "pl-PL"); Anki writes it "pl_PL". */
const speechTag = (text: string, locale: string) => `<div>[anki:tts lang=${locale.replace('-', '_')}]${esc(text)}[/anki:tts]</div>`;

const TTS_DIV = /<div>\[anki:tts[^\]]*\][\s\S]*?\[\/anki:tts\]<\/div>/g;

/** A skill card's Front with its [anki:tts] tags taken out. */
export const withoutSkillTts = (front: string): string => front.replace(TTS_DIV, '');

/**
 * How a skill card that is no drill's counts as already added (`alreadyAdded`, and skills.py's `front_key`): the text of the
 * Front's first block, which is the thing the card is about (the letter, the noun, the step's title).
 * Not the whole Front, so that restyling a card or rewording its question never makes the deck's existing
 * cards look missing and written a second time, and not counting [anki:tts] tags either, so audio added
 * to a card later doesn't. Every Front opens with that block, on its own, with no block inside it
 * (`tests/tools/skills.test.ts` holds each language's keys to being unique).
 */
export const skillFrontKey = (front: string): string => {
  const lead = withoutSkillTts(front).match(/^\s*<div[^>]*>([\s\S]*?)<\/div>/);
  return (lead ? lead[1] : front).replace(/<[^>]+>/g, '').trim();
};

/**
 * The look of a skill card's sides. A Basic note type carries the learner's own CSS and a card can't tell
 * which theme it is shown in, so every value is inline and works on a light and a dark card: a neutral
 * gray tint for a tile or a panel, and the text's own color dimmed for a quiet line.
 */
const NEUTRAL_TINT = 'rgba(128,128,128,.16)';
const quiet = (html: string, extra = '', cls = '') => `<div${cls ? ` class="${cls}"` : ''} style="opacity:.65;font-size:.85em;${extra}">${html}</div>`;
/** The look of the neutral tile a card's subject sits in. */
const tileStyle = (px: number) =>
  `display:inline-block;min-width:${Math.round(px * 1.5)}px;padding:${Math.round(px * 0.2)}px ${Math.round(px * 0.4)}px;border-radius:${Math.round(px * 0.4)}px;background:${NEUTRAL_TINT};font-size:${px}px;line-height:1.2`;
/** The thing a card asks about, large in a neutral tile, as the first block of its Front (it is the card's key). */
const tile = (text: string, px: number) => `<div style="${tileStyle(px)}">${esc(text)}</div>`;
/** The same tile to put inside a Front's first block, which can't hold another block (`skillFrontKey`). */
const inlineTile = (text: string, px: number) => `<span style="${tileStyle(px)}">${esc(text)}</span>`;
/** A small label and the line that follows it, in a box: what the card asks, set apart from what it shows. */
const askBox = (label: string, line: string) =>
  `<div class="${SKILL_ASK_CLASS}" style="display:inline-block;margin-top:14px;padding:10px 16px;border-radius:14px;background:${NEUTRAL_TINT}"><div style="opacity:.65;font-size:.65em;font-weight:700;letter-spacing:.06em;text-transform:uppercase">${esc(label)}</div><div>${esc(line)}</div></div>`;
/** A rounded pill, tinted with `color` where one is given: the answer's headline. */
const pill = (text: string, color?: string) => {
  const rgb = color && /^#[0-9a-f]{6}$/i.test(color) ? [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)).join(',') : undefined;
  return `<div><span style="display:inline-block;padding:6px 18px;border-radius:999px;background:${rgb ? `rgba(${rgb},.18)` : NEUTRAL_TINT};${color ? `color:${color};` : ''}font-weight:700;font-size:1.1em">${esc(text)}</span></div>`;
};

/** A Which word fits card's back on Anki on the computer, where there's no drill: each word's rule, to check a sentence against. Nothing for another step. */
function contrastRules(step: DrillStep): string {
  if (step.group !== 'contrast') return '';
  if ((step as ContrastStep).own) return [IMPERFECTIVE_RULE, PERFECTIVE_RULE].map((r) => `<div>${esc(r)}</div>`).join('');
  const set = contrastSet((step as ContrastStep).set)?.set;
  return set ? set.words.map((w) => `<div><b>${esc(w.word)}</b>${w.roman ? ` (${esc(w.roman)})` : ''}: ${esc(w.rule)}</div>`).join('') : '';
}

/** A frames card's back on Anki on the computer, where there's no drill: the pattern as the language says it, to check against. Nothing for another step. */
function frameRules(step: DrillStep): string {
  if (step.group !== 'frames') return '';
  const s = step as FramesStep;
  const pattern = givenPattern(s.language, s.frame);
  return pattern ? patternRules(pattern.text, pattern.roman) : '';
}

/**
 * A grammar card's back on Anki on the computer: its plain patterns, to check a sentence against, as given for any
 * speaker (`givenPattern`), so the back doesn't change with Speaking about yourself. Nothing for another step.
 */
function grammarRules(step: DrillStep): string {
  if (step.group !== 'grammar') return '';
  const s = step as GrammarStep;
  return FRAMES.flatMap((f) => {
    const p = givenPattern(s.language, f.id);
    return p?.point === s.point && !p.later ? [patternRules(p.text, p.roman)] : [];
  }).join('');
}

/** A Hearing sounds card's back on Anki on the computer: what to listen for, then its pairs, for someone to say one word of each. Nothing for another step. */
function hearingRules(step: DrillStep): string {
  if (step.group !== 'hearing') return '';
  const { language, sound } = step as HearingStep;
  return [...cardTips(language, sound), ...cardSets(language, sound).map((s) => s.words.map((w) => `${w.word} (${w.meaning})`).join(', '))].map((line) => `<div>${esc(line)}</div>`).join('');
}

/** A Picture card's back on Anki on the computer: the language's words for on, under and in. Nothing for another step. */
function pictureRules(step: DrillStep): string {
  const rules = step.group === 'picture' ? SCENE_LANGUAGES[(step as PictureStep).language] : undefined;
  return rules ? RELATIONS.map((r) => `<div><b>${esc(rules.relations[r][0]!)}</b> (${r})</div>`).join('') : '';
}

/** A pattern and its romanization, the gap shown as ___, for a frames card's back. */
export const patternRules = (text: string, roman: string | undefined): string =>
  `<div><b>${esc(text.replace(GAP, SLOT_MARK))}</b>${roman ? ` (${esc(roman.replace(GAP, SLOT_MARK))})` : ''}</div>`;

/**
 * A drill card's two sides. The language leads the front, so the same step for two languages isn't the same first field.
 * skillCatalog.ts writes the frames card's sides out of these for the server, which builds the learner's frames' cards.
 */
export const drillFront = (languageName: string, groupTitle: string, title: string, selfCheck: string): string =>
  `<div><b>${esc(drillName(languageName, groupTitle, title))}</b></div><div>${esc(selfCheck)}</div>`;
const drillName = (languageName: string, groupTitle: string, title: string): string => `${languageName} · ${groupTitle}: ${title}`;
/** A drill card's name as its step is called now: its Front keeps the title it was added under. */
export const drillCardName = (drill: { step: DrillStep; language: Language }): string => drillName(LANGUAGES[drill.language].name, GROUP_TITLES[drill.step.group], drill.step.title);
export const drillBack = (rules: string): string => `${rules}<div>Rate how it went. In Franki this card is a short drill.</div>`;
/** A drill card's tags: what it is, which step, and which language. */
export const drillTags = (stepId: string, language: string): string[] => [SKILL_TAG, `${SKILL_DRILL_TAG}${stepId}`, `${SKILL_TAG}::lang::${language}`];

/**
 * Which drill step's card in which language a note's tags make it, or undefined for a card that is no drill's (a letter, a
 * counted noun). Skills.py's `drill_key`. A step's title is reworded now and then ("θα (will, would)" became "θα (will)"), and
 * a drill card found by its Front was then written a second time.
 */
export function drillKey(tags: readonly string[]): string | undefined {
  const lower = tags.map((t) => t.toLowerCase());
  const step = lower.find((t) => t.startsWith(SKILL_DRILL_TAG));
  const language = lower.find((t) => t.startsWith(`${SKILL_TAG}::lang::`));
  return step && language ? `${step} ${language}` : undefined;
}

/** The small tag over a native skill card's question: its group, as a drill card's chip reads. */
const groupChip = (title: string): RenderedSide['blocks'][number] => ({ role: 'chips', text: title, chips: [title] });
/** What a native skill card asks, set under the question and left off the answer (`askOnly`, as the page's `skill-ask` class is). */
const ask = (text: string): RenderedSide['blocks'][number] => ({ role: 'sense', text, askOnly: true });

const FACE_GROUPS = ['consonants', 'vowels', 'letters', 'classifiers', 'cases'] as const;
const faceCache = new Map<string, Map<string, SkillFace>>();

/**
 * A skill card drawn natively, as a word card is (Review), or undefined for a note it doesn't know: a drill card, which has its own
 * face, or a card whose Front was rewritten, which keeps its page. Found the way `skillUpgrades` finds a card's current text,
 * by the Front's key among the drafts its language and group write, so the page and the native card say the same thing.
 */
export function skillCardOf(note: Note): RenderedCard | undefined {
  if (!note.tags.includes(SKILL_TAG)) return undefined;
  const group = FACE_GROUPS.find((g) => note.tags.includes(`${SKILL_TAG}::${g}`));
  const language = LANGUAGE_ORDER.find((l) => note.tags.includes(`${SKILL_TAG}::lang::${l}`));
  if (!group || !language) return undefined;
  const cacheKey = `${language}:${group}`;
  let faces = faceCache.get(cacheKey);
  if (!faces) {
    faces = new Map(skillDrafts(language, LANGUAGES[language].name, [group]).flatMap((d): [string, SkillFace][] => (d.face ? [[skillFrontKey(d.fields.Front), d.face]] : [])));
    faceCache.set(cacheKey, faces);
  }
  const face = faces.get(skillFrontKey(note.fields.Front ?? ''));
  if (!face || /\[sound:/.test(`${note.fields.Front}${note.fields.Back}`)) return undefined;
  return { front: { blocks: face.front, ...(face.frontSpeak ? { speak: face.frontSpeak } : {}) }, back: { blocks: face.back, speak: face.backSpeak }, speechLang: LANGUAGES[language].speech, normalSpeed: true };
}

/**
 * A letter's sound or name card (thai/letterQuiz.ts). The first block is the card's key (`skillFrontKey`), so it
 * holds what tells it from the Consonant classes and Vowel length cards of the same letter: a hidden word.
 */
function letterDraft(q: LetterQuestion, lang: string): SkillDraft {
  const { consonant: c, vowel: v } = q;
  const letter = questionLetter(q);
  const tags = [SKILL_TAG, `${SKILL_TAG}::letters`, lang];
  const rare = c?.rarity === 'obsolete' ? 'No longer used' : c?.rarity === 'uncommon' ? 'Rare' : undefined;
  const lines = c
    ? [`${c.word}, ${c.meaning}`, c.final ? `At the end: ${c.final}` : 'Never ends a syllable', ...(rare ? [rare] : [])]
    : [`${v!.long ? 'Long' : 'Short'} vowel`, `${v!.example.text} (${v!.example.roman}), ${v!.example.meaning}`];
  const detail = lines.map((line) => quiet(esc(line), 'font-size:1em;')).join('');
  const said = c ? c.say : v!.shown;
  const title = c ? c.name : vowelSyllable(v!);
  const detailBlocks = lines.map((text) => ({ text }));
  if (q.kind === 'sound') {
    const sound = c ? startSound(c) : v!.sound;
    return {
      fields: {
        Front: `<div>${inlineTile(letter, 64)}<span style="display:none">sound</span></div>${quiet(askSound(q), 'font-size:1em;margin-top:8px;', SKILL_ASK_CLASS)}`,
        Back: `${pill(sound)}<div style="margin-top:10px"><b>${esc(title)}</b></div>${thaiSpeech(said)}${detail}`,
      },
      face: {
        front: [groupChip(LETTERS_TITLE), { text: letter, emphasis: true }, ask(askSound(q))],
        back: [{ role: 'answerPill', text: sound }, { role: 'transliteration', text: title, tones: true }, ...detailBlocks], backSpeak: said,
      },
      tags,
      suspended: false,
    };
  }
  const prompt = namePrompt(q);
  return {
    fields: {
      Front: `<div><b>${esc(prompt.title)}</b><br>${esc(prompt.sub)}</div>${thaiSpeech(prompt.say)}${quiet(askName(q), 'font-size:1em;margin-top:8px;', SKILL_ASK_CLASS)}`,
      Back: `${tile(letter, 64)}${thaiSpeech(said)}${detail}`,
    },
    face: {
      front: [groupChip(LETTERS_TITLE), { role: 'transliteration', text: prompt.title, tones: true }, { role: 'meaning', text: prompt.sub, emphasis: true }, ask(askName(q))], frontSpeak: prompt.say,
      back: [{ text: letter, emphasis: true }, ...detailBlocks], backSpeak: said,
    },
    tags,
    suspended: false,
  };
}

/** The notes adding `groups` in `language` writes, in order. */
export function skillDrafts(language: Language, languageName: string, groups: SkillGroup[]): SkillDraft[] {
  const lang = `${SKILL_TAG}::lang::${language}`;
  const drafts: SkillDraft[] = [];
  for (const group of groups) {
    if (group === 'consonants') {
      if (language !== 'th') continue;
      for (const c of CONSONANTS) {
        drafts.push({
          fields: {
            Front: `${tile(c.letter, 64)}${quiet('Which class?', 'font-size:1em;', SKILL_ASK_CLASS)}`,
            Back: `${pill(`● ${CLASS_NAMES[c.cls]} class`, CLASS_COLORS[c.cls])}<div style="margin-top:10px"><b>${esc(c.name)}</b> · ${esc(c.word)}</div>${thaiSpeech(c.say)}${quiet(esc(c.meaning))}`,
          },
          face: {
            front: [groupChip(`Consonant classes`), { text: c.letter, emphasis: true }, ask('Which class?')],
            back: [{ role: 'answerPill', text: `● ${CLASS_NAMES[c.cls]} class`, color: CLASS_COLORS[c.cls] }, { role: 'transliteration', text: c.name, tones: true }, { text: c.word }, { text: c.meaning }], backSpeak: c.say,
          },
          tags: [SKILL_TAG, `${SKILL_TAG}::consonants`, lang],
          suspended: false,
        });
      }
      continue;
    }
    if (group === 'vowels') {
      if (language !== 'th') continue;
      for (const v of VOWELS) {
        const [sound, ...why] = vowelSteps(v);
        drafts.push({
          fields: {
            Front: `${tile(v.shown, 64)}${quiet('Short or long?', 'font-size:1em;margin-top:8px;', SKILL_ASK_CLASS)}`,
            Back: `${pill(v.long ? 'Long' : 'Short')}<div style="margin-top:10px">${esc(vowelSyllable(v))} · ${esc(sound)}</div>${thaiSpeech(v.shown)}${why.length ? `<div>${esc(why.join(' '))}</div>` : ''}`,
          },
          face: {
            front: [groupChip('Vowel length'), { text: v.shown, emphasis: true }, ask('Short or long?')],
            back: [{ role: 'answerPill', text: v.long ? 'Long' : 'Short' }, { role: 'transliteration', text: vowelSyllable(v), tones: true }, { text: sound }, ...(why.length ? [{ text: why.join(' ') }] : [])], backSpeak: v.shown,
          },
          tags: [SKILL_TAG, `${SKILL_TAG}::vowels`, lang],
          suspended: false,
        });
      }
      continue;
    }
    if (group === 'letters') {
      if (language === 'th') drafts.push(...letterCardOrder().map((q) => letterDraft(q, lang)));
      continue;
    }
    if (group === 'classifiers') {
      const counting = COUNTING[language];
      const cls = CLASSIFIER_NAMES[language];
      if (!counting || !cls || RETIRED_GROUPS[language]?.includes('classifiers')) continue;
      counting.nouns.forEach((noun, i) => {
        const said = counting.say(i, 3).everyday;
        const rule = counting.rule(i, 3);
        const counter = counting.counterWord?.(i);
        const speaks = language === 'th';
        // Every language with counters is read in its own voice. Japanese is read from its kana, since a voice can read a number with its counter wrongly in kanji.
        const locale = LANGUAGES[language].speech;
        const spoken = (p: { text: string; roman?: string }) => (counting.pickByReading && p.roman ? p.roman : p.text);
        const saidSpoken = spoken(said);
        // The front is silent: hearing the noun before counting it gives away how it is said, and the answer is what's recalled. The back reads the counted phrase.
        // The rule is a sentence about this counter ("คน (khon) counts people.") and then the one about word order every noun shares: the
        // first is the panel, in bold at the counter it opens with, and the second is a quiet line under it.
        const [what, ...order] = rule ? rule.split(/(?<=\.) /) : [];
        const whatHtml = what && counter && what.startsWith(counter) ? `<b>${esc(counter)}</b>${esc(what.slice(counter.length))}` : what ? esc(what) : '';
        const ruleHtml = whatHtml ? `<div style="margin-top:14px;padding:12px 14px;border-radius:14px;background:${NEUTRAL_TINT};text-align:left">${whatHtml}${order.length ? quiet(esc(order.join(' ')), 'margin-top:4px;font-size:.75em;') : ''}</div>` : '';
        drafts.push({
          fields: {
            Front: `<div style="display:inline-block;font-size:44px;line-height:1.3">${esc(noun.cue.text)}</div>${noun.cue.roman ? quiet(esc(noun.cue.roman), 'font-size:1em;') : ''}${quiet(esc(noun.meaning), 'margin-top:8px;')}<div>${askBox('Count it', countAsk(noun.meaning))}</div>`,
            Back: `<div style="font-size:1.5em;font-weight:700">${esc(said.text)}</div>${speechTag(saidSpoken, locale)}${said.roman ? quiet(esc(said.roman), 'font-size:1em;') : ''}${ruleHtml}`,
          },
          face: {
            front: [groupChip(cls.title), { text: noun.cue.text, emphasis: true }, ...(noun.cue.roman ? [{ role: 'transliteration' as const, text: noun.cue.roman, tones: speaks }] : []), { role: 'meaning', text: noun.meaning, emphasis: true }, ask(countAsk(noun.meaning))],
            back: [{ text: said.text, emphasis: true }, ...(said.roman ? [{ role: 'transliteration' as const, text: said.roman, tones: speaks }] : []), ...(what ? [{ role: 'note' as const, text: [what, ...order].join(' ') }] : [])],
            backSpeak: saidSpoken,
          },
          tags: [SKILL_TAG, `${SKILL_TAG}::classifiers`, lang],
          suspended: false,
        });
      });
      continue;
    }
    if (group === 'cases') {
      const cases = CASE_LANGUAGES[language];
      if (!cases) continue;
      // The meaning waits behind a tap, on the answer too (the owner's choice, 2 January 2027, over opening it with the answer):
      // seeing it gives away the word's own card later.
      for (const g of cases.governors) {
        // The rule is "przez takes the accusative." and then, where there are any, "So do na, za.": the second is a quiet line.
        const [head, ...also] = caseRule(cases, g).split(/(?<=\.) /);
        const locale = LANGUAGES[language].speech;
        drafts.push({
          fields: {
            Front: `<div style="font-size:48px;line-height:1.2"><b>${esc(governorId(g))}</b></div><details style="margin-top:8px"><summary style="opacity:.65;font-size:.85em">${SHOW_MEANING}</summary>${quiet(esc(g.meaning))}</details>${quiet('Which case does it take?', 'font-size:1em;margin-top:14px;', SKILL_ASK_CLASS)}`,
            Back: `${pill(caseName(g.case))}<div style="margin-top:10px">${esc(head)}</div>${also.length ? quiet(esc(also.join(' ')), 'font-size:1em;') : ''}<div style="margin-top:14px;font-size:1.2em">${esc(g.example.text)}</div>${speechTag(g.example.text, locale)}${quiet(esc(g.example.translation), 'font-size:1em;')}`,
          },
          face: {
            front: [groupChip('Which case'), { text: governorId(g), emphasis: true }, { role: 'meaning', text: g.meaning, emphasis: true, tapLabel: SHOW_MEANING, tapOnly: true }, ask('Which case does it take?')],
            back: [{ role: 'answerPill', text: caseName(g.case) }, { text: head }, ...(also.length ? [{ text: also.join(' ') }] : []), { text: g.example.text, role: 'example' }, { text: g.example.translation, role: 'exampleTranslation', tapLabel: 'Show translation' }],
            backSpeak: g.example.text,
          },
          tags: [SKILL_TAG, `${SKILL_TAG}::cases`, lang],
          suspended: false,
        });
      }
      continue;
    }
    // A frames theme is its own group, of the one drill group `frames`: only its own steps are written.
    const theme = frameGroupTheme(group);
    const drillGroup = (theme ? 'frames' : group) as DrillGroup;
    if (!hasDrills(drillGroup, language)) continue;
    for (const step of DRILL_STEPS.filter((s) => s.group === drillGroup && stepIn(s, language) && (!theme || (s as FramesStep).theme === theme) && !frameStepPoint(s))) {
      drafts.push({
        fields: { Front: drillFront(languageName, GROUP_TITLES[drillGroup], step.title, step.selfCheck), Back: drillBack(`${contrastRules(step)}${frameRules(step)}${grammarRules(step)}${hearingRules(step)}${pictureRules(step)}`) },
        tags: drillTags(step.id, language),
        suspended: stepWaits(step, language),
      });
    }
  }
  return drafts;
}

/**
 * The groups whose cards have been restyled since they were first written. Existing cards of these are
 * rewritten to the current text (`skillUpgrades`), found by `skillFrontKey`, which is why restyling a front
 * doesn't add the card a second time.
 */
export const UPGRADED_GROUPS: SkillGroup[] = ['consonants', 'vowels', 'classifiers', 'cases'];

/**
 * The skill notes in `notes` of an upgraded group whose text is out of date, each with the fields it
 * should have. A note with a recording in it (`[sound:...]`) is left alone, since rewriting the field would
 * lose the file's place, and so is one whose first block was changed by hand (its key matches no card). An
 * [anki:tts] tag the old card had and the new one doesn't is kept. Skills.py's `stale_notes` does the same.
 */
export function skillUpgrades(notes: Iterable<Note>): { note: Note; fields: { Front: string; Back: string } }[] {
  const wanted = new Map<Language, Map<string, SkillDraft>>();
  const out: { note: Note; fields: { Front: string; Back: string } }[] = [];
  for (const note of notes) {
    if (note.model !== SKILL_NOTE_TYPE || !note.tags.includes(SKILL_TAG) || drillOfTags(note.tags)) continue;
    const lang = note.tags.find((t) => t.startsWith(`${SKILL_TAG}::lang::`))?.slice(`${SKILL_TAG}::lang::`.length);
    const language = LANGUAGE_ORDER.find((l) => l === lang);
    const { Front = '', Back = '' } = note.fields;
    if (!language || /\[sound:/.test(Front + Back)) continue;
    if (!wanted.has(language)) wanted.set(language, new Map(skillDrafts(language, LANGUAGES[language].name, UPGRADED_GROUPS).map((d) => [skillFrontKey(d.fields.Front), d])));
    const draft = wanted.get(language)!.get(skillFrontKey(Front));
    // A counter card's front is silent on purpose (hearing the noun gives away how it is said), so audio an older version put there is dropped, not kept.
    const silent = note.tags.includes(`${SKILL_TAG}::classifiers`);
    const audible = silent && Front.search(TTS_DIV) >= 0;
    if (!draft || (!audible && withoutSkillTts(Front) === withoutSkillTts(draft.fields.Front) && Back === draft.fields.Back)) continue;
    const kept = silent || draft.fields.Front.includes('[anki:tts') ? '' : (Front.match(TTS_DIV) ?? []).join('');
    out.push({ note, fields: { Front: draft.fields.Front + kept, Back: draft.fields.Back } });
  }
  return out;
}

/** The notes for the words the drill groups in `groups` need that the deck may lack (the months for dates, the number words for numbers...). The caller leaves out the ones it has. */
export function skillWordDrafts(language: Language, groups: SkillGroup[]): SkillWordDraft[] {
  return wordDrafts(language, groups.filter((g): g is DrillGroup => (g === 'time' || g === 'numbers' || g === 'dates' || g === 'money' || g === 'counting' || g === 'order') && hasDrills(g, language)));
}

/** The drill a note's tags make it, with its language; undefined for any other note. */
export function drillOfTags(tags: readonly string[]): { step: DrillStep; language: Language } | undefined {
  if (!tags.includes(SKILL_TAG)) return undefined;
  const step = tags.map((t) => t.startsWith(SKILL_DRILL_TAG) ? drillStep(t.slice(SKILL_DRILL_TAG.length)) : undefined).find(Boolean);
  const language = tags.map((t) => t.startsWith(`${SKILL_TAG}::lang::`) ? t.slice(`${SKILL_TAG}::lang::`.length) : undefined)
    .find((l): l is Language => !!l && (LANGUAGE_ORDER as string[]).includes(l));
  return step && language ? { step, language } : undefined;
}

/** A skill card's place for releasing the next step: its drill step and language, whether it's suspended, and whether it has settled. */
export interface SkillCardState {
  id: string;
  stepId: string;
  language: Language;
  suspended: boolean;
  /** Started and scheduled a week or more out (the progress gate's line, src/core/progress.ts). */
  settled: boolean;
  /** What its step waits for in the deck, said for a person (`stepNeeds`, `stillNeeded`). */
  missing?: readonly string[];
  /** The deck's skill cards are paused (Skill cards switched off): nothing is released or held back. */
  paused?: boolean;
  /** Stopped or covered (`setAsideOf`): it stays suspended whatever the ladder or its words say. */
  setAside?: SetAside;
  /** Never reviewed yet (a new card): a frames card released but not yet started holds a place in `FRAMES_AT_ONCE`. */
  fresh?: boolean;
  /** A grammar point's card whose missing words are in the deck, to be learned yet (`wordsToCome`): it will start, so what comes after it waits. */
  coming?: boolean;
  /** How many grammar points its deck may have waiting to be started: its New drill cards a day (`drillsPerDay`), one when not given. */
  atOnce?: number;
  /** A grammar point's place among those the learner was last corrected on, newest first (`correctedPlace`): it starts ahead of its turn. */
  corrected?: number;
  /** A Listening or Replying card with nothing on this phone to ask yet (unitTalkStorage.ts): it waits for the server to have written it. */
  unwritten?: boolean;
}

/**
 * How many frames cards a language may have released and not yet started at a time. Frames depend on nothing but the
 * deck's words, so without this every one of them would be released in the first session and arrive as ten new cards
 * together. A new one is released once one of these has been reviewed, so the pace follows the learner's own studying
 * and needs no day counter.
 */
export const FRAMES_AT_ONCE = 2;

/** And how many of each kind of a course's unit cards: one Listening and one Replying, so a learner some units in doesn't get every earlier unit's at once. */
export const TALKS_AT_ONCE = 1;

/**
 * The grammar card a card waits for because it teaches the case or tense asked: a typed drill's own, or the one a
 * sentence puts its word in ("Boję się ___" asks for a genitive). Not for a sentence the language's course teaches before
 * that lesson, as a phrase ("Thank you for the ___" in Polish's first unit). A Which word fits set's is the lesson that
 * explains its choice, where it names one (`ContrastSet.lesson`).
 */
export function lessonBefore(step: DrillStep, language: Language): string | undefined {
  if (isFormStep(step)) return lessonStepId(step.language, step.tense);
  if (step.group === 'contrast') {
    const point = contrastSet((step as ContrastStep).set)?.set.lesson;
    return point && `${GRAMMAR_STEP_PREFIX}${point}`;
  }
  const form = step.group === 'frames' ? frameSaying(language, (step as FramesStep).frame)?.pattern.form : undefined;
  const lesson = form && lessonStepId(language, form.split(' · ')[0]);
  if (!lesson) return undefined;
  const [unit, taught] = [courseUnitOf(language, step.id), courseUnitOf(language, lesson)];
  return unit !== undefined && taught !== undefined && unit < taught ? undefined : lesson;
}

/** A lesson not yet answered that can still start: one the learner stopped, or whose words the deck doesn't have, never holds anything back. */
const ahead = (o: SkillCardState): boolean => !o.settled && o.fresh !== false && !o.setAside && !cantStart(o);

/**
 * Whether a card waits for grammar: a typed case or tense drill, a sentence that asks for one, or a choice a lesson
 * explains, for that lesson, where the deck has its card; and a point not started yet for the ones it is built on.
 * A choice waits even for a lesson that can't start for want of words: its own sentences need none from the deck, so in a
 * new deck it would come first of all, before anything had said what the choice is.
 */
function waitsForGrammar(step: DrillStep, c: SkillCardState, cards: readonly SkillCardState[]): boolean {
  const lesson = lessonBefore(step, c.language);
  const untaught = (o: SkillCardState) => ahead(o) || (step.group === 'contrast' && cantStart(o) && o.fresh !== false && !o.setAside);
  if (lesson && cards.some((o) => o.language === c.language && o.stepId === lesson && !o.paused && untaught(o))) return true;
  return c.fresh !== false && neededPoints(c, cards).length > 0;
}

/**
 * The suspended cards to release: a step whose step before, in the same language, has settled, or a
 * first step that waits only for words; either one only once the deck knows the words it needs.
 */
export function releasable(cards: readonly SkillCardState[]): string[] {
  const earlierUnit = (o: SkillCardState, c: SkillCardState) => { const unit = courseUnitOf(o.language, o.stepId); return unit !== undefined && unit !== courseUnitOf(c.language, c.stepId); };
  const settled = new Set(cards.filter((c) => c.settled).map((c) => `${c.language}|${c.stepId}`));
  const ready = cards.filter((c) => {
    if (!c.suspended || c.paused || c.setAside || c.missing?.length) return false;
    const step = drillStep(c.stepId);
    if (!step) return false;
    if (isTalkStep(step)) return !c.unwritten;
    if (waitsForGrammar(step, c, cards)) return false;
    if (step.after) return settled.has(`${c.language}|${step.after}`);
    // A grammar point starts once every point before it in the language has been answered at least once (`fresh` false, so it is being learned or settled), or can't start for want of words (so one stuck point doesn't hold the rest).
    // A later unit's point also waits for one whose words are still being learned (`coming`). A point with one pattern needs four words where one with four needs three, so passing over those taught the Polish negative of Unit 4 first of all, before the accusative of Unit 3 it changes. Points of one unit don't hold each other, or a unit's first lesson could wait on its hardest words.
    // Waiting for a settled review a week out chained a unit's points one week apart; answering the one before keeps new grammar cards to as many as a day starts (`atOnce`) without that wait.
    // A point waiting for the ones it is built on (`neededPoints`) is passed over too, and comes next once they have settled: that can take a month, and holding the rest for it stopped all of a course's grammar that long.
    // One the learner was just corrected on doesn't wait its turn: they already try to say it, so its lesson comes next, as many at once as a day starts. It does wait for the points it is built on, above.
    if (step.group === 'grammar' && c.corrected !== undefined) {
      const sooner = cards.filter((o) => o.language === c.language && o.corrected !== undefined && o.id !== c.id && (o.suspended ? o.corrected < c.corrected! && !o.paused && !o.setAside && !o.missing?.length && !neededPoints(o, cards).length : o.fresh && !o.setAside));
      if (sooner.length < Math.max(1, c.atOnce ?? 1)) return true;
    }
    if (step.group === 'grammar') {
      const order = GRAMMAR_STEPS.filter((s) => s.language === c.language).map((s) => s.id);
      const before = new Set(order.slice(0, Math.max(0, order.indexOf(step.id))));
      const waiting = cards.filter((o) => o.language === c.language && before.has(o.stepId) && ahead(earlierUnit(o, c) ? o : { ...o, coming: false }) && !neededPoints(o, cards).length);
      return waiting.length < Math.max(1, c.atOnce ?? 1) && !waiting.some((o) => o.coming && !!o.missing?.length);
    }
    // A language's first tense waits only for verbs, which `missing` has already said it has.
    if (isFormStep(step) || step.group === 'articles' || step.group === 'picture') return true;
    return stepNeeds(step.id, c.language).length > 0 || !!lessonBefore(step, c.language);
  });
  // Frames come a few at a time, in the order the language's course teaches them, then of `FRAMES`, after the ones already released and not yet started.
  const isFrames = (c: SkillCardState) => drillStep(c.stepId)?.group === 'frames';
  const used = new Map<string, number>();
  for (const c of cards) if (isFrames(c) && !c.suspended && c.fresh && !c.paused && !c.setAside) used.set(c.language, (used.get(c.language) ?? 0) + 1);
  const taught = (c: SkillCardState) => courseFramePosition(c.language, (drillStep(c.stepId) as FramesStep).frame) ?? Number.MAX_SAFE_INTEGER;
  const order = (c: SkillCardState) => stepPlaces.get(c.stepId) ?? -1;
  const allowed = new Set<string>();
  for (const c of ready.filter(isFrames).sort((a, b) => taught(a) - taught(b) || order(a) - order(b))) {
    if ((used.get(c.language) ?? 0) >= FRAMES_AT_ONCE) continue;
    used.set(c.language, (used.get(c.language) ?? 0) + 1);
    allowed.add(c.id);
  }
  // Listening and Replying cards the same way, a unit at a time in the course's order.
  const kindOf = (c: SkillCardState) => { const step = drillStep(c.stepId); return step && isTalkStep(step) ? `${c.language}|${step.group}` : undefined; };
  const waiting = new Map<string, number>();
  for (const c of cards) { const kind = kindOf(c); if (kind && !c.suspended && c.fresh && !c.paused && !c.setAside) waiting.set(kind, (waiting.get(kind) ?? 0) + 1); }
  for (const c of ready.filter(kindOf).sort((a, b) => order(a) - order(b))) {
    const kind = kindOf(c)!;
    if ((waiting.get(kind) ?? 0) >= TALKS_AT_ONCE) continue;
    waiting.set(kind, (waiting.get(kind) ?? 0) + 1);
    allowed.add(c.id);
  }
  return ready.filter((c) => !(isFrames(c) || kindOf(c)) || allowed.has(c.id)).map((c) => c.id);
}

/**
 * The live cards to hold back: a step that waits for words whose words the deck doesn't know yet, started
 * or not. A deck got its steps live before they waited for words (or while a word had only been seen), and
 * a learner can unsuspend one; holding it again keeps a drill from asking about words not known. Released
 * again by `releasable` once the words are known, so a step the learner suspended by hand while it waits
 * for words comes back then too: the pause switch is the way to stop a deck's skill cards.
 * One not started yet is held too while the grammar it waits for isn't known (`waitsForGrammar`): it came up before it
 * waited for that. One already started stays, whatever the learner has forgotten since.
 */
export function holdable(cards: readonly SkillCardState[]): string[] {
  // A Listening or Replying card is held only before it's started: its unit's words are started once and stay so.
  const early = (c: SkillCardState) => { const step = c.fresh ? drillStep(c.stepId) : undefined; return !!step && (isTalkStep(step) ? !!c.missing?.length : waitsForGrammar(step, c, cards)); };
  return cards.filter((c) => !c.suspended && !c.paused && !c.setAside && (early(c) || !!c.missing?.length && (stepNeeds(c.stepId, c.language).length > 0 || c.stepId.startsWith(GRAMMAR_STEP_PREFIX) || c.stepId.startsWith(TENSE_STEP_PREFIX) || c.stepId.startsWith(CASE_STEP_PREFIX) || c.stepId.startsWith(ARTICLE_STEP_PREFIX) || c.stepId.startsWith(PICTURE_STEP_PREFIX)))).map((c) => c.id);
}

/** The later steps of `stepId`'s ladder that ask everything it does (`coversEarlier`), nearest first. */
export function coveringSteps(stepId: string): readonly DrillStep[] {
  const step = drillStep(stepId);
  if (!step) return [];
  let found = covering.get(stepId);
  if (!found) {
    const ladder = DRILL_STEPS.filter((s) => s.group === step.group);
    covering.set(stepId, found = ladder.slice(ladder.indexOf(step) + 1).filter((s) => s.coversEarlier));
  }
  return found;
}

/**
 * The cards to set aside as covered: a step a later one of its ladder covers, once that one has settled
 * in the same language. Set aside for good (`SKILL_COVERED_TAG`), not while the later step stays settled:
 * with drills reviewed weekly (`DRILL_MAX_INTERVAL_DAYS`) a Hard puts it back under the week, and the
 * earlier step would come and go with it. Nothing changes while the deck's skill cards are paused.
 * A frames card whose frame a grammar point's card asks is covered too, once that card is running (released,
 * not set aside): the point's card is where the pattern is practiced from then on.
 */
export function coverable(cards: readonly SkillCardState[]): string[] {
  const settled = new Set(cards.filter((c) => c.settled).map((c) => `${c.language}|${c.stepId}`));
  const running = new Set(cards.filter((c) => !c.suspended && !c.setAside).map((c) => `${c.language}|${c.stepId}`));
  const byPoint = (c: SkillCardState) => { const step = drillStep(c.stepId); const point = step && frameStepPoint(step); return !!point && running.has(`${c.language}|${GRAMMAR_STEP_PREFIX}${point}`); };
  return cards.filter((c) => !c.paused && !c.setAside && (coveringSteps(c.stepId).some((s) => settled.has(`${c.language}|${s.id}`)) || byPoint(c))).map((c) => c.id);
}

/**
 * The cards set aside as covered that nothing covers any more: a frames card whose frame was a grammar point's and is
 * a frame of its own again (the pattern no longer names the point, or the point lost its card). Its tag comes off and
 * it is released like any frames card. A ladder's covered step stays covered for good, as `coverable` says.
 */
export function uncoverable(cards: readonly SkillCardState[]): string[] {
  return cards.filter((c) => {
    if (c.paused || c.setAside !== 'covered') return false;
    const step = drillStep(c.stepId);
    return step?.group === 'frames' && !frameStepPoint(step);
  }).map((c) => c.id);
}

// ==== Clean weeks ====

/** How many clean weeks in a row before Review and Skill cards suggest stopping a step. */
export const STOP_SUGGESTED_AFTER = 6;

/** A review counts as a week's when it came at least this long after the answer before it (a week, less a day for a study day's drift). */
/**
 * The study days between two answers that make a week: a drill card's interval is capped at 7 days and
 * Anki's fuzz takes that to 5 to 7, so a gap of 5 study days is a week at the cap. Study days, not hours,
 * so an answer earlier in the day than the one before still counts.
 */
const WEEK_GAP_DAYS = 5;

/**
 * How many weeks running a drill card has been answered Good or Easy: its reviews newest first, each
 * counted when it came a week or so after the answer before it (an early review at a few days, while the
 * card was still climbing to the week, isn't a week). Any Again or Hard, or a learning or relearning
 * answer, ends the run. Answers made by hand (rating 0: Set Due Date, Forget) are passed over.
 */
export function cleanWeeks(history: readonly { at: Date; kind: string; rating: number }[], dayStartsAtHour: number): number {
  const answers = history.filter((h) => h.rating > 0);
  const dayOf = (d: Date) => studyDayStart(d, dayStartsAtHour).getTime();
  let weeks = 0;
  for (let i = 0; i < answers.length; i++) {
    const a = answers[i];
    if (a.kind !== 'Review' || a.rating < 3) break;
    const before = answers[i + 1];
    // Rounded: a study day across a clock change is 23 or 25 hours.
    if (before && Math.round((dayOf(a.at) - dayOf(before.at)) / 86_400_000) >= WEEK_GAP_DAYS) weeks++;
  }
  return weeks;
}

// ==== Progress ====

/** A skill card as Skills needs it, read off the card where it's shown. */
export interface SkillCardInfo {
  tags: readonly string[];
  suspended: boolean;
  /** Answered at least once. */
  started: boolean;
  /** Its next review a week or more out (the progress gate's line). */
  settled: boolean;
  /** Study days until it's due: 0 today, negative overdue. */
  dueInDays: number;
  /** FSRS's chance of recall now, in percent; undefined before its first review. */
  percent?: number;
  /** The words its step still waits for in the deck. */
  missing?: readonly string[];
  /** The grammar points its own is built on that aren't known well yet, by id (`neededPoints`); only for a card not settled. */
  needs?: readonly string[];
  /** Its note, for Stop practicing and Start again. */
  noteId?: string;
  /** Weeks running answered Good or Easy (`cleanWeeks`); a drill card's only. */
  weeks?: number;
}

export interface SkillRow {
  title: string;
  detail: string;
  meter?: number;
  locked: boolean;
  /** Set aside because a later step asks everything it did: shown done, with nothing to tap. */
  covered?: boolean;
  /** A run of clean weeks (`STOP_SUGGESTED_AFTER` or more): the detail says so in the good color. */
  clean?: boolean;
  /** What the row's button does to the step's note: stop practicing it, or start it again. */
  action?: { kind: 'stop' | 'start'; noteId: string };
}
export interface SkillSection { title: string; rows: SkillRow[] }

/** When a card is next due, on a Skills list. */
export const dueText = (days: number): string => (days <= 0 ? 'Due today' : days === 1 ? 'Due tomorrow' : `Next in ${days} days`);

/** What Skills shows for a deck's skill cards: each drill step in ladder order, and a set of single cards as how many have settled. */
/** What Skills says of one drill step: its row, or undefined while its card isn't in the deck. */
function stepRow(step: DrillStep, cards: readonly SkillCardInfo[]): SkillRow | undefined {
  const card = cards.find((c) => c.tags.includes(`${SKILL_DRILL_TAG}${step.id}`));
  if (!card) return undefined;
  const before = step.after ? drillStep(step.after)?.title : undefined;
  const aside = setAsideOf(card.tags);
  const point = frameStepPoint(step);
  if (aside === 'covered' && point) return { title: step.title, detail: `Practiced in “${drillStep(`${GRAMMAR_STEP_PREFIX}${point}`)?.title ?? 'its grammar point'}”`, locked: false, covered: true };
  if (aside === 'covered') {
    const by = coveringSteps(step.id).find((s) => cards.some((c) => c.settled && c.tags.includes(`${SKILL_DRILL_TAG}${s.id}`))) ?? coveringSteps(step.id)[0];
    return { title: step.title, detail: by ? `Covered by “${by.title}”` : 'Covered by a later step', locked: false, covered: true };
  }
  if (aside === 'stopped') return { title: step.title, detail: 'Stopped', locked: false, ...(card.noteId ? { action: { kind: 'start' as const, noteId: card.noteId } } : {}) };
  if (card.suspended && isTalkStep(step)) return { title: step.title, detail: card.missing?.length ? `Starts once you've started the words of ${card.missing.join(', ')}` : 'Starts once its turn comes', locked: true };
  // A grammar point's own words are waited for only until they have been reviewed once (`stepNeeds`).
  const own = step.group === 'grammar' ? grammarPoint((step as GrammarStep).point)?.words ?? [] : [];
  const toKnow = card.missing?.filter((m) => !own.includes(m)) ?? [];
  const toReview = card.missing?.filter((m) => own.includes(m)) ?? [];
  const unknown = [...(card.needs ?? []).map(pointInLine), ...(toKnow.length ? [toKnow.join(', ')] : [])];
  const waits = [...(unknown.length ? [`know ${unknown.join(' and ')} well`] : []), ...(toReview.length ? [`have reviewed ${toReview.join(', ')}`] : [])];
  if (card.suspended && waits.length) return { title: step.title, detail: `Starts once you ${waits.join(' and ')}`, locked: true };
  const language = drillOfTags(card.tags)?.language;
  const lesson = card.suspended && language ? lessonBefore(step, language) : undefined;
  const taught = lesson && cards.find((c) => c.tags.includes(`${SKILL_DRILL_TAG}${lesson}`));
  if (taught && !taught.started && !setAsideOf(taught.tags)) return { title: step.title, detail: `Starts once you have seen the lesson “${drillStep(lesson)?.title}”`, locked: true };
  // A frames card with enough words waits only for its turn: a couple start at a time (`FRAMES_AT_ONCE`).
  if (card.suspended && step.group === 'frames') return { title: step.title, detail: 'Starts once you have reviewed the frames before it', locked: true };
  if (card.suspended && step.group === 'tenses' && step.after) return { title: step.title, detail: `Starts once you know the ${(drillStep(step.after) as TenseStep | undefined)?.tense ?? 'tense before it'} well`, locked: true };
  if (card.suspended && step.group === 'declension' && step.after) return { title: step.title, detail: `Starts once you know the ${(drillStep(step.after) as CaseStep | undefined)?.tense ?? 'case before it'} well`, locked: true };
  if (card.suspended && step.group === 'grammar') return { title: step.title, detail: 'Starts once you have reviewed the grammar before it', locked: true };
  if (card.suspended) return { title: step.title, detail: before ? `Starts once you know ${before.charAt(0).toLowerCase() + before.slice(1)} well` : 'Suspended', locked: true };
  // Started before what it's built on was known well: held out of reviews until then (`heldForGrammar`).
  if (waits.length && card.needs?.length) return { title: step.title, detail: `Waits until you ${waits.join(' and ')}`, locked: true };
  if (!card.started) return { title: step.title, detail: 'Not started yet', locked: false };
  if ((card.weeks ?? 0) >= STOP_SUGGESTED_AFTER && card.noteId) return { title: step.title, detail: `Right ${card.weeks} weeks in a row`, locked: false, clean: true, action: { kind: 'stop', noteId: card.noteId } };
  return { title: step.title, detail: dueText(card.dueInDays), meter: card.percent, locked: false };
}

/** One theme of Sentence frames on its screen: every frame the language has in it, in the order of the shared list, whether or not its card is added yet. */
export interface FrameThemeSection {
  id: FrameThemeId;
  title: string;
  /** The skill group that switches the theme on and off. */
  group: FrameGroup;
  rows: SkillRow[];
  added: number;
  /** Added, released (not suspended) and not stopped. */
  running: number;
}

export function frameSections(language: Language, cards: readonly SkillCardInfo[]): FrameThemeSection[] {
  return FRAME_THEMES.flatMap((theme): FrameThemeSection[] => {
    // A frame a grammar point's card asks is listed only while it still has a card of its own from before.
    const steps = FRAMES_STEPS.filter((s) => s.language === language && s.theme === theme.id && (!frameStepPoint(s) || cards.some((c) => c.tags.includes(`${SKILL_DRILL_TAG}${s.id}`))));
    if (!steps.length) return [];
    const rows = steps.map((step) => stepRow(step, cards) ?? { title: step.title, detail: 'Not added yet', locked: false });
    const have = steps.flatMap((step) => cards.find((c) => c.tags.includes(`${SKILL_DRILL_TAG}${step.id}`)) ?? []);
    const running = have.filter((c) => !c.suspended && !setAsideOf(c.tags)).length;
    return [{ id: theme.id, title: theme.title, group: frameGroupId(theme.id), rows, added: have.length, running }];
  });
}

export function skillSections(cards: readonly SkillCardInfo[]): SkillSection[] {
  const sections: SkillSection[] = [];
  // Sentence frames have a screen of their own (`frameSections`).
  for (const group of ['time', 'numbers', 'dates', 'money', 'counting', 'order', 'hearing', 'picture', 'contrast', 'tenses', 'declension', 'articles', 'grammar', ...TALK_KINDS] as DrillGroup[]) {
    const rows = DRILL_STEPS.filter((s) => s.group === group).flatMap((step) => stepRow(step, cards) ?? []);
    if (rows.length) sections.push({ title: GROUP_TITLES[group], rows });
  }
  // Verb and noun cards (verbCards.ts): one per word, counted under Tenses or Cases rather than listed.
  for (const { tag, title, section } of [{ tag: 'verb', title: 'Verb cards', section: GROUP_TITLES.tenses }, { tag: 'noun', title: 'Noun cards', section: GROUP_TITLES.declension }]) {
    const wordCards = cards.filter((c) => c.tags.some((t) => t.startsWith(`${SKILL_TAG}::${tag}::`)));
    if (!wordCards.length) continue;
    const learned = wordCards.filter((c) => setAsideOf(c.tags) === 'learned').length;
    const waiting = wordCards.filter((c) => c.suspended && !setAsideOf(c.tags)).length;
    const running = wordCards.length - learned - waiting;
    const detail = [`${running} practicing`, ...(waiting ? [`${waiting} waiting`] : []), ...(learned ? [`${learned} learned`] : [])].join('\n');
    const row: SkillRow = { title, detail, locked: false };
    const into = sections.find((x) => x.title === section);
    if (into) into.rows.push(row); else sections.push({ title: section, rows: [row] });
  }
  const sets: { section: string; tag: string; title: string }[] = [
    { section: 'Letters', tag: 'consonants', title: 'Consonant classes' },
    { section: 'Letters', tag: 'vowels', title: 'Vowel length' },
    { section: 'Letters', tag: 'letters', title: LETTERS_TITLE },
    { section: 'Grammar', tag: 'classifiers', title: 'Classifiers and counters' },
    { section: 'Grammar', tag: 'cases', title: 'Which case' },
  ];
  // Spelling cards (spellingCards.ts): one per word, counted rather than listed.
  const spelling = cards.filter((c) => c.tags.some((t) => t.startsWith(SPELL_CARD_TAG))).length;
  if (spelling) sections.push({ title: GROUP_TITLES.spelling, rows: [{ title: 'Words', detail: `${spelling} practicing`, locked: false }] });
  // Takes cards (takesCards.ts): one per word, counted rather than listed.
  const takes = cards.filter((c) => c.tags.some((t) => t.startsWith(TAKES_CARD_TAG)) && !c.tags.includes(SKILL_UNCHECKED_TAG));
  if (takes.length) {
    const waiting = takes.filter((c) => c.suspended).length;
    sections.push({ title: GROUP_TITLES.takes, rows: [{ title: 'Words', detail: [`${takes.length - waiting} practicing`, ...(waiting ? [`${waiting} waiting`] : [])].join('\n'), locked: false }] });
  }
  for (const set of sets) {
    const of = cards.filter((c) => c.tags.includes(`${SKILL_TAG}::${set.tag}`));
    if (!of.length) continue;
    const settled = of.filter((c) => c.settled).length;
    const fresh = of.filter((c) => !c.started).length;
    const row: SkillRow = { title: set.title, detail: `${settled} of ${of.length} learned${fresh ? `\n${fresh} not started` : ''}`, meter: Math.round((settled / of.length) * 100), locked: false };
    const into = sections.find((x) => x.title === set.section);
    if (into) into.rows.push(row); else sections.push({ title: set.section, rows: [row] });
  }
  return sections;
}

/** Whether to offer skill cards at the end of a session in `deck`: its language has some, and the deck has none yet. The language's name, or undefined. */
export function skillOffer(deck: string, notes: Iterable<{ deck: string; tags: readonly string[] }>): string | undefined {
  const found = languageOfDeck(deck);
  if (!found || !skillGroups(found.language).length) return undefined;
  for (const n of notes) if (n.tags.includes(SKILL_TAG) && (n.deck === deck || n.deck.startsWith(`${deck}::`))) return undefined;
  return found.name;
}

/** The language deck a skill note's words are looked up in: the deck above its Skills subdeck, so a German "Juni" never counts as Norwegian's. */
export const skillLanguageDeck = (deck: string): string => (deck.endsWith(`::${SKILLS_SUBDECK}`) ? deck.slice(0, -(SKILLS_SUBDECK.length + 2)) : deck);

/** The cards `knownHeadwords` reads: a note's word is known when a card of it that isn't suspended has settled (`isSettled`). */
type KnownCard = { noteId: string; sched: Pick<Card['sched'], 'state' | 'scheduledDays'>; suspended?: boolean; retired?: boolean };

/**
 * The headwords of the notes known (a card settled: a Review scheduled a week or more out, so a word seen
 * once, or lapsed since, doesn't count), skill cards left out: what a step's words are checked against.
 * With `deck`, only the notes in it and its subdecks.
 */
export function knownHeadwords(notes: Iterable<Note>, cards: Iterable<KnownCard>, deck?: string): string[] {
  return headwordsWith(isSettled, notes, cards, deck);
}

/** The headwords of the notes with a card, not suspended or retired, that `counts` says yes to; skill cards left out. */
function headwordsWith(counts: (card: KnownCard) => boolean, notes: Iterable<Note>, cards: Iterable<KnownCard>, deck?: string): string[] {
  const found = new Set<string>();
  for (const c of cards) if (!c.suspended && !c.retired && counts(c)) found.add(c.noteId);
  const out: string[] = [];
  for (const n of notes) if (found.has(n.id) && !n.tags.includes(SKILL_TAG) && (deck === undefined || isInDeck(n.deck, deck))) out.push(headword(n));
  return out;
}

/** `knownHeadwords` of a language's decks (Counting things asks only about counters these have). */
export const languageHeadwords = (language: Language, notes: readonly Note[], cards: Iterable<KnownCard>): string[] =>
  knownHeadwords(notes.filter((n) => languageOfDeck(n.deck)?.language === language), cards);

/** The nouns Counting things can ask in a language (`knownCountNouns`), as its screen works them out; undefined where there's no Counting. */
export function countNounsKnown(language: Language, notes: readonly Note[], cards: Iterable<KnownCard>): number[] | undefined {
  const counting = COUNTING[language];
  return counting && knownCountNouns(counting, languageHeadwords(language, notes, cards));
}

const KANJI = /\p{Script=Han}/u;
const KANA_ONLY = /^[\p{Script=Hiragana}\p{Script=Katakana}ー、]+$/u;

/**
 * The forms in an Omnilanguage note's Forms field, one per line ("te-form · plain: 食べて / たべて"), for the labels asked
 * for: the word as first written and, for a Japanese one, its reading. A line can have more than one way to write the form
 * ("静かじゃない / 静かではない / しずかじゃない / しずかではない"), so the reading is the first with no kanji, and a form written in
 * kana is its own. In any other language what follows a slash is another way to say it (esperara / esperase), never how it
 * sounds. None when the note has none of them.
 */
export function formsOf(text: string, labels: ReadonlySet<string>): FrameFiller['forms'] {
  if (!labels.size) return undefined;
  const out: NonNullable<FrameFiller['forms']> = {};
  for (const line of text.split('\n')) {
    const at = line.indexOf(': ');
    if (at < 0) continue;
    const label = line.slice(0, at).trim();
    if (!labels.has(label)) continue;
    const ways = answersOf(line.slice(at + 2));
    const [written] = ways;
    const reading = KANJI.test(written) ? ways.find((w) => KANA_ONLY.test(w)) : KANA_ONLY.test(written) ? written : undefined;
    if (written) out[label] = { text: written, ...(reading ? { roman: reading } : {}) };
  }
  return Object.keys(out).length ? out : undefined;
}

/**
 * The words a frame's slot can take: the notes in `deck` that carry a `cat::` tag (frames.ts) and are known well
 * enough for a sentence (`fitsSentences`, by a card that isn't suspended), with the English meaning and romanization
 * the sentence shows. Skill cards and a note with no meaning (the English can't be written) are left out.
 */
export function frameFillers(notes: Iterable<Note>, cards: Iterable<KnownCard>, deck: string): FrameFiller[] {
  const known = new Set<string>();
  for (const c of cards) if (!c.suspended && !c.retired && fitsSentences(c)) known.add(c.noteId);
  const language = languageOfDeck(deck)?.language;
  const out: FrameFiller[] = [];
  for (const n of notes) {
    if (!known.has(n.id) || !isInDeck(n.deck, deck)) continue;
    const filler = fillerOf(n, language);
    if (filler) out.push(filler);
  }
  return out;
}

/** Each note's slot word as last read, by language. A note is replaced when it's edited, never changed in place, so an edited one is read afresh. */
const fillersRead = new WeakMap<Note, Map<Language | undefined, FrameFiller | undefined>>();

/** A note as a frame's slot word: undefined for a skill card, or a note with no category, word or meaning. A cram fills its frames the same way (cramFrames.ts). Read once per note, since a queue and what's released each go through every word. */
export function fillerOf(n: Note, language: Language | undefined): FrameFiller | undefined {
  let read = fillersRead.get(n);
  if (!read) fillersRead.set(n, read = new Map());
  if (!read.has(language)) read.set(language, readFiller(n, language));
  return read.get(language);
}

/**
 * `forms` with a Spanish or a French noun's plural, for a pattern that asks for it (`PLURAL_FORM`): the note's Plural field
 * where it has one, else the rule (`regularPlural`). A Plural of "-" says there is none, and a plural-only noun is its own.
 */
function withPlural(forms: FrameFiller['forms'], n: Note, language: Language | undefined, text: string, wanted: boolean): FrameFiller['forms'] {
  if (!wanted || !language) return forms;
  const written = htmlToText(n.fields.Plural ?? '').trim();
  const plural = written ? leadingArticle(written)?.rest.trim() ?? written : regularPlural(language, leadingArticle(text)?.rest.trim() ?? text);
  return !plural || plural === '-' ? forms : { ...forms, [PLURAL_FORM]: { text: plural } };
}

function readFiller(n: Note, language: Language | undefined): FrameFiller | undefined {
  if (n.tags.includes(SKILL_TAG)) return undefined;
  const categories = categoriesOf(n.tags);
  const text = headword(n);
  const meaning = htmlToText(n.fields.Meaning ?? '').replace(/\s+/g, ' ').trim();
  if (!categories.length || !text || !meaning) return undefined;
  // The line under the slot word: its romanization, or for Japanese its reading in kana.
  const roman = (language === 'ja' ? cardReading(n.fields.KanaReading) : htmlToText(n.fields.Transliteration ?? '')).replace(/\s+/g, ' ').trim();
  const english = englishOverride(n.tags);
  const noun = englishNounOf(n.tags);
  // The forms of the word this language's patterns ask for (a Japanese verb's te-form), taken from the note's Forms field.
  // A form the field doesn't list is made from one it does (`DERIVED_FORMS`), which is then read too.
  const wanted = new Set(language ? Object.values(FRAME_PATTERNS[language] ?? {}).flatMap(formsAsked).flatMap(linesFor) : []);
  const forms = withDerivedForms(withPlural(formsOf(htmlToText(n.fields.Forms ?? ''), wanted), n, language, text, wanted.has(PLURAL_FORM) && !!noun), wanted);
  const gender = genderOf(htmlToText(n.fields.Gender ?? ''));
  const aspect = aspectOfTags(n.tags);
  const transitive = isTransitive(n.tags);
  const odd = oddFrames(n.tags);
  // A Thai noun's classifier, for a pattern that counts it (กาแฟสองแก้ว): the first its Classifier field gives.
  const counting = language === 'th' ? thaiCountingWords(text, htmlToText(n.fields.Classifier ?? '')) : [];
  const classifier = counting[0] ? { text: counting[0], ...(THAI_COUNTING_WORDS[counting[0]] ? { roman: THAI_COUNTING_WORDS[counting[0]].roman } : {}) } : undefined;
  return { id: n.id, text, meaning, categories, ...(roman ? { roman } : {}), ...(english ? { english } : {}), ...(noun ? { noun } : {}), ...(forms ? { forms } : {}), ...(gender ? { gender } : {}), ...(aspect ? { aspect } : {}), ...(transitive ? { transitive } : {}), ...(classifier ? { classifier } : {}), ...(odd.length ? { odd } : {}) };
}

/** `frameFillers` for any language deck, each worked out once. */
export function fillersIn(notes: Iterable<Note>, cards: Iterable<KnownCard>): (deck: string) => FrameFiller[] {
  const allNotes = [...notes];
  const allCards = [...cards];
  const memo = new Map<string, FrameFiller[]>();
  return (deck) => {
    let found = memo.get(deck);
    if (!found) memo.set(deck, found = frameFillers(allNotes, allCards, deck));
    return found;
  };
}

/** What the Words screen of Sentence frames says of a language deck's words. */
export interface FrameWordCounts {
  /** For each kind: the words a frame can use (`fitsSentences`) and the words tagged with it. */
  byCategory: Record<FrameCategory, { known: number; tagged: number }>;
  /** Words marked `cat::none`: looked at, and no frame takes them. */
  none: number;
  /** Nouns and verbs with no `cat::` tag at all: never looked at, so no frame uses them. */
  untagged: { id: string; text: string }[];
  /** Nouns a frame could take but for their missing `en::` tag (englishNouns.ts). */
  unlabeled: { id: string; text: string }[];
}

/**
 * The words of `deck` as frames see them (`frameFillers`): how many of each kind are tagged and how many of
 * those are known, how many are marked none, and which nouns and verbs have no category yet. Skill cards are left out.
 */
export function frameWordCounts(notes: Iterable<Note>, cards: Iterable<KnownCard>, deck: string): FrameWordCounts {
  const all = [...notes].filter((n) => !n.tags.includes(SKILL_TAG) && isInDeck(n.deck, deck));
  const known = frameFillers(all, cards, deck);
  const byCategory = Object.fromEntries(FRAME_CATEGORIES.map((c) => [c, { known: known.filter((f) => f.categories.includes(c)).length, tagged: 0 }])) as FrameWordCounts['byCategory'];
  let none = 0;
  const untagged: { id: string; text: string }[] = [];
  const unlabeled: { id: string; text: string }[] = [];
  for (const n of all) {
    const categories = categoriesOf(n.tags);
    for (const c of categories) byCategory[c].tagged++;
    const lower = n.tags.map((t) => t.toLowerCase());
    if (lower.includes('cat::none')) none++;
    const filler = fillerOf(n, languageOfDeck(deck)?.language);
    if (filler && lacksEnglishNoun(filler)) unlabeled.push({ id: n.id, text: headword(n) });
    const pos = htmlToText(n.fields.PartOfSpeech ?? '').trim().toLowerCase();
    if (!categories.length && !lower.some((t) => t.startsWith('cat::')) && (pos === 'noun' || pos === 'proper noun' || pos === 'verb')) untagged.push({ id: n.id, text: headword(n) });
  }
  return { byCategory, none, untagged, unlabeled };
}

/** `tenseVerbs` for any deck, worked out once per deck: what tense cards ask and wait for. */
export function verbsIn(notes: Iterable<Note>, cards: Iterable<KnownCard>): (deck: string) => TenseVerb[] {
  const allNotes = [...notes];
  const allCards = [...cards];
  const memo = new Map<string, TenseVerb[]>();
  return (deck) => {
    let found = memo.get(deck);
    if (!found) memo.set(deck, found = tenseVerbs(allNotes, allCards, deck));
    return found;
  };
}

/** `knownHeadwords` for any language deck, and the headwords with a card started, each worked out once. */
export function knownIn(notes: Iterable<Note>, cards: Iterable<KnownCard>): (deck: string) => KnownWords {
  const allNotes = [...notes];
  const allCards = [...cards];
  const memo = new Map<string, KnownWords>();
  return (deck) => {
    let found = memo.get(deck);
    if (!found) memo.set(deck, found = { settled: knownHeadwords(allNotes, allCards, deck), started: headwordsWith((c) => c.sched.state !== 0, allNotes, allCards, deck) });
    return found;
  };
}

/** The headwords of a language deck with a card that can come up, known or not: what tells a word on its way from one the deck doesn't have (`wordsToCome` is the same of the words a gap takes). */
export function headwordsToCome(notes: Iterable<Note>, cards: Iterable<KnownCard>): (deck: string) => string[] {
  const allNotes = [...notes];
  const allCards = [...cards];
  const memo = new Map<string, string[]>();
  return (deck) => {
    let found = memo.get(deck);
    if (!found) memo.set(deck, found = headwordsWith(() => true, allNotes, allCards, deck));
    return found;
  };
}

/** What each skill card's step still waits for, by card id, given the known headwords of its language deck (`knownIn`). A Picture card's is told apart (`pictureWaits`, pictureCard/waits.ts), since it goes by what words mean. */
export const missingByCard = (...input: Parameters<typeof missingByCardSteps>): Map<string, string[]> => atOnce(missingByCardSteps(...input));

/** The words a grammar card's sentences are said with that `known` hasn't started (`GrammarPointInfo.words`). */
export const pointWordsWanted = (stepId: string, language: Language, known: KnownWords): string[] => stepNeeds(stepId, language).flatMap((need) => stillNeeded(need, known) ?? []);

/** `missingByCard` a skill card at a time (`inSlices`): some hundred cards, each read against its deck's words. */
export function* missingByCardSteps(cards: Iterable<{ id: string; noteId: string; suspended?: boolean; sched?: Pick<Card['sched'], 'state'> }>, notes: ReadonlyMap<string, Note>, known: (languageDeck: string) => KnownWords, fillers: (languageDeck: string) => readonly FrameFiller[], verbs: (languageDeck: string) => readonly TenseVerb[]): Generator<void, Map<string, string[]>> {
  const out = new Map<string, string[]>();
  // Each deck's units with their words started, worked out once.
  const unitsMet = new Map<string, boolean[]>();
  for (const c of cards) {
    const n = notes.get(c.noteId);
    const drill = n && drillOfTags(n.tags);
    if (!drill) continue;
    yield;
    if (drill.step.group === 'grammar') {
      // A grammar point's card waits for words its plain frames can take, counted as the sentences they make, and until its lesson has been answered for the words those sentences are said with.
      const deck = skillLanguageDeck(n.deck);
      const missing = pointMissing(drill.language, (drill.step as GrammarStep).point, fillers(deck), c.suspended === false);
      const all = [...(missing ? [missing] : []), ...(c.sched?.state ? [] : pointWordsWanted(drill.step.id, drill.language, known(deck)))];
      if (all.length) out.set(c.id, all);
      continue;
    }
    if (drill.step.group === 'tenses') {
      // A tense card waits for verbs the learner knows with the tense filled in.
      const missing = tenseMissing((drill.step as TenseStep).tense, verbs(skillLanguageDeck(n.deck)), c.suspended === false);
      if (missing) out.set(c.id, [missing]);
      continue;
    }
    if (drill.step.group === 'articles') {
      // An article or adjective card waits for nouns with their forms filled in, and for adjectives.
      const deck = skillLanguageDeck(n.deck);
      const missing = adjectiveMissing(drill.language, (drill.step as ArticleStep).rung, verbs(deck), fillers(deck), c.suspended === false);
      if (missing) out.set(c.id, [missing]);
      continue;
    }
    if ((drill.step as ContrastStep).own) {
      // Aspect in the learner's own examples waits for verbs with labeled examples of both aspects.
      const missing = aspectMissing(drill.language, verbs(skillLanguageDeck(n.deck)), c.suspended === false);
      if (missing) out.set(c.id, [missing]);
      continue;
    }
    if (drill.step.group === 'declension') {
      // A case card waits for nouns the learner knows with the case filled in.
      const missing = caseMissing((drill.step as CaseStep).tense, verbs(skillLanguageDeck(n.deck)), c.suspended === false);
      if (missing) out.set(c.id, [missing]);
      continue;
    }
    if (isTalkStep(drill.step)) {
      // A Listening or Replying card waits until its unit's words have been started, which `missing` names by the unit.
      const deck = skillLanguageDeck(n.deck);
      const units = unitsMet.get(deck) ?? unitsMet.set(deck, unitsStarted(drill.language, known(deck).started)).get(deck)!;
      if (!units[courseUnitOf(drill.language, drill.step.id)!]) out.set(c.id, [unitTitleOf(drill.language, (drill.step as TalkStep).unit)!]);
      continue;
    }
    if (drill.step.group === 'frames') {
      // A frames card waits for words of its slot's categories (cat:: tags), not for named words.
      const saying = frameSaying(drill.language, (drill.step as FramesStep).frame);
      const have = saying ? fillersFor(fillers(skillLanguageDeck(n.deck)), saying, MIN_FILLERS).length : 0;
      // Hysteresis: a waiting card needs MIN_FILLERS to be released, a running one keeps going down to KEEP_FILLERS.
      const needs = c.suspended === false ? KEEP_FILLERS : MIN_FILLERS;
      if (saying && have < needs) out.set(c.id, [moreWords(MIN_FILLERS - have, waitsForWords(saying.english, saying.verb) ?? `${saying.slot.map((c) => CATEGORY_LABELS[c]).join(' or ')} words`)]);
      continue;
    }
    const words = known(skillLanguageDeck(n.deck));
    const missing = stepNeeds(drill.step.id, drill.language).flatMap((need) => stillNeeded(need, words) ?? []);
    if (missing.length) out.set(c.id, missing);
  }
  return out;
}
