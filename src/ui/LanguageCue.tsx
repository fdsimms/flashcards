import React from 'react';
import { View } from 'react-native';
import { languageCue } from '../core/languageCue';
import type { CardKind } from '../core/types';
import { Icon, Text } from './kit';
import { radius, space, type, useTheme, type Colors } from './theme';

/** The pill's tint by which way the card asks: gold to recognize the word, violet to produce it, plain to hear it. */
function cueLook(c: Colors, kind: CardKind): { fill: string; ink: string } {
  if (kind === 'reverse') return { fill: c.violetFill, ink: c.violetInk };
  if (kind === 'audio') return { fill: c.fill, ink: c.textSecondary };
  return { fill: c.accentFill, ink: c.accentInk };
}

/**
 * A small pill under a native card's front: "Russian → English" on a card that shows the word,
 * "English → Russian" on one that asks for it, so a word spelled like an English one (у) isn't
 * mistaken for it and the answer's language is clear. Its tint says which way the card asks before
 * it's read (`cueLook`). Nothing when the language isn't known.
 */
export function LanguageCue({ kind, speechLang }: { kind: CardKind; speechLang: string | undefined }) {
  const c = useTheme();
  const cue = languageCue(kind, speechLang);
  if (!cue) return null;
  const look = cueLook(c, kind);
  const text = { ...type.footnote, color: look.ink, fontWeight: '600' } as const;
  return (
    <View accessible accessibilityLabel={`${cue.from} to ${cue.to}`} style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'center', gap: space.xs + 2, backgroundColor: look.fill, borderRadius: radius.pill, paddingHorizontal: space.m, paddingVertical: space.xs }}>
      <Text style={text}>{cue.from}</Text>
      <Icon name="arrow.right" size={11} color={look.ink} weight="semibold" />
      <Text style={text}>{cue.to}</Text>
    </View>
  );
}
