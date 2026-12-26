import { add, cut, model, ways, type TenseGroups, type VerbGroup } from '../verbRules';

/** Polish's verb groups (verbGroups.ts). Persons in the present: ja, ty, on, my, wy, oni. In the past: ja (m), ja (f), on, ona, oni, one. */

/** The consonants an -ić verb changes with ja and oni, longest first. */
const SOFT: readonly [string, string][] = [['ści', 'szcz'], ['ździ', 'żdż'], ['dzi', 'dz'], ['si', 'sz'], ['ci', 'c'], ['zi', 'ż']];
/** The consonants an -ać verb like pisać changes in every person. */
const HARD: readonly [string, string][] = [['s', 'sz'], ['z', 'ż'], ['k', 'cz'], ['t', 'c'], ['r', 'rz']];

const present: readonly VerbGroup[] = [
  {
    id: 'am', name: '-ać verbs', one: 'an -ać verb with -am', ending: '-am, -asz', make: (verb) => { const s = cut(verb, 'ać'); return s ? [add(s, 'am asz a amy acie ają')] : []; },
    rule: 'Take off -ać and add these endings. The on form is just the verb without ć.',
    models: [model('czytać', 'to read'), model('grać', 'to play')],
  },
  {
    id: 'i', name: '-ić and -yć verbs', one: 'an -ić or -yć verb', ending: '-ę, -isz',
    make: (verb) => {
      const hard = cut(verb, 'yć');
      const l = cut(verb, 'ić');
      return ways(hard ? add(hard, 'ę ysz y ymy ycie ą') : undefined, l ? add(l, l.endsWith('l') ? 'ę isz i imy icie ą' : 'ię isz i imy icie ią') : undefined);
    },
    rule: 'Take off ć. Ja ends in -ę and oni in -ą, and the others add -sz, -my and -cie to the i or y.',
    models: [model('robić', 'to do'), model('uczyć', 'to teach')],
  },
  {
    id: 'change', change: true, name: '-ić verbs that change', one: 'an -ić verb whose consonant changes', ending: '-ę, -isz',
    make: (verb) => {
      const s = cut(verb, 'ć');
      const soft = s?.endsWith('i') ? SOFT.find(([from]) => s.endsWith(from)) : undefined;
      if (!s || !soft) return [];
      const other = s.slice(0, -soft[0].length) + soft[1];
      return [[`${other}ę`, `${s}sz`, s, `${s}my`, `${s}cie`, `${other}ą`]];
    },
    rule: 'The endings are the same as for robić, but with ja and oni the consonant changes: si to sz, ci to c, dzi to dz, zi to ż.',
    models: [model('prosić', 'to ask for'), model('płacić', 'to pay'), model('chodzić', 'to go, to walk')],
  },
  {
    id: 'uje', name: '-ować verbs', one: 'an -ować or -ywać verb', ending: '-uję, -ujesz',
    make: (verb) => { const s = cut(verb, 'ować', 'ywać', 'iwać'); return s ? [add(s, 'uję ujesz uje ujemy ujecie ują')] : []; },
    rule: 'Take off the whole -ować and add -uję, -ujesz and so on. Many verbs in -ywać do the same: pokazywać, pokazuję.',
    models: [model('pracować', 'to work'), model('kupować', 'to buy')],
  },
  {
    id: 'pisać', name: '-ać verbs like pisać', one: 'an -ać verb like pisać', ending: '-ę, -esz',
    make: (verb) => {
      const s = cut(verb, 'ać');
      const hard = s && HARD.find(([from]) => s.endsWith(from));
      return s ? ways(hard ? add(s.slice(0, -hard[0].length) + hard[1], 'ę esz e emy ecie ą') : undefined, /[pbmw]$/.test(s) ? add(s, 'ię iesz ie iemy iecie ią') : undefined) : [];
    },
    rule: 'Some -ać verbs take -ę, -esz, and the consonant before the ending changes in every person: s to sz, z to ż, k to cz. After p, b or m an i goes in: łapać, łapię.',
    models: [model('pisać', 'to write'), model('skakać', 'to jump')],
  },
  {
    id: 'pić', name: 'short verbs like pić', one: 'a short verb like pić', ending: '-ję, -jesz', make: (verb) => { const s = cut(verb, 'ć'); return s && /[iyu]$/.test(s) ? [add(s, 'ję jesz je jemy jecie ją')] : []; },
    rule: 'Take off only ć and add these endings, which all start with j. Pić, żyć, myć and czuć are like this, and so are verbs made from them.',
    models: [model('pić', 'to drink'), model('myć', 'to wash'), model('żyć', 'to live')],
  },
  {
    id: 'em', name: '-ieć verbs with -em', one: 'an -ieć verb with -em', ending: '-em, -esz', make: (verb) => { const s = cut(verb, 'eć'); return s ? [add(s, 'em esz e emy ecie eją')] : []; },
    rule: 'Take off -eć and add these endings. They work like -am, -asz, with e in place of a.',
    models: [model('rozumieć', 'to understand'), model('umieć', 'to know how to')],
  },
  {
    id: 'nąć', name: '-nąć verbs', one: 'a -nąć verb', ending: '-nę, -niesz', make: (verb) => { const s = cut(verb, 'nąć'); return s ? [add(s, 'nę niesz nie niemy niecie ną')] : []; },
    rule: 'Take off -nąć and add these endings.',
    models: [model('ciągnąć', 'to pull'), model('płynąć', 'to flow, to sail')],
  },
];

