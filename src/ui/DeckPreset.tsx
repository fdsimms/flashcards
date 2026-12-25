import { useFocusEffect } from 'expo-router';
import React, { useCallback, useRef } from 'react';
import { View } from 'react-native';
import { groupSummary, PRESET_GROUPS, type PresetGroup } from '../core/presetMore';
import { presetShareLine } from '../core/presetNames';
import { deckShortName } from './deckShortName';
import { ownValuesNote } from '../core/presetOptions';
import type { AnkiLink } from '../db/ankiLink';
import type { Repo } from '../db/repo';
import { Form, Unread } from './Ghost';
import { Group, Help, Loading, NavRow, Screen, Section, SECTION_GAP, Text } from './kit';
import { SheetScroll } from './SheetScroll';
import { space, type, usePaper } from './theme';
import { SAMPLE_PRESET, usePresetView } from './usePresetView';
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
  const c = usePaper();
  const { preset: read, loadError, retry, reload } = usePresetView(repo, deck, undo.version);
  // Back from Presets or a group's page, it's read again: the deck may use another preset now.
  const shown = useRef(false);
  useFocusEffect(useCallback(() => {
    if (shown.current) reload().catch(() => undefined);
    shown.current = true;
  }, [reload]));

  const preset = read ?? SAMPLE_PRESET;
  return (
    <Screen title="Anki options">
      {!read && loadError ? <Loading error={loadError} onRetry={retry} /> : (
        <SheetScroll gap={SECTION_GAP}>
        <Form loading={!read} gap={SECTION_GAP}>
          <Section title={deckShortName(deck)} footer={<Unread><Help>{presetShareLine(preset.decks.length)}</Help></Unread>}>
            <Group>
              <NavRow first label="Preset" detail={preset.presetName} onPress={onPresets} />
            </Group>
          </Section>
          <Section title="Options" footer={read && preset.decks.length > 1 ? <Help>{`"This deck only" changes ${deckShortName(deck)} alone.`}</Help> : undefined}>
            <Group>
              {PRESET_GROUPS.map((g, i) => (
                <NavRow key={g.id} first={i === 0} label={g.title} detail={groupSummary(g.id, preset)} onPress={() => onOpen(g.id)} />
              ))}
            </Group>
          </Section>
          <Section unread title={preset.decks.length === 1 ? 'Applies to 1 deck' : `Applies to ${preset.decks.length} decks`}>
            <Unread>
            <View style={{ gap: space.m }}>
              {preset.decks.map((d) => {
                const note = ownValuesNote(d.own);
                return (
                  <View key={d.name} style={{ gap: space.xs }}>
                    <Text style={{ ...type.subhead, color: c.text }}>{d.name}</Text>
                    {note ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{note}</Text> : null}
                  </View>
                );
              })}
            </View>
            </Unread>
          </Section>
        </Form>
        </SheetScroll>
      )}
    </Screen>
  );
}
