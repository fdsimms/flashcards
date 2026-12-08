import { plainSet } from '../contrastBuild';
import type { ContrastSet } from '../contrasts';

/**
 * Japanese's Which word fits sets (src/tools/contrasts.ts). Hand-written; a Japanese speaker's check is worth more than
 * the tests. Words are written with spaces between them here only to mark the gap: Japanese is shown with none.
 */
export const JAPANESE_CONTRASTS: readonly ContrastSet[] = [
  plainSet('ja-wa-ga', [
    { word: 'は', roman: 'wa', rule: 'The topic: what the sentence is about, often something already known, or set against something else.' },
    { word: 'が', roman: 'ga', rule: 'The subject when it is new: after a question word and in its answer, inside a description (私が作ったケーキ), and with 好き, ある, いる, わかる and 痛い.' },
  ], [
    ['私 _ 学生ですが、兄は 先生です。', 0, 'I am a student, but my brother is a teacher.'],
    ['だれ _ 来ましたか。', 1, 'Who came?'],
    ['何 _ 好きですか。', 1, 'What do you like?'],
    ['部屋に 何 _ ありますか。', 1, 'What is there in the room?'],
    ['今日 _ 暑いですね。', 0, "It's hot today, isn't it?"],
    ['あ、雨 _ 降ってきた。', 1, "Oh, it's started raining."],
    ['どれ _ あなたの かばんですか。', 1, 'Which one is your bag?'],
    ['肉 _ 食べますが、魚は 食べません。', 0, "I eat meat, but I don't eat fish."],
    ['これは 私 _ 作った ケーキです。', 1, "This is a cake I made."],
    ['この 本 _ 図書館で 借りました。', 0, 'I borrowed this book from the library.'],
    ['どこ _ 痛いですか。', 1, 'Where does it hurt?'],
    ['父 _ 毎朝 六時に 起きますが、母は 七時に 起きます。', 0, 'My father gets up at six every morning, but my mother gets up at seven.'],
  ], []),
  plainSet('ja-ni-de', [
    { word: 'に', roman: 'ni', rule: 'Where something is (with ある, いる, 住む), where it goes or arrives, a time, or who gets something.' },
    { word: 'で', roman: 'de', rule: 'Where an action happens, or what it is done with: by bus, in Japanese, with chopsticks.' },
  ], [
    ['図書館 _ 勉強します。', 1, 'I study at the library.'],
    ['東京 _ 住んでいます。', 0, 'I live in Tokyo.'],
    ['バス _ 学校へ 行きます。', 1, 'I go to school by bus.'],
    ['机の 上 _ 本が あります。', 0, "There's a book on the desk."],
    ['七時 _ 起きます。', 0, 'I get up at seven.'],
    ['レストラン _ 晩ご飯を 食べました。', 1, 'I had dinner at a restaurant.'],
    ['日本語 _ 話してください。', 1, 'Please speak in Japanese.'],
    ['友達 _ 手紙を 書きました。', 0, 'I wrote a letter to a friend.'],
    ['はし _ 食べます。', 1, 'I eat with chopsticks.'],
    ['駅 _ 着きました。', 0, 'I arrived at the station.'],
    ['公園 _ 子どもたちが 遊んでいます。', 1, 'Children are playing in the park.'],
    ['猫は 庭 _ います。', 0, 'The cat is in the yard.'],
  ], []),
];
