import { useEffect, useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { failureText } from '../core/failure';
import type { Language } from '../reader/api';
import { FRIENDS, forget, forgetAll, rememberedFor, type Memory } from '../reader/justTalk';
import { loadMemory, saveMemory } from '../reader/justTalkStorage';
import { LANGUAGE_ORDER, LANGUAGES } from '../reader/languages';
import { haptic } from './haptics';
import { Button, Divider, Group, Help, Icon, Loading, Screen, Section, SwitchRow, Tappable } from './kit';
import { MIN_TAP, readable, space, type, useTheme } from './theme';

const dateOf = (at: number) => new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

/**
 * What Just talk's friends remember (src/reader/justTalk.ts), kept on this phone: the switch that turns
 * remembering on or off, each friend's list with a way to forget one thing, and Forget everything.
 * `language` comes first when given (opened from that language's card).
 */
export function JustTalkMemory({ language }: { language?: Language }) {
  const c = useTheme();
  const [memory, setMemory] = useState<Memory | null>(null);
  useEffect(() => {
    let live = true;
    void loadMemory().then((m) => { if (live) setMemory(m); });
    return () => { live = false; };
  }, []);
  const save = (next: Memory) => {
    try {
      saveMemory(next);
      setMemory(next);
    } catch (e) {
      Alert.alert("Couldn't save this change", failureText(e, { next: 'Try again.' }));
    }
  };
  const order = language ? [language, ...LANGUAGE_ORDER.filter((l) => l !== language)] : LANGUAGE_ORDER;
  const lists = memory ? order.map((l) => ({ language: l, notes: rememberedFor(memory, l) })).filter((x) => x.notes.length) : [];
  const forgetEverything = () => Alert.alert('Forget everything?', "Your friends will forget all of it. This can't be undone.", [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Forget everything', style: 'destructive', onPress: () => { if (memory) { save(forgetAll(memory)); haptic.success(); } } },
  ]);
  return (
    <Screen title="What they remember">
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l, gap: space.xl }}>
        {!memory ? <Loading /> : (
          <>
            <Section footer={<Help>After each Just talk call, your friend notes a few things you told them and may ask about them next time. Kept on this iPhone, and sent with each call.</Help>}>
              <Group>
                <SwitchRow first label="Remember our talks" value={memory.on} onValueChange={(on) => save({ ...memory, on })} />
              </Group>
            </Section>
            {lists.length ? lists.map(({ language: l, notes }) => (
              <Section key={l} title={`${FRIENDS[l].name}, ${LANGUAGES[l].name}`}>
                <Group>
                  {notes.map((n, i) => (
                    <View key={n.text} style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, paddingLeft: space.l, paddingRight: space.xs, paddingVertical: space.s }}>
                      {i ? <Divider inset={space.l} /> : null}
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={{ ...type.callout, color: c.text }}>{n.text}</Text>
                        <Text style={{ ...type.footnote, color: c.textSecondary }}>{dateOf(n.at)}</Text>
                      </View>
                      <Tappable
                        onPress={() => { haptic.select(); save(forget(memory, l, n.text)); }}
                        accessibilityRole="button"
                        accessibilityLabel={`Forget: ${n.text}`}
                        style={{ width: MIN_TAP, height: MIN_TAP, alignItems: 'center', justifyContent: 'center' }}
                      >
                        <Icon name="xmark" size={14} color={c.textTertiary} weight="semibold" />
                      </Tappable>
                    </View>
                  ))}
                </Group>
              </Section>
            )) : <Help>Nothing yet. After a Just talk call, what your friend will remember shows here.</Help>}
            {lists.length ? <Button variant="destructive" label="Forget everything" onPress={forgetEverything} /> : null}
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
