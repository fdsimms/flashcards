import { pl, sg } from '../lessonKeys';
import { either, modelNouns, nounGroups, type NounGroup } from '../nounRules';
import { cut, type FormAt } from '../verbRules';

/** Greek's noun groups, a case at a time (nounRules.ts). The order within a case is the order they're taught. */

const CASES = ['nominative', 'genitive', 'accusative', 'vocative'];

export const GREEK_NOUNS = modelNouns(CASES, {
  πόρτα: ['door', 'πόρτα πόρτας πόρτα πόρτα', 'πόρτες πορτών πόρτες πόρτες'],
  ώρα: ['hour', 'ώρα ώρας ώρα ώρα', 'ώρες ωρών ώρες ώρες'],
  αδελφή: ['sister', 'αδελφή αδελφής αδελφή αδελφή', 'αδελφές αδελφών αδελφές αδελφές'],
  λύση: ['solution', 'λύση λύσης λύση λύση', 'λύσεις λύσεων λύσεις λύσεις'],
  πόλη: ['city', 'πόλη πόλης πόλη πόλη', 'πόλεις πόλεων πόλεις πόλεις'],
  δρόμος: ['road', 'δρόμος δρόμου δρόμο δρόμε', 'δρόμοι δρόμων δρόμους δρόμοι'],
  φίλος: ['friend', 'φίλος φίλου φίλο φίλε', 'φίλοι φίλων φίλους φίλοι'],
  άνθρωπος: ['person', 'άνθρωπος ανθρώπου άνθρωπο άνθρωπε', 'άνθρωποι ανθρώπων ανθρώπους άνθρωποι'],
  πατέρας: ['father', 'πατέρας πατέρα πατέρα πατέρα', 'πατέρες πατέρων πατέρες πατέρες'],
  μαθητής: ['student', 'μαθητής μαθητή μαθητή μαθητή', 'μαθητές μαθητών μαθητές μαθητές'],
  βιβλίο: ['book', 'βιβλίο βιβλίου βιβλίο βιβλίο', 'βιβλία βιβλίων βιβλία βιβλία'],
  αυτοκίνητο: ['car', 'αυτοκίνητο αυτοκινήτου αυτοκίνητο αυτοκίνητο', 'αυτοκίνητα αυτοκινήτων αυτοκίνητα αυτοκίνητα'],
  σπίτι: ['house', 'σπίτι σπιτιού σπίτι σπίτι', 'σπίτια σπιτιών σπίτια σπίτια'],
  παιδί: ['child', 'παιδί παιδιού παιδί παιδί', 'παιδιά παιδιών παιδιά παιδιά'],
  πράγμα: ['thing', 'πράγμα πράγματος πράγμα πράγμα', 'πράγματα πραγμάτων πράγματα πράγματα'],
  όνομα: ['name', 'όνομα ονόματος όνομα όνομα', 'ονόματα ονομάτων ονόματα ονόματα'],
});

// ==== The accent ====

const plain = (text: string): string => text.normalize('NFD').replace(/\u0301/g, '').normalize('NFC');
/** The syllables of a word, by the letter each would be accented on: the second of two written as one sound (δρόμου). */
function accentable(word: string): number[] {
  const at: number[] = [];
  for (let i = 0; i < word.length; i++) {
    if (!/[αεηιουω]/.test(word[i])) continue;
    if (i + 1 < word.length && /^(?:αι|ει|οι|υι|ου|αυ|ευ|ηυ)/.test(word.slice(i))) i++;
    at.push(i);
  }
  return at;
}
const accentAt = (word: string, index: number): string => word.slice(0, index) + `${word[index]}\u0301`.normalize('NFC') + word.slice(index + 1);
/**
 * `made` (written with no accent) with the noun's own accent, which stays on its syllable unless the ending leaves it more than
 * `most` syllables from the end: άνθρωπος, ανθρώπου.
 */
function accented(noun: string, made: string, most = 3): string {
  const index = [...noun].findIndex((ch) => plain(ch) !== ch);
  const syllables = accentable(made);
  if (index < 0 || !syllables.length) return made;
  // The syllable that holds the noun's accented letter, or the last where the ending took that letter's place.
  const kept = syllables.findIndex((at) => at >= index);
  const from = kept < 0 ? syllables.length - 1 : kept;
  return accentAt(made, syllables[Math.max(from, syllables.length - most)]);
}
/** `made` with the accent on its last syllable. */
const onLast = (made: string): string => { const last = accentable(made).at(-1); return last === undefined ? made : accentAt(made, last); };
/** The noun with `endings` cut off it and `ending` put on, its accent where `most` lets it be. */
const changed = (noun: string, endings: readonly string[], ending: string, most?: number): string | undefined => {
  const stem = cut(plain(noun), ...endings);
  return stem === undefined ? undefined : accented(noun, stem + ending, most);
};
/** The same, with the accent on the ending. */
const endStressed = (noun: string, endings: readonly string[], ending: string): string | undefined => {
  const stem = cut(plain(noun), ...endings);
  return stem === undefined ? undefined : onLast(stem + ending);
};

