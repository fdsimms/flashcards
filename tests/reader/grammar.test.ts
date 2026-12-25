import { expect, test } from 'vitest';
import type { GrammarPoint, TextGrammar } from '../../src/reader/api';
import { canShuffleExamples, exampleSource, GRAMMAR_CHOICES, grammarChoiceOptions, grammarNoteLine, grammarStateWord, grammarSummary, grammarTagWord, jlptLevels, jlptName, knownThroughLevel, markedParts, practicingPoints, seenLine, setByCard } from '../../src/reader/grammar';

const point = (id: string, state: GrammarPoint['state']): GrammarPoint => ({ id, name: id, note: '', example: '', state });

test('the summary says how many points are practiced and not known yet', () => {
  expect(grammarSummary([point('a', 'normal')])).toBe('Nothing chosen');
  expect(grammarSummary([point('a', 'unset')])).toBe('Nothing chosen');
  expect(grammarSummary([point('a', 'practice')])).toBe('Practicing 1 point');
  expect(grammarSummary([point('a', 'avoid'), point('b', 'avoid')])).toBe('2 not known yet');
  expect(grammarSummary([point('a', 'practice'), point('b', 'practice'), point('c', 'avoid')])).toBe(
    'Practicing 2 points, 1 not known yet',
  );
});

test('a language with no grammar points says so', () => {
  expect(grammarSummary([])).toBe('None for this language yet');
});

const NOW = new Date(2026, 10, 12, 9);
const seen = (texts: number, uses: number, last: string | null) => ({ texts, uses, last });

test("a point's line says how often it came up and when, by study day", () => {
  expect(seenLine(seen(9, 23, '2026-11-12T08:00'), 'practice', NOW, 4)).toBe('In 9 texts you read (23 times), last today');
  expect(seenLine(seen(1, 1, '2026-11-11T12:00'), 'normal', NOW, 4)).toBe('In 1 text you read (1 time), last yesterday');
  // 2 AM on the 12th still belongs to the 11th's study day.
  expect(seenLine(seen(2, 3, '2026-11-12T02:00'), 'normal', NOW, 4)).toBe('In 2 texts you read (3 times), last yesterday');
  expect(seenLine(seen(2, 3, '2026-11-03T12:00'), 'normal', NOW, 4, true)).toBe('In 2 texts you read, last 9 days ago');
  expect(seenLine(seen(0, 0, null), 'normal', NOW, 4)).toBe("Not in any text you've read yet");
});

test('a point not set reads like any other, and one not known says it is kept out', () => {
  expect(seenLine(seen(0, 0, null), 'unset', NOW, 4)).toBe("Not in any text you've read yet");
  expect(seenLine(seen(1, 1, '2026-11-07T12:00'), 'unset', NOW, 4)).toBe('In 1 text you read (1 time), last 5 days ago');
  expect(seenLine(seen(0, 0, null), 'avoid', NOW, 4)).toBe('Kept out of texts');
  expect(seenLine(seen(1, 1, '2026-11-10T12:00'), 'avoid', NOW, 4)).toBe('Kept out of texts. Slipped into 1 text you read, last 2 days ago');
});

test('a server without counts gives no line', () => {
  expect(seenLine(undefined, 'normal', NOW, 4)).toBeNull();
});

test('a time the server sends with its offset is read as that instant, on the right study day', () => {
  // The server sends UTC with "+00:00"; noon local yesterday is yesterday in every zone.
  const yesterdayNoon = new Date(2026, 10, 11, 12).toISOString().replace('Z', '+00:00');
  expect(seenLine(seen(1, 1, yesterdayNoon), 'normal', NOW, 4)).toBe('In 1 text you read (1 time), last yesterday');
});

test('the points practiced in any language are the ones Forms practice asks first', async () => {
  const api = { grammarChoices: async () => ({ choices: { 'es.preterite': 'practice', 'es.future': 'avoid', 'pl.past': 'practice', 'th.ever': 'normal' } as const }) };
  expect([...await practicingPoints(api)].sort()).toEqual(['es.preterite', 'pl.past']);
});

