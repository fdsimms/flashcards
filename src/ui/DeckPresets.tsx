import { Stack } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { choosePresetRecorded, newPresetRecorded, renamePresetRecorded, useForSubdecksRecorded } from '../anki/optionsUndo';
import type { RecordedChange } from '../anki/changeUndo';
import { DEFAULT_PRESET_ID } from '../anki/presetEdits';
import {
  countChooseReschedule, countNewReschedule, countRemoveReschedule, countSubdecksReschedule, loadPresets, removePreset, type PresetsView,
} from '../anki/presetsService';
import { refreshFromKeptCollection } from '../anki/transfer';
import { failureText } from '../core/failure';
import { ghostWords, nothing } from '../core/ghost';
import { deckCount, moveRescheduleQuestion, removeQuestion } from '../core/presetNames';
import type { AnkiLink } from '../db/ankiLink';
import type { Repo } from '../db/repo';
import { Form, Unread } from './Ghost';
import { CheckRow, Group, Help, Loading, Screen, Section, SECTION_GAP } from './kit';
import { deckShortName } from './deckShortName';
import { SheetScroll } from './SheetScroll';
import type { UndoState } from './useUndo';

/**
 * Anki options' Presets page (src/anki/presetsService.ts): every preset with how many decks use it, the
 * deck's checked. Tapping another moves the deck to it; the ⋯ menu has Anki's New preset, Clone, Rename,
 * Use for subdecks ("Save to all subdecks") and Remove. A change that works cards' memory states out again
 * asks first whether to reschedule them (`moveRescheduleQuestion`). Every action but Remove joins Undo;
 * Remove changes the collection's schema, so it says first what that costs (`removeQuestion`).
 */
