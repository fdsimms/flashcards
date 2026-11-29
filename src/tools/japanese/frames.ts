import type { FramePattern } from '../frames';

/*
 * Japanese's frames (src/tools/frames.ts): polite (です and ます) speech, so there is no ending to choose, and
 * the slot takes a noun, a place or an adjective as it is written in its note, with a particle after it. The
 * `roman` line is the reading in hiragana (the slot's own comes from its KanaReading field).
 * Hand-written; a Japanese speaker's check is worth more than the tests here. Frames that need the slot
 * conjugated ("Could you ___?", "Have you ___ yet?", "It's not ___ anymore") are not here: they would need the
 * verb's or the adjective's forms, which a frame does not have.
 */
export const JAPANESE_FRAMES: Readonly<Record<string, FramePattern>> = {
  'go-to': { text: '_に行きたいです', roman: '_にいきたいです' },
  'where-is': { text: '_はどこですか', roman: '_はどこですか' },
  'do-you-have': { text: '_はありますか', roman: '_はありますか' },
  'can-i-have': { text: '_をください', roman: '_をください' },
  'how-much': { text: '_はいくらですか', roman: '_はいくらですか' },
  'looking-for': { text: '_を探しています', roman: '_をさがしています' },
  'need': { text: '_がほしいです', roman: '_がほしいです', english: 'I want the {}.' },
  'like': { text: '_が好きです', roman: '_がすきです' },
  'get-to': { text: '_にはどうやって行きますか', roman: '_にはどうやっていきますか' },
  'opens': { text: '_は何時に開きますか', roman: '_はなんじにあきますか' },
  'closes': { text: '_は何時に閉まりますか', roman: '_はなんじにしまりますか' },
  // 抜き is "leaving ___ out", the way a menu or a counter says it.
  'without': { text: '_抜きでお願いします', roman: '_ぬきでおねがいします' },
  'allergic': { text: '_のアレルギーがあります', roman: '_のアレルギーがあります' },
  'dont-have': { text: '_はありません', roman: '_はありません' },
  'dont-forget': { text: '_を忘れないでください', roman: '_をわすれないでください' },
  // An adjective in its dictionary form takes ですか as it is: 辛いですか, 静かですか.
  'is-it': { text: '_ですか', roman: '_ですか' },
  'visit': { text: '_に会いに行きます', roman: '_にあいにいきます' },
  'worried': { text: '_のことが心配です', roman: '_のことがしんぱいです' },
  // "I'm lonely without ___": 寂しい is the word for missing someone who isn't there.
  'miss': { text: '_がいなくて寂しいです', roman: '_がいなくてさびしいです' },
  // Grammar words. A pattern that needs another form of the verb says which (`form`); the rest take the dictionary form as it is (つもり, こと, 必要, かもしれない).
  // `form` is which form of the verb goes in the slot, as the verb note's Forms field has it.
  'right-now': { text: '_います', roman: '_います', form: 'te-form · plain' },
  'still': { text: 'まだ_います', roman: 'まだ_います', form: 'te-form · plain' },
  'just': { text: '_ばかりです', roman: '_ばかりです', form: 'past · plain' },
  'dont': { text: '_でください', roman: '_でください', form: 'negative · plain' },
  'before': { text: '_ことがあります', roman: '_ことがあります', form: 'past · plain' },
  'want-to': { text: '_です', roman: '_です', form: 'desire · plain' },
  'should': { text: '_ほうがいいです', roman: '_ほうがいいです', form: 'past · plain' },
  'please-do': { text: '_ください', roman: '_ください', form: 'te-form · plain' },
  'could-you': { text: '_もらえますか', roman: '_もらえますか', form: 'te-form · plain' },
  'done-yet': { text: 'もう_か', roman: 'もう_か', form: 'polite · past' },
  'myself': { text: '自分で_', roman: 'じぶんで_', form: 'polite · present' },
  'planning': { text: '_つもりです', roman: '_つもりです' },
  'can': { text: '_ことができます', roman: '_ことができます' },
  'need-to': { text: '_必要があります', roman: '_ひつようがあります' },
  'might': { text: '_かもしれません', roman: '_かもしれません' },
};
