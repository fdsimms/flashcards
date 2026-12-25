import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, ScrollView, View } from 'react-native';
import type { Api, GlossLanguage } from '../../reader/api';
import { spokenLanguage } from '../../reader/languages';
import type { MediaRate } from '../../reader/playbackRate';
import { prefs, savePrefs } from '../../reader/storage';
import { videoLength, youtubeLink } from '../../reader/video';
import { isReadable, videoStatus, type QueueItem } from '../../reader/watchPlaylist';
import { recordExtraRead } from '../../tools/extrasStorage';
import { haptic } from '../haptics';
import { HoverPressable } from '../hover';
import { Button, ErrorNote, Screen, SectionTitle, Text } from '../kit';
import { sheetFooter } from '../SheetScroll';
import { SheetBody, TableSheet } from '../TableSheet';
import { MIN_TAP, readable, space, type, usePaper, useTheme } from '../theme';
import { useHeardTime } from '../useHeardTime';
import { useReaderPlayerHost } from '../useReaderPlayer';
import { ReadAlongCard } from './ReadAlongCard';
import { SpeedCircle } from './SpeedMenu';
import { useKeepVideoPlace, useVideoPlaces, useVideoStart } from './useVideoPlace';
import { setVideoWatched } from './useWatchedVideos';
import { useWatchPlaylist } from './useWatchPlaylist';
import { useWatchListState } from './watchList';
import { VideoPane, VideoPaneBlank, type Media } from './VideoPane';
import { videoPlaceOf, videoShare, videoShareLabel } from '../../reader/videoPlace';
import { VideoThumb } from './VideoRow';
import { WatchPlaylistBar } from './WatchPlaylistBar';

/** How often Watch asks whether the video's lines are made, once it's being prepared. */
const PREPARING_POLL_MS = 5000;

/** How many of the list's next videos Up next shows. */
const UP_NEXT = 5;

/**
 * Watch for a video with no text (docs/read-and-listen/architecture.md, "Playlists, channels and shows as pages"): a playlist's or
 * channel's video plays here at once, prepared or not, in YouTube's player, with the list's bar under
 * it as for a prepared one. Reading along is optional: its card (ReadAlongCard) checks and prepares this
 * one video, and once its text is made Watch switches to it (`onReady`), carrying on from where the
 * video is. Played to its end, it's marked watched on this phone and the next one starts. Nothing here
 * grades a card.
 */
