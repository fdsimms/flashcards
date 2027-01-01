import { describe, expect, it } from 'vitest';
import type { Language, SituationTurn } from '../../../src/reader/api';
import { FRIENDS } from '../../../src/reader/justTalk';
import { eveningOf, type Introduced, type Met } from '../../../src/reader/picture/meeting';
import { beforeHello, comeBack, fromPast, knownAfter, nextTime, nextWait, parseRegulars, seenAgain, startSaid, thereAgain, WAITS, withRegular, type Regular } from '../../../src/reader/picture/regulars';
import { CHANGING, FACTS, facesIn, goTogether, isChanged, jobsFor, makeStranger, readStranger, type Fact, type Meeting } from '../../../src/reader/picture/strangers';
import type { Chat } from '../../../src/reader/situations';

const LANGUAGES = Object.keys(FRIENDS) as Language[];
const PLOY: Meeting = { game: 'meet', language: 'th', name: 'Ploy', spelled: 'พลอย', gender: 'female', face: 'denim', manner: 'shy', home: 'Chiang Mai', work: 'nurse', loves: 'dogs', hates: 'shrimp', shared: 'loves', drink: 'beer', snacks: [], menu: [{ id: 'beer', price: 90 }, { id: 'pizza', price: 220 }] };
/** A teacher now. */
const AGAIN: Meeting = { ...PLOY, work: 'teacher', back: { at: 0, times: 1, wait: 1, was: { work: 'nurse' }, heard: [{ about: 'pet', what: 'a dog' }] } };
const OM: Meeting = { ...PLOY, name: 'Om', spelled: 'โอม', gender: 'male', face: 'green', home: 'Phuket' };

type Line = Chat['lines'][number];
const met = (did: Partial<Met>): Line => ({ speaker: 'them', turn: { line: 'ค่ะ', english: 'Yes.', words: [], unknown: [], done: false, audio: null, met: { who: 'stranger', told: [], heard: [], introduced: [], mood: 'talking', ...did } } satisfies SituationTurn });
const mine: Line = { speaker: 'you', text: 'ครับ' };
const said = (facts: readonly Fact[], right = true): Introduced[] => facts.map((fact) => ({ fact, what: 'x', right }));
const day = (n: number, hour = 12) => new Date(2026, 10, n, hour);
const regular = (who: Meeting, over: Partial<Regular> = {}): Regular => ({ who, heard: [], at: day(1).getTime(), wait: 0, times: 1, ...over });

/** The same run of numbers each time. */
function numbers(seed: number): () => number {
  let n = seed;
  return () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
}

describe('who comes back', () => {
  const whole = { lines: [met({ order: [] }), mine, met({ order: [], told: [...FACTS], heard: [{ about: 'pet', what: 'a dog', fixed: true }] }), mine, met({ who: 'waiter', order: [{ thing: 'beer', count: 2, for: ['learner', 'stranger'] }] }), mine, met({ who: 'friend' })] };

  it('is someone all was found out about, and whom the friend met', () => {
    const one = knownAfter(whole, PLOY, 5)!;
    expect(one).toMatchObject({ at: 5, wait: 0, times: 1, heard: [{ about: 'pet', what: 'a dog' }] });
    expect(one.who).toMatchObject({ name: 'Ploy', work: 'nurse', snacks: [] });
    expect(one.who.glasses).toEqual({ learner: 'beer', stranger: 'beer' });
    expect(one.who.menu).toBeUndefined();
    expect(knownAfter({ lines: whole.lines.slice(0, 3) }, PLOY, 5)).toBeUndefined();
    expect(knownAfter({ lines: [met({}), mine, met({ who: 'friend' })] }, PLOY, 5)).toBeUndefined();
  });

  it('is kept as they are now, and where the learner never found out, as they were', () => {
    const talked = { lines: [met({}), mine, met({ told: ['work'], recalled: said(['name', 'work']) })] };
    expect(knownAfter(talked, AGAIN, 9)).toMatchObject({ who: { work: 'teacher' }, times: 2, at: 9, heard: [{ about: 'pet', what: 'a dog' }] });
    expect(knownAfter(talked, AGAIN, 9)!.who.back).toBeUndefined();
    expect(knownAfter({ lines: [met({}), mine, met({ recalled: said(['name']) })] }, AGAIN, 9)!.who.work).toBe('nurse');
  });

  it('comes back later the more of them was remembered', () => {
    const wait = (facts: readonly Fact[], from: number) => nextWait(eveningOf({ lines: [met({}), mine, met({ recalled: said(facts) })] }, AGAIN), { ...AGAIN, back: { ...AGAIN.back!, wait: from } });
    expect([wait(FACTS, 0), wait(FACTS.slice(1), 1), wait(FACTS.slice(2), 1), wait(FACTS.slice(3), 1), wait(FACTS.slice(4), 1)]).toEqual([1, 2, 1, 1, 0]);
    expect([wait(FACTS, WAITS.length - 1), wait([], 0)]).toEqual([WAITS.length - 1, 0]);
  });
});

