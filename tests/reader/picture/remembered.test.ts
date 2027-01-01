import { describe, expect, it } from 'vitest';
import type { SituationTurn } from '../../../src/reader/api';
import { eveningOf, type Introduced, type Met } from '../../../src/reader/picture/meeting';
import { rememberedOf, wentAgain } from '../../../src/reader/picture/remembered';
import type { Fact, Meeting } from '../../../src/reader/picture/strangers';
import type { Chat } from '../../../src/reader/situations';

/** A teacher now, and it's shrimp she can't stand. */
const PLOY: Meeting = {
  game: 'meet', language: 'th', name: 'Ploy', spelled: 'พลอย', gender: 'female', face: 'denim', manner: 'shy', home: 'Chiang Mai', work: 'teacher', loves: 'dogs', hates: 'shrimp', shared: 'loves', drink: 'beer', snacks: [],
  back: { at: 0, times: 1, wait: 0, was: { work: 'nurse' }, heard: [] },
};
const met = (did: Partial<Met>): Chat['lines'][number] => ({ speaker: 'them', turn: { line: 'ค่ะ', english: 'Yes.', words: [], unknown: [], done: false, audio: null, met: { who: 'stranger', told: [], heard: [], introduced: [], mood: 'talking', ...did } } satisfies SituationTurn });
const mine: Chat['lines'][number] = { speaker: 'you', text: 'ครับ' };
const said = (fact: Fact, right = true, what = 'x'): Introduced => ({ fact, right, what });
const after = (...lines: Chat['lines']) => eveningOf({ lines: [met({}), mine, ...lines] }, PLOY);
const rows = (now: ReturnType<typeof after>, feedback: { said?: string[] } = {}) => wentAgain(now, PLOY, feedback).rows;

describe('how it went with someone met before', () => {
  const most = after(met({ recalled: [said('name'), said('from'), said('loves')] }), mine, met({ recalled: [said('work')], told: ['work'] }), mine, met({ told: ['hates'] }), mine, met({ who: 'friend' }), mine);

  it('counts what was remembered, and says what was different and whether the friend heard', () => {
    const now = eveningOf({ lines: [met({}), mine, met({ recalled: [said('name'), said('from'), said('loves'), said('work')], told: ['work'] }), mine, met({ told: ['hates'] }), mine, met({ who: 'friend' }), mine, met({ who: 'friend', introduced: [said('work')] })] }, PLOY);
    expect(rememberedOf(now)).toEqual(['name', 'from', 'work', 'loves']);
    expect(wentAgain(now, PLOY, {})).toEqual({
      title: 'You remembered 4 of 5',
      rows: [
        { fact: 'name', title: 'Her name is Ploy', isNew: false, said: 'You remembered.' },
        { fact: 'from', title: 'From Chiang Mai', isNew: false, said: 'You remembered.' },
        { fact: 'work', title: 'A teacher', isNew: true, said: 'She was a nurse. You remembered, and told Mali.' },
        { fact: 'loves', title: 'Loves dogs', isNew: false, said: 'You remembered.' },
        { fact: 'hates', title: "Can't stand shrimp", isNew: false, said: 'She told you again.' },
      ],
    });
  });

  it('has how to say what the friend never heard', () => {
    expect(rows(most, { said: ['พลอยเป็นครูแล้วครับ'] })[2]).toEqual({
      fact: 'work', title: 'A teacher', isNew: true, said: 'She was a nurse. You remembered.',
      untold: { note: "You didn't tell Mali this. You could say it like this.", line: 'พลอยเป็นครูแล้วครับ', english: 'Ploy is a teacher now, and not a nurse anymore.' },
    });
    expect(rows(most)[2]!.untold!.line).toBe('');
  });

  it('keeps what was said first', () => {
    const now = after(met({ recalled: [said('name', false, 'Ning'), said('loves', false, 'cats')] }), mine, met({ recalled: [said('name')], told: ['loves'] }));
    expect(rows(now).map((r) => r.said)).toEqual(['You said “Ning” first, then remembered.', "You didn't ask her about this.", "She was a nurse. You didn't find out what's new.", 'You said “cats”, and Ploy corrected you.', "You didn't ask her about this."]);
    // What she says first isn't remembered.
    expect(rememberedOf(after(met({ told: ['loves'] }), mine, met({ recalled: [said('loves')] })))).toEqual([]);
  });

  it('has words for all of it and none of it', () => {
    expect(wentAgain(after(met({ recalled: (['name', 'from', 'work', 'loves', 'hates'] as const).map((f) => said(f)) })), PLOY, {}).title).toBe('You remembered all 5');
    expect(wentAgain(after(met({})), PLOY, {}).title).toBe('You talked with Ploy again');
  });
});
