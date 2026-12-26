"""Grammar points for Japanese (grammar_japanese.py): each is found in a sentence that uses it, as
the words the reader shows, and left alone in look-alikes and in a plain present-tense text, since a
false find under "avoid" sends a good draft back."""

import pytest

from franki_reader import grammar_japanese
from franki_reader.grammar import find_in_lines, points_for, words
from franki_reader.lexicon import lexicon_from

LEXICON = lexicon_from([], "ja")


def found(text: str) -> dict[str, list[str]]:
    ws = words(text, LEXICON)
    out = {}
    for p in points_for("ja"):
        if spans := p.find(ws):
            out[p.id] = ["".join(ws[a:b]) for a, b in spans]
    return out


CASES: list[tuple[str, str, list[str]]] = [
    ("毎日学校に行きます。", "ja.masu", ["行きます"]),
    ("昨日は行きませんでした。", "ja.masu", ["行きませんでした"]),
    ("昨日パンを食べた。", "ja.past", ["食べた"]),
    ("本を読んだ。", "ja.past", ["読んだ"]),
    ("とても静かだった。", "ja.past", ["静かだった"]),
    ("高かったね。", "ja.past", ["高かった"]),
    ("今ご飯を食べている。", "ja.te_iru", ["食べている"]),
    ("東京に住んでいます。", "ja.te_iru", ["住んでいます"]),
    ("何してるの？", "ja.te_iru", ["してる"]),
    ("日本に行きたい。", "ja.tai", ["行きたい"]),
    ("何も飲みたくない。", "ja.tai", ["飲みたくない"]),
    ("ちょっと待ってください。", "ja.te_kudasai", ["待ってください"]),
    ("一緒に行こう。", "ja.volitional", ["行こう"]),
    ("さあ、食べよう。", "ja.volitional", ["食べよう"]),
    ("駅で会いましょう。", "ja.volitional", ["会いましょう"]),
    ("雨が降ったら行かない。", "ja.conditional", ["降ったら"]),
    ("早く行けば間に合う。", "ja.conditional", ["行けば"]),
    ("子供に野菜を食べさせた。", "ja.causative", ["食べさせた"]),
    ("弟を行かせる。", "ja.causative", ["行かせる"]),
    ("財布を忘れてしまった。", "ja.te_shimau", ["忘れてしまった"]),
    ("全部食べちゃった。", "ja.te_shimau", ["食べちゃった"]),
    ("先生がいらっしゃいました。", "ja.keigo", ["いらっしゃいました"]),
    ("田中と申します。", "ja.keigo", ["申します"]),
    ("映画を見てみたいです。", "ja.tai", ["見てみたいです"]),
    ("ギターを持ってきたいです。", "ja.tai", ["持ってきたいです"]),
    ("私は学生です。これは本です。", "ja.desu", ["は", "です", "は", "です"]),
    ("これは本ですか。何を食べますか。", "ja.ka", ["か", "か"]),
    ("母の車です。私のです。", "ja.no", ["の", "の"]),
    ("兄がいます。猫はいません。", "ja.imasu", ["がいます", "いません"]),
    ("友達と行きます。母と住んでいます。", "ja.to", ["と", "と"]),
    ("友達と映画を見ます。妻と一緒に来ました。", "ja.to", ["と", "と"]),
    ("水をください。友達を待っています。", "ja.wo", ["を", "を"]),
    ("猫が好きです。肉は好きではありません。", "ja.suki", ["が好きです", "好きで"]),
    ("この本をください。あの人は誰ですか。", "ja.kono", ["この", "あの"]),
    ("りんごを二つください。ひとつでいいです。", "ja.counters", ["二つ", "ひとつ"]),
    ("ここに椅子があります。牛乳がありません。", "ja.arimasu", ["があります", "がありません"]),
    ("パンはありますか。お金がない。", "ja.arimasu", ["あります", "がない"]),
    ("箱の中にあります。鍵はテーブルの上です。", "ja.naka_ue_shita", ["の中", "の上"]),
    (
        "何を食べますか。いつ行きますか。どこで買いますか。",
        "ja.question_words",
        ["何", "いつ", "どこ"],
    ),
    (
        "駅に行きたいです。学校に歩いて行きます。",
        "ja.ni_iku",
        ["に行きたいです", "に歩いて行きます"],
    ),
    ("家に帰ります。空港へ行きます。", "ja.ni_iku", ["に帰ります", "へ行きます"]),
    ("銀行の隣にあります。駅の前で待ちます。", "ja.tonari", ["の隣", "の前"]),
    ("月曜日からです。駅まで歩きます。", "ja.kara_made", ["から", "まで"]),
    ("銀行で働いています。車で行きます。", "ja.de", ["で", "で"]),
    ("私も働きます。水もください。駅にも行きます。", "ja.mo", ["も", "も", "も"]),
    ("映画を見ませんか。", "ja.masenka", ["見ませんか"]),
    ("泳ぐのが好きです。彼は歌うのが上手です。", "ja.no_ga_suki", ["のが好きです", "のが上手です"]),
    (
        "高くないです。静かじゃないです。元気じゃないです。",
        "ja.adjective_negative",
        ["高くないです", "静かじゃないです", "元気じゃないです"],
    ),
    (
        "安くありません。簡単ではありません。必要ではありません。",
        "ja.adjective_negative",
        ["安くありません", "簡単ではありません", "必要ではありません"],
    ),
    (
        "つまらなくないです。よくないです。",
        "ja.adjective_negative",
        ["つまらなくないです", "よくないです"],
    ),
    (
        "赤い靴です。静かな部屋です。元気な人です。つまらない映画です。",
        "ja.adjective_noun",
        ["赤い靴", "静かな部屋", "元気な人", "つまらない映画"],
    ),
    ("もっと大きいのはありますか。", "ja.adjective_noun", ["大きいの"]),
    ("大きすぎます。きれいすぎます。", "ja.sugiru", ["大きすぎます", "きれいすぎます"]),
    ("食べすぎました。つまらなすぎます。", "ja.sugiru", ["食べすぎました", "つまらなすぎます"]),
    ("寒いですね。静かな町だね。", "ja.ne", ["ね", "ね"]),
    ("明日は寒いでしょう。雨だろう。", "ja.deshou", ["寒いでしょう", "だろう"]),
    (
        "昨日は暑かったです。公園は静かでした。",
        "ja.adjective_past",
        ["暑かったです", "静かでした"],
    ),
    ("学生でした。楽しくなかったです。", "ja.adjective_past", ["でした", "楽しくなかったです"]),
    ("歯を磨いてから、寝ます。", "ja.te_kara", ["磨いてから"]),
    ("寝る前に本を読みます。仕事の前に走ります。", "ja.mae_ni", ["前に", "前に"]),
    ("三日前に来ました。", "ja.mae_ni", ["前に"]),
    ("もう食べましたか。まだ食べていません。", "ja.mou_mada", ["もう", "まだ"]),
    ("着てみます。行ってみたいです。", "ja.te_miru", ["着てみます", "行ってみたいです"]),
    ("作り方を知っています。運転の仕方です。", "ja.kata", ["作り方", "仕方"]),
    ("京都に行ったことがあります。", "ja.ta_koto", ["行ったことがあります"]),
    ("見たことがない。", "ja.ta_koto", ["見たことがない"]),
    ("これが一番安いです。夏が一番好きです。", "ja.ichiban", ["一番", "一番"]),
    ("休んだほうがいいです。", "ja.hou_ga_ii", ["休んだほうがいいです"]),
    ("行かない方がいいです。", "ja.hou_ga_ii", ["行かない方がいいです"]),
    ("行かなければなりません。", "ja.nakereba", ["行かなければなりません"]),
    ("行かなくてもいいです。", "ja.nakereba", ["行かなくてもいいです"]),
    ("もう行かないといけない。行かなきゃ。", "ja.nakereba", ["行かないといけない", "行かなきゃ"]),
    ("ここで食べてもいいですか。", "ja.te_mo_ii", ["食べてもいいです"]),
    ("ここで泳いではいけません。", "ja.te_mo_ii", ["泳いではいけません"]),
    ("食べちゃだめ。", "ja.te_mo_ii", ["食べちゃだめ"]),
    ("高いから買いません。雨なので、家にいます。", "ja.kara_node", ["から", "ので"]),
    ("嬉しそうですね。元気そうです。", "ja.sou", ["そうです", "そうです"]),
    ("おいしそうな匂いです。雨が降りそうです。", "ja.sou", ["そうな", "そうです"]),
    ("コーヒーよりお茶のほうが好きです。", "ja.yori", ["より", "のほうが"]),
    ("思ったより安いです。", "ja.yori", ["より"]),
    ("昨日買った本です。私が好きな店です。", "ja.relative", ["買った本", "好きな店"]),
    ("引っ越すつもりです。", "ja.tsumori", ["引っ越すつもり"]),
    ("高いと思います。帰ろうと思っています。", "ja.to_omou", ["と思います", "と思って"]),
    ("旅行するために貯金しています。家族のために働きます。", "ja.tame_ni", ["ために", "ために"]),
    (
        "待ってもらえますか。手伝ってくれました。",
        "ja.te_ageru",
        ["待ってもらえます", "手伝ってくれました"],
    ),
    ("泳ぐことができます。", "ja.koto_ga_dekiru", ["泳ぐことができます"]),
    ("寝ている時に来ました。子供の時に行きました。", "ja.toki", ["時", "時"]),
]

