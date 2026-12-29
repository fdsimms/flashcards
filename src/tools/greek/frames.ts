import type { FramePattern } from '../frames';
import { greekRoman } from './translit';

/*
 * Greek's frames (src/tools/frames.ts), written for its course (src/tools/courses/greek.ts): a grammar point's own
 * sentences (`point`, grammarCards.ts), and the sentences each unit's goal needs. A sentence that changes its word takes the
 * form from the note's Forms field, which has no romanized line. A verb's form comes with its particle there (να γράψω, θα
 * γράψω), so "Θέλω _" is whole, and a sentence that has to put something between the two says the particle itself (Θέλω να το
 * _): `wordAsSaid` (elision.ts) then leaves the form's own out. A sentence says the whole την, στην and μην, and `beforeWord`
 * (elision.ts) takes off the ν before a word that loses it (τη Δευτέρα).
 * Hand-written; a Greek speaker's check is worth more than the tests here.
 */

/** A sentence and its romanized line, which is made from it so the two can't disagree. Greek's question mark is a semicolon. */
const el = (text: string): { text: string; roman: string } => ({
  text, roman: greekRoman(text).replaceAll(';', '?').replace(/(^|[?!.] )(\p{L})/gu, (_, before: string, letter: string) => before + letter.toUpperCase()),
});

/** Words that go inside a sentence, so their romanized line has no capital either. */
const inside = (text: string): { text: string; roman: string } => ({ text, roman: greekRoman(text) });

/** The words that change with the noun's gender, by their masculine: the masculine, the feminine and the neuter. */
const BY_GENDER: Readonly<Record<string, readonly [string, string, string]>> = {
  ο: ['ο', 'η', 'το'], τον: ['τον', 'την', 'το'], του: ['του', 'της', 'του'], οι: ['οι', 'οι', 'τα'], τους: ['τους', 'τις', 'τα'],
  στον: ['στον', 'στην', 'στο'], στους: ['στους', 'στις', 'στα'], ένας: ['ένας', 'μια', 'ένα'], έναν: ['έναν', 'μια', 'ένα'],
  αυτός: ['αυτός', 'αυτή', 'αυτό'], αυτόν: ['αυτόν', 'αυτή', 'αυτό'], εκείνος: ['εκείνος', 'εκείνη', 'εκείνο'],
  καινούργιος: ['καινούργιος', 'καινούργια', 'καινούργιο'], καινούργιο: ['καινούργιο', 'καινούργια', 'καινούργιο'],
  περασμένο: ['περασμένο', 'περασμένη', 'περασμένο'], αγαπημένος: ['αγαπημένος', 'αγαπημένη', 'αγαπημένο'],
};

/** A sentence whose words agree with the noun: each word in braces is said for its gender ("Πόσο κάνει {ο} _;"), with a capital where a sentence starts. */
function agreeing(sentence: string): Pick<FramePattern, 'text' | 'roman' | 'genders'> {
  const said = (gender: 0 | 1 | 2) =>
    el(sentence.replace(/\{([^}]+)\}/g, (_, word: string) => BY_GENDER[word][gender]).replace(/(^|; )(\p{L})/gu, (_, before: string, letter: string) => before + letter.toUpperCase()));
  return { ...said(0), genders: { m: said(0), f: said(1), n: said(2) } };
}

/** The forms a noun takes after a verb or a preposition. A feminine or neuter one is mostly the word as it is, and is still read from its note. */
const ONE = 'accusative · singular';
const MANY = 'accusative · plural';
/** What "it" is described with when nobody has said what it is: "Είναι ακριβό". */
const IT = 'nominative · neuter';
/** A sentence about a kind of thing, said of several of them: "Φοβάμαι τις αράχνες", "I'm afraid of spiders". */
const many = (sentence: string): Pick<FramePattern, 'text' | 'roman' | 'genders' | 'form' | 'inflect' | 'commonNouns'> => ({ ...agreeing(sentence), form: MANY, inflect: 'plural', commonNouns: true });

const WEEKDAYS = ['Δευτέρα', 'Τρίτη', 'Τετάρτη', 'Πέμπτη', 'Παρασκευή', 'Σάββατο', 'Κυριακή'];

/** The verbs in -μαι of a morning and an evening. */
const REFLEXIVE = ['σηκώνομαι', 'ντύνομαι', 'ετοιμάζομαι', 'πλένομαι', 'έρχομαι', 'κοιμάμαι'];

/** What people do to themselves, which nobody proposes, asks for or says they know how to. The English "wash" can be done to a car. */
const NOT_ASKED = ['πλένομαι'];

/** Words that already say "very", so there is no more or less of them. */
const NO_DEGREE = ['υπέροχος', 'τέλειος', 'απαίσιος', 'φανταστικός', 'εξαιρετικός', 'τεράστιος'];
/** Old, said only of people: a thing is παλιός. */
const OF_PEOPLE = ['ηλικιωμένος'];

/** What you have to learn to do, which Greek says with ξέρω as well as μπορώ: "Ξέρω να κολυμπάω". */
const SKILLS = ['κολυμπάω', 'κολυμπώ', 'οδηγώ', 'μαγειρεύω', 'χορεύω', 'τραγουδάω', 'τραγουδώ'];
/** What you put things inside, said with μέσα σε as well as σε: "Είναι μέσα στο συρτάρι". */
const HOLDS_THINGS = ['συρτάρι', 'ντουλάπα', 'ντουλάπι', 'ψυγείο', 'σακούλα', 'τσάντα', 'βαλίτσα', 'κατσαρόλα', 'κουτί', 'τσέπη'];

/** What people say of themselves with one verb, where English has "I'm" and a describing word. */
const BODY_VERBS = [{ ...inside('κρυώνω'), english: 'cold' }, { ...inside('ζεσταίνομαι'), english: 'hot' }, { ...inside('πεινάω'), english: 'hungry' }, { ...inside('διψάω'), english: 'thirsty' }, { ...inside('νυστάζω'), english: 'sleepy' }];

