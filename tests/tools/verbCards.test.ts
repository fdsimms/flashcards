import { describe, expect, it } from 'vitest';
import type { PracticeRecord, WordForm } from '../../src/core/forms';
import { newSchedState } from '../../src/core/scheduler';
import { SKILL_LEARNED_TAG } from '../../src/core/skillTag';
import type { Card, Note } from '../../src/core/types';
import { drillTags } from '../../src/tools/skills';
import type { TenseVerb } from '../../src/tools/tenseCards';
import {
  VERB_CARDS_A_DAY, isFirstTier, planVerbCards, runningTenses, startedToday, verbCardDraft, refreshedFront, verbCardOf, verbCardQuestions, verbCardTenses, verbCardsWanted, verbLearned, verbReleases,
  type VerbCardInput, type VerbCardState,
} from '../../src/tools/verbCards';
import { NOW } from '../support/fixtures';

const H = 4;

/** A seeded random, so shuffles are the same every run. */
function seeded(seed = 1) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const form = (key: string, answers: string[], irregular = false): WordForm => {
  const [group, label] = key.split(' · ');
  return { key, group, label, answers, ...(irregular ? { irregular } : {}) };
};
const verb = (noteId: string, forms: WordForm[]): TenseVerb => ({ noteId, entry: noteId, meaning: `to ${noteId}`, forms });

const tener = verb('tener', [
  form('present · yo', ['tengo'], true), form('present · tú', ['tienes'], true), form('present · nosotros', ['tenemos']),
  form('preterite · yo', ['tuve'], true), form('preterite · él', ['tuvo'], true), form('preterite · nosotros', ['tuvimos'], true),
]);
const hablar = verb('hablar', [form('present · yo', ['hablo']), form('preterite · yo', ['hablé'])]);
const ir = verb('ir', [form('present · yo', ['voy'], true)]);
// A Polish noun: its genitive drops the stem's e (psa), so it's marked irregular; its nominative singular is never asked.
const pies = verb('pies', [
  form('nominative · singular', ['pies']), form('nominative · plural', ['psy'], true),
  form('genitive · singular', ['psa'], true), form('genitive · plural', ['psów'], true), form('accusative · singular', ['psa'], true),
]);
const kot = verb('kot', [form('nominative · singular', ['kot']), form('genitive · singular', ['kota']), form('accusative · singular', ['kota'])]);

const at = (day: number, h = 12) => new Date(2026, 10, day, h);
const rec = (noteId: string, key: string, correct: boolean, day: number): PracticeRecord => ({ noteId, key, correct, practicedAt: at(day).toISOString() });

