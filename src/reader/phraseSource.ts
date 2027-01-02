// Where the phrase popup (ui/reader/ReaderPhrase.tsx) gets a picked phrase's explanation and the answers to
// questions about it: a text on the server, or a Situations conversation that only the phone has. Pure, so it's
// tested; nothing here grades a card or writes a note.
import { withWordRequest, wordDraft, type AskTurn } from '../core/askCard';
import { canonicalText } from '../core/letters';
import type { Api, PhraseExplanation, SituationFeedback, SituationPhrase } from './api';
import { lineCorrected } from './notMistake';
import type { Chat } from './situations';

export interface PhraseSource {
  explain: (simple: boolean, inLanguage: boolean) => Promise<PhraseExplanation>;
  /** Claude's answer to the last of `turns`. */
  ask: (turns: AskTurn[], inLanguage: boolean) => Promise<string>;
  /** What's been asked about it already. */
  asked: () => Promise<AskTurn[]>;
  /** The word worth adding to the deck from what was asked, or null when there's none. A text's questions have none: its words are added from the page. */
  word?: (turns: AskTurn[]) => Promise<{ word: string; meaning: string } | null>;
}

/** A phrase in a text. `line` and `toLine` are its first and last. The server keeps its explanation, and its questions for a couple of hours. */
export function textPhrase(api: Pick<Api, 'explainPhrase' | 'askPhrase' | 'phraseChat'>, textId: number, line: number, toLine: number, phrase: string): PhraseSource {
  return {
    explain: (simple, inLanguage) => api.explainPhrase(textId, line, toLine, phrase, simple, inLanguage),
    ask: (turns, inLanguage) => api.askPhrase(textId, line, toLine, phrase, turns, inLanguage),
    asked: () => api.phraseChat(textId, line, phrase),
  };
}

/** Why a lesson's counting word is the one to say (LessonWhy.tsx): `taught` is what its page already says. Nothing of it is kept. */
export function lessonQuestion(api: Pick<Api, 'askCard'>, word: string, taught: string): Pick<PhraseSource, 'ask' | 'asked'> {
  return {
    ask: (turns) => api.askCard({ language: 'th', front: `Why ${word}?`, back: taught, details: '' }, turns),
    asked: () => Promise.resolve([]),
  };
}

/** Which sentence of a finished conversation a phrase is in: the line said, or Claude's correction of it. */
export interface SaidAt {
  index: number;
  correction: boolean;
}

/** The most English the server takes with a line (its `MAX_CHARS`). */
const ENGLISH_MAX = 400;

/**
 * The conversation as the server is sent it to explain a phrase: every line, what it says in English, and the correction of each that needed one.
 * All in canonicalText's spelling, as the drawn comparison is (typedCompare.ts): the server refuses a phrase it can't find in its line.
 */
export function saidPhrase(chat: Chat, feedback: Pick<SituationFeedback, 'lines'>, at: SaidAt, phrase: string): SituationPhrase {
  const judged = new Map(feedback.lines.map((l) => [l.index, l]));
  return {
    language: chat.language,
    scene: chat.scene,
    name: chat.roles?.name ?? 'Them',
    lines: chat.lines.map((l, i) => {
      if (l.speaker === 'them') return { speaker: 'them', text: canonicalText(l.turn.line), english: l.turn.english.slice(0, ENGLISH_MAX), corrected: '' };
      const j = judged.get(i);
      const corrected = j && lineCorrected(j) ? canonicalText(j.corrected) : '';
      return { speaker: 'you', text: canonicalText(l.text), english: ((corrected ? j?.corrected_english : j?.meant) ?? '').slice(0, ENGLISH_MAX), corrected };
    }),
    index: at.index,
    in_correction: at.correction,
    phrase: canonicalText(phrase),
  };
}

/** What Claude has said about a conversation's phrases while its screen is open, since the server keeps none of it: opening one again asks nothing. */
export type SaidKept = Map<string, { explained: Partial<Record<'plain' | 'simple', PhraseExplanation>>; turns: AskTurn[] }>;

/** A phrase in a finished conversation. */
export function conversationPhrase(api: Pick<Api, 'explainSaid' | 'askSaid'>, said: SituationPhrase, kept: SaidKept): PhraseSource {
  const key = `${said.index}:${said.in_correction}:${said.phrase}`;
  const mine = kept.get(key) ?? { explained: {}, turns: [] };
  kept.set(key, mine);
  return {
    explain: async (simple, inLanguage) => {
      const how = simple ? 'simple' : 'plain';
      return (mine.explained[how] ??= await api.explainSaid(said, simple, inLanguage));
    },
    ask: async (turns, inLanguage) => {
      const answer = await api.askSaid(said, turns, inLanguage);
      mine.turns = [...turns, { role: 'assistant', content: answer }];
      return answer;
    },
    asked: async () => mine.turns,
    // Asked for after the questions, and not kept with them.
    word: async (turns) => wordDraft(await api.askSaid(said, withWordRequest(turns), false)),
  };
}
