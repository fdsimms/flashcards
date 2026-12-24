import { View } from 'react-native';
import { cardStateOf, FLAG_NAMES, type CardState } from '../core/cardState';
import { formattedRuns } from '../core/formatting';
import { SectionTitle, Text, TextButton } from './kit';
import { space, type, useTheme } from './theme';

export type CardRow = import('../core/types').Card;

/**
 * The note's cards that are suspended, buried or flagged (set while studying, or in Anki), each
 * with the button that undoes it. Shows nothing when none is.
 */
export function CardStates({ cards, nameOf, dayStartsAtHour, flagLabels, onChange }: {
  cards: CardRow[]; nameOf: (kind: string) => string; dayStartsAtHour: number; flagLabels: Record<string, string> | undefined;
  onChange: (card: CardRow, change: (s: CardState) => CardState) => Promise<void>;
}) {
  const c = useTheme();
  const now = new Date();
  const marked = cards.map((card) => ({ card, s: cardStateOf(card, now, dayStartsAtHour) })).filter(({ s }) => s.suspended || s.buried || s.flag);
  if (!marked.length) return null;
  return (
    <View style={{ gap: space.m }}>
      <SectionTitle>Cards</SectionTitle>
      {marked.map(({ card, s }) => (
        <View key={card.id} style={{ gap: space.s }}>
          <Text style={{ ...type.body, color: c.text }}>
            {nameOf(card.kind)}: {[s.suspended && 'suspended', s.buried && 'buried until tomorrow', s.flag && `flagged ${flagLabels?.[String(s.flag)] ?? FLAG_NAMES[s.flag].toLowerCase()}`].filter(Boolean).join(', ')}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
            {s.suspended ? <TextButton label="Unsuspend" onPress={() => onChange(card, (x) => ({ ...x, suspended: false }))} /> : null}
            {s.buried ? <TextButton label="Unbury" onPress={() => onChange(card, (x) => ({ ...x, buried: false }))} /> : null}
            {s.flag ? <TextButton label="Remove flag" onPress={() => onChange(card, (x) => ({ ...x, flag: 0 }))} /> : null}
          </View>
        </View>
      ))}
    </View>
  );
}

/** How a field with formatting will read on the card. */
export function Preview({ text }: { text: string }) {
  const c = useTheme();
  return (
    <Text accessibilityLabel="Shows as" style={{ ...type.subhead, color: c.textSecondary }}>
      {formattedRuns(text).map((r, i) => (
        <Text key={i} style={{ fontWeight: r.bold ? '700' : undefined, fontStyle: r.italic ? 'italic' : undefined, textDecorationLine: r.underline ? 'underline' : undefined }}>
          {r.text}
        </Text>
      ))}
    </Text>
  );
}
