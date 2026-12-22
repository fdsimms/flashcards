import { useRouter, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import type { SpotGo } from '../../core/spotlight';
import { failureText } from '../../core/failure';
import { episodeItem } from '../../reader/audioQueue';
import { newestEpisodes } from '../../reader/episodeDownloads';
import { useApp } from '../AppContext';
import { useOpenPlayer } from '../reader/useOpenPlayer';
import { useAudioQueue } from '../useAudioQueue';
import { keepRecent } from './recents';
import { showFeed } from './useSpotlightSources';

/**
 * Where a tap in the pull-down search goes. The search closes first (a screen pushed over a modal
 * isn't reliably shown), except while a show's feed is being read for its latest episode: a failure
 * is said there.
 */
export function useSpotlightOpen(typed: string) {
  const router = useRouter();
  const { reader, sync, openNoteEditor } = useApp();
  const queue = useAudioQueue();
  const openPlayer = useOpenPlayer();
  const [problem, setProblem] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const busy = useRef(false);
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => { open.current = false; };
  }, []);

  const close = () => {
    if (!open.current) return;
    open.current = false;
    router.back();
  };

  const go = async (to: SpotGo) => {
    if (!open.current || busy.current) return;
    if (typed.trim()) void keepRecent(typed);
    setProblem(null);
    if (to.type === 'latest') {
      const api = reader.api;
      if (!api) return;
      busy.current = true;
      setReading(true);
      try {
        const feed = await showFeed(api, to.show.language, to.show.feed);
        const newest = newestEpisodes(feed.episodes.map((e) => ({ ...e, audio: e.audio ?? '' })), 1)[0];
        if (!open.current) return;
        if (!newest) {
          setProblem(`${to.show.title} has no episode to play.`);
          return;
        }
        const item = episodeItem(to.show, newest, to.show.language);
        if (to.later) {
          queue.playLater(item);
          close();
        } else {
          queue.playNow(item);
          close();
          openPlayer(item);
        }
      } catch (e) {
        if (open.current) setProblem(failureText(e, { what: "Couldn't read the show's episodes.", next: 'Try again.' }));
      } finally {
        busy.current = false;
        setReading(false);
      }
      return;
    }
    close();
    if (to.type === 'push') router.push({ pathname: to.path, params: to.params } as Href);
    else if (to.type === 'tab') router.navigate(to.path as Href);
    else if (to.type === 'note') openNoteEditor({ noteId: to.noteId }, () => undefined);
    else if (to.type === 'sync') void sync();
    else {
      queue.playNow(to.item);
      openPlayer(to.item);
    }
  };

  return { go, close, problem, reading };
}
