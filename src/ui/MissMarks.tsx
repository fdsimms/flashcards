import React from 'react';
import { View } from 'react-native';
import { showActionSheet } from './actionSheet';
import type { MissReason } from '../core/misses';
import { haptic } from './haptics';
import { Icon, Tappable, Text } from './kit';
import { FOOTER_BUTTON_HEIGHT } from './ReviewFooter';
import { hairline, radius, smooth, space, type, useTheme } from './theme';

/** The chevron's tap area, and (with the divider) how far the words are pushed right to center on the whole button. */
const CHEVRON_WIDTH = 44;

/**
 * Review's Again button for a card that has reasons to choose from (src/core/misses.ts): a plain
 * tap is a plain Again, and the chevron, or pressing and holding the button, asks what went wrong
 * and answers Again with that reason. The reason never changes the rating.
 */
export function AgainSplit({ interval, reasons, suggested, onAnswer }: {
  /** When the card is next due after Again, as the other buttons show it. */
  interval: string | undefined;
  reasons: MissReason[];
  /** Again is the rating that fits (a typed answer was wrong): outlined, as the other buttons outline theirs. */
  suggested?: boolean;
  /** Answers Again; `miss` is the reason's key, absent for a plain Again. */
  onAnswer: (miss?: string) => void;
}) {
  const c = useTheme();
  const choose = () => {
    haptic.tap();
    const options = [...reasons.map((r) => r.label), 'Cancel'];
    showActionSheet(
      { title: 'Again', message: 'What went wrong?', options, cancelButtonIndex: options.length - 1 },
      (i) => { if (i < reasons.length) onAnswer(reasons[i].key); },
    );
  };
  return (
    <View style={{ flex: 1, flexDirection: 'row', minHeight: FOOTER_BUTTON_HEIGHT, borderRadius: radius.m + 2, ...smooth, overflow: 'hidden', backgroundColor: c.again, borderWidth: 3, borderColor: suggested ? c.text : 'transparent' }}>
      <Tappable
        onPress={() => onAnswer()}
        onLongPress={choose}
        accessibilityRole="button"
        accessibilityLabel={`Again, next in ${interval ?? ''}${suggested ? ', suggested' : ''}`}
        accessibilityHint="Touch and hold to say what went wrong"
        scaleTo={0.95}
        dimTo={0.85}
        // Left padding the width of the divider and chevron, so the words sit in the middle of the whole button, as on Good.
        style={{ flex: 1, paddingVertical: space.s, paddingLeft: CHEVRON_WIDTH + hairline, alignItems: 'center', justifyContent: 'center', gap: space.xs }}
      >
        {/* The interval sits above the label, as on the other buttons. */}
        <Text style={{ ...type.footnote, color: c.onRating, fontVariant: ['tabular-nums'] }}>{interval}</Text>
        <Text style={{ ...type.headline, color: c.onRating }}>Again</Text>
      </Tappable>
      <View style={{ width: hairline, marginVertical: space.s, backgroundColor: c.onRating, opacity: 0.3 }} />
      <Tappable
        onPress={choose}
        accessibilityRole="button"
        accessibilityLabel="Again, and say what went wrong"
        dimTo={0.85}
        style={{ width: CHEVRON_WIDTH, alignItems: 'center', justifyContent: 'center' }}
      >
        <Icon name="chevron.down" size={16} color={c.onRating} weight="bold" />
      </Tappable>
    </View>
  );
}

/** The line under a card's front when an earlier answer chose a reason: "Last time: tone was wrong". */
export function MissReminder({ text }: { text: string }) {
  const c = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={text}
      style={{
        alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: space.s, ...smooth,
        borderRadius: radius.m, ...smooth, backgroundColor: c.highlight, paddingHorizontal: space.m, paddingVertical: space.s,
      }}
    >
      <Icon name="exclamationmark.circle.fill" size={16} color={c.warning} />
      <Text style={{ ...type.callout, color: c.warning, fontWeight: '600' }}>{text}</Text>
    </View>
  );
}
