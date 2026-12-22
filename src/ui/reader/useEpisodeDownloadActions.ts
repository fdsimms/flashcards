import { Alert } from 'react-native';
import { episodeKey, type QueuedEpisode } from '../../reader/audioQueue';
import { approxBytes, downloadMark, draftOfQueued, savedOf, sizeLabel } from '../../reader/episodeDownloads';
import { failureText } from '../../core/failure';
import { connection } from '../connection';
import { haptic } from '../haptics';
import type { MenuExtra } from '../useQueueMenu';
import { DownloadStopped, episodeDownloads, useEpisodeDownloading, useEpisodeDownloads } from './episodeDownloadStore';

/**
 * An episode's download, as its touch and hold offers it (docs/read-and-listen/architecture.md,
 * "Downloading episodes"): Download (asking first on cellular under Only on Wi-Fi, as a lesson does),
 * Stop Downloading while it comes, and Remove Download, which asks first. `mark` is the tag on its row.
 */
export function useEpisodeDownloadActions() {
  const kept = useEpisodeDownloads();
  const downloading = useEpisodeDownloading();

  const save = async (item: QueuedEpisode) => {
    try {
      await episodeDownloads.download(draftOfQueued(item));
      haptic.success();
    } catch (e) {
      if (e instanceof DownloadStopped) return;
      Alert.alert(`Couldn't download "${item.title}"`, failureText(e, { next: 'Check your connection, then try again.' }));
    }
  };

  const download = (item: QueuedEpisode) => {
    const path = connection.get().path;
    if (path === 'none') {
      Alert.alert(`Couldn't download "${item.title}"`, "You're offline. Try again once you're connected.");
      return;
    }
    if (path !== 'cellular' || !episodeDownloads.settings().wifiOnly) { void save(item); return; }
    const bytes = approxBytes(item.seconds);
    Alert.alert("You're on cellular", bytes ? `Downloading "${item.title}" uses about ${sizeLabel(bytes)} of cellular data.` : `Downloading "${item.title}" uses cellular data.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Download', onPress: () => { void save(item); } },
    ]);
  };

  const remove = (item: QueuedEpisode) => {
    Alert.alert(`Remove "${item.title}" from this iPhone?`, "You can download it again while you're online.", [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => episodeDownloads.remove([episodeKey(item.feed, item.guid)]) },
    ]);
  };

  /** Several at once, from a show's Select: asked once on cellular, one after another; those kept already are skipped. */
  const downloadMany = (items: readonly QueuedEpisode[]) => {
    const wanted = items.filter((i) => !savedOf(kept, i.feed, i.guid) && !downloading.has(episodeKey(i.feed, i.guid)));
    if (!wanted.length) return;
    const what = wanted.length === 1 ? `"${wanted[0].title}"` : `${wanted.length} episodes`;
    const path = connection.get().path;
    if (path === 'none') {
      Alert.alert(`Couldn't download ${what}`, "You're offline. Try again once you're connected.");
      return;
    }
    const run = () => { void (async () => { for (const item of wanted) await save(item); })(); };
    if (path !== 'cellular' || !episodeDownloads.settings().wifiOnly) { run(); return; }
    const bytes = wanted.reduce((sum, i) => sum + (approxBytes(i.seconds) ?? 0), 0);
    Alert.alert("You're on cellular", bytes ? `Downloading ${what} uses about ${sizeLabel(bytes)} of cellular data.` : `Downloading ${what} uses cellular data.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Download', onPress: run },
    ]);
  };

  /** Several downloads removed at once, asked first; those not kept are skipped. */
  const removeMany = (items: readonly QueuedEpisode[]) => {
    const keys = items.filter((i) => savedOf(kept, i.feed, i.guid)).map((i) => episodeKey(i.feed, i.guid));
    if (!keys.length) return;
    Alert.alert(keys.length === 1 ? 'Remove 1 download from this iPhone?' : `Remove ${keys.length} downloads from this iPhone?`, "You can download them again while you're online.", [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => episodeDownloads.remove(keys) },
    ]);
  };

  return {
    downloadMany,
    removeMany,
    /** The menu's download action for this episode, after Play Now, Play Next and Play Later. */
    extras(item: QueuedEpisode): MenuExtra[] {
      if (downloading.has(episodeKey(item.feed, item.guid))) return [{ label: 'Stop Downloading', icon: 'stop.circle', onPress: () => episodeDownloads.cancel(item.feed, item.guid) }];
      if (savedOf(kept, item.feed, item.guid)) return [{ label: 'Remove Download', icon: 'trash', destructive: true, onPress: () => remove(item) }];
      return [{ label: 'Download', icon: 'arrow.down.circle', onPress: () => download(item) }];
    },
    mark: (feed: string, guid: string, where: string | null) =>
      downloadMark(where, !!savedOf(kept, feed, guid), downloading.get(episodeKey(feed, guid))),
  };
}
