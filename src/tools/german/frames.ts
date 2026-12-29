import type { FramePattern } from '../frames';

/*
 * German's frames (src/tools/frames.ts), in Germany's everyday German, by the unit of the course that teaches them
 * (src/tools/courses/german.ts). After a helper (a modal or a short phrase) the slot takes the verb as its headword, which is its
 * infinitive, so nothing is conjugated. A grammar point's own sentences (`point`, grammarCards.ts) may ask for a form of the word
 * (`form`), read from the note's Forms field as Forms practice reads it. The article follows the word (`genders`) and its case, and
 * a noun is asked in its case too, since a few change with it (den Studenten) and every plural does in the dative.
 *
 * A pattern is written with one gap, where the verb's first word goes. Its other parts (stehe auf, ziehe mich an), zu and a reflexive's
 * pronoun are put where German has them by wordOrder.ts.
 *
 * In `also`, a sentence with Sie has `impersonal: 'se'`, so a reflexive keeps its sich (Sie sollten sich ausruhen), and one with du beside a
 * frame with man has it undefined, so it takes dich (Hier kannst du dich ausruhen).
 *
 * Hand-written, and not checked against a live source: a native speaker's look is worth more than the tests here.
 */

type Agreeing = Pick<FramePattern, 'text' | 'genders' | 'commonNouns' | 'form'>;

/** A sentence whose words agree with a masculine, a feminine or a neuter noun, listed by its masculine, with the noun as it is listed (der Kaffee). Never before a name (der Berlin). */
const agreeing = (m: string, f: string, n: string): Agreeing => ({ text: m, commonNouns: true, genders: { m: { text: m }, f: { text: f }, n: { text: n } } });
/** The same with the noun in the accusative (den Studenten) and in the dative (dem Studenten). */
const accusative = (m: string, f: string, n: string): Agreeing => ({ ...agreeing(m, f, n), form: 'accusative · singular' });
const dative = (m: string, f: string, n: string): Agreeing => ({ ...agreeing(m, f, n), form: 'dative · singular' });

/** More than one of a noun, in a case. */
const many = (text: string, of: 'nominative' | 'dative' | 'accusative'): Pick<FramePattern, 'text' | 'commonNouns' | 'form' | 'inflect'> => ({ text, commonNouns: true, form: `${of} · plural`, inflect: 'plural' });

/** German verbs whose perfect takes sein (ich bin gegangen), so "Ich habe ___" doesn't fit them. */
const SEIN_VERBS = [
  'gehen', 'kommen', 'fahren', 'fliegen', 'laufen', 'rennen', 'reisen', 'bleiben', 'sein', 'werden', 'fallen', 'sterben', 'wachsen', 'passieren', 'geschehen', 'landen', 'aufstehen', 'einschlafen',
  'aufwachen', 'ankommen', 'umziehen', 'verschwinden', 'steigen', 'springen', 'schwimmen', 'folgen', 'begegnen', 'gelingen', 'verblassen', 'ausgehen', 'spazieren gehen', 'zurückkommen', 'mitkommen',
  'einsteigen', 'aussteigen', 'umsteigen', 'abbiegen', 'abfahren', 'losgehen', 'losfahren', 'hinfallen', 'weglaufen', 'ins Bett gehen', 'nach Hause gehen',
  'wandern', 'klettern', 'joggen', 'spazieren', 'weggehen', 'hingehen', 'reingehen', 'rausgehen', 'zurückgehen', 'schlafen gehen', 'einkaufen gehen', 'essen gehen', 'reinkommen', 'vorbeikommen', 'heimkommen', 'entkommen',
  'wegfahren', 'zurückfahren', 'weiterfahren', 'Auto fahren', 'Fahrrad fahren', 'Rad fahren', 'Ski fahren', 'abreisen', 'verreisen', 'einziehen', 'auswandern', 'aufwachsen', 'auftauchen', 'erscheinen', 'entstehen',
  'stürzen', 'abstürzen', 'ausrutschen', 'stolpern', 'ertrinken', 'platzen', 'explodieren', 'fliehen', 'scheitern',
];

const WEEKDAYS = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonnabend', 'Sonntag'];

/** Verbs of a day whose first part comes off, which "early" goes with. */
const SPLIT = ['aufstehen', 'aufwachen', 'ausgehen', 'zurückkommen', 'einkaufen', 'anfangen', 'einschlafen', 'ankommen', 'losgehen', 'losfahren', 'abfahren'];

/** Verbs of a day said with mich and dich. */
const REFLEXIVE = ['sich waschen', 'sich anziehen', 'sich beeilen', 'sich ausruhen', 'sich hinlegen', 'sich duschen', 'sich rasieren', 'sich umziehen', 'sich schminken'];

/** Words that already say "very", so there is no more or less of them. */
const NO_DEGREE = ['ausgezeichnet', 'perfekt', 'furchtbar', 'schrecklich', 'wunderbar', 'fantastisch', 'toll'];

/** Countries said with an article, which "aus _" and "in _" would need too (aus der Schweiz). */
const WITH_ARTICLE = ['Schweiz', 'Türkei', 'USA', 'Niederlande', 'Ukraine', 'Slowakei', 'Vereinigten Staaten', 'Vereinigte Staaten', 'Mongolei', 'Philippinen'].flatMap((c) => [c, `die ${c}`]);

/** Places you are auf, an or am, never in, and those whose in says something else. */
const NOT_IN = ['Markt', 'Platz', 'Straße', 'Insel', 'Strand', 'Berg', 'Meer', 'See', 'Haltestelle', 'Bushaltestelle', 'Gleis', 'Bahnsteig', 'Eingang', 'Ausgang', 'Boden', 'Balkon', 'Weg', 'Feld', 'Ecke', 'Toilette', 'Parkplatz', 'Bauernhof', 'Welt'];

/** The places you go in (in die Stadt, in die Küche), an or auf, rather than zu. */
const NOT_ZU = ['Stadt', 'Welt', 'Boden', 'Ecke', 'Weg', 'Zimmer', 'Wohnzimmer', 'Schlafzimmer', 'Bad', 'Küche', 'Garten', 'Balkon', 'Keller', 'Meer'];

/** Where in isn't the word for having a job there (bei der Post, am Bahnhof). */
const NOT_AT_WORK_IN = [...NOT_IN, 'Post', 'Bahnhof', 'Flughafen'];

/** An illness has no "any" in English ("I don't have any fever"). */
const ILLNESS = ['Fieber', 'Husten', 'Grippe', 'Schnupfen'];

/** Meals, which mögen takes with an article if at all. */
const MEALS = ['Frühstück', 'Mittagessen', 'Abendessen'];

/** Verbs whose English is also a favor someone does ("to wash", "to change"), where the German is only done for yourself. */
const FOR_YOURSELF = ['sich waschen', 'umsteigen'];

/** Describing words for people, which don't go with das or es. */
const OF_PEOPLE = ['jung', 'schüchtern', 'verheiratet', 'allein', 'reich', 'schlank', 'dick', 'gut aussehend', 'blond'];

// The lists from here to the frames are for the other ways to say one (`also`), where a way doesn't fit every word the frame takes.

