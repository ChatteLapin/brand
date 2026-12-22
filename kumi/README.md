# kumi (試作)

日本語と英語の文字組みを、印を 1 つ付けるだけで整える CSS。いまは公式サイト (`site/`) の中で育てている。

## 使い方

```css
/* Tailwind と使うときは、先に層の順を書く */
@layer theme, base, kumi, components, utilities;
@import "tailwindcss";
@import "./kumi.css";
```

```html
<body data-kumi="prose">        <!-- 文章が主のサイトは、これ 1 つ -->
<div data-kumi="prose">         <!-- アプリの中では、文章の塊だけに付ける -->
<p data-kumi="display">         <!-- 見出しのように大きく見せる 1 行 -->
<h1 data-kumi="tate">           <!-- 縦書きの見出し -->
```

## 何をするか

| | 中身 |
|---|---|
| 行間・字間 | 文字の大きさから計算する。小さい字は広く、大きい字は狭く |
| 大きい見出し | かなの字面に合わせて詰め、意味の切れ目で折り、行の長さをそろえる |
| 1 行の長さ | 日本語 38 字、英語 33em まで |
| 和文と英数字の間 | 空白を打たずに少しあける |
| 約物・禁則 | 続く約物の空きすぎを詰め、小さい「っ」や「ー」を行の頭に置かない |
| 強調 | 日本語は斜めにせず、少し太くする |

決めないもの: 書体・文字の大きさ・色。これは使う側の意匠。

つまみは `--kumi-air` (行間)・`--kumi-track` (本文の字間)・`--kumi-tsume` (見出しの字間)・`--kumi-measure` (行の長さ)。

## 気をつけること

- 要素に直接書いた指定には負ける。ただし、印を付けた中では、親から受け継いだ `line-height`・`letter-spacing` に勝つ
- 見出しの詰めは、詰め情報 (`palt`) のある書体でだけ効く。Google Fonts の配信版や @fontsource では、元の書体にあっても落ちていることがある。`tools/subset.py` で、残したものを作れる
- 欧文の書体で組む名前 (製品名など) には `letter-spacing: 0` を書く
- 原稿の「、」「。」や閉じ括弧のあとに、半角の空白を打たない。詰めたときに目立つ
- 縦書きの詰め (`vpal`) は Safari では効かず、ふつうの字送りになる。代わりに `palt` を書くと、横書き用の詰めが縦に掛かって字がぶつかるので書かない
- 縦書きには `vert` (縦の形の字) も明示してある。Linux 版の WebKit は自動で替えず、「ー」が横棒のまま、「、」「。」が左下に出た (iPhone の実機では、書く前から「ー」は縦だった)。縦書きに自分で `font-feature-settings` を書くときは、`vert` も一緒に書く (書き足しではなく置き換えになるため)
- 新しい CSS に対応していないブラウザでは、その行だけ無視される。確かめたのは Chromium と WebKit (Linux 版)。iPhone の実機はまだ

## 書体の作り方 (公式サイト)

見出しの明朝は Shippori Mincho B1 (SIL OFL 1.1、`site/src/assets/fonts/OFL.txt`)。元は [google/fonts](https://github.com/google/fonts/tree/main/ofl/shipporiminchob1) の Medium と SemiBold (Version 3.110)。

```bash
cd site && npm run build && npm run fonts:check   # 足りない字があるか
npm run fonts:chars                               # 字の一覧と CSS を書き直す
python3 ../kumi/tools/subset.py ShipporiMinchoB1-SemiBold.ttf src/assets/fonts/chars-top.txt src/assets/fonts/shippori-kumi-600-top.woff2
# 同じように 500 (Medium) と chars-rest.txt の分も作る (あわせて 4 つ)
```

足りない字があっても、その字だけ Google Fonts の同じ書体で出るので、読めなくはならない。
