import { useRouter } from 'expo-router';
import React from 'react';
import { ScrollView, View } from 'react-native';
import type { Api } from '../../reader/api';
import { videoLength } from '../../reader/video';
import { isReadable, positionLine, videoStatus, type QueueItem } from '../../reader/watchPlaylist';
import { haptic } from '../haptics';
import { HoverPressable } from '../hover';
import { Help, Icon, Screen, Text } from '../kit';
import { sheetClose } from '../sheetClose';
import { SHEET_PAD } from '../TableSheet';
import { readable, space, type, useTheme } from '../theme';
import { videoPlaceOf, videoShare, videoShareLabel } from '../../reader/videoPlace';
import { useVideoPlaces } from './useVideoPlace';
import { VideoThumb, WatchedMark } from './VideoRow';
import { pickWatchVideo, useWatchListState } from './watchList';
import { useWatchQueue } from './useWatchQueue';

/**
 * The list sheet (the `watch-list` route) opened from Watch's playlist bar: every video of the playlist or
 * channel, in the order they play (shuffled, after Shuffle), as the playlist page draws them, with the one
 * playing marked. A tap on one closes the sheet and Watch, behind it, switches to that video, which plays
 * with its lines when it's prepared and without them when it isn't.
 */
export function WatchListSheet({ api }: { api: Api | null }) {
  const c = useTheme();
  const router = useRouter();
  const { list, now } = useWatchListState();
  const places = useVideoPlaces();
  const wq = useWatchQueue(api, list?.id);
  const close = () => router.back();
  const pick = (item: QueueItem) => {
    haptic.tap();
    if (item.id !== now?.videoId) pickWatchVideo(item);
    close();
  };
  return (
    <Screen title={list?.title ?? 'Playlist'} largeTitle={false} toolbar={sheetClose(close)}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingTop: space.s, paddingBottom: space.xl }}>
        {wq ? (
          <>
            <View style={{ paddingHorizontal: SHEET_PAD, paddingBottom: space.s, gap: 2 }}>
              {list?.channel ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{list.channel}</Text> : null}
              {wq.position ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{positionLine(wq.position)}</Text> : null}
            </View>
            {wq.queue.map((v) => {
              const playing = v.id === now?.videoId;
              const status = videoStatus(v);
              return (
                <HoverPressable
                  key={v.id}
                  onPress={() => pick(v)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: playing }}
                  accessibilityLabel={[v.title, v.channel, playing ? 'Now playing' : status, v.seconds ? videoLength(v.seconds) : null, videoShareLabel(videoShare(videoPlaceOf(places, v.id)))].filter(Boolean).join('. ')}
                  style={({ pressed }) => ({ flexDirection: 'row', gap: space.m, paddingHorizontal: SHEET_PAD, paddingVertical: space.s, backgroundColor: playing ? c.accentFill : pressed ? c.fill : 'transparent' })}
                >
                  <VideoThumb id={v.id} length={v.seconds ? videoLength(v.seconds) : null}>{v.watched ? <WatchedMark /> : null}</VideoThumb>
                  <View style={{ flex: 1, gap: 2, paddingTop: 1 }}>
                    <Text numberOfLines={2} style={{ ...type.subhead, fontWeight: '500', color: v.watched && !playing ? c.textSecondary : c.text }}>{v.title}</Text>
                    {v.channel && v.channel !== list?.channel ? <Text numberOfLines={1} style={{ ...type.footnote, color: c.textSecondary }}>{v.channel}</Text> : null}
                    {playing ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
                        <Icon name="waveform" size={13} color={c.accentInk} />
                        <Text style={{ ...type.footnote, fontWeight: '600', color: c.accentInk }}>Now playing</Text>
                      </View>
                    ) : status ? <Text style={{ ...type.footnote, color: isReadable(v) && !v.watched ? c.goodInk : c.textSecondary }}>{status}</Text> : null}
                  </View>
                </HoverPressable>
              );
            })}
          </>
        ) : (
          <View style={{ paddingHorizontal: SHEET_PAD }}><Help>This list isn't open any more. Go back and open the video from the list again.</Help></View>
        )}
      </ScrollView>
    </Screen>
  );
}
