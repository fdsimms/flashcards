import React from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ghostWords, nothing } from '../../core/ghost';
import type { GlossLanguage } from '../../reader/api';
import type { QueuedEpisode } from '../../reader/audioQueue';
import { type MediaRate, PODCAST_RATES, VIDEO_RATES } from '../../reader/playbackRate';
import { scaledFontSize } from '../../reader/fonts';
import { glossInfo } from '../../reader/languages';
import { prefs } from '../../reader/storage';
import { Ghost, Real, Waiting } from '../Ghost';
import { Text } from '../kit';
import { readable, space, useTheme } from '../theme';
import { EpisodePaneSkeleton } from './EpisodePane';
import { VideoPaneBlank } from './VideoPane';
import { WatchControls } from './WatchControls';
import { WatchHidden } from './WatchHidden';
import { WatchLine } from './WatchLine';
import { WatchPage } from './WatchPage';
import { WatchPlayButton } from './WatchPlayButton';
import { WatchPlaylistBar } from './WatchPlaylistBar';

/** Watch before its text is read: a video's player with its lines on the sheet under it, or an episode's lines with its player under them. */
export function WatchSkeleton({ video, listed, episode, language, rate }: { video: boolean; /** With the bar of the playlist or channel it was opened from under it. */ listed: boolean; /** What's on the player, when it's the episode opening. */ episode: QueuedEpisode | null; language: GlossLanguage; rate: MediaRate }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const info = glossInfo(language);
  const fontSize = scaledFontSize(info.fontSize, prefs().textSize);
  const controls = (
    <Waiting><WatchControls rate={rate} rates={video ? VIDEO_RATES : PODCAST_RATES} onRate={nothing} looping={false} loopDisabled={false} onLoop={nothing} shadowOn={false} shadowDisabled={false} onShadow={nothing} searching={false} onSearch={nothing} hidden={false} onHidden={nothing} english={false} onEnglish={nothing} onTheater={video ? nothing : undefined} /></Waiting>
  );
  const hidden = <WatchHidden title={episode?.title ?? ghostWords(30)} episode={episode} />;
  return (
    <>
      {video ? <VideoPaneBlank /> : null}
      <View style={{ flex: 1 }}>
        {video ? <Ghost quiet style={{ ...readable, padding: space.m }}>{controls}</Ghost> : null}
        <WatchPage sheet={video}>
          {!video && prefs().episodeTextHidden ? (
            <Ghost style={{ ...readable, flex: 1 }}>{episode ? <Real>{hidden}</Real> : hidden}</Ghost>
          ) : (
          <Ghost style={{ ...readable, flex: 1, overflow: 'hidden', paddingHorizontal: space.m, paddingTop: space.l, gap: space.xs }}>
            {[28, 40, 22, 34, 46, 26, 38, 30].map((n, i) => (
              <WatchLine key={i} time="0:00" now={false} alone={false} onJump={nothing} onPlay={nothing} english={null} found={[]} lineProps={{}}>
                <Text style={{ fontSize, lineHeight: fontSize * info.lineHeight, color: c.text }}>{ghostWords(n, language)}</Text>
              </WatchLine>
            ))}
          </Ghost>
          )}
          {video ? <Ghost quiet style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}><WatchPlayButton playing={false} inset={listed ? 0 : insets.bottom} onPress={nothing} /></Ghost> : null}
        </WatchPage>
        {video ? null : <View style={readable}><EpisodePaneSkeleton controls={controls} /></View>}
      </View>
    </>
  );
}

/** The bar under a video opened from a playlist or a channel. */
export function WatchBarSkeleton() {
  return (
    <Ghost quiet>
      <WatchPlaylistBar title={ghostWords(22)} position={{ index: 0, total: 10, previous: null, next: null }} onOpen={nothing} onSwitch={nothing} />
    </Ghost>
  );
}
