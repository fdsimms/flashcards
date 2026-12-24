import { contrastSetsFor, contrastTitle } from '../contrasts';
import type { OwnPage } from './types';

/**
 * The Polish grammar book's own pages: the grammar with no point in the catalog. Written once and checked by the owner, in
 * the catalog's style (short, plain, `**words in Polish**`, the ending that changes marked in a table). Forms that a
 * tool or a dictionary can vouch for are held to it by tests/tools/grammarBook/polishPages.test.ts.
 */
const WRITTEN: readonly OwnPage[] = [
  {
    id: 'pl.book.sounds',
    name: 'Letters and sounds',
    note: 'How Polish letters are said',
    explanation: '',
    screen: 'sounds',
  },
  {
    id: 'pl.book.stress',
    name: 'Which part to stress',
    note: 'The second-last syllable, almost always',
    explanation: `Almost every Polish word is stressed on its second-last syllable, so you can say a new word right the first time you see it.

| Word | Stress |
| kawa | **ka**-wa |
| kobieta | ko-**bie**-ta |
| samochód | sa-**mo**-chód |

When a word gets a longer ending, the stress moves along with it, to stay second-last.

| Word | Stress |
| telefon | te-**le**-fon |
| telefonu | te-le-**fo**-nu |
| telefonami | te-le-fo-**na**-mi |

**Nie** and a verb of one syllable are said as one word, so the stress falls on **nie**: **nie mam**, **nie wiem**.

## The exceptions

Some borrowed words are stressed one syllable earlier, and so are the "we" and plural "you" forms of the past:

| Word | Stress |
| muzyka | **mu**-zy-ka |
| matematyka | ma-te-**ma**-ty-ka |
| uniwersytet | u-ni-**wer**-sy-tet |
| byliśmy | **by**-liś-my |
| czytaliśmy | czy-**ta**-liś-my |

Many people stress the second-last syllable in these too when they talk, so nobody will mind.`,
    related: ['pl.book.sounds', 'pl.past'],
  },
  {
    id: 'pl.book.spelling',
    name: 'Spelled differently, said the same (ó and u, rz and ż)',
    note: 'Three sounds with two spellings each',
    explanation: `Three sounds can each be written two ways. They sound the same, so the spelling is learned with the word.

| Spelling | Said like | Examples |
| **ó** and **u** | "oo" in "food" | góra, kura |
| **rz** and **ż** | "s" in "measure" | rzeka, żaba |
| **ch** and **h** | a rough "h" | chleb, herbata |

Two words can even sound the same: **morze** is the sea and **może** is "maybe".

## What tells you which one

**ó** is often an **o** in another form of the word: **stół, stoły**; **mój, moja**; **samochód, samochody**.

**rz** is often an **r** in a related word: **morze, morski**; **lekarz, lekarka**. After a consonant it is nearly always **rz**: **trzy**, **przez**, **drzwi**.

At the end of a word it is nearly always **ch**: **dach**, **w sklepach**.

## Letters that change their sound

At the end of a word, **b, d, g, w, z** are said like **p, t, k, f, s**: **chleb** ends in a "p", **samochód** in a "t". The same happens to **ż** and **rz**: **nóż** and **lekarz** end in "sh".

After **p, t, k** and **ch**, **rz** is said "sh" too: **przez**, **trzy**, **krzesło**.`,
    related: ['pl.book.sounds'],
  },
  {
    id: 'pl.book.gender',
    name: 'Gender',
    note: 'Whether a noun is masculine, feminine or neuter',
    explanation: `Every noun is masculine, feminine or neuter, and the words that go with it follow: **mój brat**, **moja siostra**, **moje dziecko**. The end of the word usually tells you which it is.

| Ends in | Gender | Examples |
| a consonant | masculine | dom, kot, brat |
| -a | feminine | kawa, siostra, książka |
| -o, -e, -ę, -um | neuter | okno, morze, imię, muzeum |

## The exceptions

Some words for a man end in **-a** and are still masculine: **tata**, **kolega**, **mężczyzna**, **kierowca**. So it's **mój tata**.

Some feminine words end in a consonant, most of them a soft one: **noc**, **sól**, **rzecz**. Words for an idea in **-ość** are feminine too: **miłość**, **radość**.

## Two more things masculine nouns do

People and animals change in the accusative, and things don't: **widzę brata**, **mam psa**, but **mam dom**.

In the plural, a group with a man in it has forms of its own, and everything else shares one set: **ci studenci byli** ("these students were"), but **te kobiety były** and **te koty były**.`,
    related: ['pl.book.adjectives', 'pl.plural', 'pl.accusative'],
  },
  {
    id: 'pl.book.cases',
    name: 'All seven cases',
    note: 'What each case is for, on one of your words',
    explanation: `The ending of a Polish noun says what it's doing in the sentence: who does something, what it's done to, who it's for. Each of those jobs is a case. That's why the words can come in almost any order, and why it's worth knowing which ending is which.`,
    related: ['pl.book.governors', 'pl.book.gender', 'pl.book.word-order'],
    shows: 'cases',
    practice: { tool: 'cases', params: { language: 'pl' }, label: 'Practice which case' },
  },
  {
    id: 'pl.book.governors',
    name: 'Which case after which word',
    note: 'The case each preposition and verb takes',
    explanation: `A preposition decides the case of the word after it, and so do many verbs. It's easiest to learn the case with the word: not just **bez**, but **bez mleka**.

A few prepositions take two cases, with two meanings: **na stole** is "on the table", where something is, and **na stół** is "onto the table", where it's going.`,
    related: ['pl.book.cases', 'pl.negation', 'pl.motion'],
    shows: 'governors',
    practice: { tool: 'cases', params: { language: 'pl' }, label: 'Practice which case' },
  },
  {
    id: 'pl.book.adjectives',
    name: 'Adjective endings',
    note: 'An adjective takes its noun\'s gender, number and case',
    explanation: `An adjective changes with its noun: **nowy dom**, **nowa książka**, **nowe okno**, and in the plural **nowe domy**.

| | Masculine | Feminine | Neuter | Plural |
| Nominative | now**y** | now**a** | now**e** | now**e** |
| Genitive | now**ego** | now**ej** | now**ego** | now**ych** |
| Dative | now**emu** | now**ej** | now**emu** | now**ym** |
| Accusative | now**y** | now**ą** | now**e** | now**e** |
| Instrumental | now**ym** | now**ą** | now**ym** | now**ymi** |
| Locative | now**ym** | now**ej** | now**ym** | now**ych** |

In the accusative, a masculine person or animal takes **-ego**: **mam nowego psa**, but **mam nowy dom**.

After **k**, **g** and soft consonants there's an **i**: **drogi, drogiego, drogie**; **wysoki, wysokiego**; **tani, tania, tanie**.

## A group with a man in it

It has its own ending in the plural, and the consonant before it often changes: **nowi studenci**, **dobrzy**, **młodzi**, **wysocy**. In the accusative it looks like the genitive: **widzę nowych studentów**.

## Where it goes

It usually comes before the noun: **dobra kawa**. It comes after when it says what kind of thing it is: **język polski**, "the Polish language"; **sok pomarańczowy**, "orange juice".`,
    related: ['pl.book.gender', 'pl.possessive', 'pl.demonstratives', 'pl.comparative'],
    shows: 'adjectives',
  },
  {
    id: 'pl.book.pronouns',
    name: 'I, me, to me',
    note: 'The words for people, in every case',
    explanation: `The verb's ending already says who, so **ja**, **ty** and the rest are left out unless you want to stress them: **Mieszkam tu**, "I live here"; **Ja tu mieszkam**, "I'm the one who lives here".

In the other cases you need them:

| | Accusative | Genitive | Dative | Instrumental | Locative |
| ja (I) | mnie | mnie | mi, mnie | mną | mnie |
| ty (you) | cię, ciebie | cię, ciebie | ci, tobie | tobą | tobie |
| on (he) | go, jego, niego | go, jego, niego | mu, jemu, niemu | nim | nim |
| ona (she) | ją, nią | jej, niej | jej, niej | nią | niej |
| ono (it) | je, nie | go, jego, niego | mu, jemu, niemu | nim | nim |
| my (we) | nas | nas | nam | nami | nas |
| wy (you, plural) | was | was | wam | wami | was |
| oni (they) | ich, nich | ich, nich | im, nim | nimi | nich |
| one (they, no men) | je, nie | ich, nich | im, nim | nimi | nich |

## The short ones and the long ones

**Cię, go, mi, ci** and **mu** are the everyday forms: **Kocham cię**, "I love you"; **Daj mi wodę**, "Give me the water". They can't start a sentence.

The long ones stress the person, or start the sentence: **Ciebie kocham, nie jego**, "It's you I love, not him".

## After a preposition

Use the long form of "you", and the forms of "he", "she", "it" and "they" that start with **n**: **Czekam na ciebie**, "I'm waiting for you"; **To dla niego**, "This is for him"; **Idę z nimi**, "I'm going with them".`,
    related: ['pl.formal', 'pl.possessive', 'pl.book.word-order'],
  },
  {
    id: 'pl.book.sie',
    name: 'Się',
    note: 'Oneself, each other, and a part of many verbs',
    explanation: `**Się** goes with a verb and never changes, whoever is doing it: **uczę się**, **uczysz się**, **uczą się**.

## What it means

**Oneself**, when you do something to yourself: **Myję się**, "I'm washing"; **Ubieram się**, "I'm getting dressed".

**Each other**: **Znamy się**, "We know each other"; **Spotykamy się o piątej**, "We're meeting at five".

**People in general**: **Jak się to mówi po polsku?**, "How do you say this in Polish?"; **Tu się nie pali**, "No smoking here".

**Nothing you'd translate**, in many verbs. It's part of the verb, so learn the two together: **uczyć się** (to learn), **bać się** (to be afraid), **śmiać się** (to laugh), **nazywać się** (to be called).

It can change what a verb means: **uczę** is "I teach" and **uczę się** is "I learn".

## Where it goes

Early in the sentence, or right after the verb, and never first: **Jak się masz?**; **Bardzo się cieszę**, "I'm very glad"; **Nazywam się Anna**.`,
    related: ['pl.book.word-order', 'pl.book.pronouns', 'pl.present'],
  },
  {
    id: 'pl.book.question-words',
    name: 'Question words',
    note: 'Asking who, what, where and why',
    explanation: `Start with the question word. The rest stays in its usual order, and there's no **czy** and no word for "do".

| Word | Means | For example |
| co | what | Co robisz? |
| kto | who | Kto to jest? |
| gdzie | where | Gdzie mieszkasz? |
| dokąd | where to | Dokąd idziesz? |
| skąd | where from | Skąd jesteś? |
| kiedy | when | Kiedy wracasz? |
| dlaczego | why | Dlaczego płaczesz? |
| jak | how | Jak się masz? |
| ile | how much, how many | Ile to kosztuje? |
| który | which | Który autobus? |
| jaki | what kind of | Jaką kawę lubisz? |
| czyj | whose | Czyj to telefon? |

When they talk, people often say **gdzie** for **dokąd** too: **Gdzie idziesz?**

**Który**, **jaki** and **czyj** change like adjectives: **który autobus**, **która książka**, **które okno**. **Ile** takes the genitive plural: **Ile masz lat?**, "How old are you?"

## Kto and co change too

| | kto (who) | co (what) |
| Genitive | kogo | czego |
| Dative | komu | czemu |
| Accusative | kogo | co |
| Instrumental | kim | czym |
| Locative | kim | czym |

A preposition goes in front, never at the end as it can in English: **Z kim idziesz?**, "Who are you going with?"; **O czym myślisz?**, "What are you thinking about?"`,
    related: ['pl.czy', 'pl.relative', 'pl.book.governors'],
  },
  {
    id: 'pl.book.word-order',
    name: 'Word order',
    note: 'What can move, and what can\'t',
    explanation: `The usual order is the same as in English: **Anna czyta książkę**, "Anna is reading a book".

The endings say who does what, so the words can move without changing that. What's new, or what matters most, goes last:

| Polish | English |
| Anna kupiła kota. | Anna bought a cat. |
| Kota kupiła Anna. | It was Anna who bought the cat. |

A time or a place often starts the sentence: **Jutro jadę do Krakowa**, "Tomorrow I'm going to Kraków".

## What stays put

**Nie** goes right before the verb: **Nie lubię kawy**. Before another word, it turns down only that word: **To nie moja kawa**, "That's not my coffee".

It stays even with a word such as **nikt** (nobody), **nic** (nothing) or **nigdy** (never): **Nigdy nie piję kawy**, "I never drink coffee"; **Nikt nic nie wie**, "Nobody knows anything".

Short words such as **się**, **mi**, **ci**, **go** and **mu** come early, often second, and never first: **Bardzo mi się podoba**, "I like it a lot"; **Gdzie go widziałeś?**, "Where did you see him?"

A preposition always comes right before its noun and the words that go with it: **w moim nowym domu**.`,
    related: ['pl.book.cases', 'pl.negation', 'pl.book.sie', 'pl.book.pronouns'],
  },
  {
    id: 'pl.book.time',
    name: 'Telling the time',
    note: 'What time it is, and at what time',
    explanation: `The hour is a word like "second" or "third", in the feminine, because **godzina** (hour) is: **Jest druga**, "It's two o'clock". To ask, say **Która jest godzina?**

| Time | How it's said | Word for word |
| 2:00 | druga | the second |
| 2:10 | dziesięć po drugiej | ten after the second |
| 2:15 | kwadrans po drugiej | a quarter after the second |
| 2:30 | wpół do trzeciej | half to the third |
| 2:40 | za dwadzieścia trzecia | in twenty, the third |
| 2:45 | za kwadrans trzecia | in a quarter, the third |

Half past counts toward the next hour, so **wpół do trzeciej** is 2:30.

## At what time

Put **o** in front, and the hour ends in **-ej**: **o drugiej**, "at two"; **o wpół do trzeciej**, "at half past two". With **za** there's no **o**: **za kwadrans trzecia**. To ask, say **O której?**

## The part of the day

**Rano** is in the morning, **po południu** in the afternoon, **wieczorem** in the evening and **w nocy** at night: **o ósmej rano**, "at eight in the morning".

Timetables, and people being exact, use 24 hours: **czternasta trzydzieści**, 14:30.`,
    related: ['pl.book.dates', 'pl.numbers'],
    practice: { tool: 'time', params: { language: 'pl' }, label: 'Practice telling the time' },
  },
  {
    id: 'pl.book.dates',
    name: 'Saying dates',
    note: 'The day, the month and the year',
    explanation: `The day is a word like "first" or "fifth", and the month after it is in the genitive: **piąty maja**, "the fifth of May".

To say something happens on that day, the day goes in the genitive too, with no word for "on":

| | The day | On that day |
| May 1 | pierwszy maja | pierwszego maja |
| May 5 | piąty maja | piątego maja |
| October 12 | dwunasty października | dwunastego października |

**Urodziłam się piątego maja** (said by a woman), "I was born on May 5". To ask the date, say **Którego dzisiaj mamy?**

## Days, months and years

"On" a day of the week is **w** with the accusative: **w poniedziałek**, **w środę**, **w sobotę**, and **we wtorek**.

"In" a month is **w** with the locative: **w maju**, **w październiku**.

"In" a year is **w** with **roku**: **w dwa tysiące dwudziestym szóstym roku**, "in 2026". Only the last two numbers change.`,
    related: ['pl.book.time', 'pl.numbers', 'pl.genitive'],
    practice: { tool: 'dates', params: { language: 'pl' }, label: 'Practice saying dates' },
  },
];

