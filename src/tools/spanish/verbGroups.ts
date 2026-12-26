import { add, cut, model, ways, type TenseGroups, type VerbGroup } from '../verbRules';

/** Spanish's verb groups (verbGroups.ts). Persons in order: yo, tú, él, nosotros, vosotros, ellos. */

const PRESENT = { ar: 'o as a amos áis an', er: 'o es e emos éis en', ir: 'o es e imos ís en' };
type Kind = keyof typeof PRESENT;
const KINDS = Object.keys(PRESENT) as Kind[];
/** A verb's stem with the endings its infinitive gives it. */
const split = (verb: string, kinds: readonly Kind[] = KINDS): { stem: string; kind: Kind } | undefined => {
  const kind = kinds.find((k) => verb.endsWith(k) && verb.length > k.length);
  return kind && { stem: verb.slice(0, -2), kind };
};
/** The last vowel of a stem changed, where it is `from`: "pens" gives "piens". */
const swap = (stem: string, from: string, to: string): string | undefined => {
  const m = new RegExp(`^(.*)${from}([^aeiouáéíóú]*)$`).exec(stem);
  return m ? m[1] + to + m[2] : undefined;
};
/** `changed` in every person but nosotros and vosotros. */
const boot = (stem: string, changed: string | undefined, endings: string): string[] | undefined =>
  changed === undefined ? undefined : endings.split(' ').map((e, i) => (i === 3 || i === 4 ? stem : changed) + e);

const presentPlain = (kind: Kind) => (verb: string) => {
  const s = split(verb, [kind]);
  return s ? [add(s.stem, PRESENT[kind])] : [];
};
const presentBoot = (kinds: readonly Kind[], changes: readonly [string, string][]) => (verb: string) => {
  const s = split(verb, kinds);
  return s ? ways(...changes.map(([from, to]) => boot(s.stem, swap(s.stem, from, to), PRESENT[s.kind]))) : [];
};
/** Only yo differs, by the stems `yo` gives. */
const presentYo = (yo: (stem: string) => readonly string[]) => (verb: string) => {
  const s = split(verb, ['er', 'ir']);
  return s ? yo(s.stem).map((first) => [`${first}o`, ...add(s.stem, PRESENT[s.kind]).slice(1)]) : [];
};

