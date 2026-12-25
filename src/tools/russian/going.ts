/**
 * Russian's verbs for going, for the grammar book's page of them all: how you go and how often pick the verb, and a
 * prefix says which way. The forms are held to the grammar catalog's own tables by tests/tools/russian/going.test.ts.
 */

export interface GoingVerb {
  verb: string;
  text: string;
  english: string;
  /** Its forms for я, ты and они. */
  forms: readonly [string, string, string];
}

export const GOING_PERSONS = ['я', 'ты', 'они'] as const;
export const GOING_WAYS = ['On foot', 'By car, bus or train'] as const;

/** The grid: a row for how often, with the verb on foot and the one by vehicle. */
export const GOING_ROWS: readonly { name: string; verbs: readonly [GoingVerb, GoingVerb] }[] = [
  { name: 'Now, one way', verbs: [
    { verb: 'идти', text: 'Я иду в магазин.', english: "I'm walking to the store.", forms: ['иду', 'идёшь', 'идут'] },
    { verb: 'ехать', text: 'Я еду в Москву.', english: "I'm going to Moscow.", forms: ['еду', 'едешь', 'едут'] },
  ] },
  { name: 'Often, or there and back', verbs: [
    { verb: 'ходить', text: 'Каждый день она ходит в школу.', english: 'She walks to school every day.', forms: ['хожу', 'ходишь', 'ходят'] },
    { verb: 'ездить', text: 'Каждое лето мы ездим на море.', english: 'Every summer we go to the seaside.', forms: ['езжу', 'ездишь', 'ездят'] },
  ] },
  { name: 'Setting off, once', verbs: [
    { verb: 'пойти', text: 'Завтра я пойду в кино.', english: "I'm going to the movies tomorrow.", forms: ['пойду', 'пойдёшь', 'пойдут'] },
    { verb: 'поехать', text: 'Летом мы поедем на море.', english: "We'll go to the seaside this summer.", forms: ['поеду', 'поедешь', 'поедут'] },
  ] },
];

/** The letters at the front that say which way, each with a line: `before` and `after` stand around the prefix, which is colored. */
export const GOING_PREFIXES: readonly { says: string; before: string; prefix: string; after: string; english: string }[] = [
  { says: 'при-: arriving', before: 'Он ', prefix: 'при', after: 'шёл домой.', english: 'He came home.' },
  { says: 'у-: leaving', before: 'Она ', prefix: 'у', after: 'шла на работу.', english: 'She left for work.' },
  { says: 'в-, во-: going in', before: 'Он ', prefix: 'во', after: 'шёл в комнату.', english: 'He went into the room.' },
  { says: 'вы-: coming out', before: 'Он ', prefix: 'вы', after: 'шел из комнаты.', english: 'He came out of the room.' },
  { says: 'под-, подо-: coming up to', before: 'Она ', prefix: 'подо', after: 'шла к окну.', english: 'She went up to the window.' },
  { says: 'пере-: going across', before: 'Они ', prefix: 'пере', after: 'шли улицу.', english: 'They crossed the street.' },
  { says: 'до-: getting as far as', before: 'Мы ', prefix: 'до', after: 'шли до парка.', english: 'We got as far as the park.' },
  { says: 'за-: stopping by', before: 'Я ', prefix: 'за', after: 'йду в магазин.', english: "I'll stop by the store." },
];

export const GOING_PREFIX_NOTE = 'A few letters at the front say which way. They go on both verbs: **пришёл** on foot, **приехал** by car.';

/** What the page says, as text, for Ask Claude about this. */
export const goingText = (): string => [
  ...GOING_ROWS.flatMap((r) => r.verbs.map((v, i) => `${r.name}, ${GOING_WAYS[i].toLowerCase()}: ${v.verb}. ${v.text} ${v.english}`)),
  GOING_PREFIX_NOTE,
  ...GOING_PREFIXES.map((p) => `${p.says}. ${p.before}${p.prefix}${p.after} ${p.english}`),
].join('\n');
