import { useRouter } from 'expo-router';
import type { SFSymbol } from 'expo-symbols';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { nextRepeat, repeatLabel, sleepIn, sleepLabel, SLEEP_MINUTES } from '../../reader/audioQueue';
import { showActionSheet } from '../actionSheet';
import { haptic } from '../haptics';
import { Icon, Tappable, Text } from '../kit';
import { MIN_TAP, radius, smooth, space, type, useTheme } from '../theme';
import { useAudioQueue } from '../useAudioQueue';

/** The sleep timer as a button or a menu item shows it: its name (counting down while it's set), and the sheet that sets it. */
export function useSleepTimer() {
  const queue = useAudioQueue();
  // The sleep timer's minutes count down on screen.
  const [clockNow, setClockNow] = useState(Date.now());
  useEffect(() => {
    setClockNow(Date.now());
    if (queue.sleep?.kind !== 'minutes') return;
    const timer = setInterval(() => setClockNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, [queue.sleep]);

  const chooseSleep = () => {
    const options = [...SLEEP_MINUTES.map((m) => `${m} minutes`), 'End of this item', ...(queue.sleep ? ['Turn off'] : []), 'Cancel'];
    showActionSheet(
      { title: 'Pause playing after', options, cancelButtonIndex: options.length - 1, ...(queue.sleep ? { destructiveButtonIndex: options.length - 2 } : {}) },
      (i) => {
        if (i < SLEEP_MINUTES.length) queue.setSleep(sleepIn(SLEEP_MINUTES[i], Date.now()));
        else if (i === SLEEP_MINUTES.length) queue.setSleep({ kind: 'item' });
        else if (queue.sleep && i === SLEEP_MINUTES.length + 1) queue.setSleep(null);
        else return;
        haptic.tap();
      },
    );
  };

  return { sleep: queue.sleep, label: sleepLabel(queue.sleep, clockNow), choose: chooseSleep };
}

/** The row under a player's controls: what's passed in (speeds), then the sleep timer, repeat and Up Next. */
export function PlayerExtras({ children }: { children?: React.ReactNode }) {
  const router = useRouter();
  const queue = useAudioQueue();
  const sleepTimer = useSleepTimer();

  return (
    <View style={{ flexDirection: 'row', gap: space.s }}>
      {children}
      <PlayerToggle icon="moon.zzz" label={sleepTimer.label} on={sleepTimer.sleep !== null} accessibilityLabel={`Sleep timer: ${sleepTimer.sleep ? sleepTimer.label : 'off'}`} onPress={sleepTimer.choose} />
      <PlayerToggle
        icon={queue.queue.repeat === 'one' ? 'repeat.1' : 'repeat'}
        label={repeatLabel(queue.queue.repeat)}
        on={queue.queue.repeat !== 'off'}
        accessibilityLabel={`${repeatLabel(queue.queue.repeat)}${queue.queue.repeat === 'off' ? ': off' : ''}. Changes to ${repeatLabel(nextRepeat(queue.queue.repeat)).toLowerCase()}${nextRepeat(queue.queue.repeat) === 'off' ? ' off' : ''}`}
        onPress={() => queue.setRepeat(nextRepeat(queue.queue.repeat))}
      />
      <PlayerToggle icon="list.bullet" label="Up Next" on={false} accessibilityLabel={`Up Next: ${queue.queue.next.length} after this`} onPress={() => router.push('/up-next')} />
    </View>
  );
}

/** A setting under the controls: a symbol over a short label, on a patch of the table while it's on. The label takes a second line where the row is narrow. */
export function PlayerToggle({ icon, label, on, accessibilityLabel, onPress }: { icon: SFSymbol; label: string; on: boolean; accessibilityLabel: string; onPress: () => void }) {
  const c = useTheme();
  return (
    <Tappable
      onPress={() => { haptic.tap(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      scaleTo={0.94}
      inGhost="waits"
      style={{ flex: 1, minHeight: MIN_TAP + space.m, borderRadius: radius.m, ...smooth, paddingVertical: space.s, alignItems: 'center', gap: space.xs, backgroundColor: on ? c.accentFill : 'transparent' }}
    >
      <Icon name={icon} size={20} color={on ? c.accentInk : c.text} />
      <Text style={{ ...type.footnote, fontWeight: '600', color: on ? c.accentInk : c.text, textAlign: 'center' }}>{label}</Text>
    </Tappable>
  );
}
