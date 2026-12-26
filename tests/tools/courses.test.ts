import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Card, Note } from '../../src/core/types';
import { SKILL_DRILL_TAG, SKILL_TAG } from '../../src/core/skillTag';
import {
  COURSES, courseUnitOf, courseDeck, courseKey, coursePointOrder, coursePosition, courseProgress, coursesIn, courseSuggestions, courseWordsIn, courseWordsWanted, frameStepId, pointsSettled, unitMet, unitShare, unitsStarted, unitTitleOf, wordsUnit,
  type CourseUnit,
} from '../../src/tools/courses';
import type { Language } from '../../src/reader/api';
import { LANGUAGES } from '../../src/reader/languages';
import { GRAMMAR_POINTS } from '../../src/core/grammar';
import { POLISH_COURSE } from '../../src/tools/courses/polish';
import { BUILTIN_PATTERNS } from '../../src/tools/frames';
import { HEARING } from '../../src/tools/hearing';
import { toolById } from '../../src/tools/tools';
import { DRILL_STEPS } from '../../src/tools/skills';
import { omniNote } from '../support/fixtures';

const DECK = '👅 Languages::💈 Polski';
/** The app's languages still without a course, whichever they are. */
const NO_COURSE = (Object.keys(LANGUAGES) as Language[]).filter((l) => !COURSES[l]);
const word = (id: string, entry: string, deck = `${DECK}::Tier 1`): Note => ({ ...omniNote({ Entry: entry, Meaning: entry, Language: 'Polish', Transliteration: '' }), id, deck });
const skill = (id: string, step: string): Note => ({ id, deck: `${DECK}::Skills`, model: 'Basic', fields: { Front: step, Back: '' }, tags: [SKILL_TAG, `${SKILL_DRILL_TAG}${step}`] });
/** A card: new, being learned (state 1), or reviewed `days` out (state 2). */
const card = (noteId: string, at: 'new' | 'learning' | number, over: Partial<Card> = {}): Card => ({
  id: `c-${noteId}-${Math.random()}`, noteId, kind: 'front', suspended: false, retired: false,
  sched: { state: at === 'new' ? 0 : at === 'learning' ? 1 : 2, scheduledDays: typeof at === 'number' ? at : 0 },
  ...over,
} as unknown as Card);

/** No card has settled before now. */
const NEVER: ReadonlySet<string> = new Set();
const unitWords = (i: number) => POLISH_COURSE[i].words.map(([w]) => w);

describe("a course word's key", () => {
  it("is the note's own word without its article, its case or its punctuation", () => {
    expect(['la casa', 'El Agua', "l'eau", '¿Qué?', '¡Hola!', 'una  foto', 'τι κάνεις;'].map(courseKey)).toEqual(['casa', 'agua', 'eau', 'qué', 'hola', 'una foto', 'τι κάνεις']);
    // A word that only starts like an article, and an article alone, stay whole.
    expect(['lana', 'el', 'dziękuję'].map(courseKey)).toEqual(['lana', 'el', 'dziękuję']);
  });
});