/** Things whose look or sound pleases you or doesn't, which gefallen is for. Of food it would be about how it looks. */
const LOOKED_AT = ['Hemd', 'T-Shirt', 'Pullover', 'Hose', 'Kleid', 'Rock', 'Jacke', 'Mantel', 'Mütze', 'Farbe', 'Film', 'Lied', 'Musik', 'Spiel', 'Foto', 'Bild', 'Buch', 'Geschichte', 'Auto', 'Lampe', 'Sofa', 'Tisch', 'Stuhl', 'Idee', 'Wetter'];

/** Places you go in for a while (ins Kino), which take zum too, for getting as far as there. */
const GO_IN = ['Kino', 'Theater', 'Oper', 'Museum', 'Restaurant', 'Café', 'Bar', 'Kneipe', 'Hotel', 'Schwimmbad', 'Fitnessstudio', 'Einkaufszentrum', 'Supermarkt', 'Bibliothek', 'Kirche', 'Park', 'Zoo', 'Wald'];

/** People whose home you live in (bei meiner Mutter). */
const OWN_HOME = ['Mutter', 'Vater', 'Mama', 'Papa', 'Oma', 'Opa', 'Großmutter', 'Großvater', 'Tante', 'Onkel'];

/** The weather is es, never das. */
const OF_WEATHER = ['sonnig', 'windig', 'bewölkt', 'wolkig', 'neblig', 'regnerisch', 'stürmisch', 'schwül'];

/** Parts of the body whose ache is a word made with -schmerzen as they are (Kopfschmerzen). */
const ACHES = ['Kopf', 'Bauch', 'Rücken', 'Hals', 'Zahn'];

/** What you say you know how to do with können alone. */
const SKILLS = ['schwimmen', 'kochen', 'backen', 'tanzen', 'singen', 'malen', 'zeichnen', 'nähen', 'stricken', 'lesen', 'schreiben', 'reiten', 'surfen', 'segeln', 'tauchen', 'klettern', 'Auto fahren', 'Fahrrad fahren', 'Rad fahren', 'Ski fahren', 'Gitarre spielen', 'Klavier spielen', 'Schach spielen'];