const present: readonly VerbGroup[] = [
  {
    id: 'ar', name: '-ar verbs', one: 'an -ar verb', ending: '-ar', make: presentPlain('ar'),
    rule: 'Most Spanish verbs end in -ar. Take off -ar and add the ending for the person.',
    models: [model('hablar', 'to speak'), model('comprar', 'to buy')],
  },
  {
    id: 'er', name: '-er verbs', one: 'an -er verb', ending: '-er', make: presentPlain('er'),
    rule: "Take off -er and add these endings. They're the -ar endings with e in place of a.",
    models: [model('comer', 'to eat'), model('beber', 'to drink')],
  },
  {
    id: 'ir', name: '-ir verbs', one: 'an -ir verb', ending: '-ir', make: presentPlain('ir'),
    rule: "Take off -ir and add these endings. They're the -er endings, except with nosotros and vosotros.",
    models: [model('vivir', 'to live'), model('abrir', 'to open')],
  },
  {
    id: 'ie', change: true, name: 'e to ie', one: 'an e to ie verb', make: presentBoot(KINDS, [['e', 'ie']]),
    rule: 'The endings are the ones you know. The e before them turns into ie, except with nosotros and vosotros.',
    models: [model('pensar', 'to think'), model('entender', 'to understand')],
  },
  {
    id: 'ue', change: true, name: 'o to ue', one: 'an o to ue verb', make: presentBoot(KINDS, [['o', 'ue'], ['u', 'ue']]),
    rule: 'The endings are the ones you know. The o before them turns into ue, except with nosotros and vosotros. Jugar does the same with its u: juego, jugamos.',
    models: [model('contar', 'to count, to tell'), model('volver', 'to go back')],
  },
  {
    id: 'i', change: true, name: 'e to i', one: 'an e to i verb', make: presentBoot(['ir'], [['e', 'i']]),
    rule: 'In some -ir verbs the e before the ending turns into i, except with nosotros and vosotros.',
    models: [model('pedir', 'to ask for'), model('servir', 'to serve')],
  },
  {
    id: 'go', change: true, name: 'yo with -go', one: 'a verb whose yo form ends in -go',
    make: presentYo((s) => [`${s}g`, `${s}ig`, ...(s.endsWith('c') ? [`${s.slice(0, -1)}g`] : [])]),
    rule: 'Only the yo form is different: it ends in -go. Salir gives salgo and poner gives pongo. Hacer gives hago, and traer and caer add an i: traigo, caigo.',
    models: [model('salir', 'to go out'), model('poner', 'to put')],
  },
  {
    id: 'zco', change: true, name: '-cer and -cir verbs', one: 'a verb whose yo form ends in -zco',
    make: presentYo((s) => (/[aeiou]c$/.test(s) ? [`${s.slice(0, -1)}zc`] : [])),
    rule: 'Only the yo form is different: when a vowel comes before -cer or -cir, it ends in -zco.',
    models: [model('conocer', 'to know'), model('conducir', 'to drive')],
  },
  {
    id: 'jo', change: true, name: '-ger and -gir verbs', one: 'a -ger or -gir verb', make: presentYo((s) => (s.endsWith('g') ? [`${s.slice(0, -1)}j`] : [])),
    rule: 'Only the yo form is different: the g is written j before o, so the sound stays the same.',
    models: [model('coger', 'to take'), model('dirigir', 'to direct')],
  },
  {
    id: 'uyo', change: true, name: '-uir verbs', one: 'a -uir verb',
    make: (verb) => { const s = cut(verb, 'ir'); return s?.endsWith('u') ? [add(s, 'yo yes ye imos ís yen')] : []; },
    rule: 'A y comes between the u and the ending, except with nosotros and vosotros.',
    models: [model('construir', 'to build'), model('incluir', 'to include')],
  },
  {
    id: 'accent', change: true, name: '-iar and -uar with an accent', one: 'a verb that takes an accent like enviar',
    make: (verb) => { const s = cut(verb, 'ar'); return s ? ways(...([['i', 'í'], ['u', 'ú']] as const).map(([v, á]) => (s.endsWith(v) ? boot(s, s.slice(0, -1) + á, PRESENT.ar) : undefined))) : []; },
    rule: 'The i or u before the ending is stressed, so it gets an accent, except with nosotros and vosotros.',
    models: [model('enviar', 'to send'), model('continuar', 'to continue')],
  },
];

const PRETERITE = { ar: 'é aste ó amos asteis aron', other: 'í iste ió imos isteis ieron' };
/** The spelling that keeps a stem's sound before e: busqué, llegué, empecé. */
const beforeE = (stem: string): string | undefined =>
  stem.endsWith('c') ? `${stem.slice(0, -1)}qu` : stem.endsWith('g') ? `${stem}u` : stem.endsWith('z') ? `${stem.slice(0, -1)}c` : undefined;

const preterite: readonly VerbGroup[] = [
  {
    id: 'ar', name: '-ar verbs', one: 'an -ar verb', ending: '-ar', make: (verb) => { const s = cut(verb, 'ar'); return s ? [add(s, PRETERITE.ar)] : []; },
    rule: 'Take off -ar and add these endings. The yo and él forms have an accent. The nosotros form is the same as in the present.',
    models: [model('hablar', 'to speak'), model('comprar', 'to buy')],
  },
  {
    id: 'er', name: '-er and -ir verbs', one: 'an -er or -ir verb', ending: '-er and -ir', make: (verb) => { const s = cut(verb, 'er', 'ir'); return s ? [add(s, PRETERITE.other)] : []; },
    rule: '-er and -ir verbs have the same endings here. Take off -er or -ir and add them.',
    models: [model('comer', 'to eat'), model('vivir', 'to live')],
  },
  {
    id: 'que', change: true, name: '-car, -gar and -zar verbs', one: 'a -car, -gar or -zar verb',
    make: (verb) => { const s = cut(verb, 'ar'); const yo = s && beforeE(s); return s && yo ? [[`${yo}é`, ...add(s, PRETERITE.ar).slice(1)]] : []; },
    rule: 'Only the yo form is different. Its spelling changes to keep the sound before é: c to qu, g to gu, z to c.',
    models: [model('buscar', 'to look for'), model('llegar', 'to arrive')],
  },
  {
    id: 'y', change: true, name: 'i to y', one: 'a verb with y in the él and ellos forms',
    make: (verb) => {
      const s = cut(verb, 'er', 'ir', 'ír');
      return !s ? [] : /[aeo]$/.test(s) ? [add(s, 'í íste yó ímos ísteis yeron')] : /u$/.test(s) ? [add(s, 'í iste yó imos isteis yeron')] : [];
    },
    rule: 'When a vowel comes before the ending, the él form ends in -yó and the ellos form in -yeron. After a, e or o, every other i has an accent.',
    models: [model('leer', 'to read'), model('construir', 'to build')],
  },
  {
    id: 'i', change: true, name: '-ir verbs with a change', one: 'an -ir verb that changes with él and ellos',
    make: (verb) => {
      const s = cut(verb, 'ir');
      return s ? ways(...([['e', 'i'], ['o', 'u']] as const).map(([from, to]) => { const other = swap(s, from, to); return other ? PRETERITE.other.split(' ').map((e, i) => (i === 2 || i === 5 ? other : s) + e) : undefined; })) : [];
    },
    rule: '-ir verbs that change in the present change here too, but only with él and ellos: e turns into i, and o into u.',
    models: [model('pedir', 'to ask for'), model('dormir', 'to sleep')],
  },
];

