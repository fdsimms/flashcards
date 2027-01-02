// The Situations scenes the owner has done (docs/read-and-listen/architecture.md, Situations, "A scene again"):
// when each was last done, how many lines were right, who was in it and how it went, so it can be done again
// with the same person and one thing different. Kept on this phone (sceneHistoryStorage.ts). Pure, so it's
// tested; nothing here grades a card.
import type { Language, SituationFeedback, SituationLine, SituationRoles } from './api';
import { writtenWhen } from './journal';
import { linesRight } from './notMistake';
import { isAge, type Chat } from './situations';

export interface PastScene {
  language: Language;
  scene: string;
  /** When its feedback came, in ms since the epoch. */
  at: number;
  /** Lines right, of how many Claude looked at. */
  right: number;
  asked: number;
  roles: SituationRoles;
  /** The conversation as it went, for Claude to begin from. */
  last: SituationLine[];
  /** What was different each time it was done again, newest last, so the next time is something else. */
  before: string[];
  /** Where the learner was and why, when they started it (`Chat.opening`): the same when it's done again. */
  opening?: string;
}

/** Newest first. */
export type SceneHistory = readonly PastScene[];

/** The most scenes kept for each language; the oldest go. */
export const SCENES_KEPT = 60;
/** The most earlier differences sent with a scene, as the server takes them (its `MAX_BEFORE`). */
export const BEFORE_MAX = 8;

const key = (scene: string) => scene.replace(/\s+/g, ' ').trim().toLowerCase();
const same = (a: Pick<PastScene, 'language' | 'scene'>, language: Language, scene: string) => a.language === language && key(a.scene) === key(scene);

/**
 * Whether a conversation is a scene to be done again: not Just talk, not a picture described, which is a new one each time, not a cram's or theme's rehearsal, which has its
 * own page, and not one picked up again from How it went, whose feedback is about only some of its lines.
 */
export const isScene = (chat: Chat): boolean => !chat.friend && !chat.picture && chat.words === undefined && chat.partner !== 'tutor' && chat.checkFrom === undefined;

/** The scene just done, as it's kept; null before the other person had a part. */
export function pastOf(chat: Chat, feedback: Pick<SituationFeedback, 'lines'>, at: number): PastScene | null {
  if (!chat.roles) return null;
  const changed = chat.again?.changed;
  return {
    language: chat.language,
    scene: chat.scene,
    at,
    right: linesRight(feedback),
    asked: feedback.lines.length,
    roles: chat.roles,
    last: chat.lines.map((l) => (l.speaker === 'them' ? { speaker: 'them', text: l.turn.line } : { speaker: 'you', text: l.text })),
    before: [...(chat.again?.before ?? []), ...(changed ? [changed] : [])].slice(-BEFORE_MAX),
    ...(chat.opening ? { opening: chat.opening } : {}),
  };
}

/** The history with a scene done: in place of the time before, at the top, and the oldest past `SCENES_KEPT` gone. */
export function withScene(history: SceneHistory, past: PastScene): PastScene[] {
  const rest = history.filter((p) => !same(p, past.language, past.scene));
  let kept = 0;
  return [past, ...rest].filter((p) => p.language !== past.language || ++kept <= SCENES_KEPT);
}

/** The history with the scene done at `at` counted again from this feedback, as `withFeedback` (pastConversations.ts). Done again since, nothing changes. */
export const withRight = (history: SceneHistory, at: number, feedback: Pick<SituationFeedback, 'lines'>): PastScene[] =>
  history.map((p) => (p.at === at ? { ...p, right: linesRight(feedback) } : p));

/** A scene as it was last done, or undefined when it hasn't been. */
export const pastScene = (history: SceneHistory, language: Language, scene: string): PastScene | undefined => history.find((p) => same(p, language, scene));

/** A scene to pick from, as the server lists it. */
export interface SceneChoice {
  name: string;
  trip: boolean;
}

/** What the scene list shows: the ones done, newest first (typed ones too), then the rest by whether they come up on a trip. */
export function sceneSections(scenes: readonly SceneChoice[], history: SceneHistory, language: Language): { again: PastScene[]; trip: string[]; everyday: string[] } {
  const again = history.filter((p) => p.language === language);
  const left = scenes.filter((s) => !again.some((p) => key(p.scene) === key(s.name)));
  return { again, trip: left.filter((s) => s.trip).map((s) => s.name), everyday: left.filter((s) => !s.trip).map((s) => s.name) };
}

/** "today", "yesterday", "Sunday", "Dec 3". */
function doneWhen(past: PastScene, now: Date, dayStartsAtHour: number): string {
  const when = writtenWhen(new Date(past.at).toISOString(), now, dayStartsAtHour);
  return when === 'Today' || when === 'Yesterday' ? when.toLowerCase() : when;
}

/** Under the scene in the list: "Last done Sunday". */
export const lastDoneText = (past: PastScene, now: Date, dayStartsAtHour: number): string => `Last done ${doneWhen(past, now, dayStartsAtHour)}`;

/** On its start screen: "You did it Sunday.", "You did it on Dec 3." */
export function didItText(past: PastScene, now: Date, dayStartsAtHour: number): string {
  const when = doneWhen(past, now, dayStartsAtHour);
  return `You did it ${/\d/.test(when) ? 'on ' : ''}${when}.`;
}

/** Beside it in the list: "2 of 4 right"; undefined when Claude said nothing about any line. */
export const rightShort = (past: Pick<PastScene, 'right' | 'asked'>): string | undefined => (past.asked ? `${past.right} of ${past.asked} right` : undefined);

/** On its start screen: "2 of 4 lines were right."; undefined as `rightShort`. */
export const rightText = (past: PastScene): string | undefined =>
  (past.asked ? `${past.right} of ${past.asked} ${past.asked === 1 ? 'line was' : 'lines were'} right.` : undefined);

/** The history as it was saved, leaving out anything unreadable. */
export function parseSceneHistory(value: unknown): PastScene[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((v): PastScene[] => {
    const p = v as Partial<PastScene> | null;
    const r = p?.roles;
    if (!p || typeof p.language !== 'string' || typeof p.scene !== 'string' || !p.scene || typeof p.at !== 'number') return [];
    if (!r || typeof r.you !== 'string' || typeof r.them !== 'string' || typeof r.name !== 'string' || (r.gender !== 'male' && r.gender !== 'female')) return [];
    return [{
      language: p.language,
      scene: p.scene,
      at: p.at,
      right: typeof p.right === 'number' ? p.right : 0,
      asked: typeof p.asked === 'number' ? p.asked : 0,
      roles: { you: r.you, them: r.them, name: r.name, gender: r.gender, ...(isAge(r.age) ? { age: r.age } : {}) },
      last: (Array.isArray(p.last) ? p.last : []).filter((l): l is SituationLine => (l?.speaker === 'you' || l?.speaker === 'them') && typeof l.text === 'string' && !!l.text).map(({ speaker, text }) => ({ speaker, text })),
      before: (Array.isArray(p.before) ? p.before : []).filter((b): b is string => typeof b === 'string' && !!b).slice(-BEFORE_MAX),
      ...(typeof p.opening === 'string' && p.opening ? { opening: p.opening } : {}),
    }];
  });
}
