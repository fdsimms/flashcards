import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { readerAddress } from '../../reader/api';
import { allowPassphraseInBackground, prefs } from '../../reader/storage';
import { useApp } from '../AppContext';
import { connection, useBackOnline } from '../connection';
import { runEpisodeDownloads } from './episodeDownloadRun';
import { useEpisodeDownloads, useEpisodeDownloadSettings } from './episodeDownloadStore';
import { scheduleEpisodeTask, setBackgroundAddress } from './episodeBackgroundTask';
import { runAutoVideos } from './autoPrepareStore';

/** Has the mounted EpisodeAutoDownloads look again now (Settings' Podcasts switch, which isn't state it watches). */
let kick: () => void = () => {};
export const episodeDownloadsNow = () => kick();

/**
 * Downloads the new episodes of the shows set to Download new episodes while Franki is open
 * (episodeDownloadRun.ts): at launch, on coming back to the app, on joining Wi-Fi, when a show is
 * turned on and when a download setting changes. It also keeps the background task, which does the
 * same with Franki closed, registered exactly while a show is set and Read & Listen and Podcasts are
 * on. While Franki is open it also prepares followed channels' and playlists' new videos where they're
 * set to (runAutoVideos), at most every half hour. Drawn once, under AppProvider, and draws nothing.
 */
export function EpisodeAutoDownloads() {
  const { reader } = useApp();
  const server = reader.serverApi;
  const address = reader.server ? readerAddress(reader.server) : null;
  const kept = useEpisodeDownloads();
  const settings = useEpisodeDownloadSettings();
  const shows = kept.auto.map((s) => s.feed).join('\n');
  const [podcasts, setPodcasts] = useState(prefs().podcasts);
  // Read again once Read & Listen has loaded its settings, which it does with the passphrase.
  useEffect(() => { setPodcasts(prefs().podcasts); }, [server]);
  const latest = useRef(() => {});
  latest.current = () => {
    if (!server || connection.cantReachHome()) return;
    // Followed channels' and playlists' new videos (autoPrepareStore.ts), which the server can't find itself.
    if (prefs().videos) void runAutoVideos(server);
    if (!prefs().podcasts) return;
    void runEpisodeDownloads(server, () => connection.get().path);
  };

  // The background task runs only while there is something for it to do and a server to ask.
  const on = !!server && !!address && podcasts && kept.auto.length > 0;
  useEffect(() => {
    setBackgroundAddress(on ? address : null);
    if (on) allowPassphraseInBackground().catch(() => undefined);
    void scheduleEpisodeTask(on);
  }, [on, address]);

  useEffect(() => {
    kick = () => { setPodcasts(prefs().podcasts); latest.current(); };
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') latest.current(); });
    let path = connection.get().path;
    const unsubscribe = connection.subscribe(() => {
      const now = connection.get().path;
      if (now === 'wifi' && path !== 'wifi') latest.current();
      path = now;
    });
    return () => { sub.remove(); unsubscribe(); kick = () => {}; };
  }, []);
  useEffect(() => { latest.current(); }, [server, shows, settings]);
  useBackOnline(() => latest.current());
  return null;
}
