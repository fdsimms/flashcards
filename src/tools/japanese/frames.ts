import type { FramePattern } from '../frames';
import { ENGLISH_NOUNS } from '../englishNouns';

/*
 * Japanese's frames (src/tools/frames.ts): polite (です and ます) speech, so there is no ending to choose, and
 * the slot takes a noun, a place or an adjective as it is written in its note, with a particle after it. The
 * `roman` line is the reading in hiragana (the slot's own comes from its KanaReading field).
 * Hand-written; a Japanese speaker's check is worth more than the tests here. Patterns that need the slot
 * conjugated take the form from the note's Forms field (`form`), a verb's or a describing word's, or one made from it
 * (`DERIVED_FORMS`: the stem before 方, なければ and すぎます).
 */

/**
 * Verbs whose ている says the result holds (行っています is "has gone", and is there), not that it is under way, so
 * the patterns that mean "in progress" leave them out. They still fit the other grammar frames (行くつもりです).
 */
const RESULT_STATE_VERBS = ['行く', '来る', '帰る', '入る', '出る', '出かける', '着く', '乗る', '降りる', '座る', '立つ', '止まる', '起きる', '落ちる', '転ぶ', '生まれる', '死ぬ', '汚れる', '壊れる', '開く', '閉まる', '始まる', '終わる', '届く', '遅れる', '疲れる', '怒る', '知る', '分かる', '覚える', '忘れる', '気がつく', 'なくす', '落とす', '持つ', '借りる', '貸す', 'もらう', 'あげる', 'くれる', '予約する', '結婚する', '離婚する', '卒業する', '引っ越す', '辞める', '決める'];

/** Verbs that say where with に and not で (ここに座る, 京都に泊まる), or which way with を (道を歩く), so ここで and どこで leave them out. */
const NOT_WITH_DE = ['行く', '来る', '帰る', '入る', '出る', '出かける', '着く', '乗る', '座る', '立つ', '住む', '泊まる', '登る', '並ぶ', '曲がる', '歩く', '運転する', '旅行する', '留学する', '引っ越す', '書く', '置く', '入れる', '捨てる', '飾る', '駐車する'];

/** Food that isn't counted with 一つ, 二つ: it has a counter of its own (バナナ 本, 魚 匹), or is no one thing. */
const OTHER_COUNTERS = ['魚', 'えび', 'エビ', '海老', '鶏', 'バナナ', 'にんじん', '人参', 'きゅうり', '胡瓜', '大根', 'なす', '茄子', 'ネギ', 'ねぎ', 'パン', '肉', '野菜', '果物', '料理', '食べ物', '飲み物', 'お菓子', 'クッキー', 'ピザ', '箸'];

/** Said of a person, so not in a sentence about a thing ("It's too tall" is 高すぎます of a building). */
const OF_PEOPLE = ['背が高い', '背が低い'];

/** Said of a person's height and of the weather, so not of something in a shop (それはもっと高い, 熱い). */
const OF_PEOPLE_OR_WEATHER = [...OF_PEOPLE, '暑い', '寒い'];

/** Japan is islands: nobody there drives to another country. */
const OVERSEAS = ['日本', 'アメリカ', 'カナダ', 'イギリス', 'オーストラリア', '中国', '韓国', '外国'];

/** Food that is ordered, not left out of a dish (わさび抜きで), and drinks: 水抜き is letting the water out. */
const ORDERED = ['水', 'お水', 'お茶', 'コーヒー', 'ジュース', 'ビール', 'ワイン', 'お酒', 'ケーキ', 'アイスクリーム', 'サンドイッチ', 'サラダ', 'ラーメン', 'カレー', '寿司', 'お寿司', 'ご飯', 'パン', 'おにぎり', '弁当', 'お弁当', '料理', '食べ物', 'スープ', '果物', 'お菓子', 'りんご', 'みかん', 'バナナ', '朝ご飯', '昼ご飯', '晩ご飯'];

/** Weather and the sky, which Japanese doesn't say あります of: rain falls (雨が降っています) and stars are seen (星が見えます). */
const IN_THE_SKY = ['太陽', '雨', '雪', '雲', '台風', '星', '月', '空'];

/** What is in a book is written there (本に書いてあります), so "It's in the ___." takes only what holds things. */
const HOLDS_WORDS = ['本', '辞書', 'ノート', '教科書', '新聞', '雑誌', '手紙', '書類', 'メニュー', 'メール', '電話', '携帯電話', 'スマホ', 'パソコン', 'コンピューター', '棚', '本棚'];

