import React from 'react';
import { View } from 'react-native';
import { haptic } from './haptics';
import { Icon, Tappable, Text } from './kit';
import { FOOTER_BUTTON_HEIGHT } from './ReviewFooter';
import { Backing, ledge } from './shapes';
import { buttonShape, MIN_TAP, radius, space, type, useTheme } from './theme';
import type { useSpokenAnswer } from './useSpokenAnswer';

type Spoken = ReturnType<typeof useSpokenAnswer>;

/**
 * The microphone beside a typing box (Answer by speaking, src/core/speaking.ts): tap to start, and
 * it stops by itself on a pause; tapped while listening, it stops. Nothing when speaking is off or
 * the language can't be heard on this iPhone. `label` names it for VoiceOver ("Say it").
 */
export function SpeakButton({ spoken, label = 'Say it', size = 'large', light }: { spoken: Spoken; label?: string; size?: 'hero' | 'large' | 'small'; light?: boolean }) {
  if (!spoken.available) return null;
  if (size === 'hero') return <HeroSpeak spoken={spoken} label={label} />;
  return (
    <MicButton
      active={spoken.listening}
      onPress={() => (spoken.listening ? spoken.stop() : void spoken.start())}
      label={label}
      activeLabel="Stop listening"
      size={size}
      light={light}
    />
  );
}

/**
 * The round microphone beside a card's footer button: gray, and red with a stop icon while it listens
 * or records. SpeakButton (Answer by speaking) and RecordMicButton (Record yourself) are both this,
 * so the two look and size alike. `light` is for one beside an answer box on the table, as light as the box.
 */
export function MicButton({ active, onPress, label, activeLabel, hint, size = 'large', light }: {
  active: boolean;
  onPress: () => void;
  label: string;
  activeLabel: string;
  hint?: string;
  size?: 'large' | 'small';
  light?: boolean;
}) {
  const c = useTheme();
  const side = size === 'large' ? 52 : MIN_TAP;
  return (
    <Tappable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={active ? activeLabel : label}
      accessibilityHint={active ? undefined : hint}
      accessibilityState={{ busy: active }}
      scaleTo={0.95}
      inGhost="waits"
      style={{
        width: side, height: side, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center',
        backgroundColor: active ? c.dangerFill : light ? c.surface : c.fill,
      }}
    >
      <Icon name={active ? 'stop.fill' : 'mic.fill'} size={size === 'large' ? 20 : 17} color={active ? c.danger : c.text} />
    </Tappable>
  );
}

/** The microphone as the main control on a card: a large gold circle with two faint rings around it, red while it listens. */
function HeroSpeak({ spoken, label }: { spoken: Spoken; label: string }) {
  const c = useTheme();
  // The red is the Again button's, which white reads on in both modes; `danger` is a color for words, too light for it in dark.
  const ring = spoken.listening ? c.again : c.accent;
  return (
    <View style={{ width: 84, height: 84, alignItems: 'center', justifyContent: 'center' }}>
      <View pointerEvents="none" style={{ position: 'absolute', top: -9, right: -9, bottom: -9, left: -9, borderRadius: radius.pill, borderWidth: 1, borderColor: ring, opacity: 0.35 }} />
      <View pointerEvents="none" style={{ position: 'absolute', top: -18, right: -18, bottom: -18, left: -18, borderRadius: radius.pill, borderWidth: 1, borderColor: ring, opacity: 0.15 }} />
      <Tappable
        onPress={() => (spoken.listening ? spoken.stop() : void spoken.start())}
        accessibilityRole="button"
        accessibilityLabel={spoken.listening ? 'Stop listening' : label}
        accessibilityState={{ busy: spoken.listening }}
        scaleTo={0.95}
        style={{ width: 84, height: 84, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: ring }}
      >
        <Icon name={spoken.listening ? 'stop.fill' : 'mic.fill'} size={34} color={spoken.listening ? c.onRating : c.onAccent} />
      </Tappable>
    </View>
  );
}

/** While listening: a line saying so, in the language, and that it stops on a pause. Then any problem. */
export function ListeningNote({ spoken, language }: { spoken: Spoken; language: string }) {
  const c = useTheme();
  if (spoken.listening) {
    return (
      <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
        <Icon name="waveform" size={16} color={c.danger} />
        <Text style={{ ...type.footnote, color: c.textSecondary, flex: 1 }}>{`Listening for ${language}. Stops by itself when you pause.`}</Text>
      </View>
    );
  }
  return spoken.problem ? <Text style={{ ...type.footnote, color: c.danger }}>{spoken.problem}</Text> : null;
}

/**
 * Situations' hold to talk: press and hold, speak, let go to send what was heard. While held, the
 * button says so; `onRelease` gets the press's end, after which the final text arrives through the
 * hook's `onHeard`.
 */
export function HoldToTalk({ spoken, disabled, onRelease }: { spoken: Spoken; disabled: boolean; onRelease: () => void }) {
  const c = useTheme();
  if (!spoken.available) return null;
  return (
    <Tappable
      onPressIn={() => { if (!disabled) void spoken.start(); }}
      onPressOut={() => { haptic.tap(); spoken.stop(); onRelease(); }}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={spoken.listening ? 'Let go to send' : 'Hold to talk'}
      accessibilityHint="Hold, speak, and let go to send what was heard"
      restOpacity={disabled ? 0.45 : 1}
      scaleTo={0.98}
      style={{
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.s, minHeight: FOOTER_BUTTON_HEIGHT,
        ...buttonShape(c), paddingHorizontal: space.l,
      }}
    >
      <Backing round={buttonShape(c).borderRadius} color={spoken.listening ? c.again : c.button} edges={ledge(spoken.listening ? c.cards?.againEdge : c.cards?.buttonEdge)} />
      <Icon name="mic.fill" size={20} color={spoken.listening ? c.onRating : c.onButton} />
      <Text style={{ ...type.headline, color: spoken.listening ? c.onRating : c.onButton }}>{spoken.listening ? 'Let go to send' : 'Hold to talk'}</Text>
    </Tappable>
  );
}