describe('a verb card', () => {
  it('is written suspended, tagged with its verb and language, and read back from its tags', () => {
    const d = verbCardDraft('es', 'Spanish', tener);
    expect(d.suspended).toBe(true);
    expect(d.fields.Front).toContain('Spanish · Verbs: tener');
    expect(verbCardOf(d.tags)).toEqual({ wordNoteId: 'tener', language: 'es', kind: 'verb' });
    expect(verbCardOf(['skill', 'skill::lang::es'])).toBeUndefined();
  });

  it('names the forms to say when it has the verb, and says how many when it only has a note id', () => {
    expect(verbCardDraft('es', 'Spanish', { noteId: 'tener', entry: 'tener' }).fields.Front).toContain('Say 3 irregular forms of this verb aloud');
    const named = verbCardDraft('es', 'Spanish', tener).fields.Front;
    expect(named).toContain('Say these irregular forms aloud: present yo, present tú.');
    expect(named).not.toContain('lately');
    expect(verbCardOf(['skill::verb::x', 'skill::lang::es'])).toBeUndefined();
  });

  it('rewrites an old self-check line, naming the forms when the word is known, and leaves an edited card alone', () => {
    const front = (check: string) => `<div><b>Spanish · Verbs: tener</b></div><div>${check}</div>`;
    const old = front('Say the forms of it you missed lately, or three you rarely use, then check them.');
    expect(refreshedFront(old, 'es', tener, 'verb')).toBe(front('Say these irregular forms aloud: present yo, present tú. Then check each against its word card.'));
    expect(refreshedFront(old, 'es', undefined, 'verb')).toBe(front('Say 3 irregular forms of this verb aloud, then check each against its word card.'));
    expect(refreshedFront(front('Say tener in a sentence.'), 'es', tener, 'verb')).toBeUndefined();
    expect(refreshedFront(refreshedFront(old, 'es', tener, 'verb')!, 'es', tener, 'verb')).toBeUndefined();
  });

  it('asks irregular forms of the tenses reached, the ones owed after a miss first, then the ones never asked', () => {
    const history = [rec('tener', 'present · yo', true, 1), rec('tener', 'present · tú', true, 2), rec('tener', 'preterite · él', false, 3)];
    const qs = verbCardQuestions('es', tener, ['present', 'preterite'], history, H, seeded());
    expect(qs.map((q) => q.key)).toEqual(['preterite · él', expect.stringMatching(/^preterite · (yo|nosotros)$/), expect.stringMatching(/^preterite · (yo|nosotros)$/)]);
    expect(qs.every((q) => q.irregular)).toBe(true);
    // Only the present reached: only its irregular forms, never the regular nosotros.
    expect(verbCardQuestions('es', tener, ['present'], [], H, seeded()).map((q) => q.key).sort()).toEqual(['present · tú', 'present · yo']);
  });

  it('asks the first tense and the ones whose tense cards are running', () => {
    expect(verbCardTenses('es', new Set(['imperfect']))).toEqual(['present', 'imperfect']);
    const tenseNote = (id: string, tense: string): Note => ({ id, deck: 'Español::Skills', model: 'Basic', fields: {}, tags: drillTags(`tense-es-${tense}`, 'es') });
    const notes = [tenseNote('p', 'present'), tenseNote('q', 'preterite'), { ...tenseNote('i', 'imperfect'), tags: [...drillTags('tense-es-imperfect', 'es'), 'skill::stopped'] }];
    const cards = [{ noteId: 'p', suspended: false, retired: false }, { noteId: 'q', suspended: true, retired: false }, { noteId: 'i', suspended: false, retired: false }];
    expect([...runningTenses(notes, cards, 'Español')]).toEqual(['present']);
  });
});

describe('which verbs get one', () => {
  it('a verb missed on an irregular form (latest first), then the first tier\'s irregular verbs, never one that has a card', () => {
    const history = [rec('ir', 'present · yo', false, 5), rec('tener', 'preterite · yo', false, 6), rec('hablar', 'present · yo', false, 7)];
    expect(verbCardsWanted('es', [tener, hablar, ir], history, new Set(), () => false).map((v) => v.noteId)).toEqual(['tener', 'ir']);
    expect(verbCardsWanted('es', [tener, hablar, ir], [], new Set(), () => true).map((v) => v.noteId)).toEqual(['tener', 'ir']);
    expect(verbCardsWanted('es', [tener, hablar, ir], history, new Set(['tener']), () => false).map((v) => v.noteId)).toEqual(['ir']);
  });
  it('knows a first tier deck', () => {
    expect([isFirstTier('Español::Tier 1'), isFirstTier('Español::Tier 2'), isFirstTier('Tier 1')]).toEqual([true, false, false]);
  });
});

describe('releasing them a couple a day', () => {
  const st = (id: string, over: Partial<VerbCardState> = {}): VerbCardState => ({ id, language: 'es', suspended: true, fresh: true, startedToday: false, setAside: false, paused: false, order: Number(id.slice(1)), ...over });
  it('releases up to the day\'s allowance, oldest first, less the ones released or started today', () => {
    expect(verbReleases([st('c3'), st('c1'), st('c2')])).toEqual(['c1', 'c2']);
    expect(VERB_CARDS_A_DAY).toBe(2);
    expect(verbReleases([st('c1'), st('c2'), st('c0', { suspended: false })])).toEqual(['c1']);
    expect(verbReleases([st('c1'), st('c0', { suspended: false, fresh: false, startedToday: true }), st('c9', { suspended: false, fresh: false, startedToday: true })])).toEqual([]);
    expect(verbReleases([st('c1', { paused: true }), st('c2', { setAside: true })])).toEqual([]);
    expect(verbReleases([st('c1'), st('c2', { language: 'pl' })])).toEqual(['c1', 'c2']);
  });
  it('counts a card as started today while it is in its first learning steps and was answered today', () => {
    const sched = { ...newSchedState(NOW), state: 1, lastReview: at(11, 9).toISOString() };
    expect(startedToday({ sched }, at(11, 20), H)).toBe(true);
    // 2 AM is still the 10th's study day.
    expect(startedToday({ sched: { ...sched, lastReview: at(11, 2).toISOString() } }, at(11, 20), H)).toBe(false);
    expect(startedToday({ sched: { ...sched, state: 2 } }, at(11, 20), H)).toBe(false);
  });
});

