import { useEffect, useRef } from 'react';
import type { DeckRow } from '../core/deckTree';
import type { AnkiLink } from '../db/ankiLink';
import { applyUserFrames } from '../tools/userFrames';
import type { Repo } from '../db/repo';

/**
 * Puts the frames the owner added (src/tools/userFrames.ts) in use: read from the Anki collection when it opens and
 * again whenever the deck list is read, which a sync (and so the MCP adding one) causes. A frame the screen is already
 * showing is not rebuilt: `applyUserFrames` runs only when what was read differs from what was last applied.
 * Without it the drill and Skill cards know the app's own frames only.
 */
export function useUserFrames(repo: (Repo & AnkiLink) | null, decks: DeckRow[]): void {
  const applied = useRef('');
  useEffect(() => {
    if (!repo) return undefined;
    let live = true;
    repo.ankiUserFrames().then(({ frames }) => {
      if (!live) return;
      const key = JSON.stringify(frames);
      if (key === applied.current) return;
      applied.current = key;
      applyUserFrames(frames);
    }).catch(() => undefined);
    return () => { live = false; };
  }, [repo, decks]);
}
