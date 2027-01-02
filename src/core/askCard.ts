import { isOmnilanguage } from './cards';
import { htmlToText, textToHtml } from './html';
import { cardReading } from './readings';
import { readerLanguageOf } from './leechHint';
import { missedCardText } from './missedCard';
import { drillOfTags, type GrammarStep } from '../tools/skills';
import { grammarPoint } from './grammar';
import type { CardKind, Note, NoteType } from './types';
import type { Language } from '../reader/api';

/**
 * Asking Claude about the card on screen. The question is typed by the learner and only sent then;
 * what Claude answers is shown, never graded or scheduled. The card goes as plain text so any note
 * type can be asked about, not only Omnilanguage.
 */

/** The card as Claude is told about it. */
export interface CardForClaude {
  /** The note's language when Read & Listen writes in it; other note types may not say. */
  language?: Language;
  front: string;
  back: string;
  /** The note's example sentence and mnemonic, when it has them. */
  details: string;
  /** A grammar point's card: Claude is told the point's lesson, and the sheet offers questions about grammar (`GRAMMAR_QUESTIONS`). */
  grammar?: boolean;
}

export interface AskTurn {
  role: 'user' | 'assistant';
  content: string;
}

/** Quick questions offered under an answer; tapping one sends it. */
export const SUGGESTED_QUESTIONS = ['Give me another example', 'How is this used?', 'What is a similar word?'] as const;

/** The same for a grammar point's card, where there's no word to ask about. */
export const GRAMMAR_QUESTIONS = ['Give me another example', "When doesn't this apply?", "What's a common mistake?"] as const;

/** The same for a corrected line of a conversation (AskLine). */
export const LINE_QUESTIONS = ['Why is this wrong?', 'How would you say it?', 'Was mine understandable?'] as const;

/** The same where nothing was wrong with the line but what the phone wrote. */
export const MISHEARD_QUESTIONS = ['How would you say it?', 'What does the word the phone wrote mean?'] as const;

/** Said when Claude names no word in a chat, and when it couldn't be asked. */
export const NO_WORD_IN_CHAT = "Couldn't find a word in this chat. Say which word you mean, then try again.";
export const WORD_FAILED = { what: "Couldn't get a word from Claude.", next: 'Try again.' };

const LINE = (label: string, html: string | undefined) => {
  const text = htmlToText(html ?? '').replace(/\s+/g, ' ').trim();
  return text ? `${label}${text}` : '';
};

/**
 * The card's front and back as text. An Omnilanguage note is its word and meaning (with the
 * transliteration), whichever way the card asks; any other note type is what its template renders.
 * Undefined when there's nothing to say about the card (a template with no text).
 */
export function cardForClaude(note: Note, noteType: NoteType | undefined, kind: CardKind): CardForClaude | undefined {
  if (isOmnilanguage(note)) {
    const entry = LINE('', note.fields.Entry);
    const meaning = LINE('', note.fields.Meaning);
    if (!entry || !meaning) return undefined;
    const translit = LINE('', note.fields.Transliteration) || cardReading(note.fields.KanaReading);
    return {
      language: readerLanguageOf(note),
      front: translit ? `${entry} (${translit})` : entry,
      back: meaning,
      details: [LINE('Example: ', note.fields.Context), LINE('Mnemonic: ', note.fields.Mnemonic)].filter(Boolean).join('\n'),
    };
  }
  // A grammar point's card is asked about from its lesson (SkillDrill's GrammarLesson): the point's
  // name, the explanation the lesson shows, and the catalog's examples, so Claude answers about the
  // point as it was taught rather than the card's Front, which only says what to practice.
  const drill = drillOfTags(note.tags);
  const point = drill?.step.group === 'grammar' ? grammarPoint((drill.step as GrammarStep).point) : undefined;
  if (drill && point) {
    return grammarForClaude('The card teaches this grammar point; the back is its lesson.', { ...point, language: drill.language });
  }
  // A skill drill is all in its front (language, step, what to do); its back is shared boilerplate.
  if (drill) {
    const front = htmlToText((note.fields.Front ?? '').replace(/<\/div>/gi, '\n')).split('\n').map((l) => l.trim()).filter(Boolean).join('\n');
    return front ? { language: readerLanguageOf(note), front, back: 'Rated by how it went.', details: '' } : undefined;
  }
  const text = missedCardText(note, noteType, kind);
  return text ? { language: readerLanguageOf(note), front: text.question, back: text.answer, details: '' } : undefined;
}

/** A grammar point, or a page of the grammar book, as Claude is told about it: `about` says what the back is. */
export function grammarForClaude(about: string, page: { language: Language; name: string; explanation: string; example?: string }): CardForClaude {
  return {
    language: page.language,
    front: page.name,
    back: page.explanation.replace(/\*\*/g, '').replace(/^> /gm, '').replace(/\n\s*\n/g, '\n').trim(),
    details: [about, page.example ? `Examples: ${page.example}` : ''].filter(Boolean).join('\n'),
    grammar: true,
  };
}

