import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { test } from 'node:test';
import { allowed } from './access.ts';
import worker from './worker.ts';

const NOW = Date.UTC(2027, 0, 1);
const S = NOW / 1000;
const TEAM = 'team.cloudflareaccess.com';
const RSA = { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' };
const mine = await crypto.subtle.generateKey(RSA, true, ['sign', 'verify']);
const other = await crypto.subtle.generateKey(RSA, true, ['sign', 'verify']);
const jwk = { ...(await crypto.subtle.exportKey('jwk', mine.publicKey)), kid: 'k' };
const b64 = (v: unknown): string => Buffer.from(JSON.stringify(v)).toString('base64url');
const good = { iss: `https://${TEAM}`, aud: ['aud'], email: 'owner@example.com', exp: S + 60, nbf: S - 60 };

async function token(claim: object, head: object = { alg: 'RS256', kid: 'k' }, key = mine.privateKey): Promise<string> {
  const text = `${b64(head)}.${b64(claim)}`;
  return `${text}.${Buffer.from(await crypto.subtle.sign(RSA.name, key, Buffer.from(text))).toString('base64url')}`;
}
const send = (async () => Response.json({ keys: [jwk] })) as typeof fetch;
const pass = (jwt?: string, config: object = { team: TEAM, aud: 'aud' }, get = send): Promise<boolean> =>
  allowed(new Request('https://admin.example/', { headers: jwt ? { 'cf-access-jwt-assertion': jwt } : {} }), config, get, NOW);

test('正しい印を通す (aud は 1 つでも並びでも)', async () => {
  assert.equal(await pass(await token(good)), true);
  assert.equal(await pass(await token({ ...good, aud: 'aud' })), true);
});

test('ほかはどれも断る', async () => {
  const ok = await token(good);
  const [head, , sign] = ok.split('.');
  const text = `${b64({ alg: 'HS256', kid: 'k' })}.${b64(good)}`;
  const cases: Record<string, string | undefined> = {
    '印なし': undefined,
    'aud 違い': await token({ ...good, aud: ['other'] }),
    'iss 違い': await token({ ...good, iss: 'https://evil.cloudflareaccess.com' }),
    '期限切れ': await token({ ...good, exp: S - 1 }),
    'exp なし': await token({ ...good, exp: undefined }),
    'nbf が先': await token({ ...good, nbf: S + 3600 }),
    '中身の改ざん': `${head}.${b64({ ...good, email: 'x@example.com' })}.${sign}`,
    '別の鍵の署名': await token(good, undefined, other.privateKey),
    '知らない kid': await token(good, { alg: 'RS256', kid: 'z' }),
    'alg none': `${b64({ alg: 'none', kid: 'k' })}.${b64(good)}.`,
    'alg none で署名つき': await token(good, { alg: 'none', kid: 'k' }),
    'HS256': `${text}.${createHmac('sha256', JSON.stringify(jwk)).update(text).digest('base64url')}`,
    'サービストークン': await token({ ...good, email: undefined, common_name: 'svc' }),
    '壊れた印': 'a.b.c',
    '余分な部分': `${ok}.x`,
  };
  for (const [name, jwt] of Object.entries(cases)) assert.equal(await pass(jwt), false, name);
});

test('設定が欠けていたり、 形が違えば断る', async () => {
  const ok = await token(good);
  for (const config of [{}, { team: TEAM }, { team: TEAM, aud: '' }, { aud: 'aud' }, { team: 'team', aud: 'aud' }, { team: `evil.example/${TEAM}`, aud: 'aud' }]) {
    assert.equal(await pass(ok, config), false, JSON.stringify(config));
  }
});

test('設定が空の Worker は、 どの道でも何も出さない', async () => {
  const DB = new Proxy({}, { get() { throw new Error('データベースに触れた'); } }) as never;
  for (const [path, method] of [['/contact', 'GET'], ['/contact/ABCD2345', 'GET'], ['/contact/ABCD2345/delete', 'POST']] as const) {
    const res = await worker.fetch(new Request(`https://admin.example${path}`, { method, headers: { 'cf-access-jwt-assertion': await token(good) } }), { DB });
    assert.equal(res.status, 403);
  }
});

test('/contact の下だけで動く。 リンクも送り先も外へ出ない', async () => {
  const real = globalThis.fetch;
  globalThis.fetch = send;
  try {
    const row = { id: 'ABCD2345', topic: 'work', locale: 'ja', status: 'received', created_at: NOW, updated_at: NOW, closed_at: null, memo: '', first: 'a', author: 'visitor', body: 'a', at: NOW };
    const statement = { bind: () => statement, first: async () => row, all: async () => ({ results: [row] }), run: async () => ({ meta: { changes: 1 } }) } as never;
    const DB = { prepare: () => statement, batch: async () => [] } as never;
    const jwt = await token({ ...good, exp: Date.now() / 1000 + 60, nbf: undefined });
    const go = (path: string, init: RequestInit = {}) => worker.fetch(
      new Request(`https://admin.example${path}`, { ...init, headers: { 'cf-access-jwt-assertion': jwt, ...init.headers } }),
      { DB, ACCESS_TEAM: TEAM, ACCESS_AUD: 'aud' },
    );
    for (const path of ['/', '/contacts', '/contact-x', '/other/ABCD2345']) assert.equal((await go(path)).status, 404, path);
    for (const path of ['/contact', '/contact/', '/contact/ABCD2345']) {
      const res = await go(path);
      assert.equal(res.status, 200, path);
      const links = [...(await res.text()).matchAll(/(?:href|action)="([^"]*)"/g)].map((m) => m[1]!);
      assert.ok(links.length > 3 && links.every((l) => /^\/contact(?:[/?]|$)/.test(l)), links.join(' '));
    }
    const post = (origin: string) => go('/contact/ABCD2345/delete?tab=all', { method: 'POST', headers: { origin }, body: new URLSearchParams() });
    assert.equal((await post('https://evil.example')).status, 403);
    assert.equal((await post('https://admin.example')).headers.get('location'), 'https://admin.example/contact/?tab=all');
  } finally {
    globalThis.fetch = real;
  }
});
