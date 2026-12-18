import { Stack, useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ScrollView } from 'react-native';
import type { SFSymbol } from 'expo-symbols';
import { DECK_OPTIONS_LIST, SETTINGS_PAGES, searchSettings, type SettingsEntry, type SettingsPageId } from '../core/settingsPages';
import type { BackupStatus } from '../db/backup';
import type { Repo } from '../db/repo';
import { useFontSettings } from './AppFont';
import { fontOption } from '../core/fonts';
import { Group, Help, NavRow, Screen, SECTION_GAP } from './kit';
import { space, useTheme, readable } from './theme';

/** Each page's row shows its tab's own symbol (src/app/(tabs)/_layout.tsx), so the list reads like the tab bar. */
const PAGE_ICONS: Record<SettingsPageId, SFSymbol> = {
  today: 'sun.max.fill',
  decks: 'rectangle.stack.fill',
  read: 'book.fill',
  lessons: 'headphones',
  practice: 'dice.fill',
};

/**
 * Every setting, from one place, each row with an icon and a value where it has one. The screens that
 * aren't about one page (Anki, Backup, WaniKani), then one row per page (the same page the gear in
 * that tab's header opens), then each deck's options (a list of decks, the same options as a deck's own
 * menu opens), then what applies everywhere (font, voices, speaking). Typing in the search bar lists the settings that match, each
 * opening the screen or page it's on (`src/core/settingsPages.ts`) scrolled to its row.
 */
export function Settings({ repo, backup, wanikaniOn, onAnki, onBackup, onWaniKani, onVoices, onSpeaking, onFont, onPage, onOpen }: {
  repo: Repo;
  /** When the last backup was made (`backupStatus`). */
  backup?: BackupStatus;
  /** Whether WaniKani has a token. */
  wanikaniOn: boolean;
  onWaniKani: () => void;
  onAnki: () => void;
  onBackup: () => void;
  onVoices: () => void;
  onSpeaking: () => void;
  onFont: () => void;
  /** Opens one page's settings, scrolled to `setting` (a `SettingsEntry.id`) when given. */
  onPage: (page: string, setting?: string) => void;
  /** Opens a screen by its route. */
  onOpen: (route: string) => void;
}) {
  const c = useTheme();
  const [speaking, setSpeaking] = useState<boolean>();
  const [query, setQuery] = useState('');
  const { settings: fontSettings, font: shownFont } = useFontSettings();
  // Read each time Settings shows: it's changed on the screen over this one.
  useFocusEffect(useCallback(() => {
    repo.answerBySpeaking().then(setSpeaking).catch(() => undefined);
  }, [repo]));

  const pageColors: Record<SettingsPageId, string> = { today: c.orange, decks: c.indigo, read: c.easy, lessons: c.rose, practice: c.teal };
  const found = searchSettings(query);
  // The setting's id goes along, so the screen it's on scrolls to its row (`useSettingFocus`).
  const open = (e: SettingsEntry) => (e.route ? onOpen(`${e.route}?setting=${e.id}`) : onPage(e.page, e.id));
  const pageTitle = (e: SettingsEntry) => (e.page === 'settings' ? 'Settings' : e.page === 'deck' ? 'Deck options' : SETTINGS_PAGES.find((p) => p.id === e.page)?.title);

  return (
    <Screen title="Settings">
      <Stack.SearchBar placeholder="Search settings" autoCapitalize="none" onChangeText={(e) => setQuery(e.nativeEvent.text)} />
      <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingBottom: space.xl, gap: SECTION_GAP }}>
        {query.trim() ? (
          found.length ? (
            <Group>
              {found.map((e, i) => <NavRow key={e.id} first={i === 0} label={e.label} detail={pageTitle(e)} onPress={() => open(e)} />)}
            </Group>
          ) : <Help>No setting matches "{query.trim()}".</Help>
        ) : (
          <>
            {/* Tile colors are picked so white reads on them in light and dark, and none is a rating color that would read as a warning. */}
            <Group>
              <NavRow first icon={{ name: 'arrow.triangle.2.circlepath', color: c.easy }} label="Anki" onPress={onAnki} />
              <NavRow icon={{ name: 'externaldrive.fill', color: c.teal }} label="Backup" value={backup?.value} onPress={onBackup} />
              <NavRow icon={{ name: 'character.ja', color: c.violet }} label="WaniKani" value={wanikaniOn ? 'On' : 'Off'} onPress={onWaniKani} />
            </Group>
            <Group>
              {SETTINGS_PAGES.map((p, i) => (
                <NavRow key={p.id} first={i === 0} icon={{ name: PAGE_ICONS[p.id], color: pageColors[p.id] }} label={p.title} onPress={() => onPage(p.id)} />
              ))}
            </Group>
            <Group>
              <NavRow first icon={{ name: 'slider.horizontal.3', color: c.indigo }} label="Deck options" onPress={() => onOpen(DECK_OPTIONS_LIST)} />
            </Group>
            <Group>
              <NavRow first icon={{ name: 'textformat', color: c.violet }} label="Font" value={fontSettings.random ? 'Random' : fontOption(shownFont).label} onPress={onFont} />
              <NavRow icon={{ name: 'speaker.wave.2.fill', color: c.orange }} label="Voices" onPress={onVoices} />
              <NavRow icon={{ name: 'mic.fill', color: c.rose }} label="Speaking" value={speaking === undefined ? undefined : speaking ? 'On' : 'Off'} onPress={onSpeaking} />
            </Group>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
