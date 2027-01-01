import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { setAudioModeAsync } from 'expo-audio';
import { ENDED, KEEP_PLAYING_JS, parsePlayerMessage, PLAYER_ORIGIN, playerErrorText, playerHtml, PLAYING } from '../../reader/video';
import { idleMode, LISTENING_MODE } from '../listeningAudio';
import { useTheme } from '../theme';
import { useOutputWake } from '../useOutputWake';

/** What Watch drives, whichever is playing: the video's player or a podcast episode's (EpisodePane). */
export type Media = {
  seek: (seconds: number) => void;
  play: () => void;
  pause: () => void;
  /** Where the player is now, in milliseconds; null while it's playing something else. A video's can only be heard (`onTime`). */
  at?: () => number | null;
};

/**
 * Watch's video (docs/read-and-listen/architecture.md, "Videos"): YouTube's privacy-enhanced embedded
 * player, without its own subtitles, in a web view (`playerHtml`). The screen drives it through
 * `bind` and hears its time, whether it plays, and any error it reports.
 */
export function VideoPane({ id, rate, autoplay = false, start, fill = false, bind, onTime, onPlaying, onEnded, onError }: {
  id: string;
  /** The speed it plays at. */
  rate: number;
  /** Starts playing at once (the next video of a playlist). */
  autoplay?: boolean;
  /** Where it starts, in seconds: a video whose lines came ready while it played goes on from there. */
  start?: number;
  /** Theater mode: the same player fills its parent instead of sitting at 16:9, so it keeps playing and doesn't reload. */
  fill?: boolean;
  bind: (media: Media) => void;
  /** The video's time, and its length once the player knows it. */
  onTime: (ms: number, durationMs?: number) => void;
  onPlaying: (playing: boolean) => void;
  /** The video played to its end. */
  onEnded?: () => void;
  /** A message saying why it can't play, or null once it's ready. */
  onError: (message: string | null) => void;
}) {
  const c = useTheme();
  const web = useRef<WebView<{}>>(null);
  // A Play after quiet waits for Bluetooth headphones, which lose its first words otherwise (useOutputWake).
  const wake = useOutputWake();
  const call = useCallback((js: string) => web.current?.injectJavaScript(`window.franki&&${js};true;`), []);

  useEffect(() => {
    bind({
      seek: (seconds) => call(`window.franki.seek(${Math.max(0, seconds)})`),
      play: () => { void wake().then(() => call('window.franki.play()')); },
      pause: () => call('window.franki.pause()'),
    });
  }, [bind, call, wake]);

  // The player starts at 1×, so it's given the speed once it's ready as well as on each change.
  const rateRef = useRef(rate);
  rateRef.current = rate;
  useEffect(() => { call(`window.franki.rate(${rate})`); }, [rate, call]);

  // Plays on with the screen locked while the video is open, then lets other apps' sound mix again.
  useEffect(() => {
    setAudioModeAsync(LISTENING_MODE).catch(() => undefined);
    return () => { setAudioModeAsync(idleMode()).catch(() => undefined); };
  }, []);

  // Until YouTube's player says it's ready, or that it can't play, there's only its black box.
  const [waiting, setWaiting] = useState(true);
  const onMessage = (e: WebViewMessageEvent) => {
    const m = parsePlayerMessage(e.nativeEvent.data);
    if (!m) return;
    if (m.type === 'ready' || m.type === 'error') setWaiting(false);
    if (m.type === 'time') onTime(m.ms, m.durationMs);
    else if (m.type === 'state') {
      onPlaying(m.state === PLAYING);
      if (m.state === ENDED) onEnded?.();
    }
    else if (m.type === 'error') onError(playerErrorText(m.code));
    else if (m.type === 'ready') { call(`window.franki.rate(${rateRef.current})`); onError(null); }
  };

  return (
    <View style={fill ? [StyleSheet.absoluteFill, { backgroundColor: c.videoBack }] : { width: '100%', aspectRatio: 16 / 9, backgroundColor: c.videoBack }}>
      <WebView
        ref={web}
        source={{ html: playerHtml(id, autoplay, start), baseUrl: PLAYER_ORIGIN }}
        originWhitelist={['*']}
        javaScriptEnabled
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        injectedJavaScriptBeforeContentLoaded={KEEP_PLAYING_JS}
        injectedJavaScriptBeforeContentLoadedForMainFrameOnly={false}
        allowsFullscreenVideo={false}
        onMessage={onMessage}
        style={{ backgroundColor: 'transparent' }}
      />
      {waiting ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
          <ActivityIndicator color={c.videoInk} accessibilityLabel="Loading" />
        </View>
      ) : null}
    </View>
  );
}

/** The player's place while Watch reads where the video stopped (useVideoStart), so it starts once, from there. */
export function VideoPaneBlank({ fill = false }: { fill?: boolean }) {
  const c = useTheme();
  return <View style={fill ? [StyleSheet.absoluteFill, { backgroundColor: c.videoBack }] : { width: '100%', aspectRatio: 16 / 9, backgroundColor: c.videoBack }} />;
}
