import React, { useState } from 'react';
import { View } from 'react-native';
import { haptic } from './haptics';
import { Button, Field, Text } from './kit';
import { space, type, useTheme } from './theme';

/** The word Claude picked from a chat, to edit before it goes to the note queue (AskCardSheet, and a line of How it went's AskLine). */
export function ChatWord({ picked, onAdd, onCancel }: {
  picked: { word: string; meaning: string };
  /** The caller closes its sheet, since what says it was added can't open over one. */
  onAdd: (word: string, meaning: string) => void;
  onCancel: () => void;
}) {
  const c = useTheme();
  const [word, setWord] = useState(picked.word);
  const [meaning, setMeaning] = useState(picked.meaning);
  return (
    <>
      <Field label="Word" value={word} onChangeText={setWord} />
      <Field label="Meaning" value={meaning} onChangeText={setMeaning} />
      <View style={{ flexDirection: 'row', gap: space.m }}>
        <Button label="Cancel" variant="secondary" onPress={onCancel} style={{ flex: 1 }} />
        <Button label="Add" onPress={() => { haptic.select(); onAdd(word.trim(), meaning.trim()); }} style={{ flex: 1 }} disabled={!word.trim() || !meaning.trim()} accessibilityLabel="Add this word to the deck" />
      </View>
      <Text style={{ ...type.footnote, color: c.textSecondary }}>
        The word goes to your note queue. Claude writes the example sentence there, and you approve the note before it becomes a card.
      </Text>
    </>
  );
}
