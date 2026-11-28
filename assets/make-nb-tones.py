"""Writes assets/nb-tones/nb-tones.txt: the word tone of every Norwegian word form of two syllables or
more in NB Uttale, as East Norwegian speaks it (src/core/norwegianTones.ts reads it).

NB Uttale is Språkbanken's pronunciation lexicon (National Library of Norway, v1.0, CC0):
https://www.nb.no/sprakbanken/ressurskatalog/en/oai-nb-no-sbr-79/. Download nb_uttale_leksika.zip
from there (158 MB) and run: python3 assets/make-nb-tones.py path/to/nb_uttale_leksika.zip

Its "written" East Norwegian transcriptions (Oslo's, closest to read Bokmål, as the Azure voices
speak it) mark each stressed vowel 1 or 2 for its tone (NOFABET: `B AA2 RN AX0`). A form is lowercased;
one the lexicon gives both tones (a homograph: huset, "the house" 1 and "housed" 2) keeps both. A word
of one syllable is always tone 1, so none is kept, nor a form with a hyphen, a digit or a space.

The file is sorted, one word a line, front-coded in blocks of BLOCK lines so it's small and can be
searched without reading it into memory word by word: a line is one character giving how many leading
characters it shares with the line before (chr(48 + n), n = 0 on a block's first line), the rest of
the word, and its tone: 1, 2, or 3 for both. Lines starting with # are comments.
"""
import csv
import io
import re
import sys
import zipfile
from collections import defaultdict

SOURCE = "nb_uttale_leksika/e_written_pronunciation_lexicon.csv"
OUT = "assets/nb-tones/nb-tones.txt"
BLOCK = 32
MAX_SHARED = 40
WORD = re.compile(r"^[^\W\d_]+$")


def main(zip_path: str) -> None:
    tones: dict[str, set[str]] = defaultdict(set)
    with zipfile.ZipFile(zip_path) as z, z.open(SOURCE) as raw:
        for row in csv.DictReader(io.TextIOWrapper(raw, encoding="utf-8", newline="")):
            word = row["wordform"].lower()
            if not WORD.match(word):
                continue
            marks = [p[-1] for p in row["nofabet_transcription"].split() if p[-1].isdigit()]
            if len(marks) < 2:
                continue
            primary = next((m for m in marks if m in "12"), None)
            if primary:
                tones[word].add(primary)
    lines = []
    previous = ""
    for i, word in enumerate(sorted(tones)):
        shared = 0
        if i % BLOCK:
            limit = min(len(word), len(previous), MAX_SHARED)
            while shared < limit and word[shared] == previous[shared]:
                shared += 1
        tone = "3" if len(tones[word]) == 2 else next(iter(tones[word]))
        lines.append(chr(48 + shared) + word[shared:] + tone)
        previous = word
    header = (
        "# NB Uttale v1.0 (Språkbanken, National Library of Norway), CC0. East Norwegian word tones"
        f" from {SOURCE.split('/')[-1]}, written by assets/make-nb-tones.py. Blocks of {BLOCK}.\n"
    )
    with open(OUT, "w", encoding="utf-8", newline="\n") as f:
        f.write(header + "\n".join(lines) + "\n")
    print(f"{len(lines)} words to {OUT}")


if __name__ == "__main__":
    main(sys.argv[1])
