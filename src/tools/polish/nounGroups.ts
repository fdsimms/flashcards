import { pl, sg } from '../lessonKeys';
import { either, modelNouns, nounGroups, type NounGroup } from '../nounRules';
import { cut, type FormAt } from '../verbRules';

/** Polish's noun groups, a case at a time (nounRules.ts). The order within a case is the order they're taught. */

const CASES = ['nominative', 'genitive', 'dative', 'accusative', 'instrumental', 'locative', 'vocative'];

export const POLISH_NOUNS = modelNouns(CASES, {
  kobieta: ['woman', 'kobieta kobiety kobiecie kobietę kobietą kobiecie kobieto', 'kobiety kobiet kobietom kobiety kobietami kobietach kobiety'],
  herbata: ['tea', 'herbata herbaty herbacie herbatę herbatą herbacie herbato', 'herbaty herbat herbatom herbaty herbatami herbatach herbaty'],
  szkoła: ['school', 'szkoła szkoły szkole szkołę szkołą szkole szkoło', 'szkoły szkół szkołom szkoły szkołami szkołach szkoły'],
  książka: ['book', 'książka książki książce książkę książką książce książko', 'książki książek książkom książki książkami książkach książki'],
  córka: ['daughter', 'córka córki córce córkę córką córce córko', 'córki córek córkom córki córkami córkach córki'],
  ulica: ['street', 'ulica ulicy ulicy ulicę ulicą ulicy ulico', 'ulice ulic ulicom ulice ulicami ulicach ulice'],
  kuchnia: ['kitchen', 'kuchnia kuchni kuchni kuchnię kuchnią kuchni kuchnio', 'kuchnie kuchni kuchniom kuchnie kuchniami kuchniach kuchnie'],
  babcia: ['grandma', 'babcia babci babci babcię babcią babci babciu', 'babcie babć babciom babcie babciami babciach babcie'],
  noc: ['night', 'noc nocy nocy noc nocą nocy nocy', 'noce nocy nocom noce nocami nocach noce'],
  kość: ['bone', 'kość kości kości kość kością kości kości', 'kości kości kościom kości kośćmi kościach kości'],
  rzecz: ['thing', 'rzecz rzeczy rzeczy rzecz rzeczą rzeczy rzeczy', 'rzeczy rzeczy rzeczom rzeczy rzeczami rzeczach rzeczy'],
  ptak: ['bird', 'ptak ptaka ptakowi ptaka ptakiem ptaku ptaku', 'ptaki ptaków ptakom ptaki ptakami ptakach ptaki'],
  student: ['student', 'student studenta studentowi studenta studentem studencie studencie', 'studenci studentów studentom studentów studentami studentach studenci'],
  kelner: ['waiter', 'kelner kelnera kelnerowi kelnera kelnerem kelnerze kelnerze', 'kelnerzy kelnerów kelnerom kelnerów kelnerami kelnerach kelnerzy'],
  lekarz: ['doctor', 'lekarz lekarza lekarzowi lekarza lekarzem lekarzu lekarzu', 'lekarze lekarzy lekarzom lekarzy lekarzami lekarzach lekarze'],
  telefon: ['phone', 'telefon telefonu telefonowi telefon telefonem telefonie telefonie', 'telefony telefonów telefonom telefony telefonami telefonach telefony'],
  sklep: ['store', 'sklep sklepu sklepowi sklep sklepem sklepie sklepie', 'sklepy sklepów sklepom sklepy sklepami sklepach sklepy'],
  papier: ['paper', 'papier papieru papierowi papier papierem papierze papierze', 'papiery papierów papierom papiery papierami papierach papiery'],
  hotel: ['hotel', 'hotel hotelu hotelowi hotel hotelem hotelu hotelu', 'hotele hoteli hotelom hotele hotelami hotelach hotele'],
  budynek: ['building', 'budynek budynku budynkowi budynek budynkiem budynku budynku', 'budynki budynków budynkom budynki budynkami budynkach budynki'],
  stół: ['table', 'stół stołu stołowi stół stołem stole stole', 'stoły stołów stołom stoły stołami stołach stoły'],
  ogród: ['garden', 'ogród ogrodu ogrodowi ogród ogrodem ogrodzie ogrodzie', 'ogrody ogrodów ogrodom ogrody ogrodami ogrodach ogrody'],
  okno: ['window', 'okno okna oknu okno oknem oknie okno', 'okna okien oknom okna oknami oknach okna'],
  miasto: ['city', 'miasto miasta miastu miasto miastem mieście miasto', 'miasta miast miastom miasta miastami miastach miasta'],
  piwo: ['beer', 'piwo piwa piwu piwo piwem piwie piwo', 'piwa piw piwom piwa piwami piwach piwa'],
  jabłko: ['apple', 'jabłko jabłka jabłku jabłko jabłkiem jabłku jabłko', 'jabłka jabłek jabłkom jabłka jabłkami jabłkach jabłka'],
  mieszkanie: ['apartment', 'mieszkanie mieszkania mieszkaniu mieszkanie mieszkaniem mieszkaniu mieszkanie', 'mieszkania mieszkań mieszkaniom mieszkania mieszkaniami mieszkaniach mieszkania'],
});

