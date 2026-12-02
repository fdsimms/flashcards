from franki_reader.frequency import (
    EntryPlace,
    compound_parts,
    entry_place,
    has_frequency_list,
    rank_of,
)
from franki_reader.languages import LANGUAGES
from franki_reader.lexicon import lexicon_from
from franki_reader.spaced import common_lemmas


def test_a_spanish_form_is_ranked_by_its_dictionary_form() -> None:
    lexicon = lexicon_from([], "es")
    assert rank_of("hablé", lexicon) == rank_of("hablar", lexicon)
    assert rank_of("el", lexicon) == 1
    assert rank_of("casa", lexicon) == common_lemmas("es").index("casa") + 1


def test_a_word_past_the_end_of_the_list_has_no_rank() -> None:
    assert rank_of("ornitorrinco", lexicon_from([], "es")) is None


def test_punctuation_and_phrases_have_no_rank() -> None:
    lexicon = lexicon_from([], "es")
    assert rank_of("¿", lexicon) is None
    assert rank_of("mantener a raya", lexicon) is None


def test_thai_is_ranked_by_the_word_and_still_counts_only_its_deck_as_known() -> None:
    lexicon = lexicon_from([], "th")
    assert rank_of("ที่", lexicon) == 1
    assert 1 < (rank_of("กิน", lexicon) or 0) < 1000
    # Spoken Thai counts as much as written: the polite particles and a loan word said every day.
    assert (rank_of("ครับ", lexicon) or 10**6) < 100
    assert (rank_of("โอเค", lexicon) or 10**6) < 500
    assert (rank_of("ป่ะ", lexicon) or 10**6) < 10000
    assert rank_of("ๆ", lexicon) is None
    assert rank_of("เชียร์ลีดเดอร์", lexicon) is None
    assert lexicon.status("กิน") == "unknown"  # ranked, but not known without the deck
    assert not LANGUAGES["th"].counts_common


def test_japanese_is_ranked_by_the_dictionary_form() -> None:
    lexicon = lexicon_from([], "ja")
    assert rank_of("行きました", lexicon) == rank_of("行く", lexicon)
    assert rank_of("行く", lexicon) is not None


def test_an_entry_is_ranked_without_its_article_or_gender_word() -> None:
    pl = lexicon_from([], "pl")
    assert entry_place("ten mężczyzna", pl) == entry_place("mężczyzna", pl)
    assert entry_place("ten mężczyzna", pl).rank is not None
    # The plural marker of a person (ci ludzie) goes too, as te does for the rest (te drzwi).
    assert entry_place("ci rodzice", pl) == entry_place("rodzice", pl)
    assert entry_place("ci rodzice", pl).rank is not None
    assert entry_place("te drzwi", pl) == entry_place("drzwi", pl)
    es = lexicon_from([], "es")
    assert entry_place("la casa", es) == EntryPlace(common_lemmas("es").index("casa") + 1)
    # A reflexive marker goes too (bać się), and the better of two alternatives is the place.
    assert entry_place("bać się", pl) == entry_place("bać", pl)
    de = lexicon_from([], "de")
    assert entry_place("der/die Kollege", de).rank == entry_place("Kollege", de).rank


def test_an_entry_of_several_words_is_a_phrase_and_a_single_word_never_is() -> None:
    assert entry_place("mantener a raya", lexicon_from([], "es")) == EntryPlace(None, phrase=True)
    assert entry_place("dzień dobry", lexicon_from([], "pl")) == EntryPlace(None, phrase=True)
    assert entry_place("ornitorrinco", lexicon_from([], "es")) == EntryPlace(None, phrase=False)


def test_a_thai_entry_the_dictionary_cuts_into_words_is_a_phrase() -> None:
    th = lexicon_from([], "th")
    assert entry_place("ยินดีที่ได้รู้จัก", th) == EntryPlace(None, phrase=True)
    assert entry_place("ที่", th) == EntryPlace(1)


