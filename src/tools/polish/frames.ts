import type { FramePattern } from '../frames';

/*
 * Polish's frames (src/tools/frames.ts). After a helper (a modal or a short phrase) the slot takes the verb as its headword,
 * which is its infinitive, so nothing is conjugated. A grammar point's own sentences (`point`, grammarCards.ts) may ask for a
 * form of the word (`form`), read from the note's Forms field as Forms practice reads it.
 * Everyday speech in the first person. Hand-written, and not checked against a live source: a native speaker's look is worth
 * more than the tests here.
 */

/** Places said with na, not do, for going to them, by the word as written (pl.motion: "na with events and open places"): idę na pocztę. For being at them, `beforeWord` makes w na. */
const NA_PLACES = ['poczta', 'dworzec', 'basen', 'lotnisko', 'przystanek', 'peron', 'stacja', 'plaża', 'stadion', 'boisko', 'uniwersytet', 'parking', 'targ', 'rynek', 'plac', 'cmentarz'] as const;

/** Masculine animals, and what is eaten under their name: their accusative is the genitive, "tego kurczaka", not "ten kurczak", so ten and który would be wrong before them. */
const HE_ANIMALS = ['pies', 'piesek', 'szczeniak', 'kot', 'kotek', 'koń', 'królik', 'chomik', 'szczur', 'zając', 'jeleń', 'wilk', 'lis', 'niedźwiedź', 'miś', 'słoń', 'lew', 'tygrys', 'byk', 'baran', 'osioł', 'ptak', 'gołąb', 'orzeł', 'kogut', 'kurczak', 'indyk', 'wąż', 'pająk', 'komar', 'motyl', 'robak', 'krab', 'homar', 'łosoś', 'tuńczyk', 'dorsz', 'pstrąg', 'śledź', 'karp'] as const;

/** Verbs said with by on their end (poszedłby). Listed, since it would go after the się of a reflexive one (uczył się, uczyłby się), and verbs with an object aren't asked there. */
const BY_ENDING = [
  'iść', 'pójść', 'jechać', 'pojechać', 'chodzić', 'jeździć', 'przyjść', 'przychodzić', 'przyjechać', 'przyjeżdżać', 'wyjść', 'wychodzić', 'wyjechać', 'wrócić', 'wracać', 'podróżować', 'uciec', 'skręcić',
  'czekać', 'poczekać', 'zaczekać', 'dzwonić', 'zadzwonić', 'pomagać', 'pomóc', 'pracować', 'odpoczywać', 'odpocząć', 'spać', 'zasnąć', 'usiąść', 'wstać', 'wstawać', 'zostać', 'zostawać', 'mieszkać', 'żyć',
  'pływać', 'biegać', 'tańczyć', 'zatańczyć', 'śpiewać', 'zaśpiewać', 'gotować', 'ugotować', 'grać', 'zagrać', 'czytać', 'przeczytać', 'pisać', 'napisać', 'jeść', 'zjeść', 'pić', 'wypić', 'rozmawiać', 'porozmawiać', 'mówić', 'powiedzieć',
  'pytać', 'zapytać', 'odpowiadać', 'odpowiedzieć', 'słuchać', 'płacić', 'zapłacić', 'zarabiać', 'oszczędzać', 'płakać', 'krzyczeć', 'kłamać', 'skłamać', 'palić', 'zapomnieć', 'zapominać', 'zrozumieć', 'przeprosić', 'świętować', 'marzyć',
] as const;

