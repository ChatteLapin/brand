// 日本語のページで使っている字を集めて、詰め情報つきの書体 (src/assets/fonts/) に入れる字の一覧を作る。
// トップで使う字 (top) と、ほかのページだけで使う字 (rest) の 2 つに分け、要るほうだけ読ませる。
//   npm run build && npm run fonts:chars   … 一覧 (chars-*.txt) と shippori-kumi.css を書き直す。続けて kumi/tools/subset.py で書体を作る
//   npm run build && npm run fonts:check   … 書体に無い字がページに出ていないか確かめる (あれば終了コード 1)
// 書体に無い字は Google Fonts の同じ書体で出る。読めなくはならないが、その字だけ詰まらない。
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const dir = join(root, 'src/assets/fonts');
const lists = { top: join(dir, 'chars-top.txt'), rest: join(dir, 'chars-rest.txt') };
const pages = readdirSync(join(root, 'dist'), { recursive: true }).filter((p) => p.endsWith('.html') && !/^en[/.]/.test(p));
const charsOf = (p) =>
  [...readFileSync(join(root, 'dist', p), 'utf8').replace(/<(script|style)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, '')].filter((c) => c > ' ');

const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => String.fromCodePoint(a + i));
// 文言を直すたびに作り直さずに済むよう、英数字・かな・約物は使っていなくても入れる
const always = [...range(0x20, 0x7e), ...range(0x3001, 0x301c), ...range(0x3041, 0x3096), ...range(0x30a1, 0x30fe), ...'！？（）：；％＆／＋＝～…―—–“”‘’・「」'];
const used = pages.flatMap(charsOf);

if (process.argv.includes('--check')) {
  const have = new Set(Object.values(lists).map((f) => readFileSync(f, 'utf8')).join(''));
  const missing = [...new Set(used)].filter((c) => !have.has(c));
  if (missing.length) {
    console.error(`書体に無い字: ${missing.join(' ')}`);
    process.exit(1);
  }
  console.log('ページの字はすべて書体に入っている');
} else {
  const top = new Set([...always, ...charsOf('index.html')]);
  const sets = { top: [...top].sort(), rest: [...new Set(used)].filter((c) => !top.has(c)).sort() };
  let css = '/* scripts/font-chars.mjs が書き出す。手で直さない。ここに無い字は Google Fonts の同じ書体で出る */\n';
  for (const [name, chars] of Object.entries(sets)) {
    writeFileSync(lists[name], chars.join(''));
    const range = chars.map((c) => `U+${c.codePointAt(0).toString(16).toUpperCase()}`).join(',');
    for (const weight of [500, 600]) {
      css += `@font-face{font-family:'Shippori Kumi';font-weight:${weight};font-display:swap;src:url('./shippori-kumi-${weight}-${name}.woff2') format('woff2');unicode-range:${range}}\n`;
    }
    console.log(`${name}: ${chars.length} 字`);
  }
  writeFileSync(join(dir, 'shippori-kumi.css'), css);
}