/** Before an ending, a soft consonant is written with an i: koń, konia. */
const SOFTENED: readonly [string, string][] = [['dź', 'dzi'], ['ń', 'ni'], ['ś', 'si'], ['ć', 'ci'], ['ź', 'zi']];
const swap = (text: string, pairs: readonly (readonly [string, string])[]): string | undefined => {
  const pair = pairs.find(([from]) => text.endsWith(from));
  return pair && text.slice(0, -pair[0].length) + pair[1];
};
const VOWEL = /[aeiouyąęó]$/;
/** `stem` with an ending on it: koń + a, kość + i, ptak + y (written ki). */
const on = (stem: string, ending: string): string => {
  const soft = swap(stem, SOFTENED);
  if (soft) return soft + (ending.startsWith('i') ? ending.slice(1) : ending.startsWith('y') ? ending.slice(1) : ending);
  if (stem.endsWith('i') && /^[iy]/.test(ending)) return stem + ending.slice(1);
  if (/[kglj]$/.test(stem) && ending.startsWith('y')) return `${stem}i${ending.slice(1)}`;
  if (/[kg]$/.test(stem) && ending.startsWith('e')) return `${stem}i${ending}`;
  return stem + ending;
};
const feminine = (noun: string): string | undefined => cut(noun, 'a');
const neuter = (noun: string): string | undefined => cut(noun, 'um', 'o', 'e');
/** A noun with no ending of its own. */
const bare = (noun: string): string | undefined => (VOWEL.test(noun) ? undefined : noun);

