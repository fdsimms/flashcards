import type { AskTurn } from './askCard';
import { AGENT_FLAG_REASONS, type AgentFlagReason } from './agentFlag';
import { htmlToText } from './html';
import { readerLanguageOf } from './leechHint';
import type { Note } from './types';
import type { Language } from '../reader/api';

/**
 * Fix with Claude now: a flagged card's fix, suggested by Read & Listen's server and applied only when
 * the owner taps Apply. The server answers with each changed field's whole new value; this checks the
 * answer again before it's shown (the server's own check could be older than the app) and writes the
 * accepted fields back. Nothing here schedules or grades a card.
 */

/** What the server is asked: the note's fields as stored, why it was flagged, and what the owner typed. */
export interface FixRequest {
  language?: Language;
  fields: Record<string, string>;
  reason: string;
  note: string;
  /** The chat the change was asked for in (Ask Claude's Change this card's text); a flag sends none. */
  chat?: AskTurn[];
}

/** What the server answers. */
export interface FixResponse {
  changes: Record<string, string>;
  explanation: string;
}

export interface FieldChange {
  field: string;
  before: string;
  after: string;
}

export interface FixProposal {
  changes: FieldChange[];
  explanation: string;
  /** Suggested changes that were left out because they'd drop or add a recording or image; the sheet says how many. */
  skipped: number;
}

/**
 * A flag's fix request. `thread` is the follow-up so far (see `followUpThread`): present once the
 * learner has replied to a suggestion, it goes as the chat so the server answers the reply.
 */
export function fixRequest(note: Note, reason: AgentFlagReason, text: string, thread?: AskTurn[]): FixRequest {
  const label = AGENT_FLAG_REASONS.find((r) => r.slug === reason)?.label ?? reason;
  const req: FixRequest = { language: readerLanguageOf(note), fields: note.fields, reason: label, note: text.trim() };
  return thread?.length ? { ...req, chat: latestTurns(thread) } : req;
}

/** The longest a reply to a suggestion can be. */
export const REPLY_MAX = 600;

/** The most characters of one chat turn the server takes. */
const TURN_MAX = 1500;

/** The learner's side of a flag's first turn, which a chat has to start with. The flag itself goes in the request's own fields. */
const FLAG_TURN = 'Please fix this card as flagged.';

/** The latest turns the server takes, starting at a learner's turn. */
function latestTurns(turns: AskTurn[]): AskTurn[] {
  let chat = turns.slice(-MAX_CHAT_TURNS);
  while (chat.length && chat[0].role !== 'user') chat = chat.slice(1);
  return chat;
}

/** A suggestion as Claude's own turn in the follow-up: its explanation, then each change as the field's new text. */
export function proposalTurn(proposal: FixProposal): string {
  const lines = [proposal.explanation || 'I found nothing to change.'];
  for (const c of proposal.changes) lines.push(`${c.field}: ${htmlToText(c.before)} -> ${htmlToText(c.after)}`);
  if (!proposal.changes.length) lines.push('(No change suggested.)');
  return lines.join('\n').slice(0, TURN_MAX);
}

/**
 * The thread to send when the learner replies to `proposal`: what came before (empty for the first
 * reply, which starts it with the flag), Claude's suggestion, then the reply. `before` is the thread
 * sent last time with Claude's answer to it already on the end.
 */
export function followUpThread(before: AskTurn[], proposal: FixProposal, reply: string): AskTurn[] {
  const start: AskTurn[] = before.length ? before : [{ role: 'user', content: FLAG_TURN }, { role: 'assistant', content: proposalTurn(proposal) }];
  return [...start, { role: 'user', content: reply.trim().slice(0, TURN_MAX) }];
}

/** The thread to keep once Claude has answered the reply: `sent` with the new suggestion on the end. */
export function threadAfter(sent: AskTurn[], proposal: FixProposal): AskTurn[] {
  return [...sent, { role: 'assistant', content: proposalTurn(proposal) }];
}

/** The reason sent with a change asked for in a chat, where there's no flag reason to name. */
export const CHAT_REASON = 'Change asked for in a chat about the card';

/** The most turns of a chat the server takes. */
export const MAX_CHAT_TURNS = 12;

/**
 * A fix asked for from Ask Claude: the chat is the request. The latest turns are sent (the server's
 * limit), starting at a learner's turn.
 */
export function chatFixRequest(note: Note, turns: AskTurn[]): FixRequest {
  return { language: readerLanguageOf(note), fields: note.fields, reason: CHAT_REASON, note: '', chat: latestTurns(turns) };
}

/** The recording and image references in a field, in order: a fix may not add, drop or move them. */
function mediaIn(html: string): string {
  return (html.match(/\[sound:[^\]]*\]|<img\b[^>]*>/gi) ?? []).join('\n');
}

/**
 * The fix as the owner should see it: only fields the note has, only ones that change, each at most
 * once, and none whose recordings or images differ from what's there now. A change left out for the
 * media rule is counted in `skipped`, never dropped without a word.
 */
export function checkFix(note: Note, response: FixResponse): FixProposal {
  const changes: FieldChange[] = [];
  let skipped = 0;
  for (const [field, after] of Object.entries(response.changes ?? {})) {
    const before = note.fields[field];
    if (before === undefined || typeof after !== 'string' || after === before) continue;
    if (mediaIn(before) !== mediaIn(after)) { skipped++; continue; }
    changes.push({ field, before, after });
  }
  return { changes, explanation: (response.explanation ?? '').trim(), skipped };
}

/** The note's fields with the proposal's changes written in. */
export function withFix(fields: Record<string, string>, proposal: FixProposal): Record<string, string> {
  const next = { ...fields };
  for (const c of proposal.changes) next[c.field] = c.after;
  return next;
}