// "You should" is left out of the plain frames: Polish says it with a form that changes for the listener's gender.
export const POLISH_FRAMES: Readonly<Record<string, FramePattern>> = {
  'planning': { text: 'Zamierzam _', lesson: 'After **zamierzam**, the next verb stays in its infinitive (**Zamierzam zadzwonić**).\n\n**Zamierzać** changes with who is speaking: **zamierzasz**, **zamierza**.', withObject: { text: 'Zamierzam to _' } },
  'can': { text: 'Mogę _', lesson: 'After **mogę**, the next verb stays in its infinitive (**Mogę pomóc**).\n\n**Móc** changes with who is speaking: **możesz**, **może**.', withObject: { text: 'Mogę to _' }, also: [{ text: 'Umiem _', withObject: { text: 'Umiem to _' }, only: ['pływać', 'tańczyć', 'śpiewać', 'gotować', 'grać', 'czytać', 'pisać', 'rysować'], note: 'For a skill you have learned' }] },
  'need-to': { text: 'Muszę _', lesson: 'After **muszę**, the next verb stays in its infinitive (**Muszę iść**).\n\n**Musieć** changes with who is speaking: **musisz**, **musi**.', withObject: { text: 'Muszę to _' } },
  'want-to': { text: 'Chcę _', lesson: 'After **chcę**, the next verb stays in its infinitive (**Chcę jeść**).\n\n**Chcieć** changes with who is speaking: **chcesz**, **chce**.', withObject: { text: 'Chcę to _' } },
  // About a man, so the verb's form doesn't depend on who is speaking: "I" in the past changes with the speaker's gender.
  'he-has': { text: 'On już _', form: 'past · on', point: 'pl.past' },
  // Said of yourself, so the past takes the speaker's gender: zrobiłem or zrobiłam (Speaking about yourself).
  'have-done': { text: 'Już _', form: 'past · ja (m)', point: 'pl.past', speakers: { masculine: { text: 'Już _', form: 'past · ja (m)' }, feminine: { text: 'Już _', form: 'past · ja (f)' } } },
  // Negation and the genitive: a verb that takes the accusative takes the genitive once it has nie (mam kawę, nie mam kawy).
  // An activity in dont-like's slot is a verb, which has no genitive, so only nouns are asked.
  'dont-have': { text: 'Nie mamy _', form: 'genitive · singular', point: 'pl.negation' },
  'i-have-no': { text: 'Nie mam _', form: 'genitive · singular', point: 'pl.negation' },
  'there-is-no': { text: 'Nie ma _', form: 'genitive · singular', point: 'pl.negation' },
  'dont-like': { text: 'Nie lubię _', form: 'genitive · singular', point: 'pl.negation' },
  'favorite': { text: 'To jest mój ulubiony _', lesson: '**Mój** and **ulubiony** both match the word: **To jest mój ulubiony sweter**, **To jest moja ulubiona kawa**, **To jest moje ulubione ciasto**. The pattern picks the endings for the word you are practicing.', english: 'This is my favorite {}.', genders: { m: { text: 'To jest mój ulubiony _' }, f: { text: 'To jest moja ulubiona _' }, n: { text: 'To jest moje ulubione _' } }, also: [{ text: 'To mój ulubiony _', genders: { m: { text: 'To mój ulubiony _' }, f: { text: 'To moja ulubiona _' }, n: { text: 'To moje ulubione _' } } }] },
  'where-is': { text: 'Gdzie jest _?', lesson: 'After **gdzie jest**, the word stays in its basic form: **Gdzie jest dworzec?**' },
  'how-much': { text: 'Ile kosztuje _?', lesson: 'After **ile kosztuje**, the word stays in its basic form: **Ile kosztuje chleb?** For more than one thing, **kosztuje** becomes **kosztują**.' },
  'please-do': { text: 'Proszę _', lesson: 'After **proszę**, the verb stays in its infinitive. It is a polite request: **Proszę usiąść**.', also: [{ text: '_, proszę', form: 'imperative · ty', note: 'To a friend' }] },
  'afraid-of': { text: 'Boję się _', lesson: '**Bać się** takes the genitive, so the word changes: **Boję się psa** (**pies** becomes **psa**).', form: 'genitive · singular' },
  'craving': { text: 'Mam ochotę na _', lesson: '**Mieć ochotę na** takes the accusative: **Mam ochotę na kawę** (**kawa** becomes **kawę**).', form: 'accusative · singular' },
  // The course's grammar (src/tools/courses/polish.ts): czy, and each case after a verb or preposition that takes it.
  // The case is the only thing that changes, so a noun without that form in its Forms field isn't asked.
  'is-this': { text: 'Czy to jest _?', point: 'pl.czy', also: [{ text: 'Czy to _?' }, { text: 'To jest _?' }] },
  'like': { text: 'Lubię _', form: 'accusative · singular', point: 'pl.accusative' },
  'can-i-have': { text: 'Poproszę _', form: 'accusative · singular', point: 'pl.accusative' },
  'thinking-about': { text: 'Myślę o _', form: 'locative · singular', point: 'pl.locative' },
  'talk-about': { text: 'Rozmawiamy o _', form: 'locative · singular', point: 'pl.locative', also: [{ text: 'Mówimy o _' }] },
  'looking-for': { text: 'Szukam _', form: 'genitive · singular', point: 'pl.genitive' },
  'without': { text: 'Bez _, proszę.', form: 'genitive · singular', point: 'pl.genitive', also: [{ text: 'Poproszę bez _' }] },
  'interested-in': { text: 'Interesuję się _', form: 'instrumental · singular', point: 'pl.instrumental' },
  'miss': { text: 'Tęsknię za _', form: 'instrumental · singular', point: 'pl.instrumental' },
  'helping': { text: 'Pomagam _', form: 'dative · singular', point: 'pl.dative' },
  'trust': { text: 'Ufam _', form: 'dative · singular', point: 'pl.dative' },
  // About a man, like he-has, so the point has a sentence before Speaking about yourself is chosen: on by zrobił.
  'he-would-do': { text: 'On by _', form: 'past · on', point: 'pl.conditional', also: [{ text: 'On _by', only: BY_ENDING }] },
  // A verb's aspect decides which of these it fits (`aspect`, from the note's tag): będę takes an imperfective infinitive,
  // a finished action takes a perfective, and a whole day of doing something an imperfective.
  'he-will': { text: 'On będzie _', english: "He'll be {}.", inflect: 'gerund', aspect: 'imperfective', point: 'pl.future', also: [{ text: 'On będzie _', form: 'past · on' }] },
  // A perfective's Forms field lists no present (its present is the future), so its point is said in the past: done, at last.
  'he-did': { text: 'On w końcu _', english: 'He finally {}.', form: 'past · on', aspect: 'perfective', point: 'pl.perfective' },
  'was-doing': { text: 'On cały dzień _', english: 'He was {} all day.', form: 'past · on', aspect: 'imperfective', point: 'pl.imperfective', also: [{ text: 'On _ cały dzień' }] },
  // Said of yourself, so it takes the speaker's gender: chciałbym or chciałabym (Speaking about yourself).
  'id-like-to': { text: 'Chciałbym _', point: 'pl.conditional', speakers: { masculine: { text: 'Chciałbym _' }, feminine: { text: 'Chciałabym _' } }, also: [{ text: 'Ja bym chciał _', speakers: { masculine: { text: 'Ja bym chciał _' }, feminine: { text: 'Ja bym chciała _' } } }] },
  // The goal-led course's other points (src/tools/courses/polish.ts), each said the way its unit needs it.
  'i-am-doing': { text: 'Teraz _', english: "I'm {} now.", form: 'present · ja', aspect: 'imperfective', point: 'pl.present' },
  // Pan or pani with the verb's third person is how you speak to someone you don't know; the English says which.
  'do-you-sir': { text: 'Czy pan _?', form: 'present · on', point: 'pl.formal', also: [{ text: 'Pan _?' }] },
  'do-you-maam': { text: 'Czy pani _?', form: 'present · on', point: 'pl.formal', also: [{ text: 'Pani _?' }] },
  'whose': { text: 'Czyj to _?', point: 'pl.possessive', genders: { m: { text: 'Czyj to _?' }, f: { text: 'Czyja to _?' }, n: { text: 'Czyje to _?' } }, also: [{ text: 'Czyj to jest _?', genders: { m: { text: 'Czyj to jest _?' }, f: { text: 'Czyja to jest _?' }, n: { text: 'Czyje to jest _?' } } }] },
  'this-is-my': { text: 'To jest mój _', point: 'pl.possessive', genders: { m: { text: 'To jest mój _' }, f: { text: 'To jest moja _' }, n: { text: 'To jest moje _' } }, also: [{ text: 'To mój _', genders: { m: { text: 'To mój _' }, f: { text: 'To moja _' }, n: { text: 'To moje _' } } }] },
  'this-is-your': { text: 'To jest twój _', point: 'pl.possessive', genders: { m: { text: 'To jest twój _' }, f: { text: 'To jest twoja _' }, n: { text: 'To jest twoje _' } }, also: [{ text: 'To twój _', genders: { m: { text: 'To twój _' }, f: { text: 'To twoja _' }, n: { text: 'To twoje _' } } }, { text: 'To jest wasz _', genders: { m: { text: 'To jest wasz _' }, f: { text: 'To jest wasza _' }, n: { text: 'To jest wasze _' } }, note: 'To more than one person' }] },
  'this-is-our': { text: 'To jest nasz _', point: 'pl.possessive', genders: { m: { text: 'To jest nasz _' }, f: { text: 'To jest nasza _' }, n: { text: 'To jest nasze _' } }, also: [{ text: 'To nasz _', genders: { m: { text: 'To nasz _' }, f: { text: 'To nasza _' }, n: { text: 'To nasze _' } } }] },
  'vocative-thanks': { text: 'Dziękuję, _!', form: 'vocative · singular', point: 'pl.vocative' },
  // Dwa takes the plural that 2 to 4 take (dwa jabłka); a feminine noun takes dwie.
  'two-of': { text: 'Poproszę dwa _', form: 'nominative · plural', point: 'pl.numbers', genders: { m: { text: 'Poproszę dwa _' }, f: { text: 'Poproszę dwie _' }, n: { text: 'Poproszę dwa _' } }, also: [{ text: 'Dwa _, proszę', genders: { m: { text: 'Dwa _, proszę' }, f: { text: 'Dwie _, proszę' }, n: { text: 'Dwa _, proszę' } } }] },
  'this-is': { text: 'To są _', english: 'These are {}.', inflect: 'plural', form: 'nominative · plural', point: 'pl.plural', also: [{ text: 'To _' }] },
  // The English says how you go, which is what picks the verb.
  'go-to': { text: 'Idę do _', commonNouns: true, english: "I'm walking to the {}.", form: 'genitive · singular', skip: NA_PLACES, point: 'pl.motion' },
  'drive-to': { text: 'Jadę do _', commonNouns: true, form: 'genitive · singular', skip: NA_PLACES, point: 'pl.motion' },
  'think-its': { text: 'Myślę, że to _', point: 'pl.that', also: [{ text: 'Myślę, że to jest _' }] },
  'take-this': { text: 'Wezmę ten _', form: 'accusative · singular', skip: HE_ANIMALS, point: 'pl.demonstratives', genders: { m: { text: 'Wezmę ten _' }, f: { text: 'Wezmę tę _' }, n: { text: 'Wezmę to _' } } },
  // A command not to do something takes the imperfective: nie mów, nie czekaj.
  'dont': { text: 'Nie _!', form: 'imperative · ty', aspect: 'imperfective', point: 'pl.imperative', also: [{ text: 'Proszę nie _', form: null, note: 'More formal' }] },
  'one-must': { text: 'Trzeba _', point: 'pl.impersonal', withObject: { text: 'Trzeba to _' }, also: [{ text: 'Musisz _', withObject: { text: 'Musisz to _' }, note: 'To a friend' }, { text: 'Musi pan _', withObject: { text: 'Musi pan to _' }, note: 'More formal, to a man' }, { text: 'Musi pani _', withObject: { text: 'Musi pani to _' }, note: 'More formal, to a woman' }] },
  'can-here': { text: 'Tu można _', point: 'pl.impersonal', withObject: { text: 'Tu można to _' }, also: [{ text: 'Tu możesz _', withObject: { text: 'Tu możesz to _' }, note: 'To a friend' }, { text: 'Tu może pan _', withObject: { text: 'Tu może pan to _' }, note: 'More formal, to a man' }, { text: 'Tu może pani _', withObject: { text: 'Tu może pani to _' }, note: 'More formal, to a woman' }] },
  'like-most': { text: 'Najbardziej lubię _', form: 'accusative · singular', point: 'pl.superlative' },
  'that-i-like': { text: '_, który lubię', skip: HE_ANIMALS, point: 'pl.relative', genders: { m: { text: '_, który lubię' }, f: { text: '_, którą lubię' }, n: { text: '_, które lubię' } } },
  'because-must': { text: 'Zostaję, bo muszę _', point: 'pl.because', withObject: { text: 'Zostaję, bo muszę to _' }, also: [{ text: 'Zostaję, ponieważ muszę _', withObject: { text: 'Zostaję, ponieważ muszę to _' }, note: 'More formal' }] },
  // Bo can't start the sentence, and ponieważ can.
  'since-must': { text: 'Ponieważ muszę _, zostaję w domu', point: 'pl.because', withObject: { text: 'Ponieważ muszę to _, zostaję w domu' }, also: [{ text: 'Zostaję w domu, bo muszę _', withObject: { text: 'Zostaję w domu, bo muszę to _' }, note: 'Less formal' }] },
  'like-more': { text: 'Bardziej lubię _ niż kawę', form: 'accusative · singular', skip: ['kawa'], point: 'pl.comparative', also: [{ text: 'Wolę _ niż kawę' }] },
  'if-time': { text: 'Jeśli masz czas, możemy _', aspect: 'perfective', point: 'pl.if', withObject: { text: 'Jeśli masz czas, możemy to _' }, also: [{ text: 'Jeśli będziesz miał czas, możemy _', withObject: { text: 'Jeśli będziesz miał czas, możemy to _' }, note: 'To a man' }, { text: 'Jeżeli masz czas, możemy _', withObject: { text: 'Jeżeli masz czas, możemy to _' } }, { text: 'Jeśli ma pan czas, możemy _', withObject: { text: 'Jeśli ma pan czas, możemy to _' }, note: 'More formal, to a man' }] },
  'so-i-can': { text: 'Oszczędzam, żeby _', point: 'pl.purpose', withObject: { text: 'Oszczędzam, żeby to _' }, also: [{ text: 'Oszczędzam, żeby móc _', withObject: { text: 'Oszczędzam, żeby móc to _' } }] },
  // The course's frames: sentences each unit's goal needs, with the case each verb or preposition takes.
  // First and last name, as nazywać się is said; a first name alone is "Mam na imię". The names are only examples.
  'my-name-is': { text: 'Nazywam się _', lesson: '**Nazywam się** gives your first and last name: **Nazywam się Anna Nowak**. For a first name alone, say **Mam na imię Anna**.\n\nThe names here are examples. Say your own too.', names: [{ text: 'Anna Nowak' }, { text: 'Marek Kowalski' }, { text: 'Ewa Wójcik' }, { text: 'Piotr Zieliński' }, { text: 'Kasia Mazur' }] },
  'im-from': { text: 'Jestem z _', lesson: '**Jestem** means "I am". **Z** ("from") takes the genitive: **Jestem z Polski** (**Polska** becomes **Polski**).\n\n**Z** becomes **ze** where it would be hard to say: **Jestem ze Szwecji**.', form: 'genitive · singular' },
  'thanks-for-the': { text: 'Dziękuję za _', lesson: '**Dziękuję za** takes the accusative: **Dziękuję za kawę** (**kawa** becomes **kawę**).', form: 'accusative · singular' },
  'add-too': { text: 'Poproszę też _', lesson: '**Poproszę** takes the accusative: **Poproszę też herbatę** (**herbata** becomes **herbatę**).', form: 'accusative · singular', also: [{ text: 'Chciałbym też _', speakers: { masculine: { text: 'Chciałbym też _' }, feminine: { text: 'Chciałabym też _' } } }] },
  'do-you-have': { text: 'Czy macie _?', lesson: '**Mieć** takes the accusative: **Czy macie herbatę?** (**herbata** becomes **herbatę**).', form: 'accusative · singular', also: [{ text: 'Macie _?' }, { text: 'Czy masz _?', note: 'To a friend' }, { text: 'Czy państwo mają _?', note: 'More formal' }] },
  // "Last week" said on its own, as English does: zeszły agrees with the word.
  'last': { text: 'Zeszły _', lesson: '**Zeszły** means "last" and matches the word\'s gender: **zeszły tydzień**, **zeszła środa**, **zeszłe lato**.', genders: { m: { text: 'Zeszły _' }, f: { text: 'Zeszła _' }, n: { text: 'Zeszłe _' } }, also: [{ text: 'W zeszłym _', form: 'locative · singular', only: ['tydzień', 'miesiąc', 'rok'] }, { text: 'W zeszły _', form: 'accusative · singular', genders: { m: { text: 'W zeszły _' }, f: { text: 'W zeszłą _' } }, only: ['poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota', 'niedziela', 'weekend'] }] },
  'get-to': { text: 'Jak dojść do _?', commonNouns: true, lesson: '**Do** takes the genitive: **Jak dojść do dworca?** (**dworzec** becomes **dworca**).', form: 'genitive · singular', also: [{ text: 'Jak dojść na _?', form: 'accusative · singular', only: NA_PLACES }] },
  'work-at': { text: 'Pracuję w _', lesson: '**W** takes the locative here: **Pracuję w szkole** (**szkoła** becomes **szkole**).', form: 'locative · singular' },
  // Na with the accusative is going out for something: na kawę, na pizzę.
  'shall-we': { text: 'Może pójdziemy na _?', lesson: '**Na** takes the accusative when you go somewhere for something: **Może pójdziemy na kawę?** (**kawa** becomes **kawę**).', english: 'Shall we go for {}?', slot: ['food'], verb: false, form: 'accusative · singular', also: [{ text: 'Pójdziemy na _?' }] },
  'visit': { text: 'Odwiedzę _', lesson: '**Odwiedzić** takes the accusative: **Odwiedzę siostrę** (**siostra** becomes **siostrę**).', form: 'accusative · singular', also: [{ text: 'Idę do _', form: 'genitive · singular', note: 'Going to their place' }] },
  'go-with': { text: 'Idę z _', lesson: '**Z** ("with") takes the instrumental: **Idę z siostrą** (**siostra** becomes **siostrą**).', form: 'instrumental · singular', also: [{ text: 'Jadę z _', note: 'By car, bus or train' }] },
  // A quality word is written in the masculine, so the sentence is about something masculine: jest za drogi.
  'too': { text: 'Jest za _', lesson: '**Za** before an adjective means "too": **Jest za drogi**.' },
  'not-anymore': { text: 'Już nie jest _', lesson: '**Już nie** means "not anymore": **Już nie jest drogi**.' },
  'very': { text: 'Jest bardzo _', lesson: '**Bardzo** before an adjective means "very": **Jest bardzo drogi**.', english: "He's very {}." },
  'allergic': { text: 'Mam alergię na _', lesson: '**Na** takes the accusative here: **Mam alergię na kawę** (**kawa** becomes **kawę**).', form: 'accusative · singular' },
  'how-long': { text: 'Ile się jedzie do _?', lesson: '**Do** takes the genitive: **Ile się jedzie do Krakowa?** (**Kraków** becomes **Krakowa**).', form: 'genitive · singular', also: [{ text: 'Jak długo się jedzie do _?' }, { text: 'Ile się jedzie na _?', form: 'accusative · singular', only: NA_PLACES }] },
  'dont-forget': { text: 'Pamiętaj o _', lesson: '**O** takes the locative here: **Pamiętaj o telefonie** (**telefon** becomes **telefonie**).', form: 'locative · singular', also: [{ text: 'Proszę pamiętać o _', note: 'More formal' }] },
  'been-to': { text: 'Byłeś kiedyś w _?', lesson: '**W** takes the locative: **Byłeś kiedyś w Krakowie?** (**Kraków** becomes **Krakowie**). To a woman, say **Byłaś**.', form: 'locative · singular', also: [{ text: 'Czy byłeś kiedyś w _?' }, { text: 'Byłaś kiedyś w _?', note: 'To a woman' }, { text: 'Był pan kiedyś w _?', note: 'More formal, to a man' }] },
  'should': { text: 'Powinieneś _', lesson: 'After **powinieneś**, the next verb stays in its infinitive (**Powinieneś odpocząć**). To a woman, say **powinnaś**.', withObject: { text: 'Powinieneś to _' }, also: [{ text: 'Powinnaś _', withObject: { text: 'Powinnaś to _' }, note: 'To a woman' }, { text: 'Powinien pan _', withObject: { text: 'Powinien pan to _' }, note: 'More formal, to a man' }, { text: 'Powinna pani _', withObject: { text: 'Powinna pani to _' }, note: 'More formal, to a woman' }] },
  'hate': { text: 'Nienawidzę _', lesson: '**Nienawidzić** takes the genitive: **Nienawidzę poniedziałku** (**poniedziałek** becomes **poniedziałku**).', form: 'genitive · singular' },
  'worried': { text: 'Martwię się o _', lesson: '**Martwić się o** takes the accusative: **Martwię się o siostrę** (**siostra** becomes **siostrę**).', form: 'accusative · singular' },
  // About a man, like he-has, so a course unit has its card before Speaking about yourself is chosen.
  'proud-of': { text: 'On jest dumny z _', lesson: '**Dumny z** takes the genitive: **On jest dumny z syna** (**syn** becomes **syna**).', english: "He's proud of {}.", form: 'genitive · singular' },
  'wish-you': { text: 'Życzę ci _', lesson: '**Życzyć** takes the genitive for what you wish: **Życzę ci szczęścia** (**szczęście** becomes **szczęścia**).', form: 'genitive · singular', also: [{ text: 'Życzę panu _', note: 'More formal, to a man' }, { text: 'Życzę pani _', note: 'More formal, to a woman' }, { text: 'Życzę wam _', note: 'To more than one person' }] },
  // The frame's English names Thai; asked in Polish it is the same question about Polish.
  'call-in-thai': { text: 'Jak się mówi po polsku _?', lesson: '**Jak się mówi po polsku** asks how to say something in Polish. **Po polsku** means "in Polish".', english: 'What do you call the {} in Polish?', also: [{ text: 'Jak się mówi _ po polsku?' }] },
  'just': { text: 'On właśnie _', lesson: '**Właśnie** plus the past tense means "just did": **On właśnie wyszedł**. The past tense changes with gender: **ona właśnie wyszła**.', english: "He's just {}.", form: 'past · on', aspect: 'perfective' },
  'almost': { text: 'On prawie _', lesson: '**Prawie** plus the past tense means "almost did": **On prawie upadł**. The past tense changes with gender: **ona prawie upadła**.', english: "He's almost {}.", form: 'past · on', aspect: 'perfective' },
};
