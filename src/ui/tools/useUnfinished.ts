import { useEffect } from 'react';
import type { SituationFeedback } from '../../reader/api';
import { carryOn } from '../../reader/carryOn';
import type { Chat } from '../../reader/situations';
import { worthKeeping } from '../../reader/unfinished';
import { dropUnfinished, keepUnfinished } from '../../reader/unfinishedStorage';

/** The conversation being had: when it began, which it's kept under, and for one gone back to, how it was then. */
export interface Going {
  started: number;
  from?: Chat;
}

/**
 * Keeps a conversation on this phone as it's talked (src/reader/unfinished.ts), so leaving it, or the app, loses nothing and it can be
 * gone on with later; after feedback partway it's kept ready to go on from there. Once it's over it's taken out.
 */
export function useUnfinished({ going, chat, feedback, at, partway, handsFree, heardOnly }: {
  /** None for one opened from Past conversations. */
  going: Going | undefined;
  chat: Chat | null;
  feedback: SituationFeedback | null;
  /** When the feedback came. */
  at: number | undefined;
  /** The feedback is how it's going: the conversation isn't over. */
  partway: boolean;
  handsFree: boolean;
  heardOnly: boolean;
}): void {
  useEffect(() => {
    if (!going || !chat) return;
    if (feedback && !partway) { void dropUnfinished(going.started); return; }
    // Only opened again, it's still from when it was last talked in.
    if (!feedback && (chat === going.from || !worthKeeping(chat))) return;
    void keepUnfinished({ started: going.started, at: Date.now(), handsFree, heardOnly, chat: feedback && at !== undefined ? carryOn(chat, feedback, at) : chat });
  }, [going, chat, feedback, at, partway, handsFree, heardOnly]);
}
