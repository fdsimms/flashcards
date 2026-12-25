// What a character asks the learner after a text written for a course unit (server/reader character_asks.py; the text is
// unitText.ts): two questions, answered aloud or typed, then checked by Claude the way a scene's lines are. Skipping
// them leaves nothing waiting, and nothing here grades a card or counts toward the unit's check.
// Pure, so it's tested.
import type { CharacterAsks, Language, ReaderText, SituationConversation, SituationTurn } from './api';
import type { Particle } from './lessons';
import { MAX_LINE } from './situations';

/** The character's questions on a text, when it has some. */
export const asksOf = (text: Pick<ReaderText, 'asks'>): CharacterAsks | null => (text.asks?.lines.length ? text.asks : null);

/** Question `at` as a line of theirs, for the bubble Situations draws (`TheirLine`). */
export function askTurn(asks: CharacterAsks, at: number): SituationTurn {
  const { text, english, words } = asks.lines[at];
  return { line: text, english, words, unknown: [], done: false, audio: null };
}

/** An answer as it's kept: its spacing tidied, and no longer than a line can be. */
export const tidyAnswer = (text: string): string => text.replace(/\s+/g, ' ').trim().slice(0, MAX_LINE);

/** The questions and the answers given, as a conversation for Claude to check: each question, then its answer. */
export function asksConversation(language: Language, asks: CharacterAsks, answers: readonly string[], particle?: Particle): SituationConversation {
  return {
    language, scene: asks.place,
    roles: { you: 'someone they know', them: 'a character in a story the learner has just read', name: asks.name, gender: asks.gender },
    lines: asks.lines.slice(0, answers.length).flatMap((q, i) => [{ speaker: 'them' as const, text: q.text }, { speaker: 'you' as const, text: answers[i] }]),
    ...(language === 'th' && particle ? { particle } : {}),
  };
}

/** Where answer `at` is in the conversation, which is how the feedback names it. */
export const answerIndex = (at: number): number => at * 2 + 1;
