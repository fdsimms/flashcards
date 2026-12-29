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
    lesson: 'Use **меня зовут** to say your name. Word for word it means "they call me", and the name doesn\'t change.\n\n> **Меня зовут** Анна. = My name is Anna.\n\nTo ask someone\'s name politely, use **вас**. To a child or a friend, use **тебя**.\n\n> Как **вас** зовут? = What\'s your name?\n> Как **тебя** зовут? = What\'s your name?\n\nThe names here are examples. Say your own too.',
    names: [{ ...ru('Анна'), english: 'Anna' }, { ...ru('Сергей'), english: 'Sergey' }, { ...ru('Елена'), english: 'Elena' }, { ...ru('Дмитрий'), english: 'Dmitry' }, { ...ru('Катя'), english: 'Katya' }],
  },
  'im-from': { ...ru('Я из _'), lesson: '**Я из** means "I\'m from". There\'s no word for "am". The name of the place goes into the genitive.\n\n> Москва = Moscow\n> Я из **Москвы**. = I\'m from Moscow.\n> Россия = Russia\n> Я из **России**. = I\'m from Russia.', form: 'genitive · singular' },
  'thanks-for-the': { ...ru('Спасибо за _'), lesson: '**Спасибо за** means "thank you for". The noun goes into the accusative.\n\n> Это вода. = This is water.\n> Спасибо за **воду**. = Thank you for the water.\n\nThe name of a masculine or neuter thing doesn\'t change.\n\n> Спасибо за **чай**. = Thank you for the tea.', form: 'accusative · singular' },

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
  'want-to': { ...ru('Я хочу _'), lesson: '**Я хочу** means "I want to". The verb after it stays in the infinitive, its basic form.\n\n> Я **хочу** спать. = I want to sleep.\n\nTo talk about someone else, change **хочу**.\n\n> Ты **хочешь** спать? = Do you want to sleep?\n> Он **хочет** спать. = He wants to sleep.\n> Мы **хотим** спать. = We want to sleep.', withObject: ru('Я хочу это _') },
  'can': { ...ru('Я могу _'), lesson: '**Я могу** means "I can". The verb after it stays in the infinitive, its basic form.\n\n> Я **могу** помочь. = I can help.\n\nTo talk about someone else, change **могу**.\n\n> Ты **можешь** помочь? = Can you help?\n> Он **может** помочь. = He can help.\n> Они **могут** помочь. = They can help.', withObject: ru('Я могу это _'), also: [{ ...ru('Я умею _'), withObject: ru('Я умею это _'), only: ['плавать', 'танцевать', 'петь', 'готовить', 'играть', 'читать', 'писать', 'рисовать'], note: 'For a skill you have learned' }] },
  'add-too': { ...ru('И ещё _, пожалуйста'), lesson: "Use **и ещё** (and also) to add something to your order. The noun goes into the accusative.\n\n> Это вода. = This is water.\n> И ещё **воду**, пожалуйста. = I'd like water too.", form: 'accusative · singular', also: [{ ...ru('Можно ещё _, пожалуйста?') }] },

  // Food shopping: the genitive, for "without", "of", what there isn't, and after a number.
  'without': { ...ru('Без _, пожалуйста'), form: 'genitive · singular', point: 'ru.genitive', also: [{ ...ru('Можно без _, пожалуйста?') }] },
  'book-of': { ...ru('Это книга _'), form: 'genitive · singular', point: 'ru.genitive' },
  'i-have-no': { ...ru('У меня нет _'), form: 'genitive · singular', point: 'ru.there_isnt' },
  'dont-have': { ...ru('У нас нет _'), form: 'genitive · singular', point: 'ru.there_isnt' },
  'there-is-no': { ...ru('Здесь нет _'), english: "There's no {} here.", form: 'genitive · singular', point: 'ru.there_isnt' },
  'two-of': { ...ru('Два _, пожалуйста'), form: 'genitive · singular', point: 'ru.numbers', genders: { m: ru('Два _, пожалуйста'), f: ru('Две _, пожалуйста'), n: ru('Два _, пожалуйста') }, also: [{ ...ru('Можно два _, пожалуйста?'), genders: { m: ru('Можно два _, пожалуйста?'), f: ru('Можно две _, пожалуйста?'), n: ru('Можно два _, пожалуйста?') } }] },
  'five-of': { ...ru('Пять _, пожалуйста'), form: 'genitive · plural', point: 'ru.numbers', also: [{ ...ru('Можно пять _, пожалуйста?') }] },
  'how-much': { ...ru('Сколько стоит _?'), lesson: "**Сколько стоит** asks the price of something. The noun after it doesn't change.\n\n> **Сколько стоит** хлеб? = How much is the bread?\n\nFor more than one thing, use **стоят**.\n\n> **Сколько стоят** яблоки? = How much are the apples?" },
  'need': { ...ru('Мне нужен _'), lesson: '**Мне нужен** means "I need". Word for word it\'s "to me is needed", so **нужен** changes to match the thing you need.\n\n> Мне **нужен** пакет. = I need the bag.\n> Мне **нужна** сумка. = I need the purse.\n> Мне **нужно** масло. = I need the butter.\n> Мне **нужны** деньги. = I need the money.', genders: { m: ru('Мне нужен _'), f: ru('Мне нужна _'), n: ru('Мне нужно _') } },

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
  'last': { ...ru('В прошлый _'), lesson: '**Прошлый** means "last". With a day of the week, both words go into the accusative after **в**.\n\n> в **прошлый** вторник = last Tuesday\n> в **прошлую** пятницу = last Friday\n> в **прошлое** воскресенье = last Sunday\n\n"Last week" and "last year" have other endings.\n\n> на **прошлой** неделе = last week\n> в **прошлом** году = last year', form: 'accusative · singular', only: WEEKDAYS, genders: { m: ru('В прошлый _'), f: ru('В прошлую _'), n: ru('В прошлое _') } },

  // Around town. The English says how you go, which is what picks the verb. "Home" is домой, with no в.
  'go-to': { ...ru('Я иду в _'), english: "I'm walking to the {}.", commonNouns: true, form: 'accusative · singular', skip: ['дом', ...GONE_UP_TO], point: 'ru.motion' },
  'drive-to': { ...ru('Я еду в _'), form: 'accusative · singular', skip: ['дом'], point: 'ru.motion' },
  'where-is': { ...ru('Где _?'), lesson: '**Где** asks where something is. There\'s no word for "is", and the noun doesn\'t change.\n\n> **Где** вокзал? = Where is the station?\n\nTo ask where someone is going, use **куда**.\n\n> **Куда** ты идёшь? = Where are you going?' },
  'get-to': { ...ru('Как дойти до _?'), commonNouns: true, lesson: "Use **как дойти до** to ask the way when you're on foot. After **до** (to), the noun goes into the genitive.\n\n> Это вокзал. = This is the station.\n> Как дойти до **вокзала**? = How do I get to the station?\n\nIf you're going by car or bus, use **доехать**.\n\n> Как **доехать** до вокзала? = How do I get to the station?", form: 'genitive · singular', skip: ['этаж'], also: [{ ...ru('Как доехать до _?'), note: 'By car or bus' }] },

  // Work. The jobs are the pattern's own, since an instrumental after работаю is only ever one.
  'interested-in': { ...ru('Я интересуюсь _'), form: 'instrumental · singular', point: 'ru.instrumental' },
  'work-as': {
    ...ru('Я работаю _'), point: 'ru.instrumental',
    names: [['врачом', 'doctor'], ['учителем', 'teacher'], ['инженером', 'engineer'], ['программистом', 'programmer'], ['официантом', 'waiter']].map(([text, english]) => ({ ...ru(text), english, noun: 'count' as const })),
  },
  'need-to': { ...ru('Мне надо _'), lesson: '**Мне надо** means "I need to" or "I have to". The verb after it stays in the infinitive, its basic form.\n\n> **Мне** надо работать. = I need to work.\n\nTo talk about someone else, change **мне**. **Надо** stays the same.\n\n> **Тебе** надо работать. = You need to work.\n> **Ему** надо работать. = He needs to work.\n> **Нам** надо работать. = We need to work.', withObject: ru('Мне надо это _'), also: [{ ...ru('Мне нужно _'), withObject: ru('Мне нужно это _') }] },
  'work-at': { ...ru('Я работаю в _'), lesson: '**Я работаю в** says where you work. The noun goes into the prepositional.\n\n> Это школа. = This is a school.\n> Я работаю в **школе**. = I work at a school.\n\nA few places take **на** in place of **в**.\n\n> Я работаю **на** заводе. = I work at a factory.\n> Я работаю **на** почте. = I work at a post office.', form: 'prepositional · singular', skip: PLACE_IN_U },

  // Free time.
  'think-its': { ...ru('Я думаю, что это _'), point: 'ru.that', also: [{ ...ru('Я думаю, это _'), note: 'More casual' }] },
  'shall-we': { ...ru('Может, пойдём в _?'), lesson: 'Use **может, пойдём в** to suggest going somewhere. Word for word it\'s "maybe we\'ll go to". The noun goes into the accusative.\n\n> Это школа. = This is the school.\n> Может, пойдём в **школу**? = Shall we go to the school?\n\nEvents and open places take **на** in place of **в**.\n\n> Может, пойдём **на** концерт? = Shall we go to a concert?\n> Может, пойдём **на** рынок? = Shall we go to the market?', english: 'Shall we go to the {}?', slot: ['place'], verb: false, commonNouns: true, skip: ['дом', 'улица', 'этаж', ...GONE_UP_TO], form: 'accusative · singular', also: [{ ...ru('Пойдём в _?') }, { ...ru('Может, поедем в _?'), note: 'By car, bus or train' }] },

  // Friends.
  'helping': { ...ru('Я помогаю _'), form: 'dative · singular', point: 'ru.dative' },
  'calling': { ...ru('Я звоню _'), form: 'dative · singular', point: 'ru.dative' },
  'miss': { ...ru('Я скучаю по _'), form: 'dative · singular', point: 'ru.dative' },
  'visit': { ...ru('Я навещу _'), lesson: '**Я навещу** means "I\'ll visit". There\'s no separate word for "going to". The noun goes into the accusative.\n\n> Это мама. = This is Mom.\n> Я навещу **маму**. = I\'m going to see Mom.\n> Это мой брат. = This is my brother.\n> Я навещу **брата**. = I\'m going to see my brother.', form: 'accusative · singular', also: [{ ...ru('Я иду к _'), form: 'dative · singular', note: 'Going to their place' }] },
  'go-with': { ...ru('Я иду с _'), lesson: "**Я иду с** says who you're going with. After **с** (with), the noun goes into the instrumental.\n\n> Это мой брат. = This is my brother.\n> Я иду с **братом**. = I'm going with my brother.\n> Я иду с **мамой**. = I'm going with Mom.\n\nBefore some groups of consonants, **с** becomes **со**, so that it's easier to say.\n\n> Я иду **со** студентом. = I'm going with a student.", form: 'instrumental · singular', also: [{ ...ru('Я еду с _'), note: 'By car, bus or train' }] },

  // Clothes.
  'take-this': { ...ru('Я возьму этот _'), form: 'accusative · singular', skip: HE_ANIMALS, point: 'ru.demonstratives', genders: { m: ru('Я возьму этот _'), f: ru('Я возьму эту _'), n: ru('Я возьму это _') } },
  'how-much-that': { ...ru('Сколько стоит тот _?'), point: 'ru.demonstratives', genders: { m: ru('Сколько стоит тот _?'), f: ru('Сколько стоит та _?'), n: ru('Сколько стоит то _?') }, also: [{ ...ru('Сколько стоит этот _?'), genders: { m: ru('Сколько стоит этот _?'), f: ru('Сколько стоит эта _?'), n: ru('Сколько стоит это _?') }, note: 'When there is only one' }] },
  'favorite': { ...ru('Это мой любимый _'), lesson: 'Use this to say what you like best. **Мой** (my) and **любимый** (favorite) change with the gender of the noun.\n\n> Это **мой любимый** свитер. = This is my favorite sweater.\n> Это **моя любимая** песня. = This is my favorite song.\n> Это **моё любимое** платье. = This is my favorite dress.', english: 'This is my favorite {}.', genders: { m: ru('Это мой любимый _'), f: ru('Это моя любимая _'), n: ru('Это моё любимое _') } },
  // A quality word is written in the masculine, so the sentence is about something masculine: он слишком дорогой.
  'too': { ...ru('Он слишком _'), lesson: '**Слишком** before an adjective means "too", as in "too expensive".\n\n> Он **слишком** дорогой. = It\'s too expensive.\n\n**Он** means "it" for a masculine thing, such as **свитер** (sweater). For a feminine one, use **она** and change the adjective.\n\n> **Она** слишком **дорогая**. = It\'s too expensive.', skip: NO_DEGREE },

  // Weather. A verb's aspect decides which of these it fits (`aspect`, from the note's tag): буду takes an imperfective infinitive.
  'he-will': { ...ru('Он будет _'), english: "He'll be {}.", inflect: 'gerund', aspect: 'imperfective', point: 'ru.future' },
  'will-be-all-day': { ...ru('Я буду _ весь день'), aspect: 'imperfective', point: 'ru.future', also: [{ ...ru('Я весь день буду _') }] },
  // How it feels, in words of the pattern's own: only the -о words go here (мне холодно), and a note's tags don't tell холодно from холодный.
  'feel': { ...ru('Мне _'), english: "I'm {}.", point: 'ru.feel', names: [{ ...ru('холодно'), english: 'cold' }, { ...ru('тепло'), english: 'warm' }, { ...ru('жарко'), english: 'hot' }] },
  'are-you': { ...ru('Тебе _?'), point: 'ru.feel', names: [{ ...ru('холодно'), english: 'cold' }, { ...ru('тепло'), english: 'warm' }, { ...ru('жарко'), english: 'hot' }], also: [{ ...ru('Вам _?'), note: 'More formal' }] },
  'not-anymore': { ...ru('Он уже не _'), lesson: '**Уже не** means "not anymore".\n\n> Он **уже не** новый. = It\'s not new anymore.\n\n**Он** means "it" for a masculine thing. For a feminine one, use **она** and change the adjective.\n\n> **Она** уже не **новая**. = It\'s not new anymore.\n\nWithout **не**, **уже** means "already".' },

  // A day in my life, and the A2 units.
  'was-doing': { ...ru('Он весь день _'), english: 'He was {} all day.', form: 'past · он', aspect: 'imperfective', point: 'ru.imperfective', also: [{ ...ru('Он _ весь день') }] },
  // A command not to do something takes the imperfective (не говори), and one to do it once the perfective (подожди).
  'dont': { ...ru('Не _!'), form: 'imperative · ты', aspect: 'imperfective', point: 'ru.imperative', withObject: ru('Не _ это!'), skip: ['ехать'], also: [{ ...ru('Не надо _'), form: null, withObject: ru('Не надо это _') }, { ...ru('Не _те!'), withObject: ru('Не _те это!'), only: TE_ENDING, note: 'More formal' }] },
  'please-do': { ...ru('_, пожалуйста'), slot: ['action', 'task'], form: 'imperative · ты', aspect: 'perfective', point: 'ru.imperative', withObject: ru('_ это, пожалуйста'), also: [{ ...ru('_те, пожалуйста'), withObject: ru('_те это, пожалуйста'), only: TE_ENDING, note: 'More formal' }] },
  'one-must': { ...ru('Надо _'), point: 'ru.impersonal', withObject: ru('Надо это _'), also: [{ ...ru('Нужно _'), withObject: ru('Нужно это _') }, { ...ru('Тебе надо _'), withObject: ru('Тебе надо это _'), note: 'To a friend' }, { ...ru('Вам надо _'), withObject: ru('Вам надо это _'), note: 'More formal' }] },
  'can-here': { ...ru('Здесь можно _'), point: 'ru.impersonal', withObject: ru('Здесь можно это _'), also: [{ ...ru('Здесь ты можешь _'), withObject: ru('Здесь ты можешь это _'), note: 'To a friend' }, { ...ru('Здесь вы можете _'), withObject: ru('Здесь вы можете это _'), note: 'More formal' }] },
  // Not allowed takes the imperfective: здесь нельзя входить. With a perfective, нельзя is "it can't be done".
  'cant-here': { ...ru('Здесь нельзя _'), aspect: 'imperfective', point: 'ru.impersonal', withObject: ru('Здесь нельзя это _') },
  'craving': { ...ru('Мне хочется _'), lesson: "Use **мне хочется** for something you feel like eating or drinking. The noun goes into the genitive.\n\n> Это суп. = This is soup.\n> Мне хочется **супа**. = I'm craving soup.\n\nIt's also for something you feel like doing. The verb stays in the infinitive, its basic form.\n\n> Мне хочется **спать**. = I feel like sleeping.", form: 'genitive · singular' },
  'allergic': { ...ru('У меня аллергия на _'), lesson: '**У меня аллергия на** means "I\'m allergic to". Word for word it\'s "I have an allergy to". The noun goes into the accusative.\n\n> Это рыба. = This is fish.\n> У меня аллергия на **рыбу**. = I\'m allergic to fish.', form: 'accusative · singular' },
  'walk-every-day': { ...ru('Каждый день я хожу в _'), commonNouns: true, form: 'accusative · singular', skip: ['дом', ...GONE_UP_TO], point: 'ru.motion_often', also: [{ ...ru('Я хожу в _ каждый день') }] },
  'drive-every-day': { ...ru('Каждый день я езжу в _'), commonNouns: true, form: 'accusative · singular', skip: ['дом'], point: 'ru.motion_often', also: [{ ...ru('Я езжу в _ каждый день') }] },
  'how-long': { ...ru('Сколько ехать до _?'), lesson: "Use **сколько ехать до** to ask how long a trip takes by car, bus or train. After **до** (to), the noun goes into the genitive.\n\n> Это Москва. = This is Moscow.\n> Сколько ехать до **Москвы**? = How long does it take to get to Moscow?\n\nIf you're going on foot, use **идти**.\n\n> Сколько **идти** до вокзала? = How long does it take to walk to the station?", form: 'genitive · singular', also: [{ ...ru('Как долго ехать до _?') }, { ...ru('Сколько идти до _?'), only: WALKED_TO, note: 'On foot' }] },
  'dont-forget': { ...ru('Не забудь _'), lesson: "Use **не забудь** to tell a friend not to forget something. The noun goes into the accusative.\n\n> Это сумка. = This is a bag.\n> Не забудь **сумку**. = Don't forget the bag.\n\nTo someone you call **вы**, use **не забудьте**.\n\n> **Не забудьте** сумку. = Don't forget the bag.", form: 'accusative · singular', skip: HE_ANIMALS, also: [{ ...ru('Не забудьте _'), note: 'More formal' }] },
  'most': { ...ru('Это самый _'), point: 'ru.superlative', skip: NO_DEGREE },
  'like-most': { ...ru('Больше всего я люблю _'), form: 'accusative · singular', point: 'ru.superlative', also: [{ ...ru('Больше всего мне нравится _'), form: null }] },
  'been-to': { ...ru('Вы когда-нибудь были в _?'), lesson: 'Use this to ask whether someone has ever been somewhere. **Когда-нибудь** means "ever". After **в** (in), the noun goes into the prepositional.\n\n> Это Москва. = This is Moscow.\n> Вы когда-нибудь были в **Москве**? = Have you ever been to Moscow?\n\nTo a friend, use **был** for a man and **была** for a woman.\n\n> Ты когда-нибудь **был** в Москве? = Have you ever been to Moscow?\n> Ты когда-нибудь **была** в Москве? = Have you ever been to Moscow?', form: 'prepositional · singular', skip: [...PLACE_IN_U, 'памятник'], also: [{ ...ru('Ты когда-нибудь был в _?'), note: 'To a friend, a man' }, { ...ru('Ты когда-нибудь была в _?'), note: 'To a friend, a woman' }] },
  'hurts': { ...ru('У меня болит _'), point: 'ru.hurts' },
  'hurt-many': { ...ru('У меня болят _'), form: 'nominative · plural', point: 'ru.hurts' },
  'since': { ...ru('С _'), lesson: '**С** means "since". The noun goes into the genitive.\n\n> понедельник = Monday\n> с **понедельника** = since Monday\n> с **пятницы** = since Friday\n\nBefore some groups of consonants, **с** becomes **со**, so that it\'s easier to say.\n\n> **со** вторника = since Tuesday', form: 'genitive · singular' },
  'should': { ...ru('Тебе стоит _'), lesson: 'Use **тебе стоит** to give a friend advice. The verb after it stays in the infinitive, its basic form.\n\n> **Тебе стоит** отдохнуть. = You should rest.\n\nTo someone you call **вы**, use **вам**.\n\n> **Вам стоит** отдохнуть. = You should rest.\n\nYou may know **стоит** from prices, where it means "costs".', withObject: ru('Тебе стоит это _'), also: [{ ...ru('Вам стоит _'), withObject: ru('Вам стоит это _'), note: 'More formal' }] },
  'that-i-like': { ...ru('_, который я люблю'), skip: HE_ANIMALS, point: 'ru.relative', genders: { m: ru('_, который я люблю'), f: ru('_, которую я люблю'), n: ru('_, которое я люблю') }, also: [{ ...ru('_, который мне нравится'), genders: { m: ru('_, который мне нравится'), f: ru('_, которая мне нравится'), n: ru('_, которое мне нравится') } }] },
  'afraid-of': { ...ru('Я боюсь _'), lesson: '**Я боюсь** means "I\'m afraid of". There\'s no separate word for "of". The noun goes into the genitive.\n\n> Это собака. = This is a dog.\n> Я боюсь **собаки**. = I\'m afraid of the dog.\n\nTo talk about someone else, change **боюсь**.\n\n> Ты **боишься** собаки? = Are you afraid of the dog?\n> Он **боится** собаки. = He\'s afraid of the dog.', form: 'genitive · singular' },
  'hate': { ...ru('Я ненавижу _'), lesson: '**Я ненавижу** means "I hate". The noun goes into the accusative.\n\n> Это рыба. = This is fish.\n> Я ненавижу **рыбу**. = I hate fish.\n\nIt\'s a strong word. For something milder, use **не люблю**.\n\n> Я **не люблю** рыбу. = I don\'t like fish.', form: 'accusative · singular' },
  'because-must': { ...ru('Я остаюсь, потому что мне надо _'), point: 'ru.because', withObject: ru('Я остаюсь, потому что мне надо это _'), also: [{ ...ru('Я остаюсь, потому что мне нужно _'), withObject: ru('Я остаюсь, потому что мне нужно это _') }, { ...ru('Я остаюсь, потому что я должен _'), speakers: { masculine: ru('Я остаюсь, потому что я должен _') }, withObject: ru('Я остаюсь, потому что я должен это _') }, { ...ru('Я остаюсь, потому что я должна _'), speakers: { feminine: ru('Я остаюсь, потому что я должна _') }, withObject: ru('Я остаюсь, потому что я должна это _') }] },
  'worried': { ...ru('Я волнуюсь за _'), lesson: '**Я волнуюсь за** means "I\'m worried about" a person. The noun goes into the accusative.\n\n> Это мама. = This is Mom.\n> Я волнуюсь за **маму**. = I\'m worried about Mom.\n\nIf you\'re worried about a thing, use **из-за** and the genitive.\n\n> Я волнуюсь **из-за работы**. = I\'m worried about work.', form: 'accusative · singular' },
  // About a man, so a course unit has its card before Speaking about yourself is chosen.
  'proud-of': { ...ru('Он гордится _'), lesson: '**Он гордится** means "he\'s proud of". There\'s no separate word for "of". The noun goes into the instrumental.\n\n> Это его сын. = This is his son.\n> Он гордится **сыном**. = He\'s proud of his son.\n> Он гордится **дочерью**. = He\'s proud of his daughter.', english: "He's proud of {}.", form: 'instrumental · singular' },
  'like-more': { ...ru('Я люблю _ больше, чем кофе'), form: 'accusative · singular', skip: ['кофе'], point: 'ru.comparative', also: [{ ...ru('Мне больше нравится _, чем кофе'), form: null }] },
  'very': { ...ru('Он очень _'), lesson: '**Очень** before an adjective means "very".\n\n> Он **очень** усталый. = He\'s very tired.\n\nFor a woman, the adjective changes.\n\n> Она очень **усталая**. = She\'s very tired.', english: "He's very {}.", skip: NO_DEGREE },
  // About a man, like he-has, so the point has a sentence before Speaking about yourself is chosen.
  'he-would-do': { ...ru('Он бы _'), form: 'past · он', point: 'ru.conditional', withObject: ru('Он бы это _'), also: [{ ...ru('Он _ бы'), withObject: ru('Он _ бы это') }] },
  // Said of yourself, so it takes the speaker's gender: хотел or хотела (Speaking about yourself).
  'id-like-to': { ...ru('Я бы хотел _'), point: 'ru.conditional', speakers: { masculine: ru('Я бы хотел _'), feminine: ru('Я бы хотела _') }, also: [{ ...ru('Я хотел бы _'), speakers: { masculine: ru('Я хотел бы _'), feminine: ru('Я хотела бы _') } }] },
  'if-time': { ...ru('Если у тебя есть время, мы можем _'), aspect: 'perfective', point: 'ru.if', withObject: ru('Если у тебя есть время, мы можем это _'), also: [{ ...ru('Если у вас есть время, мы можем _'), withObject: ru('Если у вас есть время, мы можем это _'), note: 'More formal' }, { ...ru('Если у тебя будет время, мы можем _'), withObject: ru('Если у тебя будет время, мы можем это _') }, { ...ru('Если у тебя есть время, то мы можем _'), withObject: ru('Если у тебя есть время, то мы можем это _') }] },
  'so-i-can': { ...ru('Я коплю деньги, чтобы _'), point: 'ru.purpose', withObject: ru('Я коплю деньги, чтобы это _'), skip: ['идти', 'ходить', 'выходить', 'покупать'] },
  'planning': { ...ru('Я собираюсь _'), lesson: '**Я собираюсь** means "I\'m planning to". The verb after it stays in the infinitive, its basic form.\n\n> Я **собираюсь** переехать. = I\'m planning to move.\n\nTo talk about someone else, change **собираюсь**.\n\n> Ты **собираешься** переехать? = Are you planning to move?\n> Он **собирается** переехать. = He\'s planning to move.', withObject: ru('Я собираюсь это _') },
  'wish-you': { ...ru('Желаю тебе _'), lesson: '**Желаю тебе** means "I wish you". What you wish goes into the genitive.\n\n> счастье = happiness\n> Желаю тебе **счастья**. = I wish you happiness.\n\nTo several people, or to someone you call **вы**, use **вам**.\n\n> Желаю **вам** счастья. = I wish you happiness.', form: 'genitive · singular', also: [{ ...ru('Желаю вам _'), note: 'More formal' }] },
  // Asking for one thing once, which is the perfective.
  'could-you': { ...ru('Вы можете _?'), lesson: 'Use **вы можете** to ask someone politely to do something. The verb after it stays in the infinitive, its basic form.\n\n> **Вы можете** повторить? = Could you repeat that?\n\nTo a friend, use **ты можешь**.\n\n> **Ты можешь** повторить? = Could you repeat that?\n\nRussian verbs come in pairs. To ask for something once, use the perfective one: **повторить**, not **повторять**.', aspect: 'perfective', withObject: ru('Вы можете это _?'), also: [{ ...ru('Ты можешь _?'), withObject: ru('Ты можешь это _?'), note: 'To a friend' }] },
  'he-did': { ...ru('Он наконец _'), english: 'He finally {}.', form: 'past · он', aspect: 'perfective', point: 'ru.perfective', withObject: ru('Он наконец это _') },
  'just': { ...ru('Он только что _'), lesson: '**Только что** with the past tense means "just", for something that happened a moment ago.\n\n> Он **только что** пришёл. = He\'s just arrived.\n\nFor a woman, the verb has a different ending.\n\n> Она **только что** пришла. = She\'s just arrived.', english: "He's just {}.", form: 'past · он', aspect: 'perfective', withObject: ru('Он это только что _') },
  // Something bad that nearly happened is чуть не, not почти (он чуть не упал), so those verbs are left out.
  'almost': { ...ru('Он почти _'), lesson: '**Почти** with the past tense means "almost".\n\n> Он **почти** закончил. = He\'s almost finished.\n\nFor a woman, the verb has a different ending.\n\n> Она **почти** закончила. = She\'s almost finished.\n\nFor something bad that nearly happened, use **чуть не**.\n\n> Он **чуть не** упал. = He almost fell.', english: "He's almost {}.", form: 'past · он', aspect: 'perfective', skip: ['забыть', 'потерять', 'упасть', 'опоздать', 'заболеть', 'простудиться', 'пропасть', 'умереть', 'разбить', 'сломать', 'потеряться', 'заблудиться'], withObject: ru('Он это почти _') },
};
