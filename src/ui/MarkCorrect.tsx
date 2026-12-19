import React from 'react';
import { View } from 'react-native';
import { Button } from './kit';
import { Status } from './tools/ToolScreen';
import { haptic } from './haptics';
import { space } from './theme';

/**
 * The learner's own override on a typed answer the check called wrong or almost, as WaniKani's "Mark as correct":
 * the button marks it, and the same place takes it back. Only the learner's tap does this; nothing here grades.
 */
export function MarkCorrect({ marked, onMark, saysMarked = true }: { marked: boolean; onMark: (correct: boolean) => void; /** Off where the screen's own result line already says it. */ saysMarked?: boolean }) {
  return (
    <View style={{ gap: space.xs, alignItems: 'flex-start' }}>
      {marked && saysMarked ? <Status tone="good">Marked correct</Status> : null}
      <Button
        label={marked ? 'Undo' : 'Mark correct'}
        variant="tinted"
        size="small"
        onPress={() => { haptic.select(); onMark(!marked); }}
      />
    </View>
  );
}
