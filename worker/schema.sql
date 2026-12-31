-- 시간표 저장 (Cloudflare D1). 한 줄뿐
CREATE TABLE IF NOT EXISTS timetable (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  rows TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 단톡
CREATE TABLE IF NOT EXISTS chat (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  admin INTEGER NOT NULL DEFAULT 0,
  text TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS chat_user ON chat (user_id, id);
