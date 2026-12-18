#!/usr/bin/env python3
"""
Draw the Juniper Clay mark (a glaze test tile, dipped) and the wordmark as SVG paths.
Usage: python3 scripts/make-logo.py "Juniper Clay" path/to/InstrumentSerif-Regular.ttf
Writes client/public/brand/mark.svg, client/public/brand/logo.svg and client/public/favicon.svg.
Colours come from the constants below; keep them in step with theme.colors in shared/brand.config.ts.
"""
import sys
from pathlib import Path
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
CLAY, CELADON, POOL, IRON, PAPER = "#C9A88A", "#9DB8A6", "#6F8F7B", "#3A3532", "#F4F2EE"

MARK = f"""
  <rect x="7" y="2" width="26" height="44" rx="5" fill="{CLAY}"/>
  <circle cx="20" cy="9.5" r="2.6" fill="{PAPER}"/>
  <path d="M7 21.5 C 12 19.6, 16 23.2, 20.5 21.4 S 29 19.8, 33 21.2 V 41 a5 5 0 0 1 -5 5 H 12 a5 5 0 0 1 -5 -5 Z" fill="{CELADON}"/>
  <path d="M10.5 31.5 H 29.5" stroke="{POOL}" stroke-width="1.6" stroke-linecap="round"/>
  <path d="M10.5 36 H 29.5" stroke="{POOL}" stroke-width="1.6" stroke-linecap="round" opacity=".7"/>
"""


def text_path(text: str, font_path: str, size: float, x0: float, baseline: float):
    font = TTFont(font_path)
    glyphs = font.getGlyphSet()
    cmap = font.getBestCmap()
    upm = font["head"].unitsPerEm
    scale = size / upm
    hmtx = font["hmtx"]
    pen = SVGPathPen(glyphs)
    x = 0.0
    for ch in text:
        name = cmap.get(ord(ch))
        if not name:
            continue
        tp = TransformPen(pen, (scale, 0, 0, -scale, x0 + x * scale, baseline))
        glyphs[name].draw(tp)
        x += hmtx[name][0]
    return pen.getCommands(), x * scale


def main():
    name = sys.argv[1] if len(sys.argv) > 1 else "Juniper Clay"
    font = sys.argv[2] if len(sys.argv) > 2 else "/tmp/InstrumentSerif-Regular.ttf"
    out = ROOT / "client" / "public" / "brand"
    out.mkdir(parents=True, exist_ok=True)
    mark_svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 48" width="40" height="48">{MARK}</svg>\n'
    (out / "mark.svg").write_text(mark_svg)
    (ROOT / "client" / "public" / "favicon.svg").write_text(mark_svg)
    d, w = text_path(name, font, 34, 50, 35)
    width = int(50 + w + 4)
    logo = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} 48" width="{width}" height="48">'
        f'{MARK}<path d="{d}" fill="{IRON}"/></svg>\n'
    )
    (out / "logo.svg").write_text(logo)
    print("wrote", out / "logo.svg", width)


if __name__ == "__main__":
    main()
