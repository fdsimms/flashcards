import { pl, sg } from '../lessonKeys';
import { either, modelNouns, nounGroups, type NounGroup } from '../nounRules';
import { cut, type FormAt } from '../verbRules';

/** Russian's noun groups, a case at a time (nounRules.ts). The order within a case is the order they're taught. */

const CASES = ['nominative', 'genitive', 'dative', 'accusative', 'instrumental', 'prepositional'];

export const RUSSIAN_NOUNS = modelNouns(CASES, {
  книга: ['book', 'книга книги книге книгу книгой книге', 'книги книг книгам книги книгами книгах'],
  школа: ['school', 'школа школы школе школу школой школе', 'школы школ школам школы школами школах'],
  неделя: ['week', 'неделя недели неделе неделю неделей неделе', 'недели недель неделям недели неделями неделях'],
  сумка: ['bag', 'сумка сумки сумке сумку сумкой сумке', 'сумки сумок сумкам сумки сумками сумках'],
  девушка: ['young woman', 'девушка девушки девушке девушку девушкой девушке', 'девушки девушек девушкам девушек девушками девушках'],
  станция: ['station', 'станция станции станции станцию станцией станции', 'станции станций станциям станции станциями станциях'],
  ночь: ['night', 'ночь ночи ночи ночь ночью ночи', 'ночи ночей ночам ночи ночами ночах'],
  дверь: ['door', 'дверь двери двери дверь дверью двери', 'двери дверей дверям двери дверями дверях'],
  тетрадь: ['notebook', 'тетрадь тетради тетради тетрадь тетрадью тетради', 'тетради тетрадей тетрадям тетради тетрадями тетрадях'],
  стол: ['table', 'стол стола столу стол столом столе', 'столы столов столам столы столами столах'],
  журнал: ['magazine', 'журнал журнала журналу журнал журналом журнале', 'журналы журналов журналам журналы журналами журналах'],
  музей: ['museum', 'музей музея музею музей музеем музее', 'музеи музеев музеям музеи музеями музеях'],
  рынок: ['market', 'рынок рынка рынку рынок рынком рынке', 'рынки рынков рынкам рынки рынками рынках'],
  день: ['day', 'день дня дню день днём дне', 'дни дней дням дни днями днях'],
  студент: ['student', 'студент студента студенту студента студентом студенте', 'студенты студентов студентам студентов студентами студентах'],
  кот: ['cat', 'кот кота коту кота котом коте', 'коты котов котам котов котами котах'],
  врач: ['doctor', 'врач врача врачу врача врачом враче', 'врачи врачей врачам врачей врачами врачах'],
  учитель: ['teacher', 'учитель учителя учителю учителя учителем учителе', 'учителя учителей учителям учителей учителями учителях'],
  отец: ['father', 'отец отца отцу отца отцом отце', 'отцы отцов отцам отцов отцами отцах'],
  окно: ['window', 'окно окна окну окно окном окне', 'окна окон окнам окна окнами окнах'],
  место: ['place', 'место места месту место местом месте', 'места мест местам места местами местах'],
  море: ['sea', 'море моря морю море морем море', 'моря морей морям моря морями морях'],
  здание: ['building', 'здание здания зданию здание зданием здании', 'здания зданий зданиям здания зданиями зданиях'],
  упражнение: ['exercise', 'упражнение упражнения упражнению упражнение упражнением упражнении', 'упражнения упражнений упражнениям упражнения упражнениями упражнениях'],
});

const VOWEL = /[аеёиоуыэюя]$/;
/** `stem` with an ending on it. After г, к, х and the hushing consonants there's no ы, and after the hushing ones and ц no я or ю. */
const on = (stem: string, ending: string): string => {
  if (/[гкхжшчщ]$/.test(stem) && ending.startsWith('ы')) return `${stem}и${ending.slice(1)}`;
  if (/[жшчщц]$/.test(stem) && /^[яю]/.test(ending)) return `${stem}${ending.startsWith('я') ? 'а' : 'у'}${ending.slice(1)}`;
  return stem + ending;
};
/** A noun with no vowel at its end, -ь and -й among them. */
const bare = (noun: string): string | undefined => (VOWEL.test(noun) ? undefined : noun);
const feminine = (noun: string): string | undefined => cut(noun, 'а', 'я');
const neuter = (noun: string): string | undefined => cut(noun, 'о', 'е', 'ё');
/** Whether a noun takes the soft endings (-я, -ю, -ем), by how it ends. */
const isSoft = (noun: string): boolean => /[яьйеё]$/.test(noun);

