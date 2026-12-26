"""Finders for Japanese's grammar points (grammar.py has the rest, grammar_points.json the points).
Added on 13 November 2026, with Japanese; the points its course teaches came on 25 December 2026.

A finder gets a line's words as the Japanese checker splits them (japanese.py): a verb comes with
what conjugates it (行きました, 食べさせられた, 待って), and a verb after て is a word of its own
(待って + ください). Each word is read again with Sudachi to see its morphemes, so a point is found
by what Sudachi says a morpheme is (the auxiliary ます, the conjugation form 意志推量形), never by
how the word happens to end. Points that Sudachi can't tell apart reliably are left out: the
potential and the passive share られる, and a plain negative is too common to practice.

A word is read again by itself, so a particle standing alone is known by how it's written (Sudachi
calls a lone が "but") and by the words around it: から is "from" after a noun, "after" after て and
"because" after the rest. Punctuation isn't among the words a finder gets, so a sentence's last word
says it is one (LastWord): a verb before a noun tells which one only within a sentence.
"""

import re
from collections.abc import Callable
from dataclasses import replace
from functools import lru_cache

from franki_reader.japanese import ONCE_NEGATIVE, Morpheme, morphemes

Span = tuple[int, int]
Finder = Callable[[list[str]], list[Span]]

_AUXILIARY, _PARTICLE, _VERB = "助動詞", "助詞", "動詞"
_ADJECTIVE, _NA_ADJECTIVE, _NOUN, _PRONOUN, _SUFFIX = "形容詞", "形状詞", "名詞", "代名詞", "接尾辞"
_NUMBER = "数詞"


def _words(text: str) -> frozenset[str]:
    return frozenset(text.split())


_NO_GOOD = _words("だめ 駄目 ダメ")


class LastWord(str):
    """A word a sentence ends with. Equal to the word written the same way."""

    __slots__ = ()


def with_ends(tokens: list[str], is_word: Callable[[str], bool]) -> list[str]:
    """A line's words without its punctuation, the one before a 。, ！ or ？ as a LastWord."""
    out: list[str] = []
    for t in tokens:
        if is_word(t):
            out.append(t)
        elif out and any(ch in "。！？!?…" for ch in t):
            out[-1] = LastWord(out[-1])
    return out


# Respectful and humble verbs, by dictionary form. くださる is left out: てください is its own point.
_KEIGO = {
    "いらっしゃる",
    "おっしゃる",
    "召し上がる",
    "なさる",
    "申す",
    "申し上げる",
    "参る",
    "いただく",
    "頂く",
    "伺う",
    "存じる",
    "ござる",
    "致す",
    "いたす",
    "拝見",
    "おる",
}


@lru_cache(maxsize=4096)
def _morphemes(word: str) -> tuple[Morpheme, ...]:
    ms = tuple(m for m in morphemes(word) if m.is_word)
    if len(ms) < 2 or word[: len(ms[0].surface)] + "ない" not in ONCE_NEGATIVE:
        return ms
    # つまらなかった is one describing word with た, not a verb, ない and た.
    whole = replace(
        ms[1],
        surface=ms[0].surface + ms[1].surface,
        dictionary=ms[0].surface + "ない",
        normalized=ms[0].surface + "ない",
        pos=_ADJECTIVE,
        pos2="一般",
    )
    return (whole, *ms[2:])


def _each(test: Callable[[Morpheme], bool]) -> Finder:
    """A point in one word: any morpheme of it passes `test`."""

    def find(ws: list[str]) -> list[Span]:
        return [(i, i + 1) for i, w in enumerate(ws) if any(test(m) for m in _morphemes(w))]

    return find


def _ends_in_te(word: str) -> bool:
    ms = _morphemes(word)
    return bool(ms) and ms[-1].pos == _PARTICLE and ms[-1].surface in ("て", "で")


def _after_te(*verbs: str) -> Callable[[list[str]], list[Span]]:
    """A verb after a word ending in て or で (食べて + いる): both words."""

    def find(ws: list[str]) -> list[Span]:
        out = []
        for i in range(len(ws) - 1):
            ms = _morphemes(ws[i + 1])
            if _ends_in_te(ws[i]) and ms and ms[0].dictionary in verbs:
                out.append((i, i + 2))
        return out

    return find


def _either(*finders: Finder) -> Finder:
    return lambda ws: sorted({span for f in finders for span in f(ws)})