LEFT_ALONE: list[tuple[str, str]] = [
    # "That's right", what someone means to do, and a describing word with です on it.
    ("はい、そうです。行くつもりです。高いです。元気です。", "desu"),
    # "Someone", "somewhere" and "whether".
    ("誰か来ました。行くかどうか分かりません。", "ka"),
    # A place, a reason and a verb that の makes a noun.
    ("箱の中です。家族のために働きます。泳ぐのが好きです。", "no"),
    # Doing something now, and needing something.
    ("待っています。お金が要ります。", "imasu"),
    # "And", and what someone says or thinks.
    ("犬と猫が好きです。父と母です。雨だと思います。田中と言います。", "to"),
    # The way someone goes, and the place they leave.
    ("公園を散歩します。橋を渡ります。家を出ます。", "wo"),
    ("好きな店です。泳ぐのが好きです。", "suki"),
    # "Then", "so" and "um".
    ("その時、来ました。そのため、行きません。あの、すみません。", "kono"),
    # Counting with a counter, and a month.
    ("ビールを一本ください。二月です。", "counters"),
    # Isn't, have done, and something written.
    ("高くありません。学生ではありません。", "arimasu"),
    ("行ったことがあります。書いてあります。", "arimasu"),
    # Good at, older, and of all of them.
    ("歌が上手です。年上の人です。果物の中で、りんごが一番好きです。", "naka_ue_shita"),
    ("何か食べます。何も食べません。どこかで見ました。", "question_words"),
    # To do something, at a time, and together.
    ("買い物に行きます。友達に会いに行きます。七時に行きます。一緒に行きます。", "ni_iku"),
    ("仕事の前に走ります。寝る前に読みます。", "tonari"),
    ("駅の前にあります。", "mae_ni"),
    # Because, after doing, and by.
    ("高いから買いません。食べてから行きます。五時までに来ます。", "kara_made"),
    # By oneself, without, isn't, and because.
    ("一人で行きます。牛乳抜きでお願いします。学生ではありません。雨なので行きません。", "de"),
    # Nothing, nobody, and even if.
    ("何も食べません。誰も来ません。食べてもいいです。", "mo"),
    # Only asking.
    ("水はありませんか。行かなければなりませんか。食べません。", "masenka"),
    ("大きいのが好きです。", "no_ga_suki"),
    # A verb's negative, words that end in ない, and the past.
    ("食べないです。つまらないです。危ないです。学生じゃないです。", "adjective_negative"),
    ("高くなかったです。", "adjective_negative"),
    ("駅が近いです。高い時は買いません。高いので買いません。", "adjective_noun"),
    ("駅を過ぎました。", "sugiru"),
    ("ねえ、行きましょう。", "ne"),
    ("行きましょう。", "deshou"),
    ("行きませんでした。食べたかったです。", "adjective_past"),
    ("高いですから。月曜日からです。", "te_kara"),
    # Once more, and a little more.
    ("もう一度言ってください。もう少しください。", "mou_mada"),
    # Looking, and "is like".
    ("映画を見ます。夢みたいです。", "te_miru"),
    # That person, evening, and the better one.
    ("あの方は先生です。夕方に行きます。こちらの方が安いです。", "kata"),
    ("このことは大切です。泳ぐことができます。", "ta_koto"),
    # Track 1.
    ("一番線の電車です。", "ichiban"),
    ("こちらのほうがいいです。", "hou_ga_ii"),
    ("行かなければ分かりません。行かないです。", "nakereba"),
    ("行かなくてもいいです。食べても分かりません。", "te_mo_ii"),
    ("月曜日からです。食べてから行きます。", "kara_node"),
    # "I hear", and "that's right".
    ("寒いそうです。雨だそうです。そうですね。", "sou"),
    ("こちらのほうを見てください。", "yori"),
    ("高い本です。食べる前に行きます。行くつもりです。食べる時です。", "relative"),
    ("雨が降ったため、行きません。そのため、行きません。", "tame_ni"),
    ("プレゼントをあげます。本をもらいました。", "te_ageru"),
    ("日本語ができます。", "koto_ga_dekiru"),
    # "Then", and a time on the clock.
    ("その時、来ました。七時に来ます。", "toki"),
    ("友達と行きます。", "to_omou"),
    # Said to anyone.
    ("ありがとうございます。おはようございます。", "keigo"),
    # "Must" isn't "if".
    ("行かなければなりません。", "conditional"),
]


