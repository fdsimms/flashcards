// A whole show or playlist at once (docs/read-and-listen/architecture.md, "Playlists"): what each
// listed episode or video says about itself, which can be picked together, and what a batch comes to.
// Nothing in a list is translated until it's asked for, so the price is shown first. Pure, so it's
// tested; nothing here grades a card.

/** Where an item of a list stands: on the shelf and usable, being translated and glossed, or not asked for yet. */
export type ItemState = 'ready' | 'preparing' | 'idle';

export const itemState = (item: { textId?: number | null; preparing?: boolean }): ItemState => (item.textId == null ? 'idle' : item.preparing ? 'preparing' : 'ready');

/** The most items one batch takes, so a whole course isn't started by one tap. */
export const MAX_BATCH = 20;

/** Whether `key` can be added to the picked: not already asked for, and the batch has room. */
export const canPick = (state: ItemState, picked: ReadonlySet<string>, key: string): boolean => state === 'idle' && (picked.has(key) || picked.size < MAX_BATCH);

/** The picked with `key` toggled. */
export function toggled(picked: ReadonlySet<string>, key: string): Set<string> {
  const next = new Set(picked);
  if (!next.delete(key)) next.add(key);
  return next;
}

export type Checked = { key: string; title: string; seconds: number; cost_usd: number; coverage: number };

/** What a batch of checked items comes to: how many, how long, what translating them costs. */
export function batchTotals(items: readonly Pick<Checked, 'seconds' | 'cost_usd'>[]): { count: number; seconds: number; costUsd: number } {
  return { count: items.length, seconds: items.reduce((a, i) => a + i.seconds, 0), costUsd: items.reduce((a, i) => a + i.cost_usd, 0) };
}

/** "36 min" for a total length. */
export const minutesText = (seconds: number): string => `${Math.max(1, Math.round(seconds / 60))} min`;

/** "Prepare 3" / "Prepare 1" for the button that starts a batch. */
export const prepareLabel = (count: number): string => `Prepare ${count}`;

/** The line under a row's title: how long it is, how much is known once it's been checked, and why it can't be picked. */
export function rowDetail(parts: { length?: string | null; known?: string | null; note?: string | null }): string {
  return [parts.length, parts.known, parts.note].filter(Boolean).join(' · ');
}

/** What was left out of a batch, said once: "2 couldn't be checked: …". */
export function skippedNote(skipped: readonly { title: string; why: string }[]): string | null {
  if (!skipped.length) return null;
  const first = skipped[0];
  if (skipped.length === 1) return `${first.title} was left out. ${first.why}`;
  return `${skipped.length} were left out. ${first.title}: ${first.why}`;
}