/** What a noun's endings go on. One with no ending of its own may change on the way (stół, stołu), which its genitive has done already. */
function stemOf(noun: string, at: FormAt): string | undefined {
  if (!bare(noun)) return feminine(noun) ?? neuter(noun);
  const [genitive] = at(sg('genitive'));
  if (!genitive) return undefined;
  return /li$/.test(genitive) ? genitive.slice(0, -1) : genitive.endsWith('i') ? genitive : cut(genitive, 'a', 'u', 'y');
}
/** The consonant a soft ending needs before it: kobieta, kobiecie. */
const SOFT: readonly [string, string][] = [
  ['st', 'ści'], ['zd', 'ździ'], ['sł', 'śl'], ['zł', 'źl'], ['sn', 'śni'], ['zn', 'źni'], ['ch', 'sz'], ['t', 'ci'], ['d', 'dzi'], ['s', 'si'], ['z', 'zi'],
  ['n', 'ni'], ['m', 'mi'], ['p', 'pi'], ['b', 'bi'], ['w', 'wi'], ['f', 'fi'], ['ł', 'l'], ['r', 'rz'], ['k', 'c'], ['g', 'dz'],
];
/** Miasto, mieście: an a or an o after a soft consonant turns into e before one. */
const vowelMoved = (form: string | undefined): string | undefined => form?.replace(/(i|l)[ao](?=[^aeiouyąęó]+[eiy]*$)/, '$1e');
const softE = (stem: string | undefined): string | undefined => { const s = stem && swap(stem, SOFT); return s && `${s}e`; };
/** Whether a stem ends in a consonant that takes -u in the locative and -e in the plural: c, cz, sz, rz, ż, l, j and the ones written with i. */
const isSoft = (stem: string): boolean => /(?:[ciljżńśćź]|[csr]z|dz)$/.test(stem);
/** The stem with nothing after it: kobiet, babć, mieszkań. */
const nothingOn = (stem: string): string => swap(stem, SOFTENED.map(([soft, i]) => [i, soft] as const)) ?? stem;
/** A noun whose last vowel goes or changes before an ending: budynek, budynk-; stół, stoł-; ząb, zęb-. */
function vowelChanged(noun: string): string[] {
  if (!bare(noun)) return [];
  const out = [noun.replace(/i?e([^aeiouyąęó]+)$/, '$1'), noun.replace(/ó(?=[^aeiouyąęó]+$)/, 'o'), noun.replace(/ą(?=[^aeiouyąęó]+$)/, 'ę')];
  return out.filter((s) => s !== noun);
}
/** What a plural with no ending puts in: książk, książek; okn, okien; szkoł, szkół. */
function vowelAdded(stem: string): string[] {
  const cluster = /^(.*[^aeiouyąęó])([^aeiouyąęó])$/.exec(stem);
  return [
    ...(cluster ? [`${cluster[1]}${/[kg]$/.test(cluster[1]) ? 'ie' : 'e'}${cluster[2]}`] : []),
    stem.replace(/o(?=[^aeiouyąęó]+$)/, 'ó'), stem.replace(/ę(?=[^aeiouyąęó]+$)/, 'ą'),
  ].filter((s) => s !== stem);
}
/** A man's plural: student, studenci; kelner, kelnerzy; strażak, strażacy; lekarz, lekarze. */
function menPlural(stem: string): (string | undefined)[] {
  const hard: readonly [string, string][] = [['ch', 'si'], ['r', 'rzy'], ['k', 'cy'], ['g', 'dzy'], ['ł', 'li'], ...SOFT.filter(([from]) => !['ch', 'r', 'k', 'g', 'ł'].includes(from))];
  const made = isSoft(stem) ? (/[^cs]c$/.test(stem) ? `${stem}y` : `${stem}e`) : swap(stem, hard);
  return [made, vowelMoved(made), on(stem, 'owie')];
}
/** The noun with `ending`, or nothing for one the rule isn't about. */
const withEnding = (stem: string | undefined, ending: string): string | undefined => (stem === undefined ? undefined : on(stem, ending));
const same = (key: string, when: (noun: string, form: string) => boolean = () => true) => (noun: string, at: FormAt) => either(...at(key).filter((form) => when(noun, form)));

/** The plural of things, animals and women, which is one form in the nominative and the accusative. */
const PLURAL: readonly NounGroup[] = [
  {
    id: 'y', name: 'most nouns', one: '', ending: '-y', make: (noun, at) => { const s = bare(noun) ? stemOf(noun, at) : feminine(noun); return s && !isSoft(s) ? either(on(s, 'y')) : []; },
    rule: "Take off -a, if there is one, and add -y. After k and g it's -i: książka, książki. The plural is the same form for the subject of a sentence.",
    models: ['telefon', 'kobieta', 'ptak', 'herbata'],
  },
  {
    id: 'a', name: 'neuter nouns', one: 'a neuter noun', ending: '-a', make: (noun) => either(withEnding(neuter(noun), 'a')),
    rule: 'Neuter nouns end in -a: take off -o or -e and add it.',
    models: ['okno', 'miasto', 'mieszkanie'],
  },
  {
    id: 'e', name: 'nouns with a soft consonant', one: 'a noun with a soft consonant', ending: '-e',
    make: (noun, at) => { const s = bare(noun) ? stemOf(noun, at) : feminine(noun); return either(s && isSoft(s) ? `${s}e` : undefined, bare(noun) ? at(sg('genitive')).find((g) => /[iy]$/.test(g)) : undefined); },
    rule: 'After c, cz, sz, rz, ż, l, j and the consonants written with i, the ending is -e: ulica, ulice; kuchnia, kuchnie. Some feminine nouns with no -a take -i or -y instead: kość, kości; rzecz, rzeczy.',
    models: ['ulica', 'hotel', 'kuchnia', 'kość'],
  },
];

