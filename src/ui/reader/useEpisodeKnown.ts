import { useEffect, useState } from 'react';
import type { Api, GlossLanguage } from '../../reader/api';
import { knownBatches } from '../../reader/podcasts';

/**
 * How much of each episode in a show's list the deck knows (docs/read-and-listen/architecture.md, "How much you'd
 * know"), asked of the server a few episodes at a time while the list is open (`knownBatches`): a guid maps to its
 * share, or to null when it can't be scored. Asking stops when the list closes or another show opens, and on the
 * first request that fails (offline, an older server), leaving the rows without the tag. Reads only.
 */
export function useEpisodeKnown(api: Api, language: GlossLanguage, feed: string, episodes: readonly { guid: string; transcript: boolean }[]): ReadonlyMap<string, number | null> {
  const [known, setKnown] = useState<{ feed: string; language: GlossLanguage; scores: ReadonlyMap<string, number | null> }>({ feed, language, scores: new Map() });
  const scores = known.feed === feed && known.language === language ? known.scores : null;
  useEffect(() => {
    let live = true;
    const have = new Set(scores?.keys() ?? []);
    void (async () => {
      for (const guids of knownBatches(episodes, have)) {
        try {
          const found = await api.podcastKnown(language, feed, guids);
          if (!live) return;
          // A functional update keyed by the show, so an answer for a show already left is never written over another's.
          setKnown((prev) => {
            const base = prev.feed === feed && prev.language === language ? prev.scores : new Map<string, number | null>();
            const next = new Map(base);
            for (const e of found.episodes) next.set(e.guid, e.coverage ?? null);
            return { feed, language, scores: next };
          });
        } catch {
          return;
        }
      }
    })();
    return () => { live = false; };
    // `scores` is read once as the list opens, to skip what's scored; its own updates mustn't start the asking again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, language, feed, episodes]);
  return scores ?? EMPTY;
}

const EMPTY: ReadonlyMap<string, number | null> = new Map();
