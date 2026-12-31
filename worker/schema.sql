-- 시간표 저장 (Cloudflare D1). 한 줄뿐
CREATE TABLE IF NOT EXISTS timetable (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  rows TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