export function WatchVideo({ api, videoId, language, list, autoplay, startAt, onSwitch, onReady, onOpenList }: {
  api: Api;
  videoId: string;
  language: GlossLanguage;
  list?: string;
  autoplay: boolean;
  /** Where it starts, in seconds: else where it stopped (useVideoStart). */
  startAt?: number;
  onSwitch: (item: QueueItem, autoplay: boolean) => void;
  /** Its text is made: Watch opens it, at `at` seconds, playing if the video was. */
  onReady: (textId: number, at: number, playing: boolean) => void;
  onOpenList: () => void;
}) {
  const c = useTheme();
  const paper = usePaper();
  const { list: held } = useWatchListState();
  const video = held?.videos.find((v) => v.id === videoId);
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [shelf, setShelf] = useState<{ textId: number; preparing: boolean } | null>(null);
  const [asked, setAsked] = useState(0);
  const [rate, setRate] = useState<MediaRate>(prefs().watchRate);
  const media = useRef<Media | null>(null);
  const bind = useCallback((m: Media) => { media.current = m; }, []);
  const at = useRef(0);
  const playing = useRef(autoplay);
  // Playing it is listening, with or without a text (useHeardTime).
  const [sounding, setSounding] = useState(false);
  useHeardTime(api, { language, kind: 'video' }, sounding);
  // Up Next's player stops: two sounds would talk over each other.
  const host = useReaderPlayerHost();
  useEffect(() => { host.claim(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Whether the server has its text, asked again every few seconds while it's being made.
  useEffect(() => {
    let live = true;
    api.videoShelf(language, [videoId]).then((got) => {
      const have = got.videos.find((v) => v.video_id === videoId);
      if (live) setShelf(have ? { textId: have.text_id, preparing: have.preparing } : null);
    }, () => undefined);
    return () => { live = false; };
  }, [api, language, videoId, asked]);
  const preparing = !!shelf?.preparing;
  useEffect(() => {
    if (!preparing) return;
    const timer = setInterval(() => setAsked((n) => n + 1), PREPARING_POLL_MS);
    return () => clearInterval(timer);
  }, [preparing]);

  // Its lines are made: Watch opens them, from where the video is.
  const ready = shelf && isReadable({ textId: shelf.textId, preparing: shelf.preparing }) ? shelf.textId : null;
  const readyNow = useRef(onReady);
  readyNow.current = onReady;
  useEffect(() => {
    if (ready !== null) readyNow.current(ready, at.current, playing.current);
  }, [ready]);

  const finished = () => {
    setVideoWatched(videoId, true);
    // Today's plan's Watch and Read items, as a video with its lines finished counts for them (ReadWatch.tsx).
    const spoken = spokenLanguage(language);
    if (spoken) recordExtraRead(spoken);
  };
  const playlist = useWatchPlaylist({ api, videoId, language, list, onSwitch, finished, refresh: asked });
  const queue = playlist.queue?.queue ?? [];
  const index = playlist.bar?.position.index ?? -1;
  const upNext = index >= 0 ? queue.slice(index + 1, index + 1 + UP_NEXT) : [];
  const places = useVideoPlaces();
  const title = video?.title ?? 'Watch';
  // Where it is is kept as it plays, for the mini player's way back (useKeepVideoPlace).
  const begin = useVideoStart(videoId, startAt);
  const keepTime = useKeepVideoPlace(video ? { id: videoId, textId: null, title: video.title, channel: video.channel, language, list: list ?? null } : null);

  return (
    <Screen
      title={title}
      largeTitle={false}
      {...sheetFooter(paper, playlist.bar ? <WatchPlaylistBar title={playlist.bar.title} position={playlist.bar.position} onOpen={onOpenList} onSwitch={playlist.switchTo} /> : null)}
    >
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={readable}>
        {begin.ready ? (
          <VideoPane
            id={videoId}
            rate={rate}
            autoplay={autoplay}
            start={begin.start}
            bind={bind}
            onTime={(ms, length) => { at.current = ms / 1000; keepTime(ms, length); playlist.onTime(ms, length); }}
            onPlaying={(on) => { playing.current = on; setSounding(on); }}
            onEnded={playlist.onEnded}
            onError={setPlayerError}
          />
        ) : <VideoPaneBlank />}
        <View style={{ alignItems: 'center', paddingVertical: space.m }}>
          <SpeedCircle rate={rate} onRate={(r) => { setRate(r); savePrefs({ watchRate: r }); }} size={MIN_TAP} fill={c.fill} ink={c.text} />
        </View>
        <TableSheet><SheetBody gap={space.l}>
          {video ? (
            <View style={{ gap: 2 }}>
              <Text accessibilityRole="header" style={{ ...type.sheetTitle, color: paper.text }}>{video.title}</Text>
              {video.channel ? <Text style={{ ...type.footnote, color: paper.textSecondary }}>{video.channel}</Text> : null}
            </View>
          ) : null}
          {playerError ? (
            <View style={{ gap: space.s }}>
              <ErrorNote message={playerError} />
              <Button label="Open in YouTube" variant="secondary" onPress={() => void Linking.openURL(youtubeLink(videoId))} />
            </View>
          ) : null}
          <ReadAlongCard api={api} language={language} videoId={videoId} preparing={preparing} onAdded={() => setAsked((n) => n + 1)} />
          {upNext.length ? (
            <View style={{ gap: space.xs }}>
              <SectionTitle>Up next</SectionTitle>
              {upNext.map((v) => (
                <HoverPressable
                  key={v.id}
                  onPress={() => { haptic.tap(); playlist.switchTo(v); }}
                  accessibilityRole="button"
                  accessibilityLabel={[v.title, videoStatus(v), v.seconds ? videoLength(v.seconds) : null, videoShareLabel(videoShare(videoPlaceOf(places, v.id)))].filter(Boolean).join('. ')}
                  style={({ pressed }) => ({ flexDirection: 'row', gap: space.m, paddingVertical: space.xs, opacity: pressed ? 0.75 : 1 })}
                >
                  <VideoThumb id={v.id} length={v.seconds ? videoLength(v.seconds) : null} />
                  <View style={{ flex: 1, gap: 2, paddingTop: 1 }}>
                    <Text numberOfLines={2} style={{ ...type.subhead, fontWeight: '500', color: paper.text }}>{v.title}</Text>
                    {videoStatus(v) ? <Text style={{ ...type.footnote, color: isReadable(v) && !v.watched ? paper.goodInk : paper.textSecondary }}>{videoStatus(v)}</Text> : null}
                  </View>
                </HoverPressable>
              ))}
            </View>
          ) : null}
        </SheetBody></TableSheet>
      </ScrollView>
    </Screen>
  );
}

