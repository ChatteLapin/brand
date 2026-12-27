# ChatteLapin brand

**シャラパン (ChatteLapin)** の **ブランド・広報資産** を集約する公開 repo。 ロゴ等のデザイン資産から、 公式サイトのソースコード、 将来の名刺・チラシ・プレスリリース等の広報物までを single source of truth として一元管理する。

## 役割

- **デザイン資産の source of truth**: ロゴ・favicon・アイコン・ガイドライン。 各 prj は本 repo から `cp` で取り込む
- **公式サイトのソース**: <https://chattelapin.orz.cc/> の Astro ソースコード (= `site/` 配下、 Cloudflare Pages へデプロイ)
- **広報物の集約 (= 将来)**: 名刺・チラシ・パンフレット・プレスリリース等の対外配布物

## 構造

```
brand/
├── README.md                       本ファイル
├── guidelines.md                   ブランド使用方針 + 派生 file 命名規約
├── source/
│   └── chattelapin-master.png      元画像 (= 2048x2048 RGB、 全派生の編集元)
├── icons/                          PWA / OS インテグレーション (= 不透明)
│   ├── icon-192.png                PWA standalone 用
│   ├── icon-512.png                PWA standalone 用
│   └── apple-touch-icon.png        iOS ホーム画面 (= 180x180、 慣習名)
├── favicon/                        ブラウザタブ (= 透過)
│   ├── favicon-16.png
│   ├── favicon-32.png
│   └── favicon.ico                 16+32 マルチサイズ統合
├── logo/                           web embed / og image / 名刺等 (= 透過)
│   ├── chattelapin-64.png
│   ├── chattelapin-400.png
│   └── chattelapin-600.png
├── site/                           公式サイト (= Astro + Cloudflare Pages デプロイ元)
│   ├── src/                        Astro source
│   ├── public/                     静的アセット (= favicon / og image)
│   ├── astro.config.mjs            Astro 設定
│   └── package.json
├── functions/                      公式サイトの受け口 (= Cloudflare Pages Functions)
├── contact-admin/                  お問合せの管理の画面 (= 別の Worker)
├── print/  (= 将来追加)             名刺・チラシ・パンフレット
└── pr/     (= 将来追加)             プレスリリース・取材対応資料
```

### dir の選び方 (= デザイン資産)

| 用途 | dir |
|---|---|
| 編集元・派生再生成 | `source/` |
| PWA / iOS ホーム / OS アイコン | `icons/` |
| ブラウザタブ | `favicon/` |
| web embed / og image / 名刺等 | `logo/` |

透過 / 不透明は **dir で決まる** (= icons は不透明、 favicon と logo は透過)。 ファイル名に suffix なし。

## 公式サイト (= `site/`)

シャラパン (ChatteLapin) の公式サイト <https://chattelapin.orz.cc/> のソースコード。

- フレームワーク: Astro v7 (= 静的サイトジェネレータ)
- スタイル: Tailwind CSS
- デプロイ: Cloudflare Pages (= 本 repo を接続、 root = リポジトリの直下、 ビルド = `cd site && npm install && npm run build`、 出力 = `site/dist/`)
- 受け口: お問合せの `/api/contact` は、 直下の `functions/` (= Pages Functions)。 ここに置いたファイルは全部、 公開の受け口になる。 試験や共通の部品は `site/contact/` に置く
- お問合せの管理の画面: `contact-admin/` (= 別の Worker)
- 光: ページの色は朝・昼・夕・夜の 4 つ。端末がダークモードなら夜、それ以外は見る人の時刻で決まり、ボタンで選ぶとその光を覚える (= `site/src/scripts/light.ts`、色は `site/src/styles/global.css`)。全ページの地の紙と、画面いっぱいに当たる光 (朝の窓・昼の木漏れ日・夕の西日・夜のランプと月明かり) は `site/src/scripts/paper.ts` (= WebGL、外部ライブラリなし)
- 開発: `cd site && npm install && npm run dev` (= localhost:5178 で HMR)
- 試験: `contact-admin` と `site` の両方で `npm install` をしてから、 `site` で `npm test` (= 管理の画面の試験も一緒に走る)
- 本番ビルド: `cd site && npm run build` → `site/dist/` 生成

