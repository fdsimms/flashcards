import { add, cut, model, type FormAt, type TenseGroups, type VerbGroup } from '../verbRules';

/** French's verb groups (verbGroups.ts). Persons in order: je, tu, il, nous, vous, ils. */

const ER = 'e es e ons ez ent';
/** `changed` in every person but nous and vous. */
const boot = (stem: string, changed: string, endings = ER): string[] => endings.split(' ').map((e, i) => (i === 3 || i === 4 ? stem : changed) + e);

const present: readonly VerbGroup[] = [
  {
    id: 'er', name: '-er verbs', one: 'an -er verb', ending: '-er', make: (verb) => { const s = cut(verb, 'er'); return s ? [add(s, ER)] : []; },
    rule: 'Most French verbs end in -er. Take off -er and add the ending for the person. The je, tu, il and ils forms sound the same.',
    models: [model('parler', 'to speak'), model('chercher', 'to look for')],
  },
  {
    id: 'ir', name: '-ir verbs', one: 'an -ir verb', ending: '-ir', make: (verb) => { const s = cut(verb, 'ir'); return s ? [add(s, 'is is it issons issez issent')] : []; },
    rule: 'Take off -ir and add these endings. The three plural forms have -iss-.',
    models: [model('finir', 'to finish'), model('choisir', 'to choose')],
  },
  {
    id: 're', name: '-re verbs', one: 'an -re verb', ending: '-re', make: (verb) => { const s = cut(verb, 're'); return s ? [add(s, 's s - ons ez ent')] : []; },
    rule: 'Take off -re and add these endings. The il form has no ending at all.',
    models: [model('vendre', 'to sell'), model('attendre', 'to wait')],
  },
  {
    id: 'partir', name: '-ir verbs like partir', one: 'an -ir verb like partir',
    make: (verb) => { const s = cut(verb, 'ir'); return s && s.length > 1 ? [[...add(s.slice(0, -1), 's s t'), ...add(s, 'ons ez ent')]] : []; },
    rule: 'A few common -ir verbs have no -iss-. With je, tu and il the last letter before -ir drops out: partir gives je pars, dormir gives je dors.',
    models: [model('partir', 'to leave'), model('dormir', 'to sleep')],
  },
  {
    id: 'ge', change: true, name: '-ger and -cer verbs', one: 'a -ger or -cer verb',
    make: (verb) => { const s = cut(verb, 'er'); const nous = s?.endsWith('g') ? `${s}eons` : s?.endsWith('c') ? `${s.slice(0, -1)}çons` : undefined; return s && nous ? [add(s, ER).map((f, i) => (i === 3 ? nous : f))] : []; },
    rule: 'Only the nous form is different. Its spelling keeps the soft sound before o: nous mangeons, nous commençons.',
    models: [model('manger', 'to eat'), model('commencer', 'to begin')],
  },
  {
    id: 'è', change: true, name: 'e or é to è', one: 'a verb that changes e or é to è',
    make: (verb) => {
      const s = cut(verb, 'er');
      const m = s && /^(.*)[eé]([^aeiouéèêy]+)$/.exec(s);
      return m ? [boot(s, `${m[1]}è${m[2]}`), ...(/[lt]$/.test(s) ? [boot(s, s + s.slice(-1))] : [])] : [];
    },
    rule: 'The e or é before the ending turns into è, except with nous and vous. Appeler, jeter and a few others double the consonant instead: j\'appelle, je jette.',
    models: [model('acheter', 'to buy'), model('espérer', 'to hope')],
  },
  {
    id: 'yer', change: true, name: '-yer verbs', one: 'a -yer verb', make: (verb) => { const s = cut(verb, 'er'); return s?.endsWith('y') ? [boot(s, `${s.slice(0, -1)}i`)] : []; },
    rule: 'The y turns into i, except with nous and vous.',
    models: [model('essayer', 'to try'), model('nettoyer', 'to clean')],
  },
  {
    id: 'ouvrir', name: '-ir verbs like ouvrir', one: 'an -ir verb like ouvrir', make: (verb) => { const s = cut(verb, 'ir'); return s ? [add(s, ER)] : []; },
    rule: 'Ouvrir, offrir, découvrir and a few others end in -ir but take the -er endings.',
    models: [model('ouvrir', 'to open'), model('offrir', 'to give as a present')],
  },
];

