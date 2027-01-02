import React, { useEffect, useRef } from 'react';
import { router } from 'expo-router';
import { Animated, Easing, View } from 'react-native';
import { englishStatus, handsFreeStatus } from '../../reader/handsFree';
import { barMs } from '../../reader/turnTaking';
import { haptic } from '../haptics';
import { Button, Help, Icon, Tappable, Text, TextButton } from '../kit';
import { FOOTER_BUTTON_HEIGHT } from '../ReviewFooter';
import { Backing, ledge } from '../shapes';
import { controlFill, buttonShape, radius, smooth, space, type, useTheme } from '../theme';
import { useSpokenAnswer } from '../useSpokenAnswer';
import type { useHandsFree } from './useHandsFree';

type HandsFreeRun = ReturnType<typeof useHandsFree>;

/**
 * Hands-free Situations' footer (src/reader/handsFree.ts): what's happening now, with Pause; the line as it's
 * heard, with a bar that runs out before it's sent (a tap opens the line to fix) and Clear beside it; then Say it in English (held)
 * and Send, or while it's paused, feedback so far (`onSee`) and Resume. While a line is being fixed, `typing` (the conversation's own box) shows above them.
 */
export function HandsFreeBar({ run, name, lang, look, typing, opening, status, idle, onSee }: {
  run: HandsFreeRun;
  name: string;
  /** The scene's language for VoiceOver (th-TH). */
  lang: string;
  look: { fontSize: number; lineHeight: number; fontFamily?: string };
  typing: React.ReactNode;
  /** The conversation's first line is the owner's to say. */
  opening: boolean;
  /** Said in place of what the loop is doing (the server isn't answering, the scene is being set). */
  status?: string;
  /** The conversation is over and its feedback is being written: nothing to press. */
  idle?: boolean;
  /** Gets feedback on what's been said so far, to go on from here after it; left out while there's nothing new to check. */
  onSee?: () => void;
}) {
  const c = useTheme();
  const { state } = run;
  const paused = state.step === 'paused';
  const listening = state.step === 'listening';
  // Say it in English held: the status and the button follow its microphone, since the thumb covers the button.
  const english = run.englishPhase;
  const opening_ = english === 'ready';
  const speaking = english === 'live';
  const icon = listening ? 'mic.fill' : state.step === 'theirs' ? 'speaker.wave.2.fill' : paused ? 'pause.fill' : 'ellipsis';
  const tint = speaking ? c.onSpeak : english ? c.textSecondary : listening ? c.accent : state.step === 'theirs' ? c.goodInk : c.textSecondary;
  const fill = speaking ? c.speak : english ? c.fill : listening ? c.accentFill : c.fill;
  const says = english ? englishStatus(english) : status ?? handsFreeStatus(state, name, run.sendAfter, opening);

  // The last of the wait, as a bar that empties as the line is sent.
  const left = useRef(new Animated.Value(1)).current;
  const wait = barMs(run.sendAfter);
  useEffect(() => {
    if (!state.ending) return;
    left.setValue(1);
    const run_ = Animated.timing(left, { toValue: 0, duration: wait, easing: Easing.linear, useNativeDriver: false });
    run_.start();
    return () => run_.stop();
  }, [state.ending, wait, left]);

  const fixable = listening || paused;
  const canSend = listening && !!state.line && !english;
  // A line being fixed is still to be sent.
  const see = paused && state.paused !== 'fixing' ? onSee : undefined;
  const beside = { flex: 1, minHeight: FOOTER_BUTTON_HEIGHT, ...buttonShape(c), alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.m } as const;
  const words = { ...type.callout, fontWeight: '600', color: c.text, textAlign: 'center' } as const;
  const backing = <Backing round={buttonShape(c).borderRadius} color={c.cards ? c.surface : c.fill} edges={ledge(c.cards?.edge)} />;
  // Held, the button's edge goes, as if pushed in; it turns violet once it hears.
  const englishInk = speaking ? c.onSpeak : opening_ ? c.textSecondary : c.text;
  const englishBacking = speaking ? <Backing round={buttonShape(c).borderRadius} color={c.speak} />
    : opening_ ? <Backing round={buttonShape(c).borderRadius} color={c.fill} /> : backing;
  return (
    <View style={{ gap: space.s }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
        <View accessible accessibilityLiveRegion="polite" accessibilityLabel={says} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.m }}>
          <View style={{ width: 44, height: 44, borderRadius: radius.pill, backgroundColor: fill, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={icon} size={18} color={tint} />
          </View>
          <Text style={{ ...type.subhead, color: c.textSecondary, flex: 1 }}>{says}</Text>
        </View>
        {paused || idle ? null : (
          <Tappable
            onPress={() => { haptic.select(); run.pause(); }}
            accessibilityRole="button"
            accessibilityLabel="Pause"
            style={{ width: 44, height: 44, borderRadius: radius.pill, backgroundColor: controlFill(c), alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="pause.fill" size={16} color={c.text} />
          </Tappable>
        )}
      </View>
      {state.line || run.englishWord ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
          {/* The same box with and without the bar, so nothing moves each time the owner stops to think. */}
          <Tappable
            onPress={() => { haptic.select(); run.fix(); }}
            disabled={!fixable || idle}
            accessibilityRole="button"
            accessibilityLabel={fixable && state.line ? `${state.line}. Tap to fix it` : state.line}
            scaleTo={0.99}
            style={{ flex: 1, backgroundColor: state.ending ? c.accentFill : 'transparent', borderRadius: radius.l, ...smooth, padding: space.m, gap: space.s }}
          >
            <Text accessibilityLanguage={lang} style={{ ...look, color: state.ending || state.step === 'sending' ? c.text : c.textSecondary }}>
              {state.line}
              {run.englishWord ? <Text style={{ color: c.violetInk }}>{`${state.line ? ' ' : ''}[${run.englishWord}]`}</Text> : null}
            </Text>
            <View style={{ height: 4, borderRadius: 2, backgroundColor: state.ending ? c.fill : 'transparent', overflow: 'hidden' }}>
              {state.ending ? <Animated.View style={{ height: 4, backgroundColor: c.accent, width: left.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }} /> : null}
            </View>
          </Tappable>
          {fixable && !idle ? <TextButton label="Clear" accessibilityLabel="Clear what was heard" onPress={run.clear} /> : null}
        </View>
      ) : null}
      {paused && state.paused === 'fixing' && !idle ? typing : null}
      {run.problem ? <Text style={{ ...type.footnote, color: c.danger }}>{run.problem}</Text> : null}
      {idle ? null : (
        <View style={{ flexDirection: 'row', gap: space.s }}>
          {see ? (
            <Tappable
              onPress={() => { haptic.tap(); see(); }}
              accessibilityRole="button"
              accessibilityLabel="See how you're doing"
              accessibilityHint="You can keep talking afterwards"
              scaleTo={0.98}
              style={beside}
            >
              {backing}
              <Text style={words}>{"See how you're doing"}</Text>
            </Tappable>
          ) : run.englishAvailable ? (
            <Tappable
              onPressIn={() => { haptic.tap(); run.englishStart(); }}
              onPressOut={() => { haptic.tap(); run.englishEnd(); }}
              disabled={!listening}
              restOpacity={listening ? 1 : 0.45}
              accessibilityRole="button"
              accessibilityLabel="Hold to say a word in English"
              accessibilityHint="The word goes in your line in brackets"
              scaleTo={0.98}
              style={beside}
            >
              {englishBacking}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
                {opening_ ? null : <Icon name="mic.fill" size={14} color={englishInk} />}
                <Text style={{ ...words, color: englishInk, flexShrink: 1 }}>{speaking ? 'Say it now' : opening_ ? 'Getting ready' : 'Hold: say it in English'}</Text>
              </View>
            </Tappable>
          ) : null}
          <Tappable
            onPress={() => { haptic.select(); if (paused) run.resume(); else run.send(); }}
            disabled={!paused && !canSend}
            restOpacity={paused || canSend ? 1 : 0.45}
            accessibilityRole="button"
            accessibilityLabel={paused ? 'Resume' : 'Send'}
            accessibilityHint={paused ? undefined : 'Sends your line now'}
            scaleTo={0.98}
            style={{ flex: see || run.englishAvailable ? 0 : 1, minWidth: 110, minHeight: FOOTER_BUTTON_HEIGHT, ...buttonShape(c), alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.m, flexDirection: 'row', gap: space.s }}
          >
            <Backing round={buttonShape(c).borderRadius} color={c.button} edges={ledge(c.cards?.buttonEdge)} />
            <Icon name={paused ? 'play.fill' : 'arrow.up'} size={14} color={c.onButton} weight="bold" />
            <Text style={{ ...type.callout, fontWeight: '600', color: c.onButton }}>{paused ? 'Resume' : 'Send'}</Text>
          </Tappable>
        </View>
      )}
    </View>
  );
}

const NOTHING = () => undefined;

/**
 * Talk hands-free, beside a scene's Start. It needs Answer by speaking for the scene's language
 * (`speech`); without it the button says so and opens Settings, Speaking.
 */
export function HandsFreeStart({ speech, disabled, onStart }: { speech: string; disabled?: boolean; onStart: () => void }) {
  const hearing = useSpokenAnswer(speech, { onHeard: NOTHING });
  if (!hearing.available) {
    return (
      <View style={{ gap: space.xs }}>
        <Button variant="secondary" label="Talk hands-free" onPress={() => router.push('/speaking')} />
        <Help>Talking hands-free needs Answer by speaking for this language. Tap to open Settings, Speaking.</Help>
      </View>
    );
  }
  return <Button variant="secondary" label="Talk hands-free" disabled={disabled} onPress={() => { haptic.tap(); onStart(); }} />;
}