def _auxiliary(*dictionary: str) -> Callable[[Morpheme], bool]:
    # By normalized form too: the past after 読ん is だ, which Sudachi normalizes to た (the copula
    # だ stays だ).
    return lambda m: (
        m.pos == _AUXILIARY and (m.dictionary in dictionary or m.normalized in dictionary)
    )


# ==== What a word is, for the finders that look at the words around it ====


def _word(ws: list[str], i: int) -> str:
    """The word at `i`, or nothing past either end."""
    return ws[i] if 0 <= i < len(ws) else ""


def _head(word: str) -> str:
    """The dictionary form of what the word starts with: 行く for 行きました."""
    ms = _morphemes(word)
    return ms[0].dictionary if ms else ""


def _is_noun(word: str) -> bool:
    # Sudachi has だめ, "no good", as a noun.
    ms = _morphemes(word)
    return bool(ms) and ms[-1].pos in (_NOUN, _PRONOUN, _SUFFIX) and word not in _NO_GOOD


def _is_adjective(word: str) -> bool:
    """高い or 静かな, whatever is on it. Sudachi has 元気 and its like as nouns that can be one."""
    ms = _morphemes(word)
    return bool(ms) and (
        ms[0].pos in (_ADJECTIVE, _NA_ADJECTIVE) or ms[0].pos3.endswith("形状詞可能")
    )


def _is_plain(word: str) -> bool:
    """A verb, a describing word or だ in a form that can come before a noun: 行く, 行った, 行かない,
    高い, 静かな. Never です or ます."""
    ms = _morphemes(word)
    return (
        bool(ms)
        and ms[-1].pos in (_VERB, _ADJECTIVE, _AUXILIARY)
        and ms[-1].form.startswith(("終止形", "連体形"))
        and not any(m.dictionary in ("です", "ます") for m in ms)
    )


def _is_dictionary_verb(word: str) -> bool:
    ms = _morphemes(word)
    return bool(ms) and ms[-1].pos == _VERB and _is_plain(word)


def _is_ta(word: str) -> bool:
    """A plain past, 行った or 飲んだ. A lone だ is the copula."""
    ms = _morphemes(word)
    return len(ms) > 1 and _auxiliary("た")(ms[-1]) and _is_plain(word)


def _is_nai(word: str) -> bool:
    """A verb's plain negative: 行かない."""
    ms = _morphemes(word)
    return len(ms) > 1 and ms[0].pos == _VERB and ms[-1].dictionary == "ない" and _is_plain(word)


def _is_polite(word: str) -> bool:
    """Has です or ます, whichever form: 寒いです, 行きません, 行きませんでした."""
    return any(m.pos == _AUXILIARY and m.dictionary in ("です", "ます") for m in _morphemes(word))


def _is_time(word: str) -> bool:
    """月曜日, 朝, 三日: a noun Sudachi says can stand as an adverb, or one that counts."""
    ms = _morphemes(word)
    return bool(ms) and (ms[0].pos2 == _NUMBER or ms[-1].pos3 in ("副詞可能", "助数詞可能"))


def _is_adjective_stem(word: str) -> bool:
    """高 or 大き, an い adjective without its い, or a な adjective as it is."""
    with_i = _morphemes(word + "い") if word else ()
    return (len(with_i) == 1 and with_i[0].pos == _ADJECTIVE) or (
        _is_adjective(word) and len(_morphemes(word)) == 1 and _morphemes(word)[0].pos != _ADJECTIVE
    )


def _at(test: Callable[[list[str], int], int | None]) -> Finder:
    """A point found from where it starts: `test` gives where one starting at a word ends, if any."""

    def find(ws: list[str]) -> list[Span]:
        return [(i, end) for i in range(len(ws)) if (end := test(ws, i)) is not None]

    return find


# ==== Particles ====


def _desu(ws: list[str]) -> list[Span]:
    """です after a noun, and the は before it. Not そうです, 行くつもりです, 元気です, or the です that
    is part of 高いです."""
    out: list[Span] = []
    for i, w in enumerate(ws):
        before = _word(ws, i - 1)
        structure = before in ("つもり", "はず", "よう") or _is_adjective(before)
        if w == "です" and _is_noun(before) and not structure:
            start = next((j + 1 for j in range(i - 1, -1, -1) if isinstance(ws[j], LastWord)), 0)
            topic = next((j for j in range(i - 1, start, -1) if ws[j] == "は"), None)
            out += ([(topic, topic + 1)] if topic is not None else []) + [(i, i + 1)]
    return sorted(set(out))