export const GREEK_FRAMES: Readonly<Record<string, FramePattern>> = {
  // Hello.
  'my-name-is': {
    ...el('Με λένε _'),
    lesson: 'Use **με λένε** to say your name. Word for word it means "they call me".\n\n> **Με λένε** Άννα. = My name is Anna.\n\nA man\'s name loses its last **-ς** here.\n\n> ο Νίκος = Nikos\n> Με λένε **Νίκο**. = My name is Nikos.\n\nTo ask someone\'s name politely, use **σας**. To a child or someone your own age, use **σε**.\n\n> Πώς **σας** λένε; = What\'s your name?\n> Πώς **σε** λένε; = What\'s your name?\n\nThe names here are examples. Say your own too.',
    names: [{ ...el('Άννα'), english: 'Anna' }, { ...el('Νίκο'), english: 'Nikos' }, { ...el('Μαρία'), english: 'Maria' }, { ...el('Γιώργο'), english: 'Giorgos' }, { ...el('Ελένη'), english: 'Eleni' }],
  },
  'im-from': { ...agreeing('Είμαι από {τον} _'), form: ONE, nouns: ['name'], lesson: '**Είμαι από** means "I\'m from". A country or a city keeps its word for "the", in the accusative.\n\n> Είμαι από **την** Αμερική. = I\'m from America. (feminine)\n> Είμαι από **το** Μεξικό. = I\'m from Mexico. (neuter)\n> Είμαι από **τον** Καναδά. = I\'m from Canada. (masculine)\n\nA masculine name also loses its last **-ς**: **ο Καναδάς**, but **τον Καναδά**.\n\nTo ask, start with **από πού** (from where).\n\n> **Από πού** είστε; = Where are you from?' },
  'are-you': { ...agreeing('Είσαι από {τον} _;'), english: 'Are you from {}?', slot: ['place'], nouns: ['name'], form: ONE, point: 'el.eimai', also: [{ ...agreeing('Είστε από {τον} _;'), note: 'More formal' }] },
  // Jobs that are the same for a man and a woman, so the sentence is right whoever says it.
  'i-am-a': { ...el('Είμαι _'), point: 'el.eimai', names: [{ ...inside('γιατρός'), english: 'doctor', noun: 'count' }, { ...inside('δικηγόρος'), english: 'lawyer', noun: 'count' }, { ...inside('μηχανικός'), english: 'engineer', noun: 'count' }, { ...inside('δημοσιογράφος'), english: 'journalist', noun: 'count' }] },
  // The present is "I read" and "I'm reading" alike.
  'also': { ...el('Κι εγώ _'), form: 'present · εγώ', point: 'el.present', withObject: el('Κι εγώ το _') },
  'right-now': { ...el('Τώρα _'), form: 'present · εγώ', point: 'el.present', withObject: el('Τώρα το _'), also: [{ ...el('_ τώρα'), withObject: el('Το _ τώρα') }] },
  'do-you-often': { ...el('_ πολύ;'), english: 'Do you {} a lot?', form: 'present · εσύ', point: 'el.present', withObject: el('Το _ πολύ;'), also: [{ ...el('_ πολύ;'), form: 'present · εσείς', withObject: el('Το _ πολύ;'), note: 'More formal' }] },
  // The English says who you're speaking to, which is what picks εσείς or εσύ.
  'do-you-stranger': { ...el('Συγγνώμη, _;'), form: 'present · εσείς', point: 'el.esis' },
  'do-you-friend': { ...el('Γεια σου, _;'), form: 'present · εσύ', point: 'el.esis' },

  // Family.
  'this-is': { ...agreeing('{αυτός} είναι {ο} _'), point: 'el.articles' },
  // What a thing is, before anyone has named it, is asked with the neuter.
  'is-this': { ...agreeing('Αυτό είναι {ένας} _;'), nouns: ['count'], point: 'el.articles', also: [el('Αυτό είναι _;')] },
  'this-is-my': { ...agreeing('{αυτός} είναι {ο} _ μου'), point: 'el.possessive' },
  'this-is-your': { ...agreeing('{αυτός} είναι {ο} _ σου;'), english: 'Is this your {}?', kind: 'question', point: 'el.possessive', also: [{ ...agreeing('{αυτός} είναι {ο} _ σας;'), note: 'More formal' }] },
  'this-is-our': { ...agreeing('{αυτός} είναι {ο} _ μας'), point: 'el.possessive' },
  'i-have-a': { ...agreeing('Έχω {έναν} _'), form: ONE, point: 'el.echo' },
  // A question leaves out "a".
  'do-you-have': { ...el('Έχεις _;'), english: 'Do you have a {}?', slot: ['thing', 'person'], nouns: ['count'], form: ONE, point: 'el.echo', also: [{ ...el('Έχετε _;'), note: 'More formal' }] },

  // At a café.
  'a-please': { ...agreeing('{έναν} _, παρακαλώ'), form: ONE, point: 'el.accusative' },
  'want-thing': { ...agreeing('Θέλεις {τον} _;'), slot: ['food', 'thing'], form: ONE, point: 'el.accusative', also: [{ ...agreeing('Θέλετε {τον} _;'), note: 'More formal' }] },
  'like': { ...agreeing('Μου αρέσει {ο} _'), slot: ['food', 'thing'], point: 'el.mou_aresei' },
  'like-many': { ...agreeing('Μου αρέσουν πολύ {οι} _'), form: 'nominative · plural', point: 'el.mou_aresei' },
  'like-to': { ...el('Μου αρέσει να _'), form: 'present · εγώ', point: 'el.mou_aresei', withObject: el('Μου αρέσει να το _') },
  'dont-like': { ...agreeing('Δεν μου αρέσει {ο} _'), slot: ['food', 'thing'], point: 'el.den' },
  'its-not-the': { ...agreeing('Δεν είναι {ο} _'), point: 'el.den' },
  'not-right-now': { ...el('Δεν _ τώρα'), form: 'present · εγώ', point: 'el.den', withObject: el('Δεν το _ τώρα'), also: [{ ...el('Τώρα δεν _'), withObject: el('Τώρα δεν το _') }] },
  'can-i-have': { ...agreeing('Μου φέρνετε {τον} _, παρακαλώ;'), form: ONE, lesson: 'Use **μου φέρνετε...;** to ask a waiter for something. Word for word it means "do you bring me?"\n\n> **Μου φέρνετε** τον λογαριασμό, παρακαλώ; = Can I have the check, please?\n\nTo order something, use **θα ήθελα** (I\'d like).\n\n> **Θα ήθελα** έναν καφέ. = I\'d like a coffee.\n\nIn a store, use **μου δίνετε** (do you give me).\n\n> **Μου δίνετε** τη σακούλα; = Can I have the bag?', also: [{ ...agreeing('Μου δίνετε {τον} _, παρακαλώ;'), note: 'In a shop' }, { ...agreeing('Θα ήθελα {τον} _, παρακαλώ'), kind: 'statement' }, { ...agreeing('Μου δίνεις {τον} _;'), note: 'To a friend' }] },
  'without': { ...el('Χωρίς _, παρακαλώ'), slot: ['food'], form: ONE, lesson: '**Χωρίς** means "without". There\'s no word for "the" or "a" after it.\n\n> **Χωρίς** ζάχαρη, παρακαλώ. = No sugar, please.\n\nThe opposite is **με** (with).\n\n> **με** γάλα = with milk\n\nWhen you order a Greek coffee, say how sweet you want it.\n\n> **σκέτο** = with no sugar\n> **μέτριο** = with a little sugar\n> **γλυκό** = sweet' },

  // Food shopping.
  'two-of': { ...el('Δύο _, παρακαλώ'), form: MANY, point: 'el.plural' },
  'five-of': { ...el('Πέντε _, παρακαλώ'), form: MANY, point: 'el.plural' },
  'these-are': { ...el('Είναι _'), form: 'nominative · plural', point: 'el.plural', also: [el('Αυτά είναι _')] },
  'there-is-a': { ...agreeing('Υπάρχει {ένας} _ εδώ'), point: 'el.yparchei', also: [{ ...agreeing('Έχει {έναν} _ εδώ'), form: ONE, note: 'In conversation' }] },
  // The same for every gender, and named so: a word that is only plural (λεφτά) takes υπάρχουν.
  'there-is-no': { ...agreeing('Δεν υπάρχει _'), nouns: ['mass'], point: 'el.yparchei', also: [{ ...agreeing('Δεν έχει _'), form: ONE, note: 'In conversation' }] },
  'how-much': { ...agreeing('Πόσο κάνει {ο} _;'), lesson: '**Πόσο κάνει;** asks the price of something.\n\n> **Πόσο κάνει** το ψωμί; = How much is the bread?\n\nFor more than one thing, use **κάνουν**.\n\n> Πόσο **κάνουν** τα μήλα; = How much are the apples?\n\nAt a market, prices are usually by the kilo.\n\n> δύο ευρώ **το κιλό** = two euros a kilo', also: [agreeing('Πόσο κοστίζει {ο} _;')] },
  'need': { ...agreeing('Χρειάζομαι {τον} _'), form: ONE, lesson: '**Χρειάζομαι** means "I need". The noun is in the accusative.\n\n> **Χρειάζομαι** το κλειδί. = I need the key.\n> **Χρειάζομαι** τη σακούλα. = I need the bag.\n\nTo talk about someone else, change **χρειάζομαι**.\n\n> **Χρειάζεσαι** το κλειδί; = Do you need the key?\n> Η Άννα **χρειάζεται** το κλειδί. = Anna needs the key.' },

  // At home.
  'its-in': { ...agreeing('Είναι {στον} _'), form: ONE, point: 'el.se', also: [{ ...agreeing('Είναι μέσα {στον} _'), only: HOLDS_THINGS }] },
  'on-the-table': { ...agreeing('{ο} _ είναι στο τραπέζι'), point: 'el.se', also: [agreeing('{ο} _ είναι πάνω στο τραπέζι')] },
  'the-is-new': { ...agreeing('{ο} _ είναι {καινούργιος}'), commonNouns: true, point: 'el.adjectives' },
  'have-a-new': { ...agreeing('Έχω {έναν} {καινούργιο} _'), form: ONE, point: 'el.adjectives' },

  // Days and time. The simple past: one finished action.
  'i-did': { ...el('_'), form: 'past · εγώ', point: 'el.past', withObject: el('Το _') },
  'he-did': { ...el('_'), form: 'past · αυτός', point: 'el.past', withObject: el('Το _') },
  'didnt-yesterday': { ...el('Χθες δεν _'), form: 'past · εγώ', point: 'el.past', later: true, withObject: el('Χθες δεν το _'), also: [{ ...el('Δεν _ χθες'), withObject: el('Δεν το _ χθες') }] },
  'last': { ...agreeing('{τον} {περασμένο} _'), form: ONE, lesson: '**Περασμένος** means "last". It changes with the gender of the noun, and there\'s no word for "on".\n\n> **τον περασμένο** μήνα = last month\n> **την περασμένη** εβδομάδα = last week\n> **το περασμένο** Σάββατο = last Saturday\n\n"Last year" is one word.\n\n> **πέρσι** = last year' },
  'see-you': { ...agreeing('Τα λέμε {τον} _'), only: WEEKDAYS, lesson: 'Friends say **τα λέμε** for "see you". A day of the week needs its word for "the", which does the work of "on".\n\n> **Τα λέμε την** Παρασκευή. = See you on Friday.\n> **Τα λέμε το** Σάββατο. = See you on Saturday.\n\nWith **αύριο** (tomorrow), leave out "the".\n\n> **Τα λέμε** αύριο. = See you tomorrow.' },

  // Around town.
  'want-to': { ...el('Θέλω _'), form: 'subjunctive · εγώ', point: 'el.na', withObject: el('Θέλω να το _') },
  'not-want-to': { ...el('Δεν θέλω _'), form: 'subjunctive · εγώ', point: 'el.na', later: true, withObject: el('Δεν θέλω να το _') },
  'can': { ...el('Μπορώ _'), slot: ['action', 'task'], form: 'subjunctive · εγώ', point: 'el.boro_na', withObject: el('Μπορώ να το _'), also: [{ ...el('Ξέρω να _'), form: 'present · εγώ', only: SKILLS, withObject: el('Ξέρω να το _'), note: 'For a skill you have learned' }] },
  'can-i-here': { ...el('Μπορώ _ εδώ;'), form: 'subjunctive · εγώ', point: 'el.boro_na' },
  'cannot': { ...el('Δεν μπορώ _'), form: 'subjunctive · εγώ', point: 'el.boro_na', later: true, withObject: el('Δεν μπορώ να το _'), also: [{ ...el('Δεν ξέρω να _'), form: 'present · εγώ', only: SKILLS, withObject: el('Δεν ξέρω να το _'), note: 'For a skill you have learned' }] },
  'where-is': { ...agreeing('Πού είναι {ο} _;'), lesson: "**Πού είναι;** asks where something is. It's the same for more than one thing.\n\n> **Πού είναι** ο σταθμός; = Where is the station?\n> **Πού είναι** η τουαλέτα; = Where is the restroom?\n> **Πού είναι** τα κλειδιά; = Where are the keys?\n\nIf you ask a stranger, start politely.\n\n> **Συγγνώμη**, πού είναι ο σταθμός; = Excuse me, where is the station?" },
  'get-to': { ...agreeing('Πώς πάω {στον} _;'), form: ONE, lesson: 'Use **πώς πάω;** to ask the way. Word for word it means "how do I go?" "To the" is **στον**, **στην** or **στο**.\n\n> **Πώς πάω στον** σταθμό; = How do I get to the station?\n> **Πώς πάω στην** πλατεία; = How do I get to the square?\n> **Πώς πάω στο** μουσείο; = How do I get to the museum?\n\nYou may hear one of these in reply.\n\n> Πάτε **ευθεία**. = Go straight ahead.\n> Στρίψτε **δεξιά**. = Turn right.', also: [agreeing('Πώς μπορώ να πάω {στον} _;')] },
  'go-to': { ...agreeing('Θέλω να πάω {στον} _'), form: ONE, lesson: '**Θέλω να πάω** means "I want to go". "To the" is **στον**, **στην** or **στο**.\n\n> Θέλω να πάω **στην** τράπεζα. = I want to go to the bank.\n> Θέλω να πάω **στο** πάρκο. = I want to go to the park.\n\nWith **σπίτι** (home), leave out "to the".\n\n> Θέλω να πάω **σπίτι**. = I want to go home.' },

  // Work. The English says who has to, and only the verb's ending does in Greek.
  'need-to': { ...el('Πρέπει _'), english: 'I have to {}.', form: 'subjunctive · εγώ', point: 'el.prepei_na', withObject: el('Πρέπει να το _') },
  'one-must': { ...el('Πρέπει _'), form: 'subjunctive · εσύ', point: 'el.prepei_na', withObject: el('Πρέπει να το _'), also: [{ ...el('Πρέπει _'), form: 'subjunctive · εσείς', withObject: el('Πρέπει να το _'), note: 'More formal' }] },
  'do-i-have-to': { ...el('Πρέπει _;'), form: 'subjunctive · εγώ', point: 'el.prepei_na', withObject: el('Πρέπει να το _;'), also: [{ ...el('Χρειάζεται _;'), withObject: el('Χρειάζεται να το _;') }] },
  'work-at': { ...agreeing('Δουλεύω σε {έναν} _'), form: ONE, lesson: '**Δουλεύω σε** says where you work.\n\n> Δουλεύω **σε ένα** σχολείο. = I work at a school.\n> Δουλεύω **σε μια** εταιρεία. = I work at a company.\n\n**Σε** joins with "the" into one word, but not with "a".\n\n> Δουλεύω **στο** κέντρο. = I work downtown.\n\nTo say what your job is, leave out the word for "a".\n\n> **Είμαι** δάσκαλος. = I\'m a teacher. (a man speaking)\n> **Είμαι** δασκάλα. = I\'m a teacher. (a woman speaking)' },

  // Free time.
  'think-its': { ...agreeing('Νομίζω ότι είναι {ο} _'), point: 'el.oti', also: [agreeing('Νομίζω πως είναι {ο} _')] },
  'think-must': { ...el('Νομίζω ότι πρέπει _'), form: 'subjunctive · εγώ', point: 'el.oti', withObject: el('Νομίζω ότι πρέπει να το _'), also: [{ ...el('Νομίζω πως πρέπει _'), withObject: el('Νομίζω πως πρέπει να το _') }] },
  'shall-we': { ...el('_;'), form: 'subjunctive · εμείς', skip: NOT_ASKED, lesson: 'To suggest doing something together, ask with **να** and the "we" form of the verb.\n\n> **Να χορέψουμε**; = Shall we dance?\n> **Να φύγουμε**; = Shall we leave?\n\nTo invite someone somewhere, use **πάμε** (we go).\n\n> **Πάμε** σινεμά; = Shall we go to the movies?\n> **Πάμε**! = Let\'s go!', withObject: el('Να το _;') },

  // Friends.
  'book-of': { ...agreeing('Είναι το βιβλίο {του} _ μου'), english: "It's my {}'s book.", form: 'genitive · singular', point: 'el.genitive' },
  // A son, a daughter or a sister is called with μου after the word.
  'vocative-thanks': { ...el('Ευχαριστώ, _!'), skip: ['γιος', 'κόρη', 'αδελφή'], form: 'vocative · singular', point: 'el.vocative' },
  'go-with': { ...agreeing('Πάω με {τον} _ μου'), english: "I'm going with my {}.", form: ONE, lesson: '**Πάω με** says who you\'re going with. After **με** (with), the noun is in the accusative and keeps its word for "the".\n\n> Πάω **με τον** φίλο μου. = I\'m going with my friend. (a man)\n> Πάω **με τη** φίλη μου. = I\'m going with my friend. (a woman)\n\n"With me" and "with you" use **μαζί**.\n\n> Έρχεσαι **μαζί μου**; = Are you coming with me?\n> Πάω **μαζί σου**. = I\'m going with you.' },
  'live-with': { ...agreeing('Μένω με {τον} _ μου'), english: 'I live with my {}.', form: ONE, lesson: '**Μένω με** says who you live with. After **με** (with), the noun is in the accusative.\n\n> Μένω **με τον** αδελφό μου. = I live with my brother.\n> Μένω **με την** οικογένειά μου. = I live with my family.\n\nTo say that you live alone, a man uses **μόνος** and a woman uses **μόνη**.\n\n> Μένω **μόνος** μου. = I live alone. (a man speaking)\n> Μένω **μόνη** μου. = I live alone. (a woman speaking)' },
  'miss': { ...agreeing('Μου λείπει {ο} _ μου'), english: 'I miss my {}.', lesson: 'Greek says this the other way around. Word for word it\'s "my brother is missing to me".\n\n> **Μου λείπει** ο αδελφός μου. = I miss my brother.\n\nFor more than one person, use **λείπουν**.\n\n> Μου **λείπουν** οι φίλοι μου. = I miss my friends.\n\nTo say "I miss you", use **λείπεις**.\n\n> Μου **λείπεις**. = I miss you.' },

  // Clothes.
  'take-this': { ...agreeing('Παίρνω {αυτόν} {τον} _'), form: ONE, point: 'el.demonstratives', also: [agreeing('Θα πάρω {αυτόν} {τον} _')] },
  'how-much-that': { ...agreeing('Πόσο κάνει {εκείνος} {ο} _;'), point: 'el.demonstratives', also: [agreeing('Πόσο κοστίζει {εκείνος} {ο} _;'), agreeing('Πόσο κάνει {αυτός} {ο} _;')] },
  'ill-take-it': { ...agreeing('{ο} _; {τον} παίρνω'), point: 'el.object_pronouns', also: [agreeing('{ο} _; Θα {τον} πάρω')] },
  'dont-have-it': { ...agreeing('{ο} _; Δεν {τον} έχω'), point: 'el.object_pronouns' },
  'favorite': { ...agreeing('{ο} _ είναι {ο} {αγαπημένος} μου'), lesson: 'Use this to say what you like best. **Αγαπημένος** (favorite) changes with the gender of the noun, and so does the word for "the".\n\n> **Ο** καφές είναι **ο αγαπημένος** μου. = Coffee is my favorite.\n> **Η** σοκολάτα είναι **η αγαπημένη** μου. = Chocolate is my favorite.\n> **Το** ψωμί είναι **το αγαπημένο** μου. = Bread is my favorite.' },
  'too': { ...el('Είναι υπερβολικά _'), form: IT, skip: [...NO_DEGREE, ...OF_PEOPLE], lesson: '**Υπερβολικά** before an adjective means "too", as in "too expensive". If you don\'t name the thing, the adjective is neuter.\n\n> Είναι **υπερβολικά** ακριβ**ό**. = It\'s too expensive.\n\nIf you do name it, the adjective matches it.\n\n> Η φούστα είναι υπερβολικά μεγάλ**η**. = The skirt is too big.\n\nIn conversation, people often just use **πολύ** (very).\n\n> Είναι **πολύ** μεγάλο. = It\'s very big.', also: [{ ...el('Είναι πολύ _'), note: 'In conversation' }] },

  // Weather.
  'its-today': { ...el('Σήμερα _'), point: 'el.kanei', names: [{ ...inside('κάνει κρύο'), english: 'cold' }, { ...inside('κάνει ζέστη'), english: 'hot' }, { ...inside('έχει ήλιο'), english: 'sunny' }, { ...inside('έχει αέρα'), english: 'windy' }, { ...inside('έχει συννεφιά'), english: 'cloudy' }], also: [el('_ σήμερα')] },
  'feel': { ...el('_'), english: "I'm {}.", point: 'el.kryono', names: BODY_VERBS },
  'not-feeling': { ...el('Δεν _'), point: 'el.kryono', names: BODY_VERBS },
  'so': { ...el('Είναι τόσο _!'), form: IT, skip: [...NO_DEGREE, ...OF_PEOPLE], lesson: '**Τόσο** before an adjective means "so". The adjective changes to match what you\'re talking about.\n\n> Είναι **τόσο** όμορφο! = It\'s so beautiful!\n> Είναι **τόσο** όμορφη! = She\'s so beautiful!\n\nIt goes with the weather too.\n\n> Κάνει **τόσο** κρύο! = It\'s so cold!\n\nYou can also use **τι**, with no verb.\n\n> **Τι** ωραία! = How nice!', also: [el('Τι _!')] },

  // A day in my life. Only a verb in -μαι goes in.
  'i-early': { ...el('_ νωρίς'), form: 'present · εγώ', only: REFLEXIVE, point: 'el.reflexive' },
  'do-you-early': { ...el('_ νωρίς;'), form: 'present · εσύ', only: REFLEXIVE, point: 'el.reflexive', also: [{ ...el('_ νωρίς;'), form: 'present · εσείς', note: 'More formal' }] },
  'every-day': { ...el('_ κάθε μέρα'), form: 'present · εγώ', withObject: el('Το _ κάθε μέρα'), lesson: '**Κάθε** means "every". There\'s no word for "the" after it.\n\n> **κάθε** πρωί = every morning\n> **κάθε** Δευτέρα = every Monday\n\n**Κάθε μέρα** (every day) can go first or last. The verb is in the present.\n\n> Διαβάζω **κάθε μέρα**. = I read every day.\n> **Κάθε μέρα** διαβάζω. = Every day I read.', also: [{ ...el('Κάθε μέρα _'), withObject: el('Κάθε μέρα το _') }] },
  'dont-have-to': { ...el('Δεν χρειάζεται _'), form: 'subjunctive · εσύ', withObject: el('Δεν χρειάζεται να το _'), lesson: '**Δεν χρειάζεται να** means "you don\'t have to". Word for word it\'s "it isn\'t needed". The verb after **να** shows who you\'re talking about.\n\n> **Δεν χρειάζεται να** περιμέν**εις**. = You don\'t have to wait.\n\n**Δεν πρέπει να** is different: it says that something isn\'t allowed.\n\n> **Δεν πρέπει να** καπνίζεις. = You must not smoke.', also: [{ ...el('Δεν χρειάζεται _'), form: 'subjunctive · εσείς', withObject: el('Δεν χρειάζεται να το _'), note: 'More formal' }] },

  // Cooking. The commands are listed, because a note's forms have none, and "don't" is the form after να.
  'please-do': { ...el('_, παρακαλώ'), point: 'el.imperative', names: [{ ...el('περίμενε'), english: 'wait' }, { ...el('έλα'), english: 'come' }, { ...el('κάθισε'), english: 'sit down' }, { ...el('πρόσεχε'), english: 'be careful' }, { ...el('άκου'), english: 'listen' }, { ...el('κοίτα'), english: 'look' }] },
  'dont': { ...el('Μην _'), slot: ['action', 'task'], form: 'subjunctive · εσύ', point: 'el.imperative', withObject: el('Μην το _'), also: [{ ...el('Μην _'), form: 'subjunctive · εσείς', withObject: el('Μην το _'), note: 'More formal' }, { ...el('Μην _'), form: 'present · εσύ', withObject: el('Μην το _'), note: 'For a habit' }, { ...el('Να μην _'), withObject: el('Να μην το _') }] },
  'craving': { ...el('Έχω όρεξη για _'), nouns: ['mass'], form: ONE, lesson: "Use **έχω όρεξη για** for something you feel like eating or drinking.\n\n> **Έχω όρεξη για** παγωτό. = I'm craving ice cream.\n\nFor something you feel like doing, use **να** and a verb.\n\n> Έχω όρεξη **να βγω**. = I feel like going out.\n\nTo say that you don't feel like it, add **δεν**.\n\n> **Δεν** έχω όρεξη. = I don't feel like it." },
  'allergic': { ...many('Έχω αλλεργία {στους} _'), lesson: '**Έχω αλλεργία σε** means "I\'m allergic to". Word for word it\'s "I have an allergy to". **Σε** joins with the word for "the".\n\n> Έχω αλλεργία **στις** γαρίδες. = I\'m allergic to shrimp.\n> Έχω αλλεργία **στα** καρύδια. = I\'m allergic to walnuts.\n\nFor something you don\'t count, use **στον**, **στην** or **στο**.\n\n> Έχω αλλεργία **στο** γάλα. = I\'m allergic to milk.' },

  // Getting around.
  'will-do': { ...el('_'), form: 'future · εγώ', point: 'el.tha', withObject: el('Θα το _') },
  'wont': { ...el('Δεν _'), form: 'future · εγώ', point: 'el.tha', later: true, withObject: el('Δεν θα το _') },
  'how-long': { ...agreeing('Πόση ώρα είναι μέχρι {τον} _;'), form: ONE, lesson: 'Use **πόση ώρα είναι μέχρι;** to ask how long a trip takes. **Μέχρι** means "as far as".\n\n> **Πόση ώρα είναι μέχρι** το αεροδρόμιο; = How long does it take to get to the airport?\n\nThe answer starts with **είναι**.\n\n> **Είναι** μία ώρα. = It takes an hour.\n\nTo say how you\'re going, use **με**.\n\n> **με** το λεωφορείο = by bus\n> **με** τα πόδια = on foot' },
  'dont-forget': { ...agreeing('Μην ξεχάσεις {τον} _'), form: ONE, lesson: "Use **μην ξεχάσεις** to tell a friend not to forget something. The noun is in the accusative.\n\n> **Μην ξεχάσεις** το εισιτήριο. = Don't forget the ticket.\n\nTo someone you call **εσείς**, use **μην ξεχάσετε**.\n\n> **Μην ξεχάσετε** το εισιτήριο. = Don't forget the ticket.\n\nFor something to do, use **να** and a verb.\n\n> Μην ξεχάσεις **να τηλεφωνήσεις**. = Don't forget to call.", also: [{ ...agreeing('Μην ξεχάσετε {τον} _'), note: 'More formal' }, agreeing('Να μην ξεχάσεις {τον} _')] },
  'bus-goes-to': { ...agreeing('Αυτό το λεωφορείο πάει {στον} _;'), form: ONE, lesson: 'Use **αυτό το λεωφορείο πάει σε...;** to check where a bus is going. **Σε** joins with the word for "the".\n\n> **Αυτό το λεωφορείο πάει στο** λιμάνι; = Does this bus go to the port?\n> **Αυτό το λεωφορείο πάει στην** Αθήνα; = Does this bus go to Athens?\n\nYou can ask the same about a train or a ferry.\n\n> **αυτό το τρένο** = this train\n> **αυτό το πλοίο** = this ferry' },

  // On vacation. The perfect comes whole from the note, with its έχω.
  'i-have': { ...el('_'), form: 'perfect · εγώ', point: 'el.perfect', withObject: el('Το _') },
  'ever': { ...el('_ ποτέ;'), form: 'perfect · εσύ', point: 'el.perfect', withObject: el('Το _ ποτέ;'), also: [{ ...el('_ ποτέ;'), form: 'perfect · εσείς', withObject: el('Το _ ποτέ;'), note: 'More formal' }] },
  'not-yet': { ...el('Δεν _ ακόμα'), form: 'perfect · εγώ', point: 'el.perfect', later: true, withObject: el('Δεν το _ ακόμα') },
  'most': { ...el('Είναι το πιο _'), form: IT, skip: [...NO_DEGREE, ...OF_PEOPLE], point: 'el.superlative' },
  'like-most': { ...agreeing('Πιο πολύ μου αρέσει {ο} _'), point: 'el.superlative', also: [agreeing('Μου αρέσει πιο πολύ {ο} _'), agreeing('Περισσότερο μου αρέσει {ο} _')] },
  'been-to': { ...agreeing('Έχεις πάει ποτέ {στον} _;'), form: ONE, nouns: ['name'], lesson: 'Use **έχεις πάει ποτέ;** to ask a friend whether they have ever been to a place.\n\n> **Έχεις πάει ποτέ** στην Κρήτη; = Have you ever been to Crete?\n\n**Ποτέ** means "ever" in a question, and "never" in an answer.\n\n> Ναι, δύο φορές. = Yes, twice.\n> Όχι, **ποτέ**. = No, never.', also: [{ ...agreeing('Έχετε πάει ποτέ {στον} _;'), note: 'More formal' }] },

  // Health.
  'hurts': { ...agreeing('Με πονάει {ο} _'), point: 'el.ponaei', also: [agreeing('Με πονάει {ο} _ μου')] },
  'hurt-many': { ...agreeing('Με πονάνε {οι} _'), form: 'nominative · plural', point: 'el.ponaei', also: [agreeing('Με πονάνε {οι} _ μου')] },
  // One action or ongoing: each after the same θα and να, with the words that decide it, so the card asks for the choice.
  'will-tomorrow': { ...el('_ αύριο'), form: 'future · εγώ', point: 'el.aspect', withObject: el('Θα το _ αύριο'), also: [{ ...el('Αύριο _'), withObject: el('Αύριο θα το _') }] },
  'will-be-all-day': { ...el('Θα _ όλη μέρα'), form: 'present · εγώ', point: 'el.aspect', withObject: el('Θα το _ όλη μέρα'), also: [{ ...el('Όλη μέρα θα _'), withObject: el('Όλη μέρα θα το _') }] },
  'want-to-today': { ...el('Θέλω _ σήμερα'), form: 'subjunctive · εγώ', point: 'el.aspect', withObject: el('Θέλω να το _ σήμερα'), also: [{ ...el('Σήμερα θέλω _'), withObject: el('Σήμερα θέλω να το _') }] },
  'want-to-every-day': { ...el('Θέλω να _ κάθε μέρα'), form: 'present · εγώ', point: 'el.aspect', withObject: el('Θέλω να το _ κάθε μέρα') },
  'since': { ...agreeing('Από {τον} _'), only: WEEKDAYS, lesson: '**Από** means "since" as well as "from". A day of the week needs its word for "the".\n\n> **από τη** Δευτέρα = since Monday\n> **από το** Σάββατο = since Saturday\n> **από** χθες = since yesterday\n\nTo say how long, use **εδώ και**.\n\n> **εδώ και** δύο μέρες = for two days' },
  'should': { ...el('Θα έπρεπε _'), form: 'subjunctive · εσύ', withObject: el('Θα έπρεπε να το _'), lesson: "Use **θα έπρεπε να** to give advice. It never changes. The verb after **να** shows who you're talking to.\n\n> **Θα έπρεπε να** ξεκουραστ**είς**. = You should rest.\n\n**Πρέπει να** is stronger.\n\n> **Πρέπει να** ξεκουραστείς. = You must rest.\n\nPeople also use **καλύτερα να**.\n\n> **Καλύτερα να** ξαπλώσεις. = You'd better lie down.", also: [{ ...el('Θα έπρεπε _'), form: 'subjunctive · εσείς', withObject: el('Θα έπρεπε να το _'), note: 'More formal' }, { ...el('Καλύτερα _'), withObject: el('Καλύτερα να το _'), note: 'Like "you\'d better"' }] },

  // Animals and nature.
  'that-i-like': { ...agreeing('{ο} _ που μου αρέσει'), point: 'el.pou' },
  'afraid-of': { ...many('Φοβάμαι {τους} _'), slot: ['thing'], lesson: '**Φοβάμαι** means "I\'m afraid of". There\'s no separate word for "of". When you mean something in general, it still needs a word for "the".\n\n> **Φοβάμαι τις** αράχνες. = I\'m afraid of spiders.\n> **Φοβάμαι τα** φίδια. = I\'m afraid of snakes.\n\nTo talk about someone else, change **φοβάμαι**.\n\n> **Φοβάσαι** τα φίδια; = Are you afraid of snakes?\n> **Μη φοβάσαι**. = Don\'t be afraid.' },
  'hate': { ...many('Μισώ {τους} _'), slot: ['food', 'thing'], lesson: '**Μισώ** means "I hate". When you mean something in general, it still needs a word for "the".\n\n> **Μισώ τα** κουνούπια. = I hate mosquitoes.\n> **Μισώ τις** ελιές. = I hate olives.\n\nIt\'s a strong word. For something milder, use **δεν μου αρέσουν**.\n\n> **Δεν μου αρέσουν** οι ελιές. = I don\'t like olives.' },

  // Feelings. About a man, whose describing word is the one on the card.
  'why-are-you': { ...el('Γιατί είναι _;'), english: 'Why is he {}?', skip: ['έτοιμος'], point: 'el.giati' },
  'because-must': { ...el('Θα μείνω επειδή πρέπει _'), form: 'subjunctive · εγώ', point: 'el.giati', withObject: el('Θα μείνω επειδή πρέπει να το _'), also: [{ ...el('Θα μείνω γιατί πρέπει _'), withObject: el('Θα μείνω γιατί πρέπει να το _') }, { ...el('Μένω επειδή πρέπει _'), withObject: el('Μένω επειδή πρέπει να το _') }, { ...el('Μένω γιατί πρέπει _'), withObject: el('Μένω γιατί πρέπει να το _') }] },
  'cant-go-because': { ...el('Δεν μπορώ να πάω γιατί πρέπει _'), form: 'subjunctive · εγώ', point: 'el.giati', withObject: el('Δεν μπορώ να πάω γιατί πρέπει να το _'), also: [{ ...el('Δεν μπορώ να πάω επειδή πρέπει _'), withObject: el('Δεν μπορώ να πάω επειδή πρέπει να το _') }] },
  'very': { ...el('Είναι πολύ _'), english: "He's very {}.", skip: [...NO_DEGREE, 'έτοιμος'], lesson: '**Πολύ** before an adjective means "very".\n\n> Είναι **πολύ** κουρασμένος. = He\'s very tired.\n\nFor a woman, the adjective changes.\n\n> Είναι πολύ κουρασμέν**η**. = She\'s very tired.\n\nTo talk about yourself, use **είμαι**.\n\n> **Είμαι** πολύ χαρούμενος. = I\'m very happy. (a man speaking)\n> **Είμαι** πολύ χαρούμενη. = I\'m very happy. (a woman speaking)' },
  'worried': { ...agreeing('Ανησυχώ για {τον} _ μου'), english: "I'm worried about my {}.", form: ONE, lesson: '**Ανησυχώ για** means "I\'m worried about". The noun is in the accusative.\n\n> **Ανησυχώ για** τον γιο μου. = I\'m worried about my son.\n> **Ανησυχώ για** τη γιαγιά μου. = I\'m worried about my grandmother.\n\nTo tell a friend not to worry, use this.\n\n> **Μην ανησυχείς**. = Don\'t worry.' },
  'proud-of': { ...agreeing('Είναι περήφανος για {τον} _ του'), english: "He's proud of his {}.", form: ONE, lesson: '**Περήφανος για** means "proud of". **Του** (his) goes after the noun.\n\n> Είναι **περήφανος για** την κόρη **του**. = He\'s proud of his daughter.\n\nFor a woman, use **περήφανη**. "Her" is **της**.\n\n> Είναι **περήφανη για** την κόρη **της**. = She\'s proud of her daughter.' },

  // Describing people.
  'more': { ...el('Είναι πιο _ από μένα'), english: "He's {} than me.", skip: NO_DEGREE, point: 'el.comparative' },
  'like-more': { ...agreeing('Μου αρέσει πιο πολύ {ο} _ από τον καφέ'), nouns: ['mass'], skip: ['καφές'], point: 'el.comparative', also: [agreeing('Μου αρέσει περισσότερο {ο} _ από τον καφέ')] },
  'not-very': { ...el('Δεν είναι πολύ _'), form: IT, skip: [...NO_DEGREE, ...OF_PEOPLE], lesson: '**Δεν είναι πολύ** means "it\'s not very". It\'s a softer way to say what something isn\'t.\n\n> **Δεν είναι πολύ** ακριβό. = It\'s not very expensive.\n\nFor a person, the adjective changes.\n\n> **Δεν είναι πολύ** ψηλός. = He\'s not very tall.\n\n**Καθόλου** (at all) is stronger.\n\n> Δεν είναι **καθόλου** ακριβό. = It\'s not expensive at all.' },
  'trust': { ...agreeing('Εμπιστεύομαι {τον} _ μου'), english: 'I trust my {}.', form: ONE, lesson: '**Εμπιστεύομαι** means "I trust". The person is in the accusative.\n\n> **Εμπιστεύομαι** τον φίλο μου. = I trust my friend. (a man)\n> **Εμπιστεύομαι** τη φίλη μου. = I trust my friend. (a woman)\n\nTo say "I trust you", put **σε** before the verb.\n\n> **Σε** εμπιστεύομαι. = I trust you.' },

  // Telling a story. The imperfect: going on, or a habit.
  'was-doing': { ...el('_'), form: 'imperfect · εγώ', point: 'el.imperfect', withObject: el('Το _') },
  'used-to': { ...el('Παλιά _'), form: 'imperfect · εγώ', point: 'el.imperfect', withObject: el('Παλιά το _'), also: [{ ...el('_'), withObject: el('Το _') }] },
  'he-used-to': { ...el('Παλιά _'), form: 'imperfect · αυτός', point: 'el.imperfect', withObject: el('Παλιά το _'), also: [{ ...el('_'), withObject: el('Το _') }] },
  'while-i': { ...el('Κάποιος τηλεφώνησε ενώ _'), form: 'imperfect · εγώ', point: 'el.imperfect', withObject: el('Κάποιος τηλεφώνησε ενώ το _') },
  'i-had': { ...el('_'), form: 'pluperfect · εγώ', point: 'el.pluperfect', withObject: el('Το _') },
  'just': { ...el('Μόλις _'), form: 'past · εγώ', withObject: el('Μόλις το _'), lesson: '**Μόλις** before the simple past means "just", for something that happened a moment ago.\n\n> **Μόλις** έφτασα. = I\'ve just arrived.\n> **Μόλις** έφαγα. = I\'ve just eaten.\n\nIn a longer sentence, it can also mean "as soon as".\n\n> **Μόλις** έφτασα, τηλεφώνησα. = As soon as I arrived, I called.' },
  'forgot-to': { ...el('Ξέχασα _'), form: 'subjunctive · εγώ', withObject: el('Ξέχασα να το _'), lesson: '**Ξέχασα να** means "I forgot to". The verb after **να** shows that it\'s about you too.\n\n> **Ξέχασα να** τηλεφωνήσ**ω**. = I forgot to call.\n\nFor a thing you forgot, leave out **να**.\n\n> **Ξέχασα** τα κλειδιά. = I forgot the keys.' },

  // Celebrations.
  'want-you-to': { ...el('Θέλω _'), form: 'subjunctive · εσύ', point: 'el.allos_na', withObject: el('Θέλω να το _'), also: [{ ...el('Θέλω _'), form: 'subjunctive · εσείς', withObject: el('Θέλω να το _'), note: 'More formal' }] },
  'want-him-to': { ...el('Θέλω _'), form: 'subjunctive · αυτός', point: 'el.allos_na', withObject: el('Θέλω να το _') },
  'hope-you': { ...el('Ελπίζω _'), form: 'subjunctive · εσύ', point: 'el.allos_na', withObject: el('Ελπίζω να το _'), also: [{ ...el('Ελπίζω _'), form: 'subjunctive · εσείς', withObject: el('Ελπίζω να το _'), note: 'More formal' }] },
  'wish-you': { ...el('Σου εύχομαι _'), nouns: ['mass'], form: ONE, lesson: '**Σου εύχομαι** means "I wish you". There\'s no word for "the" or "a" before what you wish.\n\n> **Σου εύχομαι** υγεία. = I wish you good health.\n> **Σου εύχομαι** καλή τύχη. = I wish you good luck.\n\nTo several people, or to someone you call **εσείς**, use **σας**.\n\n> **Σας** εύχομαι υγεία. = I wish you good health.', also: [{ ...el('Σας εύχομαι _'), note: 'More formal' }] },

  // Plans and wishes.
  'would': { ...el('Θα _'), form: 'imperfect · εγώ', point: 'el.tha_imperfect', withObject: el('Θα το _') },
  'id-like-to': { ...el('Θα ήθελα _'), form: 'subjunctive · εγώ', point: 'el.tha_imperfect', withObject: el('Θα ήθελα να το _') },
  'if-tell': { ...el('Αν _, θα σου πω'), form: 'subjunctive · εγώ', point: 'el.an', withObject: el('Αν το _, θα σου πω'), also: [{ ...el('Αν _, θα σας πω'), withObject: el('Αν το _, θα σας πω'), note: 'More formal' }] },
  'if-understand': { ...el('Αν _, θα καταλάβεις'), form: 'subjunctive · εσύ', point: 'el.an', withObject: el('Αν το _, θα καταλάβεις'), also: [{ ...el('Αν _, θα καταλάβετε'), form: 'subjunctive · εσείς', withObject: el('Αν το _, θα καταλάβετε'), note: 'More formal' }] },
  'if-time': { ...el('Αν έχεις χρόνο, μπορούμε _'), form: 'subjunctive · εμείς', point: 'el.an', withObject: el('Αν έχεις χρόνο, μπορούμε να το _'), also: [{ ...el('Αν έχετε χρόνο, μπορούμε _'), withObject: el('Αν έχετε χρόνο, μπορούμε να το _'), note: 'More formal' }] },
  'planning': { ...el('Σκοπεύω _'), form: 'subjunctive · εγώ', withObject: el('Σκοπεύω να το _'), lesson: '**Σκοπεύω να** means "I\'m planning to". Both verbs are in the "I" form.\n\n> **Σκοπεύω να** ταξιδέψ**ω**. = I\'m planning to travel.\n\nIf you haven\'t decided yet, use **λέω να**.\n\n> **Λέω να** μείνω σπίτι απόψε. = I\'m thinking of staying home tonight.', also: [{ ...el('Λέω _'), withObject: el('Λέω να το _'), note: 'For a plan that isn\'t settled' }] },

  // Learning Greek.
  'could-you': { ...el('Μπορείτε _;'), form: 'subjunctive · εσείς', skip: [...NOT_ASKED, 'μετακομίζω'], withObject: el('Μπορείτε να το _;'), lesson: 'Use **μπορείτε να...;** to ask someone politely to do something. Both verbs end in **-τε**.\n\n> **Μπορείτε να** επαναλάβε**τε**; = Could you repeat that?\n\nTo a friend, both verbs change.\n\n> **Μπορείς να** επαναλάβ**εις**; = Could you repeat that?\n\nTo be extra polite, use **θα μπορούσατε να**.\n\n> **Θα μπορούσατε να** επαναλάβετε; = Could you please repeat that?', also: [{ ...el('Θα μπορούσατε _;'), withObject: el('Θα μπορούσατε να το _;'), note: 'More polite' }, { ...el('Μπορείς _;'), form: 'subjunctive · εσύ', withObject: el('Μπορείς να το _;'), note: 'To a friend' }, { ...el('Θα μπορούσες _;'), form: 'subjunctive · εσύ', withObject: el('Θα μπορούσες να το _;'), note: 'To a friend' }] },
  'know-how': { ...el('Ξέρω να _'), form: 'present · εγώ', skip: NOT_ASKED, withObject: el('Ξέρω να το _'), lesson: '**Ξέρω να** means "I know how to". There\'s no word for "how". The verb after it is in the present, because it\'s something you can always do.\n\n> **Ξέρω να** μαγειρεύω. = I know how to cook.\n\n**Μπορώ να** is different: it says that you\'re able to this time.\n\n> **Μπορώ να** μαγειρέψω απόψε. = I can cook tonight.' },
  'what-means': { ...el('Τι σημαίνει «_»;'), lesson: '**Τι σημαίνει;** asks what a word means.\n\n> **Τι σημαίνει** «παρέα»; = What does "παρέα" mean?\n\nTo ask how to say something, use **πώς λέγεται**.\n\n> **Πώς λέγεται** αυτό στα ελληνικά; = What\'s this called in Greek?' },
};
