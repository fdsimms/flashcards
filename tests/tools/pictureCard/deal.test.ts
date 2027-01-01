import { describe, expect, it } from 'vitest';
import { isPlace, PLACE_IDS, sits, THING_IDS, type SeenId, type ThingId } from '../../../src/tools/pictureCard/cast';
import { answered, dealPicture, isPictureQuestion, PICTURE_QUESTIONS, pictureKey, pictureSaid, pictureText, putIn, wrongTap, type PictureQuestion } from '../../../src/tools/pictureCard/deal';
import { boxIn } from '../../../src/tools/pictureCard/draw';
import { KEEPS, pictureMissing, pictureWords, type PictureWords } from '../../../src/tools/pictureCard/words';
import { deckOf, everyRow, GREEK, seeded, THAI } from './decks';

const wordsOf = (language: 'th' | 'el', say: (entry: string) => boolean, known: (entry: string) => boolean = () => true): PictureWords => {
  const d = deckOf('Deck', everyRow(language === 'th' ? THAI : GREEK).filter(([e]) => known(e)), say);
  return pictureWords(language, d.notes, d.cards, () => true)!;
};
const SAID = ['อยู่', 'บน', 'เตียง', 'โต๊ะ', 'ต้นไม้', 'ช้าง', 'นก', 'หมอน', 'ร่ม', 'หมวก', 'เด็กผู้หญิง'];
const thai = wordsOf('th', (e) => SAID.includes(e));
const greek = wordsOf('el', (e) => ['κρεβάτι', 'αυτοκίνητο', 'αρκούδα', 'ποντίκι', 'κορίτσι', 'λιοντάρι'].includes(e), (e) => e !== 'μέσα');
const rounds = (language: 'th' | 'el', words: PictureWords, n = 150) => Array.from({ length: n }, (_, i) => dealPicture(language, words, [], seeded(i * 7919 + 1))!);
const named = (q: PictureQuestion): SeenId[] => (q.ask === 'where' || q.ask === 'build' ? [q.about, q.of!] : [q.about]);

