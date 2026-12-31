import React, { useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { takeClock } from '../core/selfRecording';
import { Icon, Tappable, Text } from './kit';
import { MicButton } from './SpeakButton';
import { controlFill, hairline, MIN_TAP, radius, space, type, useTheme } from './theme';
import type { SelfRecording } from './useSelfRecording';

/**
 * Record yourself's mic in a card's footer, on a card whose footer has no Answer by speaking mic (no
 * Type it word, or speaking is off or can't hear the language). Tap to record, tap again to stop.
 * Where the speaking mic is shown it makes the take itself (`useSpokenAnswer`'s `keepTake`).
 */
export function RecordMicButton({ rec, label }: { rec: SelfRecording; label: string }) {
  return (
    <MicButton
      active={rec.recording}
      onPress={() => (rec.recording ? rec.stop() : rec.start())}
      label={label}
      activeLabel="Stop recording"
      hint="Records your voice to play back next to the recording."
    />
  );
}

const RECORDING = { short: 'Recording', spoken: 'the recording' };

/** Whether Record yourself is in its starting state: no take made and none being made. */
export function idleRecording(rec: SelfRecording): boolean {
  return !rec.recording && !rec.hasTake;
}

/**
 * Record yourself's buttons (useSelfRecording): a Record chip, then Stop with the time while a
 * take is made, then one capsule: Yours to play the take, Compare to play the card's or line's
 * recording and then the take (when there is a recording), and a mic to make a new one. `size` matches the
 * chips beside them: the review card's Play, or the reader player's Repeat line; `box` is for a box or a bubble, which
 * can be narrow: the card's size where that fits, else the player's, else three buttons that wrap. `original` names what
 * Compare plays first, where it isn't a recording.
 */
export function RecordYourself(props: RecordYourselfProps) {
  return props.size === 'box' ? <InABox {...props} /> : <Buttons {...props} card={props.size === 'card'} named={props.size === 'card'} />;
}

interface RecordYourselfProps {
  rec: SelfRecording;
  /** The Record chip's label: "Record", "Record line 2". */
  label: string;
  size: 'card' | 'player' | 'box';
  original?: { /** On Compare while it plays. */ short: string; /** For VoiceOver: "Plays ..., then yours." */ spoken: string };
  /** False where a new take is made elsewhere on the screen, which leaves out the capsule's mic. */
  retake?: boolean;
}

/** The mic's part of the capsule. */
const MIC = 46;
/** What the capsule takes across, in points, apart from the mic: its icons and room, and its words at the usual text size, with Compare as long as it gets ("Recording"). */
const TAKES = { card: { fixed: 118, words: 126 }, small: { fixed: 84, words: 102 } };

/** The buttons as large as the box they're in has room for. Not drawn until that's known, or they'd be seen changing size. */
function InABox(props: RecordYourselfProps) {
  const { fontScale } = useWindowDimensions();
  const [room, setRoom] = useState<number | null>(null);
  const fits = ({ fixed, words }: { fixed: number; words: number }) => room === null || room >= fixed + words * fontScale + (props.retake === false ? 0 : MIC);
  return (
    <View onLayout={(e) => setRoom(e.nativeEvent.layout.width)} style={{ flex: 1, flexDirection: 'row', opacity: room === null ? 0 : 1 }}>
      <Buttons {...props} card={fits(TAKES.card)} named apart={!fits(TAKES.small)} />
    </View>
  );
}

function Buttons({ rec, label, original = RECORDING, retake = true, card, named, apart = false }: RecordYourselfProps & {
  /** The card's size rather than the player's. */
  card: boolean;
  /** Compare says so when it isn't playing too. */
  named: boolean;
  /** Each its own button, wrapping, rather than one capsule. */
  apart?: boolean;
}) {
  const c = useTheme();
  const text = card ? { ...type.callout, fontWeight: '600' as const } : { ...type.footnote, fontWeight: '600' as const };
  const iconSize = card ? 18 : 14;
  const chip = {
    minHeight: MIN_TAP, flexDirection: 'row' as const, alignItems: 'center' as const, gap: card ? space.s : space.xs,
    paddingHorizontal: card ? space.l : space.m, borderRadius: radius.pill,
  };

  if (rec.recording) {
    return (
      <Tappable onPress={() => rec.stop()} accessibilityRole="button" accessibilityLabel="Stop recording" scaleTo={0.94} style={{ ...chip, backgroundColor: c.dangerFill }}>
        <Icon name="stop.fill" size={iconSize} color={c.danger} weight="semibold" />
        <Text style={{ ...text, color: c.danger }}>Stop</Text>
        <Text style={{ ...text, fontWeight: '400', color: c.danger, fontVariant: ['tabular-nums'] }}>{takeClock(rec.millis)}</Text>
      </Tappable>
    );
  }
  if (rec.hasTake) {
    const alone = rec.playing === 'take';
    const comparing = rec.playing === 'compare-original' || rec.playing === 'compare-take';
    // One capsule: the three act on the same take. The one playing is filled, and Compare names its step.
    const seg = (active: boolean) => ({
      minHeight: MIN_TAP, flexDirection: 'row' as const, alignItems: 'center' as const, gap: card ? space.s : space.xs,
      paddingHorizontal: card ? space.l : space.m, backgroundColor: active ? c.accentFill : apart ? controlFill(c) : undefined,
      borderRadius: apart ? radius.pill : 0,
    });
    const divider = apart ? null : <View style={{ width: hairline, alignSelf: 'stretch', marginVertical: space.s, backgroundColor: c.border }} />;
    const compareText = rec.playing === 'compare-original' ? original.short : rec.playing === 'compare-take' ? 'Yours' : 'Compare';
    return (
      <View style={apart ? { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: space.s } : { flexDirection: 'row', alignItems: 'center', borderRadius: radius.pill, backgroundColor: controlFill(c), overflow: 'hidden' }}>
        <Tappable onPress={rec.playTake} accessibilityRole="button" accessibilityLabel={alone ? 'Stop your recording' : 'Play your recording'} scaleTo={0.96} style={seg(alone)}>
          <Icon name={alone ? 'stop.fill' : 'play.fill'} size={iconSize} color={c.accentInk} weight="semibold" />
          <Text style={{ ...text, color: c.accentInk }}>Yours</Text>
        </Tappable>
        {rec.canCompare ? (
          <>
            {divider}
            <Tappable
              onPress={rec.compare}
              accessibilityRole="button"
              accessibilityLabel={comparing ? 'Stop comparing' : 'Compare'}
              accessibilityHint={comparing ? undefined : `Plays ${original.spoken}, then yours.`}
              scaleTo={0.96}
              style={seg(comparing)}
            >
              <Icon name={comparing ? 'stop.fill' : 'arrow.left.arrow.right'} size={iconSize} color={c.accentInk} weight="semibold" />
              {named || comparing ? <Text style={{ ...text, color: c.accentInk }}>{compareText}</Text> : null}
            </Tappable>
          </>
        ) : null}
        {retake ? (
          <>
            {divider}
            <Tappable
              onPress={rec.start}
              accessibilityRole="button"
              accessibilityLabel="Record yourself again"
              scaleTo={0.92}
              style={{ minWidth: MIN_TAP, minHeight: MIN_TAP, alignItems: 'center', justifyContent: 'center', paddingHorizontal: card ? space.s : 0, ...(apart ? { borderRadius: radius.pill, backgroundColor: controlFill(c) } : undefined) }}
            >
              <Icon name="mic.fill" size={iconSize} color={c.textSecondary} weight="semibold" />
            </Tappable>
          </>
        ) : null}
      </View>
    );
  }
  return (
    <Tappable onPress={rec.start} accessibilityRole="button" accessibilityLabel={`${label}. Records your voice to play back next to ${original.spoken}.`} scaleTo={0.94} style={{ ...chip, backgroundColor: controlFill(c) }}>
      <Icon name="mic.fill" size={iconSize} color={c.textSecondary} weight="semibold" />
      <Text style={{ ...text, color: c.textSecondary }}>{label}</Text>
    </Tappable>
  );
}
