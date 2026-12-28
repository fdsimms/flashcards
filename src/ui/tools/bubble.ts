import { hairline, radius, smooth, space, type Colors } from '../theme';

/** A line of a conversation on its page: theirs at the left with an edge, the owner's at the right in gold, each with its corner by its speaker squared off. */
export const theirBubble = (c: Colors) => ({
  alignSelf: 'flex-start', maxWidth: '88%', backgroundColor: c.surface, borderWidth: hairline, borderColor: c.cards?.edge ?? c.border,
  borderRadius: radius.l, borderBottomLeftRadius: radius.s / 2, ...smooth, padding: space.m, gap: space.xs,
} as const);

export const myBubble = (c: Colors) => ({
  alignSelf: 'flex-end', maxWidth: '88%', backgroundColor: c.accentFill,
  borderRadius: radius.l, borderBottomRightRadius: radius.s / 2, ...smooth, padding: space.m, gap: space.xs,
} as const);

/** Where the owner's message will go: theirs in outline, to tap and answer. */
export const emptyBubble = (c: Colors) => ({
  ...myBubble(c), width: '78%', backgroundColor: 'transparent', borderWidth: 2, borderStyle: 'dashed', borderColor: c.accent, padding: space.l, alignItems: 'center',
} as const);
