import assert from 'node:assert/strict';
import { test } from 'node:test';
import { onRequest } from '../../functions/api/contact/[[path]].ts';

const never = new Proxy({}, { get: () => { throw new Error('D1 に触った'); } }) as never;
const ask = (url: string, env: object, init?: RequestInit) =>
  onRequest({ request: new Request(url, init), env, params: { path: new URL(url).pathname.split('/').slice(3) }, waitUntil: () => {} });

test('公式サイトの住所のほかは、 D1 に触る前に断る', async () => {
  for (const host of ['example.pages.dev', 'x.example.pages.dev', 'chattelapin.orz.cc.example', 'www.chattelapin.orz.cc']) {
    const origin = `https://${host}`;
    assert.equal((await ask(`${origin}/api/contact/mine`, { DB: never })).status, 404, host);
    const sent = await ask(`${origin}/api/contact`, { DB: never, TURNSTILE_SECRET: 'x' }, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: '{}' });
    assert.equal(sent.status, 404, host);
  }
});

test('公式サイトの住所では、 用意ができていなければ 503', async () => {
  assert.equal((await ask('https://chattelapin.orz.cc/api/contact/mine', {})).status, 503);
});