describe('setting one aside', () => {
  const log = (days: number[], rating: 1 | 2 | 3 | 4 = 3) => days.map((d) => ({ rating, reviewedAt: new Date(2026, 0, 1 + d, 12).toISOString() }));
  const right = [rec('tener', 'preterite · yo', true, 1), rec('tener', 'preterite · él', true, 1)];
  it('once every form it asks was right and its last three answers were Good, each three weeks or more apart', () => {
    expect(verbLearned(['preterite · yo', 'preterite · él'], right, log([0, 21, 42, 63]))).toBe(true);
    expect(verbLearned(['preterite · yo', 'preterite · él'], right.slice(0, 1), log([0, 21, 42, 63]))).toBe(false);
    expect(verbLearned(['preterite · yo', 'preterite · él'], right, log([0, 21, 42, 60]))).toBe(false);
    expect(verbLearned(['preterite · yo', 'preterite · él'], right, [...log([0, 21, 42]), ...log([63], 2)])).toBe(false);
    expect(verbLearned(['preterite · yo', 'preterite · él'], right, log([21, 42, 63]))).toBe(false);
    expect(verbLearned([], right, log([0, 21, 42, 63]))).toBe(false);
  });
});

describe('one pass', () => {
  const note = (id: string, deck: string, tags: string[], fields: Record<string, string> = {}): Note => ({ id, deck, model: 'Basic', fields, tags });
  const card = (id: string, noteId: string, over: Partial<Card['sched']> = {}, suspended = false): Card =>
    ({ id, noteId, kind: 'forward', suspended, retired: false, sched: { ...newSchedState(NOW), ...over } } as Card);
  const base = (notes: Note[], cards: Card[], over: Partial<VerbCardInput> = {}): VerbCardInput => ({
    notes: new Map(notes.map((n) => [n.id, n])), cards, practice: [], now: at(11), dayStartsAtHour: H,
    settingsOf: () => ({ on: true, auto: true, off: [] }), logOf: () => [], verbsIn: () => [tener, ir, hablar], languageOf: () => 'es', ...over,
  });
  const tense = note('t', 'Español::Skills', drillTags('tense-es-present', 'es'));
  const tierOne = [note('tener', 'Español::Tier 1', []), note('ir', 'Español::Tier 1', []), note('hablar', 'Español::Tier 1', [])];

  it('adds the first tier\'s irregular verbs, only as many as keep two waiting, where the deck adds cards on its own', () => {
    const plan = planVerbCards(base([tense, ...tierOne], [card('tc', 't')]));
    expect(plan.add.map((a) => [a.skillsDeck, a.verb.noteId])).toEqual([['Español::Skills', 'tener'], ['Español::Skills', 'ir']]);
    expect(planVerbCards(base([tense, ...tierOne], [card('tc', 't')], { settingsOf: () => ({ on: true, auto: false, off: [] }) })).add).toEqual([]);
    expect(planVerbCards(base([tense, ...tierOne], [card('tc', 't')], { settingsOf: () => ({ on: true, auto: true, off: ['tenses'] }) })).add).toEqual([]);
    // No tense cards in the deck: no verb cards either.
    expect(planVerbCards(base(tierOne, [])).add).toEqual([]);
    const waiting = note('v1', 'Español::Skills', verbCardDraft('es', 'Spanish', tener).tags);
    const plan2 = planVerbCards(base([tense, ...tierOne, waiting], [card('tc', 't'), card('vc', 'v1', {}, true)]));
    expect(plan2.add.map((a) => a.verb.noteId)).toEqual(['ir']);
    expect(plan2.release).toEqual(['vc']);
  });

  it('sets aside a verb card whose verb is learned, and releases nothing in a paused deck', () => {
    const verbNote = note('v1', 'Español::Skills', verbCardDraft('es', 'Spanish', ir).tags);
    const cards = [card('tc', 't'), card('vc', 'v1', { state: 2, scheduledDays: 30 })];
    const learned = planVerbCards(base([tense, ...tierOne, verbNote], cards, {
      practice: [rec('ir', 'present · yo', true, 1)],
      logOf: () => [0, 21, 42, 63].map((d) => ({ rating: 3 as const, reviewedAt: new Date(2026, 0, 1 + d).toISOString() })),
    }));
    expect(learned.learned).toEqual([{ noteId: 'v1', cardIds: ['vc'] }]);
    const aside = note('v2', 'Español::Skills', [...verbCardDraft('es', 'Spanish', tener).tags, SKILL_LEARNED_TAG]);
    expect(planVerbCards(base([tense, aside], [card('tc', 't'), card('vc2', 'v2', {}, true)])).release).toEqual([]);
    expect(planVerbCards(base([tense, verbNote], [card('tc', 't'), card('vc', 'v1', {}, true)], { settingsOf: () => ({ on: false, auto: true, off: [] }) })).release).toEqual([]);
  });
});

