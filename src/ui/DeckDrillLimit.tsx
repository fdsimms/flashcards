import React, { useEffect, useState } from 'react';
import { drillsPerDay } from '../core/drillLimit';
import { NEW_WHILE_MAINTAINING } from '../core/maintaining';
import { LIMIT_MAX, wholeNumber } from '../core/presetOptions';
import type { DeckParams, DeckSettings } from '../core/types';
import { Group } from './kit';
import { NumberRow } from './SettingRows';

/** Deck options' New drill cards a day (`drillsPerDay`), typed and saved when the field is left. Emptied, it goes back to Franki's own number for the deck. */
export function DeckDrillLimit({ deck, all, params, onChange, maintaining }: {
  deck: string;
  /** Every deck's settings, this deck's as it is now. */
  all: Map<string, DeckSettings>;
  params: Map<string, DeckParams>;
  onChange: (patch: DeckSettings) => void;
  maintaining: boolean;
}) {
  const value = drillsPerDay(deck, all, params);
  const [text, setText] = useState(String(value));
  const [error, setError] = useState<string>();
  useEffect(() => { setText(String(value)); setError(undefined); }, [value]);
  const save = () => {
    const n = text.trim() ? wholeNumber(text, 0, LIMIT_MAX) : undefined;
    if (typeof n === 'string') return setError(n);
    if (n !== value) onChange({ drillsPerDay: n });
    setText(String(n ?? value));
  };
  return (
    <Group>
      <NumberRow
        first
        label="New drill cards a day"
        value={text}
        onChangeText={(t) => { setText(t); setError(undefined); }}
        onEndEditing={save}
        error={error}
        hint={maintaining ? NEW_WHILE_MAINTAINING : 'A drill card asks you to say a few answers aloud, so it takes longer than a word card.'}
      />
    </Group>
  );
}
