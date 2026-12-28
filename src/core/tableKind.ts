/** What kind of task the card on screen is, when it isn't a word review: its table's color (ReviewTable.tsx). */
export type TableKind = 'preview' | 'practice' | 'new';

/**
 * The table's color says the kind of task, as the card's own color says its language (the owner's choice, 28 December
 * 2026). A card that's more than one kind gets the first of: an answer that won't count, a skill card, a new card.
 * None is the usual table.
 */
export function tableKind(card: { preview: boolean; skill: boolean; fresh: boolean }): TableKind | undefined {
  if (card.preview) return 'preview';
  if (card.skill) return 'practice';
  return card.fresh ? 'new' : undefined;
}
