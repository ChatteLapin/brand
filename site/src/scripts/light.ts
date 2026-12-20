// 光 (朝・昼・夕・夜) の切り替え。
//
// 決まる順:
//   1. 見る人がボタンで選んだ光 (localStorage に覚える。「自動」で忘れる)
//   2. 端末がダークモードなら、いつでも夜
//   3. それ以外は、見る人の時刻 (5 時〜朝 / 10 時〜昼 / 16 時〜夕 / 19 時〜夜)
//
// 最初の 1 回は、ちらつきを防ぐために Layout.astro の <head> の中で決めている。
// 時刻の区切りを変えるときは、両方を直す。

export type Light = 'morning' | 'noon' | 'evening' | 'night';
const LIGHTS: readonly string[] = ['morning', 'noon', 'evening', 'night'];
const KEY = 'light';
const dark = window.matchMedia('(prefers-color-scheme: dark)');

function chosen(): Light | null {
  try {
    const v = localStorage.getItem(KEY);
    return v && LIGHTS.includes(v) ? (v as Light) : null;
  } catch {
    return null; // 保存が禁じられている環境では、自動だけで動かす
  }
}

function auto(): Light {
  if (dark.matches) return 'night';
  const h = new Date().getHours();
  return h >= 5 && h < 10 ? 'morning' : h >= 10 && h < 16 ? 'noon' : h >= 16 && h < 19 ? 'evening' : 'night';
}

export function currentLight(): Light {
  return (document.documentElement.dataset.light as Light) || 'noon';
}

let picked: Light | null = chosen();

function apply() {
  const light = picked ?? auto();
  const root = document.documentElement;
  const changed = root.dataset.light !== light;
  root.dataset.light = light;
  document.querySelectorAll<HTMLButtonElement>('[data-light-pick]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.lightPick === (picked ?? 'auto')));
  });
  const paper = getComputedStyle(root).getPropertyValue('--paper').trim();
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', paper);
  if (changed) document.dispatchEvent(new CustomEvent('lightchange'));
}

document.querySelectorAll<HTMLButtonElement>('[data-light-pick]').forEach((b) => {
  b.addEventListener('click', () => {
    const v = b.dataset.lightPick ?? 'auto';
    picked = LIGHTS.includes(v) ? (v as Light) : null;
    try {
      if (picked) localStorage.setItem(KEY, picked);
      else localStorage.removeItem(KEY);
    } catch {
      /* 覚えられなくても、このページの中では切り替わる */
    }
    apply();
  });
});

dark.addEventListener('change', apply);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) apply();
});
// 開いたままでも、時刻の区切りで光が移る
window.setInterval(apply, 60_000);
apply();
