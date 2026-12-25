import { describe, expect, it } from 'vitest';
import { HEARING, needsRecording } from '../../src/tools/hearing';
import { askPairAgain, cardGroup, cardSets, cardTips, cardWords, drawPair, HEARING_CARDS, HEARING_QUESTIONS, hearingRound, heardOf, soundKey, TONES_CARD, type SoundQuestion } from '../../src/tools/hearingCards';
import { isDrillQuestion, questionsToAsk } from '../../src/tools/drillRound';
import { drillCapped, drillStep, drillTags, drawRound, questionKey, suggestedRating, type DrillQuestion } from '../../src/tools/skills';

/** A repeatable random source (mulberry32), so a failure comes up again. */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pairs = (round: SoundQuestion[]) => round.map((q) => q.pair);

describe('the cards', () => {
  it('are one per sound, with plain ids of their own, and Thai tones together', () => {
    expect(new Set(HEARING_CARDS.map((c) => c.id)).size).toBe(HEARING_CARDS.length);
    for (const c of HEARING_CARDS) {
      expect(c.id).toMatch(/^hearing-[a-z]{2}-[a-z0-9-]+$/);
      expect(cardGroup(c.language, c.sound), c.id).toBeDefined();
      expect(cardTips(c.language, c.sound).length, c.id).toBe(c.sound === TONES_CARD ? 5 : 1);
    }
    expect(HEARING_CARDS.filter((c) => c.language === 'th')[0]).toMatchObject({ id: 'hearing-th-tones', title: 'Tones' });
    // Norwegian's two tones play the deck's own recordings, so they have no card.
    expect(HEARING_CARDS.filter((c) => c.language === 'nb').map((c) => c.sound)).toEqual(HEARING.nb!.sounds.map((s) => s.id));
  });

  it('have enough pairs that a round asks few twice, and no word in two of them', () => {
    for (const c of HEARING_CARDS) {
      const sets = cardSets(c.language, c.sound);
      expect(sets.length, c.id).toBeGreaterThanOrEqual(6);
      const words = cardWords(c.language, c.sound).map((w) => w.word);
      expect(new Set(words).size, c.id).toBe(words.length);
      // The key puts a number after the pair's name (`soundKey`).
      for (const w of words) expect(w).not.toContain(':');
    }
  });

  it('come round at least weekly', () => {
    expect(drillCapped(drillTags('hearing-pl-sz-si', 'pl'))).toBe(true);
  });
});

describe('a round', () => {
  it('asks every pair before any comes up twice, and never one twice running', () => {
    for (const c of HEARING_CARDS) {
      const count = cardSets(c.language, c.sound).length;
      for (let seed = 0; seed < 20; seed++) {
        const round = hearingRound(c.language, c.sound, [], seeded(seed));
        expect(round).toHaveLength(HEARING_QUESTIONS);
        const first = Math.min(count, HEARING_QUESTIONS);
        expect(new Set(pairs(round).slice(0, first)).size).toBe(first);
        round.slice(1).forEach((q, i) => expect(q.pair).not.toBe(round[i].pair));
        expect(new Set(round.map(soundKey)).size, 'each question is marked on its own').toBe(round.length);
        for (const q of round) expect(heardOf(q)?.words[heardOf(q)!.target].word).toBe(q.word);
      }
    }
  });

  it('starts with the pairs not asked for longest', () => {
    const sets = cardSets('th', TONES_CARD).map((s) => s.words[0].word);
    const asked = sets.slice(0, sets.length - 3).map((pair) => soundKey({ language: 'th', sound: TONES_CARD, pair, word: pair }));
    const round = pairs(hearingRound('th', TONES_CARD, asked, seeded(1)));
    expect(new Set(round.slice(0, 3))).toEqual(new Set(sets.slice(-3)));
    expect(round.slice(3)).toEqual(sets.slice(0, HEARING_QUESTIONS - 3));
    // The second time a pair was asked counts too.
    const later = [...asked, `sound:${sets[0]}:2`];
    expect(pairs(hearingRound('th', TONES_CARD, later, seeded(1)))[3]).toBe(sets[1]);
  });

  it("doesn't let a pair's second word be worked out from its first", () => {
    let same = 0;
    let twice = 0;
    for (let seed = 0; seed < 300; seed++) {
      const round = hearingRound('pl', 'sz-ś', [], seeded(seed));
      for (const q of round.filter((x) => x.nth === 2)) { twice++; if (round.find((x) => x.pair === q.pair)!.word === q.word) same++; }
    }
    expect(twice).toBe(600);
    expect(same / twice).toBeGreaterThan(0.4);
    expect(same / twice).toBeLessThan(0.6);
  });

  it('is what the skill card draws, and a question drawn alone is never the pair before', () => {
    const step = drillStep('hearing-pl-sz-si')!;
    const round = drawRound(step, seeded(3), 'pl');
    expect(round).toHaveLength(HEARING_QUESTIONS);
    expect(round.every((q) => q.kind === 'sound' && q.language === 'pl' && q.sound === 'sz-ś')).toBe(true);
    let previous = drawPair('pl', 'sz-ś', undefined, seeded(4));
    const random = seeded(5);
    for (let i = 0; i < 50; i++) {
      const next = drawPair('pl', 'sz-ś', previous.pair, random);
      expect(next.pair).not.toBe(previous.pair);
      previous = next;
    }
  });

  it('suggests Hard for one miss of eight and Again for two', () => {
    const results = (missed: number) => Array.from({ length: HEARING_QUESTIONS }, (_, i) => i >= missed);
    expect([0, 1, 2].map((n) => suggestedRating(results(n)))).toEqual([3, 2, 1]);
  });
});

