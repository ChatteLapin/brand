import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { get, randomLetters, submit, type Database } from '../site/contact/operations.ts';
import worker from './worker.ts';

const sqlite = new DatabaseSync(':memory:');
sqlite.exec(readFileSync(new URL('../site/contact/migrations/0001_contact.sql', import.meta.url), 'utf8'));
type Bound = { run(): Promise<{ meta: { changes: number } }> };
const prepare = (sql: string, args: never[] = []): unknown => ({
  bind: (...next: never[]) => prepare(sql, next),
  first: async () => sqlite.prepare(sql).get(...args) ?? null,
  all: async () => ({ results: sqlite.prepare(sql).all(...args) }),
  run: async () => ({ meta: { changes: Number(sqlite.prepare(sql).run(...args).changes) } }),
});
const DB = { prepare, batch: async (all: Bound[]) => { const out = []; for (const one of all) out.push(await one.run()); return out; } } as unknown as Database;

const RSA = { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' };
const pair = await crypto.subtle.generateKey(RSA, true, ['sign', 'verify']);
const jwk = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'k' };
globalThis.fetch = (async () => Response.json({ keys: [jwk] })) as typeof fetch;
const b64 = (v: unknown): string => Buffer.from(JSON.stringify(v)).toString('base64url');
const text = `${b64({ alg: 'RS256', kid: 'k' })}.${b64({ iss: 'https://team.cloudflareaccess.com', aud: ['aud'], email: 'owner@example.com', exp: Date.now() / 1000 + 600 })}`;
const jwt = `${text}.${Buffer.from(await crypto.subtle.sign(RSA.name, pair.privateKey, Buffer.from(text))).toString('base64url')}`;

const O = 'https://admin.example';
const ask = (path: string, body?: Record<string, string>): Promise<Response> =>
  worker.fetch(new Request(`${O}/contact${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'cf-access-jwt-assertion': jwt, origin: O },
    body: body && new URLSearchParams(body),
  }), { DB, ACCESS_TEAM: 'team.cloudflareaccess.com', ACCESS_AUD: 'aud' });

async function fresh(): Promise<string> {
  const done = await submit(DB, { key: randomLetters(20), topic: 'other', service: '', locale: 'ja', message: '試し' }, Date.now());
  assert.ok(done.ok);
  return done.data.id;
}
const read = async (id: string) => { const c = await get(DB, { kind: 'owner' }, id); assert.ok(c.ok); return c.data; };
const area = (page: string, name: string): string => page.match(new RegExp(`<textarea[^>]*name="${name}"[^>]*>([^<]*)`))![1]!;

test('状態を変えても、 書きかけの返事とメモが残る', async () => {
  const id = await fresh();
  const res = await ask(`/${id}/status`, { status: 'checking', seen: '1', message: '1 行目\r\n2 行目', memo: '覚え' });
  const page = await res.text();
  assert.equal(res.status, 200);
  assert.equal(area(page, 'message'), '1 行目\n2 行目');
  assert.equal(area(page, 'memo'), '覚え');
  const c = await read(id);
  assert.deepEqual([c.status, c.memo, c.messages.length], ['checking', '', 1]);
});

test('メモを保存しても返事が、 返事を出してもメモが残る', async () => {
  const id = await fresh();
  assert.equal(area(await (await ask(`/${id}/memo`, { memo: '覚え', message: '書きかけ' })).text(), 'message'), '書きかけ');
  assert.equal((await read(id)).memo, '覚え');
  const page = await (await ask(`/${id}/reply`, { rid: crypto.randomUUID(), seen: '1', message: '返事', memo: '覚え 2' })).text();
  assert.deepEqual([area(page, 'message'), area(page, 'memo')], ['', '覚え 2']);
  const c = await read(id);
  assert.deepEqual([c.status, c.memo, c.messages.length], ['replied', '覚え', 2]);
});

test('書きかけが無ければ、 今までどおり 1 件の画面へ移る', async () => {
  const id = await fresh();
  const res = await ask(`/${id}/status?tab=all`, { status: 'checking', seen: '1', message: '', memo: '' });
  assert.deepEqual([res.status, res.headers.get('location')], [303, `${O}/contact/${id}?tab=all`]);
  assert.equal((await ask(`/${id}/status`)).status, 303);
});

test('相手の続きが先に届いていたら、 何も変えず、 書いたものを残す', async () => {
  const id = await fresh();
  const res = await ask(`/${id}/reply`, { rid: crypto.randomUUID(), seen: '0', message: '返事', memo: '覚え' });
  const page = await res.text();
  assert.deepEqual([res.status, area(page, 'message'), area(page, 'memo')], [409, '返事', '覚え']);
  assert.equal((await read(id)).messages.length, 1);
});

test('返事を出すまで、 状態に「返事済み」を出さない', async () => {
  const id = await fresh();
  assert.doesNotMatch(await (await ask(`/${id}`)).text(), /value="replied"/);
  await ask(`/${id}/reply`, { rid: crypto.randomUUID(), seen: '1', message: '返事', memo: '' });
  assert.match(await (await ask(`/${id}`)).text(), /value="replied" selected/);
});

test('Enter で書きかけの返事が出ないよう、 フォームの最初のボタンは使えない', async () => {
  const page = await (await ask(`/${await fresh()}`)).text();
  assert.match(page.match(/<button[^>]*>/)![0], / disabled/);
});

test('画面の中の行き先は、 どれも道順の設定に当てはまる', async () => {
  // Cloudflare の道順は ? の後ろも含めて比べる。 * は何文字でもよい
  const routes = [...readFileSync(new URL('./wrangler.jsonc', import.meta.url), 'utf8').matchAll(/"pattern": "admin\.orz\.cc([^"]*)"/g)].map((m) => m[1]!);
  assert.ok(routes.length > 0);
  const reach = (path: string): boolean => routes.some((r) => (r.endsWith('*') ? path.startsWith(r.slice(0, -1)) : path === r));
  const id = await fresh();
  const pages = [await (await ask('')).text(), await (await ask('/?tab=all')).text(), await (await ask(`/${id}?tab=closed`)).text()];
  const links = pages.flatMap((p) => [...p.matchAll(/(?:href|action|formaction)="([^"]*)"/g)].map((m) => m[1]!));
  const gone = await ask(`/${id}/delete?tab=all`, {});
  links.push(gone.headers.get('location')!.replace(O, ''));
  assert.ok(links.length > 10);
  assert.deepEqual(links.filter((l) => !reach(l)), []);
});
