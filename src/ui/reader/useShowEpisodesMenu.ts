import { useRouter } from 'expo-router';
import { Alert } from 'react-native';
import { failureText } from '../../core/failure';
import type { Api, GlossLanguage, PodcastFollow } from '../../reader/api';
import { showActionSheet } from '../actionSheet';
import { haptic } from '../haptics';
import { useAudioQueue } from '../useAudioQueue';

/** How many of a show's newest episodes its touch and hold lists. */
const LISTED = 4;

/**
 * A followed show's touch and hold on Listen: its newest episodes, as they come from its feed, and a
 * tap on one plays it now in Up Next and opens Now Playing ("Playing an episode"). The feed is read
 * when the menu is asked for, so offline it says so rather than listing nothing.
 */
export function useShowEpisodesMenu(api: Api, language: GlossLanguage) {
  const router = useRouter();
  const queue = useAudioQueue();
  return async (show: PodcastFollow) => {
    try {
      const listed = (await api.podcastEpisodes(language, show.feed)).episodes.filter((e) => e.audio).slice(0, LISTED);
      if (listed.length === 0) {
        Alert.alert(`No episodes in ${show.title}`, 'Open the show to see what it has.');
        return;
      }
      showActionSheet(
        { title: show.title, options: [...listed.map((e) => e.title), 'Cancel'], cancelButtonIndex: listed.length },
        (i) => {
          const e = listed[i];
          if (!e) return;
          haptic.tap();
          queue.playNow({ kind: 'episode', feed: show.feed, guid: e.guid, title: e.title, show: show.title, artwork: show.artwork, audio: e.audio, language, seconds: e.seconds });
          router.push('/now-playing');
        },
      );
    } catch (e) {
      Alert.alert(`Couldn't load ${show.title}`, failureText(e, { next: 'Check your connection, then try again.' }));
    }
  };
}