describe('a missed pair that comes back', () => {
  const round = hearingRound('pl', 'sz-ś', [], seeded(7)).map((q): DrillQuestion => ({ kind: 'sound', ...q }));
  it('is the same question, with either of its words', () => {
    const record = { day: '2026-11-22', stepId: 'hearing-pl-sz-si', round, right: round.slice(1).map(questionKey) };
    const heard = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const again = questionsToAsk(record);
      expect(again.map(questionKey)).toEqual([questionKey(round[0])]);
      if (again[0].kind === 'sound') heard.add(again[0].word);
    }
    expect(heard).toEqual(new Set(heardOf(round[0] as SoundQuestion & DrillQuestion)!.words.map((w) => w.word)));
  });

  it('is dropped once its pair has gone from the list', () => {
    expect(round.every((q) => isDrillQuestion(JSON.parse(JSON.stringify(q))))).toBe(true);
    const gone = { ...round[0], pair: 'brak' };
    expect(isDrillQuestion(gone)).toBe(false);
    expect(isDrillQuestion({ ...round[0], word: 'brak' })).toBe(false);
    expect(isDrillQuestion({ ...round[0], language: 'xx' })).toBe(false);
    expect(askPairAgain({ language: 'pl', sound: 'sz-ś', pair: 'brak', word: 'brak' })).toEqual({ language: 'pl', sound: 'sz-ś', pair: 'brak', word: 'brak' });
  });
});

it("says what to listen for: the sound's tip, or the tone of the word that was played", () => {
  const tones = cardSets('th', TONES_CARD)[0];
  const tips = tones.words.map((w) => heardOf({ language: 'th', sound: TONES_CARD, pair: tones.words[0].word, word: w.word })!.tip);
  expect(new Set(tips).size).toBe(tones.words.length);
  const [first] = cardSets('pl', 'sz-ś');
  expect(heardOf({ language: 'pl', sound: 'sz-ś', pair: first.words[0].word, word: first.words[1].word })?.tip).toMatch(/^sz is darker/);
  // The tones card says which tone it was; another card's title already names its sound.
  expect(heardOf({ language: 'th', sound: TONES_CARD, pair: tones.words[0].word, word: tones.words[0].word })!.label).toMatch(/tone$/);
  expect(heardOf({ language: 'pl', sound: 'sz-ś', pair: first.words[0].word, word: first.words[1].word })).not.toHaveProperty('label');
});

it("only Russian stress has words the phone's voice can't play", () => {
  expect(HEARING_CARDS.filter((c) => cardWords(c.language, c.sound).some(needsRecording)).map((c) => c.id)).toEqual(['hearing-ru-stress']);
});
