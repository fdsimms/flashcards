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
  'go-to': { text: '_に行きたいです', lesson: '**に** marks where you are going. **行きたいです** means "want to go": **駅に行きたいです**.', roman: '_にいきたいです' },
  'where-is': { text: '_はどこですか', lesson: '**は** marks what you are asking about. **どこですか** means "where is it?": **駅はどこですか**.', roman: '_はどこですか' },
  'do-you-have': { text: '_はありますか', lesson: '**ありますか** asks whether something exists or is available: **水はありますか**.', roman: '_はありますか' },
  'can-i-have': { text: '_をください', lesson: '**をください** is a polite request for something. **を** marks the thing you want: **水をください**.', roman: '_をください' },
  'how-much': { text: '_はいくらですか', lesson: '**はいくらですか** asks the price: **これはいくらですか**.', roman: '_はいくらですか' },
  'looking-for': { text: '_を探しています', lesson: '**を** marks what you are looking for. **〜ています** shows it is going on now: **鍵を探しています**.', roman: '_をさがしています' },
  'need': { text: '_がほしいです', lesson: 'The thing you want takes **が**, not **を**: **水がほしいです**.', roman: '_がほしいです', english: 'I want the {}.' },
  'like': { text: '_が好きです', lesson: 'The thing you like takes **が**: **犬が好きです**.', roman: '_がすきです' },
  'favorite': { text: '_が一番好きです', lesson: '**一番** means "number one", so **が一番好きです** means "like it the most": **コーヒーが一番好きです**.', roman: '_がいちばんすきです' },
  'get-to': { text: '_にはどうやって行きますか', lesson: '**どうやって** means "by what route". **にはどうやって行きますか** asks how to get somewhere: **駅にはどうやって行きますか**.', roman: '_にはどうやっていきますか' },
  'opens': { text: '_は何時に開きますか', lesson: '**に** marks the time. **開きます** is for something that opens, such as a shop: **店は何時に開きますか**.', roman: '_はなんじにあきますか' },
  'closes': { text: '_は何時に閉まりますか', lesson: '**に** marks the time. **閉まります** is for something that closes, such as a shop: **店は何時に閉まりますか**.', roman: '_はなんじにしまりますか' },
  // 抜き is "leaving ___ out", the way a menu or a counter says it.
  // Leaving out an ingredient, so only food.
  'without': { text: '_抜きでお願いします', slot: ['food'], lesson: '**抜きで** means "without". **お願いします** makes it a polite request: **わさび抜きでお願いします**.', roman: '_ぬきでおねがいします' },
  'allergic': { text: '_のアレルギーがあります', lesson: '**の** links the allergy to its cause: **卵のアレルギーがあります**.', roman: '_のアレルギーがあります' },
  'dont-have': { text: '_はありません', lesson: '**はありません** is the negative of **あります**. It says something is not here or not available.', roman: '_はありません' },
  'dont-forget': { text: '_を忘れないでください', lesson: '**〜ないでください** means "please do not". **を忘れないでください** asks someone not to forget something: **鍵を忘れないでください**.', roman: '_をわすれないでください' },
  // An adjective in its dictionary form takes ですか as it is: 辛いですか, 静かですか.
  'is-it': { text: '_ですか', lesson: '**か** at the end of a sentence makes it a question: **犬ですか**.', roman: '_ですか' },
  'visit': { text: '_に会いに行きます', lesson: '**に会いに行きます** means "go to see someone". **に** marks the person: **友達に会いに行きます**.', roman: '_にあいにいきます' },
  'worried': { text: '_のことが心配です', lesson: '**のこと** means "about", and **が心配です** means "am worried": **母のことが心配です**.', roman: '_のことがしんぱいです' },
  // "I'm lonely without ___": 寂しい is the word for missing someone who isn't there.
  'miss': { text: '_がいなくて寂しいです', lesson: '**がいなくて寂しいです** means "I feel lonely without". It is for a person: **友達がいなくて寂しいです**.', roman: '_がいなくてさびしいです' },
  // Grammar words. A pattern that needs another form of the verb says which (`form`); the rest take the dictionary form as it is (つもり, こと, 必要, かもしれない).
  // `form` is which form of the verb goes in the slot, as the verb note's Forms field has it.
  'right-now': { text: '_います', roman: '_います', form: 'te-form · plain', skip: RESULT_STATE_VERBS, point: 'ja.te_iru' },
  'still': { text: 'まだ_います', lesson: '**まだ** plus a verb in the **て**-form and **います** means "still doing": **まだ食べています**.', roman: 'まだ_います', form: 'te-form · plain', skip: RESULT_STATE_VERBS },
  'just': { text: '_ばかりです', lesson: 'After a verb in the **た**-form, **ばかりです** means "just did": **食べたばかりです**.', roman: '_ばかりです', form: 'past · plain' },
  'dont': { text: '_でください', roman: '_でください', form: 'negative · plain', point: 'ja.te_kudasai', later: true },
  'before': { text: '_ことがあります', lesson: 'After a verb in the **た**-form, **ことがあります** means "have done it before": **食べたことがあります**.', roman: '_ことがあります', form: 'past · plain' },
  'want-to': { text: '_です', roman: '_です', form: 'desire · plain', point: 'ja.tai' },
  'should': { text: '_ほうがいいです', lesson: 'After a verb in the **た**-form, **ほうがいいです** means "you should": **休んだほうがいいです**.', roman: '_ほうがいいです', form: 'past · plain' },
  'please-do': { text: '_ください', roman: '_ください', form: 'te-form · plain', point: 'ja.te_kudasai' },
  'could-you': { text: '_もらえますか', lesson: 'After a verb in the **て**-form, **もらえますか** asks someone to do something for you: **手伝ってもらえますか**.', roman: '_もらえますか', form: 'te-form · plain' },
  'done-yet': { text: 'もう_か', lesson: '**もう** plus a polite past verb asks "have you done it yet?": **もう食べましたか**.', roman: 'もう_か', form: 'polite · past' },
  'myself': { text: '自分で_', lesson: '**自分で** means "by myself": **自分でやります**.', roman: 'じぶんで_', form: 'polite · present' },
  'planning': { text: '_つもりです', lesson: 'After a verb in its dictionary form, **つもりです** means "I plan to": **行くつもりです**.', roman: '_つもりです' },
  'can': { text: '_ことができます', lesson: 'After a verb in its dictionary form, **ことができます** means "can": **泳ぐことができます**.', roman: '_ことができます' },
  'need-to': { text: '_必要があります', lesson: 'After a verb in its dictionary form, **必要があります** means "need to": **行く必要があります**.', roman: '_ひつようがあります' },
  'might': { text: '_かもしれません', lesson: 'After a verb in its plain form, **かもしれません** means "might": **行くかもしれません**.', roman: '_かもしれません' },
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
  'proud-of': { text: '_を誇りに思います', lesson: '**を** marks what you are proud of: **家族を誇りに思います**.', roman: '_をほこりにおもいます' },
  'angry-at': { text: '_に怒っています', lesson: '**に** marks who you are angry at: **彼に怒っています**.', roman: '_におこっています' },
  // うらやましい is envy of what someone has, the everyday word.
  'jealous-of': { text: '_がうらやましいです', lesson: 'The person you envy takes **が**: **友達がうらやましいです**.', roman: '_がうらやましいです' },
  'trust': { text: '_を信頼しています', lesson: '**を** marks who you trust: **彼を信頼しています**.', roman: '_をしんらいしています' },
  'sorry-for': { text: '_がかわいそうです', lesson: '**がかわいそうです** means "I feel sorry for". The one you pity takes **が**: **あの犬がかわいそうです**.', roman: '_がかわいそうです' },
  'afraid-of': { text: '_が怖いです', lesson: 'The thing you fear takes **が**: **犬が怖いです**.', roman: '_がこわいです' },
  'hate': { text: '_が大嫌いです', lesson: '**大** makes **嫌い** stronger. The thing you hate takes **が**: **虫が大嫌いです**.', roman: '_がだいきらいです' },
  'dont-like': { text: '_が好きではありません', lesson: '**が好きではありません** is the negative of **が好きです**: **犬が好きではありません**.', roman: '_がすきではありません' },
  'sick-of': { text: '_に飽きました', lesson: '**に** marks what you are tired of. The past form says you have reached that point: **ゲームに飽きました**.', roman: '_にあきました' },
  'interested-in': { text: '_に興味があります', lesson: '**に** marks what you are interested in: **音楽に興味があります**.', roman: '_にきょうみがあります' },
  'hooked-on': { text: '_にはまっています', lesson: '**に** marks what you are into. **〜ています** shows it is going on now: **ゲームにはまっています**.', roman: '_にはまっています' },
  'accustomed-to': { text: '_に慣れています', lesson: '**に** marks what you are used to: **寒さに慣れています**.', roman: '_になれています' },
  'thanks-for': { text: '_くれてありがとうございます', lesson: 'After a verb in the **て**-form, **くれてありがとうございます** thanks someone for doing something: **手伝ってくれてありがとうございます**.', roman: '_くれてありがとうございます', form: 'te-form · plain' },
  // A feeling that is an adjective takes です as it is written: 嬉しいです, 不安です.
  'very': { text: 'とても_です', lesson: '**とても** before an adjective means "very": **とても高いです**.', roman: 'とても_です' },
  'a-little': { text: '少し_です', lesson: '**少し** before an adjective means "a little": **少し高いです**.', roman: 'すこし_です' },
  'are-you': { text: '_ですか', lesson: '**ですか** after a feeling asks "are you...?": **眠いですか**.', roman: '_ですか' },
  'still-feeling': { text: 'まだ_ですか', lesson: '**まだ** before the feeling asks "still?": **まだ眠いですか**.', roman: 'まだ_ですか' },
};
