import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { groupSummary, PRESET_GROUPS, type PresetGroup } from '../core/presetMore';
import { ownValuesNote, presetIntro } from '../core/presetOptions';
import type { AnkiLink } from '../db/ankiLink';
import type { Repo } from '../db/repo';
import { Card, Group, Help, Loading, NavRow, Screen, Section, SECTION_GAP } from './kit';
import { readable, space, type, useTheme } from './theme';
import { usePresetView } from './usePresetView';
import type { UndoState } from './useUndo';

/**
 * Anki options (from Deck options): the Anki preset a deck uses, as a list of Anki's groups of deck
 * options in Anki's order, each with a line saying what it's set to (`groupSummary`), and each opening
 * a page of its own with its own Save (DeckPresetGroup.tsx). A preset is shared, so the list ends with
 * every deck it applies to and what any of them keeps for itself.
 */
export function DeckPreset({ repo, undo, deck, onOpen }: {
  repo: Repo & AnkiLink;
  /** The app's Undo (useUndo.ts): the list reads the preset again when a change is undone. */
  undo: UndoState;
  deck: string;
  onOpen: (group: PresetGroup) => void;
}) {
  const c = useTheme();
  const { preset, loadError, retry } = usePresetView(repo, deck, undo.version);

  return (
    <Screen title="Anki options">
      {!preset ? <Loading error={loadError} onRetry={retry} /> : (
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingBottom: space.l, gap: SECTION_GAP }}>
          <Help>{presetIntro(preset.presetName)}</Help>
          <Group>
            {PRESET_GROUPS.map((g, i) => (
              <NavRow key={g.id} first={i === 0} label={g.title} detail={groupSummary(g.id, preset)} onPress={() => onOpen(g.id)} />
            ))}
          </Group>
          <Section title={preset.decks.length === 1 ? 'Applies to 1 deck' : `Applies to ${preset.decks.length} decks`} footer={<Help>This deck only is the one group that changes {deck} alone.</Help>}>
            <Card>
              {preset.decks.map((d) => {
                const note = ownValuesNote(d.own);
                return (
                  <View key={d.name} style={{ gap: space.xs }}>
                    <Text style={{ ...type.subhead, color: c.text }}>{d.name}</Text>
                    {note ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{note}</Text> : null}
                  </View>
                );
              })}
            </Card>
          </Section>
        </ScrollView>
      )}
    </Screen>
  );
}
