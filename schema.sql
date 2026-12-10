-- Baton: one row per project, many entries per project.
CREATE TABLE IF NOT EXISTS projects (
  slug       TEXT PRIMARY KEY,           -- "courier", "school", "music"
  brief      TEXT NOT NULL DEFAULT '',   -- living summary: goal, current state, next step
  brief_by   TEXT,                       -- which assistant (or "me") last wrote the brief
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL            -- last time anything in this project changed
);

CREATE TABLE IF NOT EXISTS entries (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  project    TEXT NOT NULL REFERENCES projects(slug) ON DELETE CASCADE,
  kind       TEXT NOT NULL,              -- progress | decision | todo | note | question
  text       TEXT NOT NULL,
  source     TEXT,                       -- "Claude", "ChatGPT", "Grok", "me"
  done       INTEGER NOT NULL DEFAULT 0, -- for todos and questions
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS entries_project_time ON entries (project, created_at DESC);