describe('each course', () => {
  for (const [language, units] of Object.entries(COURSES) as [Language, readonly CourseUnit[]][]) {
    it(`${language}: is 24 units, twelve A1 then twelve A2, of about twenty words, with no word in two units`, () => {
      expect(units.length).toBe(24);
      expect(units.map((u) => u.level)).toEqual([...Array(12).fill('A1'), ...Array(12).fill('A2')]);
      expect(new Set(units.map((u) => u.id)).size).toBe(24);
      for (const u of units) expect(u.words.length, u.id).toBeGreaterThanOrEqual(18);
      const all = units.flatMap((u) => u.words.map(([w]) => courseKey(w)));
      expect(all.filter((w, i) => all.indexOf(w) !== i)).toEqual([]);
    });

    it(`${language}: says what each unit is for, as something the learner can do`, () => {
      expect(new Set(units.map((u) => u.goal)).size).toBe(24);
      for (const u of units) expect(u.goal, u.id).toMatch(/^[A-Z][^·—]*\.$/);
    });

    it(`${language}: teaches only points a pattern of its own practices, and frames it says as frames of their own`, () => {
      const patterns = Object.values(BUILTIN_PATTERNS[language] ?? {});
      for (const u of units) {
        for (const p of u.points) expect(patterns.some((x) => x.point === p), `${u.id} ${p}`).toBe(true);
        for (const f of u.frames ?? []) {
          expect(BUILTIN_PATTERNS[language]?.[f], `${u.id} ${f}`).toBeDefined();
          expect(BUILTIN_PATTERNS[language]?.[f]?.point, `${u.id} ${f}`).toBeUndefined();
        }
      }
    });

    it(`${language}: has taught the words a point's sentences are said with by the unit that teaches the point`, () => {
      const taught = new Set<string>();
      for (const u of units) {
        for (const [w] of u.words) taught.add(courseKey(w));
        for (const id of u.points) for (const w of GRAMMAR_POINTS.find((p) => p.id === id)!.words) expect(taught.has(courseKey(w)), `${id} ${w}`).toBe(true);
      }
    });

    it(`${language}: names a frame's step as skills.ts does`, () => {
      const ids = new Set(DRILL_STEPS.map((s) => s.id));
      for (const u of units) for (const f of u.frames ?? []) expect(ids.has(frameStepId(language, f)), f).toBe(true);
    });

    it(`${language}: lists tools that come in it, each once a unit, a mode only for Thai's script and a group its Hearing sounds has`, () => {
      for (const u of units) {
        expect(u.tools.length, u.id).toBeGreaterThan(0);
        const keys = u.tools.map((t) => `${t.tool}:${t.mode ?? ''}:${t.group ?? ''}`);
        expect(new Set(keys).size, u.id).toBe(keys.length);
        for (const t of u.tools) {
          expect(toolById(t.tool)?.languages, `${u.id} ${t.tool}`).toContain(language);
          // Only Thai's Reading the script has modes (ScriptTool reads every other language aloud).
          if (t.mode) expect([t.tool, language], `${u.id} ${t.mode}`).toEqual(['script', 'th']);
          if (t.group) {
            expect(t.tool, u.id).toBe('hearing');
            expect(HEARING[language]?.groups.map((g) => g.id), u.id).toContain(t.group);
          }
        }
      }
    });
  }

  it('orders the points as the units teach them', () => {
    expect(coursePointOrder('pl').slice(0, 6)).toEqual(['pl.present', 'pl.czy', 'pl.formal', 'pl.possessive', 'pl.vocative', 'pl.accusative']);
    expect(coursePosition('pl', 'pl.past')).toBe(11);
    expect(coursePosition('pl', 'pl.future')).toBe(17);
    // Modals have no card of their own: want-to, can and need-to are frames.
    expect(coursePosition('pl', 'pl.modals')).toBeUndefined();
    expect(coursePointOrder('th').slice(0, 6)).toEqual(['th.to_be', 'th.have', 'th.with', 'th.yes_no', 'th.negation', 'th.either']);
    // Each course's catalog levels are its order, so rotation and the Grammar dial (for a deck with no grammar cards yet) start the next point the course teaches.
    // Polish's modals, with no card, sit at the level where the course first uses them, in the café.
    const byLevel = (language: Language) => GRAMMAR_POINTS.filter((p) => p.language === language).sort((a, b) => a.level! - b.level!).map((p) => p.id);
    expect(coursePointOrder('th')).toEqual(byLevel('th'));
    expect(coursePointOrder('pl')).toEqual(byLevel('pl').filter((id) => id !== 'pl.modals'));
    // Russian's verbal adverbs are for reading, past what the course is for, so they have no card.
    // The last Spanish point (si tuviera) has a page and no card.
    expect(coursePointOrder('es')).toEqual(byLevel('es').filter((id) => id !== 'es.imperfect_subjunctive'));
    expect(coursePointOrder('fr')).toEqual(byLevel('fr'));
    expect(coursePointOrder('ru')).toEqual(byLevel('ru').filter((id) => id !== 'ru.gerund'));
    expect(coursePointOrder('th')).toHaveLength(47);
    // Keigo is for reading, as Russian's verbal adverbs are.
    expect(coursePointOrder('ja')).toEqual(byLevel('ja').filter((id) => id !== 'ja.keigo'));
    for (const l of NO_COURSE) expect(coursePointOrder(l), l).toEqual([]);
  });
});

