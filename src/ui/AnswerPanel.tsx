import { View } from 'react-native';
import type { TypedComparison } from '../core/typedCompare';
import { furiganaRuns, markRuns } from '../core/furigana';
import { Text } from './kit';
import { Ruby } from './Ruby';
import { radius, smooth, space, type, useTheme } from './theme';
import { Parts, useComparisonStyle } from './TypedDiff';

/**
 * A missed typed answer on a drill's card: what was typed steps back, and the answer has a green panel of its own, the
 * letters that differ marked in each. The owner's choice (1 January 2027, from a mock), over labels with a green answer
 * and the answer above what was typed; it replaced two labeled lines in every drill (26 December 2026).
 */
export function AnswerPanel({ comparison, speech, reading }: { comparison: TypedComparison; speech?: string; /** How the answer is read, in kana: set over its kanji. */ reading?: string }) {
  const c = useTheme();
  const base = useComparisonStyle(comparison, 'title', speech);
  const large = { ...base, ...type.largeTitle, textAlign: 'center' as const, color: c.text };
  const word = comparison.expected.map((p) => p.text).join('');
  return (
    <View style={{ alignSelf: 'stretch', alignItems: 'center', gap: space.s }}>
      {comparison.typed.length && !comparison.exact ? <Parts parts={comparison.typed} typed lang={speech} style={{ ...base, ...type.body, textAlign: 'center', color: c.textSecondary }} /> : null}
      <View style={{ alignSelf: 'stretch', alignItems: 'center', gap: space.xs, padding: space.l, borderRadius: radius.l, ...smooth, borderWidth: 1.5, backgroundColor: c.cards?.rightFace ?? c.goodFill, borderColor: c.cards?.rightEdge ?? c.goodInk }}>
        <Text style={{ ...type.overline, color: c.goodInk }}>Answer</Text>
        {reading && reading !== word
          ? <Ruby runs={markRuns(furiganaRuns(word, reading), comparison.expected)} style={{ ...large, lineHeight: undefined }} markStyle={{ color: c.goodInk, backgroundColor: c.goodFill }} rubyColor={c.textSecondary} center />
          : <Parts parts={comparison.expected} typed={false} lang={speech} style={large} />}
      </View>
    </View>
  );
}