def _ka(ws: list[str], i: int) -> int | None:
    # Not 誰か, "someone", or かどうか, "whether".
    return i + 1 if ws[i] == "か" and _is_polite(_word(ws, i - 1)) else None


# Nouns that の joins to the one before as a place, a time or a reason, each a point of its own.
_JOINED_BY_NO = _words("中 上 下 隣 となり 前 まえ 後ろ うしろ ほう 方 時 とき ため 仕方")


def _no(ws: list[str], i: int) -> int | None:
    after = _word(ws, i + 1)
    if ws[i] != "の" or not _is_noun(_word(ws, i - 1)) or after in _JOINED_BY_NO:
        return None
    return i + 1 if after == "です" or _is_noun(after) else None


def _with_ga(ws: list[str], i: int) -> int:
    """Where a span ending in the word at `i` starts: at the が before it, if there is one."""
    return i - 1 if _word(ws, i - 1) == "が" else i


def _imasu(ws: list[str]) -> list[Span]:
    """いる, not after て (待っています), and not 要る, "to need"."""
    out = []
    for i, w in enumerate(ws):
        ms = _morphemes(w)
        is_iru = bool(ms) and ms[0].dictionary in ("いる", "居る") and "一段" in ms[0].kind
        if is_iru and not _ends_in_te(_word(ws, i - 1)):
            out.append((_with_ga(ws, i), i + 1))
    return out


_PEOPLE = _words(
    "友達 家族 両親 父 母 兄 姉 弟 妹 夫 妻 主人 子供 息子 娘 祖父 祖母 彼 彼女 彼氏 先生 同僚 上司 "
    "人 誰 私 僕 俺 あなた みんな 皆 さん ちゃん くん 君 お父さん お母さん お兄さん お姉さん"
)
# と before these is what is said, thought or become.
_QUOTING = _words("言う いう 申す 思う 考える 呼ぶ 書く 聞く 答える なる する")


def _to(ws: list[str], i: int) -> int | None:
    """と after who it is done with. 犬と猫 is "and", and 高いと思います what someone thinks."""
    before, after = _word(ws, i - 1), _word(ws, i + 1)
    if ws[i] != "と" or not _is_noun(before):
        return None
    if after == "一緒":
        return i + 1
    ms = _morphemes(after)
    if ms and ms[0].pos == _VERB:
        return i + 1 if _head(after) not in _QUOTING else None
    return i + 1 if before in _PEOPLE and _is_noun(after) and after not in _PEOPLE else None


# What を before them is: the way or the place left, with nothing done to it.
_MOVING = _words("歩く 走る 渡る 曲がる 通る 出る 降りる 散歩 飛ぶ 登る 過ぎる 離れる")


def _wo(ws: list[str], i: int) -> int | None:
    return i + 1 if ws[i] == "を" and _head(_word(ws, i + 1)) not in _MOVING else None


def _kono(ws: list[str], i: int) -> int | None:
    # その時, "then", and そのため, "so", are words of their own, and あの、すみません is "um".
    after = _word(ws, i + 1)
    named = _is_noun(after) and after not in ("時", "とき", "ため", "後", "間", "まま")
    return i + 1 if ws[i] in ("この", "その", "あの") and named else None


_COUNTED = re.compile(
    r"^(?:[一二三四五六七八九1-9１-９]つ|ひとつ|ふたつ|みっつ|よっつ|いつつ|むっつ|ななつ|やっつ|ここのつ)$"
)


def _counters(ws: list[str], i: int) -> int | None:
    return i + 1 if _COUNTED.match(ws[i]) else None


def _arimasu(ws: list[str]) -> list[Span]:
    """ある for a thing that is there, and お金がない. Not ではありません or 高くありません, "isn't",
    not 書いてある, and not ことがあります, "have done"."""
    out = []
    for i, w in enumerate(ws):
        head, before = _head(w), _word(ws, i - 1)
        done = _word(ws, i - 2) in ("こと", "事")
        if head == "ない" and before == "が" and not done:
            out.append((i - 1, i + 1))
        if head not in ("ある", "有る") or _ends_in_te(before) or done:
            continue
        ms = _morphemes(before)
        earlier = _morphemes(_word(ws, i - 2))
        is_not = bool(ms) and ms[0].pos in (_ADJECTIVE, _NA_ADJECTIVE)
        is_not = is_not or (before == "は" and bool(earlier) and earlier[-1].surface == "で")
        if not is_not:
            out.append((_with_ga(ws, i), i + 1))
    return out