describe('the unit a card belongs to', () => {
  it('is the one that teaches its point or sentence', () => {
    expect(courseUnitOf('pl', 'grammar-pl.present')).toBe(0);
    expect(courseUnitOf('pl', 'grammar-pl.accusative')!).toBeLessThan(courseUnitOf('pl', 'grammar-pl.negation')!);
    const [unit, frame] = COURSES.pl!.flatMap((u, i) => (u.frames ?? []).map((f) => [i, f] as const))[0];
    expect(courseUnitOf('pl', frameStepId('pl', frame))).toBe(unit);
    // A drill no unit teaches, and a language with no course.
    expect(courseUnitOf('pl', 'tense-pl-present')).toBeUndefined();
    for (const l of NO_COURSE) expect(courseUnitOf(l, 'grammar-pl.present'), l).toBeUndefined();
  });
});

describe('progress, read from the cards', () => {
  const hello = unitWords(0);

  it('finds the deck over the Tier subdecks, and matches words by headword whatever their case', () => {
    const notes = [word('a', 'Cześć'), word('b', 'tak', `${DECK}::Tier 2`), skill('s', 'grammar-pl.czy')];
    expect(courseDeck(notes, 'pl')).toBe(DECK);
    expect(courseDeck(notes, 'nb')).toBeUndefined();
    const p = courseProgress('pl', DECK, notes, [card('a', 'new'), card('b', 30)], NEVER)!;
    expect(p.units[0].inDeck).toBe(2);
    expect(p.units[0].words.find((w) => w.word === 'cześć')?.noteIds).toEqual(['a']);
    expect(p.units[0].settled).toBe(1);
    expect(p.units[0].points).toEqual([{ point: 'pl.present', state: 'none' }, { point: 'pl.czy', state: 'none' }, { point: 'pl.formal', state: 'none' }]);
    for (const l of NO_COURSE) expect(courseProgress(l, DECK, notes, [], NEVER), l).toBeUndefined();
  });

  it('reads a point or frame card as waiting, new, learning or settled, and none when there is no card', () => {
    const notes = [skill('g', 'grammar-pl.czy'), skill('f', frameStepId('pl', 'want-to'))];
    const at = (g: Card[], f: Card[]) => { const p = courseProgress('pl', DECK, notes, [...g, ...f], NEVER)!; return [p.units[0].points.find((x) => x.point === 'pl.czy')!.state, p.units[2].frames[0].state]; };
    expect(at([card('g', 'new', { suspended: true })], [])).toEqual(['waiting', 'none']);
    expect(at([card('g', 'learning')], [card('f', 'new')])).toEqual(['learning', 'new']);
    expect(at([card('g', 3)], [card('f', 9)])).toEqual(['learning', 'settled']);
  });

  it('calls a unit done once nine in ten of its words and its grammar have settled', () => {
    const notes = [...hello.map((w, i) => word(`w${i}`, w)), skill('g', 'grammar-pl.czy')];
    const settledWords = (n: number) => hello.map((_, i) => card(`w${i}`, i < n ? 10 : 'new'));
    const need = Math.ceil(hello.length * 0.9);
    // Only czy has a card here: a point with none (the present, pan and pani) doesn't hold the unit back.
    expect(courseProgress('pl', DECK, notes, [...settledWords(need), card('g', 10)], NEVER)!.units[0].done).toBe(true);
    expect(courseProgress('pl', DECK, notes, [...settledWords(need - 1), card('g', 10)], NEVER)!.units[0].done).toBe(false);
    expect(courseProgress('pl', DECK, notes, [...settledWords(hello.length), card('g', 'learning')], NEVER)!.units[0].done).toBe(false);
    // With no grammar card at all, nothing in Review could settle it, so it doesn't hold the unit back.
    const noGrammar = courseProgress('pl', DECK, notes.slice(0, -1), settledWords(need), NEVER)!;
    expect(noGrammar.units[0].done).toBe(true);
    expect(noGrammar.current).toBe(1);
  });

  it('moves on once nine in ten words and every grammar card have been answered, before they are learned', () => {
    const notes = [...hello.map((w, i) => word(`w${i}`, w)), skill('g', 'grammar-pl.czy')];
    const answered = (n: number) => hello.map((_, i) => card(`w${i}`, i < n ? 'learning' : 'new'));
    const need = Math.ceil(hello.length * 0.9);
    const read = (cards: Card[], of = notes) => courseProgress('pl', DECK, of, cards, NEVER)!;
    const on = read([...answered(need), card('g', 'learning')]);
    expect([on.current, on.units[0].done, unitMet(on.units[0]), unitMet(on.units[1])]).toEqual([1, false, true, false]);
    expect(read([...answered(need - 1), card('g', 'learning')]).current).toBe(0);
    expect(read([...answered(need), card('g', 'new')]).current).toBe(0);
    // A card the learner stopped is suspended for good, so it doesn't hold the unit back, and says so.
    const held = { ...card('g', 'new'), suspended: true };
    expect(read([...answered(need), held]).current).toBe(0);
    const stopped = read([...answered(need), held], notes.map((n) => (n.id === 'g' ? { ...n, tags: [...n.tags, 'skill::stopped'] } : n)));
    expect(stopped.current).toBe(1);
    expect(stopped.units[0].points.find((x) => x.point === 'pl.czy')!.state).toBe('stopped');
  });

  it('leaves behind a unit that gained a card or a few words once a later one is met', () => {
    const family = COURSES.pl![1].words.map(([w]) => w);
    const notes = [...hello.map((w, i) => word(`w${i}`, w)), ...family.map((w, i) => word(`f${i}`, w)), skill('new', 'frames-pl-my-name-is')];
    const read = (known: number, familyState: 'learning' | 'new') => courseProgress('pl', DECK, notes, [
      ...hello.map((_, i) => card(`w${i}`, i < known ? 'learning' : 'new')), ...family.map((_, i) => card(`f${i}`, familyState)), card('new', 'new')], NEVER)!;
    const past = read(hello.length - 6, 'learning');
    expect([past.current, unitMet(past.units[0]), past.units[0].done, unitShare(past.units[0])]).toEqual([2, true, false, 1]);
    // Still in it: no later unit is met, or too few of its words are known.
    expect(read(hello.length, 'new').current).toBe(0);
    expect(read(Math.floor(hello.length / 2), 'learning').current).toBe(0);
  });

  it('keeps a finished unit finished when a word or its grammar card is forgotten later, but not one reset to new', () => {
    const notes = [...hello.map((w, i) => word(`w${i}`, w)), skill('g', 'grammar-pl.czy')];
    const was = [...hello.map((_, i) => card(`w${i}`, 10)), card('g', 10)];
    const once = new Set(was.map((c) => c.id));
    const slipped = (n: number, state: number) => was.map((c, i): Card => (i < n || c.noteId === 'g' ? { ...c, sched: { ...c.sched, state, scheduledDays: state === 0 ? 0 : 1 } } : c));
    const read = (cards: Card[], settled = once) => courseProgress('pl', DECK, notes, cards, settled)!;
    expect(read(slipped(5, 3)).units[0]).toMatchObject({ done: true, settled: hello.length });
    expect(read(slipped(5, 3)).current).toBe(1);
    expect(read(slipped(5, 3)).units[0].points.find((x) => x.point === 'pl.czy')!.state).toBe('settled');
    // Without the history, the unit went back to not being done, though the course doesn't go back to it.
    expect(read(slipped(5, 3), new Set())).toMatchObject({ current: 1 });
    expect(read(slipped(5, 3), new Set()).units[0].done).toBe(false);
    // Forget starts a card over.
    expect(read(slipped(5, 0)).units[0]).toMatchObject({ done: false, settled: hello.length - 5 });
  });

  it("wants the first unit's unstarted words, then the next unit's once every word of it is started", () => {
    const notes = [word('a', 'cześć'), word('b', 'tak'), word('c', 'rodzina'), word('d', 'mama'), word('z', 'zebra')];
    const first = courseProgress('pl', DECK, notes, [card('a', 'learning'), card('b', 'new'), card('c', 'new'), card('d', 'new'), card('z', 'new')], NEVER)!;
    expect(wordsUnit(first)?.unit.id).toBe('pl-hello');
    expect([...courseWordsWanted(first)]).toEqual(['b']);
    // Started is enough: the next unit's words don't wait for these to settle.
    const next = courseProgress('pl', DECK, notes, [card('a', 'learning'), card('b', 'learning'), card('c', 'new'), card('d', 'new'), card('z', 'new')], NEVER)!;
    expect(wordsUnit(next)?.unit.id).toBe('pl-family');
    expect([...courseWordsWanted(next)].sort()).toEqual(['c', 'd']);
    expect([...courseWordsWanted(undefined)]).toEqual([]);
    // A word that can't come up doesn't hold the next unit back: every card of it suspended, or one of the skills' own words.
    const stuck = [card('a', 'learning'), { ...card('b', 'new'), suspended: true }, card('c', 'new'), card('d', 'new')];
    expect(wordsUnit(courseProgress('pl', DECK, notes, stuck, NEVER)!)?.unit.id).toBe('pl-family');
    const number = notes.map((n) => (n.id === 'b' ? { ...n, tags: [...n.tags, 'skill::words'] } : n));
    expect(wordsUnit(courseProgress('pl', DECK, number, [card('a', 'learning'), card('b', 'new'), card('c', 'new')], NEVER)!)?.unit.id).toBe('pl-family');
    expect([...courseWordsIn(notes, [card('a', 'learning'), card('b', 'new')])]).toEqual(['b']);
  });

  it('counts its Listening and Replying cards toward being done once they are in the deck, and never toward moving on', () => {
    const [hello] = POLISH_COURSE;
    const words = unitWords(0).map((w) => word(w, w));
    const talks = [skill('l', `listening-${hello.id}`), skill('r', `replying-${hello.id}`)];
    const read = (l: Card, r: Card) => courseProgress('pl', DECK, [...words, ...talks], [...words.map((n) => card(n.id, 10)), l, r], NEVER)!.units[0];
    expect(read(card('l', 10), card('r', 10))).toMatchObject({ done: true, talks: [{ kind: 'listening', state: 'settled' }, { kind: 'replying', state: 'settled' }] });
    const waiting = read(card('l', 10), card('r', 'new', { suspended: true }));
    expect([waiting.done, waiting.talks[1].state, unitMet(waiting)]).toEqual([false, 'waiting', true]);
    expect(courseProgress('pl', DECK, words, words.map((n) => card(n.id, 10)), NEVER)!.units[0]).toMatchObject({ done: true, talks: [{ state: 'none' }, { state: 'none' }] });
  });

  it('says which units have had their words started, a unit behind the learner by the lower share', () => {
    const share = (i: number, of: number) => unitWords(i).slice(0, Math.ceil(unitWords(i).length * of));
    expect(unitsStarted('pl', []).some(Boolean)).toBe(false);
    expect(unitsStarted('pl', share(0, 0.5)).slice(0, 2)).toEqual([false, false]);
    expect(unitsStarted('pl', unitWords(0)).slice(0, 2)).toEqual([true, false]);
    // A learner already in Unit 3 isn't held up by the words of Unit 1 the deck never had.
    expect(unitsStarted('pl', [...share(0, 0.8), ...unitWords(2)]).slice(0, 3)).toEqual([true, false, true]);
    expect(unitsStarted('en', ['hello'])).toEqual([]);
  });

  it("knows a Listening or Replying card's unit, and the unit's title", () => {
    expect(courseUnitOf('pl', `replying-${POLISH_COURSE[1].id}`)).toBe(1);
    expect(courseUnitOf('th', `replying-${POLISH_COURSE[1].id}`)).toBeUndefined();
    expect(unitTitleOf('pl', POLISH_COURSE[1].id)).toBe('Unit 2: Family');
    expect(unitTitleOf('pl', 'pl-gone')).toBeUndefined();
  });

  it("offers the words the deck lacks from the first unit not done on, in course order, and none from a unit that's done", () => {
    const notes = [word('a', 'tak')];
    const p = courseProgress('pl', DECK, notes, [card('a', 'new')], NEVER)!;
    const offered = courseSuggestions(p, { limit: 1000 });
    expect(offered[0]).toEqual({ word: 'cześć', meaning: 'hi; bye', unit: 'pl-hello', unitTitle: 'Unit 1: Hello' });
    expect(offered.some((w) => w.word === 'tak')).toBe(false);
    expect(offered.length).toBe(POLISH_COURSE.flatMap((u) => u.words).length - 1);
    expect(courseSuggestions(p).length).toBe(60);
    expect(courseSuggestions(undefined)).toEqual([]);
    // A unit the course has moved on from can still lack a word.
    expect(courseSuggestions({ ...p, current: 1 }, { limit: 1 })[0].unit).toBe('pl-hello');
    expect(courseSuggestions({ ...p, units: p.units.map((u, i) => (i ? u : { ...u, done: true })) }, { limit: 1 })[0].unitTitle).toBe('Unit 2: Family');
  });

  it("puts the words of the unit it was opened from first, so an earlier unit's never push them past the limit", () => {
    const p = courseProgress('pl', DECK, [], [], NEVER)!;
    const family = POLISH_COURSE.find((u) => u.id === 'pl-family')!.words.length;
    const offered = courseSuggestions(p, { opened: 'pl-family', limit: family + 1 });
    expect(offered.map((w) => w.unit)).toEqual([...Array(family).fill('pl-family'), 'pl-hello']);
  });

  it("measures how much of a unit has been answered, against the share it needs, with its grammar card as one word", () => {
    const notes = [...hello.map((w, i) => word(`w${i}`, w)), skill('g', 'grammar-pl.czy')];
    const at = (n: number, g: Card) => courseProgress('pl', DECK, notes, [...hello.map((_, i) => card(`w${i}`, i < n ? 'learning' : 'new')), g], NEVER)!.units[0];
    expect(unitShare(at(0, card('g', 'new')))).toBe(0);
    const need = Math.ceil(hello.length * 0.9);
    expect(unitShare(at(9, card('g', 10)))).toBeCloseTo(10 / (need + 1));
    expect(unitShare(at(hello.length, card('g', 'new')))).toBeCloseTo(need / (need + 1));
    expect(unitShare(at(need, card('g', 'learning')))).toBe(1);
  });

  it('counts the grammar points settled, each once', () => {
    const notes = [skill('g', 'grammar-pl.czy'), skill('h', 'grammar-pl.past')];
    expect(pointsSettled(courseProgress('pl', DECK, notes, [card('g', 10), card('h', 'learning')], NEVER)!)).toEqual({ settled: 1, of: coursePointOrder('pl').length });
  });

  it('lists a course for each language with one and notes in the collection', () => {
    expect(coursesIn([word('a', 'tak')], [], NEVER).map((p) => p.language)).toEqual(['pl']);
    for (const l of NO_COURSE) expect(coursesIn([omniNote({ Language: LANGUAGES[l].name })], [], NEVER), l).toEqual([]);
    expect(Object.keys(COURSES)).toEqual(['de', 'el', 'es', 'fr', 'ja', 'nb', 'pl', 'ru', 'th']);
  });

  it("are the languages Read & Listen's grammar follows grammar cards in (COURSE_LANGUAGES in its languages.py)", () => {
    const source = readFileSync(new URL('../../server/reader/src/franki_reader/languages.py', import.meta.url), 'utf8');
    const listed = /COURSE_LANGUAGES[^=]*= frozenset\(\s*\{([^}]*)\}\s*\)/.exec(source)?.[1];
    expect(listed?.match(/"(\w+)"/g)?.map((l) => l.slice(1, -1)).sort()).toEqual(Object.keys(COURSES).sort());
  });
});