/** What a noun's endings go on. A vowel that drops out (рынок, рынка) has gone from its genitive already. */
function stemOf(noun: string, at: FormAt): string | undefined {
  if (!bare(noun)) return feminine(noun) ?? neuter(noun);
  if (/[ьй]$/.test(noun) && at(sg('genitive')).some((g) => g.endsWith('и'))) return noun.slice(0, -1);
  const [genitive] = at(sg('genitive'));
  return genitive && cut(genitive, 'а', 'я');
}
/** The hard ending or the soft one, by the noun. */
const ends = (noun: string, stem: string | undefined, hard: string, soft: string): string | undefined => (stem === undefined ? undefined : on(stem, isSoft(noun) ? soft : hard));
/** After a hushing consonant or ц an ending with о is written with е where it isn't stressed, which the spelling alone doesn't say. */
const softened = (noun: string, stem: string | undefined, hard: string, soft: string): (string | undefined)[] => {
  const usual = ends(noun, stem, hard, soft);
  return stem && /[жшчщц]$/.test(stem) && !isSoft(noun) ? [`${stem}${soft}`, usual] : [usual];
};
/** A noun without the о or е before its last consonant: рынок, рынк-; день, дн-; палец, пальц-. */
function vowelDropped(noun: string): string[] {
  const parts = /^(.*[^аеёиоуыэюяйь])[оеё]([^аеёиоуыэюяйь]+)ь?$/.exec(noun);
  return parts ? [parts[1] + parts[2], `${parts[1]}ь${parts[2]}`] : [];
}
/** What a plural with no ending puts between its last two consonants: окн, окон; девушк, девушек; письм, писем. */
function vowelAdded(stem: string): string[] {
  const parts = /^(.*[^аеёиоуыэюяйь])([йь]?)([^аеёиоуыэюяйь])$/.exec(stem) ?? /^(.*)([йь])([^аеёиоуыэюяйь])$/.exec(stem);
  return parts ? [`${parts[1]}о${parts[3]}`, `${parts[1]}е${parts[3]}`] : [];
}
const same = (key: string, when: (noun: string, form: string) => boolean = () => true) => (noun: string, at: FormAt) => either(...at(key).filter((form) => when(noun, form)));

/** The plural of masculine and feminine nouns, and of neuter ones, in the nominative; the accusative's too, for things. */
const PLURAL_Y: Pick<NounGroup, 'ending' | 'make'> = { ending: '-ы', make: (noun, at) => either(neuter(noun) ? undefined : ends(noun, stemOf(noun, at), 'ы', 'и')) };
const PLURAL_A: Pick<NounGroup, 'ending' | 'make'> = { ending: '-а', make: (noun, at) => either(feminine(noun) ? undefined : ends(noun, stemOf(noun, at), 'а', 'я')) };

