import { add, cut, model, type FormAt, type TenseGroups, type VerbGroup } from '../verbRules';

/** Greek's verb groups (verbGroups.ts). Persons in order: εγώ, εσύ, αυτός, εμείς, εσείς, αυτοί. */

// ==== Accents ====

const PLAIN: Readonly<Record<string, string>> = { ά: 'α', έ: 'ε', ή: 'η', ί: 'ι', ό: 'ο', ύ: 'υ', ώ: 'ω', ΐ: 'ϊ', ΰ: 'ϋ' };
const ACCENTED: Readonly<Record<string, string>> = Object.fromEntries(Object.entries(PLAIN).map(([a, b]) => [b, a]));
const bare = (word: string): string => word.replace(/[άέήίόύώΐΰ]/g, (l) => PLAIN[l]);
/** `stem` with the accent on its last vowel but `back`. `joined`: ι before a vowel is no syllable of its own (νιώθω). */
function accent(stem: string, back: number, joined: boolean): string | undefined {
  const s = bare(stem);
  const vowels = [...s.matchAll(joined ? /[ιυ]?(?:αι|ει|οι|υι|ου|αυ|ευ|[αεηιουωϊϋ])/g : /αι|ει|οι|υι|ου|αυ|ευ|[αεηιουωϊϋ]/g)];
  const v = vowels[vowels.length - 1 - back];
  if (!v) return undefined;
  const at = v.index + v[0].length - 1;
  return s.slice(0, at) + ACCENTED[s[at]] + s.slice(at + 1);
}
/** Both ways of counting syllables, each once. */
const both = <T,>(make: (joined: boolean) => T | undefined): T[] => {
  const [a, b] = [make(false), make(true)];
  return [a, ...(JSON.stringify(a) === JSON.stringify(b) ? [] : [b])].filter((t): t is T => t !== undefined);
};

/** A past's six forms from its stem with no accent: the accent goes three syllables back, and a one-syllable stem gets έ in front (έγραψα, γράψαμε). */
const pastOf = (stem: string): string[][] => both((joined) => {
  const near = accent(stem, 0, joined);
  const far = accent(stem, 1, joined) ?? `έ${bare(stem)}`;
  return near ? [...add(far, 'α ες ε'), ...add(near, 'αμε ατε'), `${far}αν`] : undefined;
});
/** The past in -ηκα, from what comes before it. */
const ikaOf = (stem: string): string[][] => both((joined) => {
  const far = accent(stem, 0, joined);
  return far ? [...add(far, 'ηκα ηκες ηκε'), ...add(bare(stem), 'ήκαμε ήκατε'), `${far}ηκαν`] : undefined;
});

// ==== The present ====

