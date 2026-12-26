import React from 'react';
import { View } from 'react-native';
import { Button } from './kit';
import { haptic } from './haptics';

/**
 * The learner's own override on a typed answer the check called wrong or almost, as WaniKani's "Mark as correct":
 * the button marks it, and the same place takes it back (the screen's result line says it's marked). Only the learner's tap does this; nothing here grades.
 */
export function MarkCorrect({ marked, onMark }: { marked: boolean; onMark: (correct: boolean) => void }) {
  return (
    <View style={{ alignItems: 'flex-start' }}>
      <Button
        label={marked ? 'Undo' : 'Mark correct'}
        variant="tinted"
        size="small"
        onPress={() => { haptic.select(); onMark(!marked); }}
      />
    </View>
  );
}
