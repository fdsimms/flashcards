import { plainSentences as m } from '../contrastBuild';
import type { SortMeanings } from '../contrastSort';

/** The meanings Russian's Which word fits sets are sorted by (src/tools/contrastSort.ts says how to write one). Hand-written; a Russian speaker's check is worth more than the tests. */
export const RUSSIAN_SORTS: SortMeanings = {
  'ru-aspect-do': m([
    ['Что ты _ по выходным?', 0, 'What do you do on weekends?', 'делаешь'],
    ['Она сейчас _ уроки.', 0, "She's doing her homework right now.", 'делает'],
    ['Он всегда _ одну и ту же ошибку.', 0, 'He always makes the same mistake.', 'делает'],
    ['Не _ этого!', 0, "Don't do that!", 'делай'],
    ['Она _ всё за час.', 1, 'She did everything in an hour.', 'сделала'],
    ['Я сейчас _ чай.', 1, "I'll make tea in a second.", 'сделаю'],
    ['_ мне бутерброд!', 1, 'Make me a sandwich!', 'Сделай'],
    ['Наконец-то он это _!', 1, 'He finally did it!', 'сделал'],
  ]),
  'ru-aspect-buy': m([
    ['Она каждый месяц _ туфли.', 0, 'She buys shoes every month.', 'покупает'],
    ['Они сейчас _ дом.', 0, "They're in the middle of buying a house.", 'покупают'],
    ['Он никогда не _ одежду в интернете.', 0, 'He never buys clothes online.', 'покупает'],
    ['Не _ больше хлеба!', 0, "Don't buy any more bread!", 'покупай'],
    ['Вчера она _ велосипед.', 1, 'She bought a bike yesterday.', 'купила'],
    ['_ мне мороженое!', 1, 'Buy me an ice cream!', 'Купи'],
    ['Через год они _ квартиру.', 1, "In a year they'll buy an apartment.", 'купят'],
    ['Он уже _ подарки.', 1, "He's already bought the presents.", 'купил'],
  ]),
  'ru-walk': m([
    ['Смотри, к нам _ Оля!', 0, 'Look, Olya is walking over to us!', 'идёт'],
    ['Завтра мы _ на концерт.', 0, "We're going to a concert tomorrow.", 'идём'],
    ['_ прямо, потом налево.', 0, 'Walk straight, then left.', 'Идите'],
    ['Весь день _ снег.', 0, "It's been snowing all day.", 'идёт'],
    ['По воскресеньям мы _ к бабушке.', 1, "On Sundays we go to Grandma's.", 'ходим'],
    ['После операции он снова _.', 1, 'He can walk again after the operation.', 'ходит'],
    ['Он _ в бассейн два раза в неделю.', 1, 'He goes to the pool twice a week.', 'ходит'],
    ['Они часто _ в кино.', 1, 'They often go to the movies.', 'ходят'],
  ]),
  'ru-ride': m([
    ['В субботу мы _ на свадьбу в Казань.', 0, "On Saturday we're going to a wedding in Kazan.", 'едем'],
    ['Наш автобус _!', 0, 'Our bus is coming!', 'едет'],
    ['Помедленнее, мы _ слишком быстро!', 0, "Slow down, we're going too fast!", 'едем'],
    ['Я сейчас _ к врачу.', 0, "I'm driving to the doctor right now.", 'еду'],
    ['Она каждый день _ на автобусе.', 1, 'She rides the bus every day.', 'ездит'],
    ['Летом они каждые выходные _ на озеро.', 1, 'In the summer they go to the lake every weekend.', 'ездят'],
    ['Дедушка больше не _ на машине.', 1, "Grandpa doesn't drive anymore.", 'ездит'],
    ['Мы часто _ в командировки.', 1, 'We often go on business trips.', 'ездим'],
  ]),
};