@pytest.mark.parametrize(("text", "point", "matches"), CASES)
def test_a_point_is_found_where_it_is_used(text: str, point: str, matches: list[str]) -> None:
    assert found(text).get(point) == matches


@pytest.mark.parametrize(("text", "point"), LEFT_ALONE)
def test_a_word_with_another_job_is_left_alone(text: str, point: str) -> None:
    assert found(text).get(f"ja.{point}") is None


def test_every_finder_has_a_case() -> None:
    assert {point for _, point, _ in CASES} == set(grammar_japanese.FINDERS)
    assert set(grammar_japanese.FINDERS) == {p.id for p in points_for("ja")}


def test_a_plain_present_tense_text_uses_only_the_first_units_points() -> None:
    assert set(found("私は毎日本を読む。猫が好きだ。駅は遠い。")) == {"ja.wo", "ja.suki"}


def test_look_alikes_are_left_alone() -> None:
    # The past isn't the conditional, a request isn't ongoing, and ください alone isn't a request.
    assert "ja.past" not in found("雨が降ったら行かない。")
    assert "ja.te_iru" not in found("ちょっと待ってください。")
    assert "ja.te_kudasai" not in found("水をください。")
    # いる on its own is "to be", not ている.
    assert "ja.te_iru" not in found("猫がいる。")


