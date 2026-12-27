-- お問合せ。 合言葉そのものは持たず、 ハッシュだけを置く
CREATE TABLE cases (
  id TEXT PRIMARY KEY,
  key_hash TEXT NOT NULL UNIQUE,
  topic TEXT NOT NULL,
  service TEXT NOT NULL DEFAULT '',
  locale TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'received',
  memo TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  closed_at INTEGER
);
CREATE INDEX cases_status ON cases (status, updated_at);
CREATE INDEX cases_created ON cases (created_at);
CREATE TABLE messages (
  case_id TEXT NOT NULL REFERENCES cases (id) ON DELETE CASCADE,
  rid TEXT NOT NULL,
  author TEXT NOT NULL,
  body TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (case_id, rid)
);
