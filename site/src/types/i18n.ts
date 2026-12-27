// ChatteLapin 公式サイト i18n 辞書の型定義
//
// 用途:
// - data/i18n/{ja,en}.yaml の構造を厳密に型化、 page 側で `i18n.products_talent.foo` を
//   タイポすると tsc エラーで早期検出
// - ja/en で 1:1 mirror 構造を維持するため、 同一 interface を両方に当てる
//
// env.d.ts の declare module '*/data/i18n/{ja,en}.yaml' でこの型を yaml import に紐付ける。
//
// shime レポート (2026-05-24) 残課題 #3 = yaml 型安全化、 への対応。

// ============================================================
// 共通 sub-type
// ============================================================

export interface LinkItem {
  label: string;
  href: string;
  text: string;
  note: string;
  external: boolean;
}

export interface LinksSection {
  title: string;
  items: LinkItem[];
}

export interface CalloutBlock {
  label: string;
  text: string;
}

// ============================================================
// top page と全ページ共通の部品
// ============================================================

export interface HeroDict {
  title: { line1: string; line2: string; line3: string };
  lede: string;
  logo_alt: string;
}

/** 光 (朝・昼・夕・夜) の切り替え。 決まる順は scripts/light.ts */
export interface LightDict {
  group_aria: string;
  open_aria: string;
  auto: string;
  morning: string;
  noon: string;
  evening: string;
  night: string;
  note: string;
}

/** 検索結果・ブラウザのタブに出る題 */
export interface SeoDict {
  top_title: string;
}

export interface NotFoundDict {
  title: string;
  text: string;
  link: string;
}

export interface HeaderDict {
  brand_aria: string;
  nav_aria: string;
  switch_locale_aria: string;
  switch_locale_label: string;
  /** 狭い画面で使う短い表記 */
  switch_locale_short: string;
  switch_locale_suggested_tooltip: string;
  nav: { products: string; about: string; contact: string };
}

export interface FooterDict {
  nav_aria: string;
  github_org: string;
  issues_link: string;
}

export interface AboutDict {
  /** 改行してよい区切りごとに分けた見出し */
  title: string[];
  body: string;
  quote: string;
  quote_source: string;
  info: { name: string; founded: string; form: string; industry: string };
}

export interface ProductRow {
  name: string;
  text: string;
  status: string;
  link: string;
}

export interface ProductsDict {
  subtitle: string;
  talent: { name: string; lead: string; text: string; link: string; coin_alt: string };
  cards: { ducat: ProductRow; kan: ProductRow; brand: ProductRow };
}

// ============================================================
// product page (= /products/* + /en/products/*)
// product page 共通の base + 個別 section を組み合わせる
// ============================================================

export interface ProductLayout {
  title: string;
  description: string;
}

export interface ProductHeaderBase {
  eyebrow: string;
  title: string;
  tagline: string;
}

// 各 product で meta の追加 key が違うため、 page 別に header type を分ける

// --- products_kan ---

export interface ProductKanHeader extends ProductHeaderBase {
  meta: {
    field_label: string;
    field_value: string;
    status_label: string;
    status_value: string;
    name_label: string;
    name_value: string;
  };
}

interface ProductTextSection {
  title: string;
}

export interface ProductsKanDict {
  layout: ProductLayout;
  breadcrumb_label: string;
  header: ProductKanHeader;
  position: ProductTextSection & { paragraph_1: string; paragraph_2: string };
  stance: ProductTextSection & { paragraph_1: string };
  progress: ProductTextSection & { paragraph_1: string };
  links: LinksSection;
}

// --- products_ducat ---

export interface ProductsDucatDict {
  layout: ProductLayout;
  breadcrumb_label: string;
  header: ProductKanHeader;
  position: ProductTextSection & { paragraph_1: string; paragraph_2: string };
  origin: ProductTextSection & { paragraph_1: string; paragraph_2: string };
  progress: ProductTextSection & { paragraph_1: string };
  links: LinksSection;
}

// --- products_brand ---

export interface ProductBrandHeader extends ProductHeaderBase {
  meta: {
    field_label: string;
    field_value: string;
    status_label: string;
    status_value: string;
    access_label: string;
    access_value: string;
  };
}

export interface ProductBrandAssetItem {
  title: string;
  text: string;
  future?: boolean;
}

export interface ProductsBrandDict {
  layout: ProductLayout;
  breadcrumb_label: string;
  header: ProductBrandHeader;
  position: {
    title: string;
    paragraph_1: string;
    paragraph_2: string;
    paragraph_3: string;
  };
  assets: {
    title: string;
    items: ProductBrandAssetItem[];
  };
  operation: {
    title: string;
    paragraph: string;
  };
  links: LinksSection;
}

// --- products_talent ---

export interface ProductTalentHeader extends Omit<ProductHeaderBase, 'eyebrow'> {
  meta: {
    field_label: string;
    field_value: string;
    distribution_label: string;
    distribution_value: string;
    status_label: string;
    status_value: string;
  };
}

