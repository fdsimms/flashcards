import React, { useState } from 'react';
import type { SFSymbol } from 'expo-symbols';
import { View } from 'react-native';
import { LineScrubber } from './LineScrubber';
import { LOOP_BREAK_NOTE, repeatBadge } from '../../reader/playback';
import { isSlow, RATES } from '../../reader/playbackRate';
import { haptic } from '../haptics';
import { LoopTextIcon, RepeatLineIcon, StartOverIcon } from './PlayerIcons';
import { idleRecording, RecordIconButton, RecordYourself } from '../RecordYourself';
import type { SelfRecording } from '../useSelfRecording';
import { Icon, Segments, Tappable, Text } from '../kit';
import { MIN_TAP, radius, space, type, useTheme } from '../theme';
import { PlayCircle } from '../PlayCircle';

export function PlayerBar({ playing, current, total, skippable, onSkip, onSeekLine, rate, slowOffered, repeat, played, loopText, breaking, silentLine, onToggle, onRate, onRepeat, onLoop, onStartOver, rec, pitch }: {
  playing: boolean;
  current: number | null;
  total: number;
  /** Previous and next line buttons, for a story with no play button on each line. */
  skippable: boolean;
  onSkip: (step: -1 | 1) => void;
  /** The scrubber lifted on this line (0-based): play from the nearest line with audio. */
  onSeekLine: (line: number) => void;
  rate: number;
  /** Whether the language offers Slow: the speed control is left out when it doesn't. */
  slowOffered: boolean;
  /** Plays per line: 1 is off, Infinity is until turned off. */
  repeat: number;
  /** How many times the current line has played in this round. */
  played: number;
  /** Loop text: Play all goes back to the first line after the last. */
  loopText: boolean;
  /** The pause between the last line and the first, while Loop text goes round. */
  breaking: boolean;
  silentLine: number | null;
  onToggle: () => void;
  onRate: (rate: number) => void;
  onRepeat: () => void;
  onLoop: () => void;
  /** Play from the first line. */
  onStartOver: () => void;
  /** Record yourself, once a line has played. */
  rec: SelfRecording | null;
  /** Its pitch line, under the take (LinePitchLine). */
  pitch?: React.ReactNode;
}) {
  const c = useTheme();
  // The line under a finger on the scrubber, shown in the label until it lifts.
  const [scrubbing, setScrubbing] = useState<number | null>(null);
  const repeating = repeat > 1;
  const play = (
    <PlayCircle size="bar" playing={playing} onPress={() => { haptic.tap(); onToggle(); }} accessibilityLabel={playing ? 'Pause' : 'Play'} />
  );
  const repeatNote = repeat === Infinity ? 'Repeating this line' : `Repeating this line (${Math.min(played, repeat)} of ${repeat})`;
  const loopNote = repeating ? `${repeatNote}. Looping the whole text.` : 'Looping the whole text';
  const note = breaking ? LOOP_BREAK_NOTE : silentLine !== null ? `Line ${silentLine + 1} has no audio.` : loopText ? loopNote : repeating ? repeatNote : skippable ? null : "Tap a line's play button to replay it";
  const shown = scrubbing ?? current;
  const label = shown === null && !note ? null : (
    <View style={{ alignItems: 'center' }}>
      {shown === null ? null : <Text style={{ ...type.subhead, fontWeight: '600', color: c.text, fontVariant: ['tabular-nums'] }}>{`Line ${shown + 1} of ${total}`}</Text>}
      {note ? <Text style={{ ...type.footnote, color: c.textSecondary, textAlign: 'center' }}>{note}</Text> : null}
    </View>
  );
  // One tap steps Off, 2×, 3×, 5×, ∞ (playback.ts), so the choices share one button: unfilled when off,
  // filled with the count in a badge when on.
  const badge = repeatBadge(repeat);
  const chip = (
    <Tappable
      onPress={() => { haptic.select(); onRepeat(); }}
      accessibilityRole="button"
      accessibilityLabel="Repeat line"
      accessibilityValue={{ text: repeating ? (repeat === Infinity ? 'Until turned off' : `${repeat} times`) : 'Off' }}
      scaleTo={0.92}
      style={{ width: MIN_TAP, height: MIN_TAP, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: repeating ? c.accent : c.fill }}
    >
      <RepeatLineIcon color={repeating ? c.onAccent : c.textSecondary} />
      {badge ? (
        <View style={{ position: 'absolute', top: -2, right: -2, minWidth: 18, minHeight: 18, paddingHorizontal: 4, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: c.text, borderWidth: 2, borderColor: c.surface }}>
          <Text style={{ ...type.caption, fontWeight: '700', color: c.bg }}>{badge}</Text>
        </View>
      ) : null}
    </Tappable>
  );
  // Loop text sits beside Repeat line: the same loop around a block of lines, filled while on.
  const loop = (
    <Tappable
      onPress={() => { haptic.select(); onLoop(); }}
      accessibilityRole="button"
      accessibilityLabel="Loop text"
      accessibilityValue={{ text: loopText ? 'On' : 'Off' }}
      scaleTo={0.92}
      style={{ width: MIN_TAP, height: MIN_TAP, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: loopText ? c.accent : c.fill }}
    >
      <LoopTextIcon color={loopText ? c.onAccent : c.textSecondary} />
    </Tappable>
  );
  const startOver = (
    <Tappable
      onPress={() => { haptic.tap(); onStartOver(); }}
      accessibilityRole="button"
      accessibilityLabel="Start over"
      scaleTo={0.92}
      style={{ minWidth: MIN_TAP, minHeight: MIN_TAP, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: c.fill }}
    >
      <StartOverIcon color={c.textSecondary} />
    </Tappable>
  );
  return (
    <View style={{ gap: space.m }}>
      {label}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.m }}>
        {startOver}
        {skippable ? <SkipButton icon="backward.end.fill" label="Previous line" onPress={() => onSkip(-1)} /> : null}
        {play}
        {skippable ? <SkipButton icon="forward.end.fill" label="Next line" onPress={() => onSkip(1)} /> : null}
        {/* Start over's width on the other side keeps Play in the middle. */}
        <View style={{ width: MIN_TAP }} />
      </View>
      {total > 1 ? <LineScrubber current={current} total={total} onDrag={setScrubbing} onSeek={onSeekLine} /> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
        {slowOffered ? <Segments style={{ flex: 1 }} options={RATES.map((r) => ({ value: r, label: isSlow(r) ? 'Slow' : 'Normal', accessibilityLabel: isSlow(r) ? 'Slow speed' : 'Normal speed' }))} value={rate} onChange={onRate} /> : <View style={{ flex: 1 }} />}
        {chip}
        {loop}
        {rec && current !== null && idleRecording(rec) ? <RecordIconButton rec={rec} label={`Record line ${current + 1}`} /> : null}
      </View>
      {rec && current !== null && !idleRecording(rec) ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s }}>
          <RecordYourself rec={rec} label={`Record line ${current + 1}`} size="player" />
        </View>
      ) : null}
      {rec && current !== null && !idleRecording(rec) ? pitch : null}
    </View>
  );
}

/** Previous or next line in the player bar. */
function SkipButton({ icon, label, onPress }: { icon: SFSymbol; label: string; onPress: () => void }) {
  const c = useTheme();
  return (
    <Tappable
      onPress={() => { haptic.tap(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={label}
      scaleTo={0.92}
      style={{ minWidth: MIN_TAP, minHeight: MIN_TAP, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: c.fill }}
    >
      <Icon name={icon} size={16} color={c.textSecondary} weight="semibold" />
    </Tappable>
  );
}
