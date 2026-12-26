import { cut, model, type TenseGroups, type VerbGroup } from '../verbRules';

/** Norwegian's verb groups (verbGroups.ts). Every tense has one form, the same for every person. */

/** An infinitive without its -e. A double consonant is written once before another one, or at the end of an m word: bestille, bestilte; komme, kom. */
const stem = (verb: string): string | undefined => cut(verb, 'e');
export const single = (s: string): string => s.replace(/([bdfgklmnprst])\1$/, '$1');

/** One group's form: the stem with `ending`. */
const ended = (ending: string, double = false) => (verb: string): string[][] => { const s = stem(verb); return s ? [[(double ? s : single(s)) + ending]] : []; };
const vowel = (ending: string) => (verb: string): string[][] => (/[aeiouyæøå]$/.test(verb) ? [[verb + ending]] : []);

const groups = (tense: 'past' | 'perfect'): readonly VerbGroup[] => {
  const past = tense === 'past';
  const [te, de, dde] = past ? ['te', 'de', 'dde'] : ['t', 'd', 'dd'];
  return [
    {
      id: 'et', name: 'verbs with -et', one: 'a verb with -et', ending: '-et', make: ended('et', true),
      rule: past ? 'Take off -e and add -et. Most verbs with two consonants before the -e are like this: snakke, snakket.' : 'These verbs have the same form as in the past: har snakket.',
      models: [model('snakke', 'to speak'), model('jobbe', 'to work'), model('vente', 'to wait')],
    },
    {
      id: 'te', name: `verbs with -${te}`, one: `a verb with -${te}`, ending: `-${te}`, make: ended(te),
      rule: past ? 'Take off -e and add -te. Most verbs with one consonant before the -e are like this: kjøpe, kjøpte. A double consonant is written once: bestille, bestilte.' : 'Verbs with -te in the past have -t here: kjøpte, har kjøpt.',
      models: [model('kjøpe', 'to buy'), model('spise', 'to eat'), model('begynne', 'to begin')],
    },
    {
      id: 'de', name: `verbs with -${de}`, one: `a verb with -${de}`, ending: `-${de}`, make: ended(de),
      rule: past ? 'Take off -e and add -de. Verbs with v, g or ei before the -e are often like this: prøve, prøvde.' : 'Verbs with -de in the past have -d here: prøvde, har prøvd.',
      models: [model('prøve', 'to try'), model('leve', 'to live'), model('bygge', 'to build')],
    },
    {
      id: 'dde', name: `verbs with -${dde}`, one: `a verb with -${dde}`, ending: `-${dde}`, make: vowel(dde),
      rule: past ? 'Short verbs that end in a stressed vowel add -dde to the whole infinitive: bo, bodde.' : 'Verbs with -dde in the past have -dd here: bodde, har bodd.',
      models: [model('bo', 'to live somewhere'), model('tro', 'to believe'), model('snu', 'to turn')],
    },
  ];
};

export const NORWEGIAN: TenseGroups = {
  present: [{
    id: 'all', name: '', one: 'a regular verb', make: (verb) => [[`${verb}r`]],
    rule: 'Add -r to the infinitive. The form is the same for every person.',
    models: [model('snakke', 'to speak'), model('bo', 'to live somewhere'), model('kjøpe', 'to buy')],
  }],
  past: groups('past'),
  perfect: groups('perfect'),
  imperative: [{
    id: 'all', name: '', one: 'a regular verb', make: (verb) => { const s = stem(verb); return s && /[aeiouyæøå].*[^aeiouyæøå]$/.test(s) ? [[s.replace(/mm$/, 'm')]] : [[verb]]; },
    rule: 'Take off -e. A verb that ends in a stressed vowel stays as it is: gå. No word ends in mm, so komme gives kom.',
    models: [model('snakke', 'to speak'), model('kjøpe', 'to buy'), model('vente', 'to wait')],
  }],
};