const imperfect: readonly VerbGroup[] = [
  {
    id: 'ar', name: '-ar verbs', one: 'an -ar verb', ending: '-ar', make: (verb) => { const s = cut(verb, 'ar'); return s ? [add(s, 'aba abas aba ábamos abais aban')] : []; },
    rule: 'Take off -ar and add these endings. The yo and él forms are the same.',
    models: [model('hablar', 'to speak'), model('comprar', 'to buy')],
  },
  {
    id: 'er', name: '-er and -ir verbs', one: 'an -er or -ir verb', ending: '-er and -ir', make: (verb) => { const s = cut(verb, 'er', 'ir', 'ír'); return s ? [add(s, 'ía ías ía íamos íais ían')] : []; },
    rule: '-er and -ir verbs have the same endings. Every form has an accent on the í.',
    models: [model('comer', 'to eat'), model('vivir', 'to live')],
  },
];

/** The infinitive with endings on it: every verb's future and conditional, bar the few with a stem of their own. */
const onInfinitive = (endings: string, rule: string): readonly VerbGroup[] => [{
  id: 'all', name: '', one: 'a regular verb', make: (verb) => (/[aeií]r$/.test(verb) ? [add(verb.replace('ír', 'ir'), endings)] : []), rule,
  models: [model('hablar', 'to speak'), model('comer', 'to eat'), model('vivir', 'to live')],
}];

const YO = 'present · yo';
/** The stem of a verb's yo form: conozco gives "conozc". */
const yoStems = (at: (key: string) => readonly string[]): string[] => at(YO).flatMap((f) => cut(f, 'o') ?? []);
const SUBJUNCTIVE = { ar: 'e es e emos éis en', other: 'a as a amos áis an' };

const subjunctive: readonly VerbGroup[] = [
  {
    id: 'ar', name: '-ar verbs', one: 'an -ar verb', ending: '-ar', make: (verb, at) => (cut(verb, 'ar') ? yoStems(at).map((s) => add(s, SUBJUNCTIVE.ar)) : []),
    rule: 'Take the yo form of the present, take off -o, and add endings with e. -ar verbs get the vowel -er verbs usually have.',
    models: [model('hablar', 'to speak', { [YO]: 'hablo' }), model('comprar', 'to buy', { [YO]: 'compro' })],
  },
  {
    id: 'er', name: '-er and -ir verbs', one: 'an -er or -ir verb', ending: '-er and -ir', make: (verb, at) => (cut(verb, 'er', 'ir') ? yoStems(at).map((s) => add(s, SUBJUNCTIVE.other)) : []),
    rule: 'Take the yo form of the present, take off -o, and add endings with a. Whatever is different about the yo form stays in every person: tengo, tenga, tengamos.',
    models: [model('comer', 'to eat', { [YO]: 'como' }), model('tener', 'to have', { [YO]: 'tengo' })],
  },
  {
    id: 'stem', change: true, name: 'e to ie and o to ue', one: 'a verb that changes its stem',
    make: (verb, at) => {
      const s = split(verb);
      if (!s) return [];
      const endings = s.kind === 'ar' ? SUBJUNCTIVE.ar : SUBJUNCTIVE.other;
      const we = s.kind === 'ir' ? [swap(s.stem, 'e', 'i'), swap(s.stem, 'o', 'u')] : [s.stem];
      return yoStems(at).flatMap((yo) => ways(...we.map((w) => (w === undefined ? undefined : boot(w, yo, endings)))));
    },
    rule: 'The stem changes in the same persons as in the present, so nosotros and vosotros keep the plain e or o: piense, pensemos. In -ir verbs those two have i or u: sienta, sintamos; duerma, durmamos.',
    models: [model('pensar', 'to think', { [YO]: 'pienso' }), model('volver', 'to go back', { [YO]: 'vuelvo' }), model('sentir', 'to feel', { [YO]: 'siento' })],
  },
  {
    id: 'que', change: true, name: '-car, -gar and -zar verbs', one: 'a -car, -gar or -zar verb',
    make: (verb, at) => (cut(verb, 'ar') ? ways(...yoStems(at).map((s) => { const e = beforeE(s); return e ? add(e, SUBJUNCTIVE.ar) : undefined; })) : []),
    rule: 'The endings are the -ar ones. The spelling changes in every person to keep the sound before e: c to qu, g to gu, z to c.',
    models: [model('buscar', 'to look for', { [YO]: 'busco' }), model('llegar', 'to arrive', { [YO]: 'llego' })],
  },
];

