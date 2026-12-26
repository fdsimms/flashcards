import type { FramePattern } from '../frames';
import { russianTranslit } from './translit';

/*
 * Russian's frames (src/tools/frames.ts), written for its course (src/tools/courses/russian.ts): a grammar point's own
 * sentences (`point`, grammarCards.ts), and the sentences each unit's goal needs. A sentence that changes its word takes the
 * form from the note's Forms field, which has no romanized line. A sentence says the plain в and с, and `beforeWord`
 * (elision.ts) spells them for the word after them (во вторник, со школой) and puts на where a noun takes it (на почту).
 * Hand-written; a Russian speaker's check is worth more than the tests here.
 */

/** A sentence and its romanized line, which is made from it so the two can't disagree. */
const ru = (text: string): { text: string; roman: string } => ({ text, roman: russianTranslit(text) });

const WEEKDAYS = ['понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота', 'воскресенье'];

/** Masculine animals, whose accusative is the genitive: "этого кота", not "этот кот", so этот and который would be wrong before them. */
const HE_ANIMALS = ['кот', 'пёс', 'конь', 'медведь', 'волк', 'слон', 'лев', 'тигр', 'заяц', 'кролик', 'бык', 'баран', 'козёл', 'паук', 'комар', 'щенок', 'котёнок', 'попугай', 'голубь', 'петух', 'осёл', 'олень', 'муравей', 'таракан', 'жук', 'хомяк', 'краб', 'рак', 'робот'];

/** Nouns with a second prepositional in -у after в and на (в лесу, на полу), where the Forms field has the one after о (о лесе). */
const PLACE_IN_U = ['шкаф', 'лес', 'сад', 'пол', 'угол', 'мост', 'берег', 'аэропорт', 'порт', 'снег', 'рот', 'лоб', 'лёд', 'ряд', 'край', 'бой', 'рай', 'глаз', 'нос', 'пруд', 'луг', 'Крым', 'год', 'час', 'вид'];

/** Said with к, not в or на, for going to them: "Я иду к выходу". An угол gone into with в is a room's, not a street's. */
const GONE_UP_TO = ['вход', 'выход', 'угол'];

/** Words that say "very" already, so there is no more or less of them: "слишком отличный" is no better than "too excellent". */
const NO_DEGREE = ['отличный', 'прекрасный', 'замечательный', 'ужасный', 'огромный', 'идеальный'];

/** Verbs whose imperative for вы is the ты form and -те: читай, читайте. Listed, since one in -ся puts it before the ending (садись, садитесь). */
const TE_ENDING = [
  'читать', 'прочитать', 'писать', 'написать', 'говорить', 'сказать', 'рассказать', 'спрашивать', 'спросить', 'отвечать', 'ответить', 'объяснить', 'перевести', 'повторять', 'повторить', 'звонить', 'позвонить', 'кричать', 'петь', 'спеть',
  'слушать', 'послушать', 'смотреть', 'посмотреть', 'думать', 'подумать', 'забывать', 'решить', 'ждать', 'подождать', 'помогать', 'помочь', 'мешать', 'опаздывать', 'играть', 'танцевать', 'плавать', 'бегать', 'гулять', 'работать', 'отдохнуть',
  'спать', 'плакать', 'курить', 'пить', 'выпить', 'есть', 'съесть', 'поесть', 'готовить', 'приготовить', 'добавить', 'попробовать', 'резать', 'порезать', 'мыть', 'помыть', 'убрать', 'делать', 'сделать', 'начать', 'закончить', 'заполнить', 'подписать', 'проверить',
  'идти', 'ходить', 'прийти', 'приходить', 'войти', 'входить', 'выйти', 'выходить', 'зайти', 'уйти', 'уходить', 'повернуть', 'встать', 'вставать', 'сесть', 'открывать', 'открыть', 'закрывать', 'закрыть', 'включить', 'выключить', 'трогать',
  'брать', 'взять', 'давать', 'дать', 'принести', 'передать', 'положить', 'поставить', 'показывать', 'показать', 'покупать', 'купить', 'заказать', 'платить', 'заплатить', 'найти', 'примерить',
];

