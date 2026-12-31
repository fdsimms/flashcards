import { useIsFocused } from 'expo-router';
import { useEffect, useRef } from 'react';
import { keyOf, type QueuedEpisode } from '../../reader/audioQueue';
import { placeOf } from '../../reader/episodePlaces';
import { useAudioQueue } from '../useAudioQueue';
import { textFor } from './episodeTextStore';
import { episodePlacesNow } from './useEpisodePlaces';

/**
 * Keeps Watch on what the player is playing: once the queue moves on from its episode (played to the
 * end, previous, next, Up Next), `onMove` gets the new item's text, or null when it has none to show
 * here. `onPlayedThrough` hears first when the one left behind was played to its end. Waits until the
 * screen is in front, since it's the screen itself that changes.
 */
export function useFollowPlayer(episode: QueuedEpisode | null, onMove: (text: number | null) => void, onPlayedThrough: () => void) {
  const { queue } = useAudioQueue();
  const focused = useIsFocused();
  const here = useRef(false);
  const now = queue.now;
  useEffect(() => {
    if (!episode || !now) return;
    if (keyOf(now) === keyOf(episode)) { here.current = true; return; }
    if (!here.current || !focused) return;
    here.current = false;
    if (placeOf(episodePlacesNow(), episode.feed, episode.guid)?.finished) onPlayedThrough();
    onMove(now.kind === 'episode' ? textFor(now) : null);
  }, [episode && keyOf(episode), now && keyOf(now), focused]); // eslint-disable-line react-hooks/exhaustive-deps
}