/** What each Which word fits set is about, after its words in the page's name. */
const CONTRAST_MEANINGS: Readonly<Record<string, { means: string; note: string; related?: readonly string[] }>> = {
  'pl-know': { means: 'to know', note: 'Two words for "to know"' },
  'pl-hear': { means: 'to listen, to hear', note: 'On purpose, or not' },
  'pl-because': { means: 'because, so', note: 'The reason, or what comes of it', related: ['pl.because'] },
  'pl-aspect-do': { means: 'to do, to make', note: 'One verb for each side of an action', related: ['pl.imperfective', 'pl.perfective'] },
  'pl-aspect-buy': { means: 'to buy', note: 'One verb for each side of an action', related: ['pl.imperfective', 'pl.perfective'] },
  'pl-walk': { means: 'to go on foot', note: 'Going now, or going regularly', related: ['pl.motion'] },
  'pl-ride': { means: 'to go by vehicle', note: 'Going now, or going regularly', related: ['pl.motion'] },
};

/** A page for each of Polish's Which word fits sets: "wiedzieć or znać (to know)". */
const CONTRASTS: readonly OwnPage[] = contrastSetsFor('pl').flatMap((set) => {
  const about = CONTRAST_MEANINGS[set.id];
  return about ? [{
    id: `pl.book.${set.id.replace(/^pl-/, '')}`,
    name: `${contrastTitle(set).replace(' / ', ' or ')} (${about.means})`,
    note: about.note,
    explanation: '',
    related: about.related,
    contrast: set.id,
    practice: { tool: 'mixups' as const, params: { mode: 'sentence', language: 'pl' }, label: 'Practice in a sentence' },
  }] : [];
});

export const POLISH_PAGES: readonly OwnPage[] = [...WRITTEN, ...CONTRASTS];
/** The Easily mixed up chapter, in the sets' order. */
export const POLISH_CONTRAST_PAGES: readonly string[] = CONTRASTS.map((p) => p.id);
