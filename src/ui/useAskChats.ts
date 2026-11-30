import { useRef } from 'react';
import type { AskTurn } from '../core/askCard';

/**
 * Ask Claude's chats, kept for as long as Review is open, one per note. The sheet unmounts when it
 * closes, so its own state is gone by the next time it opens: without this, closing the sheet (or
 * asking about the card again) threw the conversation away. Only a chat that ends on an answer is
 * kept, never a question still waiting for one. A ref, not state: the sheet reads it when it opens,
 * and nothing on screen changes when a chat is saved.
 */
export function useAskChats() {
  const chats = useRef(new Map<string, AskTurn[]>());
  return {
    get: (noteId: string | undefined): AskTurn[] | undefined => (noteId ? chats.current.get(noteId) : undefined),
    set: (noteId: string | undefined, turns: AskTurn[]) => {
      if (!noteId) return;
      if (turns.length) chats.current.set(noteId, turns);
      else chats.current.delete(noteId);
    },
  };
}
