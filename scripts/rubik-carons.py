"""Makes assets/fonts/Rubik_*.ttf from Google's Rubik: the same files with Ǎ Ǐ Ǒ Ǔ ǎ ǐ ǒ ǔ added.

Rubik has no caron on those vowels, which Thai romanization writes for the rising tone (sǔai) and pinyin
for its third, so each would draw in the phone's font in the middle of a word. They're built the way
Rubik builds its own ě: the letter, and its caron where the font's anchors put one. The OFL allows it
(Rubik reserves no font name).

    npm pack @expo-google-fonts/rubik, unpack it, then
    pip install fonttools && python3 scripts/rubik-carons.py <package> assets/fonts
"""
import sys
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import Glyph, GlyphComponent

CARONS = {0x1CD: 0x41, 0x1CE: 0x61, 0x1CF: 0x49, 0x1D0: 0x131, 0x1D1: 0x4F, 0x1D2: 0x6F, 0x1D3: 0x55, 0x1D4: 0x75}
COMBINING_CARON = 0x30C
CARON = 0x2C7


def offset(font: TTFont, base: str, mark: str) -> tuple[int, int]:
    """How far the mark moves to sit on the base, from the font's own mark positioning."""
    for lookup in font["GPOS"].table.LookupList.Lookup:
        for sub in lookup.SubTable:
            sub = sub.ExtSubTable if sub.LookupType == 9 else sub
            if sub.LookupType != 4 or mark not in sub.MarkCoverage.glyphs or base not in sub.BaseCoverage.glyphs:
                continue
            record = sub.MarkArray.MarkRecord[sub.MarkCoverage.glyphs.index(mark)]
            anchor = sub.BaseArray.BaseRecord[sub.BaseCoverage.glyphs.index(base)].BaseAnchor[record.Class]
            if anchor:
                return anchor.XCoordinate - record.MarkAnchor.XCoordinate, anchor.YCoordinate - record.MarkAnchor.YCoordinate
    raise SystemExit(f"no place for a caron on {base}")


def component(name: str, x: int, y: int) -> GlyphComponent:
    c = GlyphComponent()
    c.glyphName, c.x, c.y, c.flags = name, x, y, 0x204  # as drawn on the grid, taking the letter's own width
    return c


def add_carons(font: TTFont) -> None:
    cmap, glyf = font.getBestCmap(), font["glyf"]
    for code, letter in CARONS.items():
        if code in cmap:
            continue
        base, name = cmap[letter], f"uni{code:04X}"
        x, y = offset(font, base, cmap[COMBINING_CARON])
        glyph = Glyph()
        glyph.numberOfContours = -1
        glyph.components = [component(base, 0, 0), component(cmap[CARON], x, y)]
        glyf[name] = glyph
        glyph.recalcBounds(glyf)
        font["hmtx"][name] = (font["hmtx"][base][0], glyph.xMin)
        for table in font["cmap"].tables:
            if table.isUnicode():
                table.cmap[code] = name


if __name__ == "__main__":
    package, out = Path(sys.argv[1]), Path(sys.argv[2])
    for face in ("400Regular", "600SemiBold", "700Bold"):
        font = TTFont(package / face / f"Rubik_{face}.ttf")
        add_carons(font)
        font.save(out / f"Rubik_{face}.ttf")