const JE = 'present · je';
const TU = 'present · tu';
const NOUS = 'present · nous';
const ILS = 'present · ils';
/** What nous and vous add their endings with i to: mangeons gives nous mangions, without the e. */
const beforeI = (stem: string): string => stem.replace(/ge$/, 'g').replace(/ç$/, 'c');
const nousStems = (at: FormAt): string[] => at(NOUS).flatMap((f) => cut(f, 'ons') ?? []);

/** The future's stem with a tense's endings: the infinitive for most verbs, the je form for one that changes. */
const onInfinitive = (endings: string, what: string): readonly VerbGroup[] => [
  {
    id: 'all', name: 'most verbs', one: 'a verb that adds the endings to its infinitive', make: (verb) => (/(er|ir|re)$/.test(verb) ? [add(verb.replace(/e$/, ''), endings)] : []),
    rule: `${what} -re verbs lose their last e first.`,
    models: [model('parler', 'to speak'), model('finir', 'to finish'), model('vendre', 'to sell')],
  },
  {
    id: 'stem', change: true, name: '-er verbs that change', one: 'an -er verb that changes its stem', make: (verb, at) => (verb.endsWith('er') ? at(JE).map((f) => add(`${f}r`, endings)) : []),
    rule: '-er verbs that change with je in the present keep that change in every person here, nous and vous included. Take the je form and add r and the ending.',
    models: [model('acheter', 'to buy', { [JE]: 'achète' }), model('appeler', 'to call', { [JE]: 'appelle' })],
  },
];

export const FRENCH: TenseGroups = {
  present,
  imperfect: [{
    id: 'all', name: '', one: 'a regular verb', make: (_, at) => nousStems(at).map((s) => add(s, 'ais ais ait ions iez aient').map((f, i) => (i === 3 || i === 4 ? beforeI(s) + f.slice(s.length) : f))),
    rule: 'Take the nous form of the present, take off -ons, and add the endings. This works for every verb but être.',
    models: [model('parler', 'to speak', { [NOUS]: 'parlons' }), model('finir', 'to finish', { [NOUS]: 'finissons' }), model('prendre', 'to take', { [NOUS]: 'prenons' })],
  }],
  future: onInfinitive('ai as a ons ez ont', 'Add the endings to the whole infinitive.'),
  conditional: onInfinitive('ais ais ait ions iez aient', 'Add the imperfect endings to the whole infinitive.'),
  subjunctive: [{
    id: 'all', name: '', one: 'a regular verb',
    make: (_, at) => at(ILS).flatMap((f) => cut(f, 'ent') ?? []).flatMap((s) => nousStems(at).map((n) => [`${s}e`, `${s}es`, `${s}e`, `${beforeI(n)}ions`, `${beforeI(n)}iez`, `${s}ent`])),
    rule: 'Take the ils form of the present, take off -ent, and add -e, -es, -e and -ent. The nous and vous forms are the same as in the imperfect.',
    models: [model('parler', 'to speak', { [ILS]: 'parlent', [NOUS]: 'parlons' }), model('finir', 'to finish', { [ILS]: 'finissent', [NOUS]: 'finissons' }), model('prendre', 'to take', { [ILS]: 'prennent', [NOUS]: 'prenons' })],
  }],
  perfect: [
    {
      id: 'er', name: '-er verbs', one: 'an -er verb', ending: '-er', make: (verb) => { const s = cut(verb, 'er'); return s ? [[`${s}é`]] : []; },
      rule: 'Take off -er and add -é.',
      models: [model('parler', 'to speak'), model('acheter', 'to buy')],
    },
    {
      id: 'ir', name: '-ir verbs', one: 'an -ir verb', ending: '-ir', make: (verb) => { const s = cut(verb, 'ir'); return s ? [[`${s}i`]] : []; },
      rule: 'Take off the r.',
      models: [model('finir', 'to finish'), model('dormir', 'to sleep')],
    },
    {
      id: 're', name: '-re verbs', one: 'an -re verb', ending: '-re', make: (verb) => { const s = cut(verb, 're'); return s ? [[`${s}u`]] : []; },
      rule: 'Take off -re and add -u.',
      models: [model('vendre', 'to sell'), model('attendre', 'to wait')],
    },
  ],
  imperative: [{
    id: 'all', name: '', one: 'a regular verb', make: (_, at) => at(TU).map((f) => [f.replace(/es$/, 'e')]),
    rule: "Use the tu form of the present without tu. If it ends in -es, take off the s: tu parles gives parle.",
    models: [model('parler', 'to speak', { [TU]: 'parles' }), model('finir', 'to finish', { [TU]: 'finis' }), model('attendre', 'to wait', { [TU]: 'attends' })],
  }],
};
