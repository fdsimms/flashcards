import React from 'react';
import { View } from 'react-native';
import { thaiVerticalRoom } from '../../core/script';
import { AnswerChoice, answerStateOf, useChoiceGap } from '../AnswerChoice';
import { radius, type, useLook, useTheme } from '../theme';

/**
 * A few buttons to pick one answer from (a syllable's tone, a letter's class or sound, a vowel's length):
 * once one is picked they lock, the right one marked and a wrong pick marked too. `picked.choice`
 * is null when the answer was shown without picking.
 */
export function OptionChoices<T extends string>({ options, right, picked, onChoose, columns, glyph = false }: {
  /** `dot` is a small colored dot before the label (a class's color). */
  options: { value: T; label: string; dot?: string }[];
  right: T;
  picked: { choice: T | null } | null;
  onChoose: (value: T) => void;
  /** Two to a row, whatever their width; else as many as fit. */
  columns?: 2;
  /** The labels are single Thai letters, drawn large. */
  glyph?: boolean;
}) {
  const gap = useChoiceGap();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
      {options.map(({ value, label, dot }) => (
        <AnswerChoice
          key={value}
          layout="grid"
          state={answerStateOf(!!picked, value === right, picked?.choice === value)}
          onPress={() => onChoose(value)}
          label={label}
          labelStyle={glyph ? { fontSize: 36, lineHeight: 52, ...thaiVerticalRoom(36) } : type.headline}
          lead={dot ? <Dot color={dot} /> : undefined}
          style={{ flexGrow: 1, flexBasis: columns === 2 ? '40%' : 90 }}
        />
      ))}
    </View>
  );
}

/** White once its choice is filled green or red, where its own color could be lost. */
function Dot({ color }: { color: string }) {
  const c = useTheme();
  const marked = useLook() === 'marked';
  return <View style={{ width: 10, height: 10, borderRadius: radius.pill, backgroundColor: marked ? c.text : color }} />;
}
