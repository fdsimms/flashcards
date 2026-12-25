import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { useApp } from '../ui/AppContext';
import { DeckPresets } from '../ui/DeckPresets';
import { OnTable } from '../ui/look';

/** Deck options, Anki options, Preset: choose the deck's preset, or make, rename and remove presets. */
export default function DeckPresetsRoute() {
  const { repo, undo } = useApp();
  const { deck } = useLocalSearchParams<{ deck: string }>();
  return <OnTable><DeckPresets repo={repo} undo={undo} deck={deck} /></OnTable>;
}