const EL = 'present · él';

export const SPANISH: TenseGroups = {
  present,
  preterite,
  imperfect,
  future: onInfinitive('é ás á emos éis án', 'Add the endings to the whole infinitive, without taking anything off. They are the same for -ar, -er and -ir verbs.'),
  conditional: onInfinitive('ía ías ía íamos íais ían', 'Add the endings to the whole infinitive, without taking anything off. They are the imperfect endings of -er and -ir verbs, and the same for every verb.'),
  'present subjunctive': subjunctive,
  perfect: [
    {
      id: 'ar', name: '-ar verbs', one: 'an -ar verb', ending: '-ar', make: (verb) => { const s = cut(verb, 'ar'); return s ? [[`${s}ado`]] : []; },
      rule: 'Take off -ar and add -ado. It stays the same for every person: he hablado, has hablado.',
      models: [model('hablar', 'to speak'), model('comprar', 'to buy')],
    },
    {
      id: 'er', name: '-er and -ir verbs', one: 'an -er or -ir verb', ending: '-er and -ir', make: (verb) => { const s = cut(verb, 'er', 'ir', 'ír'); return s ? [[/[aeo]$/.test(s) ? `${s}ído` : `${s}ido`]] : []; },
      rule: 'Take off -er or -ir and add -ido. After a, e or o it has an accent: leer gives leído.',
      models: [model('comer', 'to eat'), model('vivir', 'to live'), model('leer', 'to read')],
    },
  ],
  progressive: [
    {
      id: 'ar', name: '-ar verbs', one: 'an -ar verb', ending: '-ar', make: (verb) => { const s = cut(verb, 'ar'); return s ? [[`${s}ando`]] : []; },
      rule: 'Take off -ar and add -ando.',
      models: [model('hablar', 'to speak'), model('comprar', 'to buy')],
    },
    {
      id: 'er', name: '-er and -ir verbs', one: 'an -er or -ir verb', ending: '-er and -ir', make: (verb) => { const s = cut(verb, 'er', 'ir'); return s ? [[`${s}iendo`]] : []; },
      rule: 'Take off -er or -ir and add -iendo.',
      models: [model('comer', 'to eat'), model('vivir', 'to live')],
    },
    {
      id: 'change', change: true, name: '-er and -ir verbs with a change', one: 'a verb that changes in the gerund',
      make: (verb) => {
        const s = cut(verb, 'er', 'ir', 'ír');
        if (!s) return [];
        const other = verb.endsWith('ir') ? [swap(s, 'e', 'i'), swap(s, 'o', 'u')] : [];
        return ways(/[aeou]$/.test(s) ? [`${s}yendo`] : undefined, ...other.map((o) => (o ? [`${o}iendo`] : undefined)));
      },
      rule: 'After a vowel, -iendo is written -yendo: leer gives leyendo. -ir verbs that change in the present have i or u here: pedir gives pidiendo, dormir gives durmiendo.',
      models: [model('leer', 'to read'), model('pedir', 'to ask for'), model('dormir', 'to sleep')],
    },
  ],
  imperative: [{
    id: 'all', name: '', one: 'a regular verb', make: (_, at) => at(EL).map((f) => [f]),
    rule: 'To tell one person you know well to do something, use the él form of the present by itself.',
    models: [model('hablar', 'to speak', { [EL]: 'habla' }), model('comer', 'to eat', { [EL]: 'come' }), model('pensar', 'to think', { [EL]: 'piensa' })],
  }],
};
