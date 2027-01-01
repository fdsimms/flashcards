import React, { useState } from 'react';
import { View } from 'react-native';
import { footerGap, space, useTheme } from './theme';

/** The height of a rating button, and of Show answer, Check and Type it, so flipping a card doesn't change the footer's height. */
export const FOOTER_BUTTON_HEIGHT = 60;
// A rating button's interval, gap and label are 44 tall plus its 3px borders, so it takes no vertical padding of its own: padding put it at 66 and the footer grew once the first answer was shown.

/** The Last answer line's height, and of what takes its place (AskLine, and the pills for the parts of a long answer). */
export const LINE_HEIGHT = 44;

/** `Screen`'s `footerStyle` for this footer: the cards lying under the top one already set it apart from the buttons. */
export const REVIEW_FOOTER_STYLE = { paddingTop: space.xs } as const;

/**
 * The review screen's footer, kept one height. Show answer, the rating buttons, a typed-answer box and
 * the Last answer line are all different heights, and the card above takes whatever's left, so its
 * bottom edge (and the gap to the buttons) moved at each answer and each new card. The footer reserves
 * room for the tallest state, and a taller one seen (larger text, the typing field) raises that
 * for that kind of card for the rest of the session. `kind` names the kind of card (a typed answer, a skill
 * drill, an ordinary card): each keeps its own tallest, so one typed card doesn't leave a gap under every
 * ordinary card after it. Hearing sounds and Listening have one for each number of answers to pick from, and other
 * drills one for each kind of question: shared, a three-word question left an empty row under every two-word one, and
 * that card too short for its play button. Content sits at the bottom, so the buttons stay where they are.
 * What the footer holds is one small row over one row of buttons, on both sides of every card, and that's all it reserves: a second small row
 * was empty on most cards. So something new here takes a place in one of the two rows, as the pills do (useCardJump.tsx), not a row of its own.
 * `compact` (a field is being typed in with the keyboard up) drops the reserved height and doesn't count towards the tallest, so the card keeps the room.
 * `passing` (the box Type it opened, or why nothing was heard) can make the footer taller while it's there, without counting towards the tallest.
 */
export function ReviewFooter({ children, compact = false, passing = false, kind = 'plain' }: { children: React.ReactNode; compact?: boolean; passing?: boolean; kind?: string }) {
  const [tallestByKind, setTallestByKind] = useState<Record<string, number>>({});
  const tallest = tallestByKind[kind] ?? 0;
  const gap = footerGap(useTheme());
  // The Last answer line and a footer button: the tallest the footer is in an ordinary session.
  const base = LINE_HEIGHT + gap + FOOTER_BUTTON_HEIGHT;
  return (
    <View
      onLayout={(e) => {
        const h = Math.ceil(e.nativeEvent.layout.height);
        if (!compact && !passing) setTallestByKind((all) => ((all[kind] ?? 0) >= h ? all : { ...all, [kind]: h }));
      }}
      style={{ minHeight: compact ? 0 : Math.max(base, tallest), justifyContent: 'flex-end', gap }}
    >
      {children}
    </View>
  );
}
