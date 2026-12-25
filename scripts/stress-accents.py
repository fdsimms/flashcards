"""Places the stress mark (U+0301) on every Russian vowel in the bundled fonts, in assets/fonts/*.ttf.

A font says where an accent sits on each letter, and several here leave out some Russian vowels, or have the places but
don't use them for Cyrillic, or have no combining accent at all. The accent is then drawn beside the letter (я́ in Nunito),
or the letter in the phone's font. This adds what's missing and leaves every place a font already has as it is: the height
the font gives its other vowels, and the place on each letter that Alegreya, Rubik and Source Serif give it.

A font whose license reserves its name is left alone, since a changed copy couldn't be called by it (OFL 1.1, condition 3):
Comfortaa, Lora and Marck Script. tests/core/fontAccents.test.ts checks the files.

    pip install fonttools && python3 scripts/stress-accents.py assets/fonts

Running it again changes nothing, so run it after replacing a font with a newer version. Then bump CARD_FONTS_DIR
(src/core/cardFonts.ts), which has card pages copy the files again.
"""
import sys
from pathlib import Path
from statistics import median

from fontTools.otlLib.builder import buildAnchor, buildMarkBasePosSubtable
from fontTools.ttLib import TTFont, newTable
from fontTools.ttLib.tables import otTables
from fontTools.ttLib.tables._g_l_y_f import Glyph, GlyphCoordinates

ACUTE = 0x301
# How far along the letter its accent goes, where the font doesn't say.
ALONG = {"а": 0.45, "е": 0.57, "и": 0.5, "о": 0.5, "у": 0.52, "ы": 0.5, "э": 0.46, "ю": 0.48, "я": 0.54}


def mark_tables(font):
    for lookup in font["GPOS"].table.LookupList.Lookup:
        for sub in lookup.SubTable:
            sub = sub.ExtSubTable if sub.LookupType == 9 else sub
            if sub.LookupType == 4:
                yield sub


def placed(font, mark: str, base: str):
    """Where the font puts the mark on the letter: the point on the letter, and the point of the mark that goes there."""
    for sub in mark_tables(font):
        if mark not in sub.MarkCoverage.glyphs or base not in sub.BaseCoverage.glyphs:
            continue
        record = sub.MarkArray.MarkRecord[sub.MarkCoverage.glyphs.index(mark)]
        anchor = sub.BaseArray.BaseRecord[sub.BaseCoverage.glyphs.index(base)].BaseAnchor[record.Class]
        if anchor:
            return (anchor.XCoordinate, anchor.YCoordinate), (record.MarkAnchor.XCoordinate, record.MarkAnchor.YCoordinate)
    return None


def middle(font, letter: str) -> float:
    name = font.getBestCmap()[ord(letter)]
    glyph = font["glyf"][name]
    # Bad Script's Я has a tail under the letters before it: the accent goes over the letter, not the tail.
    left = glyph.xMin if glyph.xMin > -font["hmtx"][name][0] / 2 else 0
    return left + ALONG.get(letter.lower(), 0.5) * (glyph.xMax - left)


def top(font, letter: str) -> int:
    return font["glyf"][font.getBestCmap()[ord(letter)]].yMax


def accents(font):
    """The accent, and the flatter one a font may draw over a capital in its place (Bad Script), each with the vowels it's for."""
    small, capitals = [*ALONG], [v.upper() for v in ALONG]
    mark = font.getBestCmap()[ACUTE]
    yield mark, [*small, *capitals]
    if any(f"{mark}.case" in sub.MarkCoverage.glyphs for sub in mark_tables(font)):
        yield f"{mark}.case", capitals


def missing_places(font, mark: str, vowels):
    """The vowels the font has no place on, each with one, and the point of the mark that goes there."""
    cmap = font.getBestCmap()
    known = {}
    for letter in vowels:
        at = placed(font, mark, cmap[ord(letter)])
        if at:
            known[letter] = at
    if not known:
        raise SystemExit("no vowel to go by")
    of_mark = next(iter(known.values()))[1]
    places = {}
    for letter in vowels:
        if letter in known:
            continue
        # The vowels of the same height, or the small ones for a font that places no capital.
        peers = [k for k in known if k.isupper() == letter.isupper()]
        others = peers or list(known)
        # How a slanted hand moves its accents along.
        slant = median(known[k][0][0] - middle(font, k) for k in others)
        if peers:
            y = median(known[k][0][1] for k in peers) + max(0, top(font, letter) - max(top(font, k) for k in peers))
        else:
            y = top(font, letter) + median(known[k][0][1] - top(font, k) for k in others)
        places[cmap[ord(letter)]] = (round(middle(font, letter) + slant), round(y))
    return places, of_mark