export const POLISH: TenseGroups = {
  present,
  past: [
    {
      id: 'all', name: 'most verbs', one: 'a regular verb', make: (verb) => { const s = cut(verb, 'ć'); return s ? [add(s, 'łem łam ł ła li ły')] : []; },
      rule: 'Take off ć and add these endings. A man and a woman have different forms, and so do a group with a man in it and one without.',
      models: [model('czytać', 'to read'), model('robić', 'to do')],
    },
    {
      id: 'eć', name: '-eć verbs', one: 'an -eć verb', make: (verb) => { const s = cut(verb, 'eć'); return s ? [add(s, 'ałem ałam ał ała eli ały')] : []; },
      rule: 'The e turns into a in every form except the ones for a group with a man in it: miałem, but mieli.',
      models: [model('widzieć', 'to see'), model('myśleć', 'to think')],
    },
    {
      id: 'ąć', name: '-ąć verbs', one: 'an -ąć verb', make: (verb) => { const s = cut(verb, 'ąć'); return s ? [add(s, 'ąłem ęłam ął ęła ęli ęły')] : []; },
      rule: "A man's forms with ja, ty and on keep the ą. Every other form has ę.",
      models: [model('zacząć', 'to begin'), model('wziąć', 'to take')],
    },
  ],
  imperative: [
    {
      id: 'aj', name: 'commands in -aj', one: 'a verb with -am in the present', make: (verb) => { const s = cut(verb, 'ać'); return s ? [[`${s}aj`]] : []; },
      rule: 'Verbs with -am, -asz in the present end in -aj. Take the oni form and leave off -ą: czytają, czytaj.',
      models: [model('czytać', 'to read'), model('słuchać', 'to listen')],
    },
    {
      id: 'soft', name: '-ić and -yć verbs', one: 'an -ić or -yć verb',
      make: (verb) => {
        const s = cut(verb, 'ić', 'yć', 'eć');
        if (!s) return [];
        const soft = ([['dz', 'dź'], ['s', 'ś'], ['c', 'ć'], ['z', 'ź'], ['n', 'ń']] as const).find(([from]) => s.endsWith(from));
        return ways(verb.endsWith('ić') && soft ? [s.slice(0, -soft[0].length) + soft[1]] : undefined, [s]);
      },
      rule: 'Take off the whole ending, and nothing goes on in its place: mówić gives mów. The last consonant stays soft: prosić gives proś, płacić gives płać.',
      models: [model('mówić', 'to speak'), model('prosić', 'to ask for'), model('uczyć', 'to teach')],
    },
    {
      id: 'uj', name: '-ować verbs', one: 'an -ować or -ywać verb', make: (verb) => { const s = cut(verb, 'ować', 'ywać', 'iwać'); return s ? [[`${s}uj`]] : []; },
      rule: 'Verbs with -uję in the present end in -uj.',
      models: [model('pracować', 'to work'), model('kupować', 'to buy')],
    },
    {
      id: 'ij', name: 'short verbs like pić', one: 'a short verb like pić', make: (verb) => { const s = cut(verb, 'ć'); return s && /[iyu]$/.test(s) ? [[`${s}j`]] : []; },
      rule: 'The ć turns into j.',
      models: [model('pić', 'to drink'), model('myć', 'to wash')],
    },
    {
      id: 'ej', name: '-ieć verbs with -em', one: 'an -ieć verb with -em', make: (verb) => { const s = cut(verb, 'eć'); return s ? [[`${s}ej`]] : []; },
      rule: 'Verbs with -em, -esz in the present end in -ej.',
      models: [model('rozumieć', 'to understand'), model('umieć', 'to know how to')],
    },
  ],
};
