import type { AudioPlayer } from 'expo-audio';
import React, { useState } from 'react';
import { View } from 'react-native';
import { clock, SKIP_SECONDS } from '../../reader/lessons';
import { Icon, Tappable, Text } from '../kit';
import { PlayCircle } from '../PlayCircle';
import { LEDGE, radius, space, type, useTheme } from '../theme';
import { LessonScrubber } from './LessonScrubber';
import { LoopTextIcon, StartOverIcon } from './PlayerIcons';
import { ROUND, RoundButton } from './RoundButton';
import { ScrubRest } from './ScrubTrack';

/**
 * A lesson's controls, on the table under its title: a line to drag through it, then Play in the middle of start over,
 * back and forward 15 seconds, and Loop. Waiting at a pause (`held`), Continue takes the place of the middle three.
 */
export function LessonControls({ player, mine, playing, loading, seconds, duration, held, looping, turnHint, onToggle, onSkip, onSeek, onStartOver, onLoop }: {
  player: AudioPlayer;
  /** The shared player holds this lesson. Until then it may hold something else, so there's no line to drag. */
  mine: boolean;
  playing: boolean;
  /** Asked to play, and its audio hasn't arrived. */
  loading: boolean;
  seconds: number;
  duration: number;
  /** Stopped for the learner's answer. */
  held: boolean;
  looping: boolean;
  /** What to do at a pause, after "Your turn." */
  turnHint: string;
  onToggle: () => void;
  onSkip: (by: number) => void;
  /** The line was moved, before the player goes there. */
  onSeek: () => void;
  onStartOver: () => void;
  onLoop: () => void;
}) {
  const c = useTheme();
  // The time under a finger on the line, shown until it lifts.
  const [scrubbing, setScrubbing] = useState<number | null>(null);
  const time = { ...type.footnote, fontWeight: '600', color: c.text, fontVariant: ['tabular-nums'] } as const;
  return (
    <View style={{ gap: space.m }}>
      <View>
        {mine ? <LessonScrubber player={player} fallbackDuration={duration} onScrub={setScrubbing} onSeek={onSeek} />
          : <ScrubRest progress={0} label={`Not started, ${clock(duration)} long`} />}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={time}>{clock(scrubbing ?? seconds)}</Text>
          <Text style={time}>{clock(duration)}</Text>
        </View>
      </View>

      {held ? (
        <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>
          <Text style={{ fontWeight: '600', color: c.text }}>Your turn.</Text>{` ${turnHint}`}
        </Text>
      ) : null}

      <View style={{ flexDirection: 'row', justifyContent: held ? 'center' : 'space-between', alignItems: 'center', gap: held ? space.l : 0, paddingBottom: LEDGE }}>
        {/* Held at a pause, Continue takes the room these two would need. */}
        {held ? null : <RoundButton label="Start over" onPress={onStartOver}><StartOverIcon color={c.text} /></RoundButton>}
        <RoundButton icon="gobackward.15" iconSize={24} label={`Back ${SKIP_SECONDS} seconds`} onPress={() => onSkip(-SKIP_SECONDS)} />
        {held ? <Continue onPress={onToggle} /> : <PlayCircle playing={playing} loading={loading} onPress={onToggle} accessibilityLabel={playing || loading ? 'Pause' : 'Play'} />}
        <RoundButton icon="goforward.15" iconSize={24} label={`Forward ${SKIP_SECONDS} seconds`} onPress={() => onSkip(SKIP_SECONDS)} />
        {held ? null : (
          <RoundButton label="Loop lesson" on={looping} value={{ text: looping ? 'On' : 'Off' }} onPress={onLoop}>
            <LoopTextIcon color={looping ? c.onAccent : c.text} />
          </RoundButton>
        )}
      </View>
      {looping && !held ? (
        <Text style={{ ...type.footnote, color: c.textSecondary, textAlign: 'center' }}>Looping the whole lesson</Text>
      ) : null}
    </View>
  );
}

/** Play while the lesson waits for an answer: as tall and as dark as the Play button it stands in for. */
function Continue({ onPress }: { onPress: () => void }) {
  const c = useTheme();
  return (
    <Tappable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Continue"
      accessibilityHint="Plays the answer and goes on with the lesson"
      style={{ minHeight: ROUND + space.xl, paddingHorizontal: space.xl, borderRadius: radius.pill, backgroundColor: c.button, flexDirection: 'row', alignItems: 'center', gap: space.s, ...(c.cards ? { boxShadow: [{ offsetX: 0, offsetY: LEDGE, blurRadius: 0, color: c.cards.buttonEdge }] } : null) }}
    >
      <Text style={{ ...type.headline, color: c.onButton }}>Continue</Text>
      <Icon name="play.fill" size={16} color={c.onButton} />
    </Tappable>
  );
}
