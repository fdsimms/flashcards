import React, { useState } from 'react';
import type { SFSymbol } from 'expo-symbols';
import { View, type AccessibilityValue } from 'react-native';
import { LineScrubber } from './LineScrubber';
import { LOOP_BREAK_NOTE, repeatBadge } from '../../reader/playback';
import { isSlow, RATES } from '../../reader/playbackRate';
import { haptic } from '../haptics';
import { LoopTextIcon, RepeatLineIcon, StartOverIcon } from './PlayerIcons';
import { idleRecording, RecordYourself } from '../RecordYourself';
import type { SelfRecording } from '../useSelfRecording';
import { Icon, Segments, Tappable, Text } from '../kit';
import { LEDGE, radius, space, type, useTheme } from '../theme';
import { PlayCircle } from '../PlayCircle';

/**
 * The reader's controls, on the table under the page: which line is playing and the speed, the slider over the lines,
 * then Play in the middle of the four buttons for how the text is gone through. Each button's place is kept when it
 * has nothing to do, so Play stays in the middle and nothing moves once a line has played.
 */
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
  const repeatNote = repeat === Infinity ? 'Repeating this line' : `Repeating this line (${Math.min(played, repeat)} of ${repeat})`;
  const loopNote = repeating ? `${repeatNote}. Looping the whole text.` : 'Looping the whole text';
  const note = breaking ? LOOP_BREAK_NOTE : silentLine !== null ? `Line ${silentLine + 1} has no audio.` : loopText ? loopNote : repeating ? repeatNote : skippable ? null : "Tap a line's play button to replay it";
  const shown = scrubbing ?? current;
  // One tap steps Off, 2×, 3×, 5×, ∞ (playback.ts), so the choices share one button: unfilled when off,
  // filled with the count in a badge when on.
  const badge = repeatBadge(repeat);
  const recordable = rec && current !== null ? rec : null;
  const skips = skippable && total > 1;
  return (
    <View style={{ gap: space.m }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
        <View style={{ flex: 1 }}>
          {/* How many there are until one has played, so the controls don't move when it does. */}
          <Text style={{ ...type.headline, color: c.text, fontVariant: ['tabular-nums'] }}>{shown !== null ? `Line ${shown + 1} of ${total}` : total === 1 ? '1 line' : `${total} lines`}</Text>
          {note ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{note}</Text> : null}
        </View>
        {slowOffered ? <Segments style={{ flex: 1 }} options={RATES.map((r) => ({ value: r, label: isSlow(r) ? 'Slow' : 'Normal', accessibilityLabel: isSlow(r) ? 'Slow speed' : 'Normal speed' }))} value={rate} onChange={onRate} /> : null}
      </View>
      {total > 1 ? (
        // A line back or on is at the slider's ends: the same thing by one line, and the row of five stays the same in every text.
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
          {skips ? <RoundButton icon="backward.end.fill" label="Previous line" onPress={() => { haptic.tap(); onSkip(-1); }} /> : null}
          <View style={{ flex: 1 }}><LineScrubber current={current} total={total} onDrag={setScrubbing} onSeek={onSeekLine} /></View>
          {skips ? <RoundButton icon="forward.end.fill" label="Next line" onPress={() => { haptic.tap(); onSkip(1); }} /> : null}
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: LEDGE }}>
        <RoundButton label="Start over" onPress={() => { haptic.tap(); onStartOver(); }}><StartOverIcon color={c.text} /></RoundButton>
        <RoundButton on={repeating} label="Repeat line" value={{ text: repeating ? (repeat === Infinity ? 'Until turned off' : `${repeat} times`) : 'Off' }} onPress={() => { haptic.select(); onRepeat(); }}>
          <RepeatLineIcon color={repeating ? c.onAccent : c.text} />
          {badge ? (
            <View style={{ position: 'absolute', top: -2, right: -2, minWidth: 18, minHeight: 18, paddingHorizontal: 4, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: c.text, borderWidth: 2, borderColor: c.bg }}>
              <Text style={{ ...type.caption, fontWeight: '700', color: c.bg }}>{badge}</Text>
            </View>
          ) : null}
        </RoundButton>
        <PlayCircle playing={playing} onPress={() => { haptic.tap(); onToggle(); }} accessibilityLabel={playing ? 'Pause' : 'Play'} />
        <RoundButton on={loopText} label="Loop text" value={{ text: loopText ? 'On' : 'Off' }} onPress={() => { haptic.select(); onLoop(); }}>
          <LoopTextIcon color={loopText ? c.onAccent : c.text} />
        </RoundButton>
        {/* Dimmed until a line has played, and while there's a take, whose own buttons are on the row below. */}
        <RoundButton
          icon="mic.fill"
          label={current === null ? 'Record a line. Play a line first.' : `Record line ${current + 1}. Records your voice to play back next to the recording.`}
          disabled={!recordable || !idleRecording(recordable)}
          onPress={() => recordable?.start()}
        />
      </View>
      {recordable && !idleRecording(recordable) ? (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s }}>
            <RecordYourself rec={recordable} label={`Record line ${current! + 1}`} size="player" />
          </View>
          {pitch}
        </>
      ) : null}
    </View>
  );
}

/** Across a control beside Play. */
const ROUND = 48;

/** A control beside Play: a round patch of the table with a symbol, dark while `on`. */
function RoundButton({ icon, label, value, on = false, disabled = false, onPress, children }: { icon?: SFSymbol; label: string; value?: AccessibilityValue; on?: boolean; disabled?: boolean; onPress: () => void; /** The control's own drawing, where SF Symbols has none. */ children?: React.ReactNode }) {
  const c = useTheme();
  return (
    <Tappable
      onPress={onPress}
      disabled={disabled}
      restOpacity={disabled ? 0.4 : 1}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityValue={value}
      accessibilityState={{ disabled }}
      scaleTo={0.92}
      style={{ width: ROUND, height: ROUND, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.accent : c.fill }}
    >
      {icon ? <Icon name={icon} size={18} color={c.text} weight="semibold" /> : children}
    </Tappable>
  );
}