const same = (key: string) => (_: string, at: FormAt) => either(...at(key));
const unchanged = (noun: string): readonly (readonly string[])[] => (noun.endsWith('ς') ? [] : [[noun]]);
/** Masculine nouns that only lose their -ς: πατέρας, μαθητής, καφές, παππούς. */
const withoutS = (noun: string): string | undefined => (/[αηευ]ς$/.test(plain(noun)) ? noun.slice(0, -1) : undefined);

const OS = 'an -ος noun';

/** The accusative plural, which is the nominative's too but for the -ος nouns. */
const PLURAL: readonly NounGroup[] = [
  {
    id: 'ες', name: '-α, -η, -ας and -ης nouns', one: '', ending: '-ες', make: (noun) => either(plain(noun).endsWith('μα') && !/ες$/.test(noun) ? undefined : changed(noun, ['ας', 'ης', 'α', 'η'], 'ες')),
    rule: 'The ending turns into -ες, feminine and masculine alike.',
    models: ['πόρτα', 'πατέρας', 'αδελφή'],
  },
  {
    id: 'n', name: 'neuter nouns', one: 'a neuter noun', ending: '-α', make: (noun) => either(changed(noun, ['ο'], 'α'), noun.endsWith('ί') ? onLast(`${plain(noun)}α`) : noun.endsWith('ι') ? `${noun}α` : undefined),
    rule: '-ο turns into -α. After -ι the -α goes on the end: σπίτι, σπίτια.',
    models: ['βιβλίο', 'σπίτι', 'παιδί'],
  },
  {
    id: 'εις', name: 'nouns like πόλη', one: '', ending: '-εις', make: (noun) => either(changed(noun, ['η'], 'εις', 2), endStressed(noun, ['εας', 'ης'], 'εις')),
    rule: 'Some feminine nouns in -η end in -εις. Most of them are in -ση, -ξη or -ψη. So do masculine nouns in -έας: συγγραφέας, συγγραφείς.',
    models: ['πόλη', 'λύση'],
  },
  {
    id: 'μα', name: '-μα nouns', one: 'a -μα noun', ending: '-τα', make: (noun) => { const s = plain(noun); return either(s.endsWith('μα') ? accented(noun, `${s}τα`) : undefined); },
    rule: 'Add -τα. The accent is never more than three syllables from the end, so in longer words it moves: όνομα, ονόματα.',
    models: ['πράγμα', 'όνομα'],
  },
];

