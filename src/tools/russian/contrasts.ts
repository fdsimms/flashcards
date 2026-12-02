import { aspectPair as pair, plainSet } from '../contrastBuild';
import type { ContrastSet } from '../contrasts';

/** Russian's Which word fits sets (src/tools/contrasts.ts). Hand-written; a Russian speaker's check is worth more than the tests. */
export const RUSSIAN_CONTRASTS: readonly ContrastSet[] = [
  plainSet('ru-aspect-do', pair('делать', 'сделать'), [
    ['Что ты _ вчера вечером?', 0, 'What were you doing last night?', 'делал'],
    ['Я уже _ домашнее задание.', 1, "I've already done my homework.", 'сделал'],
    ['Каждое утро он _ зарядку.', 0, 'Every morning he does his exercises.', 'делает'],
    ['Завтра я _ это, обещаю.', 1, "I'll do it tomorrow, I promise.", 'сделаю'],
    ['Не мешай, я _ уроки.', 0, "Don't bother me, I'm doing my homework.", 'делаю'],
    ['Кто _ этот торт? Очень вкусно!', 1, 'Who made this cake? It tastes great!', 'сделал'],
    ['Ты _ всё, что я просил?', 1, 'Did you do everything I asked?', 'сделал'],
    ['Я люблю _ фотографии.', 0, 'I love taking photos.', 'делать'],
    ['Он _ ошибку и сразу её исправил.', 1, 'He made a mistake and fixed it right away.', 'сделал'],
    ['Мы часто _ перерывы.', 0, 'We often take breaks.', 'делаем'],
  ]),
  plainSet('ru-aspect-buy', pair('покупать', 'купить'), [
    ['Я всегда _ хлеб в этом магазине.', 0, 'I always buy bread at this store.', 'покупаю'],
    ['Вчера я _ новый телефон.', 1, 'Yesterday I bought a new phone.', 'купил'],
    ['_, пожалуйста, молоко.', 1, 'Please buy some milk.', 'Купи'],
    ['Раньше мы _ газеты каждый день.', 0, 'We used to buy newspapers every day.', 'покупали'],
    ['Завтра я _ билеты.', 1, "Tomorrow I'll buy the tickets.", 'куплю'],
    ['Не _ это, слишком дорого.', 0, "Don't buy that, it's too expensive.", 'покупай'],
    ['Где ты _ эту куртку?', 1, 'Where did you buy this jacket?', 'купил'],
    ['Она часто _ цветы.', 0, 'She often buys flowers.', 'покупает'],
    ['Мы _ продукты, когда ты позвонил.', 0, 'We were buying groceries when you called.', 'покупали'],
    ['Я наконец _ машину!', 1, 'I finally bought a car!', 'купил'],
  ]),
  plainSet('ru-walk', [
    { word: 'идти', rule: 'To go on foot in one direction, now or at the moment told about: я иду домой, мне пора идти. Also rain falling and a movie playing.' },
    { word: 'ходить', rule: 'To go on foot there and back, again and again, or in general: я хожу в спортзал, ребёнок уже ходит.' },
  ], [
    ['Куда ты _?', 0, 'Where are you going?', 'идёшь'],
    ['Я каждый день _ в спортзал.', 1, 'I go to the gym every day.', 'хожу'],
    ['Смотри, _ дождь.', 0, "Look, it's raining.", 'идёт'],
    ['Ребёнок уже _.', 1, 'The baby is already walking.', 'ходит'],
    ['Сейчас я _ домой.', 0, "I'm walking home now.", 'иду'],
    ['Вчера мы _ в театр.', 1, 'Yesterday we went to the theater.', 'ходили'],
    ['Когда я _ на работу, я встретил друга.', 0, 'When I was walking to work, I met a friend.', 'шёл'],
    ['Мы любим _ по лесу.', 1, 'We like walking in the woods.', 'ходить'],
    ['Этот автобус _ до центра?', 1, 'Does this bus go downtown?', 'ходит'],
    ['Он часто _ к врачу.', 1, 'He often goes to the doctor.', 'ходит'],
    ['Фильм _ два часа.', 0, 'The movie runs for two hours.', 'идёт'],
  ]),
  plainSet('ru-ride', [
    { word: 'ехать', rule: 'To go by car, bus or train in one direction, now or at the moment told about: я еду домой.' },
    { word: 'ездить', rule: 'To go by car, bus or train there and back, again and again, or in general: мы ездим на море каждое лето.' },
  ], [
    ['Завтра я _ в Москву.', 0, "Tomorrow I'm going to Moscow.", 'еду'],
    ['Каждое лето мы _ на море.', 1, 'Every summer we go to the seaside.', 'ездим'],
    ['Куда _ этот поезд?', 0, 'Where is this train going?', 'едет'],
    ['Ты когда-нибудь _ в Китай?', 1, 'Have you ever been to China?', 'ездил'],
    ['Она _ на работу на метро.', 1, 'She takes the subway to work.', 'ездит'],
    ['Мы уже час _, а города всё нет.', 0, "We've been driving for an hour and there's still no town.", 'едем'],
    ['Я не умею _ на велосипеде.', 1, "I can't ride a bike.", 'ездить'],
    ['Осторожно, _ машина!', 0, 'Careful, a car is coming!', 'едет'],
    ['В прошлом году мы _ в Италию.', 1, 'Last year we went to Italy.', 'ездили'],
    ['Когда мы _ домой, начался дождь.', 0, 'When we were driving home, it started raining.', 'ехали'],
  ]),
];
