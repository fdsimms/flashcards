import { add, cut, model, ways, type TenseGroups, type VerbGroup } from '../verbRules';

/**
 * Russian's verb groups (verbGroups.ts). Persons in order: я, ты, он, мы, вы, они. A verb comes without its -ся (`bareVerbs`), and ё and е
 * count as one letter, so where the stress falls doesn't decide a verb's group.
 */

const HUSH = /[жчшщ]$/;
/** -у and -ат after ж, ч, ш and щ, where other verbs have -ю and -ят. */
const second = (stem: string, first = stem): string[] => [`${first}${HUSH.test(first) ? 'у' : 'ю'}`, ...add(stem, 'ишь ит им ите'), `${stem}${HUSH.test(stem) ? 'ат' : 'ят'}`];
const CHANGES: readonly [string, string][] = [['ст', 'щ'], ['д', 'ж'], ['з', 'ж'], ['с', 'ш'], ['т', 'ч'], ['т', 'щ'], ['б', 'бл'], ['п', 'пл'], ['в', 'вл'], ['м', 'мл'], ['ф', 'фл']];
const PISAT: readonly [string, string][] = [['ск', 'щ'], ['с', 'ш'], ['з', 'ж'], ['к', 'ч'], ['х', 'ш'], ['т', 'ч']];
const swaps = (stem: string, changes: readonly [string, string][]): string[] => changes.filter(([from]) => stem.endsWith(from)).map(([from, to]) => stem.slice(0, -from.length) + to);

/** The present's endings, which are a perfective verb's future. `kind` names the verbs. */
const endings = (kind: string, m: Record<'ать' | 'еть' | 'ить' | 'change' | 'овать' | 'нуть', VerbGroup['models']>): VerbGroup[] => [
  {
    id: 'ать', name: `${kind}-ать and -ять verbs`, one: 'an -ать or -ять verb', ending: '-ю, -ешь', make: (verb) => { const s = cut(verb, 'ть'); return s && /[ая]$/.test(s) ? [add(s, 'ю ешь ет ем ете ют')] : []; },
    rule: 'Take off -ть and add these endings. The а or я stays in every form.', models: m['ать'],
  },
  {
    id: 'ить', name: `${kind}-ить verbs`, one: 'an -ить verb', ending: '-ю, -ишь', make: (verb) => { const s = cut(verb, 'ить'); return s ? [second(s)] : []; },
    rule: 'Take off the whole -ить and add these endings, which have и in the middle. After ж, ч, ш and щ, я ends in -у and они in -ат.', models: m['ить'],
  },
  {
    id: 'change', change: true, name: `${kind}-ить verbs that change`, one: 'an -ить verb whose consonant changes', ending: '-ю, -ишь', make: (verb) => { const s = cut(verb, 'ить', 'еть'); return s ? swaps(s, CHANGES).map((first) => second(s, first)) : []; },
    rule: 'Only the я form is different. Its consonant changes: д and з to ж, с to ш, т to ч or щ. After б, п, в and м, an л goes in: люблю. A few verbs in -еть work the same way: видеть, вижу.', models: m.change,
  },
  {
    id: 'овать', name: `${kind}-овать verbs`, one: 'an -овать verb', ending: '-ую, -уешь', make: (verb) => { const s = cut(verb, 'овать', 'евать'); return s ? [add(s, 'ую уешь ует уем уете уют'), add(s, 'юю юешь юет юем юете юют')] : []; },
    rule: 'Take off the whole -овать and add -ую, -уешь and so on.', models: m['овать'],
  },
  {
    id: 'еть', name: `${kind}-еть verbs`, one: 'an -еть verb', ending: '-ю, -ешь', make: (verb) => { const s = cut(verb, 'ть'); return s?.endsWith('е') ? [add(s, 'ю ешь ет ем ете ют')] : []; },
    rule: 'Many -еть verbs work like the -ать ones: take off -ть and add the endings, and the е stays in every form.', models: m['еть'],
  },
  {
    id: 'нуть', name: `${kind}-нуть verbs`, one: 'a -нуть verb', ending: '-ну, -нешь', make: (verb) => { const s = cut(verb, 'уть'); return s?.endsWith('н') ? [add(s, 'у ешь ет ем ете ут'), add(s, 'у ёшь ёт ём ёте ут')] : []; },
    rule: 'Take off -уть and add these endings. When the stress is on the ending, е is ё.', models: m['нуть'],
  },
];