export const GREEK_NOUN_GROUPS = nounGroups(GREEK_NOUNS, {
  [sg('genitive')]: [
    { id: 'f', name: 'feminine nouns', one: 'a feminine noun', ending: '-ς', make: (noun) => either(/[αη]$/.test(plain(noun)) ? `${noun}ς` : undefined), rule: 'Add -ς.', models: ['πόρτα', 'ώρα', 'αδελφή'] },
    {
      id: 'ος', name: '-ος nouns', one: OS, ending: '-ου', make: (noun) => either(changed(noun, ['ος'], 'ου', 2), changed(noun, ['ος'], 'ου')),
      rule: '-ος turns into -ου. In longer words the accent moves one syllable toward the end: άνθρωπος, ανθρώπου.',
      models: ['δρόμος', 'φίλος', 'άνθρωπος'],
    },
    { id: 'ας', name: '-ας and -ης nouns', one: '', used: 'the form with no -ς', make: (noun) => either(withoutS(noun)), rule: 'Masculine nouns in -ας and -ης drop the -ς. So do the ones in -ές and -ούς: καφές, καφέ.', models: ['πατέρας', 'μαθητής'] },
    {
      id: 'ο', name: '-ο nouns', one: 'an -ο noun', ending: '-ου', make: (noun) => either(changed(noun, ['ο'], 'ου', 2), changed(noun, ['ο'], 'ου')),
      rule: '-ο turns into -ου. In longer words the accent moves one syllable toward the end: αυτοκίνητο, αυτοκινήτου.',
      models: ['βιβλίο', 'αυτοκίνητο'],
    },
    { id: 'ι', name: '-ι nouns', one: 'an -ι noun', ending: '-ού', make: (noun) => either(plain(noun).endsWith('ι') ? onLast(`${plain(noun)}ου`) : undefined), rule: 'Add -ού to the word. The accent moves onto the ending.', models: ['σπίτι', 'παιδί'] },
    {
      id: 'μα', name: '-μα nouns', one: 'a -μα noun', ending: '-τος', make: (noun) => { const s = plain(noun); return either(s.endsWith('μα') ? accented(noun, `${s}τος`) : undefined); },
      rule: 'Add -τος. The accent is never more than three syllables from the end, so in longer words it moves: όνομα, ονόματος.',
      models: ['πράγμα', 'όνομα'],
    },
  ],
  [pl('genitive')]: [
    {
      id: 'ος', name: '-ος and -ο nouns', one: '', ending: '-ων', make: (noun) => either(changed(noun, ['ος', 'ο'], 'ων', 2)),
      rule: 'The ending turns into -ων. The accent moves the way it does in the genitive singular: άνθρωπος, ανθρώπων.',
      models: ['δρόμος', 'βιβλίο', 'άνθρωπος'],
    },
    {
      id: 'α', name: '-α, -η, -ας and -ης nouns', one: '', ending: '-ων',
      make: (noun) => either(endStressed(noun, ['ας', 'ης', 'α', 'η'], 'ων'), changed(noun, ['ας', 'ης', 'α', 'η'], 'ων', 2), changed(noun, ['η'], 'εων')),
      rule: 'The ending turns into -ων, and in most of them the accent moves onto it: ώρα, ωρών. In some it stays: πατέρας, πατέρων. Nouns like πόλη end in -εων: πόλεων.',
      models: ['πόρτα', 'μαθητής', 'πατέρας'],
    },
    { id: 'ι', name: '-ι nouns', one: 'an -ι noun', ending: '-ών', make: (noun) => either(plain(noun).endsWith('ι') ? onLast(`${plain(noun)}ων`) : undefined), rule: 'Add -ών to the word. The accent moves onto the ending.', models: ['σπίτι', 'παιδί'] },
    { id: 'μα', name: '-μα nouns', one: 'a -μα noun', ending: '-των', make: (noun) => { const s = plain(noun); return either(s.endsWith('μα') ? accented(noun, `${s}των`, 2) : undefined); }, rule: 'Add -των. The accent moves to the syllable before it: πράγμα, πραγμάτων.', models: ['πράγμα', 'όνομα'] },
  ],
  [sg('accusative')]: [
    { id: 'm', name: 'masculine nouns', one: 'a masculine noun', used: 'the form with no -ς', make: (noun) => either(noun.endsWith('ς') ? noun.slice(0, -1) : undefined), rule: 'Take off the -ς.', models: ['δρόμος', 'πατέρας', 'μαθητής'] },
    { id: 'same', name: 'feminine and neuter nouns', one: '', make: unchanged, rule: 'They stay as they are. Only the article changes for a feminine noun: η πόρτα, την πόρτα.', models: ['πόρτα', 'βιβλίο', 'παιδί'] },
  ],
  [pl('accusative')]: [
    {
      id: 'ος', name: '-ος nouns', one: OS, ending: '-ους', make: (noun) => either(changed(noun, ['ος'], 'ους', 2), changed(noun, ['ος'], 'ους')),
      rule: '-ος turns into -ους. In longer words the accent moves one syllable toward the end: άνθρωπος, ανθρώπους.',
      models: ['δρόμος', 'φίλος', 'άνθρωπος'],
    },
    ...PLURAL,
  ],
  [pl('nominative')]: [
    { id: 'ος', name: '-ος nouns', one: OS, ending: '-οι', make: (noun) => either(changed(noun, ['ος'], 'οι')), rule: '-ος turns into -οι. The accent stays where it is: άνθρωπος, άνθρωποι.', models: ['δρόμος', 'φίλος', 'άνθρωπος'] },
    { id: 'same', name: 'all other nouns', one: '', make: same(pl('accusative')), rule: 'For everything but the -ος nouns, the nominative plural is the same as the accusative plural.', models: ['πόρτα', 'βιβλίο', 'πατέρας'] },
  ],
  [sg('vocative')]: [
    { id: 'ος', name: '-ος nouns', one: OS, ending: '-ε', make: (noun) => either(changed(noun, ['ος'], 'ε'), plain(noun).endsWith('ος') ? noun.slice(0, -1) : undefined), rule: '-ος turns into -ε: φίλος, φίλε. First names usually keep the -ο: Γιώργος, Γιώργο.', models: ['φίλος', 'άνθρωπος', 'δρόμος'] },
    { id: 'ας', name: '-ας and -ης nouns', one: '', used: 'the form with no -ς', make: (noun) => either(withoutS(noun)), rule: 'Take off the -ς, as in the genitive and the accusative.', models: ['πατέρας', 'μαθητής'] },
    { id: 'same', name: 'feminine and neuter nouns', one: '', make: unchanged, rule: 'They stay as they are.', models: ['πόρτα', 'παιδί', 'βιβλίο'] },
  ],
  [pl('vocative')]: [
    { id: 'all', name: '', one: '', make: same(pl('nominative')), rule: 'The vocative plural is the same as the nominative plural.', models: ['φίλος', 'παιδί', 'πόρτα'] },
  ],
});