const present: readonly VerbGroup[] = [
  {
    id: 'ω', name: '-ω verbs', one: 'an -ω verb', ending: '-ω', make: (verb) => { const s = cut(verb, 'ω'); return s ? [add(s, 'ω εις ει ουμε ετε ουν')] : []; },
    rule: 'When the accent is not on the ω, take it off and add these endings. The accent stays where it is.',
    models: [model('γράφω', 'to write'), model('θέλω', 'to want')],
  },
  {
    id: 'άω', name: '-άω verbs', one: 'an -άω verb', ending: '-άω', make: (verb) => { const s = cut(verb, 'άω', 'ώ'); return s ? [add(s, 'άω άς άει άμε άτε άνε'), add(s, 'ώ άς ά άμε άτε ούν')] : []; },
    rule: 'The accent is on the ending, and α runs through every form. You also hear -ώ for -άω, -ά for -άει and -ούν for -άνε.',
    models: [model('μιλάω', 'to speak'), model('αγαπάω', 'to love')],
  },
  {
    id: 'ώ', name: '-ώ verbs', one: 'an -ώ verb', ending: '-ώ', make: (verb) => { const s = cut(verb, 'ώ'); return s ? [add(s, 'ώ είς εί ούμε είτε ούν')] : []; },
    rule: 'The accent is on the ending, with ει and ου where -άω verbs have α.',
    models: [model('μπορώ', 'to be able to'), model('οδηγώ', 'to drive')],
  },
  {
    id: 'ομαι', name: '-ομαι verbs', one: 'an -ομαι verb', ending: '-ομαι', make: (verb) => { const s = cut(verb, 'ομαι'); return s ? [[...add(s, 'ομαι εσαι εται'), `${bare(s)}όμαστε`, ...add(s, 'εστε ονται')]] : []; },
    rule: 'Take off -ομαι and add these endings. With εμείς the accent moves to -όμαστε.',
    models: [model('έρχομαι', 'to come'), model('σκέφτομαι', 'to think')],
  },
  {
    id: 'άμαι', name: '-άμαι verbs', one: 'an -άμαι verb', ending: '-άμαι', make: (verb) => { const s = cut(verb, 'άμαι'); return s ? [add(s, 'άμαι άσαι άται όμαστε άστε ούνται')] : []; },
    rule: 'Only a few verbs are like this. The endings have ά, but -όμαστε with εμείς and -ούνται with αυτοί.',
    models: [model('κοιμάμαι', 'to sleep'), model('θυμάμαι', 'to remember')],
  },
  {
    id: 'ούμαι', name: '-ούμαι verbs', one: 'an -ούμαι verb', ending: '-ούμαι', make: (verb) => { const s = cut(verb, 'ούμαι'); return s ? [add(s, 'ούμαι είσαι είται ούμαστε είστε ούνται')] : []; },
    rule: 'Take off -ούμαι and add these endings. The accent is always on the ending.',
    models: [model('αρνούμαι', 'to refuse'), model('συνεννοούμαι', 'to come to an understanding')],
  },
  {
    id: 'λέω', name: 'short verbs like λέω', one: 'a short verb like λέω',
    make: (verb) => {
      const s = cut(verb, 'ω');
      if (!s || !/[αειουάέίόύώ]$/.test(s)) return [];
      // A form of one syllable has no accent: λες, but ακούς.
      const you = `${/[αεηιουω].*[ά-ώ]/.test(s) ? s : bare(s)}ς`;
      return [[`${s}ω`, you, `${s}ει`, ...add(s, 'με τε νε')]];
    },
    rule: 'When a vowel comes before -ω, the endings are short: -ς, -ει, -με, -τε, -νε.',
    models: [model('λέω', 'to say'), model('ακούω', 'to hear, to listen')],
  },
];

// ==== The past ====

/** A present stem with its last letters changed for the past. */
const swaps = (verb: string, changes: readonly [RegExp, string][]): string[] => {
  const s = cut(verb, 'ω');
  return s ? changes.filter(([from]) => from.test(s)).map(([from, to]) => bare(s).replace(new RegExp(bare(from.source)), to)) : [];
};
const onStems = (stems: readonly string[], forms: (stem: string) => string[][]): string[][] => stems.flatMap(forms);

