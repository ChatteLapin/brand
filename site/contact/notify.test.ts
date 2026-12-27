import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tellOwner } from './notify.ts';

const HOOK = `https://discord.com/api/webhooks/${'1'.repeat(18)}/dummy-token`;

test('全員に知らせ、 その 1 件を開くリンクを付ける', async () => {
  const sent: { url: string; body: any }[] = [];
  const fetch = async (url: string, init: { body?: unknown }) => {
    sent.push({ url, body: JSON.parse(String(init.body)) });
    return { status: 204, headers: { get: () => null }, text: async () => '' };
  };
  await tellOwner(HOOK, 'ABCD2345', true, { fetch });
  await tellOwner(HOOK, 'ABCD2345', false, { fetch });
  assert.equal(sent.length, 2);
  for (const { url, body } of sent) {
    // これが無いと、 Discord はボタンを黙って落とす
    assert.equal(new URL(url).searchParams.get('with_components'), 'true');
    assert.match(body.content, /^@everyone /);
    assert.equal(body.components[0].components[0].url, 'https://admin.orz.cc/contact/ABCD2345');
    assert.deepEqual(body.allowed_mentions, { parse: ['everyone'] });
  }
  assert.notEqual(sent[0]!.body.content, sent[1]!.body.content);
});

test('送れなくても受け付けは止めず、 送り先をログに出さない', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  await tellOwner(HOOK, 'ABCD2345', true, { fetch: async () => { throw new Error(HOOK); } });
  await tellOwner('https://example.com/x', 'ABCD2345', true);
  assert.equal(log.mock.callCount(), 2);
  assert.doesNotMatch(JSON.stringify(log.mock.calls.map((c) => c.arguments)), /token|example/);
});
