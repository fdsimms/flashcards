import { View } from 'react-native';
import { recallVsExpected, type AnswerRecord } from '../core/session';
import { hairline, radius, smooth, space, type, useTheme } from './theme';
import { Text } from './kit';

const percent = (share: number) => `${Math.round(share * 100)}%`;

/**
 * Under the session's tiles: the share of reviews recalled next to what FSRS predicted for those same
 * reviews. Nothing when there are too few of them for the gap to mean anything (`recallVsExpected`).
 */
export function RecallVsExpectedCard({ history }: { history: AnswerRecord[] }) {
  const c = useTheme();
  const result = recallVsExpected(history);
  if (!result) return null;
  const figure = (value: string, label: string, color: string) => (
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={{ ...type.title, color, fontVariant: ['tabular-nums'] }}>{value}</Text>
      <Text style={{ ...type.subhead, color: c.textSecondary }}>{label}</Text>
    </View>
  );
  return (
    <View
      accessible
      accessibilityLabel={`Recall on ${result.reviews} reviews: you recalled ${percent(result.recalled)}, expected ${percent(result.expected)}`}
      style={{ alignSelf: 'stretch', marginTop: space.s, padding: space.l, gap: space.s, borderRadius: radius.l, ...smooth, backgroundColor: c.surface, borderWidth: hairline, borderColor: c.border }}
    >
      <Text style={{ ...type.overline, color: c.textSecondary }}>Recall on reviews</Text>
      <View style={{ flexDirection: 'row' }}>
        {figure(percent(result.recalled), 'You recalled', c.text)}
        {figure(percent(result.expected), 'Expected', c.textSecondary)}
      </View>
    </View>
  );
}
