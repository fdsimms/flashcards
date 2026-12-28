import { plainSentences as m } from '../contrastBuild';
import type { SortMeanings } from '../contrastSort';

/**
 * The meanings Japanese's Which word fits sets are sorted by (src/tools/contrastSort.ts says how to write one). Hand-written; a
 * Japanese speaker's check is worth more than the tests. は marks what a sentence is about, which English rarely says, so a meaning
 * for it either names the topic first or sets one thing against another.
 */
export const JAPANESE_SORTS: SortMeanings = {
  'ja-wa-ga': m([
    ['コーヒー _ 飲みますが、お茶は 飲みません。', 0, 'I drink coffee, but not tea.'],
    ['田中さん _ 医者です。', 0, "About Tanaka: he's a doctor."],
    ['この 映画 _ 去年 見ました。', 0, 'This movie? I saw it last year.'],
    ['父 _ 銀行で 働いています。', 0, 'About my father: he works at a bank.'],
    ['だれ _ 作りましたか。', 1, 'Who made it?'],
    ['あ、猫 _ いる。', 1, "Oh, there's a cat!"],
    ['頭 _ 痛いです。', 1, 'My head hurts.'],
    ['母 _ 作った カレーです。', 1, "It's a curry my mom made."],
  ]),
  'ja-ni-de': m([
    ['家 _ います。', 0, "I'm at home."],
    ['大阪 _ 行きます。', 0, "I'm going to Osaka."],
    ['三時 _ 会いましょう。', 0, "Let's meet at three."],
    ['妹 _ プレゼントを あげました。', 0, 'I gave my little sister a present.'],
    ['家 _ 映画を 見ます。', 1, 'I watch movies at home.'],
    ['電車 _ 行きます。', 1, "I'm going by train."],
    ['ペン _ 書いてください。', 1, 'Please write with a pen.'],
    ['カフェ _ 働いています。', 1, 'I work at a café.'],
  ]),
};
