import React, { useEffect, useRef, useState } from 'react';
import { Pressable, View, type GestureResponderEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ReaderText, Word } from '../../reader/api';
import type { MediaRate } from '../../reader/playbackRate';
import { besideNumber, wrapGroups } from '../../reader/wordLayout';
import { haptic } from '../haptics';
import { Icon, Meter, Tappable, Text } from '../kit';
import { radius, space, type, useTheme } from '../theme';
import { SpeedCircle } from './SpeedMenu';
import { WordView, type ReadTextStyle } from './ReadWord';

/**
 * Watch's theater mode, drawn over the video (ReadWatch.tsx): the line being said as subtitles whose
 * words can be tapped, and a bar of controls that a tap on the picture shows and hides. The video
 * underneath is the same player as in portrait (VideoPane `fill`), so it keeps playing through the
 * turn. Every button is an icon with a spoken label; one that is on is filled in the accent.
 */

const HIDE_AFTER_MS = 4000;

type Line = ReaderText['lines'][number];

function IconButton({ icon, label, on = false, disabled = false, size = 34, onPress }: {
  icon: React.ComponentProps<typeof Icon>['name'];
  label: string;
  on?: boolean;
  disabled?: boolean;
  size?: number;
  onPress: () => void;
}) {
  const c = useTheme();
  return (
    <Tappable
      onPress={() => { haptic.tap(); onPress(); }}
      disabled={disabled}
      restOpacity={disabled ? 0.4 : 1}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on, disabled }}
      hitSlop={6}
      style={{ width: size + 6, height: size, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.accent : c.videoGlass }}
    >
      <Icon name={icon} size={size * 0.5} color={on ? c.onAccent : c.videoInk} weight="semibold" />
    </Tappable>
  );
}

/** A thin progress bar that seeks where it's touched or dragged. */
function Scrubber({ positionMs, durationMs, onSeek, onTouch }: {
  positionMs: number;
  durationMs: number;
  onSeek: (fraction: number) => void;
  onTouch: () => void;
}) {
  const c = useTheme();
  const [width, setWidth] = useState(0);
  const [drag, setDrag] = useState<number | null>(null);
  const at = (e: GestureResponderEvent) => (width > 0 ? Math.min(1, Math.max(0, e.nativeEvent.locationX / width)) : 0);
  const fraction = drag ?? (durationMs > 0 ? Math.min(1, positionMs / durationMs) : 0);
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel="Position in the video"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => durationMs > 0}
      onResponderGrant={(e) => { onTouch(); setDrag(at(e)); }}
      onResponderMove={(e) => setDrag(at(e))}
      onResponderRelease={(e) => { onSeek(at(e)); setDrag(null); }}
      onResponderTerminate={() => setDrag(null)}
      style={{ height: 24, justifyContent: 'center' }}
    >
      <View>
        <Meter value={fraction} color={c.accent} track={c.videoTrack} />
        <View pointerEvents="none" style={{ position: 'absolute', left: `${fraction * 100}%`, top: -3, width: 12, height: 12, marginLeft: -6, borderRadius: 6, backgroundColor: c.accent }} />
      </View>
    </View>
  );
}

