import { wordFactsOf, type WordFacts } from './words';

/** What the learner simulation has to know of the Russian course's words, a line a word as words.ts writes Polish's. */
const TABLE = `
привет: x - greetings
здравствуйте: x - greetings
добрый день: x - greetings
добрый вечер: x - greetings
до свидания: x - greetings
пока: x - greetings
пожалуйста: x - -
спасибо: x - -
не понимаю: x - -
повторите, пожалуйста: x - -
извините: x - -
очень приятно: x - greetings
как дела?: x - greetings
да: x - -
нет: x - -
не: x - -
меня зовут: x - -
откуда: x - question
из: x - preposition
я: x - pronouns
ты: x - pronouns
вы: x - pronouns
это: x - -
говорить: vi action say
читать: vi action hobbies
писать: vi action hobbies
слушать: vi action hobbies
играть: vi action hobbies
русский: a - - +
английский: a - -
что: x - question
как: x - question
хорошо: x - -
сейчас: x - whenwords
и: x - link
кофе: mu food drinks +
чай: mu food drinks
вода: fu food drinks +
книга: fc thing -
телефон: mc thing - +
Россия: fa place countries +
Москва: fa place - +
Петербург: ma place - +
Англия: fa place countries +
Америка: fa place countries +
Канада: fa place countries +
семья: fg person family
мама: fc person family +
папа: mc person family +
родители: pp person family
сестра: fc person family +
брат: mc person family +
бабушка: fc person family +
дедушка: mc person family
сын: mc person family +
дочь: fc person family +
жена: fc person family
муж: mc person family
ребёнок: mc person family
дети: pp person family
тётя: fc person family
дядя: mc person family
есть: vi task -
мой: x - possessive +
твой: x - possessive
его: x - possessive
её: x - possessive
мы: x - pronouns
наш: x - possessive
чей: x - question
любить: vit - -
фотография: fc thing - +
вместе: x - -
старший: a quality -
младший: a quality -
сколько тебе лет?: x - -
кто: x - question
а: x - link
но: x - link
тоже: x - -
собака: fc thing animals
кот: mc thing animals +
сок: mu food drinks
молоко: nu food drinks +
пиво: nu food drinks
вино: nu food drinks +
торт: mc food -
мороженое: nu food -
бутерброд: mc food -
сахар: mu food - +
кафе: nc place - +
ресторан: mc place - +
официант: mc person -
пить: vi task -
хотеть: vi - modal
мочь: vi - modal
можно: x - modal
заказать: vpt task -
платить: vi task -
счёт: mc thing -
карта: fc thing - +
наличные: pu thing -
столик: mc thing -
меню: nc thing - +
ещё: x - -
с собой: x - -
приятного аппетита: x - -
туалет: mc place - +
магазин: mc place shops
рынок: mc place shops
хлеб: mu food foods
сыр: mu food foods
масло: nu food foods
яйцо: nc food foods
мясо: nu food foods
курица: fu food foods
рыба: fu food foods
картошка: fp food foods
рис: mu food foods +
макароны: pp food foods +
яблоко: nc food foods
фрукт: mc food foods +
овощ: mc food foods
купить: vpt task buy
покупать: vit task buy
искать: vit - -
нужен: x - -
сколько: x - question
стоить: vi - -
рубль: mc thing - +
килограмм: mc - - +
пакет: mc thing - +
бутылка: fc thing - +
один: x - numbers
два: x - numbers
три: x - numbers +
четыре: x - numbers
пять: x - numbers
десять: x - numbers
сто: x - numbers
без: x - -
открыто: x - openclosed
закрыто: x - openclosed
дом: mc place rooms
квартира: fc place rooms
комната: fc place rooms
кухня: fc place rooms
ванная: fc place rooms
спальня: fc place rooms
стол: mc thing furniture
стул: mc thing furniture
кровать: fc thing furniture
шкаф: mc thing furniture
ящик: mc thing furniture
холодильник: mc thing furniture
лампа: fc thing furniture +
окно: nc thing furniture
дверь: fc thing furniture +
стена: fc thing furniture
этаж: mc place -
телевизор: mc thing furniture +
ключ: mc thing -
сумка: fc thing -
жить: vi - -
где: x - question
здесь: x - where
там: x - where
в: x - preposition
на: x - preposition
под: x - preposition
над: x - preposition
рядом: x - preposition
думать: vi action thinking
понедельник: ma time weekdays
вторник: ma time weekdays
среда: fa time weekdays
четверг: ma time weekdays
пятница: fa time weekdays
суббота: fa time weekdays +
воскресенье: na time weekdays
день: mc time spans
неделя: fc time spans
сегодня: x - whenwords
завтра: x - whenwords
вчера: x - whenwords
уже: x - -
утром: x - dayparts
вечер: mc time dayparts
ночь: fc time dayparts
когда: x - question
он: x - pronouns
она: x - pronouns
они: x - pronouns
делать: vit action -
сделать: vpt action -
поесть: vp task -
прийти: vp - coming
прошлый: a - -
потом: x - whenwords
город: mc place town
улица: fc place town
площадь: fc place town +
центр: mc place town +
парк: mc place town +
школа: fc place town +
театр: mc place town +
музей: mc place town +
больница: fc place town
банк: mc place town +
почта: fc place town
церковь: fc place town +
вокзал: mc place town
метро: nc place town +
идти: vi action going
ехать: vi action going
дойти: vp - going
прямо: x - directions
направо: x - directions
налево: x - directions
повернуть: vp action -
угол: mc place -
далеко: x - directions
близко: x - directions
до: x - preposition
вход: mc place inout
выход: mc place inout
от себя: x - pushpull
на себя: x - pushpull
работа: fu activity -
работать: vi activity -
профессия: fc - - +
учитель: mc person jobs
врач: mc person jobs
студент: mc person jobs +
программист: mc person jobs +
инженер: mc person jobs +
начальник: mc person jobs
офис: mc place - +
завод: mc place -
компания: fc place - +
коллега: mc person friends +
компьютер: mc thing - +
встреча: fc activity -
задание: nc thing -
проект: mc thing - +
клиент: mc person jobs +
деньги: pu thing -
зарабатывать: vi - -
занят: x - -
обычно: x - frequency
надо: x - modal
интересоваться: vi - - +
музыка: fu thing - +
концерт: mc activity - +
выходные: mp time -
кино: nc place town +
фильм: mc thing - +
смотреть: vit activity hobbies
игра: fc activity -
спорт: mu activity - +
футбол: mu activity - +
бассейн: mc place - +
плавать: vi activity hobbies
танцевать: vi activity hobbies +
петь: vi activity hobbies
песня: fc thing -
гулять: vi activity -
вечеринка: fc activity -
идея: fc thing - +
интересный: a quality opinions +
скучный: a quality opinions
отличный: a quality opinions
свободный: a quality -
друг: mc person friends
подруга: fc person friends
знакомый: mc person friends
сосед: mc person friends
девушка: fc person people
парень: mc person people
человек: mc person people
люди: pp person people
женщина: fc person people
мужчина: mc person people
добрый: a quality opinions
имя: nc thing -
с: x - preposition
знать: vit - -
помогать: vi task -
звонить: vi task -
давать: vit - giving
показывать: vit - giving
навестить: vpt activity -
скучать: vi - -
верить: vi - -
сообщение: nc thing -
кто-то: x - question
без проблем: x - -
дай знать: x - -
одежда: fp thing clothes
рубашка: fc thing clothes
свитер: mc thing clothes +
брюки: pp thing clothes
платье: nc thing clothes
куртка: fc thing clothes
пальто: nc thing clothes
обувь: fp thing clothes
шапка: fc thing clothes
размер: mc thing -
цвет: mc thing -
чёрный: a quality colors
белый: a quality colors
красный: a quality colors
синий: a quality colors
зелёный: a quality colors
большой: a quality size
маленький: a quality size
новый: a quality - +
дорогой: a quality price
дешёвый: a quality price
любимый: a - -
этот: x - -
тот: x - -
примерить: vpt task -
подходить: vi - -
взять: vpt action -
слишком: x - -
погода: fu thing weather
прогноз: mc thing weather +
солнце: nu thing weather +
светить: vi - -
дождь: mu thing weather
идёт дождь: x - weather
снег: mu thing weather +
ветер: mu thing weather
облако: nc thing weather
зонт: mc thing -
холодно: x - temperature
тепло: x - temperature
жарко: x - temperature
температура: fu thing weather +
градус: mc - - +
весна: fa time seasons
лето: na time seasons
осень: fa time seasons
зима: fa time seasons
месяц: mc time spans
быть: vi - -
весь: a - -
хороший: a quality opinions
плохой: a quality opinions
просыпаться: vi action routine
вставать: vi action routine
мыться: vi action routine
одеваться: vi action routine
завтрак: mu food meals
обед: mu food meals
ужин: mu food meals
выходить: vi action coming
возвращаться: vi action coming
начинать: vit task startstop
заканчивать: vit task startstop
час: mc time spans
минута: fc time spans +
рано: x - -
поздно: x - -
сначала: x - -
каждый день: x - frequency
всегда: x - frequency
часто: x - frequency
иногда: x - frequency
никогда: x - frequency
время: nu thing -
спать: vi action routine
ложиться: vi action routine
готовить: vi activity cooking
рецепт: mc thing - +
суп: mu food foods +
салат: mu food foods +
лук: mu food foods
чеснок: mu food foods
соль: fu food foods +
перец: mu food foods +
кастрюля: fc thing kitchen
нож: mc thing kitchen
ложка: fc thing kitchen
тарелка: fc thing kitchen
резать: vit task cooking
добавить: vpt task cooking
мешать: vit task cooking
печь: vit task cooking
попробовать: vpt task cooking
открыть: vpt action -
подождать: vp action -
вкусный: a quality -
голодный: a feeling states
нельзя: x - modal
мне хочется: x - -
аллергия: fc thing illness +
поезд: mc thing vehicles
автобус: mc thing vehicles +
трамвай: mc thing vehicles +
машина: fc thing vehicles +
велосипед: mc thing vehicles
самолёт: mc thing vehicles
такси: nc thing vehicles +
билет: mc thing -
остановка: fc place stations
платформа: fc place stations +
аэропорт: mc place stations +
ходить: vi action going
ездить: vi action going
поехать: vp action going
садиться: vi action onoff
пересадка: fc activity -
уезжать: vi - coming
приезжать: vi - coming
опаздывать: vi action -
забыть: vpt - -
дорога: fc place -
как долго: x - question
осторожно: x - -
не работает: x - openclosed
не курить: x - -
отпуск: mu activity -
гостиница: fc place -
бронь: fc thing -
чемодан: mc thing -
паспорт: mc thing - +
море: nc place nature
пляж: mc place nature
остров: mc place nature
горы: pp place nature
озеро: nc place nature
экскурсия: fc activity - +
памятник: mc place -
вид: mc thing -
турист: mc person - +
за границей: x - -
путешествие: nc activity -
красивый: a quality looks
когда-нибудь: x - -
проводить: vit - -
оставаться: vi action -
самый: a - -
больше всего: x - compare
тело: nc thing body
голова: fc thing body
рука: fc thing body
нога: fc thing body
глаз: mc thing body
ухо: nc thing body
живот: mc thing body
спина: fc thing body
зуб: mc thing body
горло: nc thing body
болеть: vi - -
больной: a quality states
здоровый: a quality states
жар: mc thing illness
простуда: fc thing illness
кашель: mc thing illness
лекарство: nc thing illness
таблетка: fc thing illness +
аптека: fc place shops
приём: mc activity -
чувствовать себя: vi action -
отдохнуть: vp action -
помогите!: x - -
животное: nc thing animals
птица: fc thing animals
лошадь: fc thing animals
корова: fc thing animals +
медведь: mc thing animals
змея: fc thing animals
лес: mc place nature
дерево: nc thing plants +
цветок: mc thing plants
трава: fu thing plants
река: fc place nature
поле: nc place nature
деревня: fc place nature
сад: mc place nature
земля: fu place nature
небо: nu place nature
прогулка: fc activity -
дикий: a quality -
бояться: vi - -
ненавидеть: vit - -
который: x - question
счастливый: a feeling moods
грустный: a feeling moods
злой: a feeling moods
спокойный: a feeling moods
довольный: a feeling moods
усталый: a feeling moods
гордый: a feeling moods
гордиться: vi - moodverbs
волноваться: vi action moodverbs
радоваться: vi action moodverbs
плакать: vi action moodverbs
смеяться: vi action moodverbs
чувство: nc thing -
настроение: nc thing -
страх: mu thing -
радость: fu thing -
проблема: fc thing - +
мне жаль: x - -
почему: x - question
потому что: x - because
высокий: a quality looks
невысокий: a quality looks
молодой: a quality age
старый: a quality age
толстый: a quality looks
стройный: a quality looks
волосы: mu thing body
лицо: nc thing body
борода: fc thing body +
очки: mp thing -
умный: a quality opinions
весёлый: a quality opinions
застенчивый: a quality opinions
тёмный: a quality colors
светлый: a quality colors
выглядеть: vi - -
характер: mc thing - +
возраст: mu thing -
похожий: a quality -
чем: x - -
больше: x - compare
меньше: x - compare
план: mc thing - +
мечта: fc thing -
мечтать: vi action thinking
надеяться: vi - thinking
собираться: vi - -
решить: vp action -
предпочитать: vit - -
будущее: na thing -
следующий: a - -
год: mc time spans
может быть: x - maybe
точно: x - maybe
если: x - if
чтобы: x - if
путешествовать: vi activity -
переехать: vp task -
копить: vi task -
изменить: vpt task -
научиться: vp task -
праздник: mc time holidays
Новый год: ma time holidays
Рождество: na time holidays
Пасха: fa time holidays
день рождения: mc time holidays
свадьба: fc activity -
подарок: mc thing -
пожелание: nc thing -
желать: vi - -
гость: mc person - +
приглашать: vit task -
праздновать: vi activity -
ёлка: fc thing -
здоровье: nu thing -
счастье: nu thing -
удача: fu thing -
любовь: fu thing -
успех: mu thing -
поздравляю!: x - wishes
с днём рождения!: x - wishes
с Новым годом!: x - wishes
за здоровье!: x - wishes
язык: mc thing -
по-русски: x - -
урок: mc activity -
слово: nc thing language
предложение: nc thing language
вопрос: mc thing language
ответ: mc thing language
ошибка: fc thing language
учиться: vi activity study
понимать: vi - study
помнить: vit - study
забывать: vit - study
повторить: vp action study
объяснить: vpt action study
перевести: vpt action study
помочь: vp task -
спрашивать: vi task study
отвечать: vi task study
значить: vi - study
трудный: a quality -
лёгкий: a quality -
медленно: x - -
ещё раз: x - -
история: fc thing - +
случиться: vp - -
стать: vp - -
вдруг: x - -
тогда: x - whenwords
позже: x - whenwords
в начале: x - whenwords
наконец: x - -
к сожалению: x - -
к счастью: x - -
встретить: vpt task -
потерять: vpt action losefind
найти: vpt action losefind
увидеть: vpt action senses
услышать: vpt action senses
сказать: vpt action say
спросить: vp task say
вернуться: vp action coming
закончить: vpt task startstop
назад: x - -
последний: a - -
только что: x - -
почти: x - -
`;

/** Each course word's facts, by its entry. */
export const RUSSIAN_WORD_FACTS: ReadonlyMap<string, WordFacts> = wordFactsOf(TABLE);
