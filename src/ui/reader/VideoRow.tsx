import React from 'react';
import { ActivityIndicator, Image, View } from 'react-native';
import { videoThumbnailUrl } from '../../reader/video';
import { haptic } from '../haptics';
import { HoverPressable } from '../hover';
import { Icon, Tappable, Text } from '../kit';
import { radius, smooth, space, type, useTheme } from '../theme';

const THUMB_WIDTH = 148;
const THUMB_HEIGHT = Math.round((THUMB_WIDTH * 9) / 16);

/** A video's picture with its length on it, and whatever the caller lays over it (a picker, a mark) as `children`. */
export function VideoThumb({ id, length, children }: { id: string; length: string | null; children?: React.ReactNode }) {
  const c = useTheme();
  return (
    <View style={{ width: THUMB_WIDTH, height: THUMB_HEIGHT, borderRadius: radius.s + 2, ...smooth, overflow: 'hidden', backgroundColor: c.fill }}>
      <Image source={{ uri: videoThumbnailUrl(id) }} accessibilityIgnoresInvertColors style={{ width: THUMB_WIDTH, height: THUMB_HEIGHT }} />
      {children}
      {length ? (
        <View style={{ position: 'absolute', right: space.xs + 2, bottom: space.xs + 2, paddingHorizontal: 5, paddingVertical: 1, borderRadius: 5, backgroundColor: c.videoScrim }}>
          <Text style={{ ...type.caption, fontWeight: '600', color: c.videoInk, fontVariant: ['tabular-nums'] }}>{length}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** Where a listed video stands: not asked for, being prepared, or on the shelf (Listen). */
export type VideoRowState = 'new' | 'preparing' | 'ready';

/**
 * One video of a playlist or channel, laid out as YouTube's own list is (docs/read-and-listen/architecture.md,
 * "Playlists"): its thumbnail with the length on it, two lines of title, then the channel (or the date a
 * channel's video came out) and, only when there is one, where it stands. A video not yet asked for
 * is picked with the circle on its thumbnail; one on the shelf opens on Watch. The ⋮ opens what a swipe
 * or a touch and hold does, so it can be found without either.
 */
export function VideoRow({ id, title, byline, length, state, watched, picked, pickable, onPress, onLongPress, onMenu }: {
  id: string;
  title: string;
  byline: string;
  /** "21:54", or null when YouTube gave no length (a live stream). */
  length: string | null;
  state: VideoRowState;
  watched: boolean;
  picked: boolean;
  /** Whether a video not yet asked for can be picked now (the batch holds a limited number). */
  pickable: boolean;
  onPress: () => void;
  onLongPress: () => void;
  onMenu: () => void;
}) {
  const c = useTheme();
  const status = state === 'preparing' ? 'Being prepared' : watched ? 'Watched' : state === 'ready' ? 'On Listen' : null;
  const disabled = state === 'preparing' || (state === 'new' && !picked && !pickable);
  const label = [title, byline, status, length].filter(Boolean).join('. ');
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', paddingLeft: space.l, paddingRight: space.xs, paddingVertical: space.s, gap: space.m }}>
      <HoverPressable
        onPress={() => { haptic.tap(); onPress(); }}
        onLongPress={onLongPress}
        disabled={disabled}
        accessibilityRole={state === 'new' ? 'checkbox' : 'button'}
        accessibilityState={state === 'new' ? { checked: picked, disabled } : { disabled }}
        accessibilityLabel={label}
        style={({ pressed }) => ({ flex: 1, flexDirection: 'row', gap: space.m, opacity: pressed ? 0.75 : 1 })}
      >
        <VideoThumb id={id} length={length}>
          {state === 'preparing' ? (
            <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: c.videoScrim }}>
              <ActivityIndicator color={c.videoInk} />
            </View>
          ) : null}
          {state === 'new' ? (
            <View style={{ position: 'absolute', left: space.xs + 2, top: space.xs + 2, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: picked ? c.accent : c.videoInk, backgroundColor: picked ? c.accent : c.videoScrim, opacity: pickable || picked ? 1 : 0.5 }}>
              {picked ? <Icon name="checkmark" size={13} color={c.onAccent} weight="bold" /> : null}
            </View>
          ) : null}
          {watched && state !== 'preparing' ? (
            <View style={{ position: 'absolute', left: space.xs + 2, bottom: space.xs + 2, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: c.videoScrim }}>
              <Icon name="checkmark" size={12} color={c.videoInk} weight="bold" />
            </View>
          ) : null}
        </VideoThumb>
        <View style={{ flex: 1, gap: 2, paddingTop: 1 }}>
          <Text numberOfLines={2} style={{ ...type.subhead, fontWeight: '500', color: c.text }}>{title}</Text>
          {byline ? <Text numberOfLines={1} style={{ ...type.footnote, color: c.textSecondary }}>{byline}</Text> : null}
          {status ? <Text style={{ ...type.footnote, color: state === 'ready' && !watched ? c.goodInk : c.textSecondary }}>{status}</Text> : null}
        </View>
      </HoverPressable>
      {state === 'preparing' ? <View style={{ width: 44 }} /> : (
        <Tappable onPress={onMenu} accessibilityRole="button" accessibilityLabel={`More for ${title}`} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="ellipsis" size={18} color={c.textSecondary} />
        </Tappable>
      )}
    </View>
  );
}