def _place_word(*nouns: str) -> Callable[[list[str], int], int | None]:
    """の and one of `nouns` after a noun: 箱の中. 上手 and 年下 are words of their own."""

    def test(ws: list[str], i: int) -> int | None:
        here = ws[i] == "の" and _is_noun(_word(ws, i - 1)) and _word(ws, i + 1) in nouns
        return i + 2 if here else None

    return test


_IN_ON_UNDER = _place_word("中", "上", "下", "なか", "うえ", "した")


def _naka_ue_shita(ws: list[str], i: int) -> int | None:
    end = _IN_ON_UNDER(ws, i)
    # 果物の中で、りんごが一番: out of a group.
    group = end is not None and _word(ws, end) == "で" and "一番" in ws[end:]
    return None if group else end


def _before_event(ws: list[str], i: int) -> bool:
    """Whether the 前 at `i` is a time: after a verb (寝る前), 三日 or what is done (仕事の前)."""
    before = _word(ws, i - 1)
    if before != "の":
        return _is_dictionary_verb(before) or _is_time(before)
    event = _word(ws, i - 2)
    ms = _morphemes(event)
    return bool(ms) and ("サ変" in ms[-1].pos3 or _is_time(event))


_NEXT_TO = _place_word("隣", "となり", "前", "まえ", "後ろ", "うしろ")


def _tonari(ws: list[str], i: int) -> int | None:
    end = _NEXT_TO(ws, i)
    time = _word(ws, i + 1) in ("前", "まえ") and _before_event(ws, i + 1)
    return None if time else end


def _mae_ni(ws: list[str], i: int) -> int | None:
    here = ws[i] in ("前", "まえ") and _word(ws, i + 1) == "に" and _before_event(ws, i)
    return i + 2 if here else None


def _question_words(ws: list[str], i: int) -> int | None:
    # 何か is "something" and 何も "nothing".
    asks = ws[i] in ("何", "なに", "なん", "いつ", "どこ")
    return i + 1 if asks and _word(ws, i + 1) not in ("か", "も", "でも") else None


# Going to do something, or together, and not to a place: 買い物に行きます, 一緒に行きます.
_NOT_A_PLACE = _words("買い物 散歩 旅行 食事 仕事 釣り 遊び 迎え 見舞い 一緒 本当 先 最初 最後")


def _ni_iku(ws: list[str], i: int) -> int | None:
    """に or へ after a place, and 行く, 来る or 帰る, with how one goes between them at most."""
    before = _word(ws, i - 1)
    if ws[i] not in ("に", "へ") or not _is_noun(before) or _is_time(before):
        return None
    if before in _NOT_A_PLACE:
        return None
    for j in range(i + 1, min(i + 4, len(ws))):
        if _head(ws[j]) in ("行く", "いく", "来る", "くる", "帰る"):
            return j + 1
        if ws[j] in ("に", "を", "が", "は"):
            return None
    return None


def _kara_made(ws: list[str], i: int) -> int | None:
    # までに is "by".
    until = ws[i] == "まで" and _word(ws, i + 1) != "に"
    return i + 1 if i > 0 and (until or (ws[i] == "から" and _is_noun(ws[i - 1]))) else None


# 一人で and 自分で say how someone does it, 後で when, and 牛乳抜きで what is left out.
_NOT_A_MEANS = _words("抜き 一人 二人 自分 全部 後 あと みんな 皆 それ ところ 中")


def _de(ws: list[str], i: int) -> int | None:
    before = _word(ws, i - 1)
    if ws[i] != "で" or not _is_noun(before) or before in _NOT_A_MEANS:
        return None
    negative = _word(ws, i + 1) == "は" and _head(_word(ws, i + 2)) in ("ある", "ない")
    return None if negative else i + 1


_ASKING = _words("何 なに 誰 だれ どこ どれ いつ どちら")


def _mo(ws: list[str], i: int) -> int | None:
    """も after a noun, or after its に or で. Not 何も, "nothing", or 一人も, "not one"."""
    if ws[i] != "も":
        return None
    noun = _word(ws, i - 2 if _word(ws, i - 1) in ("に", "で", "と", "から") else i - 1)
    ms = _morphemes(noun)
    counted = bool(ms) and ms[0].pos2 == _NUMBER
    return i + 1 if _is_noun(noun) and noun not in _ASKING and not counted else None


