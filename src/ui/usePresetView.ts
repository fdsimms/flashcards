import { usePreventRemove } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { loadPreset, type PresetView } from '../anki/presetService';
import { failureText } from '../core/failure';
import type { AnkiLink } from '../db/ankiLink';
import type { Repo } from '../db/repo';

/**
 * A deck's Anki preset as Anki options and its group pages show it (`loadPreset`), read again
 * whenever `version` changes (the app's Undo, useUndo.ts) and by `reload` after a save. A read that
 * lands after the screen moved to another deck is dropped.
 */
export function usePresetView(repo: Repo & AnkiLink, deck: string, version: number) {
  const [preset, setPreset] = useState<PresetView>();
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const current = useRef(deck);
  current.current = deck;

  const reload = useCallback(async () => {
    const v = await loadPreset(repo, deck);
    if (current.current === deck) setPreset(v);
  }, [repo, deck]);

  useEffect(() => {
    setLoadError(null);
    reload().catch((e) => setLoadError(failureText(e, { what: "Couldn't load this deck's Anki options.", next: 'Try again.' })));
  }, [reload, attempt, version]);

  return { preset, loadError, retry: () => setAttempt((n) => n + 1), reload };
}

/** Asks before leaving a page with changes that aren't saved (the app's discard alert). */
export function useConfirmDiscard(active: boolean) {
  usePreventRemove(active, ({ repeat }) => {
    Alert.alert('Discard changes?', "If you leave now, they'll be lost.", [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: repeat },
    ]);
  });
}

/** "Changes apply to 3 decks: A, B and C.", for a preset's page. */
export function appliesTo(decks: { name: string }[]): string {
  const names = decks.map((d) => d.name);
  const list = names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  return `Changes apply to ${names.length === 1 ? '1 deck' : `${names.length} decks`}${names.length ? `: ${list}` : ''}.`;
}
