import { View } from 'react-native';
import type { TenseComparison } from '../tools/tenseCards';
import { AnswerWord } from './AnswerWord';
import { TypedDiff } from './TypedDiff';
import { space } from './theme';

/**
 * A missed typed form: what was typed over the answer, each under its own label, the letters that differ marked. The owner's
 * choice (26 December 2026, from a mock), over the answer large on top and over a red row and a green row.
 */
export function AnswerCompare({ compared: { comparison, under, reading }, speech }: { compared: TenseComparison; speech?: string }) {
  return (
    <View style={{ gap: space.xs }}>
      <TypedDiff comparison={comparison} showExpected typedLabel="You typed" expectedLabel="Answer" showLine={false} lang={speech} reading={under ? undefined : reading} />
      {under ? <AnswerWord word={under} reading={reading} speech={speech} /> : null}
    </View>
  );
}
