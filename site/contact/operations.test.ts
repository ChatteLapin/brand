import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import * as op from './operations.ts';

/** D1 の形をした、 手元の SQLite */
function open(): op.Database {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('./migrations/0001_contact.sql', import.meta.url), 'utf8'));
  const prepare = (sql: string, args: any[] = []): op.Statement => ({
    bind: (...v) => prepare(sql, v),
    first: async <T>() => (db.prepare(sql).get(...args) as T) ?? null,
    all: async <T>() => ({ results: db.prepare(sql).all(...args) as T[] }),
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } }),
  });
  return {
    prepare: (sql) => prepare(sql),
    batch: async (all) => {
      db.exec('BEGIN');
      try {
        const out = [];
        for (const s of all) out.push(await s.run());
        db.exec('COMMIT');
        return out;
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
  };
}
const DAY = 86_400_000;
const T0 = Date.UTC(2027, 0, 1);
const owner = { kind: 'owner' } as const;
const rid = () => crypto.randomUUID();
async function start(db: op.Database, message = 'こんにちは') {
  const key = op.randomLetters(20);
  const r = await op.submit(db, { key, topic: 'service', locale: 'ja', message }, T0);
  assert.ok(r.ok);
  return { key, id: r.data.id, who: { kind: 'visitor' as const, keys: [await op.hashKey(key)] } };
}

test('合言葉は、 書き写した形でも同じになる', () => {
  const key = op.randomLetters(20);
  assert.equal(op.normalizeKey(` ${key.match(/.{4}/g)!.join('-').toLowerCase()}\n`), key);
  assert.equal(op.normalizeKey('短い'), null);
  assert.equal(op.normalizeKey(undefined), null);
});

test('送り直しは 1 件。 中身が違えば断る', async () => {
  const db = open();
  const a = await start(db);
  const again = await op.submit(db, { key: a.key, topic: 'service', locale: 'ja', message: 'こんにちは' }, T0 + 1);
  assert.deepEqual(again, { ok: true, data: { id: a.id, created: false } });
  assert.deepEqual(await op.submit(db, { key: a.key, topic: 'service', locale: 'ja', message: '別' }, T0), { ok: false, reason: 'conflict' });
});

test('人のお問合せは、 読めず・書けず・消せない', async () => {
  const db = open();
  const a = await start(db);
  const b = await start(db);
  assert.deepEqual((await op.mine(db, b.who.keys)).map((c) => c.id), [b.id]);
  assert.deepEqual(await op.mine(db, []), []);
  for (const r of [
    await op.write(db, b.who, { id: a.id, rid: rid(), message: 'x' }, T0),
    await op.setStatus(db, b.who, { id: a.id, status: 'closed' }, T0),
    await op.remove(db, b.who, a.id),
  ]) assert.deepEqual(r, { ok: false, reason: 'not_found' });
  assert.equal((await op.mine(db, a.who.keys)).length, 1);
  assert.deepEqual(await op.list(db, a.who, 'all'), { ok: false, reason: 'owner_only' });
  assert.deepEqual(await op.get(db, a.who, a.id), { ok: false, reason: 'owner_only' });
  assert.deepEqual(await op.setMemo(db, a.who, { id: a.id, memo: 'x' }), { ok: false, reason: 'owner_only' });
  assert.deepEqual(await op.setStatus(db, a.who, { id: a.id, status: 'received' }, T0), { ok: false, reason: 'owner_only' });
});

test('内部メモと合言葉のハッシュは、 本人に渡さない', async () => {
  const db = open();
  const a = await start(db);
  await op.setMemo(db, owner, { id: a.id, memo: '内緒' });
  const seen = JSON.stringify(await op.mine(db, a.who.keys));
  assert.ok(!seen.includes('内緒') && !seen.includes(a.who.keys[0]!) && !seen.includes('memo'));
  const full = await op.get(db, owner, a.id);
  assert.ok(full.ok && full.data.memo === '内緒');
});

test('返事・続き・完了・開き直し', async () => {
  const db = open();
  const a = await start(db);
  const r = rid();
  await op.write(db, owner, { id: a.id, rid: r, seen: 1, message: '返事' }, T0 + 1);
  await op.write(db, owner, { id: a.id, rid: r, seen: 1, message: '返事' }, T0 + 2); // 2 回押し
  let [c] = await op.mine(db, a.who.keys);
  assert.deepEqual([c!.status, c!.messages.length], ['replied', 2]);
  await op.setStatus(db, a.who, { id: a.id, status: 'closed' }, T0 + 3);
  [c] = await op.mine(db, a.who.keys);
  assert.equal(c!.deletes_at, T0 + 3 + 90 * DAY);
  await op.write(db, a.who, { id: a.id, rid: rid(), message: 'もう 1 つ' }, T0 + 4);
  [c] = await op.mine(db, a.who.keys);
  assert.deepEqual([c!.status, c!.closed_at, c!.messages.length], ['checking', null, 3]);
});

test('返事から 30 日で完了、 そこから 90 日で消える。 未対応は消えない', async () => {
  const db = open();
  const a = await start(db);
  const waiting = await start(db);
  await op.write(db, owner, { id: a.id, rid: rid(), seen: 1, message: '返事' }, T0);
  await op.expire(db, T0 + 30 * DAY - 1);
  assert.equal((await op.mine(db, a.who.keys))[0]!.status, 'replied');
  await op.expire(db, T0 + 30 * DAY);
  assert.equal((await op.mine(db, a.who.keys))[0]!.status, 'closed');
  await op.expire(db, T0 + 120 * DAY - 1);
  assert.equal((await op.mine(db, a.who.keys)).length, 1);
  await op.expire(db, T0 + 120 * DAY);
  assert.equal((await op.mine(db, a.who.keys)).length, 0);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM messages WHERE case_id = ?').bind(a.id).first<{ n: number }>())!.n, 0);
  assert.equal((await op.mine(db, waiting.who.keys)).length, 1);
});

test('本人が消すと、 やり取りも残らない', async () => {
  const db = open();
  const a = await start(db);
  assert.ok((await op.remove(db, a.who, a.id)).ok);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM messages').first<{ n: number }>())!.n, 0);
});

test('1 日の件数と、 1 件の書き込みに上限がある', async () => {
  const db = open();
  const a = await start(db);
  for (let i = 0; i < 49; i++) assert.ok((await op.write(db, a.who, { id: a.id, rid: rid(), message: 'x' }, T0)).ok);
  assert.deepEqual(await op.write(db, a.who, { id: a.id, rid: rid(), message: 'x' }, T0), { ok: false, reason: 'full' });
  assert.ok((await op.write(db, owner, { id: a.id, rid: rid(), seen: 50, message: '返事' }, T0)).ok);
  for (let i = 0; i < 199; i++) await start(db);
  assert.deepEqual(await op.submit(db, { key: op.randomLetters(20), topic: 'other', locale: 'en', message: 'x' }, T0), { ok: false, reason: 'busy' });
});

test('読んでいない続きがあれば、 返事も完了も止める', async () => {
  const db = open();
  const a = await start(db);
  await op.write(db, a.who, { id: a.id, rid: rid(), message: '続き' }, T0 + 1);
  for (const seen of [1, undefined]) {
    assert.deepEqual(await op.write(db, owner, { id: a.id, rid: rid(), seen, message: '返事' }, T0 + 2), { ok: false, reason: 'changed' });
    assert.deepEqual(await op.setStatus(db, owner, { id: a.id, status: 'closed', seen }, T0 + 2), { ok: false, reason: 'changed' });
  }
  const [c] = await op.mine(db, a.who.keys);
  assert.deepEqual([c!.status, c!.messages.length], ['received', 2]);
  assert.ok((await op.write(db, owner, { id: a.id, rid: rid(), seen: '2', message: '返事' }, T0 + 3)).ok);
});

test('メモは、 フォームの改行で上限を超えない', async () => {
  const db = open();
  const a = await start(db);
  assert.ok((await op.setMemo(db, owner, { id: a.id, memo: 'あ\r\n'.repeat(1999) })).ok);
});

test('サービスは、 一覧にある名前だけを残す', async () => {
  const db = open();
  const send = async (service: unknown, key = op.randomLetters(20)) => {
    const r = await op.submit(db, { key, topic: 'service', service, locale: 'ja', message: 'a' }, T0);
    return r.ok ? { key, service: (await op.mine(db, [await op.hashKey(key)]))[0]!.service } : r.reason;
  };
  const erg = await send('erg');
  assert.ok(typeof erg === 'object' && erg.service === 'erg');
  for (const other of [undefined, null, '', 'ERG', 'unknown', 'toString', '__proto__', ['erg'], 1]) {
    const r = await send(other);
    assert.ok(typeof r === 'object' && r.service === '', String(other));
  }
  // 外して送り直したら、 同じものとは見なさない
  assert.equal(await send('', erg.key), 'conflict');
  const all = await op.list(db, owner, 'all');
  assert.ok(all.ok && all.data.filter((c) => c.service === 'erg').length === 1);
});
