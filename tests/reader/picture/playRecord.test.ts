import { describe, expect, it } from 'vitest';
import type { SituationFeedback, SituationTurn } from '../../../src/reader/api';
import { withMarked } from '../../../src/reader/picture/play';
import { dueAt, dueSaid, playDone, playsIn, PLAYS_KEPT, readPlays, WENT, wentIn, withPlayed, withPlayRight, type PlayDone } from '../../../src/reader/picture/playRecord';
import { pier } from '../../support/places';

const at = (day: number, hour = 12) => new Date(2027, 0, day, hour).getTime();
const one = (more: Partial<PlayDone> = {}): PlayDone => ({ language: 'th', place: 'a ferry', title: 'At the ferry pier', at: at(2), goals: 3, done: 3, lines: 5, right: 5, helped: 0, streak: 1, before: 0, ...more });
const days = (p: PlayDone) => Math.round((dueAt(p) - p.at) / 86_400_000);
const feedback = (right: number, wrong = 0) => ({ lines: [...Array(right).fill({ verdict: 'right' }), ...Array(wrong).fill({ verdict: 'wrong' })] }) as SituationFeedback;
const chat = { language: 'th' as const, lines: [{ speaker: 'them' as const, turn: {} as SituationTurn }, { speaker: 'you' as const, text: 'x' }, { speaker: 'them' as const, turn: { played: { goals: [1, 2, 3], at: 0, help: 0, tries: 0 } } as unknown as SituationTurn }] };

describe('how one went', () => {
  it('goes by the goals, the lines and the help', () => {
    expect([wentIn(one()), wentIn(one({ right: 3 })), wentIn(one({ done: 2 })), wentIn(one({ helped: 1 }))]).toEqual(['own', 'nearly', 'nearly', 'nearly']);
    expect([wentIn(one({ done: 1 })), wentIn(one({ right: 1 })), wentIn(one({ helped: 2 })), wentIn(one({ lines: 0, right: 0 }))]).toEqual(['help', 'help', 'help', 'help']);
    expect(WENT[wentIn(one())]).toBe('On your own');
  });

  it('brings it back sooner after help, and later each time it goes well', () => {
    expect([days(one({ done: 0 })), days(one({ right: 3 })), days(one()), days(one({ streak: 2 })), days(one({ streak: 9 }))]).toEqual([1, 4, 9, 21, 45]);
  });
});

describe('the record', () => {
  it('has each place once, with how often in a row it went well', () => {
    const first = withPlayed([], chat, pier(), feedback(4), at(2)), again = withPlayed(first, chat, { ...pier(), place: ' A Ferry' }, feedback(4), at(12));
    expect([first[0]!.streak, again.length, again[0]!.streak]).toEqual([1, 1, 2]);
    expect(withPlayed(again, chat, pier(), feedback(1, 3), at(30))[0]!.streak).toBe(0);
  });

  it('counts one gone on with, or corrected since, once', () => {
    const first = withPlayed([], chat, pier(), feedback(4), at(2)), later = withPlayed(first, chat, pier(), feedback(4), at(2, 13), at(2));
    expect([later.length, later[0]!.streak, later[0]!.at]).toEqual([1, 1, at(2, 13)]);
    const marked = withMarked(chat, pier(), 2);
    expect(withPlayed(later, chat, marked, feedback(4), at(2, 13), at(2, 13))[0]).toMatchObject({ done: 2, streak: 0 });
    // Nor does doing it again right away count twice.
    expect(withPlayed(first, chat, pier(), feedback(4), at(2, 14))[0]!.streak).toBe(1);
    expect(withPlayRight([one({ right: 1, streak: 0 }), one({ at: 5 })], at(2), feedback(5)).map((p) => [p.right, p.streak])).toEqual([[5, 1], [5, 1]]);
    // Put right and then back, it's as it was. One played again since isn't touched.
    const well = [one({ at: at(2), streak: 3, before: 2 })], off = withPlayed(well, chat, marked, feedback(4), at(2), at(2));
    expect([off[0]!.streak, withPlayed(off, chat, pier(), feedback(4), at(2), at(2))[0]!.streak]).toEqual([0, 3]);
    expect(withPlayed([one({ at: at(9) })], chat, marked, feedback(4), at(2), at(2))).toEqual([one({ at: at(9) })]);
    expect(playDone(chat, marked, feedback(4), at(2)).done).toBe(2);
  });

  it('keeps so many, and lists a language with the one due soonest first', () => {
    const many = Array.from({ length: PLAYS_KEPT }, (_, i) => one({ place: `p${i}` }));
    expect(withPlayed(many, chat, pier(), feedback(1), at(3))).toHaveLength(PLAYS_KEPT);
    expect(playsIn([one(), one({ place: 'b', done: 0 }), one({ place: 'c', language: 'es' })], 'th').map((p) => p.place)).toEqual(['b', 'a ferry']);
  });

  it('says when it comes back by the study day', () => {
    const said = (p: PlayDone, now: number) => dueSaid(p, new Date(now), 4);
    expect([said(one({ done: 0 }), at(2, 23)), said(one({ done: 0 }), at(3, 2)), said(one({ done: 0 }), at(3)), said(one({ done: 0 }), at(9))]).toEqual(['Tomorrow', 'Tomorrow', 'Today', 'Today']);
    expect([said(one({ right: 3 }), at(2)), said(one(), at(2)), said(one({ streak: 2 }), at(2)), said(one({ streak: 3 }), at(2))]).toEqual(['Wednesday', 'In 9 days', 'In 3 weeks', 'In 6 weeks']);
  });

  it('is read back without what cannot be read', () => {
    expect(readPlays(JSON.parse(JSON.stringify([one(), { place: 'x' }, null])))).toEqual([one()]);
    expect(readPlays({})).toEqual([]);
  });
});
