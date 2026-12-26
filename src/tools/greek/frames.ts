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
    lesson: '**Με λένε** gives your name: **Με λένε Άννα**. Word for word it is "they call me".\n\nA man\'s name loses its final **-ς** here: he is **ο Νίκος**, and says **Με λένε Νίκο**.\n\nTo ask, say **Πώς σας λένε;**, or **Πώς σε λένε;** to a child or someone your own age.\n\nThe names here are examples. Say your own too.',
    names: [{ ...el('Άννα'), english: 'Anna' }, { ...el('Νίκο'), english: 'Nikos' }, { ...el('Μαρία'), english: 'Maria' }, { ...el('Γιώργο'), english: 'Giorgos' }, { ...el('Ελένη'), english: 'Eleni' }],
  },
  'im-from': { ...agreeing('Είμαι από {τον} _'), form: ONE, nouns: ['name'], lesson: '**Είμαι από** says where you are from: **Είμαι από την Αμερική**. **Είμαι** is "I am", and **από** is "from".\n\nA country or a city takes its "the": **την** for a feminine one, as most are, **τον** for a masculine one, which loses its final **-ς** (**ο Καναδάς**, but **από τον Καναδά**), and **το** for a neuter one.\n\nTo ask, say **Από πού είστε;**' },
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
  'can-i-have': { ...agreeing('Μου φέρνετε {τον} _, παρακαλώ;'), form: ONE, lesson: '**Μου φέρνετε...;** politely asks a waiter for something, word for word "do you bring me?": **Μου φέρνετε τον λογαριασμό, παρακαλώ;**\n\nTo order, say **θα ήθελα** and what you want: **Θα ήθελα έναν καφέ**. In a shop, say **Μου δίνετε...;**, "do you give me?"', also: [{ ...agreeing('Μου δίνετε {τον} _, παρακαλώ;'), note: 'In a shop' }, { ...agreeing('Θα ήθελα {τον} _, παρακαλώ'), kind: 'statement' }, { ...agreeing('Μου δίνεις {τον} _;'), note: 'To a friend' }] },
  'without': { ...el('Χωρίς _, παρακαλώ'), slot: ['food'], form: ONE, lesson: '**Χωρίς** is "without", and what you don\'t want follows it with no "the" or "a": **Χωρίς ζάχαρη, παρακαλώ**.\n\nThe opposite is **με**: **με γάλα**, "with milk". People order Greek coffee **σκέτο** (no sugar), **μέτριο** (a little) or **γλυκό** (sweet).' },

  // Food shopping.
  'two-of': { ...el('Δύο _, παρακαλώ'), form: MANY, point: 'el.plural' },
  'five-of': { ...el('Πέντε _, παρακαλώ'), form: MANY, point: 'el.plural' },
  'these-are': { ...el('Είναι _'), form: 'nominative · plural', point: 'el.plural', also: [el('Αυτά είναι _')] },
  'there-is-a': { ...agreeing('Υπάρχει {ένας} _ εδώ'), point: 'el.yparchei', also: [{ ...agreeing('Έχει {έναν} _ εδώ'), form: ONE, note: 'In conversation' }] },
  // The same for every gender, and named so: a word that is only plural (λεφτά) takes υπάρχουν.
  'there-is-no': { ...agreeing('Δεν υπάρχει _'), nouns: ['mass'], point: 'el.yparchei', also: [{ ...agreeing('Δεν έχει _'), form: ONE, note: 'In conversation' }] },
  'how-much': { ...agreeing('Πόσο κάνει {ο} _;'), lesson: '**Πόσο κάνει;** asks what one thing costs: **Πόσο κάνει το ψωμί;** It is **κάνω**, "to do", and more common than **κοστίζει**.\n\nFor more than one, **κάνει** becomes **κάνουν**: **Πόσο κάνουν τα μήλα;** At a market the price is mostly by the kilo: **δύο ευρώ το κιλό**.', also: [agreeing('Πόσο κοστίζει {ο} _;')] },
  'need': { ...agreeing('Χρειάζομαι {τον} _'), form: ONE, lesson: '**Χρειάζομαι** is "I need", and what you need follows it: **Χρειάζομαι τη σακούλα**, **Χρειάζομαι το κλειδί**.\n\nIt changes with who is speaking: **χρειάζεσαι**, **χρειάζεται**, **χρειαζόμαστε**. To need to do something is mostly **πρέπει να**, a later lesson.' },

  // At home.
  'its-in': { ...agreeing('Είναι {στον} _'), form: ONE, point: 'el.se', also: [{ ...agreeing('Είναι μέσα {στον} _'), only: HOLDS_THINGS }] },
  'on-the-table': { ...agreeing('{ο} _ είναι στο τραπέζι'), point: 'el.se', also: [agreeing('{ο} _ είναι πάνω στο τραπέζι')] },
  'the-is-new': { ...agreeing('{ο} _ είναι {καινούργιος}'), commonNouns: true, point: 'el.adjectives' },
  'have-a-new': { ...agreeing('Έχω {έναν} {καινούργιο} _'), form: ONE, point: 'el.adjectives' },

  // Days and time. The simple past: one finished action.
  'i-did': { ...el('_'), form: 'past · εγώ', point: 'el.past', withObject: el('Το _') },
  'he-did': { ...el('_'), form: 'past · αυτός', point: 'el.past', withObject: el('Το _') },
  'didnt-yesterday': { ...el('Χθες δεν _'), form: 'past · εγώ', point: 'el.past', later: true, withObject: el('Χθες δεν το _'), also: [{ ...el('Δεν _ χθες'), withObject: el('Δεν το _ χθες') }] },
  'last': { ...agreeing('{τον} {περασμένο} _'), form: ONE, lesson: '**Περασμένος** ("last") matches the word: **τον περασμένο μήνα**, **την περασμένη εβδομάδα**, **το περασμένο Σάββατο**. The words are as they are after a verb, since they say when, and there is no word for "on".\n\n"Last year" is one word: **πέρσι**.' },
  'see-you': { ...agreeing('Τα λέμε {τον} _'), only: WEEKDAYS, lesson: '**Τα λέμε** is "see you", word for word "we say them", and is what friends say. A day of the week takes its "the", with no word for "on": **Τα λέμε την Παρασκευή**. **Σάββατο** is the only one with **το**.\n\n**Αύριο** has no "the": **Τα λέμε αύριο**.' },

  // Around town.
  'want-to': { ...el('Θέλω _'), form: 'subjunctive · εγώ', point: 'el.na', withObject: el('Θέλω να το _') },
  'not-want-to': { ...el('Δεν θέλω _'), form: 'subjunctive · εγώ', point: 'el.na', later: true, withObject: el('Δεν θέλω να το _') },
  'can': { ...el('Μπορώ _'), slot: ['action', 'task'], form: 'subjunctive · εγώ', point: 'el.boro_na', withObject: el('Μπορώ να το _'), also: [{ ...el('Ξέρω να _'), form: 'present · εγώ', only: SKILLS, withObject: el('Ξέρω να το _'), note: 'For a skill you have learned' }] },
  'can-i-here': { ...el('Μπορώ _ εδώ;'), form: 'subjunctive · εγώ', point: 'el.boro_na' },
  'cannot': { ...el('Δεν μπορώ _'), form: 'subjunctive · εγώ', point: 'el.boro_na', later: true, withObject: el('Δεν μπορώ να το _'), also: [{ ...el('Δεν ξέρω να _'), form: 'present · εγώ', only: SKILLS, withObject: el('Δεν ξέρω να το _'), note: 'For a skill you have learned' }] },
  'where-is': { ...agreeing('Πού είναι {ο} _;'), lesson: '**Πού είναι;** asks where something is: **Πού είναι ο σταθμός;**, **Πού είναι η τουαλέτα;** For more than one it is the same: **Πού είναι τα κλειδιά;**\n\n**Πού** has an accent when it asks. To be polite, start with **Συγγνώμη**.' },
  'get-to': { ...agreeing('Πώς πάω {στον} _;'), form: ONE, lesson: '**Πώς πάω;** asks the way, word for word "how do I go?", and **στον**, **στην** or **στο** adds where to: **Πώς πάω στο μουσείο;**, **Πώς πάω στην πλατεία;**\n\nYou may hear **Πάτε ευθεία** ("go straight ahead") or **Στρίψτε δεξιά** ("turn right").', also: [agreeing('Πώς μπορώ να πάω {στον} _;')] },
  'go-to': { ...agreeing('Θέλω να πάω {στον} _'), form: ONE, lesson: '**Θέλω να πάω** is "I want to go", and **στον**, **στην** or **στο** is "to the": **Θέλω να πάω στην τράπεζα**, **Θέλω να πάω στο πάρκο**.\n\nHome has no "the": **Θέλω να πάω σπίτι**.' },

  // Work. The English says who has to, and only the verb's ending does in Greek.
  'need-to': { ...el('Πρέπει _'), english: 'I have to {}.', form: 'subjunctive · εγώ', point: 'el.prepei_na', withObject: el('Πρέπει να το _') },
  'one-must': { ...el('Πρέπει _'), form: 'subjunctive · εσύ', point: 'el.prepei_na', withObject: el('Πρέπει να το _'), also: [{ ...el('Πρέπει _'), form: 'subjunctive · εσείς', withObject: el('Πρέπει να το _'), note: 'More formal' }] },
  'do-i-have-to': { ...el('Πρέπει _;'), form: 'subjunctive · εγώ', point: 'el.prepei_na', withObject: el('Πρέπει να το _;'), also: [{ ...el('Χρειάζεται _;'), withObject: el('Χρειάζεται να το _;') }] },
  'work-at': { ...agreeing('Δουλεύω σε {έναν} _'), form: ONE, lesson: '**Δουλεύω σε** says where you work: **Δουλεύω σε ένα σχολείο**, **Δουλεύω σε μια εταιρεία**. **Σε** doesn\'t join with "a", as it does with "the": **Δουλεύω στο κέντρο**.\n\nTo say what you do, use **είμαι** with no "a": **Είμαι δάσκαλος**, or **δασκάλα** for a woman.' },

  // Free time.
  'think-its': { ...agreeing('Νομίζω ότι είναι {ο} _'), point: 'el.oti', also: [agreeing('Νομίζω πως είναι {ο} _')] },
  'think-must': { ...el('Νομίζω ότι πρέπει _'), form: 'subjunctive · εγώ', point: 'el.oti', withObject: el('Νομίζω ότι πρέπει να το _'), also: [{ ...el('Νομίζω πως πρέπει _'), withObject: el('Νομίζω πως πρέπει να το _') }] },
  'shall-we': { ...el('_;'), form: 'subjunctive · εμείς', skip: NOT_ASKED, lesson: '**Να** and the "we" form asks whether to do something together: **Να χορέψουμε;**, "Shall we dance?"\n\nAn invitation is often **πάμε**, "we go": **Πάμε σινεμά;**, with no word for "to the". To say yes, say **Πάμε!**', withObject: el('Να το _;') },

  // Friends.
  'book-of': { ...agreeing('Είναι το βιβλίο {του} _ μου'), english: "It's my {}'s book.", form: 'genitive · singular', point: 'el.genitive' },
  // A son, a daughter or a sister is called with μου after the word.
  'vocative-thanks': { ...el('Ευχαριστώ, _!'), skip: ['γιος', 'κόρη', 'αδελφή'], form: 'vocative · singular', point: 'el.vocative' },
  'go-with': { ...agreeing('Πάω με {τον} _ μου'), english: "I'm going with my {}.", form: ONE, lesson: '**Με** is "with", and the person takes "the": **Πάω με τον φίλο μου**, **Πάω με τη φίλη μου**.\n\n"With me" is **μαζί μου**, and "with you" is **μαζί σου**: **Έρχεσαι μαζί μου;**, "Are you coming with me?"' },
  'live-with': { ...agreeing('Μένω με {τον} _ μου'), english: 'I live with my {}.', form: ONE, lesson: '**Μένω με** says who you live with: **Μένω με την οικογένειά μου**, **Μένω με τον αδελφό μου**.\n\nTo say you live alone, a man says **Μένω μόνος μου** and a woman **Μένω μόνη μου**.' },
  'miss': { ...agreeing('Μου λείπει {ο} _ μου'), english: 'I miss my {}.', lesson: '**Μου λείπει** is "I miss", word for word "is missing to me", so the person is the subject, as after **μου αρέσει**: **Μου λείπει ο αδελφός μου**.\n\nFor more than one, it is **μου λείπουν**: **Μου λείπουν οι φίλοι μου**. "I miss you" is **Μου λείπεις**.' },

  // Clothes.
  'take-this': { ...agreeing('Παίρνω {αυτόν} {τον} _'), form: ONE, point: 'el.demonstratives', also: [agreeing('Θα πάρω {αυτόν} {τον} _')] },
  'how-much-that': { ...agreeing('Πόσο κάνει {εκείνος} {ο} _;'), point: 'el.demonstratives', also: [agreeing('Πόσο κοστίζει {εκείνος} {ο} _;'), agreeing('Πόσο κάνει {αυτός} {ο} _;')] },
  'ill-take-it': { ...agreeing('{ο} _; {τον} παίρνω'), point: 'el.object_pronouns', also: [agreeing('{ο} _; Θα {τον} πάρω')] },
  'dont-have-it': { ...agreeing('{ο} _; Δεν {τον} έχω'), point: 'el.object_pronouns' },
  'favorite': { ...agreeing('{ο} _ είναι {ο} {αγαπημένος} μου'), lesson: 'The articles and **αγαπημένος** match the word\'s gender: **Ο καφές είναι ο αγαπημένος μου**, **Η σοκολάτα είναι η αγαπημένη μου**, **Το ψωμί είναι το αγαπημένο μου**.' },
  'too': { ...el('Είναι υπερβολικά _'), form: IT, skip: [...NO_DEGREE, ...OF_PEOPLE], lesson: '**Υπερβολικά** before a describing word means "too": **Είναι υπερβολικά ακριβό**. The describing word is neuter when you haven\'t said what "it" is, and matches the thing when you have: **Η φούστα είναι υπερβολικά μεγάλη**.\n\nIn conversation, people often just say **πολύ**, "very": **Είναι πολύ μεγάλο**.', also: [{ ...el('Είναι πολύ _'), note: 'In conversation' }] },

  // Weather.
  'its-today': { ...el('Σήμερα _'), point: 'el.kanei', names: [{ ...inside('κάνει κρύο'), english: 'cold' }, { ...inside('κάνει ζέστη'), english: 'hot' }, { ...inside('έχει ήλιο'), english: 'sunny' }, { ...inside('έχει αέρα'), english: 'windy' }, { ...inside('έχει συννεφιά'), english: 'cloudy' }], also: [el('_ σήμερα')] },
  'feel': { ...el('_'), english: "I'm {}.", point: 'el.kryono', names: BODY_VERBS },
  'not-feeling': { ...el('Δεν _'), point: 'el.kryono', names: BODY_VERBS },
  'so': { ...el('Είναι τόσο _!'), form: IT, skip: [...NO_DEGREE, ...OF_PEOPLE], lesson: '**Τόσο** before a describing word is "so": **Είναι τόσο όμορφο!** Of a man or a masculine word it is **όμορφος**, and of a woman or a feminine one **όμορφη**.\n\nFor the weather, it goes with the verb: **Κάνει τόσο κρύο!**, "It\'s so cold!"\n\n**Τι** does the same with no verb at all: **Τι ωραία!**, "How nice!"', also: [el('Τι _!')] },

  // A day in my life. Only a verb in -μαι goes in.
  'i-early': { ...el('_ νωρίς'), form: 'present · εγώ', only: REFLEXIVE, point: 'el.reflexive' },
  'do-you-early': { ...el('_ νωρίς;'), form: 'present · εσύ', only: REFLEXIVE, point: 'el.reflexive', also: [{ ...el('_ νωρίς;'), form: 'present · εσείς', note: 'More formal' }] },
  'every-day': { ...el('_ κάθε μέρα'), form: 'present · εγώ', withObject: el('Το _ κάθε μέρα'), lesson: '**Κάθε** is "every", and the word after it has no "the": **κάθε μέρα**, **κάθε πρωί**, **κάθε Δευτέρα**. It goes first or last: **Κάθε μέρα διαβάζω**, **Διαβάζω κάθε μέρα**.\n\nThe verb is in the present, since it is what you usually do.', also: [{ ...el('Κάθε μέρα _'), withObject: el('Κάθε μέρα το _') }] },
  'dont-have-to': { ...el('Δεν χρειάζεται _'), form: 'subjunctive · εσύ', withObject: el('Δεν χρειάζεται να το _'), lesson: '**Δεν χρειάζεται να** is "you don\'t have to", word for word "it isn\'t needed": **Δεν χρειάζεται να περιμένεις**. The verb after **να** says who.\n\n**Δεν πρέπει να** is stronger, and means "you must not": **Δεν πρέπει να καπνίζεις**.', also: [{ ...el('Δεν χρειάζεται _'), form: 'subjunctive · εσείς', withObject: el('Δεν χρειάζεται να το _'), note: 'More formal' }] },

  // Cooking. The commands are listed, because a note's forms have none, and "don't" is the form after να.
  'please-do': { ...el('_, παρακαλώ'), point: 'el.imperative', names: [{ ...el('περίμενε'), english: 'wait' }, { ...el('έλα'), english: 'come' }, { ...el('κάθισε'), english: 'sit down' }, { ...el('πρόσεχε'), english: 'be careful' }, { ...el('άκου'), english: 'listen' }, { ...el('κοίτα'), english: 'look' }] },
  'dont': { ...el('Μην _'), slot: ['action', 'task'], form: 'subjunctive · εσύ', point: 'el.imperative', withObject: el('Μην το _'), also: [{ ...el('Μην _'), form: 'subjunctive · εσείς', withObject: el('Μην το _'), note: 'More formal' }, { ...el('Μην _'), form: 'present · εσύ', withObject: el('Μην το _'), note: 'For a habit' }, { ...el('Να μην _'), withObject: el('Να μην το _') }] },
  'craving': { ...el('Έχω όρεξη για _'), nouns: ['mass'], form: ONE, lesson: '**Έχω όρεξη για** says what you feel like having, word for word "I have appetite for": **Έχω όρεξη για παγωτό**.\n\nFor something you feel like doing, use **να**: **Έχω όρεξη να βγω**, "I feel like going out". To say you don\'t, start with **Δεν**.' },
  'allergic': { ...many('Έχω αλλεργία {στους} _'), lesson: '**Έχω αλλεργία** is "I\'m allergic", word for word "I have allergy", and what you are allergic to follows **στους**, **στις** or **στα**: **Έχω αλλεργία στις γαρίδες**, **Έχω αλλεργία στα καρύδια**.\n\nFor something you don\'t count, it is **στον**, **στην** or **στο**: **Έχω αλλεργία στο γάλα**.' },

  // Getting around.
  'will-do': { ...el('_'), form: 'future · εγώ', point: 'el.tha', withObject: el('Θα το _') },
  'wont': { ...el('Δεν _'), form: 'future · εγώ', point: 'el.tha', later: true, withObject: el('Δεν θα το _') },
  'how-long': { ...agreeing('Πόση ώρα είναι μέχρι {τον} _;'), form: ONE, lesson: '**Πόση ώρα είναι;** asks how long it is, and **μέχρι** is "as far as": **Πόση ώρα είναι μέχρι το αεροδρόμιο;**\n\nThe answer is **Είναι μία ώρα**. To add how you are going, use **με**: **με το λεωφορείο**, or **με τα πόδια**, "on foot".' },
  'dont-forget': { ...agreeing('Μην ξεχάσεις {τον} _'), form: ONE, lesson: '**Μην ξεχάσεις** tells a friend not to forget something: **Μην ξεχάσεις το εισιτήριο**. To someone you call **εσείς**, say **Μην ξεχάσετε**.\n\nFor something to do, add **να**: **Μην ξεχάσεις να τηλεφωνήσεις**.', also: [{ ...agreeing('Μην ξεχάσετε {τον} _'), note: 'More formal' }, agreeing('Να μην ξεχάσεις {τον} _')] },
  'bus-goes-to': { ...agreeing('Αυτό το λεωφορείο πάει {στον} _;'), form: ONE, lesson: '**Αυτό το λεωφορείο πάει στο...;** checks where a bus is going: **Αυτό το λεωφορείο πάει στο λιμάνι;**\n\nOf a train say **αυτό το τρένο**, and of a ferry **αυτό το πλοίο**. For a city, it is **στην**: **Πάει στην Αθήνα;**' },

  // On vacation. The perfect comes whole from the note, with its έχω.
  'i-have': { ...el('_'), form: 'perfect · εγώ', point: 'el.perfect', withObject: el('Το _') },
  'ever': { ...el('_ ποτέ;'), form: 'perfect · εσύ', point: 'el.perfect', withObject: el('Το _ ποτέ;'), also: [{ ...el('_ ποτέ;'), form: 'perfect · εσείς', withObject: el('Το _ ποτέ;'), note: 'More formal' }] },
  'not-yet': { ...el('Δεν _ ακόμα'), form: 'perfect · εγώ', point: 'el.perfect', later: true, withObject: el('Δεν το _ ακόμα') },
  'most': { ...el('Είναι το πιο _'), form: IT, skip: [...NO_DEGREE, ...OF_PEOPLE], point: 'el.superlative' },
  'like-most': { ...agreeing('Πιο πολύ μου αρέσει {ο} _'), point: 'el.superlative', also: [agreeing('Μου αρέσει πιο πολύ {ο} _'), agreeing('Περισσότερο μου αρέσει {ο} _')] },
  'been-to': { ...agreeing('Έχεις πάει ποτέ {στον} _;'), form: ONE, nouns: ['name'], lesson: '**Έχεις πάει ποτέ;** asks whether someone has ever been to a place, with **πάω**, "to go": **Έχεις πάει ποτέ στην Κρήτη;**\n\n**Ποτέ** is "ever" in a question and "never" after **δεν**. To answer, say **Ναι, δύο φορές** or **Όχι, ποτέ**.', also: [{ ...agreeing('Έχετε πάει ποτέ {στον} _;'), note: 'More formal' }] },

  // Health.
  'hurts': { ...agreeing('Με πονάει {ο} _'), point: 'el.ponaei', also: [agreeing('Με πονάει {ο} _ μου')] },
  'hurt-many': { ...agreeing('Με πονάνε {οι} _'), form: 'nominative · plural', point: 'el.ponaei', also: [agreeing('Με πονάνε {οι} _ μου')] },
  // One action or ongoing: each after the same θα and να, with the words that decide it, so the card asks for the choice.
  'will-tomorrow': { ...el('_ αύριο'), form: 'future · εγώ', point: 'el.aspect', withObject: el('Θα το _ αύριο'), also: [{ ...el('Αύριο _'), withObject: el('Αύριο θα το _') }] },
  'will-be-all-day': { ...el('Θα _ όλη μέρα'), form: 'present · εγώ', point: 'el.aspect', withObject: el('Θα το _ όλη μέρα'), also: [{ ...el('Όλη μέρα θα _'), withObject: el('Όλη μέρα θα το _') }] },
  'want-to-today': { ...el('Θέλω _ σήμερα'), form: 'subjunctive · εγώ', point: 'el.aspect', withObject: el('Θέλω να το _ σήμερα'), also: [{ ...el('Σήμερα θέλω _'), withObject: el('Σήμερα θέλω να το _') }] },
  'want-to-every-day': { ...el('Θέλω να _ κάθε μέρα'), form: 'present · εγώ', point: 'el.aspect', withObject: el('Θέλω να το _ κάθε μέρα') },
  'since': { ...agreeing('Από {τον} _'), only: WEEKDAYS, lesson: '**Από** is "since" as well as "from". A day of the week takes its "the": **Από τη Δευτέρα**, **Από το Σάββατο**. **Χθες** has none: **Από χθες**.\n\nFor how long, say **εδώ και**: **εδώ και δύο μέρες**, "for two days".' },
  'should': { ...el('Θα έπρεπε _'), form: 'subjunctive · εσύ', withObject: el('Θα έπρεπε να το _'), lesson: '**Θα έπρεπε να** is "you should", softer than **πρέπει να**: **Θα έπρεπε να πας στον γιατρό**. It never changes, and the verb after **να** says who.\n\nPeople also say **Καλύτερα να**, "you\'d better": **Καλύτερα να ξαπλώσεις**.', also: [{ ...el('Θα έπρεπε _'), form: 'subjunctive · εσείς', withObject: el('Θα έπρεπε να το _'), note: 'More formal' }, { ...el('Καλύτερα _'), withObject: el('Καλύτερα να το _'), note: 'Like "you\'d better"' }] },

  // Animals and nature.
  'that-i-like': { ...agreeing('{ο} _ που μου αρέσει'), point: 'el.pou' },
  'afraid-of': { ...many('Φοβάμαι {τους} _'), slot: ['thing'], lesson: '**Φοβάμαι** is "I\'m afraid of", with no word for "of", and what you fear takes **τους**, **τις** or **τα**: **Φοβάμαι τις αράχνες**, **Φοβάμαι τα φίδια**.\n\nIt changes with who is speaking: **φοβάσαι**, **φοβάται**, **φοβόμαστε**. To calm someone, say **Μη φοβάσαι**, "Don\'t be afraid".' },
  'hate': { ...many('Μισώ {τους} _'), slot: ['food', 'thing'], lesson: '**Μισώ** is "I hate". A thing in general takes its "the": **Μισώ τα κουνούπια**, **Μισώ τις ελιές**.\n\nIt is a strong word. For something milder, say **Δεν μου αρέσουν**.' },

  // Feelings. About a man, whose describing word is the one on the card.
  'why-are-you': { ...el('Γιατί είναι _;'), english: 'Why is he {}?', skip: ['έτοιμος'], point: 'el.giati' },
  'because-must': { ...el('Θα μείνω επειδή πρέπει _'), form: 'subjunctive · εγώ', point: 'el.giati', withObject: el('Θα μείνω επειδή πρέπει να το _'), also: [{ ...el('Θα μείνω γιατί πρέπει _'), withObject: el('Θα μείνω γιατί πρέπει να το _') }, { ...el('Μένω επειδή πρέπει _'), withObject: el('Μένω επειδή πρέπει να το _') }, { ...el('Μένω γιατί πρέπει _'), withObject: el('Μένω γιατί πρέπει να το _') }] },
  'cant-go-because': { ...el('Δεν μπορώ να πάω γιατί πρέπει _'), form: 'subjunctive · εγώ', point: 'el.giati', withObject: el('Δεν μπορώ να πάω γιατί πρέπει να το _'), also: [{ ...el('Δεν μπορώ να πάω επειδή πρέπει _'), withObject: el('Δεν μπορώ να πάω επειδή πρέπει να το _') }] },
  'very': { ...el('Είναι πολύ _'), english: "He's very {}.", skip: [...NO_DEGREE, 'έτοιμος'], lesson: '**Πολύ** before a describing word is "very": **Είναι πολύ κουρασμένος**. Of a woman, the word ends in **-η**: **Είναι πολύ κουρασμένη**.\n\nOf yourself, say **είμαι**: **Είμαι πολύ χαρούμενος** or **χαρούμενη**. To ask how someone feels, say **Πώς νιώθεις;**' },
  'worried': { ...agreeing('Ανησυχώ για {τον} _ μου'), english: "I'm worried about my {}.", form: ONE, lesson: '**Ανησυχώ για** is "I\'m worried about", one verb with no word for "am": **Ανησυχώ για τη γιαγιά μου**.\n\nTo tell someone not to worry, say **Μην ανησυχείς**.' },
  'proud-of': { ...agreeing('Είναι περήφανος για {τον} _ του'), english: "He's proud of his {}.", form: ONE, lesson: '**Περήφανος για** is "proud of": **Είναι περήφανος για την κόρη του**. **Του** after the word is "his".\n\nFor a woman, it is **περήφανη**, and "her" is **της**: **Είναι περήφανη για την κόρη της**.' },

  // Describing people.
  'more': { ...el('Είναι πιο _ από μένα'), english: "He's {} than me.", skip: NO_DEGREE, point: 'el.comparative' },
  'like-more': { ...agreeing('Μου αρέσει πιο πολύ {ο} _ από τον καφέ'), nouns: ['mass'], skip: ['καφές'], point: 'el.comparative', also: [agreeing('Μου αρέσει περισσότερο {ο} _ από τον καφέ')] },
  'not-very': { ...el('Δεν είναι πολύ _'), form: IT, skip: [...NO_DEGREE, ...OF_PEOPLE], lesson: '**Δεν είναι πολύ** is a softer way to say something isn\'t: **Δεν είναι πολύ ακριβό**, "It\'s not very expensive". Of a person, the word matches: **Δεν είναι πολύ ψηλός**, "He\'s not very tall".\n\n**Καθόλου** is stronger, "not at all": **Δεν είναι καθόλου ακριβό**.' },
  'trust': { ...agreeing('Εμπιστεύομαι {τον} _ μου'), english: 'I trust my {}.', form: ONE, lesson: '**Εμπιστεύομαι** is "I trust", and the person takes "the": **Εμπιστεύομαι τη φίλη μου**.\n\n"I trust you" is **Σε εμπιστεύομαι**, with **σε** before the verb.' },

  // Telling a story. The imperfect: going on, or a habit.
  'was-doing': { ...el('_'), form: 'imperfect · εγώ', point: 'el.imperfect', withObject: el('Το _') },
  'used-to': { ...el('Παλιά _'), form: 'imperfect · εγώ', point: 'el.imperfect', withObject: el('Παλιά το _'), also: [{ ...el('_'), withObject: el('Το _') }] },
  'he-used-to': { ...el('Παλιά _'), form: 'imperfect · αυτός', point: 'el.imperfect', withObject: el('Παλιά το _'), also: [{ ...el('_'), withObject: el('Το _') }] },
  'while-i': { ...el('Κάποιος τηλεφώνησε ενώ _'), form: 'imperfect · εγώ', point: 'el.imperfect', withObject: el('Κάποιος τηλεφώνησε ενώ το _') },
  'i-had': { ...el('_'), form: 'pluperfect · εγώ', point: 'el.pluperfect', withObject: el('Το _') },
  'just': { ...el('Μόλις _'), form: 'past · εγώ', withObject: el('Μόλις το _'), lesson: '**Μόλις** before the simple past is "just": **Μόλις έφτασα**, "I\'ve just arrived". English says it with "have", and Greek with the simple past.\n\nWith two halves, it is "as soon as": **Μόλις έφτασα, τηλεφώνησα**.' },
  'forgot-to': { ...el('Ξέχασα _'), form: 'subjunctive · εγώ', withObject: el('Ξέχασα να το _'), lesson: '**Ξέχασα** is "I forgot", from **ξεχνάω**, and what you were going to do follows **να**: **Ξέχασα να τηλεφωνήσω**.\n\nFor a thing, no **να** is needed: **Ξέχασα τα κλειδιά**.' },

  // Celebrations.
  'want-you-to': { ...el('Θέλω _'), form: 'subjunctive · εσύ', point: 'el.allos_na', withObject: el('Θέλω να το _'), also: [{ ...el('Θέλω _'), form: 'subjunctive · εσείς', withObject: el('Θέλω να το _'), note: 'More formal' }] },
  'want-him-to': { ...el('Θέλω _'), form: 'subjunctive · αυτός', point: 'el.allos_na', withObject: el('Θέλω να το _') },
  'hope-you': { ...el('Ελπίζω _'), form: 'subjunctive · εσύ', point: 'el.allos_na', withObject: el('Ελπίζω να το _'), also: [{ ...el('Ελπίζω _'), form: 'subjunctive · εσείς', withObject: el('Ελπίζω να το _'), note: 'More formal' }] },
  'wish-you': { ...el('Σου εύχομαι _'), nouns: ['mass'], form: ONE, lesson: '**Σου εύχομαι** wishes someone something, with no "the": **Σου εύχομαι υγεία**, **Σου εύχομαι καλή τύχη**.\n\nTo several people, or politely, say **Σας εύχομαι**.', also: [{ ...el('Σας εύχομαι _'), note: 'More formal' }] },

  // Plans and wishes.
  'would': { ...el('Θα _'), form: 'imperfect · εγώ', point: 'el.tha_imperfect', withObject: el('Θα το _') },
  'id-like-to': { ...el('Θα ήθελα _'), form: 'subjunctive · εγώ', point: 'el.tha_imperfect', withObject: el('Θα ήθελα να το _') },
  'if-tell': { ...el('Αν _, θα σου πω'), form: 'subjunctive · εγώ', point: 'el.an', withObject: el('Αν το _, θα σου πω'), also: [{ ...el('Αν _, θα σας πω'), withObject: el('Αν το _, θα σας πω'), note: 'More formal' }] },
  'if-understand': { ...el('Αν _, θα καταλάβεις'), form: 'subjunctive · εσύ', point: 'el.an', withObject: el('Αν το _, θα καταλάβεις'), also: [{ ...el('Αν _, θα καταλάβετε'), form: 'subjunctive · εσείς', withObject: el('Αν το _, θα καταλάβετε'), note: 'More formal' }] },
  'if-time': { ...el('Αν έχεις χρόνο, μπορούμε _'), form: 'subjunctive · εμείς', point: 'el.an', withObject: el('Αν έχεις χρόνο, μπορούμε να το _'), also: [{ ...el('Αν έχετε χρόνο, μπορούμε _'), withObject: el('Αν έχετε χρόνο, μπορούμε να το _'), note: 'More formal' }] },
  'planning': { ...el('Σκοπεύω _'), form: 'subjunctive · εγώ', withObject: el('Σκοπεύω να το _'), lesson: '**Σκοπεύω να** is "I\'m planning to": **Σκοπεύω να ταξιδέψω**. The verb after **να** is the one for a single action.\n\n**Λέω να** is lighter, "I\'m thinking of": **Λέω να μείνω σπίτι απόψε**.', also: [{ ...el('Λέω _'), withObject: el('Λέω να το _'), note: 'For a plan that isn\'t settled' }] },

  // Learning Greek.
  'could-you': { ...el('Μπορείτε _;'), form: 'subjunctive · εσείς', skip: [...NOT_ASKED, 'μετακομίζω'], withObject: el('Μπορείτε να το _;'), lesson: '**Μπορείτε να...;** politely asks someone to do something: **Μπορείτε να επαναλάβετε;** Both verbs say "you" with **-τε**.\n\nTo a friend, both change: **Μπορείς να επαναλάβεις;** Politer still is **Θα μπορούσατε να...;**', also: [{ ...el('Θα μπορούσατε _;'), withObject: el('Θα μπορούσατε να το _;'), note: 'More polite' }, { ...el('Μπορείς _;'), form: 'subjunctive · εσύ', withObject: el('Μπορείς να το _;'), note: 'To a friend' }, { ...el('Θα μπορούσες _;'), form: 'subjunctive · εσύ', withObject: el('Θα μπορούσες να το _;'), note: 'To a friend' }] },
  'know-how': { ...el('Ξέρω να _'), form: 'present · εγώ', skip: NOT_ASKED, withObject: el('Ξέρω να το _'), lesson: '**Ξέρω να** is "I know how to", with no word for "how": **Ξέρω να μαγειρεύω**. The verb after it is in the present, since it is something you can always do.\n\n**Μπορώ να** says that you are able to, or allowed to, this time: **Μπορώ να μαγειρέψω απόψε**.' },
  'what-means': { ...el('Τι σημαίνει «_»;'), lesson: '**Τι σημαίνει;** asks what a word means: **Τι σημαίνει «παρέα»;**\n\nTo ask how to say something, use **Πώς λέγεται;**: **Πώς λέγεται αυτό στα ελληνικά;**' },
};
