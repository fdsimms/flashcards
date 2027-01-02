import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { boundsOf } from '../../../drawings/bounds';
import type { Language } from '../../../src/reader/api';
import { FRIENDS } from '../../../src/reader/justTalk';
import { FACES } from '../../../src/reader/picture/faces';
import { FOOD_IDS, FOODS } from '../../../src/reader/picture/foods';
import { barOf, DRAWING_IDS, FACTS, factDrawing, factOf, firstGlasses, FRIEND_LOOKS, gendersIn, goTogether, homesIn, homeSpelled, JOB_IDS, jobNames, JOBS, LIKE_IDS, likeNames, LIKES, makeStranger, MANNERS, namesIn, PEOPLE, personSent, readStranger, tableOf, type Meeting } from '../../../src/reader/picture/strangers';

const FILE = join(__dirname, '../../../src/reader/picture/barDrawings.json');
const BOXES = join(__dirname, '../../../src/reader/picture/foodBoxes.json');
const SERVER = join(__dirname, '../../../server');
const DRAWINGS = JSON.parse(readFileSync(join(SERVER, 'speech/franki_speech/drawings.json'), 'utf8')) as Record<string, string>;
const LANGUAGES = Object.keys(FRIENDS) as Language[];

/** The same run of numbers each time. */
function numbers(seed: number): () => number {
  let n = seed;
  return () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
}
const many = (language: Language, known: ReadonlySet<string> = new Set(), met: readonly Meeting[] = [], of = 200): Meeting[] => { const random = numbers(7); return Array.from({ length: of }, () => makeStranger(language, { known, learning: new Set() }, met, random)); };

describe("the drawings of what somebody does and likes, and of what's on the menu", () => {
  it('are the ones on the cards, as they are now (npm run catalog:bar)', () => {
    const used = [...new Set([...JOB_IDS.flatMap((id) => Object.values(JOBS[id].drawing)), ...LIKE_IDS.map((id) => LIKES[id].drawing), ...FOOD_IDS.flatMap((id) => FOODS[id].drawing ?? [])])].sort();
    const written = `{\n${used.map((id) => `${JSON.stringify(id)}: ${JSON.stringify(DRAWINGS[id])}`).join(',\n')}\n}\n`;
    if (process.env.UPDATE_BAR_DRAWINGS) writeFileSync(FILE, written);
    expect(existsSync(FILE) && readFileSync(FILE, 'utf8')).toBe(written);
    expect(DRAWING_IDS.every((id) => DRAWINGS[id])).toBe(true);
    const boxes = `{\n${FOOD_IDS.flatMap((id) => { const { drawing } = FOODS[id]; if (!drawing) return []; const { x, y, width, height } = boundsOf(DRAWINGS[drawing]!); return [`${JSON.stringify(id)}: ${JSON.stringify([x, y, width, height])}`]; }).join(',\n')}\n}\n`;
    if (process.env.UPDATE_BAR_DRAWINGS) writeFileSync(BOXES, boxes);
    expect(existsSync(BOXES) && readFileSync(BOXES, 'utf8')).toBe(boxes);
  });
});

describe('someone to meet', () => {
  it('has a voice of their own, and is never called what the friend is', () => {
    // The server's voices for each language: a second one for the same gender, or the stranger is the other.
    const voices = readFileSync(join(SERVER, 'reader/src/franki_reader/languages.py'), 'utf8');
    for (const language of LANGUAGES) {
      const friend = FRIENDS[language], own = voices.split(`"${language}": `)[1]?.split('voices={')[1]?.split('}')[0] ?? '';
      expect(own, language).toContain(`"${friend.gender}"`);
      for (const gender of gendersIn(language)) expect(own.includes(`"${gender === friend.gender ? `${gender}2` : gender}"`), `${language} ${gender}`).toBe(true);
      for (const gender of gendersIn(language)) {
        const names = namesIn(language, gender).map((n) => n.name);
        expect(names).not.toContain(friend.name);
        expect(new Set(names).size).toBe(5);
      }
      const homes = homesIn(language);
      expect(new Set(homes.map((h) => h.name)).size, language).toBe(6);
      // The app's way of writing each is English's letters, and a language with letters of its own has each in those as well.
      if (['th', 'el', 'ja', 'ru'].includes(language)) expect([...homes, { name: friend.name, spelled: friend.spelled ?? '' }].filter((h) => !h.spelled || /[a-z]/i.test(h.spelled)), language).toEqual([]);
    }
  });

  it('is from somewhere that’s spelled as it’s said there', () => {
    const [m] = many('th');
    expect(homeSpelled({ ...m!, home: 'Hat Yai' })).toBe('หาดใหญ่');
    expect(homeSpelled({ ...m!, home: 'Somewhere' })).toBe('Somewhere');
  });

  it('looks like their drawing says, and so does the friend', () => {
    expect([...Object.keys(PEOPLE), ...Object.keys(FRIEND_LOOKS)].sort()).toEqual(Object.keys(FACES).sort());
    for (const m of many('th')) {
      expect(m.gender).toBe(PEOPLE[m.face].gender);
      expect(factDrawing(m, 'work')).toBeTruthy();
      expect(barOf(m, {})).toMatchObject({ face: m.face, friend: 'th' });
    }
  });

  it('has five facts that can all be true at once', () => {
    for (const language of LANGUAGES) for (const m of many(language, new Set(), [], 60)) {
      expect(goTogether(m.work, m.loves, m.hates)).toBe(true);
      expect(LIKES[m.loves].can).toContain('loves');
      expect(LIKES[m.hates].can).toContain('hates');
      if (m.work === 'student') expect('young' in PEOPLE[m.face] && language !== 'ru').toBe(true);
    }
    expect(goTogether('nurse', 'snow', 'cold')).toBe(false);
    expect(goTogether('cook', 'singing', 'onions')).toBe(false);
    expect(goTogether('singer', 'singing', 'rain')).toBe(false);
    expect(goTogether('nurse', 'singing', 'spicy')).toBe(true);
  });

  it('has a menu on the table, and about half the time a dish on it that the waiter gets wrong', () => {
    const met = many('en');
    for (const m of met) {
      expect(m.snacks).toEqual([]);
      expect(m.menu).toHaveLength(8);
      if (m.wrong) expect(m.menu!.map((i) => i.id)).toContain(m.wrong);
    }
    const wrong = met.filter((m) => m.wrong).length / met.length;
    expect(wrong > 0.35 && wrong < 0.65).toBe(true);
  });

  it('is mostly made of words the learner knows', () => {
    const known = new Set(['nurse', 'teacher', 'to sing', 'dog', 'rain', 'onion']);
    const met = many('th', known);
    const share = (of: (m: Meeting) => string, among: string[]) => met.filter((m) => among.includes(of(m))).length / met.length;
    expect(share((m) => m.work, ['nurse', 'teacher'])).toBeGreaterThan(0.7);
    expect(share((m) => m.loves, ['singing', 'dogs'])).toBeGreaterThan(0.7);
    expect(share((m) => m.hates, ['rain', 'onions'])).toBeGreaterThan(0.7);
    expect(share((m) => m.hates, ['rain', 'onions'])).toBeLessThan(1);
    expect(new Set(many('th').map((m) => m.work)).size).toBe(JOB_IDS.length);
  });

  it('is found by a card for the word, in an English deck as well', () => {
    expect(jobNames('nurse')).toEqual(['nurse']);
    expect(jobNames('student')).toContain('student');
    expect(likeNames('singing')).toEqual(['to sing', 'sing']);
    expect(likeNames('cats')).toEqual(['cat']);
  });

  it('is somebody other than the people met lately', () => {
    const met = many('pl', new Set(['nurse']), [], 3);
    for (const m of many('pl', new Set(['nurse']), met)) {
      expect(met.map((x) => x.face)).not.toContain(m.face);
      expect(met.map((x) => x.name)).not.toContain(m.name);
      expect(met.map((x) => x.home)).not.toContain(m.home);
      expect(met.map((x) => x.loves)).not.toContain(m.loves);
    }
  });
});