describe.each([['th', thai], ['el', greek]] as const)('a round in %s', (language, words) => {
  const all = rounds(language, words);

  it('asks five different questions, the easier kind to get right last seen first', () => {
    const order = ['name', 'find', 'where', 'build'];
    for (const r of all) {
      expect(r).toHaveLength(PICTURE_QUESTIONS);
      expect(new Set(r.map(pictureKey)).size).toBe(PICTURE_QUESTIONS);
      expect(r.map((q) => order.indexOf(q.ask))).toEqual(r.map((q) => order.indexOf(q.ask)).sort((a, b) => a - b));
      expect(r.at(-1)!.ask).toBe('build');
    }
  });

  it('asks for a word only when it can be said, and every word of a sentence to say', () => {
    const say = (id: SeenId) => (isPlace(id) ? words.places[id] : words.things[id])!.say;
    for (const q of all.flat()) {
      if (q.ask === 'name') expect(say(q.about)).toBe(true);
      if (q.ask === 'find') expect(say(q.about)).toBe(false);
      if (q.ask === 'where') expect([words.is, words.relations[q.relation!], say(q.about), say(q.of!)]).toEqual([true, true, true, true]);
    }
  });

  it("doesn't show a word before asking for it, and says which ones not to", () => {
    for (const r of all) r.forEach((q, i) => {
      if (q.ask !== 'name' && q.ask !== 'where') return;
      const shown = r.slice(0, i).flatMap(named);
      expect(named(q).filter((id) => shown.includes(id))).toEqual([]);
      for (const before of r.slice(0, i)) expect(before.later).toEqual(expect.arrayContaining(named(q)));
    });
  });

  it('stands everything where it belongs, each once, without running into the next', () => {
    for (const q of all.flat()) {
      const there = answered(q), ids = there.map((s) => s.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const s of there) if (s.of) expect(sits(s.id as ThingId, s.relation!, s.of)).toBe(true);
      const floor = there.filter((s) => s.x !== undefined).map((s) => boxIn(there, s.id)).sort((a, b) => a.x - b.x);
      floor.forEach((b, i) => { expect(b.x).toBeGreaterThanOrEqual(0); expect(b.x + b.width).toBeLessThanOrEqual(341); if (i) expect(b.x - (floor[i - 1]!.x + floor[i - 1]!.width)).toBeGreaterThan(-5); });
      expect(new Set(there.filter((s) => s.of).map((s) => `${s.relation} ${s.of}`)).size).toBe(there.filter((s) => s.of).length);
      expect(ids.includes('bird') && ids.includes('owl')).toBe(false);
    }
  });

  it('leaves a place to be named with nothing at it', () => {
    for (const q of all.flat()) if (q.ask === 'name' && isPlace(q.about)) expect(q.standing.filter((s) => s.of === q.about)).toEqual([]);
  });

  it('gives three pieces, of which one is right, and keeps each one put in', () => {
    for (const r of all) {
      const builds = r.filter((q) => q.ask === 'build');
      builds.forEach((q, i) => {
        expect(q.tray).toHaveLength(3);
        expect(q.tray).toContain(q.about);
        expect(q.standing.some((s) => q.tray!.includes(s.id as ThingId))).toBe(false);
        if (i) expect(q.standing).toEqual(answered(builds[i - 1]!));
      });
    }
  });

  it('can be kept and read back', () => {
    for (const q of all.slice(0, 20).flat()) expect(isPictureQuestion(JSON.parse(JSON.stringify(q)))).toBe(true);
  });

  it('asks about everything in turn', () => {
    const seen: string[] = [];
    const random = seeded(5);
    for (let i = 0; i < 6; i++) seen.push(...dealPicture(language, words, seen, random)!.map(pictureKey));
    const places = new Set(seen.flatMap((k) => k.split(':').slice(2)).filter((id) => (PLACE_IDS as string[]).includes(id)));
    expect(places.size).toBeGreaterThanOrEqual(Object.keys(words.places).length - 1);
    const things = new Set(seen.flatMap((k) => k.split(':').slice(2)).filter((id) => (THING_IDS as string[]).includes(id)));
    expect(things.size).toBeGreaterThanOrEqual(Object.keys(words.things).length - 2);
  });
});

describe('dealing', () => {
  it('asks for a sentence aloud in Thai once its words can be said, and in Greek makes two to match', () => {
    expect(rounds('th', thai, 40).filter((r) => r.some((q) => q.ask === 'where')).length).toBeGreaterThan(20);
    expect(rounds('el', greek, 40).every((r) => r.filter((q) => q.ask === 'build').length >= 1 && !r.some((q) => q.ask === 'where'))).toBe(true);
  });

  it('works with any words a started card keeps going with', () => {
    const word = (text: string) => ({ text, after: text, say: false });
    const some = <T>(of: readonly T[], n: number, random: () => number) => of.map((v) => [random(), v] as const).sort((a, b) => a[0] - b[0]).slice(0, n).map(([, v]) => v);
    let dealt = 0;
    for (let i = 0; i < 600; i++) {
      const random = seeded(i * 31 + 3), language = i % 2 ? 'th' as const : 'el' as const;
      const saying = () => random() < (i % 3) / 2;
      const pool = <T extends SeenId>(ids: readonly T[], n: number) => Object.fromEntries(some(ids, n, random).map((id) => [id, { ...word(id), say: saying() }])) as Partial<Record<T, ReturnType<typeof word>>>;
      const things = pool(THING_IDS.filter((id) => id !== 'shoes' && id !== 'bird' && id !== 'owl'), KEEPS.things), places = pool(PLACE_IDS.filter((id) => language === 'el' || (id !== 'house' && id !== 'car')), 1 + (i % 4 === 0 ? 1 : 0));
      const words: PictureWords = { things, places, relations: Object.fromEntries(some(['on', 'under', 'in'] as const, 1 + (i % 2), random).map((r) => [r, saying()])), is: saying() };
      if (pictureMissing(language, words, true).length) continue;
      dealt++;
      expect(dealPicture(language, words, [], random), JSON.stringify(words)).toHaveLength(PICTURE_QUESTIONS);
    }
    expect(dealt).toBeGreaterThan(300);
  });

  it('gives nothing with too few words, or in another language', () => {
    expect(dealPicture('th', { things: {}, places: {}, relations: {} })).toBeUndefined();
    expect(dealPicture('th', undefined)).toBeUndefined();
    expect(dealPicture('de', thai)).toBeUndefined();
  });
});

