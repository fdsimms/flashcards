import React from 'react';
import { View } from 'react-native';
import type { Picture } from '../core/noteIcon';
import { htmlToLine, htmlToText } from '../core/html';
import { numberedSenses } from '../core/senseMarks';
import { Text, TextButton } from './kit';
import { NoteIcon } from './NoteIcon';
import { PicturedSenses } from './SenseMarks';
import { hairline, radius, smooth, space, type, useTheme } from './theme';

/**
 * A note's picture at the top of the note editor, large, with its word and meaning under it: whether it's exactly the
 * thing is for the owner to say before it's saved, and a drawing may be one Claude made (the owner's pick, 31 December
 * 2026, over the picture with no words, and over its old place near the end of the form).
 */
export function NotePicture({ pictures, word, meaning, check, onRemove }: { pictures: Picture[]; word: string; meaning: string; /** Something to check about it before saving. */ check?: string; onRemove: () => void }) {
  const c = useTheme();
  const said = { word: htmlToLine(word), meaning: htmlToLine(meaning) };
  // A picture for each numbered meaning is shown over it, as the card will.
  const senses = numberedSenses(htmlToText(meaning));
  const captioned = pictures.length > 1 && pictures.length === senses.length;
  return (
    <View style={{ alignItems: 'center', gap: space.m, padding: space.l, borderRadius: radius.xl, ...smooth, borderWidth: hairline, borderColor: c.cards?.edge ?? c.border, backgroundColor: c.surface }}>
      {captioned ? null : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.m }}>
          {pictures.map((picture, k) => <NoteIcon key={k} picture={picture} size={pictures.length > 1 ? 'several' : 'check'} label="The note's picture" />)}
        </View>
      )}
      <View style={{ gap: 2 }}>
        {said.word ? <Text style={{ ...type.title, color: c.text, textAlign: 'center' }}>{said.word}</Text> : null}
        {captioned ? null : said.meaning ? <Text style={{ ...type.body, color: c.textSecondary, textAlign: 'center' }}>{said.meaning}</Text> : null}
      </View>
      {captioned ? <PicturedSenses senses={senses} pictures={pictures} /> : null}
      {check ? <Text style={{ ...type.footnote, color: c.warningInk, textAlign: 'center' }}>{check}</Text> : null}
      <TextButton label={pictures.length > 1 ? 'Remove pictures' : 'Remove picture'} onPress={onRemove} />
    </View>
  );
}
