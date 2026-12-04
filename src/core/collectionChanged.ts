/**
 * Counts each time a sync rewrote Franki's cards from the collection (another device's answers, an
 * edit made in Anki), for a screen that holds cards it loaded earlier. Review reads them once and
 * answers from that copy: without this it went on scheduling from the state before the sync, wrote
 * that over the newer card and logged a second review of a card already answered elsewhere.
 * One for the app, like `reviewWrites`. Pure, so it's tested.
 */
export function changeCounter() {
  let count = 0;
  const listeners = new Set<() => void>();
  return {
    get: (): number => count,
    bump(): void {
      count++;
      listeners.forEach((l) => l());
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

export const collectionChanged = changeCounter();

/** What a sync did, for whether the deck list is counted again after it (`recountAfterSync`). */
export interface SyncDone {
  /** The server sent changes, and Franki's cards were rewritten from them (`collectionChanged` moved). */
  received: boolean;
  /** For the sync on leaving a review: when the review closed (`Date.now()`). */
  recountUnlessSince?: number;
}

/**
 * Whether the deck list is counted again after a sync, given when its latest count began reading
 * (`Date.now()`, after Review's writes). With nothing received the cards are as they were, so a count
 * begun since the review closed still holds: the deck list counts on coming back into view, and
 * counting again once the sync ended doubled that work just as the next deck was tapped. Any other sync
 * (at launch, on coming back to the app, where a new study day may have begun) is always followed by one.
 */
export function recountAfterSync(done: SyncDone, countedFrom: number | undefined): boolean {
  if (done.received || done.recountUnlessSince === undefined || countedFrom === undefined) return true;
  return countedFrom < done.recountUnlessSince;
}
