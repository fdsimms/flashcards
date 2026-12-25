import { EAR_STEP_PREFIX, SKILL_DRILL_TAG, SKILL_TAG, setAsideOf, type SetAside } from '../../core/skillTag';
import { isSettled } from '../../core/progress';
import type { Card, Note } from '../../core/types';
import { drillBack, dueText, esc, STOP_SUGGESTED_AFTER, type DrillStep, type SkillCardInfo, type SkillRow } from '../skills';
import { EAR_GROUPS, listedTitle, stepsOf, type EarGroup, type EarMode } from './questions';

/**
 * Ear training as skill cards: one for each step (questions.ts), in a deck of its own rather than a language's Skills
 * subdeck. They're Basic notes like every skill card, told apart by their step's tag (`skill::drill::ear-chords-main`),
 * and they carry no language tag, which is what keeps everything written for a language's drills off them
 * (`drillOfTags` gives nothing), the server's included. So their ladder is worked out here, by its own plain rules,
 * and `skillReleaseSteps` (skillRelease.ts) adds what it says to the session's plan.
 */

/** The deck they're added to, made with the first ones. */
export const EAR_DECK = 'Ear training';

export interface EarDrillStep extends DrillStep {
  group: 'ear';
  mode: EarMode;
  /** Its place in `stepsOf(mode)`. */
  step: number;
}

/** What a mode's steps are listed under. */
export const EAR_MODE_TITLES: Record<EarMode, string> = { chords: 'Chords', notes: 'Notes' };
export const EAR_MODES: readonly EarMode[] = ['chords', 'notes'];

/** What to do with the card in Anki on a computer, where there's no drill. */
function selfCheck(mode: EarMode, step: number): string {
  const s = stepsOf(mode)[step];
  const one = mode === 'chords' ? 'chord' : 'note';
  const count = ['', 'one', 'two', 'three', 'four'][s.length];
  const asked = s.length === 1 ? `one of these ${one}s` : `${count} of these ${one}s in a row`;
  const key = s.context === 'song' ? "chords like a song's" : `${s.scale === 'minor' ? 'a minor' : 'a'} key`;
  return `Have someone play ${key}, then ${asked}: ${s.choices.join(', ')}. Say which you heard.`;
}

/** The place of the step that the one at `place` builds on: the one before it in its group, or for a group's first, the last of the group that builds on (`EAR_GROUPS`). */
function placeBefore(mode: EarMode, place: number): number | undefined {
  const steps = stepsOf(mode);
  const { group } = steps[place];
  if (steps[place - 1]?.group === group) return place - 1;
  const { after } = EAR_GROUPS[group];
  return after && steps.findLastIndex((s) => s.group === after);
}

const idOf = (mode: EarMode, place: number) => `${EAR_STEP_PREFIX}${mode}-${stepsOf(mode)[place].id}`;

/** Every step, chords then notes, in the order they're listed. */
export const EAR_STEPS: readonly EarDrillStep[] = EAR_MODES.flatMap((mode) => stepsOf(mode).map((s, step): EarDrillStep => {
  const before = placeBefore(mode, step);
  return { id: idOf(mode, step), group: 'ear', title: s.title, selfCheck: selfCheck(mode, step), mode, step, ...(before === undefined ? {} : { after: idOf(mode, before) }) };
}));

const STEP_BY_ID = new Map(EAR_STEPS.map((s) => [s.id, s]));

/** The nearest step that `step` builds on that `has` a card: with the ones before the start left out, it's the one it waits for. */
function stepBefore(step: EarDrillStep, has: (s: EarDrillStep) => boolean): EarDrillStep | undefined {
  let before = step;
  while (before.after) {
    before = STEP_BY_ID.get(before.after)!;
    if (has(before)) return before;
  }
  return undefined;
}

/** How many steps a mode's first group has, which every other one builds on: a ladder starts at one of them, or past them all. */
export const keySteps = (mode: EarMode): number => stepsOf(mode).filter((s) => s.group === 'key').length;

/** What a mode's last choice of where to start says: past its first group, with all of the key's own chords or notes known. */
export const KNOWS_KEY: Record<EarMode, string> = { chords: 'I know all six chords in the key', notes: 'I know all seven notes in the key' };

/** The step a note's tags make it; undefined for any other note, or a step this version doesn't have. */
export function earStepOf(tags: readonly string[]): EarDrillStep | undefined {
  if (!tags.includes(SKILL_TAG)) return undefined;
  for (const t of tags) {
    const found = t.startsWith(SKILL_DRILL_TAG) ? STEP_BY_ID.get(t.slice(SKILL_DRILL_TAG.length)) : undefined;
    if (found) return found;
  }
  return undefined;
}

// ==== Adding them ====

/** The step each mode starts at, by its place, `keySteps` at most; a mode left out isn't added. */
export type EarStarts = Partial<Record<EarMode, number>>;