def add_acute(font):
    """The combining accent for a font without one (Manrope), as the font draws it on ó, with a place on every letter it has."""
    cmap, glyf = font.getBestCmap(), font["glyf"]
    accented, base = glyf[cmap[ord("ó")]], glyf[cmap[ord("o")]]
    coordinates, ends, flags = accented.getCoordinates(glyf)
    starts = [0, *(e + 1 for e in ends[:-1])]
    pieces = [(s, e + 1) for s, e in zip(starts, ends) if min(y for _, y in coordinates[s : e + 1]) > base.yMax]
    if len(pieces) != 1:
        raise SystemExit("no accent to take from ó")
    start, end = pieces[0]
    glyph = Glyph()
    glyph.numberOfContours = 1
    glyph.coordinates = GlyphCoordinates(list(coordinates[start:end]))
    glyph.flags, glyph.endPtsOfContours = flags[start:end], [end - start - 1]
    glyph.program = accented.program.__class__()
    glyph.program.fromBytecode(b"")
    name = "acutecomb"
    glyf[name] = glyph
    glyph.recalcBounds(glyf)
    font["hmtx"][name] = (0, glyph.xMin)
    if "GDEF" not in font:
        font["GDEF"] = newTable("GDEF")
        font["GDEF"].table = otTables.GDEF()
        font["GDEF"].table.Version = 0x00010000
    for table in font["cmap"].tables:
        if table.isUnicode():
            table.cmap[ACUTE] = name
    if not getattr(font["GDEF"].table, "GlyphClassDef", None):
        font["GDEF"].table.GlyphClassDef = otTables.GlyphClassDef()
        font["GDEF"].table.GlyphClassDef.classDefs = {}
    font["GDEF"].table.GlyphClassDef.classDefs[name] = 3
    small = top(font, "x")
    places = {}
    for code, letter in cmap.items():
        if chr(code).isalpha() and code != ACUTE and glyf[letter].numberOfContours:
            places[letter] = (round(middle(font, chr(code))), max(small, small + glyf[letter].yMax - base.yMax if chr(code).isupper() else glyf[letter].yMax if glyf[letter].yMax > base.yMax else small))
    return name, places, (round((base.xMin + base.xMax) / 2), small)


def feature_indexes(font):
    """Every language's features, by index, as (script, the list to change)."""
    for script in font["GPOS"].table.ScriptList.ScriptRecord:
        for system in [script.Script.DefaultLangSys, *(r.LangSys for r in script.Script.LangSysRecord)]:
            if system:
                yield script.ScriptTag, system


def add_places(font, mark: str, places, of_mark) -> None:
    gpos = font["GPOS"].table
    lookup = otTables.Lookup()
    lookup.LookupType, lookup.LookupFlag = 4, 0
    lookup.SubTable = [buildMarkBasePosSubtable({mark: (0, buildAnchor(*of_mark))}, {g: {0: buildAnchor(*at)} for g, at in places.items()}, font.getReverseGlyphMap())]
    lookup.SubTableCount = 1
    gpos.LookupList.Lookup.append(lookup)
    gpos.LookupList.LookupCount = len(gpos.LookupList.Lookup)
    index = gpos.LookupList.LookupCount - 1
    features = gpos.FeatureList.FeatureRecord
    marks = [f for f in features if f.FeatureTag == "mark"]
    if not marks:
        record = otTables.FeatureRecord()
        record.FeatureTag, record.Feature = "mark", otTables.Feature()
        record.Feature.FeatureParams, record.Feature.LookupListIndex = None, []
        # Features are kept in the order of their names, and pointed at by where they are.
        at = next((i for i, f in enumerate(features) if f.FeatureTag > "mark"), len(features))
        features.insert(at, record)
        gpos.FeatureList.FeatureCount = len(features)
        for _, system in feature_indexes(font):
            system.FeatureIndex = [i + (i >= at) for i in system.FeatureIndex]
        marks = [record]
    for record in marks:
        record.Feature.LookupListIndex.append(index)
        record.Feature.LookupCount = len(record.Feature.LookupListIndex)


def use_marks(font) -> bool:
    """Has every script place its accents: Inter and Bad Script have the places, and only use them for Latin."""
    features = font["GPOS"].table.FeatureList.FeatureRecord
    systems = list(feature_indexes(font))
    default = next((s for tag, s in systems if tag == "DFLT"), None)
    shared = [i for i in default.FeatureIndex if features[i].FeatureTag in ("mark", "mkmk")] if default else []
    shared = shared or [i for i, f in enumerate(features) if f.FeatureTag == "mark"][:1]
    changed = False
    for _, system in systems:
        if not any(features[i].FeatureTag == "mark" for i in system.FeatureIndex):
            system.FeatureIndex = sorted({*system.FeatureIndex, *shared})
            system.FeatureCount = len(system.FeatureIndex)
            changed = True
    return changed


def fix(path: Path) -> str:
    font = TTFont(path, recalcTimestamp=False)
    cmap = font.getBestCmap()
    if ord("я") not in cmap:
        return ""
    if "Reserved Font Name" in (path.parent / f"{path.name.split('_')[0]}-OFL.txt").read_text().split("-----")[0]:
        return "left alone, its name is reserved"
    if ACUTE in cmap:
        found = [(mark, *missing_places(font, mark, vowels)) for mark, vowels in accents(font)]
    else:
        found = [add_acute(font)]
    count = 0
    for mark, places, of_mark in found:
        if places:
            add_places(font, mark, places, of_mark)
            count += len(places)
    if not use_marks(font) and not count:
        return "complete"
    font.save(path)
    return f"{count} places added"


if __name__ == "__main__":
    for file in sorted(Path(sys.argv[1]).glob("*.ttf")):
        said = fix(file)
        if said:
            print(f"{file.name}: {said}")