def _ne(ws: list[str], i: int) -> int | None:
    before = _word(ws, i - 1)
    ends = _is_polite(before) or _is_plain(before) or before == "よ"
    return i + 1 if ws[i] in ("ね", "ねえ") and ends else None


def _kara_node(ws: list[str], i: int) -> int | None:
    before = _word(ws, i - 1)
    if not (_is_polite(before) or _is_plain(before)):
        return None
    if ws[i] == "から":
        return i + 1
    return i + 2 if ws[i] == "の" and _word(ws, i + 1) == "で" else None


# ==== Describing words ====


def _suki(ws: list[str]) -> list[Span]:
    """好き at the end of what it says. Not 好きな店 or 泳ぐのが好き, each its own point."""
    out = []
    for i, w in enumerate(ws):
        ms = _morphemes(w)
        if ms and ms[0].dictionary in ("好き", "大好き") and not ms[-1].form.startswith("連体形"):
            start = _with_ga(ws, i)
            doing = start < i and _word(ws, start - 1) == "の" and _is_plain(_word(ws, start - 2))
            out += [] if doing else [(start, i + 1)]
    return out


_LIKED = _words("好き 大好き 嫌い 大嫌い 上手 下手 得意 苦手")


def _no_ga_suki(ws: list[str], i: int) -> int | None:
    doing = ws[i] == "の" and _is_dictionary_verb(_word(ws, i - 1))
    liked = _word(ws, i + 1) in ("が", "は") and _head(_word(ws, i + 2)) in _LIKED
    return i + 3 if doing and liked else None


def _adjective_negative(ws: list[str], i: int) -> int | None:
    """高くない, 静かじゃない, 高くありません. つまらない and 少ない end in ない and aren't it."""
    if not _is_adjective(ws[i]):
        return None
    ms = _morphemes(ws[i])
    if any(m.dictionary == "ない" for m in ms[1:]):
        return None if any(_auxiliary("た")(m) for m in ms) else i + 1
    if _is_noun(ws[i]):
        # 元気 and 必要 are nouns to the checker, so what follows is a word of its own.
        after = _word(ws, i + 1)
        if after.startswith("じゃない"):
            return i + 2
        if after != "で" or _word(ws, i + 2) != "は":
            return None
        return i + 4 if _head(_word(ws, i + 3)) in ("ある", "ない") else None
    j = i + 2 if _word(ws, i + 1) == "は" and ms[-1].surface == "で" else i + 1
    isnt = ms[-1].form.startswith("連用形") and _head(_word(ws, j)) in ("ある", "ない")
    return j + 1 if isnt and not _word(ws, j).endswith("た") else None


# Nouns that make a point of the words before them, and name nothing: 高い時, 行くつもり.
_GRAMMAR_NOUNS = _words(
    "こと 事 もの 時 とき ため つもり ほう 方 前 まえ 後 あと よう はず ところ まま 間 わけ 必要 予定 "
    "うち 度 通り たび 途中 ほど くらい 場合"
)


def _names_something(word: str) -> bool:
    return _is_noun(word) and word not in _GRAMMAR_NOUNS


def _adjective_noun(ws: list[str], i: int) -> int | None:
    """高い店, 静かな店 and 大きいのは, "the big one is". 忙しいので is "because"."""
    ms = _morphemes(ws[i])
    if not _is_adjective(ws[i]) or isinstance(ws[i], LastWord) or _word(ws, i - 1) == "が":
        return None
    if _is_noun(ws[i]):
        # 元気な人: な is a word of its own after one that is a noun too.
        return i + 3 if _word(ws, i + 1) == "な" and _names_something(_word(ws, i + 2)) else None
    if not _is_plain(ws[i]):
        return None
    if len(ms) > 1 and ms[-1].surface != "な":
        return None
    after = _word(ws, i + 1)
    one = after == "の" and _word(ws, i + 2) in ("は", "を", "が", "も")
    return i + 2 if one or _names_something(after) else None


def _sugiru(ws: list[str], i: int) -> int | None:
    """高すぎます, 静かすぎます, 食べすぎました. 駅を過ぎました is "went past"."""
    head, went_past = _head(ws[i]), ("すぎる", "過ぎる")
    if (head.endswith(went_past) and head not in went_past) or any(
        m.dictionary in went_past for m in _morphemes(ws[i])[1:]
    ):
        return i + 1
    joined = _head(_word(ws, i + 1)) in went_past
    return i + 2 if joined and _is_adjective_stem(ws[i]) else None


