#!/usr/bin/env python3
"""本文のゴシックから、仮名と句読点・括弧だけの小さな WOFF2 を作る。

仮名は左右の空きを少し縮める (字の形は変えない)。句読点と括弧には、続くときに空きを詰めるための
情報 (halt) を足す。ブラウザの text-spacing-trim は、これが書体に無いと働かない。
漢字と英数字は入れない。ページでは、うしろに続く元の書体で出る。

  python3 -m venv ve && ve/bin/pip install fonttools brotli
  ve/bin/python kana.py <元の書体.ttf> <出力.woff2>
"""
import sys

from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.pens.filterPen import DecomposingFilterPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.subset import Options, Subsetter, load_font, save_font

# 空きのうち、ROOM を超える分を SHARE の割合だけ縮める (1000 = 1 字の幅)。もともと狭い側はそのまま
ROOM = 60
SHARE = 0.35

KANA = [*range(0x3041, 0x3097), *range(0x30A1, 0x30FB)]
OPENING = "「『（〔【〈"
CLOSING = "」』）〕】〉、。"
OTHER = "ー・"


def main(src: str, out: str) -> None:
    opt = Options(flavor="woff2", hinting=False)
    opt.layout_features = ["halt"]
    opt.recalc_bounds = True
    opt.name_IDs = [*opt.name_IDs, 13, 14]  # ライセンスの文と URL を、配るファイルの中に残す
    font = load_font(src, opt)
    cmap, hmtx, glyf = font.getBestCmap(), font["hmtx"], font["glyf"]
    em = font["head"].unitsPerEm
    if em != 1000:
        sys.exit(f"{src}: 1 字の幅が 1000 でない ({em})。ROOM を合わせてから使う")

    # 字の形そのものを左へ動かす。左の空きの数字 (hmtx) だけを変えると、それを見ない環境で字が片寄る。
    # 濁点つきの字などの部品は先にほどき、動かした分が二重に掛からないようにする
    shapes = font.getGlyphSet()
    moved = {}
    for glyph in {cmap[c] for c in KANA if c in cmap}:
        advance, left = hmtx[glyph]
        box = glyf[glyph]
        right = advance - left - (box.xMax - box.xMin)
        cut_left = round(max(0, left - ROOM) * SHARE)
        cut_right = round(max(0, right - ROOM) * SHARE)
        pen = TTGlyphPen(None)
        shapes[glyph].draw(DecomposingFilterPen(TransformPen(pen, (1, 0, 0, 1, -cut_left, 0)), shapes))
        moved[glyph] = (pen.glyph(), advance - cut_left - cut_right)
    for glyph, (shape, advance) in moved.items():
        glyf[glyph] = shape
        shape.recalcBounds(glyf)
        hmtx[glyph] = (advance, shape.xMin)

    half = em // 2
    for c in OPENING + CLOSING:
        advance, left = hmtx[cmap[ord(c)]]
        box = glyf[cmap[ord(c)]]
        # 空いているはずの側の半分に字がかかっていたら、詰めると隣と重なる
        if advance != em or (left < half if c in OPENING else left + box.xMax - box.xMin > half):
            sys.exit(f"{src}: 「{c}」は半分に詰められない形")
    rules = [f"pos {cmap[ord(c)]} <-{half} 0 -{half} 0>;" for c in OPENING]
    rules += [f"pos {cmap[ord(c)]} <0 0 -{half} 0>;" for c in CLOSING]
    addOpenTypeFeaturesFromString(
        font,
        "languagesystem DFLT dflt; languagesystem kana dflt; languagesystem hani dflt;"
        f"feature halt {{ {' '.join(rules)} }} halt;",
        tables=["GPOS"],
    )

    sub = Subsetter(opt)
    sub.populate(unicodes=KANA, text=OPENING + CLOSING + OTHER)
    sub.subset(font)
    save_font(font, out, opt)
    print(f"{out}: {len(font.getBestCmap())} 字")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(*sys.argv[1:])
