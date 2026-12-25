import { contrastSetsFor, contrastTitle } from '../contrasts';
import type { OwnPage } from './types';

/**
 * The Russian grammar book's own pages: the grammar with no point in the catalog. Written once and checked by the owner,
 * in the catalog's style (short, plain, `**words in Russian**`, the ending that changes marked in a table). Forms that a
 * tool or a dictionary can vouch for are held to it by tests/tools/grammarBook/russianPages.test.ts.
 *
 * Every Russian word is shown with its stress (src/tools/russian/stress.ts), so words are written plain here. A mark is
 * written only where the spelling has two readings and the text means one of them (за́мок, замо́к).
 */
const WRITTEN: readonly OwnPage[] = [
  {
    id: 'ru.book.sounds',
    name: 'Letters and sounds',
    note: 'How Russian letters are said',
    explanation: '',
    screen: 'sounds',
  },
  {
    id: 'ru.book.stress',
    name: 'Stress',
    note: 'It can fall anywhere, and it changes the vowels',
    explanation: `Russian books don't mark the stress, and the spelling almost never tells you where it is. So learn it with the word: **молоко**.

## Vowels without the stress

| Written | Said like | |
| **о** | a | молоко: malakó |
| **е**, **я** | i | весна́: visná |
| **ё** | yo | always stressed: идёт |

**У**, **ы** and **и** sound the same with or without it.

## When it moves

In many short words the plural is stressed on another part.

| One | More than one | |
| окно | о́кна | window |
| рука́ | ру́ки | hand |
| город | города́ | city |
| письмо | пи́сьма | letter |
| кольцо | ко́льца | ring |

Sometimes it's all that tells two forms apart: **нет кольца́** is "there's no ring", and **ко́льца** is "rings".`,
    related: ['ru.book.sounds', 'ru.plural'],
    shows: 'stress',
    practice: { tool: 'hearing', params: { language: 'ru', group: 'stress' }, label: 'Practice hearing the stress' },
  },
  {
    id: 'ru.book.spelling',
    name: 'Spelling rules',
    note: 'Where ы turns into и, and о into е',
    explanation: `A few consonants decide which vowel can be written after them. The endings you know change to fit, so these rules explain most of the endings that look wrong.

| After | Write | Never |
| г, к, х, ж, ч, ш, щ | и | ы |
| г, к, х, ж, ч, ш, щ, ц | а, у | я, ю |
| ж, ч, ш, щ, ц | е, unless it's stressed | о |

## И, never ы

The plural of **стол** is **столы**, but of **книга** it's **книги**, and of **врач** it's **врачи**. An adjective does the same: **новые книги**, but **русские книги**.

## А and у, never я and ю

**Говорить** ends in **-ю** and **-ят**: **я говорю**, **они говорят**. **Слышать** can't: **я слышу**, **они слышат**.

## Е, unless it's stressed

**Хороший** has **-его** where **новый** has **-ого**: **хорошего**, **нового**. In **большой** the ending has the stress, so the о stays: **большого**. Nouns do it too: **с мужем**, but **с врачом**.

## Е and ё

Most books and messages print **ё** as **е**: **еще** is **ещё**, and **ее** is **её**. This app always writes the dots.`,
    related: ['ru.book.sounds', 'ru.plural', 'ru.book.adjectives'],
  },
  {
    id: 'ru.book.gender',
    name: 'Gender',
    note: 'Whether a noun is masculine, feminine or neuter',
    explanation: `Every noun is masculine, feminine or neuter, and the words that go with it follow: **мой брат**, **моя сестра**, **моё окно**. The end of the word usually tells you which it is.

| Ends in | Gender | Examples |
| a consonant or -й | masculine | стол, брат, музей |
| -а, -я | feminine | сестра, книга, неделя |
| -о, -е, -ё | neuter | окно, море, бельё |
| -ь | masculine or feminine | день, дверь |

## Words in -ь

The spelling doesn't say, so learn the gender with the word: **этот день** is masculine and **эта дверь** is feminine. Words in **-ость** are almost all feminine, such as **новость** and **радость**. The months are masculine: **январь**, **апрель**.

## The exceptions

Some words for a man end in **-а** or **-я** and are still masculine: **папа**, **дедушка**, **мужчина**, **дядя**. So it's **мой папа**.

Words in **-мя** are neuter: **имя**, **время**.

**Кофе** is masculine: **чёрный кофе**.

## What else follows it

The past of a verb: **он был**, **она была**, **оно было**.

The accusative, where masculine people and animals change and things don't: **я вижу брата**, but **я вижу дом**.`,
    related: ['ru.book.adjectives', 'ru.plural', 'ru.accusative'],
  },
  {
    id: 'ru.book.cases',
    name: 'All six cases',
    note: 'What each case is for, on one of your words',
    explanation: `The ending of a Russian noun says what it's doing in the sentence: who does something, what it's done to, who it's for. Each of those jobs is a case. That's why the words can come in almost any order, and why it's worth knowing which ending is which.`,
    related: ['ru.book.governors', 'ru.book.gender', 'ru.book.word-order'],
    shows: 'cases',
    practice: { tool: 'cases', params: { language: 'ru' }, label: 'Practice which case' },
  },
  {
    id: 'ru.book.governors',
    name: 'Which case after which word',
    note: 'The case each preposition and verb takes',
    explanation: `A preposition decides the case of the word after it, and so do many verbs. It's easiest to learn the case with the word: not just **без**, but **без сахара**.

A few prepositions take two cases, with two meanings: **на столе** is "on the table", where something is, and **на стол** is "onto the table", where it's going.`,
    related: ['ru.book.cases', 'ru.there_isnt', 'ru.motion'],
    shows: 'governors',
    practice: { tool: 'cases', params: { language: 'ru' }, label: 'Practice which case' },
  },
  {
    id: 'ru.book.adjectives',
    name: 'Adjective endings',
    note: "An adjective takes its noun's gender, number and case",
    explanation: `An adjective changes with its noun: **новый дом**, **новая книга**, **новое окно**, and in the plural **новые дома́**.

| | Masculine | Feminine | Neuter | Plural |
| Nominative | нов**ый** | нов**ая** | нов**ое** | нов**ые** |
| Genitive | нов**ого** | нов**ой** | нов**ого** | нов**ых** |
| Dative | нов**ому** | нов**ой** | нов**ому** | нов**ым** |
| Accusative | нов**ый** | нов**ую** | нов**ое** | нов**ые** |
| Instrumental | нов**ым** | нов**ой** | нов**ым** | нов**ыми** |
| Prepositional | нов**ом** | нов**ой** | нов**ом** | нов**ых** |

The **г** in **-ого** and **-его** is said like a "v".

In the accusative, a masculine person or animal takes the genitive's ending: **я вижу нового врача**, but **я вижу новый дом**. In the plural, all people and animals do: **новых друзей**.

## Three other patterns

Some adjectives are stressed on the ending, and then the masculine is **-ой**: **большой**, **молодой**, **другой**.

After г, к, х, ж, ч, ш and щ, write **и** for **ы**: **русский**, **русские**. After ж, ч, ш and щ, an unstressed **о** is **е**: **хорошее**, **хорошего**.

A few end in **-ний**, and every ending is the soft one: **синий**, **синяя**, **синее**, **синие**, **синего**, **синему**.

## Where it goes

Before the noun: **новая книга**, "a new book". After it, with no word for "is", it says what the noun is like: **Книга новая**, "The book is new".`,
    related: ['ru.book.gender', 'ru.book.short', 'ru.possessive', 'ru.comparative'],
    shows: 'adjectives',
  },
  {
    id: 'ru.book.short',
    name: 'Short forms (рад, готов, нужен)',
    note: 'Glad, ready, needed: an adjective after its noun',
    explanation: `Some adjectives have a short form. It never goes before a noun: it only says what someone or something is. **Я готов**, "I'm ready", is said by a man, and **Я готова** by a woman.

| | Masculine | Feminine | Neuter | Plural |
| glad | рад | рад**а** | рад**о** | рад**ы** |
| ready | готов | готов**а** | готов**о** | готов**ы** |
| busy | занят | занят**а** | занят**о** | занят**ы** |
| needed | нужен | нужн**а** | нужн**о** | нужн**ы** |
| has to | должен | должн**а** | должн**о** | должн**ы** |

Others you'll meet: **Он прав**, "He's right"; **Она больна**, "She's ill"; **Магазин закрыт**, "The store is closed".

## What you need

**Нужен** goes with the thing, and whoever needs it is in the dative: **Мне нужен билет**, "I need a ticket"; **Мне нужна помощь**, "I need help"; **Мне нужны деньги**, "I need money".

To need to do something, it's always **нужно**: **Мне нужно идти**, "I need to go".

## What you have to do

**Должен** goes with the person, and an infinitive follows: **Он должен работать**, "He has to work"; **Она должна работать**, "She has to work".

## The past and the future

Add **быть**: **Я был рад**, "I was glad"; **Мы будем готовы в пять**, "We'll be ready at five".`,
    related: ['ru.impersonal', 'ru.book.adjectives', 'ru.dative'],
  },
  {
    id: 'ru.book.pronouns',
    name: 'I, me, to me',
    note: 'The words for people, in every case',
    explanation: `The verb's ending says who it is too, but Russian usually says the pronoun as well: **Я живу здесь**, "I live here".

| | Genitive | Dative | Accusative | Instrumental | Prepositional |
| я (I) | меня | мне | меня | мной | мне |
| ты (you) | тебя | тебе | тебя | тобой | тебе |
| он (he) | его | ему | его | им | нём |
| она (she) | её | ей | её | ей | ней |
| оно (it) | его | ему | его | им | нём |
| мы (we) | нас | нам | нас | нами | нас |
| вы (you, plural) | вас | вам | вас | вами | вас |
| они (they) | их | им | их | ими | них |

## After a preposition

The words for "he", "she", "it" and "they" start with **н**: **у него**, **к ней**, **с ними**. Meaning "his", "her" and "their", they don't: **у него** is "at his place", and **у его брата** is "at his brother's".

A few prepositions get longer before **мне** and **мной**: **ко мне**, **со мной**, **обо мне**.

## My friend and I

Say **мы** and **с**: **мы с другом**, "my friend and I"; **мы с сестрой**, "my sister and I".`,
    related: ['ru.formal', 'ru.possessive', 'ru.book.svoy', 'ru.have'],
  },
  {
    id: 'ru.book.svoy',
    name: "Свой and себя (one's own, oneself)",
    note: 'When it belongs to whoever the sentence is about',
    explanation: `**Свой** is "my", "your", "his", "her", "our" and "their" at once. It says the thing belongs to whoever is doing the action.

| Russian | English |
| Он любит свою собаку. | He loves his (own) dog. |
| Он любит его собаку. | He loves his dog (someone else's). |

After **я** and **ты** both are right, and **свой** is the usual one: **Я люблю свою работу**, "I love my job".

It changes with the thing, as **мой** does: **свой дом**, **своя комната**, **своё место**, **свои дети**.

It can't go with the one doing the action, so "His dog is sleeping" is **Его собака спит**.

## Себя

**Себя** is "myself", "yourself", "himself" and the rest. It's one word for everyone, and it has no nominative.

| | |
| Genitive, accusative | себя |
| Dative, prepositional | себе |
| Instrumental | собой |

**Она видит себя в зеркале**, "She sees herself in the mirror"; **Купи себе кофе**, "Buy yourself a coffee"; **Я возьму зонт с собой**, "I'll take an umbrella with me".

**Чувствовать себя** is "to feel": **Как ты себя чувствуешь?**, "How do you feel?"`,
    related: ['ru.possessive', 'ru.book.pronouns', 'ru.book.sya'],
  },
  {
    id: 'ru.book.pairs',
    name: 'Two verbs for one',
    note: 'The action itself, or the whole of it',
    explanation: `Most Russian verbs come in twos. **Читать** is reading: going on, or something you do. **Прочитать** is reading something to the end.

On your cards, the first is called imperfective and the second perfective.`,
    more: `## How the second verb is made

| | |
| Letters are added at the front | писать, **на**писать |
| | делать, **с**делать |
| The end changes | решать, реш**ить** |
| | покупать, куп**ить** |
| It's another word | говорить, **сказать** |
| | брать, **взять** |`,
    related: ['ru.imperfective', 'ru.perfective', 'ru.book.aspect-do'],
    shows: 'pairs',
    practice: { tool: 'mixups', params: { mode: 'sentence', language: 'ru' }, label: 'Practice which one' },
  },
  {
    id: 'ru.book.sya',
    name: 'Verbs ending in -ся',
    note: 'Oneself, each other, and a part of many verbs',
    explanation: `**-ся** goes on the very end of a verb, after its own ending. After a vowel it's **-сь**.

| | учиться (to study) |
| я | учу**сь** |
| ты | учишь**ся** |
| он / она | учит**ся** |
| мы | учим**ся** |
| вы | учите**сь** |
| они | учат**ся** |
| он, in the past | учил**ся** |
| она, in the past | учила**сь** |

**-тся** and **-ться** are both said "tsa", so **учится** and **учиться** differ only in the stress.

## What it means

**Oneself**, when someone does it to themselves: **Он одевается**, "He's getting dressed"; **Я умываюсь**, "I'm washing my face".

**Each other**: **Мы встречаемся в пять**, "We're meeting at five"; **Они познакомились в Москве**, "They met in Moscow".

**It happens**, with nobody said to be doing it: **Дверь открывается**, "The door is opening"; **Урок начинается**, "The lesson is starting".

**Nothing you'd translate**, in many verbs. It's part of the verb, so learn the two together: **бояться** (to be afraid), **смеяться** (to laugh), **улыбаться** (to smile), **нравиться** (to be liked).

It can change what a verb means: **Я учу русский** is "I'm learning Russian", and **Я учусь в школе** is "I go to school".

## What comes after

Never a plain object in the accusative. Some of these verbs take another case: **Я боюсь собак**, "I'm afraid of dogs" (genitive); **Он занимается спортом**, "He does sports" (instrumental).`,
    related: ['ru.book.svoy', 'ru.present', 'ru.book.governors'],
  },
  {
    id: 'ru.book.going',
    name: 'Every verb for going',
    note: 'On foot or by vehicle, now or often, and there and back',
    explanation: '',
    more: `## Once, or again and again

| Once | Often | |
| прийти | приходить | arrive on foot |
| приехать | приезжать | arrive by vehicle |
| уйти | уходить | leave on foot |
| уехать | уезжать | leave by vehicle |

**Он пришёл в пять**: he came at five, one time. **Он приходит в пять**: he comes at five, every time.`,
    related: ['ru.motion', 'ru.motion_often', 'ru.book.pairs'],
    shows: 'going',
    practice: { tool: 'mixups', params: { mode: 'sentence', language: 'ru' }, label: 'Practice идти or ходить' },
  },
  {
    id: 'ru.book.question-words',
    name: 'Question words',
    note: 'Asking who, what, where and why',
    explanation: `Start with the question word. The rest stays in its usual order, and there's no word for "do".

| Word | Means | e.g. |
| что | what | Что ты делаешь? |
| кто | who | Кто это? |
| где | where | Где ты живёшь? |
| куда | where to | Куда ты идёшь? |
| откуда | where from | Откуда вы? |
| когда | when | Когда ты придёшь? |
| почему | why | Почему ты грустный? |
| зачем | what for | Зачем тебе зонт? |
| как | how | Как дела? |
| сколько | how much, how many | Сколько это стоит? |
| какой | what, what kind of | Какая сегодня погода? |
| чей | whose | Чья это сумка? |

**Где** is only for where something is. For where someone is going, use **куда**.

**Какой** and **чей** change with the noun: **какой фильм**, **какая книга**, **какое окно**.

## Yes or no

The words stay as they are, with nothing added. Your voice rises on the word you're asking about: **Ты живёшь в Москве?**, "Do you live in Moscow?"

## Кто and что change too

| | кто (who) | что (what) |
| Genitive | кого | чего |
| Dative | кому | чему |
| Accusative | кого | что |
| Instrumental | кем | чем |
| Prepositional | ком | чём |

A preposition goes in front, never at the end as it can in English: **С кем ты идёшь?**, "Who are you going with?"; **О чём ты думаешь?**, "What are you thinking about?"

In the past, **кто** goes with "he" and **что** with "it": **Кто пришёл?**, "Who came?"; **Что случилось?**, "What happened?"`,
    related: ['ru.relative', 'ru.because', 'ru.book.governors'],
  },
  {
    id: 'ru.book.word-order',
    name: 'Word order',
    note: 'What goes first, and what goes last',
    explanation: `The usual order is the same as in English: **Анна читает книгу**, "Anna is reading a book".

The endings say who does what, so the words can move without changing that. What's new, or what matters most, goes last:

| Russian | English |
| Анна купила кошку. | Anna bought a cat. |
| Кошку купила Анна. | It was Anna who bought the cat. |

That also does some of the work of "a" and "the", which Russian doesn't have:

| Russian | English |
| На столе книга. | There's a book on the table. |
| Книга на столе. | The book is on the table. |

A time or a place often starts the sentence: **Завтра я еду в Москву**, "Tomorrow I'm going to Moscow".

## What stays put

**Не** goes right before the word it makes negative: **Я не люблю кофе**, "I don't like coffee".

It stays even with a word such as **никто** (nobody), **ничего** (nothing) or **никогда** (never): **Никто ничего не знает**, "Nobody knows anything".

A preposition always comes right before its noun and the words that go with it: **в моём новом доме**.

## Short words before the verb

Words such as **тебя**, **его** and **это** often go before the verb: **Я тебя люблю**, "I love you"; **Я его знаю**, "I know him".`,
    related: ['ru.book.cases', 'ru.ne', 'ru.book.pronouns'],
  },
  {
    id: 'ru.book.time',
    name: 'Telling the time',
    note: 'Asking and saying what time it is',
    explanation: `To ask, say **Который час?** or **Сколько времени?**

| Time | How it's said | Word for word |
| 1:00 | час | an hour |
| 2:00 | два часа́ | two hours |
| 2:10 | десять минут третьего | ten minutes of the third |
| 2:15 | четверть третьего | a quarter of the third |
| 2:30 | половина третьего | half of the third |
| 2:40 | без двадцати три | without twenty, three |
| 2:45 | без четверти три | without a quarter, three |

Until half past, you count into the hour that's coming, so **половина третьего** is 2:30.

The word for hours follows the number, as any noun does: **два часа́**, **пять часов**.

## At what time

Put **в** in front: **в два часа́**, "at two"; **в пять часов**, "at five". Half past changes a little: **в половине третьего**. With **без** there's no **в**: **без четверти три**. To ask, say **Во сколько?**

## The part of the day

It goes after the hour, in the genitive: **восемь часов утра́**, "eight in the morning"; **два часа́ дня**, "two in the afternoon"; **семь часов вечера**, "seven in the evening"; **час ночи**, "one in the morning".

Timetables, and people being exact, use 24 hours: **четырнадцать тридцать**, 14:30.`,
    related: ['ru.book.dates', 'ru.numbers'],
    practice: { tool: 'time', params: { language: 'ru' }, label: 'Practice telling the time' },
  },
  {
    id: 'ru.book.dates',
    name: 'Days, months and dates',
    note: 'Saying when something is',
    explanation: `The day is a word like "first" or "fifth", and the month after it is in the genitive: **пятое мая**, "the fifth of May".

To say something happens on that day, the day goes in the genitive too, with no word for "on":

| | The day | On that day |
| May 1 | первое мая | первого мая |
| May 5 | пятое мая | пятого мая |
| October 12 | двенадцатое октября | двенадцатого октября |

To ask the date, say **Какое сегодня число?**

## Days

"On" a day of the week is **в** with the accusative: **в понедельник**, **в среду**, **в субботу**, and **во вторник**.

For every week, say **по** and the dative plural: **по понедельникам**, "on Mondays".

## Months and years

"In" a month is **в** with the prepositional: **в мае**, **в октябре**.

"In" a year is **в** with **году**: **в две тысячи двадцать шестом году**, "in 2026". Only the last number changes.

Days and months have small letters: **среда**, **май**.`,
    related: ['ru.book.time', 'ru.numbers', 'ru.genitive'],
    practice: { tool: 'dates', params: { language: 'ru' }, label: 'Practice saying dates' },
  },
];

