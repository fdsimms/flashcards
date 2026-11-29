import type { CramSayQuestionRequest, Language } from '../reader/api';
import { THEME_SAID_CHARS, THEME_TOPIC_CHARS } from './cramThemes';

/**
 * What you want to talk about (a cram's first planning step): the learner says it in English, either
 * answering Claude's questions one at a time (server/reader's cram_say.py) or writing it all at once.
 * What they said becomes their talking point (`themesRequest`'s `said`). Pure, so it's tested.
 * Nothing here schedules or writes a card.
 */

/** The server's `cram_say.MAX_TURNS`, `MAX_TURN_CHARS` and `MAX_SAID`: more would be refused. */
export const SAY_TURNS_MAX = 20;
export const SAY_TURN_CHARS = 600;
export const SAY_SAID_MAX = THEME_SAID_CHARS;
/** Questions Claude asks before the chat stops offering another one: enough to cover a topic, few enough to finish. */
export const SAY_QUESTIONS = 5;

export interface SayTurn {
  asker: 'claude' | 'you';
  text: string;
}

const plain = (text: string) => text.replace(/\s+/g, ' ').trim();

/** The request for the next question of the chat: the turns so far (the latest `SAY_TURNS_MAX`), each tidied and kept within what the server takes. */
export function questionRequest(language: Language, topic: string, turns: SayTurn[]): CramSayQuestionRequest {
  return {
    language,
    topic: plain(topic).slice(0, THEME_TOPIC_CHARS),
    turns: turns
      .map((t) => ({ asker: t.asker, text: plain(t.text).slice(0, SAY_TURN_CHARS) }))
      .filter((t) => t.text)
      .slice(-SAY_TURNS_MAX),
  };
}

/** Whether Claude has another question to ask: fewer than `SAY_QUESTIONS` asked, and the last one is answered. */
export function canAskMore(turns: SayTurn[]): boolean {
  return turns.filter((t) => t.asker === 'claude').length < SAY_QUESTIONS && turns[turns.length - 1]?.asker === 'you';
}

/** Whether there's anything to turn into lines: at least one answer with something in it. */
export const hasAnswer = (turns: SayTurn[]): boolean => turns.some((t) => t.asker === 'you' && plain(t.text));

/** A chat as what the learner said: each answer under the question it answers, the newest kept when it's longer than the server takes. */
export function saidFromTurns(turns: SayTurn[]): string {
  const lines: string[] = [];
  let question = '';
  for (const t of turns) {
    const text = plain(t.text);
    if (!text) continue;
    if (t.asker === 'claude') question = text;
    else {
      lines.push(question ? `Asked: ${question} Said: ${text}` : text);
      question = '';
    }
  }
  const joined = lines.join('\n');
  return joined.length > SAY_SAID_MAX ? joined.slice(joined.length - SAY_SAID_MAX) : joined;
}

/** What the free write's box holds as what was said, within what the server takes. */
export const saidFromText = (text: string): string => plain(text).slice(0, SAY_SAID_MAX);

/** A chat's answers alone, one per line, within what the server takes: what the cram keeps of it, without the questions around them. */
export function answersFromTurns(turns: SayTurn[]): string {
  return turns.filter((t) => t.asker === 'you').map((t) => plain(t.text)).filter(Boolean).join('\n').slice(-SAY_SAID_MAX);
}

/** `title`, or with a number after it when the cram already has a talking point by that name (ignoring case): "Race day 2". */
export function freeTitle(title: string, taken: string[]): string {
  const used = new Set(taken.map((t) => t.toLowerCase()));
  if (!used.has(title.toLowerCase())) return title;
  for (let n = 2; ; n++) if (!used.has(`${title} ${n}`.toLowerCase())) return `${title} ${n}`;
}