test('without Read & Listen, or with its server down or slow, practice goes on without the choices', async () => {
  expect((await practicingPoints(null)).size).toBe(0);
  const down = { grammarChoices: async () => { throw new Error('offline'); } };
  expect((await practicingPoints(down)).size).toBe(0);
  const slow = { grammarChoices: () => new Promise<never>(() => undefined) };
  expect((await practicingPoints(slow, 5)).size).toBe(0);
});

test("a point's choice reads in a word or two beside its name, as Explain's chips show it", () => {
  expect(grammarStateWord('practice')).toBe('Practicing');
  expect(grammarStateWord('normal')).toBe('Know it');
  expect(grammarStateWord('avoid')).toBe("Don't know it");
  expect(grammarStateWord('unset')).toBe('Not set');
  expect(GRAMMAR_CHOICES.map((c) => c.label)).toEqual(['Practice', 'Know it', "Don't know it"]);
});

test("a point's tag never says Know it while its card is being learned", () => {
  expect((['practice', 'normal', 'avoid', 'unset'] as const).map((s) => grammarTagWord(s, 'learning'))).toEqual(['Practicing', 'Learning', 'Learning', 'Learning']);
  expect(grammarTagWord('normal', 'settled')).toBe('Know it');
  // A card not started says nothing. A point with no card, or from an older server, reads as the choice.
  expect(grammarTagWord('unset', 'new')).toBeNull();
  expect(grammarTagWord('normal', 'new')).toBe('Know it');
  expect(grammarTagWord('unset', null)).toBe('Not set');
  expect(grammarTagWord('unset', undefined)).toBe('Not set');
});

test('a card is credited only with what it did', () => {
  expect(setByCard('normal', 'settled')).toBe(true);
  expect(setByCard('practice', 'learning')).toBe(true);
  // Known from the start in the catalog, or set by hand before its card was started.
  expect(setByCard('normal', 'learning')).toBe(false);
  expect(setByCard('avoid', 'new')).toBe(false);
  expect(setByCard('normal', undefined)).toBe(false);
});

test("a marked word's popup says why, and asks nothing about a point with a card", () => {
  const g = (role: TextGrammar['role'], card?: TextGrammar['card']): TextGrammar => ({ id: 'x', name: 'จะ (will)', note: 'Future or intention', example: 'จะไป', role, card });
  expect(grammarNoteLine(g('unset', 'learning'))).toBe("Grammar you're learning: จะ (will). Future or intention. Example: จะไป.");
  expect(grammarNoteLine(g('unset', 'new'))).toBe("Grammar you haven't learned yet: จะ (will). Future or intention. Example: จะไป.");
  expect(grammarNoteLine(g('unset', null))).toBe("Grammar you haven't marked yet: จะ (will). Future or intention. Example: จะไป.");
  expect(grammarNoteLine(g('practice', 'learning'))).toBe("Grammar you're practicing: จะ (will). Future or intention. Example: จะไป.");
  expect(grammarNoteLine(g('avoid'))).toBe("จะ (will), which you don't know yet, slipped in here. Future or intention. Example: จะไป.");
  expect(grammarNoteLine(g('review', 'settled'))).toBeNull();
});

test("an example line underlines the finder's words in turn, whatever their case", () => {
  expect(markedParts('Fuimos al mercado y luego fuimos a casa.', ['fuimos', 'fuimos'])).toEqual([
    { text: 'Fuimos', marked: true }, { text: ' al mercado y luego ', marked: false }, { text: 'fuimos', marked: true }, { text: ' a casa.', marked: false },
  ]);
  expect(markedParts('Ella había comido.', ['había comido'])).toEqual([
    { text: 'Ella ', marked: false }, { text: 'había comido', marked: true }, { text: '.', marked: false },
  ]);
  expect(markedParts('เคยไปไหม', ['เคย'])).toEqual([{ text: 'เคย', marked: true }, { text: 'ไปไหม', marked: false }]);
  // A whole word in a spaced script: not the "να" inside "ένα".
  expect(markedParts('Έχω ένα σκύλο και θέλω να φύγω.', ['να'])).toEqual([
    { text: 'Έχω ένα σκύλο και θέλω ', marked: false }, { text: 'να', marked: true }, { text: ' φύγω.', marked: false },
  ]);
  // A match that isn't in the line is left out, not guessed at.
  expect(markedParts('Hoy como.', ['comí'])).toEqual([{ text: 'Hoy como.', marked: false }]);
});

