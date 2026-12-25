import React, { useState } from 'react';
import { Alert } from 'react-native';
import { LIMIT_CHOICES, limitLabel, spentLabel } from '../../reader/autoPrepare';
import { failureText } from '../../core/failure';
import { useApp } from '../AppContext';
import { Help, Section, Segments, Text } from '../kit';
import { SettingAnchor } from '../settingFocus';
import { type, useTheme } from '../theme';
import { autoPrepare, useAutoPrepare } from './autoPrepareStore';

/**
 * The month's limit on preparing automatically and what's spent of it (docs/read-and-listen/
 * architecture.md, "Preparing automatically"), on the Downloads screen. Nothing while Read & Listen
 * is off or its server hasn't answered: the limit is the server's.
 */
export function AutoPrepareLimit() {
  const c = useTheme();
  const api = useApp().reader.serverApi;
  const state = useAutoPrepare(api);
  // The limit just picked, shown at once while the server saves it; it goes back if that fails.
  const [saving, setSaving] = useState<number | null>(null);
  if (!api || !state) return null;

  const choose = async (usd: number) => {
    if (saving !== null || usd === state.limit_usd) return;
    setSaving(usd);
    try {
      await autoPrepare.setLimit(api, usd);
    } catch (e) {
      Alert.alert("Couldn't change the limit", failureText(e, { next: 'Try again.' }));
    } finally {
      setSaving(null);
    }
  };

  return (
    <SettingAnchor id="autoPrepareLimit">
      <Section
        title="Preparing automatically"
        footer={<Help>Shows and channels set to prepare new episodes stop when the limit is reached. You can still prepare one yourself.</Help>}
      >
        <Text style={{ ...type.headline, color: c.text }}>{spentLabel(state.spent_usd, new Date())}</Text>
        <Segments<number>
          options={LIMIT_CHOICES.map((value) => ({ value, label: limitLabel(value) }))}
          value={saving ?? state.limit_usd}
          onChange={(usd) => void choose(usd)}
        />
      </Section>
    </SettingAnchor>
  );
}
