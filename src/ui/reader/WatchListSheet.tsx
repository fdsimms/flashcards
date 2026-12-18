import { useRouter } from 'expo-router';
import React from 'react';
import { ScrollView, View } from 'react-native';
import type { Api } from '../../reader/api';
import { videoLength } from '../../reader/video';
import { positionLine } from '../../reader/watchPlaylist';
import { haptic } from '../haptics';
import { HoverPressable } from '../hover';
import { Help, Icon, Screen, Text } from '../kit';
import { sheetClose } from '../sheetClose';
import { readable, space, type, useTheme } from '../theme';
import { VideoThumb } from './VideoRow';
import { useWatchedVideos } from './useWatchedVideos';
import { pickWatchText, useWatchListState } from './watchList';
import { useWatchQueue } from './useWatchQueue';

/**
 * The list sheet (the `watch-list` route) opened from Watch's playlist bar: the videos of the playlist or
 * channel that can be played, in the list's order, as the list screen draws them, with the one playing
 * marked. A tap on one closes the sheet and Watch, behind it, switches to that video.
 */
export function WatchListSheet({ api }: { api: Api | null }) {
  const c = useTheme();
  const router = useRouter();
  const { list, now } = useWatchListState();
  const wq = useWatchQueue(api, list?.id);
  // Videos marked watched by hand on the list screen read Watched here too.
  const marked = useWatchedVideos();
  const close = () => router.back();
  const pick = (textId: number, id: string) => {
    haptic.tap();
    if (id !== now?.videoId) pickWatchText(textId);
    close();
  };
  return (
    <Screen title={list?.title ?? 'Playlist'} largeTitle={false} toolbar={sheetClose(close)}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingBottom: space.xl }}>
        {wq ? (
          <>
            <View style={{ paddingHorizontal: space.l, paddingBottom: space.s, gap: 2 }}>
              {list?.channel ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{list.channel}</Text> : null}
              {wq.position ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{positionLine(wq.position)}</Text> : null}
            </View>
            {wq.queue.map((v) => {
              const playing = v.id === now?.videoId;
              const watched = v.watched || marked.has(v.id);
              return (
                <HoverPressable
                  key={v.id}
                  onPress={() => pick(v.textId, v.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: playing }}
                  accessibilityLabel={[v.title, v.channel, playing ? 'Now playing' : watched ? 'Watched' : null, v.seconds ? videoLength(v.seconds) : null].filter(Boolean).join('. ')}
                  style={({ pressed }) => ({ flexDirection: 'row', gap: space.m, paddingHorizontal: space.l, paddingVertical: space.s, backgroundColor: playing ? c.accentFill : pressed ? c.fill : 'transparent' })}
                >
                  <VideoThumb id={v.id} length={v.seconds ? videoLength(v.seconds) : null} />
                  <View style={{ flex: 1, gap: 2, paddingTop: 1 }}>
                    <Text numberOfLines={2} style={{ ...type.subhead, fontWeight: '500', color: c.text }}>{v.title}</Text>
                    {v.channel ? <Text numberOfLines={1} style={{ ...type.footnote, color: c.textSecondary }}>{v.channel}</Text> : null}
                    {playing ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
                        <Icon name="waveform" size={13} color={c.accentInk} />
                        <Text style={{ ...type.footnote, color: c.accentInk }}>Now playing</Text>
                      </View>
                    ) : watched ? <Text style={{ ...type.footnote, color: c.textSecondary }}>Watched</Text> : null}
                  </View>
                </HoverPressable>
              );
            })}
            <View style={{ paddingHorizontal: space.l, paddingTop: space.m }}>
              <Help>Only videos on Listen are here. Pick more on the list.</Help>
            </View>
          </>
        ) : (
          <View style={{ paddingHorizontal: space.l }}><Help>This list isn't open any more. Go back and open the video from the list again.</Help></View>
        )}
      </ScrollView>
    </Screen>
  );
}
