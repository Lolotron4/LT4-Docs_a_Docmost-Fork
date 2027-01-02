#!/usr/bin/env python3
# LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
"""Baut aus icons.py die Farbschrift lt4-game-icons.woff2 (COLR v0) und die
Namensliste packages/editor-ext/src/lib/game-icons/game-icon-list.ts.

    pip install fonttools brotli
    npm pack @iconify-json/game-icons   # entpacken
    python3 build.py <Ordner>/package/icons.json
"""
import json
import re
import sys
from pathlib import Path
from fontTools.fontBuilder import FontBuilder
from fontTools.misc.transform import Transform
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.svgLib.path import parse_path
from icons import GAMES, ITEMS

HERE = Path(__file__).resolve().parent
LIST = HERE.parents[5] / "packages/editor-ext/src/lib/game-icons/game-icon-list.ts"
START = {"game": 0xF7000, "item": 0xF7400}  # privater Unicode-Bereich (Ebene 15)
UPEM, WIDTH, TOP = 1000, 1240, 930
ART = 1120
TILE = "M80 0H432Q512 0 512 80V432Q512 512 432 512H80Q0 512 0 432V80Q0 0 80 0z"

data = json.load(open(sys.argv[1]))["icons"]


def svg_path(name):
    """Alle Pfade eines game-icons-Symbols (nur gefüllte Pfade, 512 x 512)."""
    body = data[name]["body"]
    assert "transform" not in body and "<circle" not in body, name
    return " ".join(re.findall(r'\bd="([^"]+)"', body))


glyphs, cmap, layers, colors, order, entries = {}, {}, {}, [], [".notdef", "space"], []


def add(name, path, x=0, y=0, size=512, color=None):
    k = ART / 512 * size / 512
    pen = TTGlyphPen(None)
    t = Transform(k, 0, 0, -k, (WIDTH - ART) / 2 + x * ART / 512, TOP - y * ART / 512)
    parse_path(path, TransformPen(Cu2QuPen(pen, 1.0), t))
    glyphs[name] = pen.glyph()
    order.append(name)


def icon(kind, n, id_, parts):
    base = f"{kind}_{id_}"
    add(base, TILE)  # ohne Farbschrift: einfarbige Kachel
    if kind == "item":
        add(base + "_x", svg_path(parts[0][1]))
        glyphs[base] = glyphs.pop(base + "_x")
        order.remove(base + "_x")
    cmap[START[kind] + n] = base
    out = []
    for i, (color, shape, *box) in enumerate(parts):
        g = f"{base}_{i}"
        add(g, shape if shape.startswith("M") else svg_path(shape), *box)
        if color not in colors:
            colors.append(color)
        out.append((g, colors.index(color)))
    layers[base] = out


for n, (id_, name, words, tile, parts) in enumerate(GAMES):
    icon("game", n, id_, [(tile, TILE), *parts])
    entries.append(("games", f"game_{id_}", name, name, words, START["game"] + n))
for n, (id_, name, en, words, parts) in enumerate(ITEMS):
    icon("item", n, id_, parts)
    entries.append(("items", f"gaming_{id_}", name, en, words, START["item"] + n))

empty = TTGlyphPen(None).glyph()
glyphs[".notdef"] = glyphs["space"] = empty
fb = FontBuilder(UPEM, isTTF=True)
fb.setupGlyphOrder(order)
fb.setupCharacterMap({0x20: "space", **cmap})
fb.setupGlyf(glyphs)
fb.setupHorizontalMetrics({g: (WIDTH, getattr(glyphs[g], "xMin", 0) or 0) for g in order})
fb.setupHorizontalHeader(ascent=950, descent=-250)
fb.setupOS2(sTypoAscender=950, sTypoDescender=-250, usWinAscent=950, usWinDescent=250)
fb.setupNameTable({
    "familyName": "LT4 Game Icons", "styleName": "Regular",
    "copyright": "LT4-Docs; enthält Motive von game-icons.net (Lorc, Delapouite und weitere), CC BY 3.0, bearbeitet",
    "licenseInfoURL": "https://creativecommons.org/licenses/by/3.0/",
})
fb.setupPost()
fb.setupCOLR(layers, version=0)
fb.setupCPAL([[tuple(int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)) + (1.0,) for c in colors]])
fb.font.flavor = "woff2"
fb.save(HERE.parent / "lt4-game-icons.woff2")

LIST.parent.mkdir(parents=True, exist_ok=True)
q = lambda s: json.dumps(s, ensure_ascii=False)
rows = "\n".join(f"  [{q(c)}, {q(i)}, {q(n)}, {q(e)}, {q(w)}, 0x{cp:x}]," for c, i, n, e, w, cp in entries)
LIST.write_text(f"""// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Erzeugt von apps/client/src/lt4/game-icons/build/build.py, nicht von Hand ändern.
/** Gruppe, Id, Name, englischer Name, Suchwörter, Schriftzeichen */
export const GAME_ICON_ROWS: readonly (readonly ["games" | "items", string, string, string, string, number])[] = [
{rows}
];
""")
print(len(GAMES), len(ITEMS), len(order), (HERE.parent / "lt4-game-icons.woff2").stat().st_size)
