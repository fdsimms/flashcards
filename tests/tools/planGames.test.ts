import { describe, expect, it } from 'vitest';
import { gamesIn } from '../../src/reader/picture/games';
import { DEFAULT_PLAN_PREFS, EMPTY_PLAN_STATE, parsePlanState, planDay, recordPlanDone, type PlanOffer } from '../../src/tools/plan';
import { gameRef, nextGame, parseGameRef, planGames } from '../../src/tools/planGames';
import { produceChoices, sameItem } from '../../src/tools/planSwap';

const NOW = new Date(2027, 0, 20, 12);
const daysAgo = (n: number) => new Date(2027, 0, 20 - n, 12).getTime();
const OFFER: PlanOffer = { due: 0, fresh: 0, secondsPerReview: 8, secondsPerNew: 20, speak: true };
const games = (done: Record<string, number> = {}) => planGames('th', done, true, NOW);
/** What the plan brings each of the first `n` days, with speaking the only thing on offer. */
const days = (offer: PlanOffer, n: number) => Array.from({ length: n }, (_, day) => planDay(DEFAULT_PLAN_PREFS, offer, day).at(-1)?.title);

describe("the Situations games in Today's plan", () => {
  it('lists every game, and the tone pairs only where they can be played', () => {
    expect(games().map((g) => g.id)).toEqual(['tell', 'move', 'differ', 'pairs', 'meet', 'noodles', 'clothes', 'fruit']);
    expect(planGames('el', {}, false, NOW).map((g) => g.id)).toEqual(gamesIn('el'));
    expect(planGames('el', {}, false, NOW)[0]).toEqual({ id: 'tell', title: 'Tell Eleni what you see', about: 'You get a picture. Eleni draws it from what you say.' });
  });

  it('gives a game a turn of speaking after the scene, a different one each time', () => {
    const talk = { title: 'Your weekend', detail: 'One-minute talk, day 1 of 3', waiting: false };
    expect(days({ ...OFFER, games: games() }, 6)).toEqual(['Speak: Situations', 'Speak: Tell Mali what you see', 'Speak: Just talk', 'Speak: Situations', 'Speak: Moving day', 'Speak: Just talk']);
    expect(days({ ...OFFER, games: games(), talk }, 6)).toEqual(['Speak: Situations', 'Speak: Tell Mali what you see', 'Speak: Just talk', 'Speak: Your weekend', 'Speak: Situations', 'Speak: Moving day']);
    expect(days({ ...OFFER, games: [] }, 2)).toEqual(['Speak: Situations', 'Speak: Just talk']);
    // Speak turned off leaves them out.
    expect(planDay({ ...DEFAULT_PLAN_PREFS, kinds: { ...DEFAULT_PLAN_PREFS.kinds, speak: false } }, { ...OFFER, games: games() }, 1)).toEqual([]);
  });

  it('passes over one played in the last two weeks, in that language', () => {
    const played = (done: Record<string, number>, turn = 0) => nextGame(games(done), turn)?.id;
    expect(played({ 'game:tell|th': daysAgo(3) })).toBe('move');
    expect(played({ 'game:tell|th': daysAgo(20) })).toBe('tell');
    expect(played({ 'game:tell|el': daysAgo(3) })).toBe('tell');
    expect(played({ 'game:fruit|th': daysAgo(3) }, 7)).toBe('tell');
    // All of them lately: the next in turn all the same.
    expect(played(Object.fromEntries(games().map((g) => [`${gameRef(g.id)}|th`, daysAgo(1)])), 2)).toBe('differ');
    expect(nextGame([], 3)).toBeUndefined();
  });

  it('is recorded as played, and kept with the plan', () => {
    const state = recordPlanDone(EMPTY_PLAN_STATE, gameRef('noodles'), 'th', daysAgo(1));
    const kept = parsePlanState(JSON.stringify({ ...state, saved: { day: '2027-01-20', language: 'th', minutes: 30, items: planDay(DEFAULT_PLAN_PREFS, { ...OFFER, games: games() }, 1) } }));
    expect(games(kept.done).filter((g) => g.lately).map((g) => g.id)).toEqual(['noodles']);
    expect(kept.saved?.items).toEqual([{ kind: 'speak', title: 'Speak: Tell Mali what you see', detail: 'You get a picture. Mali draws it from what you say.', minutes: 8, ref: 'game:tell' }]);
  });

  it('opens the game its item names', () => {
    for (const { id } of games()) expect(parseGameRef(gameRef(id))).toBe(id);
    for (const ref of [undefined, 'talk', 'unit:tell', 'game:', 'game:chess']) expect(parseGameRef(ref)).toBeUndefined();
  });

  it('can be picked in a swap, each as itself', () => {
    const offered = produceChoices({ drills: [], speak: true, games: games() });
    expect(offered.map((o) => [o.item.title, o.item.minutes])).toEqual([
      ['Speak: Situations', 8], ['Speak: Just talk', 8], ['Speak: Tell Mali what you see', 8], ['Speak: Moving day', 8], ['Speak: Spot the difference', 8],
      ['Speak: Which one did you say?', 3], ['Speak: Meet someone at the bar', 12], ['Speak: Street food', 8], ['Speak: Clothes stall', 8], ['Speak: Fruit stall', 8],
    ]);
    expect(offered.filter((o) => sameItem(o.item, offered[2]!.item))).toHaveLength(1);
    expect(produceChoices({ drills: [], games: games() })).toEqual([]);
  });
});
