import React from 'react';
import { ScrollView } from 'react-native';
import type { GlossLanguage } from '../../reader/api';
import { flaggedName } from '../../reader/languages';
import type { ListenChip } from '../../reader/listenLanguages';
import { Chip } from '../kit';
import { space } from '../theme';

/**
 * The language chips under Listen's Videos and Podcasts pages: All, then each language something is
 * followed in. They narrow what both pages list (src/reader/listenLanguages.ts), and nothing shows
 * with one language, since there is nothing to choose between.
 */
export function ListenLanguageChips({ languages, chip, onPick }: { languages: readonly GlossLanguage[]; chip: ListenChip; onPick: (chip: ListenChip) => void }) {
  if (languages.length < 2) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.s, paddingHorizontal: space.l }} accessibilityLabel="Language">
      <Chip label="All" selected={chip === 'all'} onPress={() => onPick('all')} accessibilityLabel="All languages" />
      {languages.map((l) => <Chip key={l} label={flaggedName(l)} selected={chip === l} onPress={() => onPick(l)} />)}
    </ScrollView>
  );
}
