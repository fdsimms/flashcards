import { wordFactsOf, type WordFacts } from './words';

/** What the learner simulation has to know of the Japanese course's words, a line a word as words.ts writes Polish's. */
const TABLE = `
こんにちは: x - greetings
おはようございます: x - greetings
こんばんは: x - greetings
さようなら: x - greetings
じゃあまた: x - greetings
ありがとうございます: x - -
どういたしまして: x - -
お願いします: x - -
すみません: x - -
はじめまして: x - greetings
お元気ですか: x - greetings
分かりません: x - -
もう一度お願いします: x - -
はい: x - -
いいえ: x - -
私: x - pronouns
名前: nc - -
学生: nc person jobs
会社員: nc person jobs
医者: nc person jobs
看護師: nc person jobs
エンジニア: nc person jobs +
先生: nc person jobs
日本: na place countries +
アメリカ: na place countries +
カナダ: na place countries +
イギリス: na place countries
オーストラリア: na place countries +
中国: na place countries
韓国: na place countries
これ: x - pointing
何: x - question
どこ: x - question
来る: v- action going
日本語: nu - -
英語: nu - -
本: nc thing school
ペン: nc thing school +
ノート: nc thing school
辞書: nc thing school
かばん: nc thing -
家族: ng person family
父: nc person family
母: nc person family
両親: np person family
兄: nc person family
姉: nc person family
弟: nc person family
妹: nc person family
子供: nc person family
息子: nc person family
娘: nc person family
夫: nc person family
妻: nc person family
祖父: nc person family
祖母: nc person family
友達: nc person -
彼: x - pronouns
彼女: x - pronouns
誰: x - question
人: nc person -
何歳: x - question
家: nc place home
写真: nc thing -
電話: nc thing -
車: nc thing -
犬: nc thing animals
猫: nc thing animals
いる: v- - be
住む: v- - home
行く: v- action going
一緒に: x - -
カフェ: nc place food +
レストラン: nc place food +
コーヒー: nu food drinks +
お茶: nu food drinks
水: nu food drinks
牛乳: nu food drinks
ジュース: nu food drinks +
ビール: nu food drinks +
ワイン: nu food drinks +
ケーキ: nc food dishes +
アイスクリーム: nu food dishes +
サンドイッチ: nc food dishes +
サラダ: nc food dishes +
ラーメン: nu food dishes +
カレー: nu food dishes +
寿司: nu food dishes +
ご飯: nu food dishes
食べる: v- task food
飲む: v- task food
待つ: v- action wait
頼む: v-t task food
払う: v- task buy
おいしい: a quality taste
甘い: a quality taste
辛い: a quality taste
熱い: a quality hotcold
冷たい: a quality hotcold
好き: a - liking
ください: x - -
メニュー: nc thing - +
お会計: nc thing -
カード: nc thing - +
現金: nu thing -
店: nc place shops
市場: nc place shops
スーパー: nc place shops +
コンビニ: nc place shops +
パン: nu food -
卵: nc food -
肉: nu food meat
鶏肉: nu food meat
牛肉: nu food meat
豚肉: nu food meat
魚: nu food -
野菜: nc food -
果物: nu food fruit
りんご: nc food fruit
みかん: nc food fruit
バナナ: nc food fruit +
じゃがいも: nc food vegetables
玉ねぎ: nc food vegetables
にんじん: nc food vegetables
トマト: nc food vegetables +
チーズ: nu food - +
おにぎり: nc food dishes
弁当: nc food dishes
袋: nc thing -
買う: v-t task buy
売る: v-t task buy
作る: v-t task -
いくら: x - question
安い: a quality price
高い: a quality price
円: nc - -
お金: nu thing -
この: x - pointing
その: x - pointing
あの: x - pointing
一つ: x - numbers
二つ: x - numbers
三つ: x - numbers
五つ: x - numbers
アパート: nc place home +
部屋: nc place rooms
台所: nc place rooms
トイレ: nc place rooms +
寝室: nc place rooms
お風呂: nc - -
テーブル: nc thing furniture +
机: nc thing furniture
椅子: nc thing furniture
ベッド: nc thing furniture +
ソファ: nc thing furniture +
棚: nc thing furniture
冷蔵庫: nc thing -
テレビ: nc thing - +
エアコン: nc thing - +
電気: nc - -
窓: nc thing -
ドア: nc thing - +
鍵: nc thing -
箱: nc thing -
時計: nc thing -
ここ: x - pointing
そこ: x - pointing
あそこ: x - pointing
中: x - position
上: x - position
下: x - position
ある: v- - be
新しい: a quality newold
古い: a quality newold
大きい: a quality size
小さい: a quality size
広い: a quality size
狭い: a quality size
きれい: a quality -
月曜日: na time weekdays
火曜日: na time weekdays
水曜日: na time weekdays
木曜日: na time weekdays
金曜日: na time weekdays
土曜日: na time weekdays
日曜日: na time weekdays
今日: na time whenwords
明日: na time whenwords
昨日: na time whenwords
今: x - whenwords
朝: nc time dayparts
昼: nc time dayparts
夜: nc time dayparts
週末: nc time -
先週: na time whenwords
来週: na time whenwords
時間: nu time -
何時: x - question
いつ: x - question
また: x - again
もう: x - -
する: v-t task -
会う: v- action -
働く: v- action -
帰る: v- action going
着く: v- action going
出る: v- action going
寝る: v- action -
見る: v- action -
読む: v- action -
開く: v- - open
町: nc place -
駅: nc place -
銀行: nc place services
郵便局: nc place services
病院: nc place services
薬局: nc place services
学校: nc place -
図書館: nc place services
美術館: nc place -
公園: nc place -
お寺: nc place worship
神社: nc place worship
本屋: nc place shops
デパート: nc place shops +
ホテル: nc place - +
道: nc place -
角: nc place -
橋: nc place -
信号: nc thing -
入口: nc place inout
出口: nc place inout
隣: x - position
前: x - position
後ろ: x - position
右: x - leftright
左: x - leftright
まっすぐ: x - -
近い: a quality nearfar
遠い: a quality nearfar
歩く: v- action going
曲がる: v- action -
探す: v-t task find
毎日: x - often
どうやって: x - question
電車: nc thing transport
バス: nc thing transport +
地下鉄: nc thing transport
タクシー: nc thing transport +
自転車: nc thing transport
飛行機: nc thing transport
新幹線: nc thing transport
空港: nc place -
バス停: nc place - +
切符: nc thing -
席: nc thing -
荷物: nu thing -
地図: nc thing -
乗る: v- action onoff
降りる: v- action onoff
止まる: v- action -
急ぐ: v- action -
運転する: v- action -
座る: v- action -
書く: v- action -
言う: v-t action say
手伝う: v- action -
かかる: v- - -
どのくらい: x - question
分: nc time -
速い: a quality speed
遅い: a quality speed
便利: a quality -
仕事: nu activity work
会社: nc place work
オフィス: nc place work +
工場: nc place work
大学: nc place -
会議: nc activity work
上司: nc person work
同僚: nc person work
お客さん: nc person work
店員: nc person jobs
パソコン: nc thing -
メール: nc thing - +
書類: nc thing -
休み: nc time -
予定: np thing -
給料: nc thing -
教える: v- action -
勉強する: v- action -
電話する: v- action -
使う: v-t action -
送る: v-t action -
始める: v- action -
終わる: v- action -
話す: v- action say
聞く: v- action say
忙しい: a feeling -
難しい: a quality hardeasy
簡単: a quality hardeasy
大切: a quality -
自分で: x - -
趣味: nc thing -
音楽: nu activity -
映画: nc activity -
映画館: nc place -
コンサート: nc activity - +
パーティー: nc activity - +
ゲーム: nc activity - +
スポーツ: nc activity - +
サッカー: nu activity sports +
野球: nu activity sports
テニス: nu activity sports +
カラオケ: nu activity - +
ギター: nc thing - +
歌: nc activity -
プール: nc place - +
歌う: v- action hobbies
踊る: v- action hobbies
泳ぐ: v- action hobbies
走る: v- action hobbies
遊ぶ: v- action hobbies
散歩する: v- action hobbies
出かける: v- action going
楽しい: a quality -
面白い: a quality -
つまらない: a quality -
いい: a quality goodbad
悪い: a quality goodbad
暇: a feeling -
上手: a - -
もちろん: x - -
服: np thing clothes
シャツ: nc thing clothes +
セーター: nc thing clothes +
ズボン: np thing clothes
スカート: nc thing clothes +
ワンピース: nc thing clothes
ジャケット: nc thing clothes +
コート: nc thing clothes +
靴: np thing clothes
靴下: np thing clothes
帽子: nc thing clothes
サイズ: nc - - +
色: nc - -
赤い: a quality colors
青い: a quality colors
白い: a quality colors
黒い: a quality colors
長い: a quality size
短い: a quality size
重い: a quality size
軽い: a quality size
かわいい: a quality -
着る: v-t action wear
履く: v-t action wear
試着する: v-t action wear
似合う: v- - -
もっと: x - amounts
少し: x - amounts
あまり: x - amounts
ほしい: a - -
天気: nu thing weather
天気予報: nc thing weather
太陽: nc thing sky
雨: nu thing weather
雪: nu thing weather
風: nu thing weather
雲: nc thing sky
空: nc thing sky
台風: nc thing weather +
傘: nc thing -
降る: v- - -
暑い: a quality hotcold
寒い: a quality hotcold
暖かい: a quality hotcold
涼しい: a quality hotcold
強い: a quality strongweak
弱い: a quality strongweak
明るい: a quality lightdark
暗い: a quality lightdark
静か: a quality -
ひどい: a quality -
気温: nc - weather
度: nc - -
季節: nc time -
春: nc time seasons
夏: nc time seasons
秋: nc time seasons
冬: nc time seasons
多分: x - -
とても: x - amounts
起きる: v- action morning
シャワーを浴びる: v- action morning
お風呂に入る: v- action morning
歯を磨く: v- action morning
顔を洗う: v- action morning
着替える: v- action morning
朝ご飯: nu food meals
昼ご飯: nu food meals
晩ご飯: nu food meals
夕方: nc time dayparts
毎朝: x - often
毎晩: x - often
いつも: x - often
よく: x - often
時々: x - often
全然: x - amounts
まだ: x - -
早く: x - -
料理する: v- task chores
掃除する: v- task chores
洗濯する: v- task chores
宿題: nu thing school
新聞: nc thing -
ニュース: nu thing - +
休む: v- action -
後で: x - whenwords
それから: x - story
料理: nc food dishes
レシピ: nc thing - +
スープ: nu food dishes +
豆腐: nu food - +
砂糖: nu food seasoning
塩: nu food seasoning
こしょう: nu food seasoning
醤油: nu food seasoning
味噌: nu food seasoning +
油: nu food seasoning
にんにく: nu food vegetables
わさび: nu food seasoning +
えび: nu food -
ナッツ: np food - +
鍋: nc thing kitchen
フライパン: nc thing kitchen
包丁: nc thing kitchen
スプーン: nc thing kitchen +
箸: np thing kitchen
お皿: nc thing kitchen
コップ: nc thing kitchen
切る: v-t action cook
焼く: v-t action cook
煮る: v-t action cook
混ぜる: v-t action cook
入れる: v-t action cook
洗う: v-t action cook
味: nc - -
酸っぱい: a quality taste
苦い: a quality taste
知る: v- - -
アレルギー: nc thing - +
旅行: nc activity -
旅行する: v- activity -
海: nc place land
島: nc place land
山: nc place land
湖: nc place land
温泉: nc place -
城: nc place -
旅館: nc place -
お土産: nc thing -
パスポート: nc thing - +
スーツケース: nc thing - +
予約: nc thing -
予約する: v-t task -
景色: nc thing -
外国: nc - -
外国人: nc person -
泊まる: v- action -
登る: v- action -
入る: v- action going
撮る: v-t action -
有名: a quality -
美しい: a quality -
東京: na place cities +
京都: na place cities +
大阪: na place cities +
一番: x - amounts
回: nc - -
夏休み: nc time -
体: nc thing body
頭: nc thing body
顔: nc thing body
目: nc thing body
耳: nc thing body
歯: nc thing body
喉: nc thing body
肩: nc thing body
手: nc thing body
お腹: nc thing body
腰: nc thing body
足: nc thing body
膝: nc thing body
痛い: a - -
熱: nc thing sick
風邪: nc thing sick
咳: nc thing sick
病気: nc - sick
怪我: nc thing sick
薬: nu thing -
薬を飲む: v- task -
治る: v- - -
歯医者: nc person jobs
元気: a feeling -
大丈夫: a - -
気をつける: v- action -
運動する: v- action hobbies
動物: nc thing animals
鳥: nc thing animals
馬: nc thing animals
牛: nc thing animals
豚: nc thing animals
猿: nc thing animals
熊: nc thing animals
蛇: nc thing animals
虫: nc thing animals
クモ: nc thing animals
蚊: nc thing animals
森: nc place land
木: nc thing plants
花: nc thing plants
葉: nc thing plants
桜: np thing plants
川: nc place land
滝: nc place land
石: nc thing -
星: nc thing sky
月: nc thing sky
庭: nc place -
田舎: nc place -
自然: nu thing -
触る: v-t action -
キャンプする: v- action hobbies +
たばこを吸う: v- action -
怖い: a quality -
危ない: a quality -
大嫌い: a - liking
気持ち: nc - -
嬉しい: a feeling moods
悲しい: a feeling moods
寂しい: a feeling moods
幸せ: a feeling moods
眠い: a feeling -
不安: a feeling worry
心配: a feeling worry
恥ずかしい: a feeling -
退屈: a feeling -
緊張する: v- - worry
怒る: v- action moods
泣く: v- action laughcry
笑う: v- action laughcry
疲れる: v- action -
困る: v- - -
驚く: v- - -
安心する: v- - -
大変: a quality hardeasy
残念: a quality -
問題: nc thing -
理由: nc thing -
どうして: x - question
だから: x - link
本当に: x - amounts
ストレス: nu - - +
涙: nc - -
背が高い: a quality -
背が低い: a quality -
若い: a quality -
優しい: a quality kind
親切: a quality kind
真面目: a quality -
頭がいい: a quality -
厳しい: a quality -
うるさい: a quality -
髪: nu thing body
ひげ: nc thing body
眼鏡: np thing -
声: nc thing body
性格: nc - -
男の人: nc person people
女の人: nc person people
男の子: nc person people
女の子: nc person people
大人: nc person people
赤ちゃん: nc person people
彼氏: nc person -
近所の人: nc person -
こちら: x - pointing
似る: v- - -
同じ: a - samediff
違う: v- - samediff
思う: v- - think
信頼する: v- - -
誇り: nu - -
結婚する: v- action -
計画: nc thing -
夢: nc thing -
目標: nc thing -
将来: na thing -
今年: na time whenwords
来年: na time whenwords
去年: na time whenwords
来月: na time whenwords
いつか: x - whenwords
もうすぐ: x - whenwords
絶対に: x - -
世界: nc thing -
人生: nc - -
経験: nc - -
なる: v- - -
できる: v- - -
決める: v- action think
考える: v-t action think
変える: v-t action -
続ける: v- action -
辞める: v- action -
留学する: v- action -
引っ越す: v- action -
卒業する: v- action -
貯金する: v- action -
練習する: v- action -
準備する: v- action -
約束: nc thing -
誕生日: nc time holidays
結婚式: nc activity holidays
お祭り: nc activity holidays
お正月: na time holidays
クリスマス: na time holidays +
花火: np thing -
プレゼント: nc thing - +
手紙: nc thing -
ろうそく: nc thing -
お酒: nu food drinks
お菓子: np food -
着物: nc thing clothes +
みんな: x - -
招待する: v-t action -
祝う: v- action -
あげる: v-t - give
くれる: v-t - give
もらう: v-t - give
開ける: v-t action open
閉める: v-t action open
持つ: v-t action -
持ってくる: v-t action -
飾る: v- action -
おめでとうございます: x - holidaywords
誕生日おめでとう: x - holidaywords
あけましておめでとう: x - holidaywords
乾杯: x - holidaywords
授業: nc activity school
教室: nc place school
教科書: nc thing school
言葉: nc thing language
文: nc thing language
漢字: nu thing language +
文法: nu thing language
発音: nu - language
意味: nc - -
例: nc thing -
質問: nc thing qa
答え: nc thing qa
答える: v- action say
間違い: nc thing -
試験: nc thing school
外国語: nc thing language
歴史: nu thing -
文化: nc thing -
興味: nu - -
分かる: v- action -
覚える: v-t action -
忘れる: v- action -
説明する: v- action say
翻訳する: v- action -
習う: v- action -
調べる: v-t action find
もう一度: x - again
ゆっくり: x - -
どういう: x - question
正しい: a quality -
用事: nc thing -
小包: nc thing mail
切手: nc thing mail
封筒: nc thing mail
住所: nc thing -
電話番号: nc thing -
お釣り: nu thing -
財布: nc thing -
口座: nc thing -
美容院: nc place -
受付: nc place -
髪を切る: v- action -
修理する: v-t task -
壊れる: v- - -
借りる: v-t action lend
貸す: v-t action lend
返す: v-t action lend
受け取る: v-t action -
届く: v- - -
並ぶ: v- action -
確認する: v-t action -
連絡する: v- action -
間に合う: v- - -
閉まる: v- - open
必要: a quality -
全部: x - amounts
半分: nc - amounts
すぐに: x - -
話: nc thing -
昔: x - whenwords
ある日: x - story
最初に: x - story
突然: x - story
その後: x - story
最後に: x - story
実は: x - -
残念ながら: x - luck
時: x - -
警察: ng person -
泥棒: nc person -
事故: nc thing -
見つける: v-t action find
なくす: v-t action find
落とす: v-t action fall
落ちる: v- action fall
転ぶ: v- action fall
割る: v-t action -
消す: v-t action -
捨てる: v-t action -
道に迷う: v- action -
遅れる: v- action -
逃げる: v- action -
盗む: v-t action -
助ける: v-t action -
気がつく: v- - -
起こる: v- - -
嘘: nc thing -
`;

/** Each course word's facts, by its entry. */
export const JAPANESE_WORD_FACTS: ReadonlyMap<string, WordFacts> = wordFactsOf(TABLE);
