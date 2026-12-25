import { RUSSIAN_CONTRAST_PAGES, RUSSIAN_PAGES } from './russianPages';
import type { GrammarBook } from './types';

/**
 * The Russian grammar book: what's in it and in what order. Every Russian point of the catalog is in one chapter, once
 * (tests/tools/grammarBook/book.test.ts), beside the book's own pages. Its Russian is written plain and shown with the
 * stress marked (src/tools/russian/stress.ts).
 */
export const RUSSIAN_BOOK: GrammarBook = {
  language: 'ru',
  cover: 'Русский',
  pages: RUSSIAN_PAGES,
  chapters: [
    { name: 'Letters and sounds', pages: ['ru.book.sounds', 'ru.book.stress', 'ru.book.spelling'] },
    { name: 'Nouns', pages: ['ru.book.gender', 'ru.plural'] },
    { name: 'Cases', pages: ['ru.book.cases', 'ru.accusative', 'ru.genitive', 'ru.there_isnt', 'ru.prepositional', 'ru.instrumental', 'ru.dative', 'ru.book.governors'] },
    { name: 'Describing things', pages: ['ru.book.adjectives', 'ru.book.short', 'ru.possessive', 'ru.demonstratives', 'ru.comparative', 'ru.superlative'] },
    { name: 'Pronouns', pages: ['ru.book.pronouns', 'ru.formal', 'ru.book.svoy'] },
    { name: 'Verbs', pages: ['ru.book.pairs', 'ru.imperfective', 'ru.perfective', 'ru.present', 'ru.past', 'ru.future', 'ru.book.sya', 'ru.imperative', 'ru.conditional', 'ru.gerund'] },
    { name: 'Going places', pages: ['ru.book.going', 'ru.motion', 'ru.motion_often'] },
    { name: 'Sentences without "I"', pages: ['ru.have', 'ru.feel', 'ru.hurts', 'ru.impersonal'] },
    { name: 'Building a sentence', pages: ['ru.to_be', 'ru.ne', 'ru.book.question-words', 'ru.book.word-order', 'ru.that', 'ru.because', 'ru.if', 'ru.purpose', 'ru.relative'] },
    { name: 'Numbers and time', pages: ['ru.numbers', 'ru.book.time', 'ru.book.dates'] },
    { name: 'Easily mixed up', pages: RUSSIAN_CONTRAST_PAGES },
  ],
  firstOpen: 'Cases',
  lookUp: {
    search: 'Search, or type a form, e.g. друзей',
    field: 'A word, a form or an ending',
    empty: 'A word, a form of it, or an ending after a hyphen.',
    examples: ['весны', 'друзей', 'колец', '-ах', 'без'],
    nothing: "No word in your deck has this form, and it isn't in the name of a page.",
    title: 'Look up a Russian form or ending',
  },
  goals: [
    { name: 'People and things', rows: [
      { goal: 'Say you have something', example: 'У меня есть сестра.', english: 'I have a sister.', page: 'ru.have' },
      { goal: "Say you don't have it", example: 'У меня нет времени.', english: "I don't have time.", page: 'ru.there_isnt' },
      { goal: 'Say whose it is', example: 'Это мой брат.', english: 'This is my brother.', page: 'ru.possessive' },
      { goal: 'Say how many', example: 'пять билетов', english: 'five tickets', page: 'ru.numbers' },
      { goal: 'Say what you need', example: 'Мне нужен билет.', english: 'I need a ticket.', page: 'ru.book.short' },
    ] },
    { name: 'Places', rows: [
      { goal: 'Say where something is', example: 'Книга лежит на столе.', english: 'The book is on the table.', page: 'ru.prepositional' },
      { goal: "Say where you're going", example: 'Я иду в магазин.', english: "I'm walking to the store.", page: 'ru.motion' },
      { goal: 'Say where you go often', example: 'Каждое лето мы ездим на море.', english: 'Every summer we go to the seaside.', page: 'ru.motion_often' },
    ] },
    { name: 'How you are', rows: [
      { goal: 'Say how you feel', example: 'Мне холодно.', english: "I'm cold.", page: 'ru.feel' },
      { goal: 'Say what hurts', example: 'У меня болит голова.', english: 'My head hurts.', page: 'ru.hurts' },
      { goal: 'Say you have to', example: 'Мне надо работать.', english: 'I have to work.', page: 'ru.impersonal' },
    ] },
    { name: 'When', rows: [
      { goal: 'Say what you were doing', example: 'Он весь вечер читал.', english: 'He was reading all evening.', page: 'ru.imperfective' },
      { goal: 'Say you got it done', example: 'Она прочитала книгу.', english: 'She read the book.', page: 'ru.perfective' },
      { goal: "Say what you'll do", example: 'Я позвоню завтра.', english: "I'll call tomorrow.", page: 'ru.perfective' },
    ] },
    { name: 'Reasons and opinions', rows: [
      { goal: 'Say what you think', example: 'Я думаю, что это хорошая идея.', english: "I think it's a good idea.", page: 'ru.that' },
      { goal: 'Give a reason', example: 'Она устала, потому что много работает.', english: "She's tired because she works a lot.", page: 'ru.because' },
      { goal: 'Say what happens if', example: 'Если будет дождь, мы останемся дома.', english: "If it rains, we'll stay home.", page: 'ru.if' },
    ] },
  ],
  cases: [
    {
      case: 'nominative', pluralPage: 'ru.plural',
      use: 'Who or what does it',
      one: 'The word as a dictionary lists it.',
      many: 'Masculine and feminine nouns mostly take **-ы** or **-и**, and neuter ones **-а** or **-я**. Some masculine ones take a stressed **-а**: **дома́**, **города́**.',
    },
    {
      case: 'genitive', page: 'ru.genitive',
      use: "Of, and what there isn't", after: 'After у, из, от, без, для, до, после',
      uses: [
        { what: 'Whose something is, or "of"', text: 'книга брата', english: "my brother's book" },
        { what: "What there isn't", text: 'У меня нет времени.', english: "I don't have time." },
        { what: 'After five and up, and words for amounts', text: 'пять минут', english: 'five minutes' },
        { what: 'Who or what something is compared with', text: 'Она старше брата.', english: "She's older than her brother." },
      ],
      one: 'Masculine and neuter nouns take **-а** or **-я**. Feminine ones take **-ы** or **-и**.',
      many: 'Masculine nouns mostly take **-ов**, or **-ей** after a soft consonant. Feminine and neuter ones usually lose their ending, and an о or е can slip in.',
    },
    {
      case: 'dative', page: 'ru.dative',
      use: 'To or for someone', after: 'After к, по',
      uses: [
        { what: 'Who gets something', text: 'Я дал брату книгу.', english: 'I gave my brother the book.' },
        { what: 'Who feels or needs something', text: 'Мне холодно.', english: "I'm cold." },
        { what: 'How old someone is', text: 'Ей двадцать лет.', english: "She's twenty." },
        { what: 'Who you help, call or believe', text: 'Я помогаю сестре.', english: "I'm helping my sister." },
      ],
      one: 'Masculine and neuter nouns take **-у** or **-ю**. Feminine ones take **-е**, or **-и** when they end in -ь or -ия.',
      many: 'Always **-ам** or **-ям**.',
    },
    {
      case: 'accusative', page: 'ru.accusative',
      use: 'What the action is done to', after: 'After в and на for where to, через, про',
      uses: [
        { what: 'What the action is done to', text: 'Я читаю книгу.', english: "I'm reading a book." },
        { what: "Where you're going, after в or на", text: 'Я иду в школу.', english: "I'm going to school." },
        { what: 'A day of the week, after в', text: 'В субботу мы работаем.', english: "We're working on Saturday." },
        { what: 'For how long', text: 'Он работал всю неделю.', english: 'He worked all week.' },
      ],
      one: 'Nouns ending in -а or -я take **-у** or **-ю**. Masculine people and animals take **-а** or **-я**, as in the genitive. Everything else stays as it is.',
      many: 'The same as the nominative for things, and as the genitive for people and animals: **я вижу друзей**.',
    },
    {
      case: 'instrumental', page: 'ru.instrumental',
      use: 'With, by means of', after: 'After с, над, под, перед, за, между',
      uses: [
        { what: 'What you do something with', text: 'Я пишу ручкой.', english: "I'm writing with a pen." },
        { what: "Who you're with, after с", text: 'Я иду в кино с братом.', english: "I'm going to the movies with my brother." },
        { what: 'What someone was or became', text: 'Он стал врачом.', english: 'He became a doctor.' },
        { what: 'Where something is, after под, над, перед or за', text: 'Кошка спит под столом.', english: 'The cat is sleeping under the table.' },
        { what: 'The season or the part of the day', text: 'Летом мы ездим на море.', english: 'In the summer we go to the seaside.' },
      ],
      one: 'Masculine and neuter nouns take **-ом** or **-ем**. Nouns ending in -а or -я take **-ой** or **-ей**, and feminine ones in -ь take **-ью**: **ночью**.',
      many: 'Almost always **-ами** or **-ями**. A few take **-ьми**: **людьми**, **детьми**.',
    },
    {
      case: 'prepositional', page: 'ru.prepositional',
      use: 'Where, and what about', after: 'After в, на, о, при',
      uses: [
        { what: 'Where something is, after в or на', text: 'Книга лежит на столе.', english: 'The book is on the table.' },
        { what: 'What you talk or think about, after о', text: 'Мы говорим о погоде.', english: "We're talking about the weather." },
        { what: 'In a month or a year, after в', text: 'Они приехали в мае.', english: 'They came in May.' },
      ],
      one: 'Most nouns take **-е**. Feminine ones in -ь, and any in -ия, -ие or -ий, take **-и**: **в тетради**, **в России**. A few masculine ones take a stressed **-у** after в and на: **в лесу**, **на полу**.',
      many: 'Always **-ах** or **-ях**.',
    },
  ],
  keywords: {
    'ru.book.stress': words('ударение'),
    'ru.book.pronouns': words('я меня мне мной ты тебя тебе тобой он его него ему нему им ним нём она её неё ей ней оно мы нас нам нами вы вас вам вами они их них ими ними'),
    'ru.formal': words('ты вы здравствуйте привет'),
    'ru.book.svoy': words('свой своя своё свои своего своей своему свою своим своих себя себе собой'),
    'ru.possessive': words('мой моя моё мои моего моей моему мою моим моих твой твоя твоё твои наш наша наше наши ваш ваша ваше ваши чей чья чьё чьи его её их'),
    'ru.demonstratives': words('этот эта это эти этого этой этому эту этим этих тот та то те того той тому ту тем тех'),
    'ru.comparative': words('чем более менее лучше хуже больше меньше старше'),
    'ru.superlative': words('самый самая самое самые лучший худший'),
    'ru.book.short': words('рад рада рады готов готова готовы нужен нужна нужны нужно должен должна должно должны занят занята'),
    'ru.book.question-words': words('что кто где куда откуда когда почему зачем как сколько какой какая какое какие чей кого чего кому чему кем чем ком чём'),
    'ru.book.word-order': words('не никто ничего никогда'),
    'ru.ne': words('не нет'),
    'ru.there_isnt': ['нет', 'не было', 'не будет'],
    'ru.have': ['есть', 'у меня', 'у тебя', 'у него', 'у неё', 'у нас', 'у вас', 'у них'],
    'ru.feel': words('холодно жарко тепло скучно грустно'),
    'ru.hurts': words('болит болят болеть'),
    'ru.impersonal': words('надо нужно можно нельзя'),
    'ru.to_be': words('это быть был была было были'),
    'ru.future': words('буду будешь будет будем будете будут'),
    'ru.conditional': words('бы б'),
    'ru.imperative': words('давай давайте'),
    'ru.book.sya': words('-ся -сь'),
    'ru.book.going': words('идти ходить ехать ездить пойти поехать прийти приходить приехать приезжать уйти уходить уехать уезжать войти выйти подойти перейти дойти зайти'),
    'ru.motion': words('идти ехать иду идёшь идёт идём идёте идут еду едешь едет едем едете едут шёл шла домой'),
    'ru.motion_often': words('ходить ездить хожу ходишь ходит ходим ходите ходят езжу ездишь ездит ездим ездите ездят'),
    'ru.that': words('что'),
    'ru.because': ['потому что', 'почему', 'поэтому', 'из-за', 'так как'],
    'ru.if': words('если ли'),
    'ru.purpose': words('чтобы'),
    'ru.relative': words('который которая которое которые которого которой которую котором которых'),
    'ru.numbers': words('два две три четыре пять много мало сколько несколько'),
    'ru.book.time': words('час часа часов половина четверть минут утра дня вечера ночи'),
    'ru.book.dates': words('понедельник вторник среда четверг пятница суббота воскресенье число году'),
  },
};

/** A line of words, as a list. */
function words(line: string): readonly string[] {
  return line.split(' ');
}
