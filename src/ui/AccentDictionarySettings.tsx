import React, { useState } from 'react';
import { Alert } from 'react-native';
import { ACCENT_CREDIT, ACCENT_DICTIONARY } from '../core/accentDictionary';
import { failureText } from '../core/failure';
import { sizeText } from '../core/fontDownloads';
import { downloadAccentDictionary, hasAccentDictionary, removeAccentDictionary } from './accentDictionaryFile';
import { haptic } from './haptics';
import { Button, ErrorNote, Group, Help, Section, Text, ValueRow } from './kit';
import { SettingAnchor } from './settingFocus';
import { type, useTheme } from './theme';

/**
 * Settings, Speaking's Japanese accent dictionary (src/core/accentDictionary.ts): downloaded with a tap,
 * as a Japanese font is, and removed the same way. With it, a Japanese card's reading, a tapped word in the
 * reader and the pitch accent check show the word's accent.
 */
export function AccentDictionarySettings() {
  const c = useTheme();
  const [has, setHas] = useState(hasAccentDictionary);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const download = async () => {
    if (progress !== null) return;
    haptic.tap();
    setError(null);
    setProgress(0);
    try {
      await downloadAccentDictionary(setProgress);
      setHas(true);
      haptic.success();
    } catch (e) {
      setError(failureText(e, { what: "Couldn't download the accent dictionary.", next: 'Try again.' }));
    } finally {
      setProgress(null);
    }
  };

  const remove = () => {
    Alert.alert('Remove the accent dictionary?', `This frees ${sizeText(ACCENT_DICTIONARY.bytes)}. Accents stop showing until you download it again.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => { removeAccentDictionary(); setHas(false); } },
    ]);
  };

  return (
    <SettingAnchor id="accentDictionary">
    <Section
      title="Japanese accents"
      footer={(
        <Help>
          {`Shows a Japanese word's pitch accent with its reading on a card, on a word you tap in Read & Listen, and in the pitch accent check: a line over each high mora, and ꜜ where it drops. About 124,000 words, downloaded from jsDelivr once and kept on this iPhone, so it works offline. ${ACCENT_CREDIT}`}
        </Help>
      )}
    >
      <Group>
        <ValueRow first label="Accent dictionary">
          {has ? (
            <Button size="small" variant="secondary" label="Remove" onPress={remove} />
          ) : progress !== null ? (
            <Text style={{ ...type.subhead, color: c.textSecondary, fontVariant: ['tabular-nums'] }}>{`${Math.round(progress * 100)}%`}</Text>
          ) : (
            <Button size="small" variant="secondary" label={`Download · ${sizeText(ACCENT_DICTIONARY.bytes)}`} onPress={() => void download()} />
          )}
        </ValueRow>
      </Group>
      {error ? <ErrorNote message={error} /> : null}
    </Section>
    </SettingAnchor>
  );
}
