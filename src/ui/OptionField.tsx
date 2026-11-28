import React from 'react';
import { Text, View } from 'react-native';
import { Field } from './kit';
import { space, type, useTheme } from './theme';

/** A typed option on Anki options' pages: the field, then what's wrong with it, or else its hint. */
export function OptionField({ label, value, onChangeText, error, hint, keyboard = 'number-pad', placeholder, editable = true }: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  error?: string;
  hint?: string;
  keyboard?: 'number-pad' | 'decimal-pad' | 'default';
  placeholder?: string;
  editable?: boolean;
}) {
  const c = useTheme();
  return (
    <View style={{ gap: space.xs }}>
      <Field
        label={label}
        value={value}
        onChangeText={onChangeText}
        keyboardType={keyboard}
        autoCapitalize="none"
        autoCorrect={false}
        placeholder={placeholder}
        returnKeyType="done"
        editable={editable}
        error={!!error}
      />
      {error ? <Text style={{ ...type.subhead, color: c.danger }}>{error}</Text> : hint ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{hint}</Text> : null}
    </View>
  );
}
