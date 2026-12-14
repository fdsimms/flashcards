import React, { useState } from 'react';
import { View } from 'react-native';
import { space } from './theme';

/** The height of a rating button, and of Show answer, Check and Type it, so flipping a card doesn't change the footer's height. */
export const FOOTER_BUTTON_HEIGHT = 60;
// A rating button's interval, gap and label are 44 tall plus its 3px borders, so it takes no vertical padding of its own: padding put it at 66 and the footer grew once the first answer was shown.

/** The Last answer line (44) and a footer button: the tallest the footer is in an ordinary session. */
const BASE_HEIGHT = 44 + space.s + FOOTER_BUTTON_HEIGHT;

/**
 * The review screen's footer, kept one height. Show answer, the rating buttons, a typed-answer box and
 * the Last answer line are all different heights, and the card above takes whatever's left, so its
 * bottom edge (and the gap to the buttons) moved at each answer and each new card. The footer reserves
 * room for the tallest state, and a taller one seen (larger text, the typing field) raises that
 * for that kind of card for the rest of the session. `kind` names the kind of card (a typed answer, a skill
 * drill, an ordinary card): each keeps its own tallest, so one typed card doesn't leave a gap under every
 * ordinary card after it. Content sits at the bottom, so the buttons stay where they are.
 * `compact` (a field is being typed in with the keyboard up) drops the reserved height and doesn't count towards the tallest, so the card keeps the room.
 */
export function ReviewFooter({ children, compact = false, kind = 'plain' }: { children: React.ReactNode; compact?: boolean; kind?: string }) {
  const [tallestByKind, setTallestByKind] = useState<Record<string, number>>({});
  const tallest = tallestByKind[kind] ?? 0;
  return (
    <View
      onLayout={(e) => {
        const h = Math.ceil(e.nativeEvent.layout.height);
        if (!compact) setTallestByKind((all) => ((all[kind] ?? 0) >= h ? all : { ...all, [kind]: h }));
      }}
      style={{ minHeight: compact ? 0 : Math.max(BASE_HEIGHT, tallest), justifyContent: 'flex-end', gap: space.s }}
    >
      {children}
    </View>
  );
}
