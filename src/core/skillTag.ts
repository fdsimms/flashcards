import { addCalendarDays, studyDayStart } from './day';
import { GURU_INTERVAL_DAYS } from './progress';
import type { Card, DeckParams, Note } from './types';

/** The tag every skill card's note carries (src/tools/skills.ts writes it). */
export const SKILL_TAG = 'skill';
/**
 * The class of a skill card's question line or box (src/tools/skills.ts). On the answer side Franki's card page hides it:
 * {{FrontSide}} repeats the whole question there, and the part that only says what to do is what pushes the answer below the fold.
 * Anki on a computer doesn't know the class and shows it.
 */
export const SKILL_ASK_CLASS = 'skill-ask';
/** The subdeck skill cards are written to, under the language deck (`<deck>::Skills`, src/tools/skills.ts). */
export const SKILLS_SUBDECK = 'Skills';
/** Whether a deck is a language deck's skills subdeck, which the Today tab never lists on its own account. */
export const isSkillsDeck = (deck: string): boolean => deck.endsWith(`::${SKILLS_SUBDECK}`);

/**
 * Skill cards are practice for a skill, not words, so their reviews sit outside the daily limits: a review
 * uses no room and adds nothing to today's studied counts, and a progress gate doesn't count them as in
 * progress or as unstudied words. A new skill card is the exception: it shares the deck's new-card limit
 * and counts as introduced, so a skills subdeck can't offer its parent more new cards than that limit.
 * Every one of those reads this.
 */
export const isSkillNote = (note: Pick<Note, 'tags'>): boolean => note.tags.includes(SKILL_TAG);

/** The ids of the cards whose notes are skill notes, which the queue and the studied counts leave out of the limits. */
export function skillCardIds(notes: Iterable<Pick<Note, 'id' | 'tags'>>, cards: Iterable<Pick<Card, 'id' | 'noteId'>>): Set<string> {
  const skillNotes = new Set([...notes].filter(isSkillNote).map((n) => n.id));
  return new Set([...cards].filter((c) => skillNotes.has(c.noteId)).map((c) => c.id));
}

/** The tag prefix of a drill step's card (`skill::drill::time-hours`), as src/tools/skills.ts writes it. */
export const SKILL_DRILL_TAG = `${SKILL_TAG}::drill::`;

/** A skill note whose sentences the learner hasn't checked yet (takesCards.ts): it stays suspended, a resume included, until they have. */
export const SKILL_UNCHECKED_TAG = `${SKILL_TAG}::unchecked`;

/** A drill card: a skill card whose drill asks fresh questions each time (src/tools/skills.ts), not one fixed fact like a consonant's class. */
export const isDrillNote = (note: Pick<Note, 'tags'>): boolean => isSkillNote(note) && note.tags.some((t) => t.startsWith(SKILL_DRILL_TAG));

/**
 * The subdeck spelling cards are written to, under the language deck: apart from `Skills`, so typing can be studied, or left,
 * on its own.
 */
export const SPELLING_SUBDECK = 'Spelling';

/** A spelling card's tag (`skill::spell::<note id>`, src/tools/spellingCards.ts). */
export const SPELL_CARD_TAG = `${SKILL_TAG}::spell::`;

/** A spelling card never answered: gathered ahead of the drill cards, which would otherwise keep it waiting behind them. */
export const isSpellingNote = (note: Pick<Note, 'tags'>): boolean => isSkillNote(note) && note.tags.some((t) => t.startsWith(SPELL_CARD_TAG));

/** What a Hearing sounds step id starts with (`hearing-pl-sz-si`, src/tools/hearingCards.ts). */
export const HEARING_STEP_PREFIX = 'hearing-';
/** The start of a Picture card's step id (tools/pictureCard). It can be answered with no sound, so Quiet mode leaves it alone. */
export const PICTURE_STEP_PREFIX = 'picture-';
/** What a Listening card's step id starts with, and a Replying card's, before their unit's id (`listening-th-family`, src/tools/unitTalk.ts). */
export const LISTENING_STEP_PREFIX = 'listening-';
export const REPLYING_STEP_PREFIX = 'replying-';
/** The step that plays a number to be typed (src/tools/skills.ts, `NUMBER_STEPS`). */
export const NUMBERS_EAR_STEP = 'numbers-ear';

/** What an Ear training step id starts with (`ear-chords-main`, src/tools/earTraining/cards.ts). */
export const EAR_STEP_PREFIX = 'ear-';

