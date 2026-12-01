"""Builds data/ipa/<code>.tsv.gz: each word of a language with the IPA Wiktionary gives it, for the
reader's word popup (franki_reader/ipa.py).

The source is kaikki.org's extract of English Wiktionary, one JSON line per entry, which carries
the pronunciation sections as `sounds`. Inflected forms are entries of their own in the
Russian, Polish and Thai extracts; in the others most forms have no IPA here, and the word is looked
up by its dictionary form instead (ipa.py).

Per word, the first entry that has IPA wins, and within it the first pronunciation that isn't
limited to a region or dialect (`tags`), else the first. English lists a pronunciation per accent,
so it takes General American, the app being written in American English (`pick_english` has the
order). Only single words are kept, since the
reader taps words. Wiktionary's own marks stay: /phonemic/ and [phonetic] brackets, stress and
syllable dots. A word with no IPA is left out.

The data is Wiktionary's, under CC BY-SA 4.0 (ipa.ATTRIBUTION says so in the app).

Japanese has no table: its words are read as kana by Sudachi, which ipa.py turns into IPA by rule.

Run from server/reader (it downloads each language's extract, 50 MB to 1 GB and 3.4 GB for English, into --cache, and
keeps it there):

    uv run python scripts/build_ipa.py --cache /tmp/kaikki ru pl de es fr el nb th en

Rebuild when the extracts have moved on a lot; a build is the only thing that changes the tables.
"""

import argparse
import gzip
import json
import re
import unicodedata
import urllib.parse
import urllib.request
from collections.abc import Iterator
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "src" / "franki_reader" / "data" / "ipa"

# The language's name in kaikki's URLs.
NAMES = {
    "ru": "Russian",
    "pl": "Polish",
    "de": "German",
    "es": "Spanish",
    "fr": "French",
    "el": "Greek",
    "nb": "Norwegian Bokmål",
    "th": "Thai",
    "en": "English",
}


def download(code: str, cache: Path) -> Path:
    name = NAMES[code]
    path = cache / f"{code}.jsonl"
    if not path.exists():
        cache.mkdir(parents=True, exist_ok=True)
        slug = urllib.parse.quote(name)
        url = f"https://kaikki.org/dictionary/{slug}/kaikki.org-dictionary-{name.replace(' ', '')}.jsonl"
        print(f"downloading {url}")
        urllib.request.urlretrieve(url, path.with_suffix(".part"))
        path.with_suffix(".part").rename(path)
    return path


def pick(sounds: list[dict[str, object]]) -> str | None:
    """The pronunciation to keep from an entry's `sounds`: the first with no region or dialect tag, else the first."""
    ipas = [s for s in sounds if isinstance(s.get("ipa"), str) and s["ipa"].strip()]
    if not ipas:
        return None
    plain = [s for s in ipas if not s.get("tags")]
    return str((plain or ipas)[0]["ipa"]).strip()


# English entries tag each pronunciation with its accent. In the order tried:
_AMERICAN = ("General-American", "US")
_BRITISH = ("Received-Pronunciation", "UK")
# An accent named in a pronunciation's `note` instead ("without the trap-bath split; US, Canada").
_US_NOTE = re.compile(
    r"(?<!Southern )(?<!Midland )(?<!Mid-Atlantic )(?<!Northern )\bUS\b|General American"
)
# A `note` that names no accent. The wine-whine merger is how most Americans say wh- (when, why).
_PLAIN_NOTE = re.compile(
    r"^(stressed( form)?|strong form|rhotic|wine–whine merger)?$", re.IGNORECASE
)
# "/ði/ [ðɪj]": one field holding the phonemic form and then the phonetic one.
_BOTH = re.compile(r"^(/[^/]+/) \[[^\]]+\]$")
# A function word's reduced form (you as /jə/), passed over for its full one.
_WEAK_NOTE = re.compile(r"weak|unstressed", re.IGNORECASE)
# Not the word's pronunciation: a letter's name (a as /eɪ/) and the sounds a letter stands for.
_NOT_THE_WORD = {"letter", "phoneme"}


