import { router, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { useApp } from '../ui/AppContext';
import { DeckPreset } from '../ui/DeckPreset';
import { OnTable } from '../ui/look';

export default function DeckPresetRoute() {
  const { repo, undo } = useApp();
  const { deck } = useLocalSearchParams<{ deck: string }>();
  return (
    <OnTable>
      <DeckPreset
        repo={repo}
        undo={undo}
        deck={deck}
        onOpen={(group) => router.push({ pathname: '/deck-preset-group', params: { deck, group } })}
        onPresets={() => router.push({ pathname: '/deck-presets', params: { deck } })}
      />
    </OnTable>
  );
}
