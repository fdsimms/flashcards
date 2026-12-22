/** Replay audio on a template card (Review, CardWebView): the request, tied to the page it was asked on. Pure, so it's tested. */

/** The latest press of Replay audio: `key` counts them, `page` is the showing's side it was pressed on, and `first` what plays before the side's own sounds. */
export interface ReplayRequest {
  key: number;
  page?: string;
  first: string[];
}

export const NO_REPLAY: ReplayRequest = { key: 0, first: [] };

/** One side of one showing of a card (`turn` counts the answers given, so a card shown again is another page). */
export const replayPage = (cardId: string, turn: number, side: 'front' | 'back'): string => `${cardId}:${turn}:${side}`;

export const askReplay = (before: ReplayRequest, page: string, first: string[]): ReplayRequest => ({ key: before.key + 1, page, first });

/**
 * What a page is told of the request: nothing unless it was asked there. A page takes a new `key` as a press, so the
 * next card's, loaded ahead, would play on its own as it came up if it were given the last card's.
 */
export const replayFor = (request: ReplayRequest, page: string): ReplayRequest | undefined => (request.page === page ? request : undefined);
