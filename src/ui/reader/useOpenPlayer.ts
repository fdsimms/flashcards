import { useRouter } from 'expo-router';
import { useCallback, useEffect } from 'react';
import type { QueueItem } from '../../reader/audioQueue';
import { useApp } from '../AppContext';
import { loadEpisodeTexts, textFor } from './episodeTextStore';

/**
 * Opens the player for what's playing: Watch, with its transcript, for an episode that has one, and
 * Now Playing for everything else. Every way to an episode's player goes through here, so a prepared
 * one never opens without its text.
 */
export function useOpenPlayer() {
  const router = useRouter();
  const on = useApp().reader.api !== null;
  useEffect(() => { void loadEpisodeTexts(); }, []);
  return useCallback((item: QueueItem | null) => {
    const text = on && item?.kind === 'episode' ? textFor(item) : null;
    if (text === null) router.push('/now-playing');
    else router.push({ pathname: '/watch', params: { text: String(text) } });
  }, [router, on]);
}