describe('a question', () => {
  const q: PictureQuestion = {
    ask: 'build', about: 'cat', relation: 'under', of: 'bed', stage: 'room', standing: [{ id: 'bed', x: 100 }, { id: 'hat', x: 260 }], tray: ['cat', 'elephant', 'shoes'], later: ['hat'],
    words: { bed: { text: 'เตียง', roman: 'dtiang' }, cat: { text: 'แมว', roman: 'maaeo' }, hat: { text: 'หมวก' }, elephant: { text: 'ช้าง' }, shoes: { text: 'รองเท้า' } },
  };

  it('is asked in English', () => {
    expect(pictureText({ ...q, ask: 'name' })).toBe("What's this?");
    expect(pictureText({ ...q, ask: 'name', about: 'shoes' })).toBe('What are these?');
    expect(pictureText({ ...q, ask: 'where' })).toBe("Where's the cat?");
    expect(pictureText({ ...q, ask: 'where', about: 'shoes' })).toBe('Where are the shoes?');
  });

  it('has its answer', () => {
    expect(pictureSaid('th', q)?.everyday.text).toBe('แมวอยู่ใต้เตียง');
    expect(pictureSaid('th', { ...q, ask: 'name' })?.everyday).toEqual({ text: 'แมว', roman: 'maaeo' });
  });

  it('says what was tapped, and not in the language while that is still to be asked', () => {
    expect(wrongTap('th', { ...q, ask: 'find' }, 'bed')).toEqual({ lead: "That's", text: 'เตียง', roman: 'dtiang', english: 'a bed' });
    expect(wrongTap('th', { ...q, ask: 'find' }, 'hat')).toEqual({ lead: "That's", english: 'a hat' });
    expect(wrongTap('th', { ...q, ask: 'find' }, 'shoes')).toEqual({ lead: 'Those are', text: 'รองเท้า', english: 'shoes' });
  });

  it('says what a wrong piece or place would make', () => {
    expect(putIn('th', q, 'cat', { relation: 'under', of: 'bed' })).toBe('right');
    expect(putIn('th', q, 'cat', { relation: 'on', of: 'bed' })).toEqual({ lead: 'That would be', text: 'แมวอยู่บนเตียง', roman: 'maaeo yùu bon dtiang', english: 'The cat is on the bed.' });
    expect(putIn('th', q, 'elephant', { relation: 'under', of: 'bed' })).toEqual({ lead: "It doesn't fit there." });
  });

  it("isn't drawn from something this version doesn't have", () => {
    expect(isPictureQuestion({ ...q })).toBe(true);
    for (const bad of [{ about: 'unicorn' }, { ask: 'sing' }, { stage: 'moon' }, { tray: undefined }, { tray: ['elephant'] }, { standing: [{ id: 'hat', x: 1 }] }, { words: {} }, { relation: 'in' }]) expect(isPictureQuestion({ ...q, ...bad }), JSON.stringify(bad)).toBe(false);
    expect(isPictureQuestion({ ...q, ask: 'find', about: 'cat' })).toBe(false);
    expect(isPictureQuestion({ ...q, ask: 'find', about: 'hat' })).toBe(true);
  });
});
