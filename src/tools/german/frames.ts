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

export const GERMAN_FRAMES: Readonly<Record<string, FramePattern>> = {
  // Hello.
  'my-name-is': {
    text: 'Ich heiße _',
    lesson: '**Ich heiße** gives your name: **Ich heiße Anna**. **Mein Name ist Anna** is the same, a little more formal.\n\nTo ask, say **Wie heißt du?** to someone your own age, or **Wie heißen Sie?**\n\nThe names here are examples. Say your own too.',
    names: [{ text: 'Anna' }, { text: 'Lukas' }, { text: 'Lena' }, { text: 'Jonas' }, { text: 'Marie' }],
  },
  'im-from': { text: 'Ich komme aus _', skip: WITH_ARTICLE, lesson: '**Ich komme aus** says where you are from: **Ich komme aus Kanada**. **Aus** is "from" or "out of".\n\nThe name of a country usually has no article. A few do, and it changes after **aus**: **Ich komme aus der Schweiz**, **Ich komme aus den USA**.\n\nTo ask, say **Woher kommst du?**' },
  'are-you': { text: 'Bist du aus _?', english: 'Are you from {}?', slot: ['place'], skip: WITH_ARTICLE, point: 'de.sein' },
  // The same for a man and a woman, so the sentence is right whoever says it.
  'i-am-a': { text: 'Ich bin auch _', english: "I'm {} too.", slot: ['feeling'], point: 'de.sein', names: [{ text: 'müde', english: 'tired' }, { text: 'krank', english: 'sick' }, { text: 'allein', english: 'alone' }, { text: 'verheiratet', english: 'married' }] },
  // English has two presents for German's one, so both are asked.
  'i-am-doing': { text: 'Ich _', form: 'present · ich', point: 'de.present', withObject: { text: 'Ich _ es' } },
  'also': { text: 'Ich _ auch', form: 'present · ich', point: 'de.present', withObject: { text: 'Ich _ es auch' } },
  'do-you-often': { text: '_ du oft?', form: 'present · du', point: 'de.present', withObject: { text: '_ du es oft?' } },
  // The English says who you're speaking to, which is what picks Sie or du. Sie takes the same form as "they".
  'do-you-stranger': { text: 'Entschuldigung, _ Sie hier?', english: 'Excuse me, do you {} here?', form: 'present · sie', skip: ['reisen', 'fahren'], point: 'de.du_sie' },
  'do-you-friend': { text: 'Hallo, _ du hier?', english: 'Hi, do you {} here?', form: 'present · du', skip: ['reisen', 'fahren'], point: 'de.du_sie' },

  // Family.
  'this-is': { ...agreeing('Das ist der _', 'Das ist die _', 'Das ist das _'), point: 'de.articles' },
  'is-this': { ...agreeing('Ist das ein _?', 'Ist das eine _?', 'Ist das ein _?'), english: 'Is this a {}?', point: 'de.articles' },
  'this-is-my': { ...agreeing('Das ist mein _', 'Das ist meine _', 'Das ist mein _'), point: 'de.possessive' },
  'this-is-your': { ...agreeing('Ist das dein _?', 'Ist das deine _?', 'Ist das dein _?'), english: 'Is this your {}?', kind: 'question', point: 'de.possessive' },
  'this-is-our': { ...agreeing('Das ist unser _', 'Das ist unsere _', 'Das ist unser _'), point: 'de.possessive' },
  'i-have-a': { ...accusative('Ich habe einen _', 'Ich habe eine _', 'Ich habe ein _'), point: 'de.haben' },
  'do-you-have': { ...accusative('Hast du einen _?', 'Hast du eine _?', 'Hast du ein _?'), english: 'Do you have a {}?', slot: ['thing'], point: 'de.haben' },

  // At a café.
  'a-please': { ...accusative('Einen _, bitte', 'Eine _, bitte', 'Ein _, bitte'), point: 'de.accusative' },
  'want-thing': { ...accusative('Möchtest du den _?', 'Möchtest du die _?', 'Möchtest du das _?'), slot: ['thing', 'food'], point: 'de.accusative' },
  // A thing there is no counting of has no article (Ich mag Kaffee), and one there is goes in the plural.
  'like': { text: 'Ich mag _', nouns: ['mass'], skip: MEALS, point: 'de.moegen' },
  'like-many': { ...many('Ich mag _ sehr', 'accusative'), skip: ['Himmel', 'Welt'], point: 'de.moegen' },
  'not-want-to': { text: 'Ich möchte nicht _', point: 'de.nicht', withObject: { text: 'Ich möchte es nicht _' } },
  'dont-like': { ...accusative('Ich mag den _ nicht', 'Ich mag die _ nicht', 'Ich mag das _ nicht'), english: "I don't like the {}.", slot: ['food', 'thing'], skip: ['Frieden', 'Erkältung'], point: 'de.nicht' },
  'its-not-the': { ...agreeing('Das ist nicht der _', 'Das ist nicht die _', 'Das ist nicht das _'), point: 'de.nicht' },
  'can-i-have': { ...accusative('Kann ich den _ haben?', 'Kann ich die _ haben?', 'Kann ich das _ haben?'), lesson: '**Kann ich ... haben?** politely asks for something, and **haben** goes to the end: **Kann ich die Karte haben?**\n\nTo order, name it with **einen**, **eine** or **ein**: **Kann ich einen Kaffee haben?** People also say **Ich hätte gern einen Kaffee**, "I\'d like a coffee".' },
  'want-to': { text: 'Ich möchte _', lesson: '**Ich möchte** means "I would like", more polite than **ich will** ("I want"). The second verb goes last, in its infinitive (**Ich möchte essen**).', withObject: { text: 'Ich möchte es _' } },
  'can': { text: 'Ich kann _', lesson: 'In a German sentence the second verb goes last, in its infinitive (**Ich kann dir helfen**). In this pattern that verb is the last word.\n\n**Können** changes with who is speaking: **du kannst**, **wir können**.', withObject: { text: 'Ich kann es _' } },

  // Food shopping.
  'two-of': { ...many('Zwei _, bitte', 'accusative'), point: 'de.plural' },
  'five-of': { ...many('Fünf _, bitte', 'accusative'), point: 'de.plural' },
  'these-are': { ...many('Das sind _', 'nominative'), point: 'de.plural' },
  'i-have-no': { ...accusative('Ich habe keinen _', 'Ich habe keine _', 'Ich habe kein _'), skip: ILLNESS, point: 'de.kein' },
  'dont-have': { ...accusative('Wir haben keinen _', 'Wir haben keine _', 'Wir haben kein _'), point: 'de.kein' },
  'there-is-a': { ...accusative('Es gibt hier einen _', 'Es gibt hier eine _', 'Es gibt hier ein _'), point: 'de.es_gibt' },
  'there-is-no': { ...accusative('Es gibt keinen _', 'Es gibt keine _', 'Es gibt kein _'), point: 'de.es_gibt' },
  'how-much': { ...agreeing('Wie viel kostet der _?', 'Wie viel kostet die _?', 'Wie viel kostet das _?'), lesson: '**Wie viel kostet...?** asks what one thing costs: **Wie viel kostet der Käse?**, **Wie viel kostet die Milch?** People also say **Was kostet...?**\n\nFor more than one, **kostet** becomes **kosten**: **Wie viel kosten die Eier?**' },
  'need': { ...accusative('Ich brauche den _', 'Ich brauche die _', 'Ich brauche das _'), lesson: '**Ich brauche** is "I need", and what you need follows it: **Ich brauche die Rechnung**, **Ich brauche den Schlüssel**.\n\nIt is only for things and people. For something you need to do, say **Ich muss**: **Ich muss bezahlen**.' },

  // At home.
  'its-in': { ...dative('Es ist im _', 'Es ist in der _', 'Es ist im _'), skip: NOT_IN, point: 'de.place' },
  'on-the-table': { ...agreeing('Der _ ist auf dem Tisch', 'Die _ ist auf dem Tisch', 'Das _ ist auf dem Tisch'), point: 'de.place' },
  'under-the-table': { ...agreeing('Der _ ist unter dem Tisch', 'Die _ ist unter dem Tisch', 'Das _ ist unter dem Tisch'), point: 'de.place' },
  'the-is-new': { ...agreeing('Der _ ist neu', 'Die _ ist neu', 'Das _ ist neu'), point: 'de.adjectives' },
  'have-a-new': { ...accusative('Ich habe einen neuen _', 'Ich habe eine neue _', 'Ich habe ein neues _'), point: 'de.adjectives' },

  // Days and time.
  'i-have': { text: 'Ich habe _', form: 'perfect · participle', skip: SEIN_VERBS, point: 'de.perfect', withObject: { text: 'Ich habe es _' } },
  'have-done': { text: 'Ich habe schon _', form: 'perfect · participle', skip: SEIN_VERBS, point: 'de.perfect', withObject: { text: 'Ich habe es schon _' } },
  'didnt-yesterday': { text: 'Ich habe gestern nicht _', form: 'perfect · participle', skip: SEIN_VERBS, point: 'de.perfect', withObject: { text: 'Ich habe es gestern nicht _' } },
  'last': { ...accusative('Letzten _', 'Letzte _', 'Letztes _'), commonNouns: undefined, skip: ['Abend', 'Morgen', 'Nachmittag', 'Tag', 'Stunde', 'Minute'], lesson: '**Letzte** ("last") goes before the word and matches it: **letzten Montag**, **letzte Woche**, **letztes Jahr**. A time like this needs no word for "on" or "in".\n\nAfter it the verb comes next: **Letzte Woche habe ich gearbeitet**, "I worked last week". Last night, in the evening, is **gestern Abend**.' },
  'see-you': { text: 'Bis _', only: WEEKDAYS, lesson: '**Bis** is "until", and it says goodbye until you meet again: **Bis Montag**, "See you Monday". A day of the week has no word for "on" here.\n\nIt works with other times too: **Bis morgen**, **Bis später**, **Bis bald**.' },

  // Around town.
  'go-to': { ...dative('Ich möchte zum _', 'Ich möchte zur _', 'Ich möchte zum _'), skip: NOT_ZU, point: 'de.zum_zur' },
  'drive-to': { ...dative('Ich fahre zum _', 'Ich fahre zur _', 'Ich fahre zum _'), skip: NOT_ZU, point: 'de.zum_zur' },
  'where-is': { ...agreeing('Wo ist der _?', 'Wo ist die _?', 'Wo ist das _?'), lesson: '**Wo ist...?** asks where something is: **Wo ist der Bahnhof?**, **Wo ist die Post?**\n\nFor more than one, say **Wo sind...?**: **Wo sind die Schlüssel?** To a stranger, start with **Entschuldigung**.' },
  'get-to': { ...dative('Wie komme ich zum _?', 'Wie komme ich zur _?', 'Wie komme ich zum _?'), skip: NOT_ZU, lesson: '**Wie komme ich zu...?** asks the way, word for word "how do I come to?" **Zu** joins with the article: **Wie komme ich zum Bahnhof?**, but **Wie komme ich zur Post?**\n\nTo a city, it is **nach**: **Wie komme ich nach Köln?**' },

  // Work.
  'right-now': { text: 'Ich _ gerade', form: 'present · ich', point: 'de.gerade', withObject: { text: 'Ich _ es gerade' } },
  'not-right-now': { text: 'Ich _ gerade nicht', form: 'present · ich', point: 'de.gerade', later: true, withObject: { text: 'Ich _ es gerade nicht' } },
  'need-to': { text: 'Ich muss _', lesson: 'The second verb goes last, in its infinitive (**Ich muss gehen**).\n\n**Müssen** changes with who is speaking: **du musst**, **wir müssen**.', withObject: { text: 'Ich muss es _' } },
  'work-at': { ...dative('Ich arbeite in einem _', 'Ich arbeite in einer _', 'Ich arbeite in einem _'), skip: NOT_AT_WORK_IN, lesson: '**Ich arbeite in** says where you work, and **ein** changes after it: **Ich arbeite in einem Büro**, **Ich arbeite in einer Schule**.\n\nFor a company by name, use **bei**: **Ich arbeite bei Siemens**. To say what you do, use **sein** with no article: **Ich bin Lehrer**.' },

  // Free time.
  'like-to': { text: 'Ich _ gern', form: 'present · ich', point: 'de.gern', withObject: { text: 'Ich _ es gern' } },
  'think-its': { ...agreeing('Ich glaube, dass das der _ ist', 'Ich glaube, dass das die _ ist', 'Ich glaube, dass das das _ ist'), point: 'de.dass' },
  // The first clause is fixed; what is practiced is the verb going to the end after dass and weil, the modal last of all.
  'think-must': { text: 'Ich glaube, dass ich _ muss', point: 'de.dass', withObject: { text: 'Ich glaube, dass ich es _ muss' } },
  'shall-we': { text: 'Wollen wir _?', lesson: '**Wollen wir...?** suggests doing something together: **Wollen wir tanzen?**, "Shall we dance?" The second verb goes last, in its infinitive.\n\nWithout the question, the verb comes first: **Tanzen wir!** or **Lass uns tanzen!**, "Let\'s dance!"', withObject: { text: 'Wollen wir es _?' } },

  // Friends.
  'helping': { ...dative('Ich helfe meinem _', 'Ich helfe meiner _', 'Ich helfe meinem _'), english: "I'm helping my {}.", point: 'de.dative' },
  'go-with': { ...dative('Ich gehe mit meinem _', 'Ich gehe mit meiner _', 'Ich gehe mit meinem _'), english: "I'm going with my {}.", point: 'de.dative' },
  'visit': { ...accusative('Ich besuche meinen _', 'Ich besuche meine _', 'Ich besuche mein _'), english: "I'm visiting my {}.", lesson: '**Besuchen** is "to visit": **Ich besuche meine Oma**. Only a masculine word changes **mein** to **meinen**: **Ich besuche meinen Bruder**.\n\nTo be on a visit is **zu Besuch**: **Ich bin bei meiner Oma zu Besuch**.' },
  'miss': { ...accusative('Ich vermisse meinen _', 'Ich vermisse meine _', 'Ich vermisse mein _'), english: 'I miss my {}.', lesson: '**Vermissen** is "to miss" someone: **Ich vermisse meinen Vater**, **Ich vermisse dich**.\n\nIt isn\'t for a bus or a train. Missing one of those is **verpassen**: **Ich habe den Bus verpasst**.' },
  'live-with': { ...dative('Ich wohne mit meinem _ zusammen', 'Ich wohne mit meiner _ zusammen', 'Ich wohne mit meinem _ zusammen'), english: 'I live with my {}.', lesson: '**Mit ... zusammen** says who you live with, and **zusammen** goes to the end: **Ich wohne mit meiner Schwester zusammen**.\n\nWith your parents, say **bei**: **Ich wohne bei meinen Eltern**. To live alone is **allein**: **Ich wohne allein**.' },

  // Clothes.
  'take-this': { ...accusative('Ich nehme diesen _', 'Ich nehme diese _', 'Ich nehme dieses _'), point: 'de.dieser' },
  'how-much-that': { ...agreeing('Wie viel kostet dieser _?', 'Wie viel kostet diese _?', 'Wie viel kostet dieses _?'), english: 'How much is this {}?', point: 'de.dieser' },
  'ill-take-it': { ...agreeing('Der _? Ich nehme ihn', 'Die _? Ich nehme sie', 'Das _? Ich nehme es'), point: 'de.ihn_sie_es' },
  'dont-have-it': { ...agreeing('Der _? Ich habe ihn nicht', 'Die _? Ich habe sie nicht', 'Das _? Ich habe es nicht'), point: 'de.ihn_sie_es' },
  // Favorit is masculine whatever the word, so only the article changes.
  'favorite': { ...agreeing('Der _ ist mein Favorit', 'Die _ ist mein Favorit', 'Das _ ist mein Favorit'), lesson: '**Der**, **Die** and **Das** match the word\'s gender: **Der Kaffee ist mein Favorit**, **Die Suppe ist mein Favorit**, **Das Brot ist mein Favorit**. **Mein Favorit** stays the same.' },
  'too': { text: 'Das ist zu _', skip: [...NO_DEGREE, ...OF_PEOPLE], lesson: '**Zu** before a describing word is "too": **Das ist zu teuer**. The word after it doesn\'t change.\n\nFor something to wear, name it: **Die Jacke ist mir zu groß**, "The jacket is too big for me".' },

  // Weather.
  'its-today': { text: 'Heute ist es _', point: 'de.es_ist', names: [{ text: 'kalt', english: 'cold' }, { text: 'warm' }, { text: 'heiß', english: 'hot' }, { text: 'sonnig', english: 'sunny' }, { text: 'windig', english: 'windy' }] },
  'feel': { text: 'Mir ist _', point: 'de.mir_ist', names: [{ text: 'kalt', english: 'cold' }, { text: 'warm' }, { text: 'heiß', english: 'hot' }, { text: 'schlecht', english: 'sick' }] },
  'not-feeling': { text: 'Mir ist nicht _', point: 'de.mir_ist', names: [{ text: 'kalt', english: 'cold' }, { text: 'warm' }, { text: 'heiß', english: 'hot' }] },
  'so': { text: 'Es ist so _!', skip: OF_PEOPLE, lesson: '**So** before a describing word is "so", as in English: **Es ist so kalt!**\n\n**Echt** and **total** are stronger, and casual: **Es ist echt kalt!** "How nice!" is **Wie schön!**' },

  // A day in my life. Only a verb whose first part comes off goes with früh, and only one with mich and dich with jeden Tag and zuerst.
  'i-early': { text: 'Ich _ früh', form: 'present · ich', only: SPLIT, point: 'de.separable' },
  'do-you-early': { text: '_ du früh?', form: 'present · du', only: SPLIT, point: 'de.separable' },
  'every-day': { text: 'Ich _ jeden Tag', form: 'present · ich', only: REFLEXIVE, point: 'de.reflexive' },
  'first': { text: 'Zuerst _ ich', form: 'present · ich', only: REFLEXIVE, point: 'de.reflexive' },
  'dont-have-to': { text: 'Du musst nicht _', lesson: '**Du musst nicht** is "you don\'t have to", and the second verb goes last, in its infinitive: **Du musst nicht warten**.\n\nIt doesn\'t forbid anything. "You mustn\'t" is **Du darfst nicht**: **Du darfst nicht rauchen**.', withObject: { text: 'Du musst es nicht _' } },

  // Cooking.
  'please-do': { text: '_ bitte', slot: ['action', 'task'], form: 'imperative · du', point: 'de.imperative', withObject: { text: '_ es bitte' } },
  'dont': { text: '_ nicht!', slot: ['action', 'task'], form: 'imperative · du', point: 'de.imperative', withObject: { text: '_ es nicht!' } },
  'can-here': { text: 'Hier kann man _', impersonal: 'se', point: 'de.man_kann', withObject: { text: 'Hier kann man es _' } },
  'cant-here': { text: 'Hier darf man nicht _', impersonal: 'se', point: 'de.man_kann', withObject: { text: 'Hier darf man es nicht _' } },
  'one-must': { text: 'Man muss _', impersonal: 'se', point: 'de.man_kann', withObject: { text: 'Man muss es _' } },
  'craving': { ...accusative('Ich habe Lust auf einen _', 'Ich habe Lust auf eine _', 'Ich habe Lust auf ein _'), nouns: ['count'], english: "I'm craving a {}.", lesson: '**Ich habe Lust auf** is "I feel like having": **Ich habe Lust auf eine Suppe**. **Lust** on its own is "desire".\n\nSomething you can\'t count has no article: **Ich habe Lust auf Kaffee**. For something you feel like doing, use **zu**: **Ich habe Lust zu tanzen**.' },
  'allergic': { ...many('Ich bin allergisch gegen _', 'accusative'), lesson: '**Allergisch gegen** is "allergic to", word for word "allergic against": **Ich bin allergisch gegen Nüsse**, **Ich bin allergisch gegen Milch**.\n\nYou can also name what you have: **Ich habe eine Nussallergie**.' },

  // Getting around.
  'thanks-for-the': { ...accusative('Danke für den _', 'Danke für die _', 'Danke für das _'), point: 'de.fuer' },
  'without': { text: 'Ohne _, bitte', nouns: ['mass'], point: 'de.fuer' },
  'so-i-can': { text: 'Ich spare, um zu _', point: 'de.um_zu', withObject: { text: 'Ich spare, um es zu _' } },
  'how-long': { ...dative('Wie lange dauert es bis zum _?', 'Wie lange dauert es bis zur _?', 'Wie lange dauert es bis zum _?'), skip: NOT_ZU, lesson: '**Wie lange dauert es?** asks how long something takes, and **bis zu** adds where to: **Wie lange dauert es bis zum Flughafen?**\n\nThe answer is **Es dauert eine Stunde**.' },
  'dont-forget': { ...accusative('Vergiss den _ nicht', 'Vergiss die _ nicht', 'Vergiss das _ nicht'), lesson: '**Vergiss ... nicht** tells a friend not to forget something, and **nicht** goes last: **Vergiss den Pass nicht**. To someone you call **Sie**, say **Vergessen Sie**.\n\nBefore a verb, it takes **zu**: **Vergiss nicht, anzurufen**.' },
  'bus-goes-to': { ...dative('Fährt dieser Bus zum _?', 'Fährt dieser Bus zur _?', 'Fährt dieser Bus zum _?'), skip: NOT_ZU, lesson: '**Fährt dieser Bus zu...?** checks where a bus is going: **Fährt dieser Bus zum Bahnhof?**\n\nTo another city, it is **nach**: **Fährt dieser Zug nach Hamburg?**' },

  // On vacation.
  'most': { text: 'Das ist die _ Insel', english: "That's the {} island.", point: 'de.superlative', names: [{ text: 'größte', english: 'big' }, { text: 'kleinste', english: 'small' }, { text: 'schönste', english: 'beautiful' }, { text: 'berühmteste', english: 'famous' }, { text: 'beste', english: 'good' }] },
  'like-most': { ...agreeing('Am besten gefällt mir der _', 'Am besten gefällt mir die _', 'Am besten gefällt mir das _'), slot: ['place', 'thing'], point: 'de.superlative' },
  'been-to': { text: 'Warst du schon mal in _?', nouns: ['name'], skip: WITH_ARTICLE, lesson: '**Warst du schon mal in...?** asks whether someone has ever been to a place: **Warst du schon mal in Wien?** **Warst** is the past of **sein**: **ich war**, **du warst**, **er war**, **wir waren**.\n\nTo answer, say **Ja, zweimal** or **Nein, noch nie**.' },

  // Health.
  'hurts': { ...agreeing('Mein _ tut weh', 'Meine _ tut weh', 'Mein _ tut weh'), point: 'de.tut_weh' },
  'hurt-many': { ...many('Meine _ tun weh', 'nominative'), point: 'de.tut_weh' },
  'since': { text: 'Seit _', only: WEEKDAYS, lesson: '**Seit** says since when: **Seit Montag**, **Seit gestern**.\n\nIt is also "for" with how long something has gone on, and the verb is in the present: **Ich bin seit zwei Tagen krank**, "I\'ve been sick for two days".' },
  'should': { text: 'Du solltest _', lesson: '**Du solltest** means "you should". The second verb goes last, in its infinitive (**Du solltest schlafen**). To someone you address as **Sie**, say **Sie sollten**.', withObject: { text: 'Du solltest es _' } },

  // Animals and nature.
  'that-i-like': { ...agreeing('Der _, den ich mag', 'Die _, die ich mag', 'Das _, das ich mag'), point: 'de.relative' },
  'afraid-of': { ...many('Ich habe Angst vor _', 'dative'), slot: ['thing'], lesson: '**Ich habe Angst vor** is "I\'m afraid of", word for word "I have fear before": **Ich habe Angst vor Spinnen**.\n\nFor one thing, **der** and **das** become **dem**, and **die** becomes **der**: **Ich habe Angst vor dem Hund**, **vor der Schlange**. On its own, **Ich habe Angst** is "I\'m afraid".' },
  'hate': { ...many('Ich hasse _', 'accusative'), skip: ['Himmel', 'Welt'], slot: ['food', 'thing'], lesson: '**Ich hasse** is "I hate", with no article for a thing in general: **Ich hasse Mücken**, **Ich hasse Zwiebeln**.\n\nIt is a strong word. For something milder, say **Ich mag keine Mücken**.' },

  // Feelings.
  'because-must': { text: 'Ich bleibe, weil ich _ muss', point: 'de.subordinate', withObject: { text: 'Ich bleibe, weil ich es _ muss' } },
  'even-though': { text: 'Ich komme, obwohl ich _ muss', point: 'de.subordinate', withObject: { text: 'Ich komme, obwohl ich es _ muss' } },
  'very': { text: 'Ich bin sehr _', skip: NO_DEGREE, lesson: '**Sehr** is "very", before a describing word: **Ich bin sehr müde**. The word after it doesn\'t change.\n\nIt also goes with a verb, for "a lot": **Ich freue mich sehr**, "I\'m very glad".' },
  'worried': { ...accusative('Ich mache mir Sorgen um meinen _', 'Ich mache mir Sorgen um meine _', 'Ich mache mir Sorgen um mein _'), english: "I'm worried about my {}.", lesson: '**Sich Sorgen machen um** is "to worry about", word for word "to make yourself worries": **Ich mache mir Sorgen um meine Mutter**.\n\nTo tell someone not to, say **Mach dir keine Sorgen**, "Don\'t worry".' },
  'proud-of': { ...accusative('Ich bin stolz auf meinen _', 'Ich bin stolz auf meine _', 'Ich bin stolz auf mein _'), english: "I'm proud of my {}.", lesson: '**Stolz auf** is "proud of", word for word "proud on": **Ich bin stolz auf meinen Sohn**, **Ich bin stolz auf dich**.\n\nFor something someone did, start a new part with **dass**: **Ich bin stolz, dass du es geschafft hast**.' },

  // Describing people.
  'more': { text: 'Er ist _ als ich', english: "He's {} than me.", point: 'de.comparative', names: [{ text: 'größer', english: 'tall' }, { text: 'kleiner', english: 'short' }, { text: 'älter', english: 'old' }, { text: 'jünger', english: 'young' }, { text: 'stärker', english: 'strong' }] },
  'like-more': { text: 'Ich mag _ lieber als Kaffee', nouns: ['mass'], skip: ['Kaffee', ...MEALS], point: 'de.comparative' },
  'not-very': { text: 'Das ist nicht sehr _', skip: [...NO_DEGREE, ...OF_PEOPLE], lesson: '**Nicht sehr** is a softer way to say something isn\'t: **Das ist nicht sehr interessant**.\n\nOf a person, use **er** or **sie**: **Er ist nicht sehr höflich**. In conversation, people also say **nicht so**: **Das ist nicht so gut**.' },
  'trust': { ...dative('Ich vertraue meinem _', 'Ich vertraue meiner _', 'Ich vertraue meinem _'), english: 'I trust my {}.', lesson: '**Vertrauen** is "to trust", and the person takes **meinem** or **meiner**: **Ich vertraue meinem Bruder**, **Ich vertraue meiner Freundin**.\n\nWith you, it is **Ich vertraue dir**.' },

  // Telling a story.
  'i-did': { text: 'Ich _', form: 'past · ich', point: 'de.past', withObject: { text: 'Ich _ es' } },
  'used-to': { text: 'Früher _ ich', form: 'past · ich', point: 'de.past', withObject: { text: 'Früher _ ich es' } },
  'while-i': { text: 'Jemand rief an, während ich _', form: 'past · ich', point: 'de.past', withObject: { text: 'Jemand rief an, während ich es _' } },
  'i-had': { text: 'Ich hatte _', form: 'perfect · participle', skip: SEIN_VERBS, point: 'de.pluperfect', withObject: { text: 'Ich hatte es _' } },
  'forgot-to': { text: 'Ich habe vergessen, zu _', point: 'de.zu_infinitive', withObject: { text: 'Ich habe vergessen, es zu _' } },
  'afraid-to': { text: 'Ich habe Angst, zu _', point: 'de.zu_infinitive', withObject: { text: 'Ich habe Angst, es zu _' } },
  'just': { text: 'Ich habe gerade _', form: 'perfect · participle', skip: SEIN_VERBS, lesson: '**Gerade** with the perfect is "just": **Ich habe gerade gegessen**, "I\'ve just eaten". The participle goes last.\n\nWith the present, the same word is "right now": **Ich esse gerade**. A verb of going takes **bin**: **Ich bin gerade gekommen**.', withObject: { text: 'Ich habe es gerade _' } },

  // Celebrations.
  'hope-you': { text: 'Ich hoffe, dass du _', form: 'present · du', point: 'de.hoffe_dass', withObject: { text: 'Ich hoffe, dass du es _' } },
  'want-you-to': { text: 'Ich möchte, dass du _', form: 'present · du', point: 'de.hoffe_dass', withObject: { text: 'Ich möchte, dass du es _' } },
  'thanks-for': { text: 'Danke, dass du _', form: 'present · du', skip: FOR_YOURSELF, point: 'de.hoffe_dass', withObject: { text: 'Danke, dass du es _' } },
  'wish-you': { text: 'Ich wünsche dir _', nouns: ['mass'], lesson: '**Ich wünsche dir** wishes a friend something, with no article: **Ich wünsche dir Glück**, **Ich wünsche dir viel Erfolg**.\n\nTo someone you call **Sie**, it is **Ich wünsche Ihnen**.' },

  // Plans and wishes.
  'going-to': { text: 'Ich werde _', point: 'de.future', withObject: { text: 'Ich werde es _' } },
  'wont': { text: 'Ich werde nicht _', point: 'de.future', later: true, withObject: { text: 'Ich werde es nicht _' } },
  'would': { text: 'Ich würde _', point: 'de.subjunctive', withObject: { text: 'Ich würde es _' } },
  'id-like-to': { text: 'Ich würde gern _', point: 'de.subjunctive', withObject: { text: 'Ich würde es gern _' } },
  'if-time': { text: 'Wenn du Zeit hast, können wir _', point: 'de.wenn', withObject: { text: 'Wenn du Zeit hast, können wir es _' } },
  'if-tell': { text: 'Wenn ich _, sage ich Bescheid', form: 'present · ich', point: 'de.wenn', withObject: { text: 'Wenn ich es _, sage ich Bescheid' } },
  'planning': { text: 'Ich habe vor, zu _', lesson: '**Vorhaben** is "to plan", and it splits: **Ich habe vor, zu reisen**. What you plan goes after a comma, with **zu** before the last verb.\n\nTo ask about someone\'s plans, say **Was hast du vor?**', withObject: { text: 'Ich habe vor, es zu _' } },
  // Not in the course: können in the subjunctive, for a "might" people say with vielleicht as often.
  'might': { text: 'Ich könnte _', lesson: '**Ich könnte** means "I could" or "I might". The second verb goes last, in its infinitive (**Ich könnte kommen**).', withObject: { text: 'Ich könnte es _' } },

  // Learning German.
  'could-you': { text: 'Könntest du _?', skip: FOR_YOURSELF, lesson: '**Könntest du...?** politely asks a friend to do something, and the second verb goes last, in its infinitive: **Könntest du das wiederholen?**\n\nTo someone you call **Sie**, say **Könnten Sie...?**', withObject: { text: 'Könntest du es _?' } },
  'know-how': { text: 'Ich weiß, wie man _', form: 'present · er', skip: FOR_YOURSELF, lesson: '**Wie man** is "how to", word for word "how one does it", and the verb goes to the end: **Ich weiß, wie man kocht**, "I know how to cook".\n\nFor a skill you have, people mostly just say **Ich kann**: **Ich kann schwimmen**, **Ich kann Deutsch**.', withObject: { text: 'Ich weiß, wie man es _' } },
  'what-means': { text: 'Was bedeutet „_“?', lesson: '**Was bedeutet...?** asks what a word means: **Was bedeutet „Feierabend“?** German puts its opening quotation mark at the bottom.\n\nTo ask how to say something, use **Wie sagt man?**: **Wie sagt man „thank you“ auf Deutsch?**' },
};