def _adjective_past(ws: list[str], i: int) -> int | None:
    """暑かったです, 静かでした, 学生でした. 食べたかった and 行きませんでした are a verb's."""
    ms = _morphemes(ws[i])
    if not any(_auxiliary("た")(m) and m.surface == "た" for m in ms):
        return None
    was = ms[0].dictionary in ("です", "だ") and _is_noun(_word(ws, i - 1))
    return i + 1 if was or _is_adjective(ws[i]) else None


def _sou(ws: list[str], i: int) -> int | None:
    """嬉しそう, 大変そうです, 雨が降りそうです: joined to what looks so. 寒いそうです is "I hear",
    and そうです "that's right"."""
    if i == 0 or not ws[i].startswith("そう"):
        return None
    before = ws[i - 1]
    looks = _is_adjective_stem(before) or before in ("よさ", "良さ", "なさ")
    ms = _morphemes(ws[i])
    return i + 1 if looks or (len(ms) > 1 and ms[0].surface == "そう") else None


def _ichiban(ws: list[str], i: int) -> int | None:
    # Before a describing word. 一番線 is Track 1.
    return i + 1 if ws[i] in ("一番", "いちばん") and _is_adjective(_word(ws, i + 1)) else None


def _yori(ws: list[str], i: int) -> int | None:
    """より after what something is compared with, and the のほうが of the one that is more."""
    before = _word(ws, i - 1)
    if ws[i] == "より" and (_is_noun(before) or _is_ta(before)):
        return i + 1
    side = ws[i] == "の" and _word(ws, i + 1) in ("ほう", "方") and _word(ws, i + 2) == "が"
    return i + 3 if side and _is_noun(before) else None


# ==== Verbs with what comes after them ====

_GOOD = ("いい", "良い", "よい", "大丈夫", "構う", "かまう")
_WONT_DO = _NO_GOOD | _words("いける なる")


def _masenka(ws: list[str], i: int) -> int | None:
    """食べませんか. ありませんか and 分かりませんか only ask."""
    ms = _morphemes(ws[i])
    asks = _word(ws, i + 1) == "か" and len(ms) > 2 and ms[-1].surface == "ん"
    invites = asks and ms[-2].dictionary == "ます" and ms[0].pos == _VERB
    # 行かなければなりませんか and 食べてはいけませんか ask what one must do.
    only_asks = _head(ws[i]) in _WONT_DO | _words("ある いる 分かる できる")
    return i + 2 if invites and not only_asks else None


def _te_kara(ws: list[str], i: int) -> int | None:
    return i + 2 if _ends_in_te(ws[i]) and _word(ws, i + 1) == "から" else None


def _mou_mada(ws: list[str], i: int) -> int | None:
    if ws[i] == "まだ":
        return i + 1
    # もう一度 and もう少し are "more".
    after = _word(ws, i + 1)
    ms = _morphemes(after)
    more = bool(ms) and (
        ms[0].pos2 == _NUMBER or after.startswith(("一", "少し", "すこし", "ちょっと"))
    )
    return i + 1 if ws[i] == "もう" and ms and not more else None


def _te_then(*starts: str) -> Callable[[list[str], int], int | None]:
    """A word starting one of these ways after て, for one Sudachi misreads by itself: みたいです is
    "is like" to it, and きたい "expectation"."""

    def test(ws: list[str], i: int) -> int | None:
        return i + 2 if _ends_in_te(ws[i]) and _word(ws, i + 1).startswith(starts) else None

    return test


_WANT_TO_TRY = _te_then("みたい", "みたく", "みたか")


def _kata(ws: list[str], i: int) -> int | None:
    """作り方: what is before 方 is a verb's ます stem. 夕方 and 味方 aren't, and 運転の仕方 is."""
    w = ws[i]
    if w == "仕方":
        return i + 1 if _word(ws, i - 1) == "の" else None
    stem = _morphemes(w[:-1] + "ます") if len(w) > 1 and w.endswith("方") else ()
    return i + 1 if len(stem) == 2 and stem[0].pos == _VERB else None


def _koto(ws: list[str], i: int, verbs: tuple[str, ...]) -> int | None:
    """Where こと and one of `verbs` after the word at `i` end: ことがあります."""
    said = _word(ws, i + 1) in ("こと", "事") and _word(ws, i + 2) in ("が", "は", "も")
    return i + 4 if said and _head(_word(ws, i + 3)) in verbs else None