export const POLISH_NOUN_GROUPS = nounGroups(POLISH_NOUNS, {
  [sg('accusative')]: [
    { id: 'a', name: '-a nouns', one: 'an -a noun', ending: '-ę', make: (noun) => either(withEnding(feminine(noun), 'ę')), rule: 'For a noun ending in -a, change the -a to -ę.', models: ['kobieta', 'herbata', 'córka'] },
    {
      id: 'alive', name: 'people and animals', one: 'a noun for a person or an animal', used: 'the ending for people and animals', make: (noun, at) => (bare(noun) ? either(on(noun, 'a'), ...at(sg('genitive')).filter((g) => g.endsWith('a'))) : []),
      rule: 'Masculine nouns for people and animals add -a. Some lose the e before their last consonant: pies, psa.',
      models: ['ptak', 'student', 'lekarz'],
    },
    { id: 'same', name: 'all other nouns', one: '', make: (noun) => (noun.endsWith('a') ? [] : [[noun]]), rule: 'Masculine nouns for things, neuter nouns, and feminine nouns with no -a stay as they are.', models: ['telefon', 'okno', 'noc'] },
  ],
  [pl('accusative')]: [
    ...PLURAL,
    {
      id: 'men', name: 'men', one: 'a noun for a man', used: 'the ending for men', make: (noun, at) => { const s = stemOf(noun, at); return neuter(noun) ? [] : either(withEnding(s, 'ów'), s && isSoft(s) ? on(s, 'y') : undefined); },
      rule: "Nouns for men, and for groups with a man in them, end in -ów: student, studentów. After a soft consonant it's -y or -i: lekarz, lekarzy. It's the same form as the genitive plural.",
      models: ['student', 'kelner', 'lekarz'],
    },
  ],
  [sg('genitive')]: [
    {
      id: 'a', name: '-a nouns', one: 'an -a noun', ending: '-y', make: (noun) => { const s = feminine(noun); return s ? either(on(s, 'y'), /i$/.test(s) ? `${s}i` : undefined, /[aeiouy]j$/.test(s) ? `${s.slice(0, -1)}i` : undefined) : []; },
      rule: "Take off -a and add -y. After k, g, l and j it's -i: książka, książki. And -ia turns into -i: kuchnia, kuchni.",
      models: ['kobieta', 'książka', 'kuchnia'],
    },
    {
      id: 'alive', name: 'people and animals', one: '', used: 'the ending for people and animals', make: (noun) => either(withEnding(bare(noun), 'a')),
      rule: 'Masculine nouns for people and animals add -a, the same as in the accusative. So do some things, e.g. chleb, chleba.',
      models: ['ptak', 'student', 'lekarz'],
    },
    {
      id: 'thing', name: 'masculine things', one: 'a thing', used: 'the ending for things', make: (noun) => either(withEnding(bare(noun), 'u')),
      rule: 'Most masculine things add -u. People and animals add -a, and so do some things, e.g. chleb, chleba.',
      models: ['telefon', 'sklep', 'papier'],
    },
    { id: 'neuter', name: 'neuter nouns', one: 'a neuter noun', ending: '-a', make: (noun) => either(withEnding(cut(noun, 'o', 'e'), 'a')), rule: 'Take off -o or -e and add -a.', models: ['okno', 'miasto', 'mieszkanie'] },
    {
      id: 'noc', name: 'feminine nouns with no -a', one: 'a feminine noun', used: 'the ending for feminine nouns', make: (noun) => either(withEnding(bare(noun), /[lśćńź]$/.test(noun) ? 'i' : 'y'), ...vowelChanged(noun).map((s) => on(s, 'i'))),
      rule: "Feminine nouns that end in a consonant add -y. After l and a soft consonant it's -i: kość, kości.",
      models: ['noc', 'kość', 'rzecz'],
    },
    {
      id: 'vowel', change: true, name: 'nouns whose vowel changes', one: 'a noun whose vowel changes', make: (noun) => either(...vowelChanged(noun).flatMap((s) => [on(s, 'u'), on(s, 'a')])),
      rule: 'The endings are the same, but the word changes before them. An e before the last consonant drops out: budynek, budynku. And ó turns into o: stół, stołu.',
      models: ['budynek', 'stół', 'ogród'],
    },
  ],
  [pl('genitive')]: [
    { id: 'ów', name: 'masculine nouns', one: 'a masculine noun', ending: '-ów', make: (noun, at) => either(neuter(noun) && !noun.endsWith('um') ? undefined : withEnding(stemOf(noun, at), 'ów')), rule: 'Most masculine nouns add -ów.', models: ['telefon', 'ptak', 'student'] },
    {
      id: 'none', name: '-a and -o nouns', one: '', used: 'the form with no ending', make: (noun) => { const s = feminine(noun) ?? neuter(noun); return s ? either(nothingOn(s)) : []; },
      rule: 'Take off the last letter and add nothing. Nouns in -ie do the same, and their n turns into ń: mieszkanie, mieszkań.',
      models: ['kobieta', 'miasto', 'ulica'],
    },
    {
      id: 'soft', name: 'nouns with a soft consonant', one: 'a noun with a soft consonant', ending: '-y', make: (noun, at) => { const s = neuter(noun) ? undefined : stemOf(noun, at); return s && isSoft(s) ? either(on(s, 'y')) : []; },
      rule: "After c, cz, sz, rz and ż the ending is -y, and after l, j and the consonants written with i it's -i: hotel, hoteli. Feminine nouns with no -a take it too: noc, nocy.",
      models: ['lekarz', 'hotel', 'noc'],
    },
    {
      id: 'vowel', change: true, name: 'nouns whose vowel changes', one: 'a noun whose vowel changes', make: (noun) => { const s = feminine(noun) ?? neuter(noun); return s ? either(...vowelAdded(s)) : []; },
      rule: "There's no ending here either, but the word changes. Two consonants at the end get an e between them: książka, książek; okno, okien. And o often turns into ó: szkoła, szkół.",
      models: ['książka', 'okno', 'szkoła'],
    },
  ],
  [sg('locative')]: [
    {
      id: 'a', name: '-a nouns', one: 'an -a noun', ending: '-e', make: (noun) => { const e = softE(feminine(noun)); return either(e, vowelMoved(e)); },
      rule: 'Take off -a and add -e. The consonant before it softens: ta turns into cie, da into dzie, ra into rze, ła into le, ka into ce and ga into dze. After most others an i goes in: zima, zimie.',
      models: ['kobieta', 'szkoła', 'książka'],
    },
    {
      id: 'soft', name: 'feminine nouns like ulica', one: 'a noun with a soft consonant', make: same(sg('genitive'), (_, form) => /[iy]$/.test(form)),
      rule: 'Where the consonant before -a is soft already, the locative is the same as the genitive: ulica, ulicy; kuchnia, kuchni. So it is for feminine nouns with no -a: noc, nocy.',
      models: ['ulica', 'kuchnia', 'noc'],
    },
    {
      id: 'e', name: 'masculine and neuter nouns', one: '', ending: '-e', make: (noun, at) => { const e = noun.endsWith('a') ? undefined : softE(stemOf(noun, at)); return either(e, vowelMoved(e)); },
      rule: 'Masculine and neuter nouns add -e, and their last consonant softens the same way: papier, papierze. In a few words the vowel changes too: miasto, mieście.',
      models: ['telefon', 'okno', 'sklep'],
    },
    {
      id: 'u', name: 'masculine and neuter nouns in -u', one: '', ending: '-u', make: (noun, at) => either(noun.endsWith('a') ? undefined : withEnding(stemOf(noun, at), 'u')),
      rule: 'After k, g, ch and the soft consonants (c, cz, sz, rz, ż, l, j and the ones written with i), masculine and neuter nouns end in -u: ptak, ptaku. So do dom, pan and syn.',
      models: ['ptak', 'hotel', 'jabłko'],
    },
  ],
  [pl('locative')]: [
    { id: 'all', name: '', one: '', ending: '-ach', make: (noun, at) => either(withEnding(stemOf(noun, at), 'ach')), rule: 'Every noun ends in -ach. It goes where the ending of the genitive singular was.', models: ['telefon', 'kobieta', 'okno'] },
  ],
  [sg('instrumental')]: [
    {
      id: 'ą', name: 'feminine nouns', one: '', ending: '-ą', make: (noun, at) => { const s = stemOf(noun, at); return either(feminine(noun) || /[iy]$/.test(at(sg('genitive'))[0] ?? '') ? withEnding(s, 'ą') : undefined); },
      rule: 'Take off -a, if there is one, and add -ą. Men in -a do the same: tata, tatą.',
      models: ['kobieta', 'książka', 'noc'],
    },
    {
      id: 'em', name: 'masculine and neuter nouns', one: '', ending: '-em', make: (noun, at) => either(noun.endsWith('a') ? undefined : withEnding(stemOf(noun, at), 'em')),
      rule: 'Add -em, in place of -o or -e if the noun has one. After k and g an i goes in: ptak, ptakiem.',
      models: ['telefon', 'ptak', 'okno'],
    },
  ],
  [pl('instrumental')]: [
    { id: 'all', name: '', one: '', ending: '-ami', make: (noun, at) => either(withEnding(stemOf(noun, at), 'ami'), bare(noun) && `${noun}mi`), rule: 'Every noun ends in -ami, where the locative plural has -ach. A few have only -mi: kość, kośćmi.', models: ['telefon', 'kobieta', 'okno'] },
  ],
  [sg('dative')]: [
    {
      id: 'f', name: 'feminine nouns', one: '', used: 'the ending for feminine nouns', make: same(sg('locative'), (noun, form) => noun.endsWith('a') || /[iy]$/.test(form)),
      rule: 'The dative is the same as the locative: kobieta, kobiecie; ulica, ulicy. So it is for men in -a: tata, tacie.',
      models: ['kobieta', 'książka', 'ulica'],
    },
    { id: 'owi', name: 'masculine nouns', one: 'a masculine noun', ending: '-owi', make: (noun, at) => either(neuter(noun) || noun.endsWith('a') ? undefined : withEnding(stemOf(noun, at), 'owi')), rule: 'Most masculine nouns add -owi.', models: ['student', 'ptak', 'telefon'] },
    {
      id: 'u', name: 'neuter nouns', one: '', ending: '-u', make: (noun, at) => either(noun.endsWith('a') ? undefined : withEnding(stemOf(noun, at), 'u')),
      rule: 'Take off -o or -e and add -u. A few masculine nouns take it too: brat, bratu; kot, kotu; pan, panu.',
      models: ['okno', 'miasto', 'jabłko'],
    },
  ],
  [pl('dative')]: [
    { id: 'all', name: '', one: '', ending: '-om', make: (noun, at) => either(withEnding(stemOf(noun, at), 'om')), rule: 'Every noun ends in -om, where the locative plural has -ach.', models: ['telefon', 'kobieta', 'okno'] },
  ],
  [pl('nominative')]: [
    {
      id: 'same', name: 'most nouns', one: '', make: same(pl('accusative')),
      rule: 'For everything but men, the plural is the form you know from the accusative plural: telefony, kobiety, okna.',
      models: ['telefon', 'kobieta', 'okno'],
    },
    {
      id: 'men', name: 'men', one: 'a noun for a man', used: 'the ending for men', make: (noun, at) => { const s = neuter(noun) ? undefined : stemOf(noun, at); return s ? either(...menPlural(s)) : []; },
      rule: "Nouns for men, and for groups with a man in them, soften their last consonant and add -i or -y: student, studenci; kelner, kelnerzy; Polak, Polacy. After a soft consonant it's -e: lekarz, lekarze. Some family words and titles add -owie: syn, synowie.",
      models: ['student', 'kelner', 'lekarz'],
    },
  ],
  [sg('vocative')]: [
    {
      id: 'o', name: '-a nouns', one: 'an -a noun', ending: '-o', make: (noun) => { const s = feminine(noun); return s ? either(`${s}o`, `${s}u`) : []; },
      rule: 'Take off -a and add -o. Names and family words in -ia take -u: babcia, babciu.',
      models: ['kobieta', 'córka', 'babcia'],
    },
    { id: 'loc', name: 'nouns that end in a consonant', one: '', make: same(sg('locative'), (noun) => !!bare(noun)), rule: 'The vocative is the same as the locative: student, studencie; ptak, ptaku.', models: ['student', 'ptak', 'lekarz'] },
    { id: 'same', name: 'neuter nouns', one: 'a neuter noun', make: (noun) => (neuter(noun) ? [[noun]] : []), rule: 'Neuter nouns stay as they are.', models: ['okno', 'miasto', 'mieszkanie'] },
  ],
  [pl('vocative')]: [
    { id: 'all', name: '', one: '', make: same(pl('nominative')), rule: 'The vocative plural is the same as the nominative plural.', models: ['kobieta', 'student', 'ptak'] },
  ],
});