/** What each Which word fits set is about, after its words in the page's name. */
const CONTRAST_MEANINGS: Readonly<Record<string, { means: string; note: string; related: readonly string[] }>> = {
  'ru-aspect-do': { means: 'to do, to make', note: 'One verb for each side of an action', related: ['ru.book.pairs', 'ru.imperfective', 'ru.perfective'] },
  'ru-aspect-buy': { means: 'to buy', note: 'One verb for each side of an action', related: ['ru.book.pairs', 'ru.imperfective', 'ru.perfective'] },
  'ru-walk': { means: 'to go on foot', note: 'Going now, or going regularly', related: ['ru.book.going', 'ru.motion', 'ru.motion_often'] },
  'ru-ride': { means: 'to go by vehicle', note: 'Going now, or going regularly', related: ['ru.book.going', 'ru.motion', 'ru.motion_often'] },
};

/** A page for each of Russian's Which word fits sets: "делать or сделать (to do, to make)". */
const CONTRASTS: readonly OwnPage[] = contrastSetsFor('ru').flatMap((set) => {
  const about = CONTRAST_MEANINGS[set.id];
  return about ? [{
    id: `ru.book.${set.id.replace(/^ru-/, '')}`,
    name: `${contrastTitle(set).replace(' / ', ' or ')} (${about.means})`,
    note: about.note,
    explanation: '',
    related: about.related,
    contrast: set.id,
    practice: { tool: 'mixups' as const, params: { mode: 'sentence', language: 'ru' }, label: 'Practice in a sentence' },
  }] : [];
});

export const RUSSIAN_PAGES: readonly OwnPage[] = [...WRITTEN, ...CONTRASTS];
/** The Easily mixed up chapter, in the sets' order. */
export const RUSSIAN_CONTRAST_PAGES: readonly string[] = CONTRASTS.map((p) => p.id);
