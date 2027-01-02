import { useRouter } from 'expo-router';
import React from 'react';
import { Image, View } from 'react-native';
import { videoThumbnailUrl } from '../../reader/video';
import { videoPlaceLine, watchParams, type VideoPlace } from '../../reader/videoPlace';
import { haptic } from '../haptics';
import { Tappable, Text } from '../kit';
import { radius, smooth, space, type, useTheme } from '../theme';
import { RoundButton } from './RoundButton';
import { hideVideoPill } from './useVideoPlace';

/**
 * What the tabs' player (TabPlayer) holds after a video was watched and Up Next isn't playing (useVideoPill): the
 * video's thumbnail, whole title and channel. A video plays only in YouTube's player on Watch, so there is no Play
 * here: the title and its button take the learner back to Watch, from where the video stopped, playing. The X hides
 * it until another video is watched.
 */
export function VideoMiniPlayer({ place }: { place: VideoPlace }) {
  const c = useTheme();
  const router = useRouter();
  const open = () => { haptic.tap(); router.push({ pathname: '/watch', params: watchParams(place) }); };
  const line = videoPlaceLine(place);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
      <Image
        source={{ uri: videoThumbnailUrl(place.id) }}
        accessibilityIgnoresInvertColors
        style={{ width: 64, height: 36, borderRadius: radius.s, backgroundColor: c.videoBack, ...smooth }}
      />
      <Tappable
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={line ? `${place.title}, ${line}` : place.title}
        accessibilityHint="Goes back to the video"
        scaleTo={0.98}
        style={{ flex: 1 }}
      >
        <Text numberOfLines={3} style={{ ...type.subhead, fontWeight: '600', color: c.text }}>{place.title}</Text>
        {line ? <Text numberOfLines={1} style={{ ...type.caption, color: c.textSecondary }}>{line}</Text> : null}
      </Tappable>
      <RoundButton icon="play.rectangle" iconSize={20} label="Back to video" onPress={open} />
      <RoundButton icon="xmark" label="Close player" onPress={() => { haptic.tap(); hideVideoPill(); }} />
    </View>
  );
}
