"""How the IPA Claude writes for each language should look (ai_ipa.py), in the words of its request.

A leaf module because the store reads it too: what Claude wrote is kept per word, so a word is asked
about once, and when a language's style here changes the words kept under the old one are asked again
(store.connect). Edit a style and that happens by itself; there is nothing else to update.
"""

# What each language's IPA looks like, as its Wiktionary entries write it.
STYLE = {
    "ru": "in square brackets, with stress marked (ˈ) and vowels reduced as spoken, like [ˈdomʲɪ]",
    "pl": "in slashes, with syllable dots, like /ˈkɔ.ʂu.la/",
    "de": "standard German, in slashes, like /ˈʁuːm/",
    "es": (
        "Castilian Spanish, as Wiktionary writes it (c before e or i, and z, are /θ/), in slashes, with "
        "the stress mark ˈ right before the stressed syllable's first consonant, so the consonant "
        "follows it: /kaɾeˈnaxe/ and /konfoɾˈmaɾse/, never /kaɾenˈaxe/ or /konfoɾmˈaɾse/, like /toɾˈniʝo/"
    ),
    "fr": "standard French, in slashes, with syllable dots, like /tʁɑ̃.pe/",
    "el": (
        "standard Modern Greek, in slashes, with the stress mark ˈ right before the stressed syllable "
        "like /puθeˈna/; γ is /ɣ/ before a consonant or a back vowel and /ʝ/ before a front vowel "
        "(/periɣraˈfi/, /ʝitoˈɲa/), and the ending -ημα is /-ima/ (/ˈkozmima/)"
    ),
    "nb": (
        "East Norwegian (Bokmål), in slashes, as Wiktionary writes it: the word tone before the "
        "stressed syllable (² for tone 2, which every two-syllable word has unless it is tone 1, and "
        "none on a one-syllable word), the vowels /ʉ/ (u) and /ʏ/ (y) where they are spoken, a short "
        "vowel before a doubled consonant and a long one before a single, like /²fjæːrə/, /²fɪnːə/ "
        "and /kɾɔpː/"
    ),
    "th": "in slashes, with tone marks as Wiktionary's Thai entries have, like /tʰɔːn˧/",
    "en": "General American, in slashes, with stress marked, like /təˈmeɪ.toʊ/",
}