export function WatchTheater({ line, textStyle, tappedWord, isHeard, english, textHidden, playing, looping, loopDisabled, shadowOn, shadowDisabled, rate, positionMs, durationMs, onTapWord, onSeek, onPrev, onNext, onPlayPause, onLoop, onShadow, onRate, onEnglish, onText, onMore, onExit }: {
  /** The line being said, or null before the first. */
  line: Line | null;
  /** Whether a word of the line is one the learner started lately (Heard in the wild): underlined as it is under the video. */
  isHeard: (word: Word) => boolean;
  textStyle: ReadTextStyle;
  tappedWord: Word | null;
  english: boolean;
  textHidden: boolean;
  playing: boolean;
  looping: boolean;
  loopDisabled: boolean;
  shadowOn: boolean;
  shadowDisabled: boolean;
  rate: MediaRate;
  positionMs: number;
  durationMs: number;
  onTapWord: (word: Word, x: number, y: number) => void;
  onSeek: (fraction: number) => void;
  onPrev: () => void;
  onNext: () => void;
  onPlayPause: () => void;
  onLoop: () => void;
  onShadow: () => void;
  onRate: (rate: MediaRate) => void;
  onEnglish: () => void;
  onText: () => void;
  /** The ⋯ button: what else Watch can do with this text (Translate again). */
  onMore: () => void;
  onExit: () => void;
}) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const [shown, setShown] = useState(true);
  // Controls fade after a few quiet seconds of playing; any touch on them starts the count again.
  const [touches, setTouches] = useState(0);
  // The speed menu says nothing when it closes, so the controls (and the menu with them) stay until the next touch.
  const [speedOpen, setSpeedOpen] = useState(false);
  const touched = () => { setShown(true); setSpeedOpen(false); setTouches((n) => n + 1); };
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    // A tapped word's pop-up and a paused video keep them where they are.
    if (shown && playing && !tappedWord && !speedOpen) timer.current = setTimeout(() => setShown(false), HIDE_AFTER_MS);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [shown, playing, tappedWord, speedOpen, touches]);

  const side = { paddingLeft: Math.max(space.xl, insets.left), paddingRight: Math.max(space.xl, insets.right) };
  const bandBottom = shown ? 84 + Math.max(insets.bottom, 0) : space.m + Math.max(insets.bottom, 0);
  return (
    <View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }} pointerEvents="box-none">
      <Pressable
        onPress={() => { setSpeedOpen(false); setShown((s) => !s); }}
        accessibilityRole="button"
        accessibilityLabel={shown ? 'Hide controls' : 'Show controls'}
        style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
      />
      {shown ? (
        <View pointerEvents="box-none" style={{ position: 'absolute', top: 0, left: 0, right: 0, paddingTop: Math.max(insets.top, space.m), paddingBottom: space.xl, backgroundColor: c.videoScrim, ...side }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
            <IconButton icon="arrow.down.right.and.arrow.up.left" label="Exit theater" onPress={onExit} />
            <View style={{ flex: 1 }} />
            <IconButton icon="ellipsis" label="More" onPress={() => { touched(); onMore(); }} />
          </View>
        </View>
      ) : null}
      {line && !textHidden ? (
        <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: bandBottom, alignItems: 'center', paddingHorizontal: space.xxl }}>
          <View style={{ maxWidth: '82%', alignItems: 'center', backgroundColor: `${c.bg}E6`, borderRadius: radius.m, paddingHorizontal: space.m, paddingVertical: space.s }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center' }}>
              {wrapGroups(line.words).map((chunk, j) => (
                <View key={j} style={{ flexDirection: 'row', alignItems: 'center' }}>
                  {chunk.map((word, m) => (
                    <WordView key={m} word={word} besideNumber={besideNumber(line.words, word)} textStyle={textStyle} grammar={null} flagged={false} highlighted={false} named={false} selected={tappedWord === word} heard={isHeard(word)} onPress={onTapWord} />
                  ))}
                </View>
              ))}
            </View>
            {english && line.english ? <Text style={{ ...type.footnote, color: c.textSecondary, textAlign: 'center' }}>{line.english}</Text> : null}
          </View>
        </View>
      ) : null}
      {shown ? (
        <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: space.xl, paddingBottom: Math.max(insets.bottom, space.s), backgroundColor: c.videoScrim, ...side }}>
          <Scrubber positionMs={positionMs} durationMs={durationMs} onSeek={(f) => { touched(); onSeek(f); }} onTouch={touched} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
            <IconButton icon="backward.end.fill" label="Previous line" onPress={() => { touched(); onPrev(); }} />
            <IconButton icon={playing ? 'pause.fill' : 'play.fill'} label={playing ? 'Pause' : 'Play'} size={40} onPress={() => { touched(); onPlayPause(); }} />
            <IconButton icon="forward.end.fill" label="Next line" onPress={() => { touched(); onNext(); }} />
            <View style={{ flex: 1 }} />
            <IconButton icon="repeat.1" label="Loop line" on={looping} disabled={loopDisabled} onPress={() => { touched(); onLoop(); }} />
            <IconButton icon="person.wave.2.fill" label="Shadow" on={shadowOn} disabled={shadowDisabled} onPress={() => { touched(); onShadow(); }} />
            <View onTouchStart={() => { touched(); setSpeedOpen(true); }}>
              <SpeedCircle rate={rate} onRate={(r) => { touched(); onRate(r); }} size={34} fill={c.videoGlass} ink={c.videoInk} />
            </View>
            <IconButton icon="captions.bubble.fill" label="English" on={english} onPress={() => { touched(); onEnglish(); }} />
            <IconButton icon="eye.slash" label="Hide text" on={textHidden} onPress={() => { touched(); onText(); }} />
          </View>
        </View>
      ) : null}
    </View>
  );
}