const present: readonly VerbGroup[] = [
  ...endings('', {
    'ать': [model('читать', 'to read'), model('гулять', 'to go for a walk')],
    'еть': [model('уметь', 'to know how to'), model('болеть', 'to be sick')],
    'ить': [model('говорить', 'to speak'), model('учить', 'to learn, to teach')],
    change: [model('любить', 'to love'), model('ходить', 'to go, to walk')],
    'овать': [model('рисовать', 'to draw'), model('пробовать', 'to try')],
    'нуть': [model('тянуть', 'to pull'), model('тонуть', 'to sink')],
  }),
  {
    id: 'писать', name: '-ать verbs like писать', one: 'an -ать verb like писать', ending: '-у, -ешь', make: (verb) => { const s = cut(verb, 'ать'); return s ? swaps(s, PISAT).map((o) => add(o, 'у ешь ет ем ете ут')) : []; },
    rule: 'Some -ать verbs lose the а, and the consonant before it changes in every form: с to ш, з to ж, к to ч.',
    models: [model('писать', 'to write'), model('искать', 'to look for')],
  },
  {
    id: 'авать', name: '-авать verbs', one: 'an -авать verb', ending: '-ю, -ёшь', make: (verb) => { const s = cut(verb, 'вать'); return s?.endsWith('а') ? [add(s, 'ю ёшь ёт ём ёте ют')] : []; },
    rule: 'Take off -вать and add these endings, with the stress on them.',
    models: [model('давать', 'to give'), model('вставать', 'to get up')],
  },
];

export const RUSSIAN: TenseGroups = {
  present,
  past: [{
    id: 'all', name: '', one: 'a regular verb', make: (verb) => { const s = cut(verb, 'ть'); return s ? [add(s, 'л ла ло ли')] : []; },
    rule: 'Take off -ть and add -л for a man, -ла for a woman, -ло for a neuter word and -ли for more than one. The person makes no difference.',
    models: [model('читать', 'to read'), model('говорить', 'to speak')],
  }],
  future: [
    {
      id: 'буду', name: 'imperfective verbs', one: 'an imperfective verb', make: (verb) => [['буду', 'будешь', 'будет', 'будем', 'будете', 'будут'].map((b) => `${b} ${verb}`)],
      rule: 'Use буду, будешь and so on with the infinitive. Only буду changes with the person.',
      models: [model('читать', 'to read'), model('говорить', 'to speak')],
    },
    ...endings('perfective ', {
      'ать': [model('прочитать', 'to read'), model('узнать', 'to find out')],
      'еть': [model('суметь', 'to manage to'), model('заболеть', 'to get sick')],
      'ить': [model('позвонить', 'to call'), model('закончить', 'to finish')],
      change: [model('купить', 'to buy'), model('приготовить', 'to cook, to prepare')],
      'овать': [model('попробовать', 'to try'), model('нарисовать', 'to draw')],
      'нуть': [model('отдохнуть', 'to rest', undefined, 1), model('вернуть', 'to give back', undefined, 1)],
    }).map((g, i) => (i === 0 ? { ...g, rule: `Perfective verbs have no present, and буду never goes with them. The present endings make their future. ${g.rule}` } : g)),
  ],
  imperative: [
    {
      id: 'й', name: 'commands in -й', one: 'a verb with a vowel before its я ending',
      make: (verb) => { const s = cut(verb, 'ть'); const u = cut(verb, 'овать', 'евать'); return ways(u ? [`${u}уй`] : undefined, s && /[аяе]$/.test(s) ? [`${s}й`] : undefined); },
      rule: 'When a vowel comes before the ending of the я form, take off -ю and add -й: читаю, читай; рисую, рисуй.',
      models: [model('читать', 'to read'), model('рисовать', 'to draw'), model('слушать', 'to listen')],
    },
    {
      id: 'и', name: 'commands in -и', one: 'a verb with a stressed я ending', make: (verb) => { const s = cut(verb, 'ить', 'еть', 'уть', 'ать'); return s ? ways([`${s}и`], ...swaps(s, PISAT).map((o) => [`${o}и`])) : []; },
      rule: 'When a consonant comes before the ending and the я form is stressed on the ending, add -и: говорю, говори.',
      models: [model('говорить', 'to speak'), model('учить', 'to learn, to teach')],
    },
    {
      id: 'ь', name: 'commands in -ь', one: 'a verb with an unstressed я ending', make: (verb) => { const s = cut(verb, 'ить', 'еть', 'уть', 'ать'); return s ? [[`${s}ь`]] : []; },
      rule: 'When a consonant comes before the ending and the я form is stressed earlier in the word, add -ь: верю, верь.',
      models: [model('верить', 'to believe'), model('готовить', 'to cook, to prepare')],
    },
  ],
};
