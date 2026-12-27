// お問合せの操作。 入口 (公式サイトの /api/contact と、 管理の画面) はどちらもここを呼ぶ
// 文と HTTP の形は返さない。 断るときは理由の名前だけを返す

/** D1 のうち、 ここで使う分だけ */
export interface Statement {
  bind(...values: unknown[]): Statement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta: { changes?: number } }>;
}
export interface Database {
  prepare(sql: string): Statement;
  batch(statements: Statement[]): Promise<{ meta: { changes?: number } }[]>;
}

/** 本人は、 持っている合言葉のハッシュで見分ける。 主宰かどうかは、 管理の画面の入口が Access で確かめる */
export type Who = { kind: 'visitor'; keys: readonly string[] } | { kind: 'owner' };

export const TOPICS = ['personal', 'service', 'work', 'other'] as const;
/** どのサービスの話か。 公式サイトに載せているものだけ。 サービスの側からは /contact?service=erg の形でリンクする */
export const SERVICES: Readonly<Record<string, string>> = { talent: 'Talent', ducat: 'ducat', kan: 'kan', erg: 'erg' };
/** 一覧に無い名前は、 無かったことにする */
export const knownService = (raw: unknown): string => (typeof raw === 'string' && Object.hasOwn(SERVICES, raw) ? raw : '');
export const STATUSES = ['received', 'checking', 'replied', 'closed'] as const;
export type Status = (typeof STATUSES)[number];

export type Reason = 'invalid' | 'not_found' | 'owner_only' | 'busy' | 'full' | 'conflict' | 'changed';
export type Result<T> = { ok: true; data: T } | { ok: false; reason: Reason };

export interface Message { author: 'visitor' | 'owner'; body: string; at: number }
export interface Case {
  id: string;
  topic: string;
  /** SERVICES の名前。 選んでいなければ空 */
  service: string;
  locale: string;
  status: Status;
  created_at: number;
  updated_at: number;
  closed_at: number | null;
  /** 自動で消える時刻。 完了していなければ null */
  deletes_at: number | null;
  messages: Message[];
}
export type AdminCase = Case & { memo: string };

const DAY = 86_400_000;
export const KEEP_DAYS = 90;
/** 返事のあと、 これだけやり取りが無ければ完了にする (置いたままの内容を残し続けないため) */
export const QUIET_DAYS = 30;
export const MAX_BODY = 4000;
const MAX_MESSAGES = 50;
const MAX_NEW_PER_DAY = 200;

// 読み違えやすい 0 O 1 I L U を除いた 30 字。 20 桁で約 98 ビット
const LETTERS = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
const KEY = /^[2-9A-HJKMNP-TV-Z]{20}$/;
const RID = /^[0-9a-f-]{36}$/;

const no = (reason: Reason): { ok: false; reason: Reason } => ({ ok: false, reason });
const yes = <T>(data: T): Result<T> => ({ ok: true, data });

export function randomLetters(length: number): string {
  let out = '';
  while (out.length < length) {
    for (const b of crypto.getRandomValues(new Uint8Array(length))) {
      if (b < 240 && out.length < length) out += LETTERS[b % 30]; // 240 以上を捨てて偏りをなくす
    }
  }
  return out;
}

/** 書き写した合言葉を、 比べられる形にそろえる。 形が違えば null */
export function normalizeKey(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length > 100) return null;
  const key = raw.normalize('NFKC').toUpperCase().replace(/[^0-9A-Z]/g, '');
  return KEY.test(key) ? key : null;
}

export async function hashKey(key: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`contact:${key}`));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** フォームの改行 (CRLF) をそろえてから、 長さを見る */
const tidy = (raw: string): string => raw.replace(/\r\n?/g, '\n').trim();

function cleanBody(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const body = tidy(raw);
  return body && body.length <= MAX_BODY ? body : null;
}

type Row = Omit<AdminCase, 'messages' | 'deletes_at'> & { key_hash: string };

async function find(db: Database, who: Who, id: unknown): Promise<Row | null> {
  if (typeof id !== 'string') return null;
  const row = await db.prepare('SELECT * FROM cases WHERE id = ?').bind(id).first<Row>();
  // 無い番号と、 人の番号は、 同じ返事にする
  return row && (who.kind === 'owner' || who.keys.includes(row.key_hash)) ? row : null;
}

