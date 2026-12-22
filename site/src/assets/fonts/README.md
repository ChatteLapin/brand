# 見出しの書体の作り方

見出しの明朝は Shippori Mincho B1 (SIL OFL 1.1、`OFL.txt`)。元は [google/fonts](https://github.com/google/fonts/tree/main/ofl/shipporiminchob1) の Medium と SemiBold (Version 3.110)。

```bash
cd site && npm run build && npm run fonts:check   # 足りない字があるか
npm run fonts:chars                               # 字の一覧と CSS を書き直す
python3 scripts/subset.py ShipporiMinchoB1-SemiBold.ttf src/assets/fonts/chars-top.txt src/assets/fonts/shippori-kumi-600-top.woff2
# 同じように 500 (Medium) と chars-rest.txt の分も作る (あわせて 4 つ)
```

足りない字があっても、その字だけ Google Fonts の同じ書体で出るので、読めなくはならない。

文字組みの CSS は [agate](https://github.com/ChatteLapin/agate) の `typeset.css` を使う。Google Fonts の配信版は見出しの詰め情報 (`palt`・`vpal`) が落ちているので、残したものをここで作って自分で配る。
