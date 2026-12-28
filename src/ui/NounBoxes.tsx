import React, { useRef } from 'react';
import { View, type TextInputInstance, type TextInputProps } from 'react-native';
import { boxValues, joinBoxes } from '../core/nounAnswer';
import { Text, TextInput } from './kit';
import { space, type, useTheme } from './theme';

/**
 * Type it's boxes for a noun with forms to type (`nounBoxes`): the word, then each form, each under its name. Return
 * goes on to the next box, keeping the keyboard up, and checks from the last. In a file of its own so Review only places it.
 */
export function NounBoxes({ labels, typed, onChange, onDone, autoFocus, input }: {
  labels: string[];
  /** What the boxes hold, as one string (`joinBoxes`). */
  typed: string;
  onChange: (typed: string) => void;
  onDone: () => void;
  autoFocus: boolean;
  /** What every box takes, the same as Review's one box: its keyboard and its look. */
  input: TextInputProps & { keyboardLanguage?: string };
}) {
  const c = useTheme();
  const boxes = useRef<(TextInputInstance | null)[]>([]);
  const values = boxValues(typed, labels.length);
  return (
    <View style={{ gap: space.s }}>
      {labels.map((label, i) => {
        const last = i === labels.length - 1;
        return (
          <View key={label} style={{ gap: space.xs }}>
            <Text style={{ ...type.footnote, color: c.textSecondary }}>{label}</Text>
            <TextInput
              {...input}
              ref={(box) => { boxes.current[i] = box; }}
              value={values[i]}
              onChangeText={(t) => onChange(joinBoxes(values.map((v, j) => (j === i ? t : v))))}
              onSubmitEditing={last ? onDone : () => boxes.current[i + 1]?.focus()}
              submitBehavior={last ? 'blurAndSubmit' : 'submit'}
              returnKeyType={last ? 'done' : 'next'}
              autoFocus={autoFocus && i === 0}
              accessibilityLabel={label}
            />
          </View>
        );
      })}
    </View>
  );
}
