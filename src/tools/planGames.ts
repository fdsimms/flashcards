// The Situations games in Today's plan (plan.ts): the ones with a picture, Which one did you say?, the bar and the stalls. They take a
// turn of Speak between a scene and Just talk, and any of them can be picked in a swap. Which one comes up goes round the
// list, past any played lately, so one skipped makes way for the next as one played does. Pure, so it's tested.
import type { Language } from '../reader/api';
import { FRIENDS } from '../reader/justTalk';
import { FRIEND_GAMES, gameAbout, gameTitle, type Game, type TutorGame } from '../reader/picture/games';
import { STALL_IDS } from '../reader/picture/stalls';
import { pairsAbout, PAIRS_TITLE } from '../reader/picture/tonePairs';

/** A game, or the tone pairs, which are a round of single words rather than a conversation. */
export type PlanGame = Exclude<Game, TutorGame> | 'pairs';
/** In the order Situations lists them. */
const ORDER: readonly PlanGame[] = [...FRIEND_GAMES, 'pairs', 'meet', ...STALL_IDS];

/** A Speak item's `ref` when it's a game, and what one played is recorded under. */
export type GameRef = `game:${PlanGame}`;
export const gameRef = (game: PlanGame): GameRef => `game:${game}`;
/** The game an item's `ref` names, or undefined for any other ref. */
export const parseGameRef = (ref: string | undefined): PlanGame | undefined => ORDER.find((g) => gameRef(g) === ref);

/** A game on offer. `lately`: played so recently that another comes up first. */
export interface GameOffer { id: PlanGame; title: string; about: string; lately?: true }

/** How long after one is played it isn't the day's own pick. */
const LATELY_MS = 14 * 24 * 60 * 60 * 1000;

/** The games in `language`, with when each was last played from the plan's record (`PlanState.done`). `pairs`: the phone can play the tone pairs in it. */
export function planGames(language: Language, done: Readonly<Record<string, number>>, pairs: boolean, now: Date): GameOffer[] {
  return ORDER.filter((id) => id !== 'pairs' || pairs).map((id) => ({
    id,
    ...(id === 'pairs' ? { title: PAIRS_TITLE, about: pairsAbout(FRIENDS[language].name) } : { title: gameTitle(id, language), about: gameAbout(id, language) }),
    ...(now.getTime() - (done[`${gameRef(id)}|${language}`] ?? -Infinity) < LATELY_MS ? { lately: true as const } : {}),
  }));
}

/** The one to play the `turn`th time a game's turn comes: the next round the list not played lately, or just the next when all have been. */
export function nextGame(games: readonly GameOffer[], turn: number): GameOffer | undefined {
  const from = games.map((_, i) => games[(turn + i) % games.length]!);
  return from.find((g) => !g.lately) ?? from[0];
}
