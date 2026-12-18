import React, { useState } from 'react';
import { Modal, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DUE_DATE_CHOICES, DUE_DATE_REFUSED, dueDateDays, dueDateHint, parseDueDate, type DueDateSpec } from '../core/reschedule';
import { Button, Chip, Group, Help, SheetHeader, Text } from './kit';
import { NumberRow } from './SettingRows';
import { space, type, useTheme } from './theme';

const dayText = (d: Date) => d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

/**
 * Set due date, in Review (the card on screen) and Browse (the cards picked): the usual choices as
 * buttons, the days typed in a row under them (a range too, as Anki takes it, `parseDueDate`), and
 * the day that comes to before it's set. `onSet` is given what was chosen; the caller writes it and
 * says when it can't, and the sheet closes.
 */
export function DueDateSheet({ several, now, dayStartsAtHour, visible = true, onDismiss, onSet, onClose }: {
  /** Browse's several cards: a range picks a day for each. */
  several: boolean;
  now: Date;
  dayStartsAtHour: number;
  /** False while the sheet is on its way out (src/core/sheetQueue.ts). */
  visible?: boolean;
  onDismiss?: () => void;
  onSet: (spec: DueDateSpec) => void;
  onClose: () => void;
}) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();
  const spec = parseDueDate(text);
  const days = spec ? dueDateDays(spec, now, dayStartsAtHour) : undefined;
  const when = !spec || !days ? undefined
    : spec.max === 0 ? 'Due today.'
    : spec.min === spec.max ? `Due ${dayText(days.from)}.`
    : `Due on a day from ${dayText(days.from)} to ${dayText(days.to)}.`;
  const set = () => {
    if (!spec) { setError(DUE_DATE_REFUSED); return; }
    onSet(spec);
    onClose();
  };
  return (
    <Modal visible={visible} onDismiss={onDismiss} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose} backdropColor={c.surface}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        style={{ flex: 1, backgroundColor: c.surface }}
        contentContainerStyle={{ paddingHorizontal: space.l, paddingTop: space.xl, paddingBottom: Math.max(insets.bottom, space.l), gap: space.m }}
      >
        <SheetHeader onClose={onClose}>
          <Text style={{ ...type.headline, color: c.text }}>{several ? 'Set due date for these cards' : 'Set due date'}</Text>
        </SheetHeader>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
          {DUE_DATE_CHOICES.map((d) => (
            <Chip key={d.days} label={d.label} selected={text.trim() === String(d.days)} onPress={() => { setText(String(d.days)); setError(undefined); }} />
          ))}
        </View>
        <Group>
          <NumberRow
            first
            label="Days from today"
            value={text}
            onChangeText={(t) => { setText(t); setError(undefined); }}
            keyboard="numbers-and-punctuation"
            hint={dueDateHint(several)}
            error={error}
          />
        </Group>
        {when ? <View style={{ paddingHorizontal: space.l }}><Help>{when}</Help></View> : null}
        <Button label="Set due date" onPress={set} disabled={!text.trim()} />
      </ScrollView>
    </Modal>
  );
}