### 公式サイトの構成
- `/` — 理念の一文 + 主力プロダクト Talent + 支える取り組み + 理念 + お問合せと基本情報 (= single-page スクロール構造)
- `/products/talent` — 主力プロダクト Talent 紹介ページ (= talent docs 公開可能部分のサブセット、 talent の成長に合わせて同期更新)
- `/products/ducat` — 開発中のプロダクト ducat (コードネーム) の紹介ページ (旧 `/products/volt` は `site/public/_redirects` で転送)
- `/products/kan` — 開発中のプロダクト kan (仮称) の紹介ページ (旧 `/products/business-automation` は `site/public/_redirects` で転送)
- `/products/brand` — ブランド・広報資産基盤紹介ページ (= 本 repo 自身)

## 各 prj への展開 (= デザイン資産の cp 取り込み)

source of truth = 本 repo。 各 prj は使う時に `cp` で取り込む運用。

### 例: talent への展開

```bash
cd ~/src/brand && git pull
# PWA / iOS icon
cp icons/icon-192.png         ~/src/talent/public/icons/icon-192.png
cp icons/icon-512.png         ~/src/talent/public/icons/icon-512.png
cp icons/apple-touch-icon.png ~/src/talent/public/apple-touch-icon.png
# favicon
cp favicon/favicon-16.png ~/src/talent/public/favicon-16.png
cp favicon/favicon-32.png ~/src/talent/public/favicon-32.png
cp favicon/favicon.ico    ~/src/talent/public/favicon.ico
```

各 prj は `public/` 配下に同名で配置することで、 web 慣習通り `<link rel>` で参照できる。

### 各 prj の HTML 設定例

```html
<link rel="icon" type="image/x-icon" href="/favicon.ico" />
<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16.png" />
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png" />
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
```

PWA manifest の場合:
```json
{
  "icons": [
    { "src": "/icons/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/icons/icon-512.png", "sizes": "512x512", "type": "image/png" }
  ]
}
```

## 派生 file の再生成

`source/chattelapin-master.png` が更新されたら、 全派生 file を再生成する。 詳細は [`guidelines.md`](./guidelines.md) の「再生成コマンド」 セクション参照。

## ライセンス

本 repo は **コードとブランド資産で異なるライセンス** が適用される。 詳細は [`LICENSE`](./LICENSE) 参照。

- **ソースコード** (= `site/`, `data/`, `README.md`, `.gitignore`) → [MIT License](./LICENSE)
- **ブランド資産** (= `source/`, `icons/`, `favicon/`, `logo/`, `guidelines.md`, 将来追加の `print/`, `pr/`, 各種画像・印刷データ) → **All Rights Reserved** + 商標保持 (= 「シャラパン」 / 「ChatteLapin」 / ロゴ)

許可 (= 事前許諾なし): 編集・報道・教育目的の引用 (= 出典明記)、 リンク用途でのロゴ無改変掲載。

禁止 (= 事前許諾必須): ロゴ等の改変 / 商用利用 / 提携・推奨の誤認を招く使用 / 他プロダクトのブランド要素としての利用 / 素材集への再配布。

外部利用 (= 取材・記事掲載・コラボ・素材改変希望等) は本 repo の [Issues](https://github.com/ChatteLapin/brand/issues/new) または公式サイト <https://chattelapin.orz.cc/#contact> から都度ご連絡ください。 詳細な利用条件 (= 再生成可否 / カラー改変可否 / 印刷物への適用方法等) は [`guidelines.md`](./guidelines.md) 参照。

## ChatteLapin Organization 構成

| repo | 公開 | 役割 |
|---|---|---|
| talent | private (= v1.0 後 OSS 化判断) | 主力プロダクト (= 国際文化 × 経営シム × 教育 PWA) |
| volt | private | ゲームのコミュニティで動かしてきた bot (= ducat の運用の元) |
| mon | private | AI 駆動 会計自動化基盤 |
| [brand](https://github.com/ChatteLapin/brand) | **public** | 本 repo / ブランド・広報資産・公式サイト |
| internal | private | 事業内部情報 (= 戦略・収益・競合分析) |