const past: readonly VerbGroup[] = [
  {
    id: 'σα', name: 'verbs with -σα', one: 'a verb with -σα', ending: '-σα', make: (verb) => onStems(swaps(verb, [[/[ζνθτ]$/, 'σ']]), pastOf),
    rule: 'Most verbs in -ζω and -νω change the ζ or ν to σ. The accent moves to the third syllable from the end, and a verb too short to have one gets έ in front: χάνω, έχασα.',
    models: [model('αγοράζω', 'to buy'), model('πληρώνω', 'to pay'), model('χάνω', 'to lose')],
  },
  {
    id: 'ησα', name: 'verbs with -ησα', one: 'a verb with -ησα', ending: '-ησα', make: (verb) => { const s = cut(verb, 'άω', 'ώ'); return s ? pastOf(`${s}ησ`) : []; },
    rule: 'Most -άω and -ώ verbs take off the ending and add -ησα. The accent moves to the third syllable from the end.',
    models: [model('μιλάω', 'to speak'), model('ζητάω', 'to ask for'), model('οδηγώ', 'to drive')],
  },
  {
    id: 'ψα', name: 'verbs with -ψα', one: 'a verb with -ψα', ending: '-ψα', make: (verb) => onStems(swaps(verb, [[/(πτ|φτ|[βπφ])$/, 'ψ'], [/εύ$/, 'εψ'], [/αύ$/, 'αψ']]), pastOf),
    rule: 'β, π and φ turn into ψ, and -εύω turns into -εψα: δουλεύω, δούλεψα.',
    models: [model('γράφω', 'to write'), model('δουλεύω', 'to work')],
  },
  {
    id: 'ξα', name: 'verbs with -ξα', one: 'a verb with -ξα', ending: '-ξα', make: (verb) => onStems(swaps(verb, [[/(χν|[κγχ])$/, 'ξ']]), pastOf),
    rule: 'κ, γ, χ and χν turn into ξ.',
    models: [model('ανοίγω', 'to open'), model('τρέχω', 'to run'), model('φτιάχνω', 'to make, to fix', undefined, 1)],
  },
  {
    id: 'ηκα', name: '-ομαι verbs', one: 'an -ομαι verb', ending: '-ηκα',
    make: (verb) => {
      const s = cut(verb, 'ομαι');
      if (!s) return [];
      const b = bare(s);
      const found: string[] = [];
      for (const [from, to] of [[/ζ$/, ['στ']], [/ν$/, ['θ', 'νθ', 'στ']], [/(πτ|φτ|[βπφ])$/, ['φτ', 'φθ']], [/(χν|[κγχ])$/, ['χτ', 'χθ']], [/ευ$/, ['ευτ', 'ευθ']]] as const) {
        if (from.test(b)) found.push(...to.map((t) => b.replace(from, t)));
      }
      return onStems(found, ikaOf);
    },
    rule: 'The past ends in -ηκα, with τ or θ before it: -ζομαι gives -στηκα, -φτομαι and -βομαι give -φτηκα, -χομαι gives -χτηκα and -νομαι gives -θηκα.',
    models: [model('εργάζομαι', 'to work'), model('σκέφτομαι', 'to think')],
  },
  {
    id: 'ήθηκα', name: '-άμαι and -ούμαι verbs', one: 'an -άμαι or -ούμαι verb', ending: '-ήθηκα', make: (verb) => { const s = cut(verb, 'άμαι', 'ούμαι'); return s ? ikaOf(`${s}ηθ`) : []; },
    rule: 'Take off -άμαι or -ούμαι and add -ήθηκα.',
    models: [model('κοιμάμαι', 'to sleep'), model('φοβάμαι', 'to be afraid')],
  },
];

const imperfect: readonly VerbGroup[] = [
  {
    id: 'ω', name: '-ω verbs', one: 'an -ω verb', ending: '-ω', make: (verb) => { const s = cut(verb, 'ω'); return s ? pastOf(s) : []; },
    rule: "Keep the present's stem and add the past endings. The accent moves to the third syllable from the end, and a verb too short to have one gets έ in front: γράφω, έγραφα.",
    models: [model('γράφω', 'to write'), model('διαβάζω', 'to read')],
  },
  {
    id: 'ούσα', name: '-άω and -ώ verbs', one: 'an -άω or -ώ verb', ending: '-άω and -ώ', make: (verb) => { const s = cut(verb, 'άω', 'ώ'); return s ? [add(s, 'ούσα ούσες ούσε ούσαμε ούσατε ούσαν')] : []; },
    rule: 'Take off -άω or -ώ and add these endings, which all have ούσ.',
    models: [model('μιλάω', 'to speak'), model('μπορώ', 'to be able to')],
  },
  {
    id: 'όμουν', name: '-ομαι and -άμαι verbs', one: 'an -ομαι or -άμαι verb', ending: '-ομαι',
    make: (verb) => {
      const s = cut(verb, 'ομαι', 'άμαι');
      if (!s) return [];
      const forms = add(bare(s), 'όμουν όσουν όταν όμασταν όσασταν');
      return [[...forms, `${s}ονταν`], [...forms, `${bare(s)}όντουσαν`], [...forms, `${bare(s)}όνταν`], [...forms, `${bare(s)}ούνταν`]];
    },
    rule: 'Take off -ομαι or -άμαι and add these endings, with the accent on the ό.',
    models: [model('έρχομαι', 'to come'), model('σκέφτομαι', 'to think')],
  },
];

// ==== The tenses built on the past ====

