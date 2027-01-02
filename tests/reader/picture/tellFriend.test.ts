import { describe, expect, it } from 'vitest';
import type { SituationTurn } from '../../../src/reader/api';
import { eveningOf, type Met } from '../../../src/reader/picture/meeting';
import { makeLesson } from '../../../src/reader/picture/lesson';
import { FACTS, type Meeting } from '../../../src/reader/picture/strangers';
import { lastNight, lessonTold, readLastNight, tellAsk, tellLesson } from '../../../src/reader/picture/tellFriend';
import { conversationOf, startFriendChat, type Chat } from '../../../src/reader/situations';

const PLOY: Meeting = { game: 'meet', language: 'th', name: 'Ploy', spelled: 'พลอย', gender: 'female', face: 'denim', manner: 'shy', home: 'Chiang Mai', work: 'teacher', loves: 'dogs', hates: 'spicy', shared: 'loves', drink: 'beer', snacks: [], menu: [{ id: 'fish', price: 180 }] };
const AGAIN: Meeting = { ...PLOY, back: { at: 0, times: 1, wait: 0, was: { work: 'nurse' }, heard: [] } };
type Line = Chat['lines'][number];
const met = (did: Partial<Met>): Line => ({ speaker: 'them', turn: { line: 'ค่ะ', english: 'Yes.', words: [], unknown: [], done: false, audio: null, met: { who: 'stranger', told: [], heard: [], mood: 'talking', order: [], ...did } } satisfies SituationTurn });
const mine: Line = { speaker: 'you', text: 'ครับ' };
const ask = (m: Meeting, ...lines: Line[]) => tellAsk({ lines }, m, eveningOf({ lines }, m));

describe('the evening a friend is told about', () => {
  it('is what was found out and what wasn’t, and what they have in common only where the learner knows it', () => {
    const some = { lines: [met({}), mine, met({ told: ['name', 'loves'] }), mine, met({ who: 'waiter', order: [{ thing: 'fish', count: 1, for: [] }] })] };
    expect(lastNight(some, PLOY)).toEqual({
      again: false,
      facts: ['Her name is Ploy (พลอย).', 'She loves dogs.', 'They had a grilled fish.'],
      missing: ["where she's from", 'what she does', "what she can't stand"],
      shared: 'love dogs',
    });
    expect(lastNight({ lines: [met({ told: ['from', 'hates'] })] }, PLOY)).not.toHaveProperty('shared');
    expect(lastNight({ lines: [met({ told: ['hates'] })] }, { ...PLOY, shared: 'hates' }).shared).toBe("can't stand spicy food");
  });

  it('has how things were with someone met before, where that’s different now', () => {
    const night = lastNight({ lines: [met({ told: [...FACTS] })] }, AGAIN);
    expect(night).toMatchObject({ again: true, missing: [] });
    expect(night.facts).toContain("She's a teacher now. She was a nurse.");
  });

  it('fits what the server takes, and is sent only when there was one', () => {
    for (const fact of lastNight({ lines: [met({ told: [...FACTS] })] }, AGAIN).facts) expect(fact.length).toBeLessThanOrEqual(160);
    const night = lastNight({ lines: [met({ told: ['name'] })] }, PLOY);
    expect(conversationOf(startFriendChat('th', [], true, night))).toMatchObject({ partner: 'friend', last_night: night });
    expect(conversationOf(startFriendChat('th', [], true))).not.toHaveProperty('last_night');
  });

  it('is read back as it was kept, or not at all', () => {
    const night = lastNight({ lines: [met({ told: ['name', 'loves'] })] }, PLOY);
    expect(readLastNight(JSON.parse(JSON.stringify(night)))).toEqual(night);
    expect([readLastNight(undefined), readLastNight({ facts: [] }), readLastNight({ facts: [3] })]).toEqual([undefined, undefined, undefined]);
  });
});

describe('asking to call the friend', () => {
  it('says what she hasn’t heard, by name only once the learner has it', () => {
    expect(ask(PLOY, met({ told: ['name'] }))).toEqual({ said: "Mali hasn't met her. Call and tell her about your evening.", label: 'Tell Mali about Ploy' });
    expect(ask(PLOY, met({ told: ['from'] }))!.label).toBe('Tell Mali about her');
    expect(ask({ ...PLOY, gender: 'male', face: 'green' }, met({ told: ['from'] }))).toEqual({ said: "Mali hasn't met him. Call and tell her about your evening.", label: 'Tell Mali about him' });
    expect(ask(AGAIN, met({ told: ['name'] }))!.said).toBe('Call Mali and tell her about your evening.');
  });

  it('isn’t there with nothing to tell, or where the friend was there', () => {
    expect(ask(PLOY, met({}), mine)).toBeUndefined();
    expect(ask(PLOY, met({ told: ['name'] }), mine, met({ who: 'friend' }))).toBeUndefined();
  });
});

describe('a lesson the friend is told about', () => {
  it('is its words, kept with the call', () => {
    const told = lessonTold({ lines: [] }, makeLesson({}, new Set()));
    expect(told).toMatchObject({ lesson: true, missing: [] });
    expect(told.facts).toContain('ลูก counts fruit and balls.');
    expect(told.facts.length).toBeLessThanOrEqual(6);
    for (const f of told.facts) expect(f.length).toBeLessThanOrEqual(160);
    expect(readLastNight(JSON.parse(JSON.stringify(told)))).toEqual(told);
    expect(tellLesson('th')).toEqual({ said: 'Call Mali and tell her what you learned.', label: 'Tell Mali about it' });
  });
});