describe('what Claude is told of them', () => {
  const PLOY: Meeting = { game: 'meet', language: 'th', name: 'Ploy', spelled: 'พลอย', gender: 'female', face: 'denim', manner: 'shy', home: 'Chiang Mai', work: 'nurse', loves: 'singing', hates: 'spicy', shared: 'hates', drink: 'beer', snacks: ['skewers', 'peanuts'] };

  it('is who they are, how they look and what’s on the table', () => {
    expect(tableOf(PLOY, firstGlasses(PLOY))).toBe('a beer in front of Ploy, a lime soda in front of the learner, and grilled pork skewers and peanuts to share');
    expect(tableOf({ ...PLOY, snacks: [] }, { learner: 'beer', stranger: 'beer', friend: 'tea' })).toBe('a beer in front of Ploy, a beer in front of the learner, a tea in front of Mali');
    expect(personSent(PLOY, firstGlasses(PLOY))).toMatchObject({ name: 'Ploy', spelled: 'พลอย', age: 'in her twenties', home: 'Chiang Mai', work: 'a nurse', loves: 'singing', hates: 'spicy food', friend: 'Mali', friend_gender: 'female', shared: 'hates' });
    expect(FACTS.map((f) => factOf(PLOY, f))).toEqual(['Ploy', 'Chiang Mai', 'a nurse', 'singing', 'spicy food']);
    expect(factDrawing(PLOY, 'from')).toBeUndefined();
  });

  it('fits what the server takes', () => {
    const fact = [...Object.values(MANNERS), ...Object.values(PEOPLE).map((p) => p.looks), ...Object.values(FRIEND_LOOKS), ...many('th').map((m) => tableOf(m, { learner: 'wine', stranger: 'water', friend: 'soda' }))];
    for (const text of fact) expect(text.length, text).toBeLessThanOrEqual(160);
    for (const m of LANGUAGES.flatMap((l) => many(l, new Set(), [], 40))) for (const f of FACTS) expect(factOf(m, f).length).toBeLessThanOrEqual(40);
  });

  it('is read back as it was saved, and not at all when this app doesn’t know some of it', () => {
    expect(readStranger(JSON.parse(JSON.stringify(PLOY)))).toEqual(PLOY);
    expect(readStranger({ ...PLOY, snacks: ['skewers', 'soup'] })?.snacks).toEqual(['skewers']);
    const menu = [{ id: 'fish', price: 180 }, { id: 'beer', price: 90 }];
    expect(readStranger({ ...PLOY, menu, wrong: 'fish' })).toMatchObject({ menu, wrong: 'fish' });
    expect(readStranger({ ...PLOY, menu, wrong: 'soup' })?.wrong).toBeUndefined();
    expect(readStranger({ ...PLOY, menu: [...menu, { id: 'stew', price: 90 }] })?.menu).toBeUndefined();
    for (const wrong of [{ work: 'astronaut' }, { face: 'th' }, { language: 'xx' }, { shared: 'work' }, { work: 'farmer' }, { name: '' }]) expect(readStranger({ ...PLOY, ...wrong })).toBeUndefined();
    expect(readStranger(null)).toBeUndefined();
  });
});
