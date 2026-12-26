import { add, cut, model, ways, type TenseGroups, type VerbGroup } from '../verbRules';

/** German's verb groups (verbGroups.ts). Persons in order: ich, du, er, wir, ihr, sie. A separable verb is made from its verb alone (`bareVerbs`). */

const stemOf = (verb: string): string | undefined => (/(el|er)n$/.test(verb) ? undefined : cut(verb, 'en'));
/** A stem that needs an e before -st and -t: arbeit, find, öffn, atm. */
const needsE = (stem: string): boolean => /[td]$/.test(stem) || /[^aeiouäöülrhmn][mn]$/.test(stem);
const hisses = (stem: string): boolean => /[sßzx]$/.test(stem);

/** The present of a verb whose vowel changes with du and er. */
const changed = (changes: readonly [string, string][]) => (verb: string) => {
  const s = stemOf(verb);
  if (!s) return [];
  return ways(...changes.map(([from, to]) => {
    const m = new RegExp(`^(.*)${from}([^aeiouäöüy]*)$`).exec(s);
    if (!m) return undefined;
    const other = m[1] + to + m[2];
    return [`${s}e`, other + (hisses(s) ? 't' : 'st'), other + (s.endsWith('t') ? '' : 't'), `${s}en`, s + (needsE(s) ? 'et' : 't'), `${s}en`];
  }));
};
const E_TO_I: readonly [string, string][] = [['e', 'i'], ['e', 'ie']];

const present: readonly VerbGroup[] = [
  {
    id: 'reg', name: 'regular verbs', one: 'a regular verb', make: (verb) => { const s = stemOf(verb); return s ? [add(s, 'e st t en t en')] : []; },
    rule: 'Take off -en and add the ending for the person. The wir and sie forms are the same as the infinitive, and er and ihr share the same ending.',
    models: [model('machen', 'to do, to make'), model('spielen', 'to play')],
  },
  {
    id: 't', change: true, name: 'stems in -t or -d', one: 'a verb whose stem ends in -t or -d', make: (verb) => { const s = stemOf(verb); return s ? [add(s, 'e est et en et en')] : []; },
    rule: 'When the stem ends in -t or -d, an e goes in before -st and -t, so the ending can be heard. Stems like öffn- and regn- do the same.',
    models: [model('arbeiten', 'to work'), model('warten', 'to wait')],
  },
  {
    id: 's', change: true, name: 'stems in -s, -ß or -z', one: 'a verb whose stem ends in -s, -ß or -z', make: (verb) => { const s = stemOf(verb); return s && hisses(s) ? [add(s, 'e t t en t en')] : []; },
    rule: 'When the stem ends in -s, -ß or -z, du adds only -t, so the du and er forms are the same.',
    models: [model('tanzen', 'to dance'), model('heißen', 'to be called')],
  },
  {
    id: 'ä', change: true, name: 'a to ä', one: 'an a to ä verb', make: changed([['a', 'ä'], ['au', 'äu']]),
    rule: 'With du and er, the a turns into ä. Every other form is regular. If the stem ends in -t, er adds nothing: er hält.',
    models: [model('fahren', 'to drive, to go'), model('schlafen', 'to sleep')],
  },
  {
    id: 'i', change: true, name: 'e to i or ie', one: 'an e to i or ie verb', make: changed(E_TO_I),
    rule: 'With du and er, the e turns into i or ie. Every other form is regular.',
    models: [model('sprechen', 'to speak'), model('sehen', 'to see', undefined, 1)],
  },
  {
    id: 'ln', change: true, name: '-eln and -ern verbs', one: 'an -eln or -ern verb',
    make: (verb) => {
      const s = /(el|er)n$/.test(verb) ? cut(verb, 'n') : undefined;
      return s ? [`${s.slice(0, -2)}${s.slice(-1)}e`, `${s}e`].map((ich) => [ich, ...add(s, 'st t n t n')]) : [];
    },
    rule: 'Take off only -n. The ich form loses the e before the l: sammeln gives ich sammle. -ern verbs can lose it too: ich liefere or ich liefre.',
    models: [model('sammeln', 'to collect'), model('klingeln', 'to ring')],
  },
];

const ICH = 'past · ich';
const umlaut = (word: string): string => {
  const m = /^(.*?)(au|a|o|u)([^aeiouäöüy]*)$/.exec(word);
  return m ? m[1] + { au: 'äu', a: 'ä', o: 'ö', u: 'ü' }[m[2] as 'a'] + m[3] : word;
};
/** A regular verb's stem in the past and the participle, whatever its infinitive ends in. */
const weakStem = (verb: string): string | undefined => (/(el|er)n$/.test(verb) ? cut(verb, 'n') : cut(verb, 'en'));
const SEPARABLE = ['zurück', 'zusammen', 'nieder', 'weiter', 'herum', 'vorbei', 'heraus', 'herein', 'raus', 'rein', 'fest', 'fern', 'nach', 'auf', 'aus', 'bei', 'ein', 'her', 'hin', 'los', 'mit', 'vor', 'weg', 'ab', 'an', 'um', 'zu', 'statt', 'teil', 'da'];
const NO_GE = /^(be|ge|er|ver|zer|ent|emp|miss|über|unter|um|durch|hinter|wider|voll)|ier$/;
const withT = (stem: string): string => stem + (needsE(stem) ? 'et' : 't');

