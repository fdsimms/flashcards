import { useRouter } from 'expo-router';
import React from 'react';
import { PARADIGM_TITLES, type ParadigmKind } from '../core/paradigm';
import { LANGUAGES } from '../reader/languages';
import { haptic } from './haptics';
import { Icon, Tappable, Text } from './kit';
import { space, type, useTheme } from './theme';

/** The Grammar box's last row, opening the word's whole table (the `word-table` sheet). Nothing in a language Franki has no names for. */
export function TableRow({ kind, noteId, speechLang }: { kind: ParadigmKind; noteId: string; speechLang: string | undefined }) {
  const c = useTheme();
  const router = useRouter();
  const language = speechLang?.split('-')[0];
  if (!language || !(language in LANGUAGES)) return null;
  return (
    <Tappable
      onPress={() => { haptic.tap(); router.push({ pathname: '/word-table', params: { noteId, language } }); }}
      accessibilityRole="button"
      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.s, paddingVertical: space.xs }}
    >
      <Text style={{ ...type.headline, color: c.accentInk }}>{PARADIGM_TITLES[kind]}</Text>
      <Icon name="chevron.right" size={14} color={c.accentInk} />
    </Tappable>
  );
}