/** Places near enough to walk to, for asking how long it takes on foot: not a country or a city. */
const WALKED_TO = [
  'школа', 'университет', 'библиотека', 'магазин', 'рынок', 'аптека', 'больница', 'банк', 'почта', 'церковь', 'музей', 'театр', 'кинотеатр', 'ресторан', 'гостиница', 'отель', 'офис', 'завод', 'бассейн', 'стадион',
  'вокзал', 'станция', 'остановка', 'центр', 'площадь', 'парк', 'пляж', 'озеро', 'река', 'море', 'лес', 'деревня', 'метро', 'кафе', 'кино',
];

export const RUSSIAN_FRAMES: Readonly<Record<string, FramePattern>> = {
  // Hello. Это with the word as it is: Russian has no "is" and no article.
  'this-is': { ...ru('Это _'), english: 'This is {}.', point: 'ru.to_be' },
  'is-this': { ...ru('Это _?'), point: 'ru.to_be' },
  'i-am-doing': { ...ru('Сейчас я _'), english: "I'm {} now.", form: 'present · я', aspect: 'imperfective', point: 'ru.present' },
  // The English says who you're speaking to, which is what picks вы or ты.
  'do-you-stranger': { ...ru('Извините, вы _?'), form: 'present · вы', aspect: 'imperfective', point: 'ru.formal' },
  'do-you-friend': { ...ru('Привет, ты _?'), form: 'present · ты', aspect: 'imperfective', point: 'ru.formal' },
  'my-name-is': {
    ...ru('Меня зовут _'),
    lesson: '**Меня зовут** gives your name: **Меня зовут Анна**. Word for word it is "they call me", so the name stays as it is.\n\nTo ask, say **Как вас зовут?**, or **Как тебя зовут?** to a child or someone your own age.\n\nThe names here are examples. Say your own too.',
    names: [{ ...ru('Анна'), english: 'Anna' }, { ...ru('Сергей'), english: 'Sergey' }, { ...ru('Елена'), english: 'Elena' }, { ...ru('Дмитрий'), english: 'Dmitry' }, { ...ru('Катя'), english: 'Katya' }],
  },
  'im-from': { ...ru('Я из _'), lesson: '**Из** ("from") takes the genitive: **Я из России** (**Россия** becomes **России**), **Я из Москвы** (**Москва** becomes **Москвы**).\n\nThere is no word for "am".', form: 'genitive · singular' },
  'thanks-for-the': { ...ru('Спасибо за _'), lesson: '**Спасибо за** takes the accusative: **Спасибо за воду** (**вода** becomes **воду**). A masculine or neuter thing stays as it is: **Спасибо за чай**.', form: 'accusative · singular' },

  // Family.
  'whose': { ...ru('Чей это _?'), point: 'ru.possessive', genders: { m: ru('Чей это _?'), f: ru('Чья это _?'), n: ru('Чьё это _?') } },
  'this-is-my': { ...ru('Это мой _'), point: 'ru.possessive', genders: { m: ru('Это мой _'), f: ru('Это моя _'), n: ru('Это моё _') } },
  'this-is-your': { ...ru('Это твой _'), point: 'ru.possessive', genders: { m: ru('Это твой _'), f: ru('Это твоя _'), n: ru('Это твоё _') }, also: [{ ...ru('Это ваш _'), genders: { m: ru('Это ваш _'), f: ru('Это ваша _'), n: ru('Это ваше _') }, note: 'More formal' }] },
  'this-is-our': { ...ru('Это наш _'), point: 'ru.possessive', genders: { m: ru('Это наш _'), f: ru('Это наша _'), n: ru('Это наше _') } },
  'i-have-a': { ...ru('У меня есть _'), point: 'ru.have' },
  // The form is the word itself, and says there is one: "Do you have a phone?", not "any phones".
  'do-you-have': { ...ru('У вас есть _?'), form: 'nominative · singular', point: 'ru.have', also: [{ ...ru('У тебя есть _?'), note: 'To a friend' }] },

  // At a café.
  'like': { ...ru('Я люблю _'), form: 'accusative · singular', point: 'ru.accusative', also: [{ ...ru('Мне нравится _'), form: null }] },
  'can-i-have': { ...ru('Можно _, пожалуйста?'), form: 'accusative · singular', point: 'ru.accusative', also: [{ ...ru('Можно мне _, пожалуйста?') }] },
  'dont-like': { ...ru('Я не люблю _'), form: 'accusative · singular', point: 'ru.ne', also: [{ ...ru('Мне не нравится _'), form: null }] },
  'not-right-now': { ...ru('Сейчас я не _'), form: 'present · я', aspect: 'imperfective', point: 'ru.ne' },
  'its-not-the': { ...ru('Это не _'), english: 'This is not {}.', point: 'ru.ne' },
  'want-to': { ...ru('Я хочу _'), lesson: 'After **хочу**, the next verb stays in its infinitive (**Я хочу пить**).\n\n**Хотеть** changes with who is speaking: **ты хочешь**, **он хочет**, **мы хотим**.', withObject: ru('Я хочу это _') },
  'can': { ...ru('Я могу _'), lesson: 'After **могу**, the next verb stays in its infinitive (**Я могу помочь**).\n\n**Мочь** changes with who is speaking: **ты можешь**, **он может**, **они могут**.', withObject: ru('Я могу это _'), also: [{ ...ru('Я умею _'), withObject: ru('Я умею это _'), only: ['плавать', 'танцевать', 'петь', 'готовить', 'играть', 'читать', 'писать', 'рисовать'], note: 'For a skill you have learned' }] },
  'add-too': { ...ru('И ещё _, пожалуйста'), lesson: '**И ещё** ("and also") adds something to an order. What you order is in the accusative: **И ещё воду, пожалуйста** (**вода** becomes **воду**).', form: 'accusative · singular', also: [{ ...ru('Можно ещё _, пожалуйста?') }] },

  // Food shopping: the genitive, for "without", "of", what there isn't, and after a number.
  'without': { ...ru('Без _, пожалуйста'), form: 'genitive · singular', point: 'ru.genitive', also: [{ ...ru('Можно без _, пожалуйста?') }] },
  'book-of': { ...ru('Это книга _'), form: 'genitive · singular', point: 'ru.genitive' },
  'i-have-no': { ...ru('У меня нет _'), form: 'genitive · singular', point: 'ru.there_isnt' },
  'dont-have': { ...ru('У нас нет _'), form: 'genitive · singular', point: 'ru.there_isnt' },
  'there-is-no': { ...ru('Здесь нет _'), english: "There's no {} here.", form: 'genitive · singular', point: 'ru.there_isnt' },
  'two-of': { ...ru('Два _, пожалуйста'), form: 'genitive · singular', point: 'ru.numbers', genders: { m: ru('Два _, пожалуйста'), f: ru('Две _, пожалуйста'), n: ru('Два _, пожалуйста') }, also: [{ ...ru('Можно два _, пожалуйста?'), genders: { m: ru('Можно два _, пожалуйста?'), f: ru('Можно две _, пожалуйста?'), n: ru('Можно два _, пожалуйста?') } }] },
  'five-of': { ...ru('Пять _, пожалуйста'), form: 'genitive · plural', point: 'ru.numbers', also: [{ ...ru('Можно пять _, пожалуйста?') }] },
  'how-much': { ...ru('Сколько стоит _?'), lesson: 'After **сколько стоит**, the word stays in its basic form: **Сколько стоит хлеб?** For more than one thing, **стоит** becomes **стоят**: **Сколько стоят яблоки?**' },
  'need': { ...ru('Мне нужен _'), lesson: '**Мне нужен** is "I need", word for word "to me is needed", so **нужен** matches what you need: **Мне нужен пакет**, **Мне нужна сумка**, **Мне нужно масло**. For more than one, it is **нужны**: **Мне нужны деньги**.', genders: { m: ru('Мне нужен _'), f: ru('Мне нужна _'), n: ru('Мне нужно _') } },

  // At home.
  // Он is the thing, whose gender the sentence doesn't show. Это в _ reads as "this is in".
  'its-in': { ...ru('Он в _'), form: 'prepositional · singular', skip: PLACE_IN_U, point: 'ru.prepositional', also: [{ ...ru('Она в _'), note: 'Of something feminine' }, { ...ru('Оно в _'), note: 'Of something neuter' }] },
  'thinking-about': { ...ru('Я думаю о _'), form: 'prepositional · singular', point: 'ru.prepositional', also: [{ ...ru('Я думаю про _'), form: 'accusative · singular', note: 'More casual' }] },
  'talk-about': { ...ru('Мы говорим о _'), form: 'prepositional · singular', point: 'ru.prepositional', also: [{ ...ru('Мы говорим про _'), form: 'accusative · singular', note: 'More casual' }] },
  'these-are': { ...ru('Это _'), form: 'nominative · plural', point: 'ru.plural' },

  // Days and time. He and she, since the past says which.
  'he-has': { ...ru('Он уже _'), form: 'past · он', aspect: 'perfective', point: 'ru.past', withObject: ru('Он это уже _') },
  'she-has': { ...ru('Она уже _'), form: 'past · она', aspect: 'perfective', point: 'ru.past', withObject: ru('Она это уже _') },
  // Said of yourself, so the past takes the speaker's gender: сделал or сделала (Speaking about yourself).
  'have-done': { ...ru('Я уже _'), form: 'past · он', aspect: 'perfective', point: 'ru.past', speakers: { masculine: { ...ru('Я уже _'), form: 'past · он' }, feminine: { ...ru('Я уже _'), form: 'past · она' } } },
  // Only a day of the week goes in: a week, a month and a year are said another way (на прошлой неделе, в прошлом году).
  'last': { ...ru('В прошлый _'), lesson: 'A day of the week takes **в** and the accusative: **в пятницу**, "on Friday". **Прошлый** ("last") matches the day: **в прошлый вторник**, **в прошлую пятницу**, **в прошлое воскресенье**.\n\n"Last week" and "last year" are said another way: **на прошлой неделе**, **в прошлом году**.', form: 'accusative · singular', only: WEEKDAYS, genders: { m: ru('В прошлый _'), f: ru('В прошлую _'), n: ru('В прошлое _') } },

  // Around town. The English says how you go, which is what picks the verb. "Home" is домой, with no в.
  'go-to': { ...ru('Я иду в _'), english: "I'm walking to the {}.", commonNouns: true, form: 'accusative · singular', skip: ['дом', ...GONE_UP_TO], point: 'ru.motion' },
  'drive-to': { ...ru('Я еду в _'), form: 'accusative · singular', skip: ['дом'], point: 'ru.motion' },
  'where-is': { ...ru('Где _?'), lesson: '**Где** asks where something is. There is no word for "is", and the word stays in its basic form: **Где вокзал?**\n\nTo ask where someone is going, use **куда**: **Куда ты идёшь?**' },
  'get-to': { ...ru('Как дойти до _?'), commonNouns: true, lesson: '**До** takes the genitive: **Как дойти до вокзала?** (**вокзал** becomes **вокзала**).\n\n**Дойти** is on foot. By car or bus, say **доехать**: **Как доехать до вокзала?**', form: 'genitive · singular', skip: ['этаж'], also: [{ ...ru('Как доехать до _?'), note: 'By car or bus' }] },

  // Work. The jobs are the pattern's own, since an instrumental after работаю is only ever one.
  'interested-in': { ...ru('Я интересуюсь _'), form: 'instrumental · singular', point: 'ru.instrumental' },
  'work-as': {
    ...ru('Я работаю _'), point: 'ru.instrumental',
    names: [['врачом', 'doctor'], ['учителем', 'teacher'], ['инженером', 'engineer'], ['программистом', 'programmer'], ['официантом', 'waiter']].map(([text, english]) => ({ ...ru(text), english, noun: 'count' as const })),
  },
  'need-to': { ...ru('Мне надо _'), lesson: '**Мне надо** is "I need to" or "I have to", and the next verb stays in its infinitive: **Мне надо работать**.\n\nWho has to is in the dative: **тебе надо**, **ему надо**, **нам надо**.', withObject: ru('Мне надо это _'), also: [{ ...ru('Мне нужно _'), withObject: ru('Мне нужно это _') }] },
  'work-at': { ...ru('Я работаю в _'), lesson: 'Where you work takes **в** and the prepositional: **Я работаю в школе** (**школа** becomes **школе**).\n\nSome places take **на**: **на заводе**, **на почте**, **на рынке**.', form: 'prepositional · singular', skip: PLACE_IN_U },

  // Free time.
  'think-its': { ...ru('Я думаю, что это _'), point: 'ru.that', also: [{ ...ru('Я думаю, это _'), note: 'More casual' }] },
  'shall-we': { ...ru('Может, пойдём в _?'), lesson: '**Может, пойдём** suggests going somewhere: "Shall we go?", word for word "Maybe we\'ll go?" Where to takes **в** and the accusative: **Может, пойдём в школу?**\n\nEvents and open places take **на**: **на концерт**, **на рынок**.', english: 'Shall we go to the {}?', slot: ['place'], verb: false, commonNouns: true, skip: ['дом', 'улица', 'этаж', ...GONE_UP_TO], form: 'accusative · singular', also: [{ ...ru('Пойдём в _?') }, { ...ru('Может, поедем в _?'), note: 'By car, bus or train' }] },

  // Friends.
  'helping': { ...ru('Я помогаю _'), form: 'dative · singular', point: 'ru.dative' },
  'calling': { ...ru('Я звоню _'), form: 'dative · singular', point: 'ru.dative' },
  'miss': { ...ru('Я скучаю по _'), form: 'dative · singular', point: 'ru.dative' },
  'visit': { ...ru('Я навещу _'), lesson: '**Навестить** takes the accusative: **Я навещу маму** (**мама** becomes **маму**). For a man, the accusative is the same as the genitive: **Я навещу брата**.\n\n**Навещу** is already the future, so there is no word for "going to".', form: 'accusative · singular', also: [{ ...ru('Я иду к _'), form: 'dative · singular', note: 'Going to their place' }] },
  'go-with': { ...ru('Я иду с _'), lesson: '**С** ("with") takes the instrumental: **Я иду с братом** (**брат** becomes **братом**), **Я иду с мамой** (**мама** becomes **мамой**).\n\n**С** becomes **со** where it would be hard to say: **со студентом**.', form: 'instrumental · singular', also: [{ ...ru('Я еду с _'), note: 'By car, bus or train' }] },

  // Clothes.
  'take-this': { ...ru('Я возьму этот _'), form: 'accusative · singular', skip: HE_ANIMALS, point: 'ru.demonstratives', genders: { m: ru('Я возьму этот _'), f: ru('Я возьму эту _'), n: ru('Я возьму это _') } },
  'how-much-that': { ...ru('Сколько стоит тот _?'), point: 'ru.demonstratives', genders: { m: ru('Сколько стоит тот _?'), f: ru('Сколько стоит та _?'), n: ru('Сколько стоит то _?') }, also: [{ ...ru('Сколько стоит этот _?'), genders: { m: ru('Сколько стоит этот _?'), f: ru('Сколько стоит эта _?'), n: ru('Сколько стоит это _?') }, note: 'When there is only one' }] },
  'favorite': { ...ru('Это мой любимый _'), lesson: '**Мой** and **любимый** both match the word: **Это мой любимый свитер**, **Это моя любимая песня**, **Это моё любимое платье**.', english: 'This is my favorite {}.', genders: { m: ru('Это мой любимый _'), f: ru('Это моя любимая _'), n: ru('Это моё любимое _') } },
  // A quality word is written in the masculine, so the sentence is about something masculine: он слишком дорогой.
  'too': { ...ru('Он слишком _'), lesson: '**Слишком** before an adjective means "too": **Он слишком дорогой**.\n\n**Он** is "it" for a masculine thing, like **свитер**. For a feminine one, say **она** and change the adjective: **Она слишком дорогая**.', skip: NO_DEGREE },

  // Weather. A verb's aspect decides which of these it fits (`aspect`, from the note's tag): буду takes an imperfective infinitive.
  'he-will': { ...ru('Он будет _'), english: "He'll be {}.", inflect: 'gerund', aspect: 'imperfective', point: 'ru.future' },
  'will-be-all-day': { ...ru('Я буду _ весь день'), aspect: 'imperfective', point: 'ru.future', also: [{ ...ru('Я весь день буду _') }] },
  // How it feels, in words of the pattern's own: only the -о words go here (мне холодно), and a note's tags don't tell холодно from холодный.
  'feel': { ...ru('Мне _'), english: "I'm {}.", point: 'ru.feel', names: [{ ...ru('холодно'), english: 'cold' }, { ...ru('тепло'), english: 'warm' }, { ...ru('жарко'), english: 'hot' }] },
  'are-you': { ...ru('Тебе _?'), point: 'ru.feel', names: [{ ...ru('холодно'), english: 'cold' }, { ...ru('тепло'), english: 'warm' }, { ...ru('жарко'), english: 'hot' }], also: [{ ...ru('Вам _?'), note: 'More formal' }] },
  'not-anymore': { ...ru('Он уже не _'), lesson: '**Уже не** means "not anymore": **Он уже не новый**. Without **не**, **уже** is "already".\n\n**Он** is "it" for a masculine thing. For a feminine one, say **она** and change the adjective: **Она уже не новая**.' },

  // A day in my life, and the A2 units.
  'was-doing': { ...ru('Он весь день _'), english: 'He was {} all day.', form: 'past · он', aspect: 'imperfective', point: 'ru.imperfective', also: [{ ...ru('Он _ весь день') }] },
  // A command not to do something takes the imperfective (не говори), and one to do it once the perfective (подожди).
  'dont': { ...ru('Не _!'), form: 'imperative · ты', aspect: 'imperfective', point: 'ru.imperative', withObject: ru('Не _ это!'), skip: ['ехать'], also: [{ ...ru('Не надо _'), form: null, withObject: ru('Не надо это _') }, { ...ru('Не _те!'), withObject: ru('Не _те это!'), only: TE_ENDING, note: 'More formal' }] },
  'please-do': { ...ru('_, пожалуйста'), slot: ['action', 'task'], form: 'imperative · ты', aspect: 'perfective', point: 'ru.imperative', withObject: ru('_ это, пожалуйста'), also: [{ ...ru('_те, пожалуйста'), withObject: ru('_те это, пожалуйста'), only: TE_ENDING, note: 'More formal' }] },
  'one-must': { ...ru('Надо _'), point: 'ru.impersonal', withObject: ru('Надо это _'), also: [{ ...ru('Нужно _'), withObject: ru('Нужно это _') }, { ...ru('Тебе надо _'), withObject: ru('Тебе надо это _'), note: 'To a friend' }, { ...ru('Вам надо _'), withObject: ru('Вам надо это _'), note: 'More formal' }] },
  'can-here': { ...ru('Здесь можно _'), point: 'ru.impersonal', withObject: ru('Здесь можно это _'), also: [{ ...ru('Здесь ты можешь _'), withObject: ru('Здесь ты можешь это _'), note: 'To a friend' }, { ...ru('Здесь вы можете _'), withObject: ru('Здесь вы можете это _'), note: 'More formal' }] },
  // Not allowed takes the imperfective: здесь нельзя входить. With a perfective, нельзя is "it can't be done".
  'cant-here': { ...ru('Здесь нельзя _'), aspect: 'imperfective', point: 'ru.impersonal', withObject: ru('Здесь нельзя это _') },
  'craving': { ...ru('Мне хочется _'), lesson: '**Мне хочется** is "I feel like". What you feel like having is in the genitive: **Мне хочется супа** (**суп** becomes **супа**).\n\nBefore a verb, it stays in its infinitive: **Мне хочется спать**, "I feel like sleeping".', form: 'genitive · singular' },
  'allergic': { ...ru('У меня аллергия на _'), lesson: '**У меня аллергия** is "I have an allergy", and **на** takes the accusative: **У меня аллергия на рыбу** (**рыба** becomes **рыбу**).', form: 'accusative · singular' },
  'walk-every-day': { ...ru('Каждый день я хожу в _'), commonNouns: true, form: 'accusative · singular', skip: ['дом', ...GONE_UP_TO], point: 'ru.motion_often', also: [{ ...ru('Я хожу в _ каждый день') }] },
  'drive-every-day': { ...ru('Каждый день я езжу в _'), commonNouns: true, form: 'accusative · singular', skip: ['дом'], point: 'ru.motion_often', also: [{ ...ru('Я езжу в _ каждый день') }] },
  'how-long': { ...ru('Сколько ехать до _?'), lesson: '**Сколько ехать** asks how long the ride is, and **до** takes the genitive: **Сколько ехать до Москвы?** (**Москва** becomes **Москвы**).\n\nOn foot, say **идти**: **Сколько идти до вокзала?**', form: 'genitive · singular', also: [{ ...ru('Как долго ехать до _?') }, { ...ru('Сколько идти до _?'), only: WALKED_TO, note: 'On foot' }] },
  'dont-forget': { ...ru('Не забудь _'), lesson: '**Забыть** takes the accusative: **Не забудь сумку** (**сумка** becomes **сумку**).\n\nTo someone you call **вы**, say **не забудьте**.', form: 'accusative · singular', skip: HE_ANIMALS, also: [{ ...ru('Не забудьте _'), note: 'More formal' }] },
  'most': { ...ru('Это самый _'), point: 'ru.superlative', skip: NO_DEGREE },
  'like-most': { ...ru('Больше всего я люблю _'), form: 'accusative · singular', point: 'ru.superlative', also: [{ ...ru('Больше всего мне нравится _'), form: null }] },
  'been-to': { ...ru('Вы когда-нибудь были в _?'), lesson: '**Когда-нибудь** is "ever" here. After **были**, the place takes **в** and the prepositional: **Вы когда-нибудь были в Москве?** (**Москва** becomes **Москве**).\n\nTo a friend, say **ты был** to a man and **ты была** to a woman.', form: 'prepositional · singular', skip: [...PLACE_IN_U, 'памятник'], also: [{ ...ru('Ты когда-нибудь был в _?'), note: 'To a friend, a man' }, { ...ru('Ты когда-нибудь была в _?'), note: 'To a friend, a woman' }] },
  'hurts': { ...ru('У меня болит _'), point: 'ru.hurts' },
  'hurt-many': { ...ru('У меня болят _'), form: 'nominative · plural', point: 'ru.hurts' },
  'since': { ...ru('С _'), lesson: '**С** with the genitive says since when: **С понедельника** (**понедельник** becomes **понедельника**), **С пятницы**.\n\n**С** becomes **со** where it would be hard to say: **Со вторника**. For "since last week", say **с прошлой недели**.', form: 'genitive · singular' },
  'should': { ...ru('Тебе стоит _'), lesson: '**Тебе стоит** gives advice: "You should". The next verb stays in its infinitive: **Тебе стоит отдохнуть**.\n\nTo someone you call **вы**, say **вам стоит**. On its own, **стоить** is "to cost".', withObject: ru('Тебе стоит это _'), also: [{ ...ru('Вам стоит _'), withObject: ru('Вам стоит это _'), note: 'More formal' }] },
  'that-i-like': { ...ru('_, который я люблю'), skip: HE_ANIMALS, point: 'ru.relative', genders: { m: ru('_, который я люблю'), f: ru('_, которую я люблю'), n: ru('_, которое я люблю') }, also: [{ ...ru('_, который мне нравится'), genders: { m: ru('_, который мне нравится'), f: ru('_, которая мне нравится'), n: ru('_, которое мне нравится') } }] },
  'afraid-of': { ...ru('Я боюсь _'), lesson: '**Бояться** takes the genitive: **Я боюсь собаки** (**собака** becomes **собаки**).\n\nIt changes with who is speaking: **ты боишься**, **он боится**.', form: 'genitive · singular' },
  'hate': { ...ru('Я ненавижу _'), lesson: '**Ненавидеть** takes the accusative: **Я ненавижу рыбу** (**рыба** becomes **рыбу**). It is a strong word. For something milder, say **Я не люблю**.', form: 'accusative · singular' },
  'because-must': { ...ru('Я остаюсь, потому что мне надо _'), point: 'ru.because', withObject: ru('Я остаюсь, потому что мне надо это _'), also: [{ ...ru('Я остаюсь, потому что мне нужно _'), withObject: ru('Я остаюсь, потому что мне нужно это _') }, { ...ru('Я остаюсь, потому что я должен _'), speakers: { masculine: ru('Я остаюсь, потому что я должен _') }, withObject: ru('Я остаюсь, потому что я должен это _') }, { ...ru('Я остаюсь, потому что я должна _'), speakers: { feminine: ru('Я остаюсь, потому что я должна _') }, withObject: ru('Я остаюсь, потому что я должна это _') }] },
  'worried': { ...ru('Я волнуюсь за _'), lesson: '**Волноваться за** takes the accusative, and is for a person: **Я волнуюсь за маму** (**мама** becomes **маму**).\n\nAbout a thing, say **из-за** with the genitive: **Я волнуюсь из-за работы**.', form: 'accusative · singular' },
  // About a man, so a course unit has its card before Speaking about yourself is chosen.
  'proud-of': { ...ru('Он гордится _'), lesson: '**Гордиться** takes the instrumental, with no word for "of": **Он гордится сыном** (**сын** becomes **сыном**), **Он гордится дочерью** (**дочь** becomes **дочерью**).', english: "He's proud of {}.", form: 'instrumental · singular' },
  'like-more': { ...ru('Я люблю _ больше, чем кофе'), form: 'accusative · singular', skip: ['кофе'], point: 'ru.comparative', also: [{ ...ru('Мне больше нравится _, чем кофе'), form: null }] },
  'very': { ...ru('Он очень _'), lesson: '**Очень** before an adjective means "very": **Он очень усталый**. For a woman, the adjective changes: **Она очень усталая**.', english: "He's very {}.", skip: NO_DEGREE },
  // About a man, like he-has, so the point has a sentence before Speaking about yourself is chosen.
  'he-would-do': { ...ru('Он бы _'), form: 'past · он', point: 'ru.conditional', withObject: ru('Он бы это _'), also: [{ ...ru('Он _ бы'), withObject: ru('Он _ бы это') }] },
  // Said of yourself, so it takes the speaker's gender: хотел or хотела (Speaking about yourself).
  'id-like-to': { ...ru('Я бы хотел _'), point: 'ru.conditional', speakers: { masculine: ru('Я бы хотел _'), feminine: ru('Я бы хотела _') }, also: [{ ...ru('Я хотел бы _'), speakers: { masculine: ru('Я хотел бы _'), feminine: ru('Я хотела бы _') } }] },
  'if-time': { ...ru('Если у тебя есть время, мы можем _'), aspect: 'perfective', point: 'ru.if', withObject: ru('Если у тебя есть время, мы можем это _'), also: [{ ...ru('Если у вас есть время, мы можем _'), withObject: ru('Если у вас есть время, мы можем это _'), note: 'More formal' }, { ...ru('Если у тебя будет время, мы можем _'), withObject: ru('Если у тебя будет время, мы можем это _') }, { ...ru('Если у тебя есть время, то мы можем _'), withObject: ru('Если у тебя есть время, то мы можем это _') }] },
  'so-i-can': { ...ru('Я коплю деньги, чтобы _'), point: 'ru.purpose', withObject: ru('Я коплю деньги, чтобы это _'), skip: ['идти', 'ходить', 'выходить', 'покупать'] },
  'planning': { ...ru('Я собираюсь _'), lesson: 'After **собираюсь**, the next verb stays in its infinitive (**Я собираюсь переехать**).\n\n**Собираться** changes with who is speaking: **ты собираешься**, **он собирается**.', withObject: ru('Я собираюсь это _') },
  'wish-you': { ...ru('Желаю тебе _'), lesson: '**Желать** takes the genitive for what you wish, and the dative for who you wish it to: **Желаю тебе счастья** (**счастье** becomes **счастья**).\n\nTo several people, or politely, say **желаю вам**.', form: 'genitive · singular', also: [{ ...ru('Желаю вам _'), note: 'More formal' }] },
  // Asking for one thing once, which is the perfective.
  'could-you': { ...ru('Вы можете _?'), lesson: '**Вы можете** and an infinitive ask someone to do something: **Вы можете повторить?** For one thing done once, the verb is perfective: **повторить**, not **повторять**.\n\nTo a friend, say **ты можешь**.', aspect: 'perfective', withObject: ru('Вы можете это _?'), also: [{ ...ru('Ты можешь _?'), withObject: ru('Ты можешь это _?'), note: 'To a friend' }] },
  'he-did': { ...ru('Он наконец _'), english: 'He finally {}.', form: 'past · он', aspect: 'perfective', point: 'ru.perfective', withObject: ru('Он наконец это _') },
  'just': { ...ru('Он только что _'), lesson: '**Только что** plus a perfective past means "just did": **Он только что пришёл**. The past changes with who did it: **она только что пришла**.', english: "He's just {}.", form: 'past · он', aspect: 'perfective', withObject: ru('Он это только что _') },
  // Something bad that nearly happened is чуть не, not почти (он чуть не упал), so those verbs are left out.
  'almost': { ...ru('Он почти _'), lesson: '**Почти** plus a perfective past means "almost": **Он почти закончил**. The past changes with who did it: **она почти закончила**.\n\nFor something bad that nearly happened, Russian says **чуть не**: **Он чуть не упал**, "He almost fell".', english: "He's almost {}.", form: 'past · он', aspect: 'perfective', skip: ['забыть', 'потерять', 'упасть', 'опоздать', 'заболеть', 'простудиться', 'пропасть', 'умереть', 'разбить', 'сломать', 'потеряться', 'заблудиться'], withObject: ru('Он это почти _') },
};