def test_a_sentence_ends_at_its_last_word() -> None:
    # Not "the cat that reads" or "the far cat", and the は of the sentence before isn't です's.
    here = found("本を読む。猫は遠い！母は寝る？学生です。")
    assert "ja.relative" not in here and "ja.adjective_noun" not in here
    assert here["ja.desu"] == ["です"]
    assert found("本を読む猫が好き。")["ja.relative"] == ["読む猫"]


def test_probably_is_not_lets() -> None:
    # でしょう and だろう have the volitional form too, but mean "probably".
    assert "ja.volitional" not in found("明日は雨でしょう。")
    assert "ja.volitional" not in found("彼は学生だろう。")
    assert found("一緒に行きましょう。")["ja.volitional"] == ["行きましょう"]


def test_matches_line_up_with_the_readers_words() -> None:
    assert words("ご飯を食べている。", LEXICON) == ["ご飯", "を", "食べて", "いる"]
    found_in = find_in_lines(["ご飯|を|食べて|いる。"], LEXICON, ("ja.te_iru",))
    assert found_in == {"ja.te_iru": ["食べている"]}


def test_masu_and_the_past_read_as_known_until_the_owner_chooses() -> None:
    from franki_reader import store
    from franki_reader.exposure import unset_points

    conn = store.connect(":memory:")
    choices = store.load_grammar(conn)
    assert choices["ja.masu"] == "normal" and choices["ja.past"] == "normal"
    assert "ja.masu" not in unset_points(choices, "ja")
    assert "ja.te_iru" in unset_points(choices, "ja")
    store.set_grammar(conn, "ja.past", "practice")
    assert store.load_grammar(conn)["ja.past"] == "practice"