/** The conversation as the server takes it: the new question added last. */
export function withQuestion(turns: AskTurn[], question: string): AskTurn[] {
  return [...turns, { role: 'user', content: question.trim() }];
}

/**
 * The turn that asks for a note to keep, sent after the conversation so far (never shown in it).
 * An answer is often a few paragraphs, which is never what belongs in the card's Notes, so Claude
 * writes the short version and the learner edits it before it's added.
 */
export const NOTE_REQUEST =
  'Write a note about this card that I can keep with it, based on what we just discussed. ' +
  'One or two short lines of plain text: only what is worth remembering, such as the rule or one example with its translation. ' +
  'No markdown, no introduction.';

/** The conversation with the request for a note added last, as the server takes it. */
export function withNoteRequest(turns: AskTurn[]): AskTurn[] {
  return [...turns, { role: 'user', content: NOTE_REQUEST }];
}

/**
 * The turn that asks which word to add to the deck, sent after the conversation so far (never shown
 * in it). One word and its meaning on one line, so `wordDraft` can read it and the learner can edit
 * both before the word goes to the note queue, where Claude writes the rest.
 */
export const WORD_REQUEST =
  'Which one word or short phrase from our conversation should I add to my flashcard deck? ' +
  'Answer with only that, on one line, as: word | meaning. ' +
  'Write the word in the language I am learning, as a dictionary lists it, and the meaning in English in a few words. ' +
  'No romanization, no markdown, no introduction. If there is no clear word, answer with just: none';

/** The conversation with the request for a word added last, as the server takes it. */
export function withWordRequest(turns: AskTurn[]): AskTurn[] {
  return [...turns, { role: 'user', content: WORD_REQUEST }];
}

/** The longest word and meaning the box takes; a reply longer than this isn't a word. */
const WORD_MAX = 60;
const MEANING_MAX = 120;

/**
 * The word and meaning in Claude's reply to `WORD_REQUEST`, or null when it named none (no bar, an
 * empty side, "none", or something too long to be a word). Markdown marks and quotes are taken off
 * and only the first line is read.
 */
export function wordDraft(answer: string): { word: string; meaning: string } | null {
  const line = noteDraft(answer).split('\n').map((l) => l.trim()).find(Boolean) ?? '';
  const bar = line.indexOf('|');
  if (bar < 0) return null;
  const clean = (s: string) => s.trim().replace(/^["'“”‘’`]+|["'“”‘’`]+$/g, '').trim();
  const word = clean(line.slice(0, bar));
  const meaning = clean(line.slice(bar + 1).replace(/\s*\|\s*/g, '; '));
  if (!word || !meaning || word.length > WORD_MAX || meaning.length > MEANING_MAX) return null;
  return { word, meaning };
}

/**
 * A drafted note as plain text for the box the learner edits: emphasis marks and list bullets the
 * model slipped in anyway are taken off, since Notes show them literally.
 */
export function noteDraft(answer: string): string {
  return answer
    .replace(/\*\*(.+?)\*\*/gs, '$1')
    .replace(/(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])/gs, '$1')
    .replace(/^[ \t]*(?:[-*•]|\d+\.)[ \t]+/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * The note's fields with an answer from Claude added to Notes: under what's already there, after a
 * blank line, so earlier notes aren't lost. A blank answer changes nothing.
 */
export function withNotesAnswer(fields: Record<string, string>, answer: string): Record<string, string> {
  const text = answer.trim();
  if (!text) return fields;
  const added = textToHtml(text);
  const existing = fields.Notes ?? '';
  return { ...fields, Notes: htmlToText(existing) ? `${existing}<br><br>${added}` : added };
}

/** The card as a message to paste or open in another chat. */
export function cardMessage(card: CardForClaude): string {
  const lines = ["I'm reviewing a flashcard."];
  lines.push(`Front: ${card.front}`, `Back: ${card.back}`);
  if (card.details) lines.push(card.details);
  return lines.join('\n');
}

/** Long enough for a card and a question, short enough for a link to open reliably. */
const MAX_LINK_CHARS = 1800;

/**
 * A claude.ai link that opens a new chat with the card and the question typed so far in the
 * message box, for asking in the Claude app instead of through this server's key. The text is
 * cut to a length links open reliably at, and ends with "My question:" for the learner to finish
 * when none is typed yet.
 */
export function claudeChatLink(card: CardForClaude, question: string): string {
  const ask = question.trim() || '';
  const tail = `\n\nMy question: ${ask}`;
  const head = cardMessage(card).slice(0, Math.max(0, MAX_LINK_CHARS - tail.length));
  return `https://claude.ai/new?q=${encodeURIComponent(head + tail)}`;
}
