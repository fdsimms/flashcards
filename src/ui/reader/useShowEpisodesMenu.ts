import { useOpenPlayer } from './useOpenPlayer';
import { Alert } from 'react-native';
import { failureText } from '../../core/failure';
import type { Api, PodcastFollow } from '../../reader/api';
import { flaggedName, TEXT_LANGUAGE_ORDER } from '../../reader/languages';
import { showActionSheet } from '../actionSheet';
import { haptic } from '../haptics';
import { useAudioQueue } from '../useAudioQueue';

/** How many of a show's newest episodes its touch and hold lists. */
const LISTED = 4;

/**
 * A followed show's touch and hold on Listen: its newest episodes, as they come from its feed, and a
 * tap on one plays it now in Up Next and opens Now Playing ("Playing an episode"). The feed is read
 * when the menu is asked for, so offline it says so rather than listing nothing. Its last choice moves
 * the show to another language, for one followed in the wrong language (`onMoved` gets the show as
 * the server now has it).
 */
export function useShowEpisodesMenu(api: Api, onMoved: (show: PodcastFollow) => void) {
  const queue = useAudioQueue();
  const openPlayer = useOpenPlayer();
  const chooseLanguage = (show: PodcastFollow) => {
    const others = TEXT_LANGUAGE_ORDER.filter((l) => l !== show.language);
    showActionSheet(
      { title: `Move ${show.title} to`, options: [...others.map(flaggedName), 'Cancel'], cancelButtonIndex: others.length },
      (i) => {
        const to = others[i];
        if (!to) return;
        api.movePodcast(show.feed, to).then((moved) => { haptic.tap(); onMoved(moved); }, (e) => {
          Alert.alert(`Couldn't move ${show.title}`, failureText(e, { next: 'Check your connection, then try again.' }));
        });
      },
    );
  };
  return async (show: PodcastFollow) => {
    try {
      const listed = (await api.podcastEpisodes(show.language, show.feed)).episodes.filter((e) => e.audio).slice(0, LISTED);
      const moveIndex = listed.length;
      showActionSheet(
        { title: show.title, options: [...listed.map((e) => e.title), 'Move to another language', 'Cancel'], cancelButtonIndex: moveIndex + 1 },
        (i) => {
          if (i === moveIndex) { chooseLanguage(show); return; }
          const e = listed[i];
          if (!e) return;
          haptic.tap();
          const item = { kind: 'episode' as const, feed: show.feed, guid: e.guid, title: e.title, show: show.title, artwork: show.artwork, audio: e.audio, language: show.language, seconds: e.seconds };
          queue.playNow(item);
          openPlayer(item);
        },
      );
    } catch (e) {
      Alert.alert(`Couldn't load ${show.title}`, failureText(e, { next: 'Check your connection, then try again.' }));
    }
  };
}