def _ta_koto(ws: list[str], i: int) -> int | None:
    return _koto(ws, i, ("ある", "有る", "ない")) if _is_ta(ws[i]) else None


def _koto_ga_dekiru(ws: list[str], i: int) -> int | None:
    return _koto(ws, i, ("できる", "出来る")) if _is_dictionary_verb(ws[i]) else None


def _keigo(ws: list[str], i: int) -> int | None:
    if not any(m.dictionary in _KEIGO for m in _morphemes(ws[i])):
        return None
    # ありがとうございます and おはようございます are said to anyone.
    greeting = _head(ws[i]) == "ござる" and _word(ws, i - 1).endswith(("とう", "よう"))
    return None if greeting else i + 1


def _hou_ga_ii(ws: list[str], i: int) -> int | None:
    # こちらのほうがいいです compares.
    advice = _word(ws, i + 1) in ("ほう", "方") and _word(ws, i + 2) == "が"
    good = _head(_word(ws, i + 3)) in ("いい", "良い", "よい")
    return i + 4 if advice and good and (_is_ta(ws[i]) or _is_nai(ws[i])) else None


def _nakereba(ws: list[str], i: int) -> int | None:
    """行かなければなりません, 行かなくてもいいです, 行かないといけません, 行かなきゃ. Not 行かなければ
    分かりません, which is only "if"."""
    w, after, then = ws[i], _word(ws, i + 1), _head(_word(ws, i + 2))
    if not any(m.dictionary == "ない" for m in _morphemes(w)[1:]):
        return None
    if w.endswith(("なきゃ", "なくちゃ")):
        return i + 1
    if w.endswith("なければ"):
        return i + 2 if _head(after) in _WONT_DO else None
    if w.endswith("なくて"):
        fine = after == "も" and then in _GOOD
        return i + 3 if fine or (after == "は" and then in _WONT_DO) else None
    return i + 3 if w.endswith("ない") and after == "と" and then in _WONT_DO else None


def _conditional(ws: list[str], i: int) -> int | None:
    """行ったら, 雨だったら, 行けば. The ば of 行かなければなりません, "must", isn't "if"."""
    if _nakereba(ws, i) is not None:
        return None
    ms = _morphemes(ws[i])
    tara = any(_auxiliary("た")(m) and m.surface in ("たら", "だら") for m in ms)
    ba = any(m.pos == _PARTICLE and m.pos2 == "接続助詞" and m.surface == "ば" for m in ms)
    return i + 1 if tara or ba else None


def _te_mo_ii(ws: list[str], i: int) -> int | None:
    w, after, then = ws[i], _word(ws, i + 1), _head(_word(ws, i + 2))
    ms = _morphemes(w)
    if any(m.dictionary == "ない" for m in ms):
        return None
    allowed = after == "も" and then in _GOOD
    if _ends_in_te(w) and (allowed or (after == "は" and then in _WONT_DO)):
        return i + 3
    # 食べちゃだめ, 泳いじゃいけません.
    short = w.endswith(("ちゃ", "じゃ")) and bool(ms) and ms[0].pos == _VERB
    return i + 2 if short and _head(after) in _WONT_DO else None


def _relative(ws: list[str], i: int) -> int | None:
    """昨日買った本, 私が好きな店, 大きくない家: a verb, or a describing word with its own が, before
    the noun it tells apart."""
    if isinstance(ws[i], LastWord) or not _is_plain(ws[i]):
        return None
    if not _names_something(_word(ws, i + 1)):
        return None
    ms = _morphemes(ws[i])
    describes = _is_adjective(ws[i]) and (_word(ws, i - 1) == "が" or ms[-1].dictionary == "ない")
    return i + 2 if ms[0].pos == _VERB or describes else None


def _tsumori(ws: list[str], i: int) -> int | None:
    meant = _is_dictionary_verb(ws[i]) or _is_nai(ws[i])
    return i + 2 if meant and _word(ws, i + 1) == "つもり" else None


def _to_omou(ws: list[str], i: int) -> int | None:
    return i + 2 if ws[i] == "と" and i > 0 and _head(_word(ws, i + 1)) == "思う" else None


def _tame_ni(ws: list[str], i: int) -> int | None:
    """旅行するために, 家族のために. After た it is "because"."""
    before = _word(ws, i - 1)
    goal = _is_dictionary_verb(before) or (before == "の" and _is_noun(_word(ws, i - 2)))
    here = ws[i] in ("ため", "為") and _word(ws, i + 1) == "に"
    return i + 2 if goal and here else None


