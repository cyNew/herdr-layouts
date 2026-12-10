# Export Nerd Font glyphs as square, centred SVGs (fill = currentColor) for Herdr mods.
import sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.transformPen import TransformPen

font_path, out_dir = sys.argv[1], sys.argv[2]
ICONS = {
    "tab": (0xEA85, "codicons terminal (CC BY 4.0)"),
    "bot": (0xF167A, "Material Design Icons robot-outline (Apache 2.0)"),
    "branch": (0xF062C, "Material Design Icons source-branch (Apache 2.0)"),
    "plus": (0xEA60, "codicons add (CC BY 4.0)"),
    "chevron-down": (0xEAB4, "codicons chevron-down (CC BY 4.0)"),
    "chevron-right": (0xEAB6, "codicons chevron-right (CC BY 4.0)"),
    "close": (0xEA76, "codicons close (CC BY 4.0)"),
    "gear": (0xEB51, "codicons settings-gear (CC BY 4.0)"),
    "laptop": (0xF0322, "Material Design Icons laptop (Apache 2.0)"),
    "server": (0xEB50, "codicons server (CC BY 4.0)"),
}
f = TTFont(font_path)
cmap = f.getBestCmap()
gs = f.getGlyphSet()
# The largest glyph's bounds plus a little air.
def bounds(cp):
    bp = BoundsPen(gs); gs[cmap[cp]].draw(bp); x0, y0, x1, y1 = bp.bounds
    return max(x1 - x0, y1 - y0)
BOX = max(bounds(cp) for cp, _ in ICONS.values()) * 1.04
for name, (cp, credit) in ICONS.items():
    g = gs[cmap[cp]]
    bp = BoundsPen(gs); g.draw(bp)
    x0, y0, x1, y1 = bp.bounds
    # One box for every icon, so their designed sizes stay relative to each other.
    side = BOX
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    # Flip y (font units point up) and move the glyph's centre to the middle of a square viewBox.
    sp = SVGPathPen(gs)
    tp = TransformPen(sp, (1, 0, 0, -1, side / 2 - cx, side / 2 + cy))
    g.draw(tp)
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {side:.0f} {side:.0f}" fill="currentColor">\n'
           f'  <!-- {credit}, from the Nerd Font glyph U+{cp:X} -->\n'
           f'  <path d="{sp.getCommands()}" />\n</svg>\n')
    open(f"{out_dir}/{name}.svg", "w").write(svg)
    print(name, f"U+{cp:X}", round(side))
