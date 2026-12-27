// お問合せの管理の画面。 JavaScript を使わない、 ふつうのフォーム
import { expire, get, KEEP_DAYS, list, MAX_BODY, remove, SERVICES, setMemo, setStatus, write, type AdminCase, type Database, type ListItem, type Status } from '../site/contact/operations.ts';
import { allowed } from './access.ts';
import css from './style.ts';

export interface Env { DB: Database; ACCESS_TEAM?: string; ACCESS_AUD?: string }

/** 置き場。 同じ住所にほかの管理の画面も並ぶので、 この下だけで動く */
const BASE = '/contact';
/** 一覧。 道順の設定 (wrangler.jsonc) は ? の後ろまで見るので、 /contact?tab= の形ではこの Worker に届かない */
const listUrl = (tab: Tab): string => `${BASE}/?tab=${tab}`;
const OWNER = { kind: 'owner' } as const;
const STATUS: Record<Status, string> = { received: '未対応', checking: '対応中', replied: '返事済み', closed: '完了' };
const TOPIC: Record<string, string> = { personal: '個人情報', service: 'サービスについて', work: '仕事の相談', other: 'そのほか' };
const about = (c: { topic: string; service: string }): string => [TOPIC[c.topic], SERVICES[c.service]].filter(Boolean).join('・');
const TABS = [['open', '未完了'], ['closed', '完了'], ['all', 'すべて']] as const;
type Tab = (typeof TABS)[number][0];

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const parts = new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
function when(at: number, time = true): string {
  const p = Object.fromEntries(parts.formatToParts(at).map((x) => [x.type, x.value]));
  const thisYear = parts.formatToParts(Date.now()).find((x) => x.type === 'year')!.value;
  return `${p.year === thisYear ? '' : `${p.year}/`}${p.month}/${p.day}(${p.weekday})${time ? ` ${p.hour}:${p.minute}` : ''}`;
}
const stamp = (at: number, time = true): string => `<time datetime="${new Date(at).toISOString()}">${when(at, time)}</time>`;

function html(status: number, body: string): Response {
  return new Response(`<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>お問合せの管理</title><style>${css}</style></head>
<body><main>${body}</main></body></html>`, {
    status,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'referrer-policy': 'same-origin',
      'x-content-type-options': 'nosniff',
      'x-robots-tag': 'noindex, nofollow',
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
    },
  });
}

const waiting = (c: ListItem): string => {
  const days = Math.floor((Date.now() - c.updated_at) / 86_400_000);
  return (c.status === 'received' || c.status === 'checking') && days >= 3 ? `<b class="late">${days} 日待たせている</b>` : '';
};

const item = (c: ListItem, tab: Tab, open: string | undefined): string => `<li><a href="${BASE}/${c.id}?tab=${tab}"${c.id === open ? ' aria-current="true"' : ''}>
<span class="sub"><b>${STATUS[c.status]}</b><span>${about(c)}</span></span>
<strong>${esc(c.first)}</strong>
<span class="sub"><span>受付 ${stamp(c.created_at, false)}</span>${waiting(c)}${c.closed_at ? `<span>${stamp(c.closed_at + KEEP_DAYS * 86_400_000, false)} に消える</span>` : ''}</span></a></li>`;

/** 書きかけ。 ほかのボタンを押しても消さないように、 いっしょに送って戻す */
interface Draft { message?: string; memo?: string }
const lines = (v: FormDataEntryValue | null): string => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n') : '');

function detail(c: AdminCase, tab: Tab, draft: Draft = {}, notice = ''): string {
  const action = (name: string): string => `${BASE}/${c.id}/${name}?tab=${tab}`;
  // 返事が無いのに「返事済み」にすると、 相手の画面に、 届いていない返事があると出る
  const answered = c.status === 'replied' || c.messages.some((m) => m.author === 'owner');
  const choices = Object.entries(STATUS).filter(([v]) => v !== 'replied' || answered);
  // フォームの頭の使えないボタンは、 状態の欄で Enter を押したときに、 書きかけの返事が出ていかないようにするもの
  return `<article><h2>${about(c)}</h2>
<p class="sub"><span>${c.id.slice(0, 4)}-${c.id.slice(4)}</span><span>${c.locale === 'en' ? '英語' : '日本語'}</span><span>${STATUS[c.status]}</span></p>
<ol class="talk">${c.messages.map((m) => `<li class="${m.author}"><p class="sub"><b>${m.author === 'owner' ? 'シャラパン' : '相手'}</b>${stamp(m.at)}</p><p class="body">${esc(m.body)}</p></li>`).join('')}</ol>
${notice ? `<p class="notice" role="alert">${notice}</p>` : ''}<form method="post" action="${action('reply')}"><input type="hidden" name="rid" value="${crypto.randomUUID()}"><input type="hidden" name="seen" value="${c.messages.length}"><button disabled hidden></button>
<label for="message">返事</label><textarea id="message" name="message" rows="7" maxlength="${MAX_BODY}" required>${esc(draft.message ?? '')}</textarea>
<p class="note">相手がサイトで読みます。メールなどの知らせは出ません。</p><button class="main">返事を出す</button>
<div class="part row"><label for="status">状態</label><select id="status" name="status">${choices.map(([v, l]) => `<option value="${v}"${v === c.status ? ' selected' : ''}>${l}</option>`).join('')}</select><button formaction="${action('status')}" formnovalidate>変える</button></div>
<div class="part"><label for="memo">内部メモ (相手には見えない)</label><textarea id="memo" name="memo" rows="3" maxlength="${MAX_BODY}">${esc(draft.memo ?? c.memo)}</textarea><button formaction="${action('memo')}" formnovalidate>メモを保存</button></div></form>
<details><summary>このお問合せを消す</summary><form method="post" action="${action('delete')}"><p>相手の画面からも消え、元に戻せません。</p><button>完全に消す</button></form></details></article>`;
}

