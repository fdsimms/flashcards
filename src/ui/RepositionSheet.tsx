import React, { useState } from 'react';
import { Modal, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { repositionProblem } from '../core/browseActions';
import { Button, Group, Help, SheetHeader, SwitchRow, Text } from './kit';
import { NumberRow } from './SettingRows';
import { space, type, useTheme } from './theme';

/**
 * Review's Reposition, Anki's for one new card: its place among the new cards, and whether the
 * cards already at that place and after it move along. `onMove` is given what was chosen; the
 * caller writes it (and puts it on Undo), and the sheet closes.
 */
export function RepositionSheet({ position, visible = true, onDismiss, onMove, onClose }: {
  /** Where the card is now, when it has a place. */
  position: number | undefined;
  visible?: boolean;
  onDismiss?: () => void;
  onMove: (start: number, shift: boolean) => void;
  onClose: () => void;
}) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('1');
  const [shift, setShift] = useState(false);
  const [error, setError] = useState<string>();
  const move = () => {
    const p = repositionProblem(text, '1');
    if (p) { setError(p); return; }
    onMove(Number(text.trim()), shift);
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
          <Text style={{ ...type.headline, color: c.text }}>Reposition</Text>
        </SheetHeader>
        <Group>
          <NumberRow
            first
            label="Position"
            value={text}
            onChangeText={(t) => { setText(t); setError(undefined); }}
            hint="Its place among the new cards. 1 studies it next."
            error={error}
          />
          <SwitchRow label="Move the cards after it along" value={shift} onValueChange={setShift} />
        </Group>
        {position !== undefined ? <View style={{ paddingHorizontal: space.l }}><Help>{`Now at position ${position}.`}</Help></View> : null}
        <Button label="Reposition" onPress={move} />
      </ScrollView>
    </Modal>
  );
}