describe('the ones known', () => {
  it('has one of each face and name, and takes what was said last', () => {
    const ploy = regular(PLOY), om = regular(OM);
    expect(withRegular([ploy], om)).toEqual([om, ploy]);
    const later = regular({ ...PLOY, work: 'teacher' }, { times: 2, at: 9 });
    expect(withRegular([om, ploy], later)).toEqual([later, om]);
    // An old conversation with her, tried again.
    expect(withRegular([later, om], ploy)).toEqual([later, om]);
    // Somebody else with her name.
    const other = regular({ ...PLOY, face: 'mint', home: 'Phuket' });
    expect(withRegular([later, om], other)).toEqual([other, om]);
  });

  it('is a few in each language, leaving out the best known, and always somebody new to meet', () => {
    for (const language of LANGUAGES) {
      let all: Regular[] = [regular({ ...PLOY, language: language === 'th' ? 'es' : 'th' })];
      const random = numbers(3);
      for (let i = 0; i < 30; i++) all = withRegular(all, regular(makeStranger(language, undefined, all.map((r) => r.who), random), { at: i }));
      const faces = all.filter((r) => r.who.language === language).map((r) => r.who.face);
      expect(new Set(faces).size).toBe(faces.length);
      expect(faces.length, language).toBe(Math.min(4, facesIn(language).length - 1));
      expect(faces).not.toContain(makeStranger(language, undefined, all.map((r) => r.who), random).face);
      expect(all.length).toBe(faces.length + 1);
    }
    const four = (['coral', 'mint', 'green', 'navy'] as const).map((face, i) => regular({ ...PLOY, face, name: `N${i}` }, { wait: i, at: i }));
    expect(withRegular(four, regular(PLOY)).map((r) => r.who.name)).toEqual(['Ploy', 'N0', 'N1', 'N2']);
  });

  it('is there again once the days are up, by the study day, the longest waited for first', () => {
    const ploy = regular(PLOY), om = regular(OM, { at: day(2).getTime() });
    const at = (now: Date) => thereAgain([om, ploy], 'th', now, 4)?.who.name;
    expect([at(day(3, 23)), at(new Date(2026, 10, 4, 3)), at(day(4, 5)), at(day(20))]).toEqual([undefined, undefined, 'Ploy', 'Ploy']);
    expect(thereAgain([om, { ...ploy, wait: 2 }], 'th', day(5), 4)?.who.name).toBe('Om');
    expect(thereAgain([ploy], 'es', day(20), 4)).toBeUndefined();
  });

  it('says when that is', () => {
    const next = (r: Regular, m: Meeting, now: Date) => nextTime([r], m, now, 4);
    expect(next(regular(PLOY), PLOY, day(1, 20))).toBe('You can see Ploy again in about 3 days.');
    expect(next(regular(AGAIN, { times: 2, wait: 2 }), AGAIN, day(1))).toBe('You can see Ploy again in about 2 weeks.');
    expect([next(regular(PLOY), PLOY, day(2)), next(regular(PLOY), PLOY, day(3)), next(regular(PLOY), PLOY, day(9))]).toEqual(['You can see Ploy again in 2 days.', 'You can see Ploy again tomorrow.', 'You can see Ploy again today.']);
    // They've talked since, or she isn't one of them anymore.
    expect(next(regular(PLOY, { times: 2 }), PLOY, day(2))).toBeUndefined();
    expect(nextTime([], PLOY, day(2), 4)).toBeUndefined();
  });

  it('is who the last conversations were with, from before anybody came back', () => {
    const lines = [met({}), mine, met({ told: [...FACTS] }), mine, met({ who: 'friend' })];
    const talk = (picture: Chat['picture'], at: number, all = lines) => ({ at, chat: { lines: all, picture } as unknown as Chat });
    const past = [talk(PLOY, 9), talk(undefined, 8), talk(OM, 7, lines.slice(0, 3)), talk({ ...OM, name: 'Ton' }, 6), talk({ ...PLOY, work: 'teacher' }, 5)];
    expect(fromPast(past).map((r) => [r.who.name, r.who.work, r.at])).toEqual([['Ploy', 'nurse', 9], ['Ton', 'nurse', 6]]);
  });

  it('is said on the start screen without giving anything away', () => {
    expect(startSaid(regular(PLOY), day(7), 4)).toEqual([
      "You talked 6 days ago. See what you remember: her name, where she's from, what she does, what she loves and what she can't stand.",
      'One or two of those have changed since then. Find out which.',
      "Then Mali comes over, and you tell her what's new.",
    ]);
    expect(startSaid(regular({ ...OM, language: 'de' }), day(7), 4)[0]).toContain("his name, where he's from");
    expect(seenAgain(regular(PLOY))).toBe("Someone you've met, at the bar: long dark brown hair, a blue denim jacket over a cream T-shirt.");
  });

  it('is read back, leaving out what isn’t one', () => {
    const ploy = regular({ ...PLOY, menu: undefined, glasses: { learner: 'beer' } } as Meeting, { heard: [{ about: 'pet', what: 'a dog', picture: 'dog!' }], wait: 3 });
    expect(parseRegulars(JSON.parse(JSON.stringify([ploy, null, { ...ploy, wait: 9 }, { ...ploy, who: { ...ploy.who, work: 'wizard' } }, { ...ploy, times: 0 }])))).toEqual([JSON.parse(JSON.stringify(ploy))]);
    expect(parseRegulars({})).toEqual([]);
  });
});