/** 一覧と、 開いている 1 件 */
async function page(db: Database, tab: Tab, id: string | undefined, status = 200, draft?: Draft, notice?: string): Promise<Response> {
  const [items, one] = await Promise.all([list(db, OWNER, tab), id ? get(db, OWNER, id) : null]);
  if (!items.ok || (one && !one.ok)) return html(404, `<h1>このお問合せはありません</h1><p><a href="${BASE}">一覧へ戻る</a></p>`);
  return html(status, `<header><h1><a href="${BASE}">お問合せ</a></h1><nav aria-label="絞り込み">${TABS.map(([t, l]) => `<a href="${listUrl(t)}"${t === tab ? ' aria-current="page"' : ''}>${l}${t === tab ? ` ${items.data.length}` : ''}</a>`).join('')}</nav></header>
<div class="cols${one ? ' has-one' : ''}"><ul class="list">${items.data.map((c) => item(c, tab, id)).join('') || '<li class="empty">ここには何もありません。</li>'}</ul>${one ? detail(one.data, tab, draft, notice) : ''}</div>`);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname !== BASE && !url.pathname.startsWith(`${BASE}/`)) return html(404, '<h1>ページがありません</h1>');
    if (!(await allowed(request, { team: env.ACCESS_TEAM, aud: env.ACCESS_AUD }))) return html(403, '<h1>入れません</h1><p>ログインし直してください。</p>');
    const tab: Tab = TABS.find(([t]) => t === url.searchParams.get('tab'))?.[0] ?? 'open';
    const [, id, action, extra] = url.pathname.slice(BASE.length).split('/');
    if (extra !== undefined) return html(404, '<h1>ページがありません</h1>');

    if (request.method === 'POST') {
      if (request.headers.get('origin') !== url.origin) return html(403, '<h1>受け付けられません</h1>');
      const form = await request.formData();
      const now = Date.now();
      const done = action === 'reply' ? await write(env.DB, OWNER, { id, rid: form.get('rid'), message: form.get('message'), seen: form.get('seen') }, now)
        : action === 'status' ? await setStatus(env.DB, OWNER, { id, status: form.get('status'), seen: form.get('seen') }, now)
        : action === 'memo' ? await setMemo(env.DB, OWNER, { id, memo: form.get('memo') })
        : action === 'delete' ? await remove(env.DB, OWNER, id)
        : null;
      if (!done) return html(404, '<h1>ページがありません</h1>');
      // 押したボタンと関係のない書きかけを、 次の画面へ持っていく
      if (action !== 'delete') {
        const now = await get(env.DB, OWNER, id);
        if (now.ok) {
          const message = lines(form.get('message'));
          const memo = lines(form.get('memo'));
          if (!done.ok) return page(env.DB, tab, id, done.reason === 'changed' ? 409 : 400, { message, memo }, done.reason === 'changed' ? 'その間に、相手から続きが届きました。まだ何も変えていません。読んでから、もう一度押してください。' : 'できませんでした。書いた内容は残っています。');
          const reply = action !== 'reply' && message.trim() !== '';
          const note = action !== 'memo' && memo !== now.data.memo;
          if (reply || note) {
            const left = [reply && '書きかけの返事はまだ出していません', note && 'メモはまだ保存していません'].filter(Boolean).join('。');
            const did = action === 'reply' ? '返事を出しました' : action === 'status' ? '状態を変えました' : 'メモを保存しました';
            return page(env.DB, tab, id, 200, { ...(reply && { message }), ...(note && { memo }) }, `${did}。${left}。`);
          }
        }
      }
      if (!done.ok) return html(400, `<h1>できませんでした</h1><p><a href="${BASE}">一覧へ戻る</a></p>`);
      return new Response(null, { status: 303, headers: { location: `${url.origin}${action === 'delete' ? listUrl(tab) : `${BASE}/${id}?tab=${tab}`}`, 'cache-control': 'no-store' } });
    }
    if (request.method !== 'GET') return html(404, '<h1>ページがありません</h1>');
    // 書きかけを戻した画面 (/<id>/status など) を開き直したときは、 その 1 件へ
    if (action !== undefined) return new Response(null, { status: 303, headers: { location: `${url.origin}${BASE}/${id}?tab=${tab}`, 'cache-control': 'no-store' } });

    return page(env.DB, tab, id);
  },
  async scheduled(_event: unknown, env: Env): Promise<void> {
    await expire(env.DB, Date.now());
  },
};
