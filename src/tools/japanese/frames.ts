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
  'where-is': { text: '_はどこですか', lesson: "Use **どこですか** to ask where something is. Say the thing first, then **は**, which marks what you're asking about.\n\n> 駅**はどこですか**。 = Where is the station?\n> トイレ**はどこですか**。 = Where is the restroom?", roman: '_はどこですか', also: [{ text: '_はどこにありますか', roman: '_はどこにありますか', skip: [...ANIMALS, ...EVENTS] }] },
  'do-you-have': { text: '_はありますか', inanimate: true, lesson: 'Use **ありますか** to ask whether a store or a restaurant has something. Say the thing first, then **は**.\n\n> 水**はありますか**。 = Do you have any water?', roman: '_はありますか' },
  'can-i-have': { text: '_をください', roman: '_をください', skip: ['お会計', '会計', '予約'], point: 'ja.wo', also: [{ text: '_をお願いします', roman: '_をおねがいします' }, { text: '_をもらえますか', roman: '_をもらえますか' }] },
  'how-much': { text: '_はいくらですか', lesson: 'Use **いくらですか** to ask the price of something. Say the thing first, then **は**.\n\n> これ**はいくらですか**。 = How much is this?\n> 水**はいくらですか**。 = How much is the water?', roman: '_はいくらですか' },
  'looking-for': { text: '_を探しています', lesson: "Use **探しています** to say what you're looking for. The thing comes first, marked by **を**.\n\n> 鍵**を探しています**。 = I'm looking for the key.\n\n**ています** shows that you're doing it now.", roman: '_をさがしています' },
  'need': { text: '_がほしいです', lesson: 'Use **ほしいです** to say that you want a thing. The thing takes **が**, not **を**.\n\n> 水**がほしいです**。 = I want water.', roman: '_がほしいです', english: 'I want the {}.' },
  'like': { text: '_が好きです', nouns: NOT_A_VERB, roman: '_がすきです', point: 'ja.suki' },
  'favorite': { text: '_が一番好きです', roman: '_がいちばんすきです', point: 'ja.ichiban' },
  'get-to': { text: '_にはどうやって行きますか', lesson: 'Use **どうやって行きますか** to ask the way. **どうやって** means "how", and the place comes first with **には**.\n\n> 駅**にはどうやって行きますか**。 = How do I get to the station?', roman: '_にはどうやっていきますか', also: [{ text: '_にどうやって行きますか', roman: '_にどうやっていきますか' }, { text: '_までどうやって行きますか', roman: '_までどうやっていきますか' }, { text: '_へはどうやって行きますか', roman: '_へはどうやっていきますか' }] },
  'opens': { text: '_は何時に開きますか', lesson: 'Use **何時に開きますか** to ask when a place opens. **何時** means "what time", and **に** means "at".\n\n> 店は**何時に開きますか**。 = What time does the store open?\n\nYou answer with **に** too.\n\n> 九時**に**開きます。 = It opens at nine.', roman: '_はなんじにあきますか', also: [{ text: '_は何時からですか', roman: '_はなんじからですか' }] },
  'closes': { text: '_は何時に閉まりますか', lesson: 'Use **何時に閉まりますか** to ask when a place closes. **何時** means "what time", and **に** means "at".\n\n> 店は**何時に閉まりますか**。 = What time does the store close?\n\nYou answer with **に** too.\n\n> 九時**に**閉まります。 = It closes at nine.', roman: '_はなんじにしまりますか', also: [{ text: '_は何時までですか', roman: '_はなんじまでですか' }] },
  // 抜き is "leaving ___ out", the way a menu or a counter says it.
  // Leaving out an ingredient, so only food.
  'without': { text: '_抜きでお願いします', slot: ['food'], skip: ORDERED, lesson: 'Use **抜きで** when you order food without something in it. **お願いします** makes it a polite request.\n\n> わさび**抜きでお願いします**。 = No wasabi, please.', roman: '_ぬきでおねがいします', also: [{ text: '_を入れないでください', roman: '_をいれないでください' }] },
  'allergic': { text: '_のアレルギーがあります', lesson: 'Use this to say what you\'re allergic to. Word for word it\'s "I have an egg allergy". **の** joins the two nouns.\n\n> 卵**のアレルギーがあります**。 = I\'m allergic to eggs.', roman: '_のアレルギーがあります' },
  'dont-have': { text: '_はありません', inanimate: true, lesson: "**ありません** is the negative of **あります**. Use it to say that something isn't here, or that you don't have any.\n\n> 水**はありません**。 = We don't have any water.", roman: '_はありません', also: [{ text: '_がありません', roman: '_がありません' }] },
  'dont-forget': { text: '_を忘れないでください', lesson: 'Use **忘れないでください** to ask someone not to forget something. The thing takes **を**.\n\n> 鍵**を忘れないでください**。 = Please don\'t forget the key.\n\n**ないでください** means "please don\'t", and works with other verbs too.\n\n> 食べ**ないでください**。 = Please don\'t eat it.', roman: '_をわすれないでください' },
  // An adjective in its dictionary form takes ですか as it is: 辛いですか, 静かですか.
  'is-it': { text: '_ですか', skip: OF_PEOPLE, lesson: "**です** says what something is. Add **か** at the end, and it's a question.\n\n> 犬**です**。 = It's a dog.\n> 犬**ですか**。 = Is it a dog?", roman: '_ですか' },
  'visit': { text: '_に会いに行きます', lesson: "Use **会いに行きます** to say that you're going to see a person. The person takes **に**.\n\n> 友達**に会いに行きます**。 = I'm going to see a friend.", roman: '_にあいにいきます', also: [{ text: '_に会います', roman: '_にあいます' }] },
  'worried': { text: '_のことが心配です', lesson: 'Use this to say who or what you\'re worried about. **のこと** means "about", and **心配** means "worried".\n\n> 母**のことが心配です**。 = I\'m worried about my mother.', roman: '_のことがしんぱいです', also: [{ text: '_が心配です', roman: '_がしんぱいです' }] },
  // "I'm lonely without ___": 寂しい is the word for missing someone who isn't there.
  'miss': { text: '_がいなくて寂しいです', lesson: 'Use this for a person you miss. Word for word it\'s "she isn\'t here, and I\'m lonely".\n\n> 友達**がいなくて寂しいです**。 = I miss my friend.', roman: '_がいなくてさびしいです' },
  // Grammar words. A pattern that needs another form of the verb says which (`form`); the rest take the dictionary form as it is (つもり, こと, 必要, かもしれない).
  // `form` is which form of the verb goes in the slot, as the verb note's Forms field has it.
  'right-now': { text: '_います', roman: '_います', form: 'te-form · plain', skip: RESULT_STATE_VERBS, point: 'ja.te_iru', also: [{ text: '今_います', roman: 'いま_います' }] },
  'still': { text: 'まだ_います', lesson: "Use **まだ** to say that you're still doing something. The verb is in its て form, followed by **います**.\n\n> 食べて**います**。 = I'm eating.\n> **まだ**食べて**います**。 = I'm still eating.", roman: 'まだ_います', form: 'te-form · plain', skip: RESULT_STATE_VERBS },
  'just': { text: '_ばかりです', lesson: "Use **ばかりです** for something you did a short time ago. It goes after the plain past of the verb, the form that ends in た or だ.\n\n> 食べた**ばかりです**。 = I've just eaten.", roman: '_ばかりです', form: 'past · plain' },
  'dont': { text: '_でください', roman: '_でください', form: 'negative · plain', point: 'ja.te_kudasai', later: true },
  'before': { text: '_ことがあります', roman: '_ことがあります', form: 'past · plain', point: 'ja.ta_koto' },
  'want-to': { text: '_です', roman: '_です', form: 'desire · plain', point: 'ja.tai' },
  'should': { text: '_ほうがいいです', skip: ['分かる'], roman: '_ほうがいいです', form: 'past · plain', point: 'ja.hou_ga_ii' },
  // 結婚してください is a proposal.
  'please-do': { text: '_ください', skip: ['終わる', '結婚する'], roman: '_ください', form: 'te-form · plain', point: 'ja.te_kudasai' },
  'could-you': { text: '_もらえますか', skip: ['引っ越す', '泊まる', '終わる'], roman: '_もらえますか', form: 'te-form · plain', point: 'ja.te_ageru', also: [{ text: '_くださいませんか', roman: '_くださいませんか', note: 'More polite' }, { text: '_ください', roman: '_ください', skip: ['結婚する'], note: 'More direct' }] },
  'done-yet': { text: 'もう_か', roman: 'もう_か', form: 'polite · past', point: 'ja.mou_mada' },
  'myself': { text: '自分で_', lesson: '**自分で** means "by myself", without help from anyone. It goes before the verb.\n\n> **自分で**やります。 = I\'ll do it myself.', roman: 'じぶんで_', form: 'polite · present' },
  'planning': { text: '_つもりです', roman: '_つもりです', point: 'ja.tsumori', also: [{ text: '_予定です', roman: '_よていです', note: "When it's already arranged" }] },
  'can': { text: '_ことができます', skip: ['分かる'], roman: '_ことができます', point: 'ja.koto_ga_dekiru', also: [{ text: '_', roman: '_', form: 'potential · polite', note: 'In conversation' }] },
  'need-to': { text: '_必要があります', lesson: "Use **必要があります** to say that you need to do something. It goes after the verb's plain form, the one in the dictionary.\n\n> 行く**必要があります**。 = I need to go.", roman: '_ひつようがあります', also: [{ text: '_なければなりません', roman: '_なければなりません', form: 'negative · stem', skip: ['分かる'] }, { text: '_といけません', roman: '_といけません', form: 'negative · plain', skip: ['分かる'], note: 'In conversation' }] },
  'might': { text: '_かもしれません', lesson: "Use **かもしれません** for something that you might do, or that might happen. It goes after the verb's plain form.\n\n> 行く**かもしれません**。 = I might go.", roman: '_かもしれません' },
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
  'proud-of': { text: '_を誇りに思います', lesson: "Use this to say who or what you're proud of. The person takes **を**.\n\n> 家族**を誇りに思います**。 = I'm proud of my family.", roman: '_をほこりにおもいます' },
  'angry-at': { text: '_に怒っています', lesson: "Use this to say who you're angry at. The person takes **に**.\n\n> 弟**に怒っています**。 = I'm angry at my little brother.\n\n**ています** shows that you're angry now.", roman: '_におこっています' },
  // うらやましい is envy of what someone has, the everyday word.
  'jealous-of': { text: '_がうらやましいです', lesson: "Use **うらやましいです** when you'd like to have what someone else has. The person takes **が**.\n\n> 友達**がうらやましいです**。 = I'm jealous of my friend.", roman: '_がうらやましいです' },
  'trust': { text: '_を信頼しています', lesson: 'Use this to say who you trust. The person takes **を**.\n\n> 友達**を信頼しています**。 = I trust my friend.', roman: '_をしんらいしています' },
  'sorry-for': { text: '_がかわいそうです', lesson: 'Use **かわいそうです** when you feel sorry for a person or an animal. The one you feel sorry for takes **が**.\n\n> あの犬**がかわいそうです**。 = I feel sorry for that dog.', roman: '_がかわいそうです' },
  'afraid-of': { text: '_が怖いです', lesson: "Use **怖いです** to say what you're afraid of. What scares you takes **が**, not **を**.\n\n> 犬**が怖いです**。 = I'm afraid of dogs.", roman: '_がこわいです' },
  'hate': { text: '_が大嫌いです', nouns: NOT_A_VERB, lesson: '**大嫌いです** means "I hate". What you hate takes **が**, not **を**.\n\n> 虫**が大嫌いです**。 = I hate bugs.\n\n**嫌いです** without **大** (big) is milder.\n\n> 虫が**嫌いです**。 = I don\'t like bugs.', roman: '_がだいきらいです' },
  'dont-like': { text: '_が好きではありません', nouns: NOT_A_VERB, roman: '_がすきではありません', point: 'ja.suki', later: true, also: [{ text: '_が好きじゃないです', roman: '_がすきじゃないです', note: 'In conversation' }, { text: '_は好きではありません', roman: '_はすきではありません' }] },
  'sick-of': { text: '_に飽きました', nouns: NOT_A_VERB, lesson: "Use **飽きました** when you've had enough of something. The thing takes **に**.\n\n> ゲーム**に飽きました**。 = I'm sick of the game.\n\nThe verb is in the past, because you've already reached that point.", roman: '_にあきました' },
  'interested-in': { text: '_に興味があります', nouns: NOT_A_VERB, lesson: 'Use **興味があります** to say what you\'re interested in. Word for word it\'s "I have an interest". The thing takes **に**.\n\n> 音楽**に興味があります**。 = I\'m interested in music.', roman: '_にきょうみがあります' },
  'hooked-on': { text: '_にはまっています', nouns: NOT_A_VERB, lesson: "Use **はまっています** for something you can't get enough of at the moment. The thing takes **に**.\n\n> ゲーム**にはまっています**。 = I'm hooked on games.", roman: '_にはまっています' },
  'accustomed-to': { text: '_に慣れています', lesson: "Use **慣れています** to say what you're used to. The thing takes **に**.\n\n> 寒さ**に慣れています**。 = I'm used to the cold.", roman: '_になれています' },
  'thanks-for': { text: '_くれてありがとうございます', skip: ['引っ越す', '泊まる', '終わる'], roman: '_くれてありがとうございます', form: 'te-form · plain', point: 'ja.te_ageru' },
  // A feeling that is an adjective takes です as it is written: 嬉しいです, 不安です.
  'very': { text: 'とても_です', lesson: '**とても** means "very". It goes before the adjective.\n\n> 高いです。 = It\'s expensive.\n> **とても**高いです。 = It\'s very expensive.', roman: 'とても_です' },
  'a-little': { text: '少し_です', lesson: '**少し** means "a little". It goes before the adjective.\n\n> 高いです。 = It\'s expensive.\n> **少し**高いです。 = It\'s a little expensive.', roman: 'すこし_です' },
  'are-you': { text: '_ですか', lesson: 'Use **ですか** after an adjective to ask someone how they feel. There\'s no word for "you".\n\n> 眠い**ですか**。 = Are you sleepy?', roman: '_ですか' },
  'still-feeling': { text: 'まだ_ですか', lesson: 'Add **まだ** (still) before the adjective to ask whether someone still feels the same.\n\n> 眠いですか。 = Are you sleepy?\n> **まだ**眠いですか。 = Are you still sleepy?', roman: 'まだ_ですか' },
  // The rest of the grammar points' own sentences, in the course's order (src/tools/courses/japanese.ts), and the frames its units have besides.
  // Saying who someone is and what something is.
  'i-am-a': { text: '私は_です', roman: 'わたしは_です', point: 'ja.desu', names: JOBS },
  'this-is': { text: 'これは_です', english: 'This is {}.', roman: 'これは_です', point: 'ja.desu' },
  'my-name-is': { text: '私の名前は_です', names: NAMES, lesson: '**私の名前は** means "my name is". This is the full way to say it.\n\n> **私の名前は**田中**です**。 = My name is Tanaka.\n\nMost people say only their name and **です**.\n\n> 田中**です**。 = I\'m Tanaka.\n\nThe names here are examples. Say your own too.', roman: 'わたしのなまえは_です', also: [{ text: '_です', roman: '_です' }, { text: '_と申します', roman: '_ともうします', note: 'More formal' }] },
  'im-from': { text: '_から来ました', nouns: ['name'], lesson: 'Use **から来ました** to say where you\'re from. Word for word it\'s "I came from".\n\n> カナダ**から来ました**。 = I\'m from Canada.\n\nTo ask, use **どこ** (where). **どちら** is more polite.\n\n> **どこ**から来ましたか。 = Where are you from?\n> **どちら**から来ましたか。 = Where are you from?', roman: '_からきました' },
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
  'see-you': { text: 'じゃあ、また_', skip: ['今日', '今夜', '今晩'], lesson: 'Use **じゃあ、また** to say goodbye to a friend. **また** means "again", and the day comes after it.\n\n> **じゃあ、また**明日。 = See you tomorrow.\n> **じゃあ、また**来週。 = See you next week.\n\nIf you don\'t know when, stop there.\n\n> **じゃあ、また**。 = See you.', roman: 'じゃあ、また_' },
  'walk-every-day': { text: '毎日_に歩いて行きます', commonNouns: true, roman: 'まいにち_にあるいていきます', point: 'ja.ni_iku', also: [{ text: '毎日_へ歩いて行きます', roman: 'まいにち_へあるいていきます' }, { text: '毎日_まで歩きます', roman: 'まいにち_まであるきます' }] },
  'bus-goes-to': { text: 'このバスは_に行きますか', lesson: 'Use **このバスは** (this bus) and **行きますか** to check where a bus is going. The place takes **に**.\n\n> **このバスは**駅**に行きますか**。 = Does this bus go to the station?', roman: 'このバスは_にいきますか', also: [{ text: 'このバスは_へ行きますか', roman: 'このバスは_へいきますか' }, { text: 'このバスは_まで行きますか', roman: 'このバスは_までいきますか' }] },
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
  'every-day': { text: '毎日_', lesson: '**毎日** means "every day". It goes before the verb, with nothing after it.\n\n> **毎日**勉強します。 = I study every day.\n\nTwo more words work the same way.\n\n> **毎朝**勉強します。 = I study every morning.\n> **毎晩**勉強します。 = I study every night.', roman: 'まいにち_', form: 'polite · present' },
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
  'hurts': { text: '_が痛いです', lesson: 'Use **痛いです** to say what hurts. The part of the body takes **が**, and there\'s no word for "my".\n\n> 頭**が痛いです**。 = My head hurts.\n\nIf you don\'t know the word, point to it.\n\n> **ここが痛いです**。 = It hurts here.', roman: '_がいたいです' },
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
  'what-means': { text: '「_」はどういう意味ですか', lesson: 'Use **どういう意味ですか** to ask what a word means. The word goes inside **「」**, which are Japanese quotation marks.\n\n> 「桜」は**どういう意味ですか**。 = What does "桜" mean?\n\nTo ask how to say something, use **何と言いますか**.\n\n> 「thank you」は日本語で**何と言いますか**。 = How do you say "thank you" in Japanese?', roman: '「_」はどういういみですか', also: [{ text: '「_」の意味は何ですか', roman: '「_」のいみはなんですか' }] },
  'again': { text: 'もう一度_もらえますか', lesson: '**もう一度** means "one more time", and goes before the verb. **もらえますか** makes it a polite request.\n\n> **もう一度**言って**もらえますか**。 = Could you say that again?\n\nWith **ください**, it\'s a little more direct.\n\n> **もう一度**言って**ください**。 = Please say that again.', roman: 'もういちど_もらえますか', form: 'te-form · plain', also: [{ text: 'もう一度_くださいませんか', roman: 'もういちど_くださいませんか', note: 'More polite' }, { text: 'もう一度_ください', roman: 'もういちど_ください', note: 'More direct' }] },
  'borrow': { text: '_を借りてもいいですか', lesson: 'Use **借りてもいいですか** to ask whether you can borrow something. **借りる** means "to borrow", and **てもいいですか** asks if something is OK.\n\n> 傘**を借りてもいいですか**。 = Can I borrow the umbrella?\n\nYou can also ask the person to lend it to you. **貸す** means "to lend".\n\n> 傘**を貸してもらえますか**。 = Could you lend me the umbrella?', roman: '_をかりてもいいですか', also: [{ text: '_を貸してもらえますか', roman: '_をかしてもらえますか', note: 'Asks them to lend it' }] },
  'while-i': { text: '_いる時に電話がありました', skip: RESULT_STATE_VERBS, roman: '_いるときにでんわがありました', form: 'te-form · plain', point: 'ja.toki' },
};
