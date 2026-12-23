import React from 'react';
import { View } from 'react-native';
import { openingText, type Chat, type Starter } from '../../reader/situations';
import { Segments, Text, TextButton } from '../kit';
import { space, type, useTheme } from '../theme';

/** Who says the first line, on every start screen: what was picked last is what's picked now (`Prefs.conversationStart`). */
export function StarterChoice({ starter, onStarter, name }: {
  starter: Starter;
  onStarter: (starter: Starter) => void;
  /** Who the other person is, when it's known before the conversation begins (Just talk's friend). */
  name?: string;
}) {
  return <Segments<Starter> options={[{ value: 'them', label: name ? `${name} starts` : 'They start' }, { value: 'you', label: 'I start' }]} value={starter} onChange={onStarter} />;
}

/**
 * A conversation the owner starts, before their first line: where they are and why, in English, and never words
 * to say. Stuck, one tap has the other person start instead.
 */
export function SituationOpening({ chat, onHaveThemStart }: { chat: Chat; onHaveThemStart: () => void }) {
  const c = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: space.m, paddingTop: space.s }}>
      <Text style={{ ...type.body, color: c.text, textAlign: 'center' }}>{openingText(chat)}</Text>
      <TextButton label={`Have ${chat.roles?.name ?? 'them'} start`} onPress={onHaveThemStart} />
    </View>
  );
}