export const GERMAN_FRAMES: Readonly<Record<string, FramePattern>> = {
  // Hello.
  'my-name-is': {
    text: 'Ich heiße _',
    lesson: "Use **ich heiße** to say your name.\n\n> **Ich heiße** Anna. = My name is Anna.\n\n**Mein Name ist** means the same, and is a little more formal.\n\n> **Mein Name ist** Anna. = My name is Anna.\n\nTo ask someone your own age, use **du**. To be polite, use **Sie**.\n\n> Wie **heißt du**? = What's your name?\n> Wie **heißen Sie**? = What's your name?\n\nThe names here are examples. Say your own too.",
    names: [{ text: 'Anna' }, { text: 'Lukas' }, { text: 'Lena' }, { text: 'Jonas' }, { text: 'Marie' }],
    also: [{ text: 'Mein Name ist _', note: 'More formal' }],
  },
  'im-from': { text: 'Ich komme aus _', skip: WITH_ARTICLE, lesson: 'Use **ich komme aus** to say where you\'re from. Most countries go right after it, with no word for "the".\n\n> **Ich komme aus** Kanada. = I\'m from Canada.\n\nA few countries need a word for "the".\n\n> Ich komme aus **der** Schweiz. = I\'m from Switzerland.\n> Ich komme aus **den** USA. = I\'m from the USA.\n\nTo ask, start with **woher** (from where).\n\n> **Woher** kommst du? = Where are you from?', also: [{ text: 'Ich bin aus _' }] },
  'are-you': { text: 'Bist du aus _?', english: 'Are you from {}?', slot: ['place'], skip: WITH_ARTICLE, point: 'de.sein', also: [{ text: 'Kommst du aus _?' }, { text: 'Sind Sie aus _?', note: 'More formal' }, { text: 'Kommen Sie aus _?', note: 'More formal' }] },
  // The same for a man and a woman, so the sentence is right whoever says it.
  'i-am-a': { text: 'Ich bin auch _', english: "I'm {} too.", slot: ['feeling'], point: 'de.sein', names: [{ text: 'müde', english: 'tired' }, { text: 'krank', english: 'sick' }, { text: 'allein', english: 'alone' }, { text: 'verheiratet', english: 'married' }] },
  // English has two presents for German's one, so both are asked.
  'i-am-doing': { text: 'Ich _', form: 'present · ich', point: 'de.present', withObject: { text: 'Ich _ es' }, also: [{ text: 'Ich _ gerade', skip: ['hoffen'], withObject: { text: 'Ich _ es gerade' } }] },
  'also': { text: 'Ich _ auch', form: 'present · ich', point: 'de.present', withObject: { text: 'Ich _ es auch' } },
  'do-you-often': { text: '_ du oft?', form: 'present · du', point: 'de.present', withObject: { text: '_ du es oft?' }, also: [{ text: '_ Sie oft?', form: 'present · sie', withObject: { text: '_ Sie es oft?' }, note: 'More formal' }] },
  // The English says who you're speaking to, which is what picks Sie or du. Sie takes the same form as "they".
  'do-you-stranger': { text: 'Entschuldigung, _ Sie hier?', english: 'Excuse me, do you {} here?', form: 'present · sie', skip: ['reisen', 'fahren'], point: 'de.du_sie' },
  'do-you-friend': { text: 'Hallo, _ du hier?', english: 'Hi, do you {} here?', form: 'present · du', skip: ['reisen', 'fahren'], point: 'de.du_sie' },

  // Family.
  'this-is': { ...agreeing('Das ist der _', 'Das ist die _', 'Das ist das _'), point: 'de.articles' },
  'is-this': { ...agreeing('Ist das ein _?', 'Ist das eine _?', 'Ist das ein _?'), english: 'Is this a {}?', skip: ['Welt', 'Himmel', 'Sonne'], point: 'de.articles' },
  'this-is-my': { ...agreeing('Das ist mein _', 'Das ist meine _', 'Das ist mein _'), point: 'de.possessive' },
  'this-is-your': { ...agreeing('Ist das dein _?', 'Ist das deine _?', 'Ist das dein _?'), english: 'Is this your {}?', kind: 'question', point: 'de.possessive', also: [{ ...agreeing('Ist das Ihr _?', 'Ist das Ihre _?', 'Ist das Ihr _?'), note: 'More formal' }] },
  'this-is-our': { ...agreeing('Das ist unser _', 'Das ist unsere _', 'Das ist unser _'), point: 'de.possessive' },
  'i-have-a': { ...accusative('Ich habe einen _', 'Ich habe eine _', 'Ich habe ein _'), point: 'de.haben' },
  'do-you-have': { ...accusative('Hast du einen _?', 'Hast du eine _?', 'Hast du ein _?'), english: 'Do you have a {}?', slot: ['thing'], point: 'de.haben', also: [{ ...accusative('Haben Sie einen _?', 'Haben Sie eine _?', 'Haben Sie ein _?'), note: 'More formal' }] },

  // At a café.
  'a-please': { ...accusative('Einen _, bitte', 'Eine _, bitte', 'Ein _, bitte'), point: 'de.accusative' },
  'want-thing': { ...accusative('Möchtest du den _?', 'Möchtest du die _?', 'Möchtest du das _?'), slot: ['thing', 'food'], point: 'de.accusative', also: [{ ...accusative('Willst du den _?', 'Willst du die _?', 'Willst du das _?'), note: 'More direct' }, { ...accusative('Möchten Sie den _?', 'Möchten Sie die _?', 'Möchten Sie das _?'), note: 'More formal' }] },
  // A thing there is no counting of has no article (Ich mag Kaffee), and one there is goes in the plural.
  'like': { text: 'Ich mag _', nouns: ['mass'], skip: MEALS, point: 'de.moegen' },
  'like-many': { ...many('Ich mag _ sehr', 'accusative'), point: 'de.moegen' },
  'not-want-to': { text: 'Ich möchte nicht _', point: 'de.nicht', withObject: { text: 'Ich möchte es nicht _' }, also: [{ text: 'Ich will nicht _', withObject: { text: 'Ich will es nicht _' }, note: 'More direct' }] },
  'dont-like': { ...accusative('Ich mag den _ nicht', 'Ich mag die _ nicht', 'Ich mag das _ nicht'), english: "I don't like the {}.", slot: ['food', 'thing'], skip: ['Frieden', 'Erkältung'], point: 'de.nicht', also: [{ ...agreeing('Der _ gefällt mir nicht', 'Die _ gefällt mir nicht', 'Das _ gefällt mir nicht'), form: null, only: LOOKED_AT }] },
  'its-not-the': { ...agreeing('Das ist nicht der _', 'Das ist nicht die _', 'Das ist nicht das _'), point: 'de.nicht', also: [agreeing('Es ist nicht der _', 'Es ist nicht die _', 'Es ist nicht das _')] },
  'can-i-have': { ...accusative('Kann ich den _ haben?', 'Kann ich die _ haben?', 'Kann ich das _ haben?'), lesson: 'Use **kann ich ... haben?** to ask politely for something. **Haben** goes at the end.\n\n> **Kann ich** die Karte **haben**? = Can I have the menu?\n\nTo order something, use **einen**, **eine** or **ein** in place of "the".\n\n> Kann ich **einen** Kaffee haben? = Can I have a coffee?\n\nYou can also start with **ich hätte gern**.\n\n> **Ich hätte gern** einen Kaffee. = I\'d like a coffee.', also: [{ ...accusative('Ich hätte gern den _', 'Ich hätte gern die _', 'Ich hätte gern das _'), note: 'More polite' }, accusative('Darf ich den _ haben?', 'Darf ich die _ haben?', 'Darf ich das _ haben?')] },
  'want-to': { text: 'Ich möchte _', lesson: "Use **ich möchte** to say what you'd like to do. The other verb goes at the end, in its basic form, the infinitive.\n\n> **Ich möchte** Deutsch **lernen**. = I'd like to learn German.\n\n**Ich will** (I want) means the same, but it's less polite.\n\n> **Ich will** essen. = I want to eat.", withObject: { text: 'Ich möchte es _' }, also: [{ text: 'Ich will _', withObject: { text: 'Ich will es _' }, note: 'More direct' }] },
  'can': { text: 'Ich kann _', lesson: '**Ich kann** means "I can". The other verb goes at the end, in its basic form, the infinitive.\n\n> Ich **kann** dir **helfen**. = I can help you.\n\nTo talk about someone else, change **kann**.\n\n> **Kannst** du kommen? = Can you come?\n> Sie **kann** kommen. = She can come.\n> Wir **können** kommen. = We can come.', withObject: { text: 'Ich kann es _' } },

  // Food shopping.
  'two-of': { ...many('Zwei _, bitte', 'accusative'), point: 'de.plural' },
  'five-of': { ...many('Fünf _, bitte', 'accusative'), point: 'de.plural' },
  'these-are': { ...many('Das sind _', 'nominative'), point: 'de.plural' },
  'i-have-no': { ...accusative('Ich habe keinen _', 'Ich habe keine _', 'Ich habe kein _'), skip: ILLNESS, point: 'de.kein' },
  'dont-have': { ...accusative('Wir haben keinen _', 'Wir haben keine _', 'Wir haben kein _'), point: 'de.kein' },
  'there-is-a': { ...accusative('Es gibt hier einen _', 'Es gibt hier eine _', 'Es gibt hier ein _'), point: 'de.es_gibt', also: [accusative('Hier gibt es einen _', 'Hier gibt es eine _', 'Hier gibt es ein _')] },
  'there-is-no': { ...accusative('Es gibt keinen _', 'Es gibt keine _', 'Es gibt kein _'), point: 'de.es_gibt' },
  'how-much': { ...agreeing('Wie viel kostet der _?', 'Wie viel kostet die _?', 'Wie viel kostet das _?'), lesson: '**Wie viel kostet...?** asks the price of something.\n\n> **Wie viel kostet** der Käse? = How much is the cheese?\n> **Wie viel kostet** die Milch? = How much is the milk?\n\nFor more than one thing, use **kosten**.\n\n> Wie viel **kosten** die Eier? = How much are the eggs?\n\nYou can also say **was** (what) in place of **wie viel**.\n\n> **Was** kostet der Käse? = How much is the cheese?', also: [agreeing('Was kostet der _?', 'Was kostet die _?', 'Was kostet das _?')] },
  'need': { ...accusative('Ich brauche den _', 'Ich brauche die _', 'Ich brauche das _'), lesson: '**Ich brauche** means "I need". What you need goes right after it, in the accusative, so **der** becomes **den**.\n\n> **Ich brauche** die Rechnung. = I need the bill.\n> **Ich brauche den** Schlüssel. = I need the key.\n\nIt\'s only for things and people. For something you need to do, use **ich muss**.\n\n> **Ich muss** bezahlen. = I need to pay.' },

  // At home.
  'its-in': { ...dative('Es ist im _', 'Es ist in der _', 'Es ist im _'), skip: NOT_IN, point: 'de.place' },
  'on-the-table': { ...agreeing('Der _ ist auf dem Tisch', 'Die _ ist auf dem Tisch', 'Das _ ist auf dem Tisch'), point: 'de.place' },
  'under-the-table': { ...agreeing('Der _ ist unter dem Tisch', 'Die _ ist unter dem Tisch', 'Das _ ist unter dem Tisch'), point: 'de.place' },
  'the-is-new': { ...agreeing('Der _ ist neu', 'Die _ ist neu', 'Das _ ist neu'), point: 'de.adjectives' },
  'have-a-new': { ...accusative('Ich habe einen neuen _', 'Ich habe eine neue _', 'Ich habe ein neues _'), point: 'de.adjectives' },

  // Days and time.
  'i-have': { text: 'Ich habe _', form: 'perfect · participle', skip: SEIN_VERBS, point: 'de.perfect', withObject: { text: 'Ich habe es _' } },
  'have-done': { text: 'Ich habe schon _', form: 'perfect · participle', skip: SEIN_VERBS, point: 'de.perfect', withObject: { text: 'Ich habe es schon _' } },
  'didnt-yesterday': { text: 'Ich habe gestern nicht _', form: 'perfect · participle', skip: SEIN_VERBS, point: 'de.perfect', withObject: { text: 'Ich habe es gestern nicht _' }, also: [{ text: 'Gestern habe ich nicht _', skip: SEIN_VERBS, withObject: { text: 'Gestern habe ich es nicht _' } }] },
  'last': { ...accusative('Letzten _', 'Letzte _', 'Letztes _'), commonNouns: undefined, skip: ['Abend', 'Morgen', 'Nachmittag', 'Tag', 'Stunde', 'Minute'], lesson: '**Letzte** means "last", and goes before the noun. Its ending changes with the gender of the noun. There\'s no word for "on" or "in".\n\n> **letzten** Montag = last Monday\n> **letzte** Woche = last week\n> **letztes** Jahr = last year\n\nIf you start a sentence with it, the verb comes next.\n\n> Letzte Woche **habe** ich gearbeitet. = I worked last week.\n\nFor last night, use **gestern Abend**.\n\n> **gestern Abend** = last night, in the evening' },
  'see-you': { text: 'Bis _', only: WEEKDAYS, lesson: '**Bis** means "until". With a day or a time, it says goodbye until you meet again. There\'s no word for "on".\n\n> **Bis** Montag! = See you on Monday!\n> **Bis** morgen! = See you tomorrow!\n\nIf you don\'t know when, use **bis bald**.\n\n> **Bis bald**! = See you soon!' },

  // Around town.
  'go-to': { ...dative('Ich möchte zum _', 'Ich möchte zur _', 'Ich möchte zum _'), skip: NOT_ZU, point: 'de.zum_zur', also: [{ ...dative('Ich möchte zum _ gehen', 'Ich möchte zur _ gehen', 'Ich möchte zum _ gehen'), skip: ['Flughafen', 'Insel'] }, { ...accusative('Ich möchte in den _', 'Ich möchte in die _', 'Ich möchte ins _'), only: GO_IN, note: 'To go in and stay a while' }, { ...dative('Ich will zum _', 'Ich will zur _', 'Ich will zum _'), note: 'More direct' }] },
  'drive-to': { ...dative('Ich fahre zum _', 'Ich fahre zur _', 'Ich fahre zum _'), skip: NOT_ZU, point: 'de.zum_zur', also: [dative('Ich fahre gerade zum _', 'Ich fahre gerade zur _', 'Ich fahre gerade zum _'), { ...accusative('Ich fahre in den _', 'Ich fahre in die _', 'Ich fahre ins _'), only: GO_IN, note: 'To go in and stay a while' }] },
  'where-is': { ...agreeing('Wo ist der _?', 'Wo ist die _?', 'Wo ist das _?'), lesson: '**Wo ist...?** asks where something is.\n\n> **Wo ist** der Bahnhof? = Where is the train station?\n> **Wo ist** die Post? = Where is the post office?\n\nFor more than one thing, use **sind**.\n\n> Wo **sind** die Schlüssel? = Where are the keys?\n\nIf you ask a stranger, start politely.\n\n> **Entschuldigung**, wo ist der Bahnhof? = Excuse me, where is the train station?' },
  'get-to': { ...dative('Wie komme ich zum _?', 'Wie komme ich zur _?', 'Wie komme ich zum _?'), skip: NOT_ZU, lesson: 'Use **wie komme ich zu...?** to ask the way. **Zu** joins with the word for "the".\n\n> Wie komme ich **zum** Bahnhof? = How do I get to the train station? (masculine)\n> Wie komme ich **zum** Museum? = How do I get to the museum? (neuter)\n> Wie komme ich **zur** Post? = How do I get to the post office? (feminine)\n\nTo a city, use **nach**.\n\n> Wie komme ich **nach** Köln? = How do I get to Cologne?' },

  // Work.
  'right-now': { text: 'Ich _ gerade', form: 'present · ich', point: 'de.gerade', withObject: { text: 'Ich _ es gerade' } },
  'not-right-now': { text: 'Ich _ gerade nicht', form: 'present · ich', point: 'de.gerade', later: true, withObject: { text: 'Ich _ es gerade nicht' } },
  'need-to': { text: 'Ich muss _', lesson: '**Ich muss** means "I have to" or "I need to". The other verb goes at the end, in its basic form, the infinitive.\n\n> Ich **muss** heute **arbeiten**. = I have to work today.\n\nTo talk about someone else, change **muss**.\n\n> Du **musst** gehen. = You have to go.\n> Sie **muss** gehen. = She has to go.\n> Wir **müssen** gehen. = We have to go.', withObject: { text: 'Ich muss es _' } },
  'work-at': { ...dative('Ich arbeite in einem _', 'Ich arbeite in einer _', 'Ich arbeite in einem _'), skip: NOT_AT_WORK_IN, lesson: '**Ich arbeite in** says where you work. "A" is in the dative.\n\n> Ich arbeite in **einem** Büro. = I work in an office.\n> Ich arbeite in **einer** Schule. = I work at a school.\n\nWith the name of a company, use **bei**.\n\n> Ich arbeite **bei** Siemens. = I work at Siemens.\n\nTo say what your job is, leave out the word for "a".\n\n> **Ich bin** Lehrer. = I\'m a teacher. (a man speaking)' },

  // Free time.
  'like-to': { text: 'Ich _ gern', form: 'present · ich', point: 'de.gern', withObject: { text: 'Ich _ es gern' } },
  'think-its': { ...agreeing('Ich glaube, dass das der _ ist', 'Ich glaube, dass das die _ ist', 'Ich glaube, dass das das _ ist'), point: 'de.dass', also: [agreeing('Ich glaube, das ist der _', 'Ich glaube, das ist die _', 'Ich glaube, das ist das _'), agreeing('Ich glaube, es ist der _', 'Ich glaube, es ist die _', 'Ich glaube, es ist das _')] },
  // The first clause is fixed; what is practiced is the verb going to the end after dass and weil, the modal last of all.
  'think-must': { text: 'Ich glaube, dass ich _ muss', point: 'de.dass', withObject: { text: 'Ich glaube, dass ich es _ muss' }, also: [{ text: 'Ich glaube, ich muss _', withObject: { text: 'Ich glaube, ich muss es _' } }] },
  'shall-we': { text: 'Wollen wir _?', lesson: 'Use **wollen wir...?** to suggest doing something together. The other verb goes at the end, in its basic form, the infinitive.\n\n> **Wollen wir tanzen**? = Shall we dance?\n\nTo say "let\'s", put the verb first, or use **lass uns**.\n\n> **Tanzen wir**! = Let\'s dance!\n> **Lass uns** tanzen! = Let\'s dance!', withObject: { text: 'Wollen wir es _?' }, also: [{ text: 'Sollen wir _?', withObject: { text: 'Sollen wir es _?' } }] },

  // Friends.
  'helping': { ...dative('Ich helfe meinem _', 'Ich helfe meiner _', 'Ich helfe meinem _'), english: "I'm helping my {}.", point: 'de.dative', also: [dative('Ich helfe gerade meinem _', 'Ich helfe gerade meiner _', 'Ich helfe gerade meinem _')] },
  'go-with': { ...dative('Ich gehe mit meinem _', 'Ich gehe mit meiner _', 'Ich gehe mit meinem _'), english: "I'm going with my {}.", point: 'de.dative' },
  'visit': { ...accusative('Ich besuche meinen _', 'Ich besuche meine _', 'Ich besuche mein _'), english: "I'm visiting my {}.", lesson: '**Ich besuche** means "I\'m visiting" a person. The noun is in the accusative, so **mein** becomes **meinen** with a masculine noun.\n\n> Ich besuche **meinen** Bruder. = I\'m visiting my brother.\n> Ich besuche **meine** Oma. = I\'m visiting my grandma.\n\nIf you\'re already there, you can use **zu Besuch**.\n\n> Ich bin bei meiner Oma **zu Besuch**. = I\'m on a visit to my grandma.', also: [accusative('Ich besuche gerade meinen _', 'Ich besuche gerade meine _', 'Ich besuche gerade mein _')] },
  'miss': { ...accusative('Ich vermisse meinen _', 'Ich vermisse meine _', 'Ich vermisse mein _'), english: 'I miss my {}.', lesson: '**Ich vermisse** means "I miss" a person or a thing you want back. The noun is in the accusative, so **mein** becomes **meinen** with a masculine noun.\n\n> Ich vermisse **meinen** Vater. = I miss my father.\n> Ich vermisse **dich**. = I miss you.\n\nFor a bus or a train, use another verb, **verpassen**.\n\n> Ich habe den Bus **verpasst**. = I missed the bus.' },
  'live-with': { ...dative('Ich wohne mit meinem _ zusammen', 'Ich wohne mit meiner _ zusammen', 'Ich wohne mit meinem _ zusammen'), english: 'I live with my {}.', lesson: 'Use **mit ... zusammen** to say who you live with. **Mit** means "with", and **zusammen** (together) goes at the end.\n\n> Ich wohne **mit** meiner Schwester **zusammen**. = I live with my sister.\n\nIf you live at your parents\' home, use **bei**.\n\n> Ich wohne **bei** meinen Eltern. = I live with my parents.\n\nTo say that you live alone, use **allein**.\n\n> Ich wohne **allein**. = I live alone.', also: [{ ...dative('Ich wohne bei meinem _', 'Ich wohne bei meiner _', 'Ich wohne bei meinem _'), only: OWN_HOME, note: "When it's their home" }] },

  // Clothes.
  'take-this': { ...accusative('Ich nehme diesen _', 'Ich nehme diese _', 'Ich nehme dieses _'), point: 'de.dieser', also: [{ ...accusative('Ich nehme den _ hier', 'Ich nehme die _ hier', 'Ich nehme das _ hier'), note: 'In conversation' }] },
  'how-much-that': { ...agreeing('Wie viel kostet dieser _?', 'Wie viel kostet diese _?', 'Wie viel kostet dieses _?'), english: 'How much is this {}?', point: 'de.dieser', also: [agreeing('Was kostet dieser _?', 'Was kostet diese _?', 'Was kostet dieses _?'), { ...agreeing('Wie viel kostet der _ hier?', 'Wie viel kostet die _ hier?', 'Wie viel kostet das _ hier?'), note: 'In conversation' }] },
  'ill-take-it': { ...agreeing('Der _? Ich nehme ihn', 'Die _? Ich nehme sie', 'Das _? Ich nehme es'), point: 'de.ihn_sie_es' },
  'dont-have-it': { ...agreeing('Der _? Ich habe ihn nicht', 'Die _? Ich habe sie nicht', 'Das _? Ich habe es nicht'), point: 'de.ihn_sie_es' },
  // Favorit is masculine whatever the word, so only the article changes.
  'favorite': { ...agreeing('Der _ ist mein Favorit', 'Die _ ist mein Favorit', 'Das _ ist mein Favorit'), lesson: 'Use this to say what you like best. **Mein Favorit** never changes. Only the word for "the" does.\n\n> **Der** Kaffee ist **mein Favorit**. = Coffee is my favorite.\n> **Die** Suppe ist **mein Favorit**. = Soup is my favorite.\n> **Das** Brot ist **mein Favorit**. = Bread is my favorite.' },
  'too': { text: 'Das ist zu _', skip: [...NO_DEGREE, ...OF_PEOPLE, ...OF_WEATHER], lesson: '**Zu** before an adjective means "too", as in "too expensive". The adjective doesn\'t change.\n\n> Das ist **zu** teuer. = It\'s too expensive.\n\nYou can also name the thing. Add **mir** to say that it\'s too big or small for you.\n\n> Die Jacke ist **mir zu** groß. = The jacket is too big for me.', also: [{ text: 'Es ist zu _' }] },

  // Weather.
  'its-today': { text: 'Heute ist es _', point: 'de.es_ist', names: [{ text: 'kalt', english: 'cold' }, { text: 'warm' }, { text: 'heiß', english: 'hot' }, { text: 'sonnig', english: 'sunny' }, { text: 'windig', english: 'windy' }], also: [{ text: 'Es ist heute _' }] },
  'feel': { text: 'Mir ist _', point: 'de.mir_ist', names: [{ text: 'kalt', english: 'cold' }, { text: 'warm' }, { text: 'heiß', english: 'hot' }, { text: 'schlecht', english: 'sick' }] },
  'not-feeling': { text: 'Mir ist nicht _', point: 'de.mir_ist', names: [{ text: 'kalt', english: 'cold' }, { text: 'warm' }, { text: 'heiß', english: 'hot' }] },
  'so': { text: 'Es ist so _!', skip: OF_PEOPLE, lesson: '**So** before an adjective means the same as "so" in English.\n\n> Es ist **so** kalt! = It\'s so cold!\n\nAmong friends, people also use **echt** (really).\n\n> Es ist **echt** kalt! = It\'s really cold!\n\nTo say "how nice", use **wie**.\n\n> **Wie** schön! = How nice!', also: [{ text: 'Das ist so _!', skip: OF_WEATHER }] },

  // A day in my life. Only a verb whose first part comes off goes with früh, and only one with mich and dich with jeden Tag and zuerst.
  'i-early': { text: 'Ich _ früh', form: 'present · ich', only: SPLIT, point: 'de.separable' },
  'do-you-early': { text: '_ du früh?', form: 'present · du', only: SPLIT, point: 'de.separable', also: [{ text: '_ Sie früh?', form: 'present · sie', note: 'More formal' }] },
  'every-day': { text: 'Ich _ jeden Tag', form: 'present · ich', only: REFLEXIVE, point: 'de.reflexive' },
  'first': { text: 'Zuerst _ ich', form: 'present · ich', only: REFLEXIVE, point: 'de.reflexive', also: [{ text: 'Ich _ zuerst' }] },
  'dont-have-to': { text: 'Du musst nicht _', lesson: '**Du musst nicht** means "you don\'t have to". The other verb goes at the end, in its basic form, the infinitive.\n\n> **Du musst nicht** warten. = You don\'t have to wait.\n\nIt doesn\'t mean "you must not". For that, use **du darfst nicht**.\n\n> **Du darfst nicht** rauchen. = You must not smoke.', withObject: { text: 'Du musst es nicht _' }, also: [{ text: 'Sie müssen nicht _', impersonal: 'se', withObject: { text: 'Sie müssen es nicht _' }, note: 'More formal' }, { text: 'Man muss nicht _', impersonal: 'se', withObject: { text: 'Man muss es nicht _' }, note: 'For people in general' }] },

  // Cooking.
  'please-do': { text: '_ bitte', slot: ['action', 'task'], form: 'imperative · du', point: 'de.imperative', withObject: { text: '_ es bitte' }, also: [{ text: 'Bitte _', withObject: { text: 'Bitte _ es' } }, { text: 'Bitte _ Sie', form: 'present · sie', withObject: { text: 'Bitte _ Sie es' }, note: 'More formal' }, { text: '_ Sie bitte', form: 'present · sie', withObject: { text: '_ Sie es bitte' }, note: 'More formal' }] },
  'dont': { text: '_ nicht!', slot: ['action', 'task'], form: 'imperative · du', point: 'de.imperative', withObject: { text: '_ es nicht!' }, also: [{ text: '_ Sie nicht!', form: 'present · sie', withObject: { text: '_ Sie es nicht!' }, note: 'More formal' }] },
  'can-here': { text: 'Hier kann man _', impersonal: 'se', point: 'de.man_kann', withObject: { text: 'Hier kann man es _' }, also: [{ text: 'Man kann hier _', impersonal: 'none', withObject: { text: 'Man kann es hier _' } }, { text: 'Hier kannst du _', impersonal: undefined, withObject: { text: 'Hier kannst du es _' }, note: 'To a friend' }, { text: 'Hier darf man _', withObject: { text: 'Hier darf man es _' }, note: "When it's allowed" }] },
  'cant-here': { text: 'Hier darf man nicht _', impersonal: 'se', point: 'de.man_kann', withObject: { text: 'Hier darf man es nicht _' }, also: [{ text: 'Man darf hier nicht _', impersonal: 'none', withObject: { text: 'Man darf es hier nicht _' } }, { text: 'Hier darfst du nicht _', impersonal: undefined, withObject: { text: 'Hier darfst du es nicht _' }, note: 'To a friend' }, { text: 'Hier kann man nicht _', withObject: { text: 'Hier kann man es nicht _' }, note: "When it isn't possible" }] },
  'one-must': { text: 'Man muss _', impersonal: 'se', point: 'de.man_kann', withObject: { text: 'Man muss es _' }, also: [{ text: 'Du musst _', impersonal: undefined, withObject: { text: 'Du musst es _' }, note: 'To a friend' }, { text: 'Sie müssen _', withObject: { text: 'Sie müssen es _' }, note: 'More formal' }] },
  'craving': { ...accusative('Ich habe Lust auf einen _', 'Ich habe Lust auf eine _', 'Ich habe Lust auf ein _'), nouns: ['count'], english: "I'm craving a {}.", lesson: 'Use **ich habe Lust auf** for something you feel like eating or drinking. The noun is in the accusative.\n\n> Ich habe Lust auf **einen** Apfel. = I\'m craving an apple.\n> Ich habe Lust auf **eine** Suppe. = I\'m craving soup.\n\nSomething you don\'t count has no word for "a".\n\n> Ich habe Lust auf **Kaffee**. = I\'m craving coffee.\n\nFor something you feel like doing, use **zu** and a verb.\n\n> Ich habe Lust **zu tanzen**. = I feel like dancing.' },
  'allergic': { ...many('Ich bin allergisch gegen _', 'accusative'), lesson: '**Ich bin allergisch gegen** means "I\'m allergic to". There\'s no word for "the" before the noun.\n\n> **Ich bin allergisch gegen** Nüsse. = I\'m allergic to nuts.\n> **Ich bin allergisch gegen** Milch. = I\'m allergic to milk.\n\nYou can also name the allergy.\n\n> Ich habe eine **Nussallergie**. = I have a nut allergy.' },

  // Getting around.
  'thanks-for-the': { ...accusative('Danke für den _', 'Danke für die _', 'Danke für das _'), point: 'de.fuer' },
  'without': { text: 'Ohne _, bitte', nouns: ['mass'], point: 'de.fuer', also: [accusative('Keinen _, bitte', 'Keine _, bitte', 'Kein _, bitte')] },
  'so-i-can': { text: 'Ich spare, um zu _', point: 'de.um_zu', withObject: { text: 'Ich spare, um es zu _' }, also: [{ text: 'Ich spare, damit ich _ kann', withObject: { text: 'Ich spare, damit ich es _ kann' } }] },
  'how-long': { ...dative('Wie lange dauert es bis zum _?', 'Wie lange dauert es bis zur _?', 'Wie lange dauert es bis zum _?'), skip: NOT_ZU, lesson: 'Use **wie lange dauert es bis zu...?** to ask how long a trip takes. **Zu** and **dem** join into **zum**.\n\n> **Wie lange dauert es bis zum** Flughafen? = How long does it take to get to the airport?\n\nThe answer starts with **es dauert**.\n\n> **Es dauert** eine Stunde. = It takes an hour.' },
  'dont-forget': { ...accusative('Vergiss den _ nicht', 'Vergiss die _ nicht', 'Vergiss das _ nicht'), lesson: "Use **vergiss ... nicht** to tell a friend not to forget something. **Nicht** goes at the end.\n\n> **Vergiss** den Pass **nicht**. = Don't forget the passport.\n\nTo someone you call **Sie**, use **vergessen Sie**.\n\n> **Vergessen Sie** den Pass nicht. = Don't forget the passport.\n\nFor something to do, put **zu** with the verb.\n\n> Vergiss nicht **zu** bezahlen. = Don't forget to pay.", also: [{ ...accusative('Vergessen Sie den _ nicht', 'Vergessen Sie die _ nicht', 'Vergessen Sie das _ nicht'), note: 'More formal' }] },
  'bus-goes-to': { ...dative('Fährt dieser Bus zum _?', 'Fährt dieser Bus zur _?', 'Fährt dieser Bus zum _?'), skip: NOT_ZU, lesson: 'Use **fährt dieser Bus zu...?** to check where a bus is going. **Zu** joins with the word for "the".\n\n> Fährt dieser Bus **zum** Bahnhof? = Does this bus go to the train station?\n> Fährt dieser Bus **zur** Post? = Does this bus go to the post office?\n\nTo another city, use **nach**.\n\n> Fährt dieser Zug **nach** Hamburg? = Does this train go to Hamburg?' },

  // On vacation.
  'most': { text: 'Das ist die _ Insel', english: "That's the {} island.", point: 'de.superlative', names: [{ text: 'größte', english: 'big' }, { text: 'kleinste', english: 'small' }, { text: 'schönste', english: 'beautiful' }, { text: 'berühmteste', english: 'famous' }, { text: 'beste', english: 'good' }] },
  'like-most': { ...agreeing('Am besten gefällt mir der _', 'Am besten gefällt mir die _', 'Am besten gefällt mir das _'), slot: ['place', 'thing'], point: 'de.superlative', also: [agreeing('Der _ gefällt mir am besten', 'Die _ gefällt mir am besten', 'Das _ gefällt mir am besten'), accusative('Ich mag den _ am liebsten', 'Ich mag die _ am liebsten', 'Ich mag das _ am liebsten')] },
  'been-to': { text: 'Warst du schon mal in _?', nouns: ['name'], skip: WITH_ARTICLE, lesson: 'Use **warst du schon mal in...?** to ask a friend whether they have ever been to a place.\n\n> **Warst du schon mal in** Wien? = Have you ever been to Vienna?\n\n**Warst** is the past of **sein** (to be). Here is how you might answer.\n\n> Ja, zweimal. = Yes, twice.\n> Nein, **noch nie**. = No, never.', also: [{ text: 'Bist du schon mal in _ gewesen?' }, { text: 'Waren Sie schon mal in _?', note: 'More formal' }] },

  // Health.
  'hurts': { ...agreeing('Mein _ tut weh', 'Meine _ tut weh', 'Mein _ tut weh'), point: 'de.tut_weh', also: [agreeing('Mir tut der _ weh', 'Mir tut die _ weh', 'Mir tut das _ weh'), { text: 'Ich habe _schmerzen', only: ACHES }] },
  'hurt-many': { ...many('Meine _ tun weh', 'nominative'), point: 'de.tut_weh', also: [many('Mir tun die _ weh', 'nominative')] },
  'since': { text: 'Seit _', only: WEEKDAYS, lesson: '**Seit** means "since". There\'s no word for "on".\n\n> **seit** Montag = since Monday\n> **seit** gestern = since yesterday\n\nIt also means "for", when you say how long something has gone on. The verb is in the present.\n\n> Ich **bin seit** zwei Tagen krank. = I\'ve been sick for two days.' },
  'should': { text: 'Du solltest _', lesson: 'Use **du solltest** to give a friend advice. The other verb goes at the end, in its basic form, the infinitive.\n\n> **Du solltest** mehr **schlafen**. = You should sleep more.\n\nTo someone you call **Sie**, use **Sie sollten**.\n\n> **Sie sollten** mehr schlafen. = You should sleep more.', withObject: { text: 'Du solltest es _' }, also: [{ text: 'Sie sollten _', impersonal: 'se', withObject: { text: 'Sie sollten es _' }, note: 'More formal' }] },

  // Animals and nature.
  'that-i-like': { ...agreeing('Der _, den ich mag', 'Die _, die ich mag', 'Das _, das ich mag'), point: 'de.relative' },
  'afraid-of': { ...many('Ich habe Angst vor _', 'dative'), slot: ['thing'], lesson: '**Ich habe Angst vor** means "I\'m afraid of". Word for word it\'s "I have fear before".\n\n> **Ich habe Angst vor** Spinnen. = I\'m afraid of spiders.\n\nFor one thing, "the" is in the dative: **dem** or **der**.\n\n> Ich habe Angst vor **dem** Hund. = I\'m afraid of the dog.\n> Ich habe Angst vor **der** Schlange. = I\'m afraid of the snake.' },
  'hate': { ...many('Ich hasse _', 'accusative'), slot: ['food', 'thing'], lesson: '**Ich hasse** means "I hate". When you mean something in general, there\'s no word for "the".\n\n> **Ich hasse** Mücken. = I hate mosquitoes.\n> **Ich hasse** Zwiebeln. = I hate onions.\n\nIt\'s a strong word. For something milder, use **ich mag keine**.\n\n> **Ich mag keine** Zwiebeln. = I don\'t like onions.' },

  // Feelings.
  'because-must': { text: 'Ich bleibe, weil ich _ muss', point: 'de.subordinate', withObject: { text: 'Ich bleibe, weil ich es _ muss' }, also: [{ text: 'Ich bleibe, denn ich muss _', withObject: { text: 'Ich bleibe, denn ich muss es _' } }] },
  'even-though': { text: 'Ich komme, obwohl ich _ muss', point: 'de.subordinate', withObject: { text: 'Ich komme, obwohl ich es _ muss' } },
  'very': { text: 'Ich bin sehr _', skip: NO_DEGREE, lesson: '**Sehr** before an adjective means "very". The adjective doesn\'t change.\n\n> Ich bin **sehr** müde. = I\'m very tired.\n\nWith some verbs, it goes after the verb.\n\n> Ich freue mich **sehr**. = I\'m very glad.' },
  'worried': { ...accusative('Ich mache mir Sorgen um meinen _', 'Ich mache mir Sorgen um meine _', 'Ich mache mir Sorgen um mein _'), english: "I'm worried about my {}.", lesson: '**Ich mache mir Sorgen um** means "I\'m worried about". The noun is in the accusative.\n\n> Ich mache mir Sorgen um **meinen** Sohn. = I\'m worried about my son.\n> Ich mache mir Sorgen um **meine** Mutter. = I\'m worried about my mother.\n\nTo tell a friend not to worry, use this.\n\n> **Mach dir keine Sorgen**. = Don\'t worry.' },
  'proud-of': { ...accusative('Ich bin stolz auf meinen _', 'Ich bin stolz auf meine _', 'Ich bin stolz auf mein _'), english: "I'm proud of my {}.", lesson: '**Stolz auf** means "proud of". The noun is in the accusative.\n\n> Ich bin stolz auf **meinen** Sohn. = I\'m proud of my son.\n> Ich bin stolz auf **dich**. = I\'m proud of you.\n\nFor something a person did, use **dass** (that), and put the verb at the end.\n\n> Ich bin stolz, **dass** du es geschafft **hast**. = I\'m proud that you did it.' },

  // Describing people.
  'more': { text: 'Er ist _ als ich', english: "He's {} than me.", point: 'de.comparative', names: [{ text: 'größer', english: 'tall' }, { text: 'kleiner', english: 'short' }, { text: 'älter', english: 'old' }, { text: 'jünger', english: 'young' }, { text: 'stärker', english: 'strong' }] },
  'like-more': { text: 'Ich mag _ lieber als Kaffee', nouns: ['mass'], skip: ['Kaffee', ...MEALS], point: 'de.comparative' },
  'not-very': { text: 'Das ist nicht sehr _', skip: [...NO_DEGREE, ...OF_PEOPLE, ...OF_WEATHER], lesson: '**Nicht sehr** means "not very". It\'s a softer way to say what something isn\'t.\n\n> Das ist **nicht sehr** interessant. = It\'s not very interesting.\n\nFor a person, use **er** or **sie**.\n\n> Er ist **nicht sehr** höflich. = He\'s not very polite.\n\nIn conversation, people also use **nicht so**.\n\n> Das ist **nicht so** gut. = It\'s not very good.', also: [{ text: 'Das ist nicht so _', note: 'In conversation' }, { text: 'Es ist nicht sehr _' }] },
  'trust': { ...dative('Ich vertraue meinem _', 'Ich vertraue meiner _', 'Ich vertraue meinem _'), english: 'I trust my {}.', lesson: '**Ich vertraue** means "I trust". The person is in the dative.\n\n> Ich vertraue **meinem** Bruder. = I trust my brother.\n> Ich vertraue **meiner** Freundin. = I trust my friend.\n> Ich vertraue **dir**. = I trust you.' },

  // Telling a story.
  'i-did': { text: 'Ich _', form: 'past · ich', point: 'de.past', withObject: { text: 'Ich _ es' }, also: [{ text: 'Ich habe _', form: 'perfect · participle', skip: SEIN_VERBS, withObject: { text: 'Ich habe es _' }, note: 'In conversation' }, { text: 'Ich bin _', form: 'perfect · participle', only: SEIN_VERBS, withObject: { text: 'Ich bin es _' }, note: 'In conversation' }] },
  'used-to': { text: 'Früher _ ich', form: 'past · ich', point: 'de.past', withObject: { text: 'Früher _ ich es' }, also: [{ text: 'Früher habe ich _', form: 'perfect · participle', skip: SEIN_VERBS, withObject: { text: 'Früher habe ich es _' }, note: 'In conversation' }, { text: 'Früher bin ich _', form: 'perfect · participle', only: SEIN_VERBS, withObject: { text: 'Früher bin ich es _' }, note: 'In conversation' }] },
  'while-i': { text: 'Jemand rief an, während ich _', form: 'past · ich', point: 'de.past', withObject: { text: 'Jemand rief an, während ich es _' }, also: [{ text: 'Jemand hat angerufen, während ich _ habe', form: 'perfect · participle', skip: SEIN_VERBS, withObject: { text: 'Jemand hat angerufen, während ich es _ habe' }, note: 'In conversation' }, { text: 'Jemand hat angerufen, während ich _ bin', form: 'perfect · participle', only: SEIN_VERBS, withObject: { text: 'Jemand hat angerufen, während ich es _ bin' }, note: 'In conversation' }] },
  'i-had': { text: 'Ich hatte _', form: 'perfect · participle', skip: SEIN_VERBS, point: 'de.pluperfect', withObject: { text: 'Ich hatte es _' } },
  'forgot-to': { text: 'Ich habe vergessen, zu _', point: 'de.zu_infinitive', withObject: { text: 'Ich habe vergessen, es zu _' } },
  'afraid-to': { text: 'Ich habe Angst, zu _', point: 'de.zu_infinitive', withObject: { text: 'Ich habe Angst, es zu _' } },
  'just': { text: 'Ich habe gerade _', form: 'perfect · participle', skip: SEIN_VERBS, lesson: '**Gerade** with the perfect means "just", for something you did a moment ago. The other verb goes at the end.\n\n> Ich habe **gerade** gegessen. = I\'ve just eaten.\n\nWith a verb of going or coming, use **bin**.\n\n> Ich **bin gerade** gekommen. = I\'ve just arrived.\n\nWith the present, **gerade** means "right now".\n\n> Ich esse **gerade**. = I\'m eating right now.', withObject: { text: 'Ich habe es gerade _' } },

  // Celebrations.
  'hope-you': { text: 'Ich hoffe, dass du _', form: 'present · du', point: 'de.hoffe_dass', withObject: { text: 'Ich hoffe, dass du es _' }, also: [{ text: 'Ich hoffe, du _', withObject: { text: 'Ich hoffe, du _ es' } }, { text: 'Ich hoffe, dass Sie _', form: 'present · sie', withObject: { text: 'Ich hoffe, dass Sie es _' }, note: 'More formal' }] },
  'want-you-to': { text: 'Ich möchte, dass du _', form: 'present · du', point: 'de.hoffe_dass', withObject: { text: 'Ich möchte, dass du es _' }, also: [{ text: 'Ich will, dass du _', withObject: { text: 'Ich will, dass du es _' }, note: 'More direct' }, { text: 'Ich möchte, dass Sie _', form: 'present · sie', withObject: { text: 'Ich möchte, dass Sie es _' }, note: 'More formal' }] },
  'thanks-for': { text: 'Danke, dass du _', form: 'present · du', skip: FOR_YOURSELF, point: 'de.hoffe_dass', withObject: { text: 'Danke, dass du es _' }, also: [{ text: 'Danke, dass Sie _', form: 'present · sie', withObject: { text: 'Danke, dass Sie es _' }, note: 'More formal' }] },
  'wish-you': { text: 'Ich wünsche dir _', nouns: ['mass'], lesson: '**Ich wünsche dir** means "I wish you". There\'s no word for "the" or "a" before what you wish.\n\n> **Ich wünsche dir** Glück. = I wish you luck.\n> **Ich wünsche dir** viel Erfolg. = I wish you lots of success.\n\nTo someone you call **Sie**, use **Ihnen**.\n\n> Ich wünsche **Ihnen** Glück. = I wish you luck.', also: [{ text: 'Ich wünsche Ihnen _', note: 'More formal' }] },

  // Plans and wishes.
  'going-to': { text: 'Ich werde _', point: 'de.future', withObject: { text: 'Ich werde es _' } },
  'wont': { text: 'Ich werde nicht _', point: 'de.future', later: true, withObject: { text: 'Ich werde es nicht _' } },
  'would': { text: 'Ich würde _', point: 'de.subjunctive', withObject: { text: 'Ich würde es _' } },
  'id-like-to': { text: 'Ich würde gern _', point: 'de.subjunctive', withObject: { text: 'Ich würde es gern _' }, also: [{ text: 'Ich möchte _', withObject: { text: 'Ich möchte es _' } }] },
  'if-time': { text: 'Wenn du Zeit hast, können wir _', point: 'de.wenn', withObject: { text: 'Wenn du Zeit hast, können wir es _' }, also: [{ text: 'Wenn Sie Zeit haben, können wir _', withObject: { text: 'Wenn Sie Zeit haben, können wir es _' }, note: 'More formal' }] },
  'if-tell': { text: 'Wenn ich _, sage ich Bescheid', form: 'present · ich', point: 'de.wenn', withObject: { text: 'Wenn ich es _, sage ich Bescheid' }, also: [{ text: 'Wenn ich _, sage ich dir Bescheid', withObject: { text: 'Wenn ich es _, sage ich dir Bescheid' }, note: 'To a friend' }, { text: 'Wenn ich _, sage ich Ihnen Bescheid', withObject: { text: 'Wenn ich es _, sage ich Ihnen Bescheid' }, note: 'More formal' }] },
  'planning': { text: 'Ich habe vor, zu _', lesson: '**Ich habe vor** means "I\'m planning". What you\'re planning goes after a comma, with **zu** before the verb.\n\n> **Ich habe vor, zu** reisen. = I\'m planning to travel.\n\nBoth parts come from one verb, **vorhaben**. They come apart in a question too.\n\n> Was **hast** du **vor**? = What are your plans?', withObject: { text: 'Ich habe vor, es zu _' } },
  // Not in the course: können in the subjunctive, for a "might" people say with vielleicht as often.
  'might': { text: 'Ich könnte _', lesson: '**Ich könnte** means "I might" or "I could". The other verb goes at the end, in its basic form, the infinitive.\n\n> **Ich könnte** morgen **kommen**. = I might come tomorrow.\n\nYou can also use **vielleicht** (maybe).\n\n> **Vielleicht** komme ich morgen. = Maybe I\'ll come tomorrow.', withObject: { text: 'Ich könnte es _' }, also: [{ text: 'Vielleicht _ ich', form: 'present · ich', withObject: { text: 'Vielleicht _ ich es' } }] },

  // Learning German.
  'could-you': { text: 'Könntest du _?', skip: FOR_YOURSELF, lesson: 'Use **könntest du...?** to ask a friend politely to do something. The other verb goes at the end, in its basic form, the infinitive.\n\n> **Könntest du** das **wiederholen**? = Could you repeat that?\n\nTo someone you call **Sie**, use **könnten Sie**.\n\n> **Könnten Sie** das wiederholen? = Could you repeat that?', withObject: { text: 'Könntest du es _?' }, also: [{ text: 'Könnten Sie _?', impersonal: 'se', withObject: { text: 'Könnten Sie es _?' }, note: 'More formal' }] },
  'know-how': { text: 'Ich weiß, wie man _', form: 'present · er', skip: FOR_YOURSELF, lesson: '**Ich weiß, wie man** means "I know how to". The verb goes at the end.\n\n> **Ich weiß, wie man** Brot **backt**. = I know how to bake bread.\n\n**Man** means "one" or "people", so the verb has the same ending as with **er**.\n\n> wie man **kocht** = how to cook\n\nFor a skill you have, people usually only use **ich kann**.\n\n> **Ich kann** schwimmen. = I can swim.\n> **Ich kann** Deutsch. = I can speak German.', withObject: { text: 'Ich weiß, wie man es _' }, also: [{ text: 'Ich kann _', form: null, only: SKILLS, withObject: { text: 'Ich kann es _' }, note: 'For a skill you have' }] },
  'what-means': { text: 'Was bedeutet „_“?', lesson: '**Was bedeutet...?** asks what a word means. In German, the first quotation mark is at the bottom.\n\n> **Was bedeutet** „Feierabend“? = What does "Feierabend" mean?\n\nTo ask how to say something, use **wie sagt man**.\n\n> **Wie sagt man** „thank you“ auf Deutsch? = How do you say "thank you" in German?' },
};
