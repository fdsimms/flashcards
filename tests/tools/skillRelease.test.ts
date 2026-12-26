import { describe, expect, it } from 'vitest';
import { DRILL_MAX_INTERVAL_DAYS, FORMS_MAX_INTERVAL_DAYS } from '../../src/core/skillTag';
import type { Card, Note } from '../../src/core/types';
import { newSchedState } from '../../src/core/scheduler';
import { COURSES } from '../../src/tools/courses';
import { neededByCard, planSkillRelease, skillCardStates } from '../../src/tools/skillRelease';

/** What a review session does to the skill cards when it opens, worked out from the cards and notes (`useSkillRelease` writes it). */
const NOW = new Date(2026, 10, 11, 12);
const DECK = 'Polish';

const drill = (id: string, step: string, tags: string[] = []): Note => ({
  id, deck: `${DECK}::Skills`, model: 'Basic', fields: { Front: step, Back: '' }, tags: ['skill', `skill::drill::${step}`, 'skill::lang::pl', ...tags],
});
const food = (id: string, entry: string): Note => ({
  id, deck: DECK, model: 'Omnilanguage', tags: ['cat::food', 'en::count'],
  fields: { Entry: entry, Meaning: entry, Language: 'polish', Gender: 'f', Forms: `accusative · singular: ${entry}` },
});
const card = (noteId: string, over: Partial<Card> = {}): Card => ({ id: `c-${noteId}`, noteId, kind: 'forward', sched: newSchedState(NOW), ...over } as Card);
/** A card on review, last scheduled `days` out and due in `dueIn` days. */
const reviewed = (days: number, dueIn = days): Partial<Card> => ({
  sched: { ...newSchedState(NOW), state: 2, scheduledDays: days, stability: days, difficulty: 5, reps: 4, due: new Date(2026, 10, 11 + dueIn, 12).toISOString(), lastReview: new Date(2026, 10, 11 + dueIn - days, 12).toISOString() },
});
const FOODS = ['zupa', 'kawa', 'herbata', 'woda', 'sałatka'].map((w) => food(w, w));

const plan = (notes: Note[], cards: Card[], paused = false, perDay = 1) =>
  planSkillRelease({ cards, notes: new Map(notes.map((n) => [n.id, n])), paused: () => paused, drills: { perDay: () => perDay }, now: NOW, dayStartsAtHour: 4 });
const ids = (cards: readonly Card[]) => cards.map((c) => c.id);