async function view(db: Database, row: Row): Promise<Case> {
  const { results } = await db
    .prepare('SELECT author, body, at FROM messages WHERE case_id = ? ORDER BY at, rowid').bind(row.id).all<Message>();
  // 内部メモと合言葉のハッシュを混ぜないよう、 出す項目を 1 つずつ書く
  return {
    id: row.id, topic: row.topic, service: row.service, locale: row.locale, status: row.status,
    created_at: row.created_at, updated_at: row.updated_at, closed_at: row.closed_at,
    deletes_at: row.closed_at === null ? null : row.closed_at + KEEP_DAYS * DAY,
    messages: results.map(({ author, body, at }) => ({ author, body, at })),
  };
}

/** contact.submit。 合言葉は送る側のブラウザが作るので、 同じ合言葉での送り直しは 1 件になる */
export async function submit(
  db: Database,
  input: { key: unknown; topic: unknown; service?: unknown; locale: unknown; message: unknown },
  now: number,
): Promise<Result<{ id: string; created: boolean }>> {
  const key = normalizeKey(input.key);
  const body = cleanBody(input.message);
  const topic = TOPICS.find((t) => t === input.topic);
  const service = knownService(input.service);
  if (!key || !body || !topic) return no('invalid');
  const hash = await hashKey(key);
  const existing = async (): Promise<Result<{ id: string; created: boolean }> | null> => {
    const row = await db.prepare(
      "SELECT c.id, c.topic, c.service, m.body FROM cases c LEFT JOIN messages m ON m.case_id = c.id AND m.rid = 'first' WHERE c.key_hash = ?",
    ).bind(hash).first<{ id: string; topic: string; service: string; body: string | null }>();
    if (!row) return null;
    return row.topic === topic && row.service === service && row.body === body ? yes({ id: row.id, created: false }) : no('conflict');
  };
  const before = await existing();
  if (before) return before;
  const today = await db.prepare('SELECT COUNT(*) AS n FROM cases WHERE created_at > ?').bind(now - DAY).first<{ n: number }>();
  if ((today?.n ?? 0) >= MAX_NEW_PER_DAY) return no('busy');
  const id = randomLetters(8);
  try {
    await db.batch([
      db.prepare('INSERT INTO cases (id, key_hash, topic, service, locale, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(id, hash, topic, service, input.locale === 'en' ? 'en' : 'ja', now, now),
      db.prepare("INSERT INTO messages (case_id, rid, author, body, at) VALUES (?, 'first', 'visitor', ?, ?)").bind(id, body, now),
    ]);
  } catch (e) {
    // 同時に届いた送り直し
    const raced = await existing();
    if (raced) return raced;
    throw e;
  }
  return yes({ id, created: true });
}

/** contact.mine。 持っている合言葉で開けるものを、 新しい順に */
export async function mine(db: Database, keys: readonly string[]): Promise<Case[]> {
  if (keys.length === 0) return [];
  const { results } = await db
    .prepare(`SELECT * FROM cases WHERE key_hash IN (${keys.map(() => '?').join(',')}) ORDER BY updated_at DESC`)
    .bind(...keys).all<Row>();
  return Promise.all(results.map((row) => view(db, row)));
}

/** contact.write。 本人なら続き、 主宰なら返事。 主宰は、 見ていた件数 (seen) を添える。 その間に続きが来ていたら書かない */
export async function write(
  db: Database, who: Who, input: { id: unknown; rid: unknown; message: unknown; seen?: unknown }, now: number,
): Promise<Result<{ written: boolean }>> {
  const row = await find(db, who, input.id);
  if (!row) return no('not_found');
  const body = cleanBody(input.message);
  if (!body || typeof input.rid !== 'string' || !RID.test(input.rid)) return no('invalid');
  const same = await db.prepare('SELECT body FROM messages WHERE case_id = ? AND rid = ?').bind(row.id, input.rid).first<{ body: string }>();
  if (same) return same.body === body ? yes({ written: false }) : no('conflict');
  const owner = who.kind === 'owner';
  // 数えてから書くまでの間に割り込まれないよう、 条件ごと 1 つの文で書く
  const [added] = await db.batch([
    db.prepare(
      `INSERT OR IGNORE INTO messages (case_id, rid, author, body, at) SELECT ?, ?, ?, ?, ?
       WHERE (SELECT COUNT(*) FROM messages WHERE case_id = ?) ${owner ? '=' : '<'} ?`,
    ).bind(row.id, input.rid, who.kind, body, now, row.id, owner ? Number(input.seen) : MAX_MESSAGES),
    // 完了したあとに続きが来たら、 開き直す
    db.prepare(
      `UPDATE cases SET status = ${owner ? "'replied'" : "CASE status WHEN 'received' THEN 'received' ELSE 'checking' END"}, updated_at = ?, closed_at = NULL
       WHERE id = ? AND EXISTS (SELECT 1 FROM messages WHERE case_id = ? AND rid = ? AND at = ?)`,
    ).bind(now, row.id, row.id, input.rid, now),
  ]);
  return added?.meta.changes ? yes({ written: true }) : no(owner ? 'changed' : 'full');
}

/** contact.status。 本人は完了にだけできる。 主宰は seen を添える (読んでいない続きを、 完了にしないため) */
export async function setStatus(
  db: Database, who: Who, input: { id: unknown; status: unknown; seen?: unknown }, now: number,
): Promise<Result<null>> {
  const status = STATUSES.find((s) => s === input.status);
  if (!status) return no('invalid');
  if (who.kind === 'visitor' && status !== 'closed') return no('owner_only');
  const row = await find(db, who, input.id);
  if (!row) return no('not_found');
  if (row.status === status) return yes(null);
  const owner = who.kind === 'owner';
  const done = await db.prepare(
    `UPDATE cases SET status = ?, updated_at = ?, closed_at = ? WHERE id = ?${owner ? ' AND (SELECT COUNT(*) FROM messages WHERE case_id = cases.id) = ?' : ''}`,
  ).bind(status, now, status === 'closed' ? now : null, row.id, ...(owner ? [Number(input.seen)] : [])).run();
  return done.meta.changes ? yes(null) : no(owner ? 'changed' : 'not_found');
}

/** contact.delete */
export async function remove(db: Database, who: Who, id: unknown): Promise<Result<null>> {
  const row = await find(db, who, id);
  if (!row) return no('not_found');
  await db.batch([
    db.prepare('DELETE FROM messages WHERE case_id = ?').bind(row.id),
    db.prepare('DELETE FROM cases WHERE id = ?').bind(row.id),
  ]);
  return yes(null);
}

export type ListItem = { id: string; topic: string; service: string; locale: string; status: Status; created_at: number; updated_at: number; closed_at: number | null; first: string };

/** contact.list (主宰だけ)。 待たせている順 */
export async function list(db: Database, who: Who, filter: 'open' | 'closed' | 'all'): Promise<Result<ListItem[]>> {
  if (who.kind !== 'owner') return no('owner_only');
  const where = filter === 'all' ? '' : filter === 'closed' ? "WHERE c.status = 'closed'" : "WHERE c.status != 'closed'";
  const { results } = await db.prepare(
    `SELECT c.id, c.topic, c.service, c.locale, c.status, c.created_at, c.updated_at, c.closed_at, substr(m.body, 1, 60) AS first
     FROM cases c LEFT JOIN messages m ON m.case_id = c.id AND m.rid = 'first' ${where}
     ORDER BY CASE c.status WHEN 'received' THEN 0 WHEN 'checking' THEN 1 WHEN 'replied' THEN 2 ELSE 3 END, c.updated_at LIMIT 200`,
  ).all<ListItem>();
  return yes(results);
}

/** contact.get (主宰だけ)。 内部メモつき */
export async function get(db: Database, who: Who, id: unknown): Promise<Result<AdminCase>> {
  if (who.kind !== 'owner') return no('owner_only');
  const row = await find(db, who, id);
  return row ? yes({ ...(await view(db, row)), memo: row.memo }) : no('not_found');
}

/** contact.memo (主宰だけ) */
export async function setMemo(db: Database, who: Who, input: { id: unknown; memo: unknown }): Promise<Result<null>> {
  if (who.kind !== 'owner') return no('owner_only');
  const memo = typeof input.memo === 'string' ? tidy(input.memo) : null;
  if (memo === null || memo.length > MAX_BODY) return no('invalid');
  const done = await db.prepare('UPDATE cases SET memo = ? WHERE id = ?').bind(memo, input.id).run();
  return done.meta.changes ? yes(null) : no('not_found');
}

/** contact.expire (1 日 1 回)。 静かになったものを完了にし、 完了から 90 日のものを消す */
export async function expire(db: Database, now: number): Promise<void> {
  const old = now - KEEP_DAYS * DAY;
  await db.batch([
    db.prepare("UPDATE cases SET status = 'closed', closed_at = ?, updated_at = ? WHERE status = 'replied' AND updated_at <= ?").bind(now, now, now - QUIET_DAYS * DAY),
    db.prepare('DELETE FROM messages WHERE case_id IN (SELECT id FROM cases WHERE closed_at <= ?)').bind(old),
    db.prepare('DELETE FROM cases WHERE closed_at <= ?').bind(old),
  ]);
}
