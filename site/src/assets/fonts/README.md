# 書体の作り方

## 見出しの明朝

見出しの明朝は Shippori Mincho B1 (SIL OFL 1.1、`OFL.txt`)。元は [google/fonts](https://github.com/google/fonts/tree/main/ofl/shipporiminchob1) の Medium と SemiBold (Version 3.110)。

```bash
cd site && npm run build && npm run fonts:check   # 足りない字があるか
npm run fonts:chars                               # 字の一覧と CSS を書き直す
python3 scripts/subset.py ShipporiMinchoB1-SemiBold.ttf src/assets/fonts/chars-top.txt src/assets/fonts/shippori-kumi-600-top.woff2
# 同じように 500 (Medium) と chars-rest.txt の分も作る (あわせて 4 つ)
```

足りない字があっても、その字だけ Google Fonts の同じ書体で出るので、読めなくはならない。

文字組みの CSS は [agate](https://github.com/ChatteLapin/agate) の `typeset.css` を使う。Google Fonts の配信版は見出しの詰め情報 (`palt`・`vpal`) が落ちているので、残したものをここで作って自分で配る。

## 本文の仮名

本文のゴシックは Zen Kaku Gothic New (SIL OFL 1.1、`OFL-zen-kaku-gothic-new.txt`)。元は [google/fonts](https://github.com/google/fonts/tree/main/ofl/zenkakugothicnew) の Regular・Medium・Bold。

この書体には詰め情報が無く、仮名の間が空いて見える。仮名と句読点・括弧だけを抜き出し、仮名の左右の空きを少し縮めたもの (`zen-kana-*.woff2`) を先に当て、漢字と英数字は Google Fonts の元の書体で出す。仮名は全部入っているので、文言を直しても作り直さなくてよい。

```bash
python3 node_modules/@chattelapin/agate/fonts/close-kana.py ZenKakuGothicNew-Regular.ttf src/assets/fonts/zen-kana-400.woff2   # 500 (Medium)・700 (Bold) も同じ
```

作る道具は agate のもの。詰める強さは `--share` (既定の 0.35 を使っている)。横書き専用なので、縦書きの所には元の書体を当てる。

「」、」のような括弧と句読点の並びが詰まるのは、`text-spacing-trim` に対応したブラウザだけ (2027-01 時点で Chromium。Safari は未対応の見込み)。
