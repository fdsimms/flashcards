import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import type { PresetGroup } from '../core/presetMore';
import { useApp } from '../ui/AppContext';
import { DeckPresetGroup } from '../ui/DeckPresetGroup';
import { OnTable } from '../ui/look';

/** One group of a deck's Anki options (Deck options, Anki options, then a group). */
export default function DeckPresetGroupRoute() {
  const { repo, undo } = useApp();
  const { deck, group } = useLocalSearchParams<{ deck: string; group: PresetGroup }>();
  return <OnTable><DeckPresetGroup repo={repo} undo={undo} deck={deck} group={group} /></OnTable>;
}