/** A step's card as a note: its two sides, for Anki on a computer too, and its tags. */
export const earDraft = (step: EarDrillStep): { fields: { Front: string; Back: string }; tags: string[] } => ({
  fields: { Front: `<div><b>${esc(`${EAR_MODE_TITLES[step.mode]} by ear: ${step.title}`)}</b></div><div>${esc(step.selfCheck)}</div>`, Back: drillBack('') },
  tags: [SKILL_TAG, `${SKILL_DRILL_TAG}${step.id}`],
});

/** The steps with a card already, whatever deck it's in. */
export const earStepsIn = (notes: Iterable<{ tags: readonly string[] }>): Set<string> => new Set([...notes].flatMap((n) => earStepOf(n.tags)?.id ?? []));

/** Whether a deck holds ear training's cards, so its options lead to them. */
export const hasEarCards = (deck: string, notes: readonly Pick<Note, 'tags' | 'deck'>[]): boolean => notes.some((n) => n.deck === deck && !!earStepOf(n.tags));

/** The steps `starts` asks for that have no card yet, in the order they're listed. */
export function earToAdd(starts: EarStarts, notes: Iterable<Pick<Note, 'tags'>>): EarDrillStep[] {
  const have = earStepsIn(notes);
  return EAR_STEPS.filter((s) => { const from = starts[s.mode]; return from !== undefined && s.step >= from && !have.has(s.id); });
}

/** Where each mode with a card already starts: its earliest step that has one. */
export function earStarted(notes: Iterable<{ tags: readonly string[] }>): EarStarts {
  const have = earStepsIn(notes);
  const starts: EarStarts = {};
  for (const s of EAR_STEPS) if (have.has(s.id)) starts[s.mode] ??= Math.min(s.step, keySteps(s.mode));
  return starts;
}

/** What's chosen on the Ear training screen: the ladders switched on or off, and the step picked to start each at. */
export interface EarChoice { on: Partial<Record<EarMode, boolean>>; at: EarStarts }

/**
 * Where the choice has each ladder start. One with cards already can only start earlier than it does, which adds the
 * steps between: its cards stay, so starting it later would do nothing. Both are on until one has been added; then the
 * other is the learner's to switch on, so the button that adds it isn't there for good.
 */
export function earStarts({ on, at }: EarChoice, started: EarStarts): EarStarts {
  const none = !Object.keys(started).length;
  const starts: EarStarts = {};
  for (const mode of EAR_MODES) {
    const now = started[mode];
    if (now !== undefined) starts[mode] = Math.min(at[mode] ?? now, now);
    else if (on[mode] ?? none) starts[mode] = at[mode] ?? 0;
  }
  return starts;
}

/** Of `steps` (ids), the ones that build on another of them: they wait for it, so they're added suspended. */
export const earLater = (steps: ReadonlySet<string>): Set<string> =>
  new Set(EAR_STEPS.filter((s) => steps.has(s.id) && stepBefore(s, (e) => steps.has(e.id))).map((s) => s.id));

// ==== The ladder ====

/** A card's place on its ladder. */
export interface EarCardState {
  id: string;
  step: EarDrillStep;
  suspended: boolean;
  /** Started, and next due a week or more out (`isSettled`). */
  settled: boolean;
  /** Never answered. */
  fresh: boolean;
  /** Its deck's skill cards are paused: nothing there changes. */
  paused: boolean;
  setAside?: SetAside;
}

export function earCardStates(cards: readonly Card[], notes: ReadonlyMap<string, Pick<Note, 'tags' | 'deck'>>, paused: (deck: string) => boolean): EarCardState[] {
  return cards.flatMap((card) => {
    const note = card.retired ? undefined : notes.get(card.noteId);
    const step = note && earStepOf(note.tags);
    return note && step ? [{ id: card.id, step, suspended: !!card.suspended, settled: isSettled(card), fresh: card.sched.state === 0, paused: paused(note.deck), setAside: setAsideOf(note.tags) }] : [];
  });
}

/**
 * The suspended cards to release: one never answered, once the step it builds on has settled or been set aside. One
 * suspended after it was answered is the learner's doing and stays. One with nothing before it isn't waiting for anything.
 */
export function earReleasable(cards: readonly EarCardState[]): string[] {
  return cards.filter((c) => {
    if (!c.suspended || !c.fresh || c.paused || c.setAside) return false;
    const before = stepBefore(c.step, (s) => cards.some((o) => o.step === s));
    return !!before && cards.some((o) => o.step === before && (o.settled || !!o.setAside));
  }).map((c) => c.id);
}