/** A drill card whose questions are only heard: nothing on it can be answered without sound (Quiet mode). */
export const isHeardDrill = (note: Pick<Note, 'tags'>): boolean => isSkillNote(note)
  && note.tags.some((t) => t === `${SKILL_DRILL_TAG}${NUMBERS_EAR_STEP}` || [HEARING_STEP_PREFIX, LISTENING_STEP_PREFIX, EAR_STEP_PREFIX].some((p) => t.startsWith(`${SKILL_DRILL_TAG}${p}`)));

/** What a grammar point's step id starts with (`grammar-ja.tai`, src/tools/grammarCards.ts). */
export const GRAMMAR_STEP_PREFIX = 'grammar-';

/**
 * The longest a drill card is put off, in days. A drill asks a few questions drawn from many (any date,
 * any time), so a Good says less about the whole skill than it does about one word, and the words the
 * drill draws from grow as the deck learns them (a month learned after the dates card went months out
 * would otherwise wait that long to be asked). The same week a skill's words must reach (`isSettled`),
 * and no shorter, or a step would never settle and the next one never open.
 */
export const DRILL_MAX_INTERVAL_DAYS = GURU_INTERVAL_DAYS;

/**
 * The longest a grammar point's card is put off when its sentences change the word's form (`GrammarStep.forms`,
 * src/tools/skills.ts). Four sentences say little about every other verb's past tense, and two clean rounds sent such a
 * card months out. A month and not the drills' week: a language has up to 30 of these points, and a week would bring
 * back several a day in every language for as long as it's studied.
 */
export const FORMS_MAX_INTERVAL_DAYS = 30;

/**
 * The settings a card is answered with: its deck's, with a drill card's maximum interval capped at
 * `maxDays` (`drillMaxDays` in src/tools/skills.ts, which knows the steps). Applied in Franki only, through the preset's own maximum (so fuzz and the
 * load balancer stay inside it, as Anki's do): the Skills subdeck also holds the skill's words, which a
 * preset of its own would cap too. A drill card answered in Anki gets its preset's interval, and the
 * next answer in Franki brings it back under the cap. Undefined is for a drill that is one thing to
 * know and not a sample of many (a grammar point that takes its words as written, a frame of one sentence),
 * spaced as far as FSRS takes it. Required, so every caller decides.
 */
export function answerParams(params: DeckParams | undefined, note: Pick<Note, 'tags'> | undefined, maxDays: number | undefined): DeckParams | undefined {
  if (!note || !isDrillNote(note) || maxDays === undefined) return params;
  const base = params ?? { weights: [], desiredRetention: 0.9, maxInterval: maxDays };
  return base.maxInterval <= maxDays ? base : { ...base, maxInterval: maxDays };
}

/**
 * A drill step set aside, kept on its note so sync carries it and the server sees it (server/mcp's
 * skills.py reads the same tags): `stopped` when the learner chose Stop practicing (Skill cards, or the
 * suggestion in Review after a run of clean weeks), `covered` when a later step of its ladder that asks
 * everything it does has settled (`coverable`, src/tools/skills.ts). Either way its card stays suspended:
 * releasing a ladder's next step, resuming a paused deck and holding back for missing words all pass it
 * by, and only Start again takes the tag off.
 */
export const SKILL_STOPPED_TAG = `${SKILL_TAG}::stopped`;
export const SKILL_COVERED_TAG = `${SKILL_TAG}::covered`;
/** A verb card (src/tools/verbCards.ts) whose verb's irregular forms are known well: set aside like a covered step. */
export const SKILL_LEARNED_TAG = `${SKILL_TAG}::learned`;

export type SetAside = 'stopped' | 'covered' | 'learned';

/** Why a skill note's step is set aside, or undefined when it isn't. Stopped wins: it's the learner's own choice. */
export function setAsideOf(tags: readonly string[]): SetAside | undefined {
  if (tags.includes(SKILL_STOPPED_TAG)) return 'stopped';
  if (tags.includes(SKILL_COVERED_TAG)) return 'covered';
  if (tags.includes(SKILL_LEARNED_TAG)) return 'learned';
  return undefined;
}

/**
 * Whether a drill card is due further out than its cap, `maxDays` study days (`drillMaxDays`): scheduled before the
 * cap, or answered in Anki, which doesn't know it. Review brings such a card in with Set Due Date when it
 * loads (`useSkillRelease`), so the cap holds for a card already months out and not only from its next answer.
 * Only a review: a card in learning is due sooner anyway, and a new card has no due day.
 */
export function drillDueTooFar(card: Pick<Card, 'sched' | 'suspended' | 'retired'>, now: Date, dayStartsAtHour: number, maxDays: number): boolean {
  if (card.sched.state !== 2 || card.suspended || card.retired) return false;
  const last = addCalendarDays(studyDayStart(now, dayStartsAtHour), maxDays);
  return studyDayStart(new Date(card.sched.due), dayStartsAtHour).getTime() > last.getTime();
}
