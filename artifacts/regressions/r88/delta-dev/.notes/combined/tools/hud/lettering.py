# /// script
# dependencies = ["fonttools==4.69.1", "brotli", "shapely==2.2.0"]
# ///
"""Original lettering for Dogfight. Run 'uv run tools/hud/lettering.py' to rebuild."""
from pathlib import Path

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from shapely.geometry import LineString
from shapely.geometry.polygon import orient
from shapely.ops import unary_union

# Coordinates on a 6 by 10 grid, baseline at zero. A slash separates pen strokes.
STROKES = {
    "0": "0,2 0,8 2,10 4,10 6,8 6,2 4,0 2,0 0,2",
    "1": "1,8 3,10 3,0/1,0 5,0",
    "2": "0,8 2,10 4,10 6,8 6,6.5 0,0 6,0",
    "3": "0,10 6,10 2.5,5.5 4.5,5.5 6,4 6,2 4,0 1.5,0 0,1.5",
    "4": "4.5,0 4.5,10 0,3 6,3",
    "5": "6,10 0,10 0,5.5 4.5,5.5 6,4 6,2 4,0 1.5,0 0,1.5",
    "6": "5,10 3,10 0,7 0,2 2,0 4,0 6,2 6,4 4.5,5.5 1.5,5.5 0,4",
    "7": "0,10 6,10 2,0",
    "8": "1.5,5 0,6.5 0,8.5 1.5,10 4.5,10 6,8.5 6,6.5 4.5,5 1.5,5 0,3.5 0,1.5 1.5,0 4.5,0 6,1.5 6,3.5 4.5,5",
    "9": "1,0 3,0 6,3 6,8 4,10 2,10 0,8 0,6 1.5,4.5 4.5,4.5 6,6",
    "A": "0,0 3,10 6,0/1,3.4 5,3.4",
    "B": "0,0 0,10 4.5,10 6,8.5 6,6.5 4.5,5 0,5/4.5,5 6,3.5 6,1.5 4.5,0 0,0",
    "C": "6,8.5 4.5,10 2,10 0,8 0,2 2,0 4.5,0 6,1.5",
    "D": "0,0 0,10 3.5,10 6,7.5 6,2.5 3.5,0 0,0",
    "E": "6,10 0,10 0,0 6,0/0,5 4.5,5",
    "F": "6,10 0,10 0,0/0,5 4.5,5",
    "G": "6,8.5 4.5,10 2,10 0,8 0,2 2,0 4.5,0 6,1.5 6,4.5 3.5,4.5",
    "H": "0,10 0,0/6,10 6,0/0,5 6,5",
    "I": "1,10 5,10/3,10 3,0/1,0 5,0",
    "J": "6,10 6,2 4,0 2,0 0,2",
    "K": "0,10 0,0/6,10 0,4/2,6 6,0",
    "L": "0,10 0,0 6,0",
    "M": "0,0 0,10 3,4 6,10 6,0",
    "N": "0,0 0,10 6,0 6,10",
    "O": "0,2 0,8 2,10 4,10 6,8 6,2 4,0 2,0 0,2",
    "P": "0,0 0,10 4.5,10 6,8.5 6,6 4.5,4.5 0,4.5",
    "Q": "0,2 0,8 2,10 4,10 6,8 6,2 4,0 2,0 0,2/3.5,3 6,0",
    "R": "0,0 0,10 4.5,10 6,8.5 6,6.5 4.5,5 0,5/2.5,5 6,0",
    "S": "6,8.5 4.5,10 1.5,10 0,8.5 0,6.5 1.5,5 4.5,5 6,3.5 6,1.5 4.5,0 1.5,0 0,1.5",
    "T": "0,10 6,10/3,10 3,0",
    "U": "0,10 0,2 2,0 4,0 6,2 6,10",
    "V": "0,10 3,0 6,10",
    "W": "0,10 1,0 3,5 5,0 6,10",
    "X": "0,10 6,0/6,10 0,0",
    "Y": "0,10 3,5 6,10/3,5 3,0",
    "Z": "0,10 6,10 0,0 6,0",
    "+": "0,5 6,5/3,8 3,2", "-": "0,5 6,5", "/": "0,0 6,10",
    ".": "3,0 3,.5", ",": "3,.5 2,-1.5", "'": "3,10 3,8",
    ":": "3,1 3,1.4/3,7 3,7.4", " ": "",
}

