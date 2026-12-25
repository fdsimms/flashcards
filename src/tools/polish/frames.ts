import type { FramePattern } from '../frames';

/*
 * Polish's frames (src/tools/frames.ts). After a helper (a modal or a short phrase) the slot takes the verb as its headword,
 * which is its infinitive, so nothing is conjugated. A grammar point's own sentences (`point`, grammarCards.ts) may ask for a
 * form of the word (`form`), read from the note's Forms field as Forms practice reads it.
 * Everyday speech in the first person. Hand-written, and not checked against a live source: a native speaker's look is worth
 * more than the tests here.
 */

// "You should" is left out of the plain frames: Polish says it with a form that changes for the listener's gender.
export const POLISH_FRAMES: Readonly<Record<string, FramePattern>> = {
  'planning': { text: 'Zamierzam _', lesson: 'After **zamierzam**, the next verb stays in its infinitive (**Zamierzam zadzwonić**).\n\n**Zamierzać** changes with who is speaking: **zamierzasz**, **zamierza**.', withObject: { text: 'Zamierzam to _' } },
  'can': { text: 'Mogę _', lesson: 'After **mogę**, the next verb stays in its infinitive (**Mogę pomóc**).\n\n**Móc** changes with who is speaking: **możesz**, **może**.', withObject: { text: 'Mogę to _' } },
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
  // The noun left unsaid after ulubiony, as in speech ("Kawa to moja ulubiona").
  'favorite': { text: '_ to mój ulubiony', lesson: '**Mój ulubiony** matches the word\'s gender: **Kawa to moja ulubiona**, **Ciasto to moje ulubione**. The pattern picks the ending for the word you are practicing.', genders: { m: { text: '_ to mój ulubiony' }, f: { text: '_ to moja ulubiona' }, n: { text: '_ to moje ulubione' } } },
  'where-is': { text: 'Gdzie jest _?', lesson: 'After **gdzie jest**, the word stays in its basic form: **Gdzie jest dworzec?**' },
  'how-much': { text: 'Ile kosztuje _?', lesson: 'After **ile kosztuje**, the word stays in its basic form: **Ile kosztuje chleb?** For more than one thing, **kosztuje** becomes **kosztują**.' },
  'please-do': { text: 'Proszę _', lesson: 'After **proszę**, the verb stays in its infinitive. It is a polite request: **Proszę usiąść**.' },
  'afraid-of': { text: 'Boję się _', lesson: '**Bać się** takes the genitive, so the word changes: **Boję się psa** (**pies** becomes **psa**).', form: 'genitive · singular' },
  'craving': { text: 'Mam ochotę na _', lesson: '**Mieć ochotę na** takes the accusative: **Mam ochotę na kawę** (**kawa** becomes **kawę**).', form: 'accusative · singular' },
  // The course's grammar (src/tools/courses/polish.ts): czy, and each case after a verb or preposition that takes it.
  // The case is the only thing that changes, so a noun without that form in its Forms field isn't asked.
  'is-this': { text: 'Czy to jest _?', point: 'pl.czy' },
  'like': { text: 'Lubię _', form: 'accusative · singular', point: 'pl.accusative' },
  'can-i-have': { text: 'Poproszę _', form: 'accusative · singular', point: 'pl.accusative' },
  'thinking-about': { text: 'Myślę o _', form: 'locative · singular', point: 'pl.locative' },
  'talk-about': { text: 'Rozmawiamy o _', form: 'locative · singular', point: 'pl.locative' },
  'looking-for': { text: 'Szukam _', form: 'genitive · singular', point: 'pl.genitive' },
  'without': { text: 'Bez _, proszę.', form: 'genitive · singular', point: 'pl.genitive' },
  'interested-in': { text: 'Interesuję się _', form: 'instrumental · singular', point: 'pl.instrumental' },
  'miss': { text: 'Tęsknię za _', form: 'instrumental · singular', point: 'pl.instrumental' },
  'helping': { text: 'Pomagam _', form: 'dative · singular', point: 'pl.dative' },
  'trust': { text: 'Ufam _', form: 'dative · singular', point: 'pl.dative' },
  // About a man, like he-has, so the point has a sentence before Speaking about yourself is chosen: on by zrobił.
  'he-would-do': { text: 'On by _', form: 'past · on', point: 'pl.conditional' },
  // A verb's aspect decides which of these it fits (`aspect`, from the note's tag): będę takes an imperfective infinitive,
  // a finished action takes a perfective, and a whole day of doing something an imperfective.
  'he-will': { text: 'On będzie _', english: "He'll be {}.", inflect: 'gerund', aspect: 'imperfective', point: 'pl.future' },
  // A perfective's Forms field lists no present (its present is the future), so its point is said in the past: done, at last.
  'he-did': { text: 'On w końcu _', english: 'He finally {}.', form: 'past · on', aspect: 'perfective', point: 'pl.perfective' },
  'was-doing': { text: 'On cały dzień _', english: 'He was {} all day.', form: 'past · on', aspect: 'imperfective', point: 'pl.imperfective' },
  // Said of yourself, so it takes the speaker's gender: chciałbym or chciałabym (Speaking about yourself).
  'id-like-to': { text: 'Chciałbym _', point: 'pl.conditional', speakers: { masculine: { text: 'Chciałbym _' }, feminine: { text: 'Chciałabym _' } } },
  // The goal-led course's other points (src/tools/courses/polish.ts), each said the way its unit needs it.
  'i-am-doing': { text: 'Teraz _', english: "I'm {} now.", form: 'present · ja', aspect: 'imperfective', point: 'pl.present' },
  // Pan or pani with the verb's third person is how you speak to someone you don't know; the English says which.
  'do-you-sir': { text: 'Czy pan _?', form: 'present · on', point: 'pl.formal' },
  'do-you-maam': { text: 'Czy pani _?', form: 'present · on', point: 'pl.formal' },
  'whose': { text: 'Czyj to _?', point: 'pl.possessive', genders: { m: { text: 'Czyj to _?' }, f: { text: 'Czyja to _?' }, n: { text: 'Czyje to _?' } } },
  'this-is-my': { text: 'To jest mój _', point: 'pl.possessive', genders: { m: { text: 'To jest mój _' }, f: { text: 'To jest moja _' }, n: { text: 'To jest moje _' } } },
  'this-is-your': { text: 'To jest twój _', point: 'pl.possessive', genders: { m: { text: 'To jest twój _' }, f: { text: 'To jest twoja _' }, n: { text: 'To jest twoje _' } } },
  'this-is-our': { text: 'To jest nasz _', point: 'pl.possessive', genders: { m: { text: 'To jest nasz _' }, f: { text: 'To jest nasza _' }, n: { text: 'To jest nasze _' } } },
  'vocative-thanks': { text: 'Dziękuję, _!', form: 'vocative · singular', point: 'pl.vocative' },
  // Dwa takes the plural that 2 to 4 take (dwa jabłka); a feminine noun takes dwie.
  'two-of': { text: 'Poproszę dwa _', form: 'nominative · plural', point: 'pl.numbers', genders: { m: { text: 'Poproszę dwa _' }, f: { text: 'Poproszę dwie _' }, n: { text: 'Poproszę dwa _' } } },
  'this-is': { text: 'To są _', english: 'These are {}.', inflect: 'plural', form: 'nominative · plural', point: 'pl.plural' },
  // The English says how you go, which is what picks the verb.
  'go-to': { text: 'Idę do _', commonNouns: true, english: "I'm walking to the {}.", form: 'genitive · singular', point: 'pl.motion' },
  'drive-to': { text: 'Jadę do _', commonNouns: true, form: 'genitive · singular', point: 'pl.motion' },
  'think-its': { text: 'Myślę, że to _', point: 'pl.that' },
  'take-this': { text: 'Wezmę ten _', form: 'accusative · singular', point: 'pl.demonstratives', genders: { m: { text: 'Wezmę ten _' }, f: { text: 'Wezmę tę _' }, n: { text: 'Wezmę to _' } } },
  // A command not to do something takes the imperfective: nie mów, nie czekaj.
  'dont': { text: 'Nie _!', form: 'imperative · ty', aspect: 'imperfective', point: 'pl.imperative' },
  'one-must': { text: 'Trzeba _', point: 'pl.impersonal', withObject: { text: 'Trzeba to _' } },
  'can-here': { text: 'Tu można _', point: 'pl.impersonal', withObject: { text: 'Tu można to _' } },
  'like-most': { text: 'Najbardziej lubię _', form: 'accusative · singular', point: 'pl.superlative' },
  'that-i-like': { text: '_, który lubię', point: 'pl.relative', genders: { m: { text: '_, który lubię' }, f: { text: '_, którą lubię' }, n: { text: '_, które lubię' } } },
  'because-must': { text: 'Zostaję, bo muszę _', point: 'pl.because', withObject: { text: 'Zostaję, bo muszę to _' } },
  // Bo can't start the sentence, and ponieważ can.
  'since-must': { text: 'Ponieważ muszę _, zostaję w domu', point: 'pl.because', withObject: { text: 'Ponieważ muszę to _, zostaję w domu' } },
  'like-more': { text: 'Bardziej lubię _ niż kawę', form: 'accusative · singular', skip: ['kawa'], point: 'pl.comparative' },
  'if-time': { text: 'Jeśli masz czas, możemy _', point: 'pl.if', withObject: { text: 'Jeśli masz czas, możemy to _' } },
  'so-i-can': { text: 'Oszczędzam, żeby _', point: 'pl.purpose', withObject: { text: 'Oszczędzam, żeby to _' } },
  // The course's frames: sentences each unit's goal needs, with the case each verb or preposition takes.
  // First and last name, as nazywać się is said; a first name alone is "Mam na imię". The names are only examples.
  'my-name-is': { text: 'Nazywam się _', lesson: '**Nazywam się** gives your first and last name: **Nazywam się Anna Nowak**. For a first name alone, say **Mam na imię Anna**.\n\nThe names here are examples. Say your own too.', names: [{ text: 'Anna Nowak' }, { text: 'Marek Kowalski' }, { text: 'Ewa Wójcik' }, { text: 'Piotr Zieliński' }, { text: 'Kasia Mazur' }] },
  'im-from': { text: 'Jestem z _', lesson: '**Jestem** means "I am". **Z** ("from") takes the genitive: **Jestem z Polski** (**Polska** becomes **Polski**).\n\n**Z** becomes **ze** where it would be hard to say: **Jestem ze Szwecji**.', form: 'genitive · singular' },
  'thanks-for-the': { text: 'Dziękuję za _', lesson: '**Dziękuję za** takes the accusative: **Dziękuję za kawę** (**kawa** becomes **kawę**).', form: 'accusative · singular' },
  'add-too': { text: 'Poproszę też _', lesson: '**Poproszę** takes the accusative: **Poproszę też herbatę** (**herbata** becomes **herbatę**).', form: 'accusative · singular' },
  'do-you-have': { text: 'Czy macie _?', lesson: '**Mieć** takes the accusative: **Czy macie herbatę?** (**herbata** becomes **herbatę**).', form: 'accusative · singular' },
  // "Last week" said on its own, as English does: zeszły agrees with the word.
  'last': { text: 'Zeszły _', lesson: '**Zeszły** means "last" and matches the word\'s gender: **zeszły tydzień**, **zeszła środa**, **zeszłe lato**.', genders: { m: { text: 'Zeszły _' }, f: { text: 'Zeszła _' }, n: { text: 'Zeszłe _' } } },
  'get-to': { text: 'Jak dojść do _?', commonNouns: true, lesson: '**Do** takes the genitive: **Jak dojść do dworca?** (**dworzec** becomes **dworca**).', form: 'genitive · singular' },
  'work-at': { text: 'Pracuję w _', lesson: '**W** takes the locative here: **Pracuję w szkole** (**szkoła** becomes **szkole**).', form: 'locative · singular' },
  // Na with the accusative is going out for something: na kawę, na pizzę.
  'shall-we': { text: 'Może pójdziemy na _?', lesson: '**Na** takes the accusative when you go somewhere for something: **Może pójdziemy na kawę?** (**kawa** becomes **kawę**).', english: 'Shall we go for {}?', slot: ['food'], verb: false, form: 'accusative · singular' },
  'visit': { text: 'Odwiedzę _', lesson: '**Odwiedzić** takes the accusative: **Odwiedzę siostrę** (**siostra** becomes **siostrę**).', form: 'accusative · singular' },
  'go-with': { text: 'Idę z _', lesson: '**Z** ("with") takes the instrumental: **Idę z siostrą** (**siostra** becomes **siostrą**).', form: 'instrumental · singular' },
  // A quality word is written in the masculine, so the sentence is about something masculine: jest za drogi.
  'too': { text: 'Jest za _', lesson: '**Za** before an adjective means "too": **Jest za drogi**.' },
  'not-anymore': { text: 'Już nie jest _', lesson: '**Już nie** means "not anymore": **Już nie jest drogi**.' },
  'very': { text: 'Jest bardzo _', lesson: '**Bardzo** before an adjective means "very": **Jest bardzo drogi**.', english: "He's very {}." },
  'allergic': { text: 'Mam alergię na _', lesson: '**Na** takes the accusative here: **Mam alergię na kawę** (**kawa** becomes **kawę**).', form: 'accusative · singular' },
  'how-long': { text: 'Ile się jedzie do _?', lesson: '**Do** takes the genitive: **Ile się jedzie do Krakowa?** (**Kraków** becomes **Krakowa**).', form: 'genitive · singular' },
  'dont-forget': { text: 'Pamiętaj o _', lesson: '**O** takes the locative here: **Pamiętaj o telefonie** (**telefon** becomes **telefonie**).', form: 'locative · singular' },
  'been-to': { text: 'Byłeś kiedyś w _?', lesson: '**W** takes the locative: **Byłeś kiedyś w Krakowie?** (**Kraków** becomes **Krakowie**). To a woman, say **Byłaś**.', form: 'locative · singular' },
  'should': { text: 'Powinieneś _', lesson: 'After **powinieneś**, the next verb stays in its infinitive (**Powinieneś odpocząć**). To a woman, say **powinnaś**.', withObject: { text: 'Powinieneś to _' } },
  'hate': { text: 'Nienawidzę _', lesson: '**Nienawidzić** takes the genitive: **Nienawidzę poniedziałku** (**poniedziałek** becomes **poniedziałku**).', form: 'genitive · singular' },
  'worried': { text: 'Martwię się o _', lesson: '**Martwić się o** takes the accusative: **Martwię się o siostrę** (**siostra** becomes **siostrę**).', form: 'accusative · singular' },
  // About a man, like he-has, so a course unit has its card before Speaking about yourself is chosen.
  'proud-of': { text: 'On jest dumny z _', lesson: '**Dumny z** takes the genitive: **On jest dumny z syna** (**syn** becomes **syna**).', english: "He's proud of {}.", form: 'genitive · singular' },
  'wish-you': { text: 'Życzę ci _', lesson: '**Życzyć** takes the genitive for what you wish: **Życzę ci szczęścia** (**szczęście** becomes **szczęścia**).', form: 'genitive · singular' },
  // The frame's English names Thai; asked in Polish it is the same question about Polish.
  'call-in-thai': { text: 'Jak się mówi po polsku _?', lesson: '**Jak się mówi po polsku** asks how to say something in Polish. **Po polsku** means "in Polish".', english: 'What do you call the {} in Polish?' },
  'just': { text: 'On właśnie _', lesson: '**Właśnie** plus the past tense means "just did": **On właśnie wyszedł**. The past tense changes with gender: **ona właśnie wyszła**.', english: "He's just {}.", form: 'past · on', aspect: 'perfective' },
  'almost': { text: 'On prawie _', lesson: '**Prawie** plus the past tense means "almost did": **On prawie upadł**. The past tense changes with gender: **ona prawie upadła**.', english: "He's almost {}.", form: 'past · on', aspect: 'perfective' },
};
