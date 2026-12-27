// お問合せの入口 (Cloudflare Pages Functions)。 決まりごとは ../../../site/contact/operations.ts
// 中身・合言葉・接続元は、 ログに出さない
import { hashKey, mine, normalizeKey, remove, setStatus, submit, write, type Database, type Reason, type Result } from '../../../site/contact/operations.ts';

interface Env {
  DB?: Database;
  /** 秘密。 無ければ新しいお問合せを受けない */
  TURNSTILE_SECRET?: string;
  /** 秘密。 主宰へ「届いた」とだけ知らせる先。 無ければ知らせない */
  NOTIFY_WEBHOOK?: string;
}
interface Context {
  request: Request;
  env: Env;
  params: { path?: string[] };
  waitUntil(work: Promise<unknown>): void;
}

/** 受ける住所。 *.pages.dev から入ると、 orz.cc に掛けた回数の制限を通らない。 localhost は手元の確かめ用 */
const HOSTS = ['chattelapin.orz.cc', 'localhost'];
const COOKIE = '__Host-contact';
const COOKIE_DAYS = 180;
const MAX_KEYS = 10;
const MAX_REQUEST = 32_768;

const STATUS: Record<Reason, number> = { invalid: 400, not_found: 404, owner_only: 403, busy: 429, full: 409, conflict: 409, changed: 409 };

function json(status: number, body: unknown, keys?: string[]): Response {
  const headers = new Headers({
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'x-robots-tag': 'noindex',
  });
  if (keys) {
    const age = keys.length ? COOKIE_DAYS * 86_400 : 0;
    headers.set('set-cookie', `${COOKIE}=${keys.join('.')}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`);
  }
  return new Response(JSON.stringify(body), { status, headers });
}

function savedKeys(request: Request): string[] {
  const raw = request.headers.get('cookie')?.split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1) ?? '';
  return raw.split('.').map(normalizeKey).filter((k): k is string => k !== null).slice(0, MAX_KEYS);
}

const withKey = (keys: string[], key: string): string[] => [key, ...keys.filter((k) => k !== key)].slice(0, MAX_KEYS);

async function human(env: Env, request: Request, token: unknown): Promise<boolean> {
  if (typeof token !== 'string' || !token || token.length > 2048) return false;
  const body = new FormData();
  body.set('secret', env.TURNSTILE_SECRET!);
  body.set('response', token);
  const ip = request.headers.get('cf-connecting-ip');
  if (ip) body.set('remoteip', ip);
  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body, signal: AbortSignal.timeout(8000) });
  return res.ok && ((await res.json()) as { success?: boolean }).success === true;
}

/** 中身も用件も書かない。 失敗しても、 受け付けは済んでいる */
async function tellOwner(url: string): Promise<void> {
  try {
    await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ content: 'お問合せに新しい書き込みがあります。', allowed_mentions: { parse: [] } }),
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    console.error('contact: 知らせを送れない');
  }
}

export async function onRequest({ request, env, params, waitUntil }: Context): Promise<Response> {
  try {
    if (!HOSTS.includes(new URL(request.url).hostname)) return json(404, { error: 'not_found' });
    if (!env.DB) return json(503, { error: 'unavailable' });
    const db = env.DB;
    const path = (params.path ?? []).join('/');
    const saved = savedKeys(request);

    if (request.method === 'GET' && path === 'mine') {
      const cases = await mine(db, await Promise.all(saved.map(hashKey)));
      // 見に来るたびに、 覚えておく期限を延ばす
      return json(200, { cases }, cases.length ? saved : undefined);
    }
    if (request.method !== 'POST') return json(405, { error: 'method' });
    // ほかの *.orz.cc からの要求も断る (SameSite では止まらない)
    if (request.headers.get('origin') !== new URL(request.url).origin) return json(403, { error: 'origin' });
    if (!request.headers.get('content-type')?.startsWith('application/json')) return json(415, { error: 'type' });
    if (Number(request.headers.get('content-length')) > MAX_REQUEST) return json(413, { error: 'invalid' });
    const text = await request.text();
    if (text.length > MAX_REQUEST) return json(413, { error: 'invalid' });
    let input: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error();
      input = parsed as Record<string, unknown>;
    } catch {
      return json(400, { error: 'invalid' });
    }

    const now = Date.now();
    const given = normalizeKey(input.key);

    if (path === '') {
      if (!env.TURNSTILE_SECRET) return json(503, { error: 'unavailable' });
      if (!(await human(env, request, input.token))) return json(403, { error: 'human' });
      const done = await submit(db, { key: input.key, topic: input.topic, service: input.service, locale: input.locale, message: input.message }, now);
      if (!done.ok) return json(STATUS[done.reason], { error: done.reason });
      if (done.data.created && env.NOTIFY_WEBHOOK) waitUntil(tellOwner(env.NOTIFY_WEBHOOK));
      return json(200, { id: done.data.id }, withKey(saved, given!));
    }
    // 合言葉で開く。 save が false なら、 このブラウザに覚えさせない
    if (path === 'open') {
      if (!given) return json(404, { error: 'not_found' });
      const cases = await mine(db, [await hashKey(given)]);
      if (cases.length === 0) return json(404, { error: 'not_found' });
      return json(200, { cases }, input.save === true ? withKey(saved, given) : undefined);
    }
    if (path === 'forget') {
      if (!given) return json(400, { error: 'invalid' });
      return json(200, {}, saved.filter((k) => k !== given));
    }

    const held = given ? [given] : saved;
    const who = { kind: 'visitor' as const, keys: await Promise.all(held.map(hashKey)) };
    let result: Result<{ written: boolean } | null>;
    if (path === 'write') result = await write(db, who, { id: input.id, rid: input.rid, message: input.message }, now);
    else if (path === 'close') result = await setStatus(db, who, { id: input.id, status: 'closed' }, now);
    else if (path === 'delete') result = await remove(db, who, input.id);
    else return json(404, { error: 'not_found' });
    if (!result.ok) return json(STATUS[result.reason], { error: result.reason });
    if (result.data?.written && env.NOTIFY_WEBHOOK) waitUntil(tellOwner(env.NOTIFY_WEBHOOK));
    return json(200, { cases: await mine(db, who.keys) });
  } catch (e) {
    console.error('contact: 失敗', e instanceof Error ? e.name : 'unknown');
    return json(500, { error: 'unavailable' });
  }
}