describe('planSkillRelease', () => {
  describe('Listening and Replying cards', () => {
    const unitWords = (i: number) => COURSES.pl![i].words.map(([w]): Note => ({ id: w, deck: DECK, model: 'Omnilanguage', tags: [], fields: { Entry: w, Meaning: w, Language: 'polish' } }));
    const [first, second] = COURSES.pl!.map((u) => u.id);
    const talks = [drill('l1', `listening-${first}`), drill('r1', `replying-${first}`), drill('l2', `listening-${second}`)];
    const words = [...unitWords(0), ...unitWords(1)];
    const release = (started: Note[], over: Record<string, Partial<Card>> = {}, haveTalks?: (stepId: string) => boolean) => {
      const have = new Set(started.map((n) => n.id));
      const cards = [...talks.map((n) => card(n.id, { suspended: true, ...over[n.id] })), ...words.map((n) => card(n.id, have.has(n.id) ? reviewed(1) : {}))];
      const notes = new Map([...talks, ...words].map((n) => [n.id, n]));
      return planSkillRelease({ cards, notes, paused: () => false, drills: { perDay: () => 1 }, haveTalks, now: NOW, dayStartsAtHour: 4 });
    };

    it('start once their unit\'s words have been started, one of each kind at a time', () => {
      expect(release([])).toBeUndefined();
      expect(ids(release(unitWords(0))!.release)).toEqual(['c-l1', 'c-r1']);
      expect(ids(release(words)!.release)).toEqual(['c-l1', 'c-r1']);
      const underway = { suspended: false, ...reviewed(3) };
      expect(ids(release(words, { l1: underway, r1: underway })!.release)).toEqual(['c-l2']);
      // The one before is in Review and hasn't been answered yet.
      expect(release(words, { l1: { suspended: false }, r1: underway })).toBeUndefined();
    });

    it('wait until this phone has something for them to ask', () => {
      expect(ids(release(unitWords(0), {}, (id) => id.startsWith('replying'))!.release)).toEqual(['c-r1']);
    });

    it('go back to waiting if never started, and stay once they have been', () => {
      expect(ids(release([], { l1: { suspended: false } })!.hold)).toEqual(['c-l1']);
      expect(release([], { l1: { suspended: false, ...reviewed(3) } })).toBeUndefined();
    });
  });

  it('releases a sentence frame once five words it takes are a week out, and not at four', () => {
    const frame = drill('f', 'frames-pl-how-much');
    const words = (settled: number) => FOODS.map((n, i) => card(n.id, i < settled ? reviewed(8) : reviewed(3)));
    expect(plan([frame, ...FOODS], [card('f', { suspended: true }), ...words(4)])).toBeUndefined();
    expect(ids(plan([frame, ...FOODS], [card('f', { suspended: true }), ...words(5)])!.release)).toEqual(['c-f']);
  });

  it('holds back a running frame whose words are no longer known, but not at the three it can still ask', () => {
    const frame = drill('f', 'frames-pl-how-much');
    const words = (settled: number) => FOODS.map((n, i) => card(n.id, i < settled ? reviewed(8) : reviewed(3)));
    expect(plan([frame, ...FOODS], [card('f', { suspended: false }), ...words(3)])).toBeUndefined();
    expect(ids(plan([frame, ...FOODS], [card('f', { suspended: false }), ...words(2)])!.hold)).toEqual(['c-f']);
  });

  it('holds back θα, never started, until the simple past is known well, and says what it waits for', () => {
    const greek = (id: string, step: string): Note => ({ ...drill(id, step), deck: 'Greek::Skills', tags: ['skill', `skill::drill::${step}`, 'skill::lang::el'] });
    const verb = (entry: string, past: string, future: string): Note => ({
      id: entry, deck: 'Greek', model: 'Omnilanguage', tags: ['cat::task'],
      fields: { Entry: entry, Meaning: 'to write', Language: 'greek', Forms: `present · εγώ: ${entry}<br>past · εγώ: ${past}<br>future · εγώ: ${future}` },
    });
    const verbs = [['γράφω', 'έγραψα', 'θα γράψω'], ['παίζω', 'έπαιξα', 'θα παίξω'], ['τρέχω', 'έτρεξα', 'θα τρέξω'], ['χορεύω', 'χόρεψα', 'θα χορέψω'], ['πλένω', 'έπλυνα', 'θα πλύνω']].map(([entry, past, future]) => verb(entry, past, future));
    const notes = [greek('past', 'grammar-el.past'), greek('tha', 'grammar-el.tha'), ...verbs];
    const cards = (past: Partial<Card>, tha: Partial<Card>) => [card('past', past), card('tha', tha), ...verbs.map((n) => card(n.id, reviewed(8)))];
    const needs = (list: Card[]) => neededByCard(skillCardStates({ cards: list, notes: new Map(notes.map((n) => [n.id, n])), paused: () => false }));

    expect(ids(plan(notes, cards(reviewed(3), { suspended: false }))!.hold)).toEqual(['c-tha']);
    expect(needs(cards(reviewed(3), { suspended: true })).get('c-tha')).toEqual(['el.past']);
    expect(plan(notes, cards(reviewed(3), { suspended: true }))).toBeUndefined();
    expect(ids(plan(notes, cards(reviewed(7), { suspended: true }))!.release)).toEqual(['c-tha']);
    // Once started it isn't suspended. Not yet settled, it's held out of reviews (`heldForGrammar`) and Skill cards says why.
    expect(plan(notes, cards(reviewed(2), { suspended: false, ...reviewed(2) }))).toBeUndefined();
    expect(needs(cards(reviewed(2), { suspended: false, ...reviewed(2) })).get('c-tha')).toEqual(['el.past']);
    // Settled itself, forgetting the simple past doesn't take it away.
    expect(needs(cards(reviewed(2), { suspended: false, ...reviewed(8) })).size).toBe(0);
  });

  it('holds back a lesson never started until each word its sentences are said with has been answered once', () => {
    const thai = (id: string, step: string): Note => ({ ...drill(id, step), deck: 'Thai::Skills', tags: ['skill', `skill::drill::${step}`, 'skill::lang::th'] });
    const word = (entry: string, ...tags: string[]): Note => ({ id: entry, deck: 'Thai', model: 'Omnilanguage', tags, fields: { Entry: entry, Meaning: 'bag', Language: 'thai', Transliteration: 'x' } });
    const things = ['กระเป๋า', 'กุญแจ', 'หนังสือ', 'แก้ว'].map((w) => word(w, 'cat::thing', 'en::count'));
    const notes = [thai('where', 'grammar-th.location'), thai('will', 'grammar-th.future'), word('ใน'), word('บน'), word('ใต้'), ...things, ...['ไป', 'กิน', 'นอน', 'ดู'].map((w) => ({ ...word(w, 'cat::action'), fields: { Entry: w, Meaning: 'to go', Language: 'thai', Transliteration: 'x' } }))];
    const cards = (where: Partial<Card>, inside?: Partial<Card>) => [card('where', where), card('will', { suspended: true }), ...notes.slice(2).flatMap((n) => (n.id !== 'ใน' ? [card(n.id, reviewed(8))] : inside ? [card(n.id, inside)] : []))];
    const state = (list: Card[]) => skillCardStates({ cards: list, notes: new Map(notes.map((n) => [n.id, n])), paused: () => false }).find((s) => s.card.id === 'c-where')!.state;

    expect(ids(plan(notes, cards({ suspended: false }, {}))!.hold)).toEqual(['c-where']);
    expect(state(cards({ suspended: true }, {}))).toMatchObject({ missing: ['ใน'], coming: true });
    // The deck has the word to learn, so the next unit's lesson waits for this one.
    expect(plan(notes, cards({ suspended: true }, {}))).toBeUndefined();
    // Answered once is enough: its lesson explains it.
    expect(ids(plan(notes, cards({ suspended: true }, { sched: { ...newSchedState(NOW), state: 1 } }))!.release)).toEqual(['c-where']);
    // With no note for it in the deck, it says so and holds nothing else back.
    expect(state(cards({ suspended: true }))).toMatchObject({ missing: ['ใน'], coming: false });
    expect(ids(plan(notes, cards({ suspended: true }))!.release)).toEqual(['c-will']);
    // A lesson already answered stays.
    expect(plan(notes, cards({ suspended: false, ...reviewed(2) }, {}))?.hold ?? []).toEqual([]);
  });

  it('leaves the skill cards of a paused deck alone', () => {
    const frame = drill('f', 'frames-pl-how-much');
    expect(plan([frame, ...FOODS], [card('f', { suspended: true }), ...FOODS.map((n) => card(n.id, reviewed(8)))], true)).toBeUndefined();
  });

  it("covers a frame a running grammar point asks, and doesn't release it as well", () => {
    // "Lubię _" is the accusative point's, so its own card gives way to the point's.
    const frame = drill('f', 'frames-pl-like');
    const point = drill('p', 'grammar-pl.accusative');
    const got = plan([frame, point, ...FOODS], [card('f', { suspended: true }), card('p'), ...FOODS.map((n) => card(n.id, reviewed(8)))])!;
    expect(ids(got.cover)).toEqual(['c-f']);
    expect(got.release).toEqual([]);
  });

  it('takes the covered tag off a frame no point asks', () => {
    const frame = drill('f', 'frames-pl-how-much', ['skill::covered']);
    const got = plan([frame, ...FOODS], [card('f', { suspended: true }), ...FOODS.map((n) => card(n.id, reviewed(8)))])!;
    expect(ids(got.uncover)).toEqual(['c-f']);
    expect(ids(got.release)).toEqual(['c-f']);
  });

  it('brings a running drill due more than a week out into the week, but not a frame of one sentence', () => {
    const numbers = drill('n', 'numbers-10');
    const words = ['jeden', 'dwa', 'trzy', 'cztery', 'pięć', 'sześć', 'siedem', 'osiem', 'dziewięć', 'dziesięć'].map((w) => food(w, w));
    const known = words.map((n) => card(n.id, reviewed(8)));
    const far = (over: Partial<Card>) => ids(plan([numbers, ...words], [card('n', { suspended: false, ...over }), ...known])?.far.find((f) => f.days === DRILL_MAX_INTERVAL_DAYS)?.cards ?? []);
    expect(far(reviewed(30, 5))).toEqual([]);
    expect(far(reviewed(30, 20))).toEqual(['c-n']);
    const frame = drill('f', 'frames-pl-how-much');
    expect(plan([frame, ...FOODS], [card('f', { suspended: false, ...reviewed(30, 20) }), ...FOODS.map((n) => card(n.id, reviewed(8)))])).toBeUndefined();
  });

  it('brings a grammar point that changes the word within a month, and leaves a review already within it', () => {
    const accusative = drill('a', 'grammar-pl.accusative');
    const far = (days: number) => plan([accusative, ...FOODS], [card('a', { suspended: false, ...reviewed(days) }), ...FOODS.map((n) => card(n.id, reviewed(8)))])?.far.map((f) => ({ days: f.days, cards: ids(f.cards) })) ?? [];
    expect(far(28)).toEqual([]);
    expect(far(80)).toEqual([{ days: FORMS_MAX_INTERVAL_DAYS, cards: ['c-a'] }]);
  });

  it('runs Ear training\'s ladder beside the languages\', whatever deck its cards are in', () => {
    const ear = (id: string, tags: string[] = []): Note => ({ id, deck: 'Ear training', model: 'Basic', fields: { Front: id, Back: '' }, tags: ['skill', `skill::drill::ear-chords-${id}`, ...tags] });
    const notes = [ear('main'), ear('six-minor'), ear('key')];
    const cards = (second: Partial<Card>, first: Partial<Card> = reviewed(7)) => [card('main', first), card('six-minor', second), card('key', { suspended: true })];
    const got = (p: ReturnType<typeof plan>) => p && { release: ids(p.release), cover: ids(p.cover), far: ids(p.far.flatMap((f) => f.cards)) };
    expect(got(plan(notes, cards(reviewed(4), reviewed(4))))).toBeUndefined();
    expect(got(plan(notes, cards({ suspended: true })))).toEqual({ release: ['c-six-minor'], cover: [], far: [] });
    expect(got(plan(notes, cards({ suspended: true }), true))).toBeUndefined();
    expect(got(plan(notes, cards(reviewed(7))))).toEqual({ release: ['c-key'], cover: ['c-main'], far: [] });
    // Answered in Anki, which doesn't know the weekly cap.
    expect(got(plan(notes, cards(reviewed(4), reviewed(30, 20))))).toEqual({ release: [], cover: [], far: ['c-main'] });
  });
});