def test_thai_words_written_with_a_leading_vowel_and_one_letter_are_on_the_list() -> None:
    # ไป and ใน were dropped as broken words when the list was built.
    th = lexicon_from([], "th")
    assert (rank_of("ไป", th) or 10**6) < 100
    assert (rank_of("ใน", th) or 10**6) < 100


def test_a_japanese_phrase_is_a_phrase_and_never_ranked_as_one_of_its_words() -> None:
    # 気を失う ranked as 気 (#87) before, so it was tiered and ordered as a very common word.
    ja = lexicon_from([], "ja")
    for phrase in ("約束を破る", "気を失う", "暗くなる"):
        assert entry_place(phrase, ja) == EntryPlace(None, phrase=True)
        assert rank_of(phrase, ja) is None
    assert rank_of("約束を破った", ja) is None


def test_a_japanese_compound_of_nouns_is_tiered_as_a_word_not_a_phrase() -> None:
    # 一月 was a phrase (Sudachi splits 一 from 月), so every month went to the first tier.
    ja = lexicon_from([], "ja")
    for compound in ("一月", "十一月", "百円", "一日中"):
        assert not entry_place(compound, ja).phrase, compound
    # Only a tiering ask changes that: the reader's word popup still ranks nothing for it.
    assert rank_of("一月", ja) is None
    # A word the list has is ranked once it is one word.
    assert entry_place("月曜日", ja).rank == rank_of("月曜日", ja)


def test_a_japanese_word_with_its_endings_or_affixes_is_still_a_word() -> None:
    ja = lexicon_from([], "ja")
    assert entry_place("経験する", ja).rank == rank_of("経験", ja)
    for word in ("経験する", "静かな", "学生たち", "見せびらかす", "お茶"):
        assert not entry_place(word, ja).phrase, word


def test_toki_pona_has_no_frequency_list_so_its_words_carry_no_rank() -> None:
    from franki_reader.reader import render_parts  # noqa: F401  (the dict is built beside it)
    from franki_reader.spaced import SpacedLexicon

    assert not has_frequency_list(SpacedLexicon("tok", ["toki"]))
    assert has_frequency_list(lexicon_from([], "es"))
    assert has_frequency_list(lexicon_from([], "th"))


def test_a_compound_rarer_than_its_parts_lists_them_as_written_in_it() -> None:
    def words(word: str, code: str) -> list[str] | None:
        parts = compound_parts(word, code)
        return [p.word for p in parts] if parts else None

    assert words("Haustür", "de") == ["haus", "tür"]
    # A linking letter is left out; a part that lost an ending alone is kept as written (Schule, wohnen).
    assert words("Arbeitsplatz", "de") == ["arbeit", "platz"]
    assert words("Schulbuch", "de") == ["schul", "buch"]
    assert words("Wohnzimmer", "de") == ["wohn", "zimmer"]
    assert words("Haustürschlüssel", "de") == ["haus", "tür", "schlüssel"]
    assert words("soverom", "nb") == ["sove", "rom"]
    assert words("arbeidsplass", "nb") == ["arbeid", "plass"]
    # Ranked by what each part stands for, not the verb the list files some nouns under.
    parts = compound_parts("Handschuhe", "de")
    assert parts and parts[0].rank < parts[1].rank and parts[1].word == "schuhe"


def test_a_word_is_no_compound_when_it_is_common_a_prefix_or_not_split_into_listed_words() -> None:
    # As common as a part: worth a note of its own whatever it's made of (and Freundin isn't freu + din).
    assert compound_parts("Freundin", "de") is None
    assert compound_parts("Krankenhaus", "de") is None
    # A prefix or particle is no part.
    assert compound_parts("verstehen", "de") is None
    assert compound_parts("Unterricht", "de") is None
    assert compound_parts("forstå", "nb") is None
    # Other languages, phrases and short words.
    assert compound_parts("rompecabezas", "es") is None
    assert compound_parts("Haus Tür", "de") is None
    assert compound_parts("Haus", "de") is None
