import { View } from 'react-native';
import type { TenseComparison } from '../tools/tenseCards';
import { AnswerPanel } from './AnswerPanel';
import { AnswerWord } from './AnswerWord';
import { space } from './theme';

/** A missed typed form against its answer (`AnswerPanel`), with the line that goes under the answer. */
export function AnswerCompare({ compared: { comparison, under, reading }, speech }: { compared: TenseComparison; speech?: string }) {
  return (
    <View style={{ gap: space.xs }}>
      <AnswerPanel comparison={comparison} speech={speech} reading={under ? undefined : reading} />
      {under ? <AnswerWord word={under} reading={reading} speech={speech} center /> : null}
    </View>
  );
}