def _tags(sound: dict[str, object]) -> list[object]:
    tags = sound.get("tags")
    return tags if isinstance(tags, list) else []


def _note(sound: dict[str, object]) -> str:
    note = sound.get("note")
    return note.strip() if isinstance(note, str) else ""


def _whole(ipa: str) -> bool:
    """Whether it's a whole word's IPA: an accent's variant is often only the part that differs ([-ma-])."""
    bare = ipa.strip().strip("/[]")
    return bool(bare) and not bare.startswith("-") and not bare.endswith("-")


def pick_english(sounds: list[dict[str, object]]) -> tuple[str, bool] | None:
    """The pronunciation to keep from an English entry's `sounds`, and whether it's American or
    unmarked (else it's British, and another entry for the word may do better).

    General American's is tried first, then one tagged US, then one with no accent named, then one
    whose `note` names the US; among those a /phonemic/ one is taken before a [phonetic] one (I is
    /aɪ/, not General American's [aj]). Failing all of them, Received Pronunciation's or one tagged
    UK. An entry with only other accents' (to, said in India) gives none, so the word is left for
    Claude to write (ai_ipa.py) rather than shown in an accent nobody asked for. A letter's name, a
    fragment, and a weak form where there's a full one are never taken."""
    ipas = [
        s
        for s in sounds
        if isinstance(s.get("ipa"), str)
        and _whole(s["ipa"])
        and not _NOT_THE_WORD.intersection(map(str, _tags(s)))
    ]
    full = [s for s in ipas if "unstressed" not in _tags(s) and not _WEAK_NOTE.search(_note(s))]
    ipas = full or ipas
    likely = [s for tag in _AMERICAN for s in ipas if tag in _tags(s)]
    likely += [s for s in ipas if not _tags(s) and _PLAIN_NOTE.match(_note(s))]
    likely += [s for s in ipas if not _tags(s) and _US_NOTE.search(_note(s))]
    phonemic = [s for s in likely if str(s["ipa"]).strip().startswith("/")]
    british = [s for tag in _BRITISH for s in ipas if tag in _tags(s)]
    chosen = phonemic or likely or british
    if not chosen:
        return None
    ipa = str(chosen[0]["ipa"]).strip()
    return _BOTH.sub(r"\1", ipa), bool(likely)


def _words(source: Path) -> Iterator[tuple[str, list[dict[str, object]]]]:
    """Each entry's word and `sounds`, single words only."""
    for line in source.open(encoding="utf-8"):
        entry = json.loads(line)
        word = unicodedata.normalize("NFC", entry["word"]).strip()
        if word and " " not in word:
            yield word, entry.get("sounds", [])


def _fits(ipa: str | None) -> bool:
    return bool(ipa) and "\t" not in str(ipa) and "\n" not in str(ipa)


def build(code: str, source: Path) -> dict[str, str]:
    if code == "en":
        return build_english(source)
    table: dict[str, str] = {}
    for word, sounds in _words(source):
        if word in table:
            continue
        ipa = pick(sounds)
        if ipa and _fits(ipa):
            table[word] = ipa
    return table


def build_english(source: Path) -> dict[str, str]:
    """English's table: per word, the first entry with an American or unmarked pronunciation, else
    the first with a British one."""
    table: dict[str, str] = {}
    british: dict[str, str] = {}
    for word, sounds in _words(source):
        if word in table:
            continue
        picked = pick_english(sounds)
        if not picked or not _fits(picked[0]):
            continue
        if picked[1]:
            table[word] = picked[0]
        else:
            british.setdefault(word, picked[0])
    return british | table


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--cache", type=Path, required=True, help="where the extracts are kept")
    parser.add_argument("languages", nargs="+", choices=sorted(NAMES))
    args = parser.parse_args()
    DATA.mkdir(parents=True, exist_ok=True)
    for code in args.languages:
        table = build(code, download(code, args.cache))
        out = DATA / f"{code}.tsv.gz"
        with gzip.GzipFile(out, "wb", mtime=0) as f:  # mtime 0: the same table is the same bytes
            for word in sorted(table):
                f.write(f"{word}\t{table[word]}\n".encode())
        print(f"{code}: {len(table)} words, {out.stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