export const GERMAN: TenseGroups = {
  present,
  perfect: [
    {
      id: 'ge', name: 'regular verbs', one: 'a regular verb', make: (verb) => { const s = weakStem(verb); return s ? [[`ge${withT(s)}`]] : []; },
      rule: 'Put ge- in front of the stem and -t after it. After -t or -d it is -et: arbeiten gives gearbeitet.',
      models: [model('machen', 'to do, to make'), model('arbeiten', 'to work'), model('spielen', 'to play')],
    },
    {
      id: 'no', name: 'verbs without ge-', one: 'a verb that takes no ge-', make: (verb) => { const s = weakStem(verb); return s && NO_GE.test(s) ? [[withT(s)]] : []; },
      rule: 'Verbs that start with be-, ge-, er-, ver-, zer- or ent- take no ge-, and neither do verbs in -ieren. Only the -t goes on.',
      models: [model('besuchen', 'to visit'), model('verkaufen', 'to sell'), model('telefonieren', 'to talk on the phone')],
    },
    {
      id: 'sep', name: 'separable verbs', one: 'a separable verb',
      make: (verb) => SEPARABLE.flatMap((p) => { const s = verb.startsWith(p) ? weakStem(verb.slice(p.length)) : undefined; return s ? [[`${p}ge${withT(s)}`]] : []; }),
      rule: 'When the first part of the verb comes off, ge goes between it and the rest: ein-ge-kauft.',
      models: [model('einkaufen', 'to shop'), model('aufmachen', 'to open')],
    },
  ],
  past: [
    {
      id: 'te', name: 'regular verbs', one: 'a regular verb', make: (verb) => { const s = weakStem(verb); return s ? [add(s, 'te test te ten tet ten')] : []; },
      rule: 'Take off -en and add -te and the ending for the person. The ich and er forms are the same.',
      models: [model('machen', 'to do, to make'), model('spielen', 'to play')],
    },
    {
      id: 'ete', change: true, name: 'stems in -t or -d', one: 'a verb whose stem ends in -t or -d', make: (verb) => { const s = stemOf(verb); return s ? [add(s, 'ete etest ete eten etet eten')] : []; },
      rule: 'When the stem ends in -t or -d, an e goes in before -te.',
      models: [model('arbeiten', 'to work'), model('warten', 'to wait')],
    },
  ],
  imperative: [
    {
      id: 'stem', name: 'most verbs', one: 'a verb that uses its stem', make: (verb) => {
        const s = stemOf(verb);
        const l = /(el|er)n$/.test(verb) ? cut(verb, 'n') : undefined;
        return s ? [[needsE(s) ? `${s}e` : s], [`${s}e`], [s]] : l ? [[`${l.slice(0, -2)}${l.slice(-1)}e`], [`${l}e`]] : [];
      },
      rule: 'To tell one person you know well to do something, use the stem by itself: machen gives mach. After -t or -d, and with -eln and -ern verbs, it ends in -e. Verbs with a to ä keep the a here: fahr.',
      models: [model('machen', 'to do, to make'), model('warten', 'to wait'), model('fahren', 'to drive, to go')],
    },
    {
      id: 'i', change: true, name: 'e to i or ie', one: 'an e to i or ie verb',
      make: (verb) => { const s = stemOf(verb); const m = s && /^(.*)e([^aeiouäöüy]*)$/.exec(s); return m ? [[`${m[1]}i${m[2]}`], [`${m[1]}ie${m[2]}`]] : []; },
      rule: 'Verbs whose e turns into i or ie with du keep that here. Take the du form and leave off -st.',
      models: [model('sprechen', 'to speak'), model('helfen', 'to help')],
    },
  ],
  'subjunctive II': [
    {
      id: 'te', name: 'regular verbs', one: 'a regular verb', make: (verb, at) => {
        const s = weakStem(verb);
        return s ? at(ICH).filter((p) => p === `${s}te` || p === `${s}ete`).map((p) => add(p.slice(0, -1), 'e est e en et en')) : [];
      },
      rule: 'The forms are the same as the simple past. In speech, würde with the infinitive is more common: ich würde machen.',
      models: [model('machen', 'to do, to make', { [ICH]: 'machte' }), model('warten', 'to wait', { [ICH]: 'wartete' })],
    },
    {
      id: 'umlaut', name: 'verbs that change in the past', one: 'a verb that changes in the past',
      make: (_, at) => at(ICH).map((p) => add(umlaut(p.endsWith('te') ? p.slice(0, -1) : p), 'e est e en et en')),
      rule: 'Take the ich form of the simple past. An a, o or u gets an umlaut, and the endings are -e, -est, -e, -en, -et and -en: kam gives käme.',
      models: [model('kommen', 'to come', { [ICH]: 'kam' }), model('gehen', 'to go', { [ICH]: 'ging' }), model('haben', 'to have', { [ICH]: 'hatte' })],
    },
  ],
};
