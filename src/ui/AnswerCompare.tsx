import { View } from 'react-native';
import { isKana } from '../core/kana';
import type { TenseComparison } from '../tools/tenseCards';
import { Text } from './kit';
import { TypedDiff } from './TypedDiff';
import { space, type, useTheme } from './theme';

/**
 * A missed typed form: what was typed over the answer, each under its own label, the letters that differ marked. The owner's
 * choice (26 December 2026, from a mock), over the answer large on top and over a red row and a green row.
 */
export function AnswerCompare({ compared: { comparison, under }, speech }: { compared: TenseComparison; speech?: string }) {
  const c = useTheme();
  return (
    <View style={{ gap: space.xs }}>
      <TypedDiff comparison={comparison} showExpected typedLabel="You typed" expectedLabel="Answer" showLine={false} lang={speech} />
      {under ? <Text selectable accessibilityLanguage={isKana(under) ? 'ja-JP' : speech} style={{ ...type.body, color: c.textBody }}>{under}</Text> : null}
    </View>
  );
}
