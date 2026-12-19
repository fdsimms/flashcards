import { useRouter } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import React from 'react';
import { Image, View } from 'react-native';
import { videoThumbnailUrl } from '../../reader/video';
import { videoPlaceLine, watchParams, type VideoPlace } from '../../reader/videoPlace';
import { haptic } from '../haptics';
import { Icon, Tappable, Text } from '../kit';
import { MIN_TAP, radius, smooth, space, type, useTheme } from '../theme';
import { hideVideoPill } from './useVideoPlace';

/**
 * What the tab bar's bottom accessory holds after a video was watched and Up Next isn't playing
 * (useVideoPill): the video's thumbnail, title and channel, as ReaderMiniPlayer shows an episode. A video
 * plays only in YouTube's player on Watch, so there is no Play here: the pill and its button take the
 * learner back to Watch, from where the video stopped, playing. The X hides it until another video is watched. Drawn on the
 * system's glass like ReaderMiniPlayer; the compact form (`inline`) keeps only the title.
 */
export function VideoMiniPlayer({ place }: { place: VideoPlace }) {
  const c = useTheme();
  const router = useRouter();
  const placement = NativeTabs.BottomAccessory.usePlacement();
  const compact = placement === 'inline';
  const open = () => { haptic.tap(); router.push({ pathname: '/watch', params: watchParams(place) }); };
  const line = videoPlaceLine(place);
  return (
    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', paddingLeft: space.l, paddingRight: space.xs, gap: space.s }}>
      <Image
        source={{ uri: videoThumbnailUrl(place.id) }}
        accessibilityIgnoresInvertColors
        style={{ width: compact ? 40 : 48, height: compact ? 22 : 27, borderRadius: radius.s, backgroundColor: c.videoBack, ...smooth }}
      />
      <Tappable
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={line ? `${place.title}, ${line}` : place.title}
        accessibilityHint="Goes back to the video"
        scaleTo={0.98}
        style={{ flex: 1, minHeight: MIN_TAP, justifyContent: 'center' }}
      >
        <Text numberOfLines={1} style={{ ...type.subhead, fontWeight: '600', color: c.text }}>{place.title}</Text>
        {compact || !line ? null : <Text numberOfLines={1} style={{ ...type.caption, color: c.textSecondary }}>{line}</Text>}
      </Tappable>
      <Tappable
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel="Back to video"
        scaleTo={0.9}
        style={{ width: MIN_TAP, height: MIN_TAP, alignItems: 'center', justifyContent: 'center' }}
      >
        <Icon name="play.rectangle" size={20} color={c.text} weight="semibold" />
      </Tappable>
      {compact ? null : (
        <Tappable
          onPress={() => { haptic.tap(); hideVideoPill(); }}
          accessibilityRole="button"
          accessibilityLabel="Close player"
          scaleTo={0.9}
          style={{ width: MIN_TAP, height: MIN_TAP, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="xmark" size={18} color={c.text} weight="semibold" />
        </Tappable>
      )}
    </View>
  );
}