export const RUSSIAN_NOUN_GROUPS = nounGroups(RUSSIAN_NOUNS, {
  [sg('accusative')]: [
    { id: 'а', name: '-а and -я nouns', one: 'a noun in -а or -я', ending: '-у', make: (noun) => either(ends(noun, feminine(noun), 'у', 'ю')), rule: '-а turns into -у, and -я into -ю.', models: ['книга', 'школа', 'неделя'] },
    {
      id: 'alive', name: 'people and animals', one: 'a noun for a person or an animal', used: 'the ending for people and animals',
      make: (noun, at) => (bare(noun) ? either(ends(noun, noun.replace(/[ьй]$/, ''), 'а', 'я'), ...at(sg('genitive')).filter((g) => /[ая]$/.test(g))) : []),
      rule: 'Masculine nouns for people and animals add -а. In place of -ь or -й it is -я: учитель, учителя. Some lose the vowel before their last consonant: отец, отца.',
      models: ['студент', 'кот', 'учитель'],
    },
    { id: 'same', name: 'all other nouns', one: '', make: (noun) => (feminine(noun) ? [] : [[noun]]), rule: 'Masculine nouns for things, neuter nouns, and feminine nouns in -ь stay as they are.', models: ['стол', 'окно', 'ночь'] },
  ],
  [pl('accusative')]: [
    {
      id: 'ы', name: 'masculine and feminine things', one: '', used: 'the ending for things', ...PLURAL_Y,
      rule: "-ы goes on the end, in place of -а if there is one. In place of -я, -ь or -й it is -и: неделя, недели. After г, к, х, ж, ш, ч and щ it is -и too: книга, книги. It's the same form for the subject of a sentence.",
      models: ['стол', 'книга', 'дверь'],
    },
    {
      id: 'а', name: 'neuter nouns', one: '', used: 'the ending for neuter nouns', ...PLURAL_A,
      rule: '-о turns into -а, and -е into -я. A few masculine nouns take -а too: дом, дома; город, города.',
      models: ['окно', 'место', 'здание'],
    },
    {
      id: 'alive', name: 'people and animals', one: 'a noun for a person or an animal', used: 'the form for people and animals', make: same(pl('genitive')),
      rule: "For people and animals, women as well as men, it's the same form as the genitive plural. Most masculine nouns end in -ов: студент, студентов. After -ь, ж, ш, ч and щ it's -ей: учитель, учителей. And -а drops off: девушка, девушек.",
      models: ['студент', 'учитель', 'девушка'],
    },
  ],
  [sg('genitive')]: [
    { id: 'а', name: '-а and -я nouns', one: 'a noun in -а or -я', ending: '-ы', make: (noun) => either(ends(noun, feminine(noun), 'ы', 'и')), rule: "-а turns into -ы, and -я into -и. After г, к, х, ж, ш, ч and щ it's always -и: книга, книги.", models: ['школа', 'книга', 'неделя'] },
    { id: 'm', name: 'masculine nouns', one: 'a masculine noun', ending: '-а', make: (noun) => either(ends(noun, bare(noun)?.replace(/[ьй]$/, ''), 'а', 'я')), rule: "Add -а. In place of -ь or -й it's -я: учитель, учителя; музей, музея.", models: ['стол', 'студент', 'учитель'] },
    { id: 'n', name: 'neuter nouns', one: 'a neuter noun', ending: '-а', make: (noun) => either(ends(noun, neuter(noun), 'а', 'я')), rule: '-о turns into -а, and -е into -я.', models: ['окно', 'место', 'море'] },
    { id: 'ь', name: 'feminine nouns in -ь', one: 'a feminine noun in -ь', used: 'the ending for feminine nouns in -ь', make: (noun) => (noun.endsWith('ь') ? either(`${noun.slice(0, -1)}и`, ...vowelDropped(noun).map((s) => `${s}и`)) : []), rule: '-ь turns into -и.', models: ['ночь', 'дверь', 'тетрадь'] },
    {
      id: 'vowel', change: true, name: 'nouns that lose a vowel', one: 'a noun that loses a vowel', make: (noun) => either(...vowelDropped(noun).map((s) => on(s, noun.endsWith('ь') ? 'я' : 'а'))),
      rule: 'The ending is the same, but the о or е before the last consonant drops out: рынок, рынка; день, дня.',
      models: ['рынок', 'отец', 'день'],
    },
  ],
  [pl('genitive')]: [
    { id: 'ов', name: 'masculine nouns', one: '', ending: '-ов', make: (noun, at) => either(...(noun.endsWith('ь') || feminine(noun) ? [] : softened(noun, stemOf(noun, at), 'ов', 'ев'))), rule: "Masculine nouns add -ов. In place of -й it's -ев: музей, музеев.", models: ['стол', 'студент', 'музей'] },
    {
      id: 'none', name: '-а and -о nouns', one: '', used: 'the form with no ending',
      make: (noun) => { const s = feminine(noun) ?? neuter(noun); return s ? either(/ь$/.test(s) ? `${s.slice(0, -1)}${noun.endsWith('я') ? 'е' : 'и'}й` : /[аеёиоуыэюя]$/.test(s) ? `${s}й` : isSoft(noun) ? `${s}ь` : s, s) : []; },
      rule: 'Take off the last letter and add nothing. -я leaves -ь behind: неделя, недель. And -ия and -ие turn into -ий: здание, зданий.',
      models: ['книга', 'место', 'неделя'],
    },
    {
      id: 'ей', name: 'nouns in -ь, -ж, -ш, -ч and -щ', one: '', ending: '-ей', make: (noun, at) => either(noun.endsWith('й') ? undefined : `${stemOf(noun, at) ?? noun}ей`),
      rule: 'They end in -ей, masculine and feminine alike: учитель, учителей; ночь, ночей. So do море and поле.',
      models: ['ночь', 'учитель', 'врач'],
    },
    {
      id: 'vowel', change: true, name: 'nouns that gain a vowel', one: 'a noun that gains a vowel', make: (noun) => { const s = feminine(noun) ?? neuter(noun); return s ? either(...vowelAdded(s).flatMap((v) => [v, noun.endsWith('я') ? `${v}ь` : undefined])) : []; },
      rule: "There's no ending here either, but two consonants at the end get an о or an е between them: окно, окон; девушка, девушек.",
      models: ['окно', 'сумка', 'девушка'],
    },
  ],
  [sg('prepositional')]: [
    { id: 'е', name: 'most nouns', one: '', ending: '-е', make: (noun, at) => { const s = stemOf(noun, at); return either(s && `${s}е`); }, rule: 'Add -е. It takes the place of a vowel, -ь or -й at the end.', models: ['книга', 'стол', 'окно'] },
    { id: 'ие', name: '-ие and -ия nouns', one: 'a noun in -ие, -ия or -ий', ending: '-ии', make: (noun) => either(/и[еяй]$/.test(noun) ? `${noun.slice(0, -1)}и` : undefined), rule: 'Nouns in -ие end in -ии, not -е. So do nouns in -ия and -ий.', models: ['здание', 'станция', 'упражнение'] },
    { id: 'ь', name: 'feminine nouns in -ь', one: 'a feminine noun in -ь', used: 'the ending for feminine nouns in -ь', make: same(sg('genitive'), (noun, form) => noun.endsWith('ь') && form.endsWith('и')), rule: '-ь turns into -и, the same form as the genitive.', models: ['ночь', 'дверь', 'тетрадь'] },
  ],
  [pl('prepositional')]: [
    { id: 'all', name: '', one: '', ending: '-ах', make: (noun, at) => either(ends(noun, stemOf(noun, at), 'ах', 'ях')), rule: 'Every noun ends in -ах, or -ях where it ends in -я, -е, -ь or -й.', models: ['стол', 'книга', 'неделя'] },
  ],
  [sg('instrumental')]: [
    {
      id: 'ой', name: '-а and -я nouns', one: 'a noun in -а or -я', ending: '-ой', make: (noun) => either(...softened(noun, feminine(noun), 'ой', 'ей')),
      rule: "-а turns into -ой, and -я into -ей. After ж, ш, ч, щ and ц it's -ей as well, unless the stress is on it.",
      models: ['книга', 'школа', 'неделя'],
    },
    {
      id: 'ом', name: 'masculine and neuter nouns', one: '', ending: '-ом', make: (noun, at) => either(...(feminine(noun) ? [] : softened(noun, stemOf(noun, at), 'ом', 'ем'))),
      rule: "Add -ом, in place of -о if there is one. In place of -е, -ь or -й it's -ем: учитель, учителем.",
      models: ['стол', 'окно', 'учитель'],
    },
    { id: 'ью', name: 'feminine nouns in -ь', one: 'a feminine noun in -ь', ending: '-ью', make: (noun) => either(noun.endsWith('ь') ? `${noun}ю` : undefined), rule: 'Add -ю after the -ь.', models: ['ночь', 'дверь', 'тетрадь'] },
  ],
  [pl('instrumental')]: [
    { id: 'all', name: '', one: '', ending: '-ами', make: (noun, at) => either(ends(noun, stemOf(noun, at), 'ами', 'ями')), rule: 'Every noun ends in -ами or -ями, where the prepositional plural has -ах or -ях.', models: ['стол', 'книга', 'неделя'] },
  ],
  [sg('dative')]: [
    { id: 'f', name: 'feminine nouns', one: '', used: 'the ending for feminine nouns', make: same(sg('prepositional'), (noun, form) => !!feminine(noun) || (noun.endsWith('ь') && form.endsWith('и'))), rule: 'The dative is the same as the prepositional: книга, книге; ночь, ночи. So it is for men in -а and -я: папа, папе.', models: ['книга', 'неделя', 'ночь'] },
    { id: 'у', name: 'masculine and neuter nouns', one: '', ending: '-у', make: (noun, at) => either(feminine(noun) ? undefined : ends(noun, stemOf(noun, at), 'у', 'ю')), rule: "Add -у, in place of -о if there is one. In place of -е, -ь or -й it's -ю: учитель, учителю.", models: ['стол', 'окно', 'учитель'] },
  ],
  [pl('dative')]: [
    { id: 'all', name: '', one: '', ending: '-ам', make: (noun, at) => either(ends(noun, stemOf(noun, at), 'ам', 'ям')), rule: 'Every noun ends in -ам or -ям, where the prepositional plural has -ах or -ях.', models: ['стол', 'книга', 'неделя'] },
  ],
  [pl('nominative')]: [
    { id: 'ы', name: 'masculine and feminine nouns', one: '', ...PLURAL_Y, rule: "It's -ы or -и for people and animals as well as things: студент, студенты; девушка, девушки. For things, the accusative plural is the same form.", models: ['студент', 'книга', 'девушка'] },
    { id: 'а', name: 'neuter nouns', one: '', used: 'the ending for neuter nouns', ...PLURAL_A, rule: '-о turns into -а, and -е into -я, the same as in the accusative plural. A few masculine nouns take -а or -я too: город, города; учитель, учителя.', models: ['окно', 'здание', 'учитель'] },
  ],
});
