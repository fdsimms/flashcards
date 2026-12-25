import { useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { saveCollectionPrefsRecorded } from '../anki/optionsUndo';
import { prefsOf, type CollectionPrefs } from '../core/collectionPrefs';
import { DEFAULT_COLLECTION_SETTINGS } from '../core/config';
import { failureText } from '../core/failure';
import { useApp } from './AppContext';
import { Group, NavRow, SwitchRow } from './kit';
import { SettingAnchor } from './settingFocus';

/**
 * Settings, Decks and cards: what Review shows while studying, kept in the Anki collection as Anki keeps
 * them (`estTimes`, `dueCounts`, `flagLabels`), so Anki and AnkiMobile follow after a sync. Each change
 * joins the app's Undo (useUndo.ts).
 */
export function StudyScreenRows({ onOpen }: { onOpen: (route: string) => void }) {
  const { repo, undo } = useApp();
  const [prefs, setPrefs] = useState<CollectionPrefs>();
  // Read each time the page shows: Flag names are changed on a screen over this one.
  useFocusEffect(useCallback(() => {
    repo.collectionSettings().then((cs) => setPrefs(prefsOf(cs))).catch(() => setPrefs((p) => p ?? prefsOf(DEFAULT_COLLECTION_SETTINGS)));
  }, [repo, undo.version]));

  // Saved first, then shown, so the screen never shows a setting that isn't stored.
  const save = async (change: Partial<CollectionPrefs>) => {
    try {
      const { result, change: recorded } = await saveCollectionPrefsRecorded(repo, change);
      undo.record(recorded);
      setPrefs(prefsOf(result));
    } catch (e) {
      Alert.alert("Couldn't save this setting", failureText(e, { next: 'Try again.' }));
    }
  };
  const renamed = prefs ? Object.keys(prefs.flagLabels).length : 0;
  return (
    <Group>
      <SettingAnchor id="showIntervals" row>
        <SwitchRow
          first
          label="Show intervals on answer buttons"
          hint="When the card comes back for each, e.g. 10m or 4d."
          value={prefs?.showIntervals}
          onValueChange={(on) => void save({ showIntervals: on })}
        />
      </SettingAnchor>
      <SettingAnchor id="showRemaining" row>
        <SwitchRow
          label="Show remaining card count"
          hint="The due, again and new counts above the card."
          value={prefs?.showRemaining}
          onValueChange={(on) => void save({ showRemaining: on })}
        />
      </SettingAnchor>
      <NavRow
        label="Flag names"
        loading={!prefs}
        value={renamed ? `${renamed} renamed` : undefined}
        onPress={() => onOpen('/flag-names')}
      />
    </Group>
  );
}
