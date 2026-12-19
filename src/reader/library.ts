// A whole show or playlist at once (docs/read-and-listen/architecture.md, "Playlists"): what each
// listed episode or video says about itself, and what a batch of them comes to.
// Nothing in a list is translated until it's asked for, so the price is shown first. Pure, so it's
// tested; nothing here grades a card.

/** Where an item of a list stands: on the shelf and usable, being translated and glossed, or not asked for yet. */
export type ItemState = 'ready' | 'preparing' | 'idle';

export const itemState = (item: { textId?: number | null; preparing?: boolean }): ItemState => (item.textId == null ? 'idle' : item.preparing ? 'preparing' : 'ready');

/** The most items one batch takes, so a whole course isn't started by one tap. */
export const MAX_BATCH = 20;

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
  return [parts.length, parts.known, parts.note].filter(Boolean).join('\n');
}

/** What was left out of a batch, said once: "2 couldn't be checked: …". */
export function skippedNote(skipped: readonly { title: string; why: string }[]): string | null {
  if (!skipped.length) return null;
  const first = skipped[0];
  if (skipped.length === 1) return `${first.title} was left out. ${first.why}`;
  return `${skipped.length} were left out. ${first.title}: ${first.why}`;
}

/** "Prepare for $0.42": the button that pays for one video's or episode's text, with what it costs. */
export function prepareForLabel(usd: number): string {
  return usd < 0.005 ? 'Prepare for less than a cent' : 'Prepare for $' + usd.toFixed(2);
}

/** "14 new words" for a checked video or episode: the words in it that aren't studied. */
export function newWordsLine(count: number): string {
  if (count === 0) return 'No new words';
  return `${count} new ${count === 1 ? 'word' : 'words'}`;
}
