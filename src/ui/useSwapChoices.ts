import { useEffect, useMemo, useState } from 'react';
import type { Shelf } from '../reader/api';
import { isWatched, minutesFor } from '../reader/shelf';
import { prefs } from '../reader/storage';
import { storyName } from '../reader/stories';
import { itemName } from '../tools/todayCard';
import { produceChoices, slotOf, swapGroups, takeInChoices, watchChoices, type SwapGroup, type SwapSlot } from '../tools/planSwap';
import type { PlanItem } from '../tools/plan';
import { useApp } from './AppContext';
import { useNextVideos } from './reader/followedPlaylists';
import { useEpisodePlaces } from './reader/useEpisodePlaces';
import { useVideoPlaces } from './reader/useVideoPlace';
import type { SwapSource } from './planSwapSource';
import { useEarText } from './useEarText';

/**
 * What the plan's item in `slot` can be swapped for (src/tools/planSwap.ts), for the swap sheet. The shelf is read
 * again as the sheet opens, since the plan's copy is from when the day's plan was made and what's been read or added
 * since would be wrong. `groups` is undefined until it's all in, except a playlist's next video, which YouTube is asked
 * for and which has its row meanwhile. `missing` says what couldn't be listed.
 */
export function useSwapChoices(source: SwapSource | null, slot: SwapSlot): { current?: PlanItem; groups?: SwapGroup[]; missing: { shelf: boolean; playlists: boolean } } {
  const api = useApp().reader.api;
  const taking = slot === 'in';
  const language = source?.language;
  const [shelf, setShelf] = useState<Shelf | null>();
  useEffect(() => {
    if (!taking || !api || !language) return;
    let live = true;
    api.shelf(language).then((got) => { if (live) setShelf(got); }, () => { if (live) setShelf(null); });
    return () => { live = false; };
  }, [api, language, taking]);
  // Asking for an easy text can have one written, so only as the plan itself does.
  const ear = useEarText(api, language ?? null, source?.day ?? '', taking && !!source?.ear);
  const next = useNextVideos(api, language, taking && prefs().videos);
  const videos = useVideoPlaces();
  const episodes = useEpisodePlaces();

  const current = source?.items.find((i) => slotOf(i.kind) === slot && !i.language);
  const offer = source?.offer;
  const groups = useMemo(() => {
    if (!offer) return undefined;
    if (!taking) return swapGroups(produceChoices(offer), current, itemName);
    if ((api && shelf === undefined) || ear === undefined || !next) return undefined;
    const own = shelf?.own ?? [];
    const story = shelf?.story;
    const read = (t: Shelf['texts'][number]) => ({ id: t.id, title: t.title, minutes: minutesFor(t.lines), coverage: t.coverage });
    return swapGroups(takeInChoices({
      watch: watchChoices(own, videos, episodes),
      playlists: next.playlists,
      ...(story?.next ? { story: { ...read(story.next), episode: story.next.episode, series: storyName(story) } } : {}),
      texts: [...(shelf?.texts ?? []), ...own.filter((t) => !isWatched(t))].map(read),
      ...(ear ? { ear: { id: ear.id, title: ear.title, minutes: minutesFor(ear.lines) } } : {}),
      ...(offer.listen ? { listen: offer.listen } : {}),
      ...(offer.unit ? { unit: offer.unit } : {}),
    }, current), current, itemName);
  }, [offer, taking, current, api, shelf, ear, next, videos, episodes]);
  return { current, groups, missing: { shelf: taking && !!api && shelf === null, playlists: !!next?.failed } };
}
