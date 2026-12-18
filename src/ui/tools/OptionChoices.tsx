import React from 'react';
import { View } from 'react-native';
import { AnswerChoice, answerStateOf } from '../AnswerChoice';
import { space, type } from '../theme';

/**
 * A few buttons to pick one answer from (a syllable's tone, a letter's class, a vowel's length):
 * once one is picked they lock, the right one marked and a wrong pick marked too. `picked.choice`
 * is null when the answer was shown without picking.
 */
export function OptionChoices<T extends string>({ options, right, picked, onChoose }: {
  /** `dot` is a small colored dot before the label (a class's color). */
  options: { value: T; label: string; dot?: string }[];
  right: T;
  picked: { choice: T | null } | null;
  onChoose: (value: T) => void;
}) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
      {options.map(({ value, label, dot }) => (
        <AnswerChoice
          key={value}
          layout="grid"
          state={answerStateOf(!!picked, value === right, picked?.choice === value)}
          onPress={() => onChoose(value)}
          label={label}
          labelStyle={type.headline}
          lead={dot ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: dot }} /> : undefined}
          style={{ flexGrow: 1, flexBasis: 90 }}
        />
      ))}
    </View>
  );
}