/** Animals are somewhere with います, not あります, and この犬をお願いします asks someone to look after the dog. */
const ANIMALS = ['動物', 'ペット', '犬', '猫', '鳥', '馬', '牛', '豚', '羊', '山羊', 'ヤギ', '象', 'ゾウ', '熊', 'クマ', '猿', 'サル', '虎', 'トラ', 'ライオン', '蛇', 'ヘビ', 'ねずみ', 'ネズミ', 'うさぎ', 'ウサギ', '兎', '蛙', 'カエル', '亀', 'カメ', '虫', '昆虫', '蜘蛛', 'クモ', '蚊', '蟻', 'アリ', '蜂', 'ハチ', 'ハエ'];

/** What happens somewhere takes で (会議はどこでありますか), so どこに leaves them out. */
const EVENTS = ['会議', '授業', '試験', 'コンサート', 'パーティー', '結婚式', 'お祭り', '祭り', '花火', 'イベント', '試合'];

/** What nobody does on purpose: someone made to do one takes を, never に (彼を泣かせます). */
const NOT_ON_PURPOSE = ['泣く', '笑う', '驚く', 'びっくりする', '怒る', '喜ぶ', '困る', '疲れる', '眠る', '心配する'];

/** Verbs of going, sitting and standing: whoever is made to do one takes を as well as に (彼を行かせます). */
const MOTION_VERBS = ['行く', '来る', '帰る', '出かける', '歩く', '走る', '泳ぐ', '座る', '立つ'];

/** な adjectives, whose "not" is ではありません as well as じゃないです (静かではありません, as 好きではありません is). An い adjective can't take it. */
const NA_ADJECTIVES = ['静か', 'きれい', '簡単', '便利', '不便', '有名', '大切', '大事', '重要', '必要', '親切', '真面目', '上手', '元気', '大変', '残念', '安全', '危険', '新鮮', '複雑', '特別', '丁寧', '丈夫', 'にぎやか', '賑やか'];

/** Any noun, and no verb: 旅行が好きです is right, and a verb there needs の before the particle (旅行するのが好きです). */
const NOT_A_VERB = ENGLISH_NOUNS;

/** People's names, for the learner to say theirs in place of. */
const NAMES = [{ text: '田中', roman: 'たなか', english: 'Tanaka' }, { text: '佐藤', roman: 'さとう', english: 'Sato' }, { text: '鈴木', roman: 'すずき', english: 'Suzuki' }, { text: '山本', roman: 'やまもと', english: 'Yamamoto' }, { text: '小林', roman: 'こばやし', english: 'Kobayashi' }];

/** Jobs as people say their own: a teacher is not 先生 about themselves, and 兄 and 友達 are nobody's job. */
const JOBS = [{ text: '学生', roman: 'がくせい', english: 'student' }, { text: '会社員', roman: 'かいしゃいん', english: 'office worker' }, { text: '医者', roman: 'いしゃ', english: 'doctor' }, { text: '看護師', roman: 'かんごし', english: 'nurse' }, { text: 'エンジニア', roman: 'エンジニア', english: 'engineer' }].map((j) => ({ ...j, noun: 'count' as const }));