export interface TalentPrincipleItem {
  num: string;
  title: string;
  text: string;
}

export interface TalentAxisItem {
  num: string;
  title: string;
  text: string;
}

export interface TalentCurriculumRow {
  area: string;
  body: string;
}

export interface TalentVocationItem {
  tag: string;
  title: string;
  text: string;
}

export interface TalentSafetyStandard {
  name: string;
  href: string;
  text: string;
}

export interface TalentLanguageSample {
  scene: string;
  ja: string;
  en: string;
}

export interface TalentMarketRow {
  area: string;
  titles: string;
  gap: string;
}

export interface TalentRoadmapRow {
  version: string;
  content: string;
  time: string;
}

export interface TalentDistributionItem {
  num: string;
  title: string;
  text: string;
}

export interface ProductsTalentDict {
  layout: ProductLayout;
  breadcrumb_label: string;
  header: ProductTalentHeader;
  overview: {
    title: string;
    epigraph: string;
    paragraph_1: string;
    paragraph_2: string;
    callout: CalloutBlock;
  };
  etymology: {
    title: string;
    paragraph_1: string;
    paragraph_2: string;
    callout: CalloutBlock;
  };
  principles: {
    title: string;
    lede: string;
    items: TalentPrincipleItem[];
  };
  axes: {
    title: string;
    items: TalentAxisItem[];
    lift_text: string;
  };
  curriculum: {
    title: string;
    paragraph: string;
    categories: { tag: string; title: string; text: string }[];
    disciplines: {
      subtitle: string;
      intro: string;
      items: { tag: string; title: string; text: string }[];
    };
    lift_text: string;
    table: { head_area: string; head_body: string };
    rows: TalentCurriculumRow[];
    rigor: {
      subtitle: string;
      intro: string;
      items: { tag: string; title: string; text: string }[];
    };
  };
  vocations: {
    title: string;
    paragraph: string;
    items: TalentVocationItem[];
    lift_text: string;
  };
  safety: {
    title: string;
    check_items: string[];
    subtitle: string;
    subtitle_paragraph: string;
    table: { head_standard: string; head_area: string };
    standards: TalentSafetyStandard[];
  };
  language: {
    title: string;
    paragraph_1: string;
    paragraph_2: string;
    table: { head_scene: string; head_ja: string; head_en: string };
    samples: TalentLanguageSample[];
    paragraph_quiet: string;
  };
  market: {
    title: string;
    paragraph: string;
    table: { head_area: string; head_titles: string; head_gap: string };
    rows: TalentMarketRow[];
    lift_text: string;
  };
  continuity: {
    title: string;
    paragraph: string;
    items: string[];
  };
  roadmap: {
    title: string;
    table: { head_version: string; head_content: string; head_time: string };
    rows: TalentRoadmapRow[];
  };
  distribution: {
    title: string;
    items: TalentDistributionItem[];
  };
  links: LinksSection;
}

// ============================================================
// contact
// ============================================================

export interface ContactDict {
  title: string;
  lede: string;
  cta: string;
  /** フォームが開くまでの案内 */
  closed: { lede: string; cta: string };
  /** /contact のフォーム */
  page: {
    title: string;
    description: string;
    lede: string;
    service: { label: string; hint: string };
    topic: { label: string; items: Record<string, string>; error: string };
    message: { label: string; hint: string; error: string };
    reply: { label: string; site: string; site_hint: string };
    privacy: { title: string; items: { term: string; text: string; link?: { label: string; url: string } }[] };
    submit: string;
    sending: string;
    failed: string;
    human_error: string;
    busy: string;
    earlier: string;
    closed: string;
    status_link: string;
    /** /contact/status */
    status: Record<
      | 'title' | 'loading' | 'load_failed' | 'empty' | 'other' | 'key' | 'save' | 'save_hint' | 'open' | 'not_found' | 'failed' | 'full' | 'number'
      | 'you' | 'us' | 'add' | 'send' | 'keep' | 'keep_open' | 'keep_closed' | 'close' | 'closing' | 'opening' | 'opened' | 'deleting' | 'delete' | 'delete_note' | 'delete_yes'
      | 'cancel' | 'deleted' | 'new', string
    > & { steps: Record<'received' | 'checking' | 'replied' | 'closed', string> };
    done: { title: string; text: string; key: string; key_note: string; copy: string; copied: string; copy_failed: string; remember: string; remember_hint: string; link: string };
    noscript: string;
    public: { title: string; text: string; link: string };
  };
}

// ============================================================
// Top-level: I18nDict
// ============================================================

export interface I18nDict {
  hero: HeroDict;
  light: LightDict;
  seo: SeoDict;
  not_found: NotFoundDict;
  header: HeaderDict;
  footer: FooterDict;
  about: AboutDict;
  products: ProductsDict;
  products_kan: ProductsKanDict;
  products_ducat: ProductsDucatDict;
  products_brand: ProductsBrandDict;
  products_talent: ProductsTalentDict;
  contact: ContactDict;
}
