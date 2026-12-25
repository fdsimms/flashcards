import React from 'react';
import { ActivityIndicator, Image, View } from 'react-native';
import type { QueueItem } from '../../reader/watchPlaylist';
import { videoStatus } from '../../reader/watchPlaylist';
import { usePaintSelectionRow } from '../PaintSelection';
import { SelectionDot } from '../SelectionBar';
import { videoThumbnailUrl } from '../../reader/video';
import { Block, useGhost } from '../Ghost';
import { haptic } from '../haptics';
import { HoverPressable } from '../hover';
import { Icon, Meter, SwipeAction, SwipeToReveal, Tappable, Text } from '../kit';
import { radius, smooth, space, type, useTheme } from '../theme';
import { videoShareLabel } from '../../reader/videoPlace';
import { useVideoShare } from './useVideoPlace';

const THUMB_WIDTH = 148;
const THUMB_HEIGHT = Math.round((THUMB_WIDTH * 9) / 16);

/** A video's picture with its length on it, a bar along its foot when it was stopped partway, and whatever the caller lays over it (a picker, a mark) as `children`. */
export function VideoThumb({ id, length, children }: { id: string; length: string | null; children?: React.ReactNode }) {
  const c = useTheme();
  const share = useVideoShare(id);
  const loading = useGhost();
  return (
    <Block style={{ width: THUMB_WIDTH, height: THUMB_HEIGHT, borderRadius: radius.s + 2, ...smooth, overflow: 'hidden', backgroundColor: c.fill }}>
      {loading ? null : <Image source={{ uri: videoThumbnailUrl(id) }} accessibilityIgnoresInvertColors style={{ width: THUMB_WIDTH, height: THUMB_HEIGHT }} />}
      {children}
      {length ? (
        <View style={{ position: 'absolute', right: space.xs + 2, bottom: space.xs + 2, paddingHorizontal: 5, paddingVertical: 1, borderRadius: 5, backgroundColor: c.videoScrim }}>
          <Text style={{ ...type.caption, fontWeight: '600', color: c.videoInk, fontVariant: ['tabular-nums'] }}>{length}</Text>
        </View>
      ) : null}
      {share !== null ? <Meter value={share} color={c.videoAccent} track={c.videoTrack} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 4, borderRadius: 0 }} /> : null}
    </Block>
  );
}

/** The check on a watched video's picture, at the corner its length isn't in. */
export function WatchedMark() {
  const c = useTheme();
  return (
    <View style={{ position: 'absolute', left: space.xs + 2, bottom: space.xs + 2, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: c.videoScrim }}>
      <Icon name="checkmark" size={12} color={c.videoInk} weight="bold" />
    </View>
  );
}

/**
 * One video of a playlist or channel, laid out as YouTube's own list is (docs/read-and-listen/architecture.md,
 * "Playlists"): its thumbnail with the length on it, two lines of title, then the channel (or the date a
 * channel's video came out) and, only when there is one, where it stands (watched, ready to read along,
 * being prepared). A tap plays it on Watch, with its lines or without. The ⋮ opens what a touch and hold
 * does, so it can be found without one. While selecting several, a tap picks it and the ⋮ makes way for
 * the selection dot, which a held drag down the column paints (PaintSelectionProvider).
 */
export function VideoRow({ video, byline, length, selecting, selected, onPress, onLongPress, onMenu }: {
  video: Pick<QueueItem, 'id' | 'title' | 'textId' | 'preparing' | 'watched'>;
  byline: string;
  /** "21:54", or null when YouTube gave no length (a live stream). */
  length: string | null;
  selecting: boolean;
  selected: boolean;
  onPress: () => void;
  onLongPress: () => void;
  onMenu: () => void;
}) {
  const c = useTheme();
  const paintRef = usePaintSelectionRow(video.id);
  const status = videoStatus(video);
  const watched = videoShareLabel(useVideoShare(video.id));
  const label = [video.title, byline, status, length, watched].filter(Boolean).join('. ');
  return (
    <View ref={paintRef} style={{ flexDirection: 'row', alignItems: 'flex-start', paddingLeft: space.l, paddingRight: space.xs, paddingVertical: space.s, gap: space.m }}>
      <HoverPressable
        onPress={() => { haptic.tap(); onPress(); }}
        onLongPress={selecting ? undefined : onLongPress}
        accessibilityRole={selecting ? 'checkbox' : 'button'}
        accessibilityState={selecting ? { checked: selected } : undefined}
        accessibilityLabel={label}
        accessibilityHint={selecting ? undefined : 'Plays it'}
        style={({ pressed }) => ({ flex: 1, flexDirection: 'row', gap: space.m, opacity: pressed ? 0.75 : 1 })}
      >
        <VideoThumb id={video.id} length={length}>
          {video.preparing ? (
            <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: c.videoScrim }}>
              <ActivityIndicator color={c.videoInk} />
            </View>
          ) : null}
          {video.watched && !video.preparing ? <WatchedMark /> : null}
        </VideoThumb>
        <View style={{ flex: 1, gap: 2, paddingTop: 1 }}>
          <Text numberOfLines={2} style={{ ...type.subhead, fontWeight: '500', color: video.watched ? c.textSecondary : c.text }}>{video.title}</Text>
          {byline ? <Text numberOfLines={1} style={{ ...type.footnote, color: c.textSecondary }}>{byline}</Text> : null}
          {status ? <Text style={{ ...type.footnote, color: status === 'Ready to read along' ? c.goodInk : c.textSecondary }}>{status}</Text> : null}
        </View>
      </HoverPressable>
      {selecting ? <SelectionDot selected={selected} /> : (
        <Tappable onPress={onMenu} accessibilityRole="button" accessibilityLabel={`More for ${video.title}`} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="ellipsis" size={18} color={c.textSecondary} />
        </Tappable>
      )}
    </View>
  );
}

/** Wide enough for the Select panel's icon and name. */
const SWIPE_WIDTH = 92;

/**
 * A video's row in its list, with the swipe that selects it. Memoized, on plain values and callbacks
 * that keep their identity, so picking one redraws that row and not the whole list.
 */
export const VideoListRow = React.memo(function VideoListRow({ video, byline, length, selecting, selected, open, onOpenChange, onPick, onToggle, onPlay, onMenu }: {
  video: QueueItem;
  byline: string;
  length: string | null;
  selecting: boolean;
  selected: boolean;
  /** Slid open to Select. */
  open: boolean;
  onOpenChange: (id: string, open: boolean) => void;
  /** Swiping it: picks it, starting to select if need be. */
  onPick: (id: string) => void;
  onToggle: (id: string) => void;
  onPlay: (item: QueueItem) => void;
  onMenu: (id: string) => void;
}) {
  // Tapping a row that's slid open closes it, rather than playing or picking the video.
  const tap = () => {
    if (open) onOpenChange(video.id, false);
    else if (selecting) onToggle(video.id);
    else onPlay(video);
  };
  return (
    <SwipeToReveal
      open={open}
      onOpenChange={(to) => onOpenChange(video.id, to)}
      onFullSwipe={() => onPick(video.id)}
      width={SWIPE_WIDTH}
      action={<SwipeAction icon="checkmark.circle" label="Select" accessibilityLabel={`Select ${video.title}`} onPress={() => onPick(video.id)} />}
    >
      <VideoRow video={video} byline={byline} length={length} selecting={selecting} selected={selected} onPress={tap} onLongPress={() => onMenu(video.id)} onMenu={() => onMenu(video.id)} />
    </SwipeToReveal>
  );
});