export const JAPANESE_FRAMES: Readonly<Record<string, FramePattern>> = {
  'go-to': { text: '_に行きたいです', roman: '_にいきたいです', point: 'ja.ni_iku', also: [{ text: '_へ行きたいです', roman: '_へいきたいです' }] },
  'where-is': { text: '_はどこですか', lesson: '**は** marks what you are asking about. **どこですか** means "where is it?": **駅はどこですか**.', roman: '_はどこですか', also: [{ text: '_はどこにありますか', roman: '_はどこにありますか', skip: [...ANIMALS, ...EVENTS] }] },
  'do-you-have': { text: '_はありますか', inanimate: true, lesson: '**ありますか** asks whether something exists or is available: **水はありますか**.', roman: '_はありますか' },
  'can-i-have': { text: '_をください', roman: '_をください', skip: ['お会計', '会計', '予約'], point: 'ja.wo', also: [{ text: '_をお願いします', roman: '_をおねがいします' }, { text: '_をもらえますか', roman: '_をもらえますか' }] },
  'how-much': { text: '_はいくらですか', lesson: '**はいくらですか** asks the price: **これはいくらですか**.', roman: '_はいくらですか' },
  'looking-for': { text: '_を探しています', lesson: '**を** marks what you are looking for. **〜ています** shows it is going on now: **鍵を探しています**.', roman: '_をさがしています' },
  'need': { text: '_がほしいです', lesson: 'The thing you want takes **が**, not **を**: **水がほしいです**.', roman: '_がほしいです', english: 'I want the {}.' },
  'like': { text: '_が好きです', nouns: NOT_A_VERB, roman: '_がすきです', point: 'ja.suki' },
  'favorite': { text: '_が一番好きです', roman: '_がいちばんすきです', point: 'ja.ichiban' },
  'get-to': { text: '_にはどうやって行きますか', lesson: '**どうやって** means "by what route". **にはどうやって行きますか** asks how to get somewhere: **駅にはどうやって行きますか**.', roman: '_にはどうやっていきますか', also: [{ text: '_にどうやって行きますか', roman: '_にどうやっていきますか' }, { text: '_までどうやって行きますか', roman: '_までどうやっていきますか' }, { text: '_へはどうやって行きますか', roman: '_へはどうやっていきますか' }] },
  'opens': { text: '_は何時に開きますか', lesson: '**に** marks the time. **開きます** is for something that opens, such as a shop: **店は何時に開きますか**.', roman: '_はなんじにあきますか', also: [{ text: '_は何時からですか', roman: '_はなんじからですか' }] },
  'closes': { text: '_は何時に閉まりますか', lesson: '**に** marks the time. **閉まります** is for something that closes, such as a shop: **店は何時に閉まりますか**.', roman: '_はなんじにしまりますか', also: [{ text: '_は何時までですか', roman: '_はなんじまでですか' }] },
  // 抜き is "leaving ___ out", the way a menu or a counter says it.
  // Leaving out an ingredient, so only food.
  'without': { text: '_抜きでお願いします', slot: ['food'], skip: ORDERED, lesson: '**抜きで** means "without". **お願いします** makes it a polite request: **わさび抜きでお願いします**.', roman: '_ぬきでおねがいします', also: [{ text: '_を入れないでください', roman: '_をいれないでください' }] },
  'allergic': { text: '_のアレルギーがあります', lesson: '**の** links the allergy to its cause: **卵のアレルギーがあります**.', roman: '_のアレルギーがあります' },
  'dont-have': { text: '_はありません', inanimate: true, lesson: '**はありません** is the negative of **あります**. It says something is not here or not available.', roman: '_はありません', also: [{ text: '_がありません', roman: '_がありません' }] },
  'dont-forget': { text: '_を忘れないでください', lesson: '**〜ないでください** means "please do not". **を忘れないでください** asks someone not to forget something: **鍵を忘れないでください**.', roman: '_をわすれないでください' },
  // An adjective in its dictionary form takes ですか as it is: 辛いですか, 静かですか.
  'is-it': { text: '_ですか', skip: OF_PEOPLE, lesson: '**か** at the end of a sentence makes it a question: **犬ですか**.', roman: '_ですか' },
  'visit': { text: '_に会いに行きます', lesson: '**に会いに行きます** means "go to see someone". **に** marks the person: **友達に会いに行きます**.', roman: '_にあいにいきます', also: [{ text: '_に会います', roman: '_にあいます' }] },
  'worried': { text: '_のことが心配です', lesson: '**のこと** means "about", and **が心配です** means "am worried": **母のことが心配です**.', roman: '_のことがしんぱいです', also: [{ text: '_が心配です', roman: '_がしんぱいです' }] },
  // "I'm lonely without ___": 寂しい is the word for missing someone who isn't there.
  'miss': { text: '_がいなくて寂しいです', lesson: '**がいなくて寂しいです** means "I feel lonely without". It is for a person: **友達がいなくて寂しいです**.', roman: '_がいなくてさびしいです' },
  // Grammar words. A pattern that needs another form of the verb says which (`form`); the rest take the dictionary form as it is (つもり, こと, 必要, かもしれない).
  // `form` is which form of the verb goes in the slot, as the verb note's Forms field has it.
  'right-now': { text: '_います', roman: '_います', form: 'te-form · plain', skip: RESULT_STATE_VERBS, point: 'ja.te_iru', also: [{ text: '今_います', roman: 'いま_います' }] },
  'still': { text: 'まだ_います', lesson: '**まだ** plus a verb in the **て**-form and **います** means "still doing": **まだ食べています**.', roman: 'まだ_います', form: 'te-form · plain', skip: RESULT_STATE_VERBS },
  'just': { text: '_ばかりです', lesson: 'After a verb in the **た**-form, **ばかりです** means "just did": **食べたばかりです**.', roman: '_ばかりです', form: 'past · plain' },
  'dont': { text: '_でください', roman: '_でください', form: 'negative · plain', point: 'ja.te_kudasai', later: true },
  'before': { text: '_ことがあります', roman: '_ことがあります', form: 'past · plain', point: 'ja.ta_koto' },
  'want-to': { text: '_です', roman: '_です', form: 'desire · plain', point: 'ja.tai' },
  'should': { text: '_ほうがいいです', skip: ['分かる'], roman: '_ほうがいいです', form: 'past · plain', point: 'ja.hou_ga_ii' },
  // 結婚してください is a proposal.
  'please-do': { text: '_ください', skip: ['終わる', '結婚する'], roman: '_ください', form: 'te-form · plain', point: 'ja.te_kudasai' },
  'could-you': { text: '_もらえますか', skip: ['引っ越す', '泊まる', '終わる'], roman: '_もらえますか', form: 'te-form · plain', point: 'ja.te_ageru', also: [{ text: '_くださいませんか', roman: '_くださいませんか', note: 'More polite' }, { text: '_ください', roman: '_ください', skip: ['結婚する'], note: 'More direct' }] },
  'done-yet': { text: 'もう_か', roman: 'もう_か', form: 'polite · past', point: 'ja.mou_mada' },
  'myself': { text: '自分で_', lesson: '**自分で** means "by myself": **自分でやります**.', roman: 'じぶんで_', form: 'polite · present' },
  'planning': { text: '_つもりです', roman: '_つもりです', point: 'ja.tsumori', also: [{ text: '_予定です', roman: '_よていです', note: "When it's already arranged" }] },
  'can': { text: '_ことができます', skip: ['分かる'], roman: '_ことができます', point: 'ja.koto_ga_dekiru', also: [{ text: '_', roman: '_', form: 'potential · polite', note: 'In conversation' }] },
  'need-to': { text: '_必要があります', lesson: 'After a verb in its dictionary form, **必要があります** means "need to": **行く必要があります**.', roman: '_ひつようがあります', also: [{ text: '_なければなりません', roman: '_なければなりません', form: 'negative · stem', skip: ['分かる'] }, { text: '_といけません', roman: '_といけません', form: 'negative · plain', skip: ['分かる'], note: 'In conversation' }] },
  'might': { text: '_かもしれません', lesson: 'After a verb in its plain form, **かもしれません** means "might": **行くかもしれません**.', roman: '_かもしれません' },
  // A grammar point's own sentences (`point`, grammarCards.ts): the point's card asks them, plain first, the negative and past (`later`) once that has settled.
  'will-do': { text: '_', roman: '_', form: 'polite · present', point: 'ja.masu' },
  'wont': { text: '_', roman: '_', form: 'polite · negative', point: 'ja.masu', later: true },
  'did-not': { text: '_', roman: '_', form: 'polite · past negative', point: 'ja.masu', later: true },
  'have-done': { text: 'もう_', roman: 'もう_', form: 'past · plain', point: 'ja.past', also: [{ text: 'もう_', roman: 'もう_', form: 'polite · past', note: 'More polite' }] },
  'didnt-yesterday': { text: '昨日は_', roman: 'きのうは_', form: 'negative · plain past', point: 'ja.past', later: true, also: [{ text: '昨日は_', roman: 'きのうは_', form: 'polite · past negative', note: 'More polite' }] },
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
  'if-understand': { text: '_分かります', roman: '_わかります', form: 'conditional · ば', point: 'ja.conditional', also: [{ text: '_分かります', roman: '_わかります', form: 'conditional · たら' }] },
  // The note has the plain causative (食べさせる); the polite one is made from it (`DERIVED_FORMS`).
  'make-him': { text: '彼に_', roman: 'かれに_', form: 'causative · polite', skip: NOT_ON_PURPOSE, point: 'ja.causative', also: [{ text: '彼を_', roman: 'かれを_', only: MOTION_VERBS }] },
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
  'hate': { text: '_が大嫌いです', nouns: NOT_A_VERB, lesson: '**大** makes **嫌い** stronger. The thing you hate takes **が**: **虫が大嫌いです**.', roman: '_がだいきらいです' },
  'dont-like': { text: '_が好きではありません', nouns: NOT_A_VERB, roman: '_がすきではありません', point: 'ja.suki', later: true, also: [{ text: '_が好きじゃないです', roman: '_がすきじゃないです', note: 'In conversation' }, { text: '_は好きではありません', roman: '_はすきではありません' }] },
  'sick-of': { text: '_に飽きました', nouns: NOT_A_VERB, lesson: '**に** marks what you are tired of. The past form says you have reached that point: **ゲームに飽きました**.', roman: '_にあきました' },
  'interested-in': { text: '_に興味があります', nouns: NOT_A_VERB, lesson: '**に** marks what you are interested in: **音楽に興味があります**.', roman: '_にきょうみがあります' },
  'hooked-on': { text: '_にはまっています', nouns: NOT_A_VERB, lesson: '**に** marks what you are into. **〜ています** shows it is going on now: **ゲームにはまっています**.', roman: '_にはまっています' },
  'accustomed-to': { text: '_に慣れています', lesson: '**に** marks what you are used to: **寒さに慣れています**.', roman: '_になれています' },
  'thanks-for': { text: '_くれてありがとうございます', skip: ['引っ越す', '泊まる', '終わる'], roman: '_くれてありがとうございます', form: 'te-form · plain', point: 'ja.te_ageru' },
  // A feeling that is an adjective takes です as it is written: 嬉しいです, 不安です.
  'very': { text: 'とても_です', lesson: '**とても** before an adjective means "very": **とても高いです**.', roman: 'とても_です' },
  'a-little': { text: '少し_です', lesson: '**少し** before an adjective means "a little": **少し高いです**.', roman: 'すこし_です' },
  'are-you': { text: '_ですか', lesson: '**ですか** after a feeling asks "are you...?": **眠いですか**.', roman: '_ですか' },
  'still-feeling': { text: 'まだ_ですか', lesson: '**まだ** before the feeling asks "still?": **まだ眠いですか**.', roman: 'まだ_ですか' },
  // The rest of the grammar points' own sentences, in the course's order (src/tools/courses/japanese.ts), and the frames its units have besides.
  // Saying who someone is and what something is.
  'i-am-a': { text: '私は_です', roman: 'わたしは_です', point: 'ja.desu', names: JOBS },
  'this-is': { text: 'これは_です', english: 'This is {}.', roman: 'これは_です', point: 'ja.desu' },
  'my-name-is': { text: '私の名前は_です', names: NAMES, lesson: '**私の名前は** means "my name". It is the full way to say it. Most people say only their name and **です**: **田中です**.\n\nThe names here are examples. Say your own too.', roman: 'わたしのなまえは_です', also: [{ text: '_です', roman: '_です' }, { text: '_と申します', roman: '_ともうします', note: 'More formal' }] },
  'im-from': { text: '_から来ました', nouns: ['name'], lesson: '**から** means "from", and **来ました** is "came": **カナダから来ました**.\n\nTo ask, say **どこから来ましたか**, or more politely **どちらから来ましたか**.', roman: '_からきました' },
  'is-this': { text: 'これは_ですか', roman: 'これは_ですか', point: 'ja.ka' },
  'this-is-my': { text: 'これは私の_です', slot: ['thing'], roman: 'これはわたしの_です', point: 'ja.no' },
  'book-of': { text: '_の本です', english: "It's my {}'s book.", roman: '_のほんです', point: 'ja.no' },
  'whose': { text: '誰の_ですか', roman: 'だれの_ですか', point: 'ja.no' },
  // Nobody has to say they have a mother.
  'i-have-a': { text: '_がいます', slot: ['person'], skip: ['父', '母', 'お父さん', 'お母さん', '両親'], roman: '_がいます', point: 'ja.imasu' },
  'live-with': { text: '_と住んでいます', roman: '_とすんでいます', point: 'ja.to', also: [{ text: '_と一緒に住んでいます', roman: '_といっしょにすんでいます' }] },
  'go-with': { text: '_と行きます', roman: '_といきます', point: 'ja.to', also: [{ text: '_と一緒に行きます', roman: '_といっしょにいきます' }] },
  'waiting-for': { text: '_を待っています', roman: '_をまっています', point: 'ja.wo' },
  // Shopping: which one, and how many.
  'take-this': { text: 'この_をください', roman: 'この_をください', point: 'ja.kono', also: [{ text: 'この_をお願いします', roman: 'この_をおねがいします', skip: ANIMALS }] },
  'how-much-that': { text: 'その_はいくらですか', roman: 'その_はいくらですか', point: 'ja.kono', also: [{ text: 'あの_はいくらですか', roman: 'あの_はいくらですか', note: "When it's away from both of you" }] },
  'how-much-over-there': { text: 'あの_はいくらですか', roman: 'あの_はいくらですか', point: 'ja.kono', also: [{ text: 'あそこの_はいくらですか', roman: 'あそこの_はいくらですか' }] },
  'a-please': { text: '_を一つください', slot: ['food'], skip: OTHER_COUNTERS, roman: '_をひとつください', point: 'ja.counters', also: [{ text: '_をください', roman: '_をください' }, { text: '_を一つお願いします', roman: '_をひとつおねがいします' }] },
  'two-of': { text: '_を二つください', slot: ['food'], skip: OTHER_COUNTERS, roman: '_をふたつください', point: 'ja.counters', also: [{ text: '_を二つお願いします', roman: '_をふたつおねがいします' }] },
  'five-of': { text: '_を五つください', slot: ['food'], skip: OTHER_COUNTERS, roman: '_をいつつください', point: 'ja.counters', also: [{ text: '_を五つお願いします', roman: '_をいつつおねがいします' }] },
  // What is there, and where.
  'there-is-a': { text: 'ここに_があります', inanimate: true, roman: 'ここに_があります', point: 'ja.arimasu' },
  'there-is-no': { text: '_がありません', inanimate: true, skip: IN_THE_SKY, roman: '_がありません', point: 'ja.arimasu', also: [{ text: '_はありません', roman: '_はありません' }] },
  // A room or a building takes に alone (台所にあります).
  'its-in': { text: '_の中にあります', slot: ['thing'], skip: HOLDS_WORDS, roman: '_のなかにあります', point: 'ja.naka_ue_shita', also: [{ text: '_の中です', roman: '_のなかです' }] },
  'on-the-table': { text: '_はテーブルの上にあります', skip: ['テーブル'], roman: '_はテーブルのうえにあります', point: 'ja.naka_ue_shita', also: [{ text: '_はテーブルの上です', roman: '_はテーブルのうえです' }] },
  'under-the-table': { text: '_はテーブルの下にあります', skip: ['テーブル'], roman: '_はテーブルのしたにあります', point: 'ja.naka_ue_shita', also: [{ text: '_はテーブルの下です', roman: '_はテーブルのしたです' }] },
  'next-to': { text: '_の隣にあります', roman: '_のとなりにあります', point: 'ja.tonari', also: [{ text: '_の隣です', roman: '_のとなりです' }] },
  'in-front-of': { text: '_の前にあります', commonNouns: true, roman: '_のまえにあります', point: 'ja.tonari', also: [{ text: '_の前です', roman: '_のまえです' }] },
  'behind': { text: '_の後ろにあります', commonNouns: true, roman: '_のうしろにあります', point: 'ja.tonari', also: [{ text: '_の後ろです', roman: '_のうしろです' }] },
  // What was done, asking about it, and getting around.
  'i-did': { text: '_', roman: '_', form: 'polite · past', point: 'ja.past', later: true },
  'what-will': { text: '何を_か', skip: ['答える', '助ける'], roman: 'なにを_か', form: 'polite · present', point: 'ja.question_words' },
  'when-will': { text: 'いつ_か', roman: 'いつ_か', form: 'polite · present', point: 'ja.question_words' },
  'where-do-you': { text: 'どこで_か', roman: 'どこで_か', form: 'polite · present', skip: [...NOT_WITH_DE, '働く'], point: 'ja.question_words' },
  'see-you': { text: 'じゃあ、また_', skip: ['今日', '今夜', '今晩'], lesson: '**じゃあ、また** is "well, see you again", and the day comes after it: **じゃあ、また明日**.\n\n**来週** works as well: **じゃあ、また来週**. With no day it is only **じゃあ、また**.', roman: 'じゃあ、また_' },
  'walk-every-day': { text: '毎日_に歩いて行きます', commonNouns: true, roman: 'まいにち_にあるいていきます', point: 'ja.ni_iku', also: [{ text: '毎日_へ歩いて行きます', roman: 'まいにち_へあるいていきます' }, { text: '毎日_まで歩きます', roman: 'まいにち_まであるきます' }] },
  'bus-goes-to': { text: 'このバスは_に行きますか', lesson: '**このバス** is "this bus". **に** marks where it goes, and **行きますか** asks whether it does: **このバスは駅に行きますか**.', roman: 'このバスは_にいきますか', also: [{ text: 'このバスは_へ行きますか', roman: 'このバスは_へいきますか' }, { text: 'このバスは_まで行きますか', roman: 'このバスは_までいきますか' }] },
  'since': { text: '_からです', roman: '_からです', point: 'ja.kara_made' },
  'how-long': { text: '_までどのくらいかかりますか', roman: '_までどのくらいかかりますか', point: 'ja.kara_made' },
  'work-at': { text: '_で働いています', roman: '_ではたらいています', point: 'ja.de' },
  'drive-to': { text: '車で_に行きます', skip: OVERSEAS, roman: 'くるまで_にいきます', point: 'ja.de', also: [{ text: '車で_へ行きます', roman: 'くるまで_へいきます' }] },
  'add-too': { text: '_もください', roman: '_もください', point: 'ja.mo', also: [{ text: '_もお願いします', roman: '_もおねがいします' }, { text: '_もほしいです', roman: '_もほしいです' }] },
  'also': { text: '私も_', roman: 'わたしも_', form: 'polite · present', point: 'ja.mo' },
  'if-time': { text: '時間があれば、_か', english: 'If you have time, do you want to {}?', kind: 'question', roman: 'じかんがあれば、_か', form: 'polite · negative', point: 'ja.masenka', also: [{ text: '時間があったら、_か', roman: 'じかんがあったら、_か' }] },
  'like-to': { text: '_のが好きです', roman: '_のがすきです', point: 'ja.no_ga_suki', also: [{ text: '_ことが好きです', roman: '_ことがすきです' }] },
  // Describing words in their own forms (`form`), い and な ones alike.
  'its-not': { text: '_', skip: OF_PEOPLE, roman: '_', form: 'polite · negative', point: 'ja.adjective_negative', also: [{ text: '_ではありません', roman: '_ではありません', form: null, only: NA_ADJECTIVES, note: 'More formal' }] },
  'not-very': { text: 'あまり_', skip: OF_PEOPLE, roman: 'あまり_', form: 'polite · negative', point: 'ja.adjective_negative', also: [{ text: 'あまり_ではありません', roman: 'あまり_ではありません', form: null, only: NA_ADJECTIVES, note: 'More formal' }] },
  'one-thats': { text: 'もっと_のはありますか', skip: OF_PEOPLE_OR_WEATHER, roman: 'もっと_のはありますか', form: 'before a noun · plain', point: 'ja.adjective_noun', also: [{ text: 'これより_のはありますか', roman: 'これより_のはありますか' }] },
  'too': { text: '_すぎます', skip: OF_PEOPLE, roman: '_すぎます', form: 'adjective · stem', point: 'ja.sugiru' },
  'isnt-it': { text: '_ですね', skip: OF_PEOPLE, roman: '_ですね', point: 'ja.ne', also: [{ text: '_でしょう？', roman: '_でしょう？', note: 'With your voice rising' }] },
  'its-today': { text: '今日は_ですね', english: "It's {} today, isn't it?", kind: 'question', only: ['暑い', '寒い', '暖かい', '涼しい', '蒸し暑い', '静か', '忙しい'], roman: 'きょうは_ですね', point: 'ja.ne' },
  'probably': { text: '多分_でしょう', skip: OF_PEOPLE, roman: 'たぶん_でしょう', point: 'ja.deshou', also: [{ text: '_でしょう', roman: '_でしょう' }] },
  'it-was': { text: '_', skip: OF_PEOPLE, roman: '_', form: 'polite · past', point: 'ja.adjective_past' },
  // A day in order.
  'first-then-go': { text: '_から、行きます', roman: '_から、いきます', form: 'te-form · plain', point: 'ja.te_kara' },
  'before-bed': { text: '寝る前に_', roman: 'ねるまえに_', form: 'polite · present', point: 'ja.mae_ni' },
  'not-yet': { text: 'まだ_いません', roman: 'まだ_いません', form: 'te-form · plain', point: 'ja.mou_mada' },
  'every-day': { text: '毎日_', lesson: '**毎日** is "every day", and it needs no small word after it: **毎日勉強します**.\n\n**毎朝** is "every morning" and **毎晩** "every night", used the same way.', roman: 'まいにち_', form: 'polite · present' },
  'try-it': { text: '_みてください', roman: '_みてください', form: 'te-form · plain', point: 'ja.te_miru' },
  'know-how': { text: '_方を知っています', roman: '_かたをしっています', form: 'polite · stem', point: 'ja.kata' },
  'know-how-q': { text: '_方を知っていますか', roman: '_かたをしっていますか', form: 'polite · stem', point: 'ja.kata' },
  // What someone has done, compared, must do and may do.
  'ever': { text: '_ことがありますか', roman: '_ことがありますか', form: 'past · plain', point: 'ja.ta_koto' },
  'been-to': { text: '_に行ったことがありますか', roman: '_にいったことがありますか', point: 'ja.ta_koto', also: [{ text: '_へ行ったことがありますか', roman: '_へいったことがありますか' }] },
  'most': { text: 'これが一番_です', skip: OF_PEOPLE_OR_WEATHER, english: 'This one is the {}.', roman: 'これがいちばん_です', point: 'ja.ichiban', also: [{ text: 'こちらが一番_です', roman: 'こちらがいちばん_です', note: 'More polite' }] },
  'one-must': { text: '_なければなりません', skip: ['分かる'], english: 'I have to {}.', roman: '_なければなりません', form: 'negative · stem', point: 'ja.nakereba', also: [{ text: '_といけません', roman: '_といけません', form: 'negative · plain', note: 'In conversation' }, { text: '_必要があります', roman: '_ひつようがあります', form: null }] },
  'do-i-have-to': { text: '_なければなりませんか', roman: '_なければなりませんか', form: 'negative · stem', point: 'ja.nakereba', also: [{ text: '_といけませんか', roman: '_といけませんか', form: 'negative · plain', note: 'In conversation' }, { text: '_必要がありますか', roman: '_ひつようがありますか', form: null }] },
  'dont-have-to': { text: '_なくてもいいです', roman: '_なくてもいいです', form: 'negative · stem', point: 'ja.nakereba', also: [{ text: '_必要はありません', roman: '_ひつようはありません', form: null, note: 'More formal' }] },
  'hurts': { text: '_が痛いです', lesson: '**痛い** is a describing word, "painful", so what hurts takes **が**: **頭が痛いです**. There is no word for "my".\n\nTo say it to a doctor, **ここが痛いです** and pointing is enough.', roman: '_がいたいです' },
  'can-i-here': { text: 'ここで_もいいですか', skip: NOT_WITH_DE, roman: 'ここで_もいいですか', form: 'te-form · plain', point: 'ja.te_mo_ii' },
  'can-here': { text: 'ここで_もいいです', skip: NOT_WITH_DE, roman: 'ここで_もいいです', form: 'te-form · plain', point: 'ja.te_mo_ii', also: [{ text: 'ここで_', roman: 'ここで_', form: 'potential · polite', note: "Says it's possible" }, { text: 'ここで_ことができます', roman: 'ここで_ことができます', form: null, note: "Says it's possible" }] },
  'cant-here': { text: 'ここで_はいけません', skip: NOT_WITH_DE, roman: 'ここで_はいけません', form: 'te-form · plain', point: 'ja.te_mo_ii', also: [{ text: 'ここで_', roman: 'ここで_', form: 'potential · polite negative', note: "Says it isn't possible" }, { text: 'ここで_ことができません', roman: 'ここで_ことができません', form: null, note: "Says it isn't possible" }] },
  // Why, how someone looks, and which one.
  'because-its': { text: '_から', skip: OF_PEOPLE, roman: '_から', form: 'polite · present', point: 'ja.kara_node', also: [{ text: '_ので', roman: '_ので', form: 'before a noun · plain', note: 'Softer' }] },
  'tired-because': { text: '_から、疲れました', roman: '_から、つかれました', form: 'past · plain', point: 'ja.kara_node', also: [{ text: '_ので、疲れました', roman: '_ので、つかれました', note: 'Softer' }] },
  'since-must': { text: '_なければならないので、家にいます', roman: '_なければならないので、いえにいます', form: 'negative · stem', point: 'ja.kara_node', also: [{ text: '_といけないので、家にいます', roman: '_といけないので、いえにいます', form: 'negative · plain', note: 'In conversation' }, { text: '_なければならないから、家にいます', roman: '_なければならないから、いえにいます' }] },
  // "You look free" is no compliment.
  'you-look': { text: '_そうですね', skip: ['暇'], roman: '_そうですね', form: 'adjective · stem', point: 'ja.sou' },
  'more': { text: 'こちらのほうが_です', skip: OF_PEOPLE_OR_WEATHER, english: 'This one is {}.', roman: 'こちらのほうが_です', point: 'ja.yori', also: [{ text: 'これのほうが_です', roman: 'これのほうが_です' }] },
  'like-more': { text: 'コーヒーより_のほうが好きです', roman: 'コーヒーより_のほうがすきです', point: 'ja.yori', also: [{ text: 'コーヒーより_が好きです', roman: 'コーヒーより_がすきです' }] },
  'that-i-like': { text: '私が好きな_', roman: 'わたしがすきな_', point: 'ja.relative', also: [{ text: '私の好きな_', roman: 'わたしのすきな_' }] },
  // Plans, favors and what someone can do.
  'think-ill': { text: '_と思います', roman: '_とおもいます', form: 'volitional · plain', point: 'ja.to_omou' },
  'think-its': { text: '_だと思います', roman: '_だとおもいます', point: 'ja.to_omou' },
  'so-i-can': { text: '_ために貯金しています', roman: '_ためにちょきんしています', point: 'ja.tame_ni', also: [{ text: '_ように貯金しています', roman: '_ようにちょきんしています', form: 'potential · plain' }] },
  'for-you': { text: '_あげます', roman: '_あげます', form: 'te-form · plain', point: 'ja.te_ageru', also: [{ text: '_か', roman: '_か', form: 'volitional · polite', note: 'More polite, as an offer' }] },
  'cannot': { text: '_ことができません', skip: ['分かる'], roman: '_ことができません', point: 'ja.koto_ga_dekiru', later: true, also: [{ text: '_', roman: '_', form: 'potential · polite negative', note: 'In conversation' }] },
  'what-means': { text: '「_」はどういう意味ですか', lesson: '**どういう意味ですか** asks what something means, word for word "what kind of meaning is it?" Japanese puts the word it asks about in **「」**: **「桜」はどういう意味ですか**.\n\nTo ask how to say something, use **何と言いますか**: **「thank you」は日本語で何と言いますか**.', roman: '「_」はどういういみですか', also: [{ text: '「_」の意味は何ですか', roman: '「_」のいみはなんですか' }] },
  'again': { text: 'もう一度_もらえますか', lesson: '**もう一度** means "once more" and goes before the verb: **もう一度言ってもらえますか**.\n\nWith **ください** in place of **もらえますか**, it is "please" and a little more direct: **もう一度言ってください**.', roman: 'もういちど_もらえますか', form: 'te-form · plain', also: [{ text: 'もう一度_くださいませんか', roman: 'もういちど_くださいませんか', note: 'More polite' }, { text: 'もう一度_ください', roman: 'もういちど_ください', note: 'More direct' }] },
  'borrow': { text: '_を借りてもいいですか', lesson: '**借りて** is from **借りる**, "to borrow", and **てもいいですか** asks if it is all right: **傘を借りてもいいですか**.\n\n**貸す** is "to lend", so asking the other way around is **傘を貸してもらえますか**, "Could you lend me the umbrella?"', roman: '_をかりてもいいですか', also: [{ text: '_を貸してもらえますか', roman: '_をかしてもらえますか', note: 'Asks them to lend it' }] },
  'while-i': { text: '_いる時に電話がありました', skip: RESULT_STATE_VERBS, roman: '_いるときにでんわがありました', form: 'te-form · plain', point: 'ja.toki' },
};