/** Whether `later` asks everything `step` does: the same kind of key with no more given away, at least as many in a row, and every answer among its own. */
function covers(later: EarDrillStep, step: EarDrillStep): boolean {
  if (later.mode !== step.mode || later.step <= step.step) return false;
  const [a, b] = [stepsOf(step.mode)[step.step], stepsOf(later.mode)[later.step]];
  return a.scale === b.scale && (a.context === b.context || b.context === 'song') && b.length >= a.length && a.choices.every((x) => b.choices.includes(x));
}

/**
 * The cards to set aside as covered, for good as on every ladder (`coverable`, skills.ts): a step a later one asks
 * everything of, once that one has settled. Without it a whole ladder comes back every week.
 */
export function earCoverable(cards: readonly EarCardState[]): string[] {
  return cards.filter((c) => !c.paused && !c.setAside && cards.some((o) => o.settled && covers(o.step, c.step))).map((c) => c.id);
}

// ==== What the Ear training screen lists ====

const NOT_STARTED = 'Not started yet';
const STARTED_AFTER = 'You started after this step';

/** A step's name in another's row: without what the heading says when they're under the same one. */
function nameBeside(step: EarDrillStep, other: EarDrillStep): string {
  const [s, o] = [stepsOf(step.mode)[step.step], stepsOf(other.mode)[other.step]];
  return s.group === o.group ? listedTitle(s) : s.title;
}

/** One step's row, under its group's heading, which its title leaves out. */
function earRow(step: EarDrillStep, cards: readonly SkillCardInfo[]): SkillRow & { known: boolean } {
  const cardOf = (s: EarDrillStep) => cards.find((c) => earStepOf(c.tags) === s);
  const card = cardOf(step);
  const title = listedTitle(stepsOf(step.mode)[step.step]);
  if (!card) {
    const from = earStarted(cards)[step.mode];
    return from !== undefined && step.step < from ? { title, detail: STARTED_AFTER, locked: false, covered: true, known: true } : { title, detail: 'Not added yet', locked: false, known: false };
  }
  const aside = setAsideOf(card.tags);
  if (aside === 'stopped') return { title, detail: 'Stopped', locked: false, known: false, ...(card.noteId ? { action: { kind: 'start' as const, noteId: card.noteId } } : {}) };
  if (aside) {
    const by = EAR_STEPS.filter((s) => covers(s, step));
    const now = by.find((s) => cardOf(s)?.settled) ?? by[0];
    return { title, detail: now ? `Covered by “${nameBeside(now, step)}”` : 'Covered by a later step', locked: false, covered: true, known: true };
  }
  if (card.suspended) {
    const before = stepBefore(step, (s) => !!cardOf(s));
    return { title, detail: before && !card.started ? `Starts once you know “${nameBeside(before, step)}” well` : 'Suspended', locked: true, known: false };
  }
  if (!card.started) return { title, detail: NOT_STARTED, locked: false, known: false };
  const known = card.settled;
  if ((card.weeks ?? 0) >= STOP_SUGGESTED_AFTER && card.noteId) return { title, detail: `Right ${card.weeks} weeks in a row`, locked: false, clean: true, known, action: { kind: 'stop', noteId: card.noteId } };
  return { title, detail: dueText(card.dueInDays), meter: card.percent, locked: false, known };
}

/** A group of a mode's steps, in one row: how many are known well, and the step it's on. */
export interface EarGroupRow {
  group: EarGroup;
  title: string;
  /** The step it's on and when that's next due, a line each; or what the group waits for. */
  detail: string;
  /** Steps due a week or more out, or that nothing needs to ask any more. */
  known: number;
  /** Every step waits for another group. */
  locked: boolean;
  rows: SkillRow[];
}

export interface EarSection { mode: EarMode; title: string; groups: EarGroupRow[] }

function groupRow(mode: EarMode, group: EarGroup, cards: readonly SkillCardInfo[]): EarGroupRow {
  const rows = EAR_STEPS.filter((s) => s.mode === mode && stepsOf(mode)[s.step].group === group).map((s) => earRow(s, cards));
  // The furthest one that comes up. None does before the group starts, or once every step is covered.
  const on = rows.findLast((r) => r.meter !== undefined || r.clean || r.detail === NOT_STARTED);
  const known = rows.filter((r) => r.known).length;
  const next = rows.find((r) => !r.known) ?? rows[rows.length - 1];
  return { group, title: EAR_GROUPS[group].title, detail: on ? `${on.title}\n${on.detail}` : rows.every((r) => r.detail === STARTED_AFTER) ? 'You started after these steps' : next.detail, known, locked: !on && next.locked, rows };
}

/** The modes that have been added, each group of steps in order. */
export const earSections = (cards: readonly SkillCardInfo[]): EarSection[] =>
  EAR_MODES.filter((mode) => cards.some((c) => earStepOf(c.tags)?.mode === mode)).map((mode) => ({
    mode, title: EAR_MODE_TITLES[mode], groups: [...new Set(stepsOf(mode).map((s) => s.group))].map((group) => groupRow(mode, group, cards)),
  }));