export function DeckPresets({ repo, undo, deck }: { repo: Repo & AnkiLink; undo: UndoState; deck: string }) {
  const [view, setView] = useState<PresetsView>();
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [subdecks, setSubdecks] = useState(0);
  const busy = useRef(false);
  const current = useRef(deck);
  current.current = deck;

  const load = useCallback(async () => {
    const [v, params] = await Promise.all([loadPresets(repo, deck), repo.listDeckParams()]);
    // The screen can be left or reopened on another deck while the read is out.
    if (current.current !== deck) return;
    setView(v);
    setSubdecks([...params.keys()].filter((name) => name.startsWith(`${deck}::`)).length);
  }, [repo, deck]);
  useEffect(() => {
    setLoadError(null);
    load().catch((e) => setLoadError(failureText(e, { what: "Couldn't load the presets.", next: 'Try again.' })));
  }, [load, attempt, undo.version]);

  const refresh = () => refreshFromKeptCollection(repo);
  const preset = view?.presets.find((p) => p.id === view.current);

  /** Runs an action once at a time, records it for Undo, and reads the presets again. */
  const run = async (failed: string, action: () => Promise<{ change?: RecordedChange } | void>) => {
    if (busy.current) return;
    busy.current = true;
    try {
      const out = await action();
      if (out?.change) undo.record(out.change);
      await load();
    } catch (e) {
      Alert.alert(failed, failureText(e, { next: 'Try again.' }));
    } finally {
      busy.current = false;
    }
  };

  /** Asks whether to reschedule when `count` cards would be, then runs `go` with the answer. */
  const thenReschedule = (count: number, go: (reschedule: boolean) => void) => {
    if (count === 0) { go(false); return; }
    const q = moveRescheduleQuestion(count);
    Alert.alert(q.title, q.message, [
      { text: 'Reschedule', isPreferred: true, onPress: () => go(true) },
      { text: 'Keep dates', onPress: () => go(false) },
      { text: 'Cancel', style: 'cancel' },
    ], { cancelable: false });
  };

  const counted = async (failed: string, count: () => Promise<number>, go: (reschedule: boolean) => void) => {
    try {
      thenReschedule(await count(), go);
    } catch (e) {
      Alert.alert(failed, failureText(e, { next: 'Try again.' }));
    }
  };

  const choose = (id: number, name: string) => {
    if (!view || id === view.current || busy.current) return;
    const failed = "Couldn't change the preset";
    void counted(failed, () => countChooseReschedule(repo, deck, id), (reschedule) => {
      void run(failed, () => choosePresetRecorded(repo, deck, id, name, { reschedule, refresh }));
    });
  };

  const make = (cloneOf: number | null) => {
    if (!preset) return;
    const failed = "Couldn't make the preset";
    Alert.prompt(cloneOf === null ? 'New preset' : 'Clone preset', `${deckShortName(deck)} will use it.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Make',
        isPreferred: true,
        onPress: (name?: string) => {
          void counted(failed, () => countNewReschedule(repo, deck, cloneOf), (reschedule) => {
            void run(failed, () => newPresetRecorded(repo, deck, name ?? '', cloneOf, { reschedule, refresh }));
          });
        },
      },
    ], 'plain-text', cloneOf === null ? '' : `${preset.name} copy`);
  };

  const rename = () => {
    if (!preset) return;
    Alert.prompt('Rename preset', undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Rename', isPreferred: true, onPress: (name?: string) => { void run("Couldn't rename the preset", () => renamePresetRecorded(repo, preset.id, name ?? '', refresh)); } },
    ], 'plain-text', preset.name);
  };

  const forSubdecks = () => {
    if (!preset) return;
    const failed = "Couldn't change the subdecks";
    Alert.alert(`Use "${preset.name}" for ${deckShortName(deck)}'s subdecks?`, `${subdecks === 1 ? 'Its subdeck takes' : `Its ${subdecks} subdecks take`} this preset, and ${deckShortName(deck)}'s own limits and retention from "This deck only", as Anki's "Save to all subdecks" does.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Use for subdecks',
        onPress: () => {
          void counted(failed, () => countSubdecksReschedule(repo, deck), (reschedule) => {
            void run(failed, () => useForSubdecksRecorded(repo, deck, { reschedule, refresh }));
          });
        },
      },
    ]);
  };

  const remove = () => {
    if (!preset || preset.id === DEFAULT_PRESET_ID) return;
    const failed = "Couldn't remove the preset";
    const q = removeQuestion(preset.name, preset.decks.length);
    Alert.alert(q.title, q.message, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          void counted(failed, () => countRemoveReschedule(repo, preset.id), (reschedule) => {
            void run(failed, () => removePreset(repo, preset.id, { reschedule, refresh }).then(() => undefined));
          });
        },
      },
    ]);
  };

  return (
    <Screen
      title="Presets"
      toolbar={preset ? (
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Menu icon="ellipsis.circle" accessibilityLabel="Preset actions">
            <Stack.Toolbar.MenuAction icon="plus" onPress={() => make(null)}>New preset</Stack.Toolbar.MenuAction>
            <Stack.Toolbar.MenuAction icon="plus.square.on.square" onPress={() => make(preset.id)}>{`Clone "${preset.name}"`}</Stack.Toolbar.MenuAction>
            <Stack.Toolbar.MenuAction icon="pencil" onPress={rename}>{`Rename "${preset.name}"`}</Stack.Toolbar.MenuAction>
            {subdecks > 0 ? <Stack.Toolbar.MenuAction icon="square.stack.3d.down.right" onPress={forSubdecks}>{`Use for ${deckShortName(deck)}'s subdecks`}</Stack.Toolbar.MenuAction> : null}
            {preset.id !== DEFAULT_PRESET_ID ? <Stack.Toolbar.MenuAction icon="trash" destructive onPress={remove}>{`Remove "${preset.name}"`}</Stack.Toolbar.MenuAction> : null}
          </Stack.Toolbar.Menu>
        </Stack.Toolbar>
      ) : loadError ? undefined : (
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Button icon="ellipsis.circle" accessibilityLabel="Preset actions" disabled onPress={nothing} />
        </Stack.Toolbar>
      )}
    >
      {!view && loadError ? <Loading error={loadError} onRetry={() => setAttempt((n) => n + 1)} /> : (
        <SheetScroll gap={SECTION_GAP}>
        <Form loading={!view} gap={SECTION_GAP}>
          <Section footer={<Help>{`${deckShortName(deck)} uses the checked one. Tap another to move it there.`}</Help>}>
            <Group accessibilityRole="radiogroup">
              {view ? view.presets.map((p, i) => (
                <CheckRow key={p.id} first={i === 0} label={p.name} hint={deckCount(p.decks.length)} selected={p.id === view.current} onPress={() => choose(p.id, p.name)} />
              )) : <Unread>{[8, 14, 11].map((n, i) => <CheckRow key={n} first={i === 0} label={ghostWords(n)} hint={deckCount(2)} selected={false} onPress={nothing} />)}</Unread>}
            </Group>
          </Section>
        </Form>
        </SheetScroll>
      )}
    </Screen>
  );
}