describe('being there again', () => {
  const back = (r: Regular, of = 300): Meeting[] => { const random = numbers(11); return Array.from({ length: of }, () => comeBack(r, undefined, random)); };

  it('has one or two things different, never who they are, and all of it still goes together', () => {
    for (const language of LANGUAGES) for (const m of [0, 1, 2].map((i) => makeStranger(language, undefined, [], numbers(i + 5)))) for (const now of back(regular(m, { times: 3, wait: 2, at: 7 }), 60)) {
      const changed = CHANGING.filter((f) => isChanged(now, f));
      expect([now.name, now.home].map((w, i) => w === [m.name, m.home][i])).toEqual([true, true]);
      expect([1, 2]).toContain(changed.length);
      for (const f of CHANGING) expect(now[f] === m[f], f).toBe(!changed.includes(f));
      expect([now.name, now.face, now.home, now.manner]).toEqual([m.name, m.face, m.home, m.manner]);
      expect(now.loves).not.toBe(now.hates);
      expect([now.loves, now.hates].filter((id) => id !== m.loves && id !== m.hates).length).toBe(changed.filter((f) => f !== 'work').length);
      expect(jobsFor(now.face, language)).toContain(now.work);
      expect(goTogether(now.work, now.loves, now.hates)).toBe(true);
      // What's never found out stays as it was, beside what is.
      for (const f of changed) { const kept = { ...now, [f]: m[f] } as Meeting; expect(goTogether(kept.work, kept.loves, kept.hates)).toBe(true); }
      if (changed.some((f) => f !== 'work')) expect(changed).toContain(now.shared);
      expect(now.back).toMatchObject({ at: 7, times: 3, wait: 2 });
      expect(readStranger(JSON.parse(JSON.stringify(now)))).toEqual(now);
    }
  });

  it('has a menu of today, and what they had last time in front of them', () => {
    const now = back(regular({ ...PLOY, menu: undefined, glasses: { learner: 'beer', stranger: 'cola' } } as Meeting), 1)[0]!;
    expect(now.menu!.length).toBeGreaterThan(3);
    const start = eveningOf({ lines: [] }, now);
    expect(start.tab).toMatchObject({ open: true, glasses: { learner: 'beer', stranger: 'cola' }, items: [] });
    expect(beforeHello(regular(now)).tab.glasses).toEqual({ learner: 'beer', stranger: 'cola' });
  });

  it('isn’t read without what it was before', () => {
    expect(readStranger(JSON.parse(JSON.stringify(AGAIN)))).toEqual(AGAIN);
    for (const was of [{}, { work: 'teacher' }, { work: 'wizard' }]) expect(readStranger({ ...AGAIN, back: { ...AGAIN.back!, was } })).toBeUndefined();
    expect(readStranger({ ...AGAIN, back: { was: { work: 'nurse' } } })).toBeUndefined();
  });
});