def _toki(ws: list[str], i: int) -> int | None:
    # 七時 is a time on the clock, and その時 "then".
    before = _word(ws, i - 1)
    when = _is_plain(before) or (before == "の" and _is_noun(_word(ws, i - 2)))
    return i + 1 if ws[i] in ("時", "とき") and when else None


FINDERS: dict[str, Finder] = {
    "ja.masu": _each(_auxiliary("ます")),
    # た, not たら, which is the conditional.
    "ja.past": _each(lambda m: _auxiliary("た")(m) and m.surface in ("た", "だ")),
    # 食べている and 食べてる, 住んでいます.
    "ja.te_iru": _either(_after_te("いる", "居る"), _each(_auxiliary("てる", "でる"))),
    "ja.tai": _either(
        _each(_auxiliary("たい")), _at(_WANT_TO_TRY), _at(_te_then("きたい", "きたく", "きたか"))
    ),
    "ja.te_kudasai": _after_te("くださる", "下さる"),
    # 会おう, 食べよう, 行きましょう. Not でしょう or だろう, "probably": です and だ have the form too.
    "ja.volitional": _each(
        lambda m: (
            m.pos in (_VERB, _AUXILIARY)
            and m.form.startswith("意志推量形")
            and m.dictionary not in ("です", "だ")
        )
    ),
    "ja.conditional": _at(_conditional),
    "ja.causative": _each(lambda m: m.dictionary == "させる" or _auxiliary("せる", "させる")(m)),
    # 忘れてしまった, 忘れちゃった, 読んじゃった.
    "ja.te_shimau": _either(
        _after_te("しまう", "仕舞う"), _each(_auxiliary("ちゃう", "じゃう", "ちまう", "じまう"))
    ),
    "ja.keigo": _at(_keigo),
    "ja.desu": _desu,
    "ja.ka": _at(_ka),
    "ja.no": _at(_no),
    "ja.imasu": _imasu,
    "ja.to": _at(_to),
    "ja.wo": _at(_wo),
    "ja.suki": _suki,
    "ja.kono": _at(_kono),
    "ja.counters": _at(_counters),
    "ja.arimasu": _arimasu,
    "ja.naka_ue_shita": _at(_naka_ue_shita),
    "ja.question_words": _at(_question_words),
    "ja.ni_iku": _at(_ni_iku),
    "ja.tonari": _at(_tonari),
    "ja.kara_made": _at(_kara_made),
    "ja.de": _at(_de),
    "ja.mo": _at(_mo),
    "ja.masenka": _at(_masenka),
    "ja.no_ga_suki": _at(_no_ga_suki),
    "ja.adjective_negative": _at(_adjective_negative),
    "ja.adjective_noun": _at(_adjective_noun),
    "ja.sugiru": _at(_sugiru),
    "ja.ne": _at(_ne),
    # でしょう and だろう, which the volitional leaves out.
    "ja.deshou": _each(
        lambda m: m.form.startswith("意志推量形") and m.dictionary in ("です", "だ")
    ),
    "ja.adjective_past": _at(_adjective_past),
    "ja.te_kara": _at(_te_kara),
    "ja.mae_ni": _at(_mae_ni),
    "ja.mou_mada": _at(_mou_mada),
    "ja.te_miru": _either(_after_te("みる"), _at(_WANT_TO_TRY)),
    "ja.kata": _at(_kata),
    "ja.ta_koto": _at(_ta_koto),
    "ja.ichiban": _at(_ichiban),
    "ja.hou_ga_ii": _at(_hou_ga_ii),
    "ja.nakereba": _at(_nakereba),
    "ja.te_mo_ii": _at(_te_mo_ii),
    "ja.kara_node": _at(_kara_node),
    "ja.sou": _at(_sou),
    "ja.yori": _at(_yori),
    "ja.relative": _at(_relative),
    "ja.tsumori": _at(_tsumori),
    "ja.to_omou": _at(_to_omou),
    "ja.tame_ni": _at(_tame_ni),
    # The verbs for giving and getting a present, after て: 待ってもらえますか.
    "ja.te_ageru": _after_te("あげる", "上げる", "くれる", "もらう", "もらえる", "貰う"),
    "ja.koto_ga_dekiru": _at(_koto_ga_dekiru),
    "ja.toki": _at(_toki),
}