describe('a noun card', () => {
  const note = (id: string, deck: string, tags: string[]): Note => ({ id, deck, model: 'Basic', fields: {}, tags });
  const card = (id: string, noteId: string, over: Partial<Card['sched']> = {}, suspended = false): Card =>
    ({ id, noteId, kind: 'forward', suspended, retired: false, sched: { ...newSchedState(NOW), ...over } } as Card);
  const caseNote = note('c', 'Polski::Skills', drillTags('case-pl-accusative', 'pl'));
  const base = (notes: Note[], cards: Card[], over: Partial<VerbCardInput> = {}): VerbCardInput => ({
    notes: new Map(notes.map((n) => [n.id, n])), cards, practice: [], now: at(11), dayStartsAtHour: H,
    settingsOf: () => ({ on: true, auto: true, off: [] }), logOf: () => [], verbsIn: () => [pies, kot], languageOf: () => 'pl', ...over,
  });

  it('is tagged as a noun card and read back as one', () => {
    const d = verbCardDraft('pl', 'Polish', pies, 'noun');
    expect(d.fields.Front).toContain('Polish · Nouns: pies');
    expect(verbCardOf(d.tags)).toEqual({ wordNoteId: 'pies', language: 'pl', kind: 'noun' });
    // Only for a language with case cards.
    expect(verbCardOf(['skill', 'skill::noun::x', 'skill::lang::de'])).toBeUndefined();
  });

  it('asks the irregular forms of the cases reached, never the nominative singular', () => {
    expect(verbCardTenses('pl', new Set(['genitive']), 'noun')).toEqual(['accusative', 'genitive']);
    expect(verbCardQuestions('pl', pies, ['accusative', 'genitive', 'nominative'], [], H, seeded(), 9).map((q) => q.key).sort())
      .toEqual(['accusative · singular', 'genitive · plural', 'genitive · singular', 'nominative · plural']);
  });

  it('is added only after a miss on an irregular form, never up front, with its own day\'s allowance', () => {
    expect(planVerbCards(base([caseNote, note('pies', 'Polski::Tier 1', [])], [card('cc', 'c')])).add).toEqual([]);
    const missed = planVerbCards(base([caseNote], [card('cc', 'c')], { practice: [rec('pies', 'genitive · singular', false, 10), rec('kot', 'genitive · singular', false, 10)] }));
    expect(missed.add.map((a) => [a.verb.noteId, a.kind])).toEqual([['pies', 'noun']]);
    expect(planVerbCards(base([caseNote], [card('cc', 'c')], { practice: [rec('pies', 'genitive · singular', false, 10)], settingsOf: () => ({ on: true, auto: true, off: ['declension'] }) })).add).toEqual([]);
    // Two verb cards started today leave the noun cards' allowance alone.
    const st = (id: string, kind: 'verb' | 'noun', over: Partial<VerbCardState> = {}): VerbCardState => ({ id, language: 'pl', kind, suspended: true, fresh: true, startedToday: false, setAside: false, paused: false, order: 1, ...over });
    expect(verbReleases([st('v1', 'verb', { suspended: false }), st('v2', 'verb', { suspended: false }), st('n1', 'noun')])).toEqual(['n1']);
  });
});
