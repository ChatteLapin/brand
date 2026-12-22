#!/usr/bin/env python3
"""詰め情報 (palt / vpal) を残したまま、使う字だけに絞った WOFF2 を作る。

Google Fonts の配信版や @fontsource の書体は、配る段で詰め情報が落ちていることがある。
元の TTF には入っている場合があるので、それを残して自分で配る。

  python3 -m venv ve && ve/bin/pip install fonttools brotli
  ve/bin/python subset.py <元の書体.ttf> <字の一覧.txt> <出力.woff2>
"""
import sys

from fontTools.subset import Options, Subsetter, load_font, save_font


def main(src: str, chars: str, out: str) -> None:
    opt = Options(flavor="woff2", hinting=False)
    opt.layout_features = ["palt", "vpal", "kern", "vkrn", "vert", "vrt2", "ccmp", "mark", "mkmk"]
    font = load_font(src, opt)
    have = {r.FeatureTag for r in font["GPOS"].table.FeatureList.FeatureRecord} if "GPOS" in font else set()
    if "palt" not in have:
        sys.exit(f"{src}: 詰め情報 (palt) が無い書体。この道具では詰まらない")
    with open(chars, encoding="utf-8") as f:
        text = f.read()
    missing = sorted(c for c in set(text) if c.isprintable() and ord(c) not in font.getBestCmap())
    if missing:
        print("元の書体にも無い字:", " ".join(missing))
    sub = Subsetter(opt)
    sub.populate(text=text)
    sub.subset(font)
    save_font(font, out, opt)
    print(f"{out}: {len(set(text))} 字")


if __name__ == "__main__":
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    main(*sys.argv[1:])
