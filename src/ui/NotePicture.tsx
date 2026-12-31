import React from 'react';
import { View } from 'react-native';
import type { Picture } from '../core/noteIcon';
import { htmlToLine } from '../core/html';
import { Text, TextButton } from './kit';
import { NoteIcon } from './NoteIcon';
import { hairline, radius, smooth, space, type, useTheme } from './theme';

/**
 * A note's picture at the top of the note editor, large, with its word and meaning under it: whether it's exactly the
 * thing is for the owner to say before it's saved, and a drawing may be one Claude made (the owner's pick, 31 December
 * 2026, over the picture with no words, and over its old place near the end of the form).
 */
export function NotePicture({ picture, word, meaning, check, onRemove }: { picture: Picture; word: string; meaning: string; /** Something to check about it before saving. */ check?: string; onRemove: () => void }) {
  const c = useTheme();
  const said = { word: htmlToLine(word), meaning: htmlToLine(meaning) };
  return (
    <View style={{ alignItems: 'center', gap: space.m, padding: space.l, borderRadius: radius.xl, ...smooth, borderWidth: hairline, borderColor: c.cards?.edge ?? c.border, backgroundColor: c.surface }}>
      <NoteIcon picture={picture} size="check" label="The note's picture" />
      <View style={{ gap: 2 }}>
        {said.word ? <Text style={{ ...type.title, color: c.text, textAlign: 'center' }}>{said.word}</Text> : null}
        {said.meaning ? <Text style={{ ...type.body, color: c.textSecondary, textAlign: 'center' }}>{said.meaning}</Text> : null}
      </View>
      {check ? <Text style={{ ...type.footnote, color: c.warningInk, textAlign: 'center' }}>{check}</Text> : null}
      <TextButton label="Remove picture" onPress={onRemove} />
    </View>
  );
}
