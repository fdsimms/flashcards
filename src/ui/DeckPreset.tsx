import { useFocusEffect } from 'expo-router';
import React, { useCallback, useRef } from 'react';
import { ScrollView, View } from 'react-native';
import { groupSummary, PRESET_GROUPS, type PresetGroup } from '../core/presetMore';
import { presetShareLine } from '../core/presetNames';
import { ownValuesNote } from '../core/presetOptions';
import type { AnkiLink } from '../db/ankiLink';
import type { Repo } from '../db/repo';
import { Card, Group, Help, Loading, NavRow, Screen, Section, SECTION_GAP, Text } from './kit';
import { readable, space, type, useTheme } from './theme';
import { usePresetView } from './usePresetView';
import type { UndoState } from './useUndo';

/**
 * Anki options (from Deck options): the Anki preset a deck uses (its row opens the Presets page,
 * DeckPresets.tsx, to choose or manage presets), then Anki's groups of deck options in Anki's order,
 * each with a line saying what it's set to (`groupSummary`), and each opening a page of its own with
 * its own Save (DeckPresetGroup.tsx). A preset is shared, so the list ends with
 * every deck it applies to and what any of them keeps for itself.
 */
export function DeckPreset({ repo, undo, deck, onOpen, onPresets }: {
  repo: Repo & AnkiLink;
  /** The app's Undo (useUndo.ts): the list reads the preset again when a change is undone. */
  undo: UndoState;
  deck: string;
  onOpen: (group: PresetGroup) => void;
  onPresets: () => void;
}) {
  const c = useTheme();
  const { preset, loadError, retry, reload } = usePresetView(repo, deck, undo.version);
  // Back from Presets or a group's page, it's read again: the deck may use another preset now.
  const shown = useRef(false);
  useFocusEffect(useCallback(() => {
    if (shown.current) reload().catch(() => undefined);
    shown.current = true;
  }, [reload]));

  return (
    <Screen title="Anki options">
      {!preset ? <Loading error={loadError} onRetry={retry} /> : (
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingBottom: space.l, gap: SECTION_GAP }}>
          <Section title={deck} footer={<Help>{presetShareLine(preset.decks.length)}</Help>}>
            <Group>
              <NavRow first label="Preset" detail={preset.presetName} onPress={onPresets} />
            </Group>
          </Section>
          <Section title="Options" footer={<Help>{preset.decks.length <= 1 ? 'These options change only this deck.' : `These options change all ${preset.decks.length} decks. This deck only changes just ${deck}.`}</Help>}>
            <Group>
              {PRESET_GROUPS.map((g, i) => (
                <NavRow key={g.id} first={i === 0} label={g.title} detail={groupSummary(g.id, preset)} onPress={() => onOpen(g.id)} />
              ))}
            </Group>
          </Section>
          <Section title={preset.decks.length === 1 ? 'Applies to 1 deck' : `Applies to ${preset.decks.length} decks`}>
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
