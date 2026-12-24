import { POLISH_CONTRAST_PAGES, POLISH_PAGES } from './polishPages';
import type { GrammarBook } from './types';

/**
 * The Polish grammar book: what's in it and in what order. Every Polish point of the catalog is in one chapter, once
 * (tests/tools/grammarBook/book.test.ts), beside the book's own pages.
 */
export const POLISH_BOOK: GrammarBook = {
  language: 'pl',
  cover: 'Polski',
  pages: POLISH_PAGES,
  chapters: [
    { name: 'Sounds and spelling', pages: ['pl.book.sounds', 'pl.book.stress', 'pl.book.spelling'] },
    { name: 'Nouns', pages: ['pl.book.gender', 'pl.plural', 'pl.vocative'] },
    { name: 'Cases', pages: ['pl.book.cases', 'pl.accusative', 'pl.genitive', 'pl.negation', 'pl.locative', 'pl.instrumental', 'pl.dative', 'pl.book.governors'] },
    { name: 'Describing things', pages: ['pl.book.adjectives', 'pl.possessive', 'pl.demonstratives', 'pl.comparative', 'pl.superlative'] },
    { name: 'Pronouns', pages: ['pl.book.pronouns', 'pl.formal', 'pl.book.sie'] },
    { name: 'Verbs', pages: ['pl.present', 'pl.past', 'pl.future', 'pl.imperfective', 'pl.perfective', 'pl.modals', 'pl.imperative', 'pl.conditional', 'pl.motion', 'pl.impersonal'] },
    { name: 'Building a sentence', pages: ['pl.czy', 'pl.book.question-words', 'pl.book.word-order', 'pl.that', 'pl.because', 'pl.if', 'pl.purpose', 'pl.relative'] },
    { name: 'Numbers and time', pages: ['pl.numbers', 'pl.book.time', 'pl.book.dates'] },
    { name: 'Easily mixed up', pages: POLISH_CONTRAST_PAGES },
  ],
  firstOpen: 'Cases',
  lookUp: {
    search: 'Search, or type a form, e.g. okna',
    field: 'A word, a form or an ending',
    empty: 'A word, a form of it, or an ending after a hyphen.',
    examples: ['okna', 'mamie', 'córek', '-ach', 'bez'],
    nothing: "No word in your deck has this form, and it isn't in the name of a page.",
    title: 'Look up a Polish form or ending',
  },
  goals: [
    { name: 'People and things', rows: [
      { goal: 'Say you have something', example: 'Mam psa.', page: 'pl.accusative' },
      { goal: "Say you don't have it", example: 'Nie mam czasu.', page: 'pl.negation' },
      { goal: 'Say whose it is', example: 'To mój brat.', page: 'pl.possessive' },
      { goal: 'Say how many', example: 'Pięć kotów.', page: 'pl.numbers' },
      { goal: 'Say what something is like', example: 'To jest dobra kawa.', page: 'pl.book.adjectives' },
    ] },
    { name: 'Places', rows: [
      { goal: 'Say where something is', example: 'Książka leży na stole.', page: 'pl.locative' },
      { goal: "Say where you're going", example: 'Idę do sklepu.', page: 'pl.motion' },
    ] },
    { name: 'Asking', rows: [
      { goal: 'Ask a yes or no question', example: 'Czy masz czas?', page: 'pl.czy' },
      { goal: 'Ask who, what or where', example: 'Gdzie mieszkasz?', page: 'pl.book.question-words' },
      { goal: 'Order something', example: 'Poproszę kawę.', page: 'pl.accusative' },
      { goal: 'Talk politely to a stranger', example: 'Skąd pani jest?', page: 'pl.formal' },
      { goal: 'Tell someone what to do', example: 'Pokrój cebulę.', page: 'pl.imperative' },
    ] },
    { name: 'Time', rows: [
      { goal: 'Say what time it is', example: 'Jest druga.', page: 'pl.book.time' },
      { goal: 'Say what you did', example: 'Wczoraj czytaliśmy.', page: 'pl.past' },
      { goal: "Say what you'll be doing", example: 'Będę czytać.', page: 'pl.future' },
    ] },
    { name: 'Reasons and plans', rows: [
      { goal: 'Give a reason', example: 'Nie przyszedł, bo był chory.', page: 'pl.because' },
      { goal: 'Say what you think', example: 'Myślę, że to dobry pomysł.', page: 'pl.that' },
      { goal: 'Say what happens if', example: 'Jeśli będzie ładnie, pójdziemy na spacer.', page: 'pl.if' },
      { goal: 'Say what you want or have to do', example: 'Muszę już iść.', page: 'pl.modals' },
    ] },
  ],
  cases: [
    {
      case: 'nominative', pluralPage: 'pl.plural',
      use: 'Who or what does it',
      one: 'The word as a dictionary lists it.',
      many: 'Most masculine and feminine nouns take **-y** or **-i**, or **-e** after a soft consonant. Neuter ones take **-a**. The consonant often changes for a group with a man in it: **studenci**, **Polacy**.',
    },
    {
      case: 'genitive', page: 'pl.genitive',
      use: "Of, and what there isn't", after: 'After do, od, bez, dla, u',
      uses: [
        { what: 'Whose something is, or "of"', text: 'dom brata', english: "my brother's house" },
        { what: 'After a negative', text: 'Nie mam czasu.', english: "I don't have time." },
        { what: 'After five and up, and words for amounts', text: 'pięć minut', english: 'five minutes' },
      ],
      one: 'Nouns ending in -a take **-y** or **-i**, and so do feminine ones ending in a consonant. Neuter ones take **-a**. Of the masculine ones, people and animals take **-a** and things take **-a** or **-u**, so learn it with the word.',
      many: 'Nouns ending in a vowel usually lose it, and an e can slip in: **okien**, **córek**. Most of the rest take **-ów**, or **-y** or **-i** after a soft consonant: **kotów**, **lekarzy**.',
    },
    {
      case: 'dative', page: 'pl.dative',
      use: 'To or for someone', after: 'After dzięki, przeciwko',
      uses: [
        { what: 'Who gets something', text: 'Daję bratu książkę.', english: "I'm giving my brother the book." },
        { what: 'Who feels something', text: 'Jest mi zimno.', english: "I'm cold." },
        { what: 'Who you help, thank or believe', text: 'Pomagam siostrze.', english: "I'm helping my sister." },
      ],
      one: 'Masculine nouns mostly take **-owi**, and a few take **-u**: **bratu**, **ojcu**, **psu**, **kotu**. Neuter ones take **-u**. Nouns ending in -a, and other feminine ones, look the same as in the locative.',
      many: 'Always **-om**.',
    },
    {
      case: 'accusative', page: 'pl.accusative',
      use: 'What the action is done to', after: 'After przez, and na for where to',
      uses: [
        { what: 'What the action is done to', text: 'Czytam książkę.', english: "I'm reading a book." },
        { what: "Where you're going, after na", text: 'Idę na pocztę.', english: "I'm going to the post office." },
        { what: 'What you pay or thank someone for, after za', text: 'Dziękuję za kawę.', english: 'Thank you for the coffee.' },
        { what: 'For how long', text: 'Czekam już godzinę.', english: "I've been waiting for an hour." },
      ],
      one: 'Nouns ending in -a take **-ę**. Masculine people and animals take **-a**, as in the genitive. Everything else stays as it is, except **pani**, which becomes **panią**.',
      many: 'The same as the nominative, except for a group with a man in it, which looks like the genitive: **widzę studentów**.',
    },
    {
      case: 'instrumental', page: 'pl.instrumental',
      use: 'With, by means of', after: 'After z, nad, pod, przed, za',
      uses: [
        { what: 'What you do something with, or travel by', text: 'Jadę autobusem.', english: "I'm going by bus." },
        { what: "Who you're with, after z", text: 'Idę z bratem do kina.', english: "I'm going to the movies with my brother." },
        { what: 'What someone is, after być', text: 'Jestem lekarzem.', english: "I'm a doctor." },
        { what: 'Where something is, after pod, nad, przed or za', text: 'Kot śpi pod stołem.', english: 'The cat is sleeping under the table.' },
      ],
      one: 'Nouns ending in -a, and other feminine ones, take **-ą**. The rest take **-em**, or **-iem** after k and g: **mlekiem**.',
      many: 'Almost always **-ami**. A few take **-mi**: **ludźmi**, **dziećmi**, **pieniędzmi**.',
    },
    {
      case: 'locative', page: 'pl.locative',
      use: 'Where, and what about', after: 'After w, na, o, przy, po',
      uses: [
        { what: 'Where something is, after w, na or przy', text: 'Książka leży na stole.', english: 'The book is on the table.' },
        { what: 'What you talk or think about, after o', text: 'Mówimy o bracie.', english: "We're talking about my brother." },
        { what: 'After something, with po', text: 'Po obiedzie idziemy na spacer.', english: 'After lunch we go for a walk.' },
      ],
      one: 'Most nouns take **-e**, and the consonant before it changes: **stole**, **szkole**, **córce**. Masculine and neuter ones take **-u** after k, g, ch or a soft consonant: **parku**, **mleku**, **morzu**. So do dom, syn and pan: **domu**, **synu**, **panu**. Feminine ones after a soft consonant take **-i** or **-y**: **kuchni**, **nocy**.',
      many: 'Always **-ach**, except in three countries: **w Niemczech** (Germany), **na Węgrzech** (Hungary) and **we Włoszech** (Italy).',
    },
    {
      case: 'vocative', page: 'pl.vocative',
      use: 'Calling someone',
      one: 'Nouns ending in -a take **-o**, or **-u** in a pet name: **mamo**, **babciu**, **Kasiu**. Masculine ones mostly look like the locative: **bracie**, **synu**. **Pan** becomes **panie**. Neuter ones stay as they are.',
      many: 'The same as the nominative.',
    },
  ],
  keywords: {
    'pl.book.pronouns': words('ja mnie mi mną ty cię ciebie ci tobie tobą on go jego niego mu jemu niemu nim ona ją nią jej niej ono je my nas nam nami wy was wam wami oni one ich nich im nimi'),
    'pl.formal': words('pan pani państwo pana panu panem panią państwa państwu'),
    'pl.book.sie': words('się'),
    'pl.book.question-words': words('co kto gdzie dokąd skąd kiedy dlaczego jak ile który jaki czyj kogo czego komu czemu kim czym'),
    'pl.possessive': words('mój moja moje moi mojego mojej moim moją moich moimi twój twoja twoje twoi twojego twojej nasz nasza nasze nasi wasz wasza wasze swój swoja swoje swojego jego jej ich'),
    'pl.demonstratives': words('ten ta to te ci tego tej tę tym tą tych tamten tamta tamto tamte'),
    'pl.negation': ['nie', 'nie ma', 'nie było', 'nie będzie'],
    'pl.book.word-order': words('nie nikt nic nigdy'),
    'pl.modals': words('chcę chcesz chce muszę musisz musi mogę możesz może chcieć musieć móc'),
    'pl.impersonal': words('trzeba można warto wolno'),
    'pl.future': words('będę będziesz będzie będziemy będziecie będą'),
    'pl.conditional': words('by bym byś byśmy'),
    'pl.czy': words('czy'),
    'pl.that': words('że'),
    'pl.because': words('bo ponieważ'),
    'pl.if': words('jeśli jeżeli'),
    'pl.purpose': words('żeby aby'),
    'pl.relative': words('który która które którzy którego której którym którą których'),
    'pl.comparative': words('niż od bardziej lepszy lepiej'),
    'pl.superlative': words('naj najlepszy najlepiej'),
    'pl.motion': words('iść chodzić jechać jeździć pójść pojechać idę jadę'),
    'pl.numbers': words('dwa dwie dwóch trzy trzech cztery czterech pięć pięciu dwoje dużo mało kilka kilo'),
  },
};

/** A line of words, as a list. */
function words(line: string): readonly string[] {
  return line.split(' ');
}