test('Practice is turned off for a point that is not practiced once the limit is full', () => {
  const practice = (state: GrammarPoint['state'], practicing: number) =>
    grammarChoiceOptions('Past tense', state, practicing, 2).find((o) => o.value === 'practice')?.disabled;
  expect(practice('unset', 1)).toBe(false);
  expect(practice('normal', 2)).toBe(true);
  expect(practice('avoid', 2)).toBe(true);
  // A point already practiced is one of the two, so its own choice stays on.
  expect(practice('practice', 2)).toBe(false);
  // Know it and Don't know it are never turned off.
  expect(grammarChoiceOptions('Past tense', 'normal', 2, 2).filter((o) => o.disabled).map((o) => o.value)).toEqual(['practice']);
});

const leveled = (id: string, jlpt: number, state: GrammarPoint['state']): GrammarPoint => ({ ...point(id, state), jlpt });

test('the levels a language has are listed easiest first, and none for a language without', () => {
  expect(jlptName(5)).toBe('N5');
  expect(jlptLevels([leveled('a', 4, 'unset'), leveled('b', 5, 'unset'), leveled('c', 4, 'unset'), point('d', 'unset')])).toEqual([5, 4]);
  expect(jlptLevels([point('a', 'unset')])).toEqual([]);
});

test('the level known through is the one the choices match', () => {
  const points = (n5: GrammarPoint['state'], n4: GrammarPoint['state'], n3: GrammarPoint['state']) => [
    leveled('a', 5, n5), leveled('b', 4, n4), leveled('c', 3, n3),
  ];
  expect(knownThroughLevel(points('normal', 'avoid', 'avoid'))).toBe(5);
  expect(knownThroughLevel(points('normal', 'normal', 'avoid'))).toBe(4);
  expect(knownThroughLevel(points('normal', 'normal', 'normal'))).toBe(3);
  // Practice counts as known, and a point at the level reads the same whichever way it's set.
  expect(knownThroughLevel(points('practice', 'normal', 'avoid'))).toBe(4);
});

test('no level is known through when the choices match none, or none are set', () => {
  expect(knownThroughLevel([leveled('a', 5, 'unset'), leveled('b', 4, 'unset')])).toBeNull();
  // N4 is Know it but N5 isn't: one choice made by hand breaks the match.
  expect(knownThroughLevel([leveled('a', 5, 'avoid'), leveled('b', 4, 'normal')])).toBeNull();
  expect(knownThroughLevel([leveled('a', 5, 'normal'), leveled('b', 4, 'normal'), leveled('c', 3, 'unset')])).toBeNull();
  expect(knownThroughLevel([point('a', 'normal')])).toBeNull();
});

test('a point with no level is ignored when finding the level', () => {
  expect(knownThroughLevel([leveled('a', 5, 'normal'), leveled('b', 4, 'avoid'), point('x', 'unset')])).toBe(5);
});

test('an example opens its text from the id and title, which is all the reader needs to fetch it', () => {
  expect(exampleSource({ text_id: 41, title: "Mali's beach stall" })).toMatchObject({ id: 41, title: "Mali's beach stall" });
});

test('Shuffle is offered only when more texts use the point than the examples shown', () => {
  expect(canShuffleExamples({ texts: 6, uses: 9, last: null }, 3)).toBe(true);
  expect(canShuffleExamples({ texts: 3, uses: 4, last: null }, 3)).toBe(false);
  expect(canShuffleExamples({ texts: 0, uses: 0, last: null }, 0)).toBe(false);
  expect(canShuffleExamples(undefined, 3)).toBe(false);
});