const EGO = 'past · εγώ';
/** The stem of a past in -α, with the έ a short one has in front taken off as well: έγραψα gives γραψ. */
const pastStems = (at: FormAt): string[] => at(EGO).filter((p) => !p.endsWith('ηκα')).flatMap((p) => { const s = cut(p, 'α'); return s ? [...(s.startsWith('έ') ? [bare(s.slice(1))] : []), bare(s)] : []; });
const after = (lead: string, forms: readonly string[]): string[] => forms.map((f) => `${lead} ${f}`);
const nonPast = (at: FormAt, lead: string): string[][] => pastStems(at).flatMap((s) => both((joined) => { const near = accent(s, 0, joined); return near ? after(lead, add(near, 'ω εις ει ουμε ετε ουν')) : undefined; }));
const nonPastIka = (at: FormAt, lead: string): string[][] => at(EGO).flatMap((p) => { const s = cut(p, 'ηκα'); return s ? [after(lead, add(bare(s), 'ώ είς εί ούμε είτε ούν'))] : []; });

const PERSONS = ['εγώ', 'εσύ', 'αυτός', 'εμείς', 'εσείς', 'αυτοί'];
/** Each person of the future with να in place of θα. */
const likeFuture = (at: FormAt): string[][] => {
  const futures = PERSONS.map((p) => at(`future · ${p}`).filter((f) => f !== 'θα'));
  if (futures.some((f) => !f.length)) return [];
  return Array.from({ length: Math.max(...futures.map((f) => f.length)) }, (_, i) => after('να', futures.map((f) => f[Math.min(i, f.length - 1)])));
};
const HE = 'future · αυτός';
const helped = (forms: string) => (_: string, at: FormAt): string[][] => at(HE).filter((f) => f !== 'θα').map((f) => forms.split(' ').map((e) => `${e} ${f}`));

export const GREEK: TenseGroups = {
  present,
  past,
  imperfect,
  future: [
    {
      id: 'ω', name: 'verbs with a past in -α', one: 'a verb whose past ends in -α', ending: '-ω', make: (_, at) => nonPast(at, 'θα'),
      rule: "Take the simple past's stem and add the present endings of -ω verbs. An έ in front goes away: έγραψα gives θα γράψω.",
      models: [model('γράφω', 'to write', { [EGO]: 'έγραψα' }), model('αγοράζω', 'to buy', { [EGO]: 'αγόρασα' })],
    },
    {
      id: 'ώ', name: 'verbs with a past in -ηκα', one: 'a verb whose past ends in -ηκα', ending: '-ώ', make: (_, at) => nonPastIka(at, 'θα'),
      rule: 'Take -ηκα off the simple past and add the present endings of -ώ verbs, with the accent on them: σκέφτηκα gives θα σκεφτώ.',
      models: [model('σκέφτομαι', 'to think', { [EGO]: 'σκέφτηκα' }), model('κοιμάμαι', 'to sleep', { [EGO]: 'κοιμήθηκα' })],
    },
  ],
  subjunctive: [{
    id: 'all', name: '', one: 'a regular verb', make: (_, at) => [...likeFuture(at), ...nonPast(at, 'να'), ...nonPastIka(at, 'να')],
    rule: 'The forms after να are the ones you know from the future, with να in place of θα.',
    models: [model('γράφω', 'to write', { [EGO]: 'έγραψα' }), model('σκέφτομαι', 'to think', { [EGO]: 'σκέφτηκα' })],
  }],
  perfect: [{
    id: 'all', name: '', one: 'a regular verb', make: helped('έχω έχεις έχει έχουμε έχετε έχουν'),
    rule: 'Use έχω and the form αυτός has in the future, without θα. Only έχω changes with the person.',
    models: [model('γράφω', 'to write', { [HE]: 'γράψει' }), model('σκέφτομαι', 'to think', { [HE]: 'σκεφτεί' })],
  }],
  pluperfect: [{
    id: 'all', name: '', one: 'a regular verb', make: helped('είχα είχες είχε είχαμε είχατε είχαν'),
    rule: 'The same as the perfect, with είχα in place of έχω.',
    models: [model('γράφω', 'to write', { [HE]: 'γράψει' }), model('σκέφτομαι', 'to think', { [HE]: 'σκεφτεί' })],
  }],
};