# The compact cut has softer shoulders. The narrow cut has open 4s and a straight 1.
COMPACT = {
    "0": "0,3 0,7 .4,8.6 1.5,9.7 3,10 4.5,9.7 5.6,8.6 6,7 6,3 5.6,1.4 4.5,.3 3,0 1.5,.3 .4,1.4 0,3",
    "1": "1.2,8 3.6,10 3.6,0",
    "2": "0,8 .9,9.4 2.4,10 3.7,10 5.3,9.3 6,8 6,7 5.3,5.6 .5,1.5 0,0 6,0",
    "3": "0,8.8 1.5,10 4.3,10 5.8,8.5 5.8,6.8 4.1,5.1 2.4,5.1/4.1,5.1 6,3.5 6,1.7 4.3,0 1.6,0 0,1.4",
    "7": "0,10 6,10 2.2,2.5 2.2,0",
}
NARROW = {
    "1": "1,8 3.5,10 3.5,0",
    "2": "0,8.5 1.5,10 4.5,10 6,8.5 6,6.5 0,1.5 0,0 6,0",
    "4": "3,10 0,3 6,3/4.5,6 4.5,0",
    "6": "6,9 5,10 2,10 0,8 0,1.5 1.5,0 4.5,0 6,1.5 6,4 4.5,5.5 0,5.5",
    "9": "0,1 1,0 4,0 6,2 6,8.5 4.5,10 1.5,10 0,8.5 0,6 1.5,4.5 6,4.5",
}


def build(name, variants, width, stroke):
    font = FontBuilder(1000, isTTF=True)
    cmap = {ord(c): f"uni{ord(c):04X}" for c in STROKES}
    glyphs = {".notdef": TTGlyphPen(None).glyph()}
    metrics = {".notdef": (width, 0)}
    for char, drawing in (STROKES | variants).items():
        pen = TTGlyphPen(None)
        advance = 300 if char in " .,:'" else width
        paths = []
        for path in drawing.split("/"):
            points = [tuple(map(float, pair.split(","))) for pair in path.split()]
            if points:
                points = [(advance/2 + (x-3)*(width-205)/6, 45+y*67) for x, y in points]
                paths.append(LineString(points).buffer(stroke/2, quad_segs=3))
        shape = unary_union(paths)
        for polygon in getattr(shape, "geoms", [shape]):
            polygon = orient(polygon, sign=-1)
            for ring in (polygon.exterior, *polygon.interiors):
                points = list(ring.coords)[:-1]
                pen.moveTo(points[0])
                for point in points[1:]:
                    pen.lineTo(point)
                pen.closePath()
        glyphs[cmap[ord(char)]] = pen.glyph()
        metrics[cmap[ord(char)]] = (advance, round(shape.bounds[0]) if paths else 0)

    font.setupGlyphOrder(list(glyphs))
    font.setupCharacterMap(cmap)
    font.setupGlyf(glyphs)
    font.setupHorizontalMetrics(metrics)
    font.setupHorizontalHeader(ascent=850, descent=-150)
    family = f"Dogfight {name}"
    font.setupNameTable({"familyName": family, "styleName": "Regular", "fullName": family,
                         "psName": family.replace(" ", ""), "uniqueFontIdentifier": family + " 1.0"})
    font.setupOS2(sTypoAscender=850, sTypoDescender=-150, usWinAscent=850, usWinDescent=150, sCapHeight=760)
    font.setupPost()
    font.font["head"].created = font.font["head"].modified = 3800000000
    font.font.recalcTimestamp = False
    font.font.flavor = "woff2"
    font.save(Path(__file__).resolve().parents[2] / "src/ui/fonts" / f"{name.lower()}.woff2")


build("Vector", {}, 640, 87)
build("Compact", COMPACT, 601, 86)
build("Narrow", NARROW, 565, 90)

# Rounder bowls and a long-footed 1 in the user-supplied Su-27 display still.
build("Flanker", {
    **COMPACT,
    "1": "1,8.4 3,10 3,0/.6,0 5.4,0",
    "3": "0,10 5.6,10 2.4,5.8 4,5.8 5.4,5 6,3.5 5.8,1.7 4.4,.3 2,0 .2,1",
    "5": "5.8,10 .6,10 .2,5.2 2,5.9 4.1,5.9 5.6,4.8 6,3.1 5.5,1.3 4,.2 2,0 .3,1",
    "7": "0,10 6,10 2,0",
    "A": "0,0 0,6 1.5,9 4,10 6,10 6,0/0,4 6,4",
}, 612, 98)
