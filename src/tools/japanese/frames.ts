import type { FramePattern } from '../frames';

/*
 * Japanese's frames (src/tools/frames.ts): polite (です and ます) speech, so there is no ending to choose, and
 * the slot takes a noun, a place or an adjective as it is written in its note, with a particle after it. The
 * `roman` line is the reading in hiragana (the slot's own comes from its KanaReading field).
 * Hand-written; a Japanese speaker's check is worth more than the tests here. Frames that need the slot
 * conjugated take the form from the verb note's Forms field (`form`, as the grammar words below do); the ones that
 * would need an adjective's forms ("It's not ___ anymore") or a request ("Could you ___?") are not here.
 */

/**
 * Verbs whose ている says the result holds (行っています is "has gone", and is there), not that it is under way, so
 * the patterns that mean "in progress" leave them out. They still fit the other grammar frames (行くつもりです).
 */
const RESULT_STATE_VERBS = ['行く', '来る', '入る', '出る', '落ちる', '生まれる', '汚れる'];

export const JAPANESE_FRAMES: Readonly<Record<string, FramePattern>> = {
  'go-to': { text: '_に行きたいです', roman: '_にいきたいです' },
  'where-is': { text: '_はどこですか', roman: '_はどこですか' },
  'do-you-have': { text: '_はありますか', roman: '_はありますか' },
  'can-i-have': { text: '_をください', roman: '_をください' },
  'how-much': { text: '_はいくらですか', roman: '_はいくらですか' },
  'looking-for': { text: '_を探しています', roman: '_をさがしています' },
  'need': { text: '_がほしいです', roman: '_がほしいです', english: 'I want the {}.' },
  'like': { text: '_が好きです', roman: '_がすきです' },
  'favorite': { text: '_が一番好きです', roman: '_がいちばんすきです' },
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
  'right-now': { text: '_います', roman: '_います', form: 'te-form · plain', skip: RESULT_STATE_VERBS, point: 'ja.te_iru' },
  'still': { text: 'まだ_います', roman: 'まだ_います', form: 'te-form · plain', skip: RESULT_STATE_VERBS },
  'just': { text: '_ばかりです', roman: '_ばかりです', form: 'past · plain' },
  'dont': { text: '_でください', roman: '_でください', form: 'negative · plain', point: 'ja.te_kudasai', later: true },
  'before': { text: '_ことがあります', roman: '_ことがあります', form: 'past · plain' },
  'want-to': { text: '_です', roman: '_です', form: 'desire · plain', point: 'ja.tai' },
  'should': { text: '_ほうがいいです', roman: '_ほうがいいです', form: 'past · plain' },
  'please-do': { text: '_ください', roman: '_ください', form: 'te-form · plain', point: 'ja.te_kudasai' },
  'could-you': { text: '_もらえますか', roman: '_もらえますか', form: 'te-form · plain' },
  'done-yet': { text: 'もう_か', roman: 'もう_か', form: 'polite · past' },
  'myself': { text: '自分で_', roman: 'じぶんで_', form: 'polite · present' },
  'planning': { text: '_つもりです', roman: '_つもりです' },
  'can': { text: '_ことができます', roman: '_ことができます' },
  'need-to': { text: '_必要があります', roman: '_ひつようがあります' },
  'might': { text: '_かもしれません', roman: '_かもしれません' },
  // A grammar point's own sentences (`point`, grammarCards.ts): the point's card asks them, plain first, the negative and past (`later`) once that has settled.
  'will-do': { text: '_', roman: '_', form: 'polite · present', point: 'ja.masu' },
  'wont': { text: '_', roman: '_', form: 'polite · negative', point: 'ja.masu', later: true },
  'did-not': { text: '_', roman: '_', form: 'polite · past negative', point: 'ja.masu', later: true },
  'have-done': { text: 'もう_', roman: 'もう_', form: 'past · plain', point: 'ja.past' },
  'didnt-yesterday': { text: '昨日は_', roman: 'きのうは_', form: 'negative · plain past', point: 'ja.past', later: true },
  // たい changes like an い adjective; the note's Forms field has only 食べたい, so these two are made from it (`DERIVED_FORMS`).
  'not-want-to': { text: '_です', roman: '_です', form: 'desire · negative', point: 'ja.tai', later: true },
  'wanted-to': { text: '_です', roman: '_です', form: 'desire · past', point: 'ja.tai', later: true },
  'was-doing': { text: '_いました', roman: '_いました', form: 'te-form · plain', skip: RESULT_STATE_VERBS, point: 'ja.te_iru', later: true },
  'lets': { text: '_', roman: '_', form: 'volitional · polite', point: 'ja.volitional' },
  'shall-we': { text: '_か', roman: '_か', form: 'volitional · polite', point: 'ja.volitional' },
  // てしまう says both that it's done completely and that it wasn't meant to happen, so one sentence answers two prompts.
  'finished-doing': { text: '_しまいました', roman: '_しまいました', form: 'te-form · plain', point: 'ja.te_shimau' },
  'by-mistake': { text: '_しまいました', roman: '_しまいました', form: 'te-form · plain', point: 'ja.te_shimau' },
  // たら is the everyday "if" or "when"; ば goes with what follows naturally. The second clause is fixed, so only the condition changes.
  'if-tell': { text: '_、教えます', roman: '_、おしえます', form: 'conditional · たら', point: 'ja.conditional' },
  'if-understand': { text: '_わかります', roman: '_わかります', form: 'conditional · ば', point: 'ja.conditional' },
  // The note has the plain causative (食べさせる); the polite one is made from it (`DERIVED_FORMS`).
  'make-him': { text: '彼に_', roman: 'かれに_', form: 'causative · polite', point: 'ja.causative' },
  'not-right-now': { text: '今は_いません', roman: 'いまは_いません', form: 'te-form · plain', skip: RESULT_STATE_VERBS, point: 'ja.te_iru', later: true },
  // Feelings about someone or something: a noun with its particle. The ones that would need the word changed
  // ("I'm not ___", "You look ___", "Why are you ___?") and "craving", which is 食べたい or 飲みたい by the word, are not here.
  'proud-of': { text: '_を誇りに思います', roman: '_をほこりにおもいます' },
  'angry-at': { text: '_に怒っています', roman: '_におこっています' },
  // うらやましい is envy of what someone has, the everyday word.
  'jealous-of': { text: '_がうらやましいです', roman: '_がうらやましいです' },
  'trust': { text: '_を信頼しています', roman: '_をしんらいしています' },
  'sorry-for': { text: '_がかわいそうです', roman: '_がかわいそうです' },
  'afraid-of': { text: '_が怖いです', roman: '_がこわいです' },
  'hate': { text: '_が大嫌いです', roman: '_がだいきらいです' },
  'dont-like': { text: '_が好きではありません', roman: '_がすきではありません' },
  'sick-of': { text: '_に飽きました', roman: '_にあきました' },
  'interested-in': { text: '_に興味があります', roman: '_にきょうみがあります' },
  'hooked-on': { text: '_にはまっています', roman: '_にはまっています' },
  'accustomed-to': { text: '_に慣れています', roman: '_になれています' },
  'thanks-for': { text: '_くれてありがとうございます', roman: '_くれてありがとうございます', form: 'te-form · plain' },
  // A feeling that is an adjective takes です as it is written: 嬉しいです, 不安です.
  'very': { text: 'とても_です', roman: 'とても_です' },
  'a-little': { text: '少し_です', roman: 'すこし_です' },
  'are-you': { text: '_ですか', roman: '_ですか' },
  'still-feeling': { text: 'まだ_ですか', roman: 'まだ_ですか' },
};
