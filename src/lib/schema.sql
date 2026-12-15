CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT,
  discipline TEXT,
  bio TEXT,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  is_admin INTEGER NOT NULL DEFAULT 0,
  email_monthly INTEGER NOT NULL DEFAULT 1,
  email_weekly INTEGER NOT NULL DEFAULT 0,
  email_review INTEGER NOT NULL DEFAULT 0,
  unsubscribe_token TEXT NOT NULL,
  share_token TEXT NOT NULL,
  share_scores INTEGER NOT NULL DEFAULT 0,
  onboarded INTEGER NOT NULL DEFAULT 0,
  last_visit_day TEXT,
  last_review_email_day TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS login_tokens (
  token_hash TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  next_path TEXT,
  expires_at TEXT NOT NULL,
  used INTEGER NOT NULL DEFAULT 0
);

-- Monthly releases. Content published in the latest published release is "new this month".
CREATE TABLE IF NOT EXISTS releases (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,          -- e.g. 2026-12
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft', -- draft | published
  published_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS lessons (
  id TEXT PRIMARY KEY,
  area TEXT NOT NULL,
  level TEXT NOT NULL,
  title TEXT NOT NULL,
  concept TEXT NOT NULL,
  examples TEXT NOT NULL,             -- JSON {discipline: text}, must include "general"
  try_it TEXT NOT NULL,
  pitfalls TEXT NOT NULL,             -- JSON string[]
  prerequisites TEXT NOT NULL DEFAULT '[]', -- JSON lesson ids
  needs_review INTEGER NOT NULL DEFAULT 0,
  date_published TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'draft', -- draft | active | retired
  release_id TEXT REFERENCES releases(id),
  retire_in_release_id TEXT REFERENCES releases(id),
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS quiz_questions (
  id TEXT PRIMARY KEY,
  lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  text TEXT NOT NULL,
  options TEXT NOT NULL,              -- JSON string[4]
  correct INTEGER NOT NULL,
  explanation TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS questions (
  id TEXT PRIMARY KEY,
  area TEXT NOT NULL,
  difficulty REAL NOT NULL,
  disciplines TEXT NOT NULL,          -- JSON tags
  topic TEXT NOT NULL,                -- short label, used in "Because you missed: ..."
  text TEXT NOT NULL,
  options TEXT NOT NULL,              -- JSON string[4]
  correct INTEGER NOT NULL,
  explanation TEXT NOT NULL,
  linked_lesson_id TEXT NOT NULL REFERENCES lessons(id),
  needs_review INTEGER NOT NULL DEFAULT 0,
  date_added TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'draft', -- draft | active | retired
  release_id TEXT REFERENCES releases(id),
  retire_in_release_id TEXT REFERENCES releases(id),
  updated_at TEXT NOT NULL
);

-- Approval log for anything flagged needs_review.
CREATE TABLE IF NOT EXISTS review_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_type TEXT NOT NULL, item_id TEXT NOT NULL,
  action TEXT NOT NULL, admin_id TEXT, note TEXT, created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS attempts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,                 -- full | retake
  area TEXT,
  started_at TEXT NOT NULL,
  completed_at TEXT NOT NULL,
  overall_score INTEGER
);
CREATE TABLE IF NOT EXISTS area_scores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  attempt_id TEXT NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
  area TEXT NOT NULL,
  theta REAL NOT NULL, se REAL NOT NULL,
  score INTEGER NOT NULL, se_points REAL NOT NULL,
  tested_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS responses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  attempt_id TEXT NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL,
  question_version INTEGER NOT NULL,
  difficulty_at_time REAL NOT NULL,
  choice INTEGER NOT NULL,
  correct INTEGER NOT NULL,
  time_ms INTEGER,
  answered_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_responses_user_q ON responses(user_id, question_id);

CREATE TABLE IF NOT EXISTS plans (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  short_message TEXT
);
CREATE TABLE IF NOT EXISTS plan_items (
  plan_id TEXT NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  lesson_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  completed_at TEXT,
  PRIMARY KEY (plan_id, position)
);
CREATE TABLE IF NOT EXISTS lesson_progress (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lesson_id TEXT NOT NULL,
  mastered_at TEXT,
  quiz_attempts INTEGER NOT NULL DEFAULT 0,
  quiz_passes INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, lesson_id)
);
CREATE TABLE IF NOT EXISTS quiz_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lesson_id TEXT NOT NULL,
  correct_count INTEGER NOT NULL, total INTEGER NOT NULL, passed INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS reviews (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  quiz_question_id TEXT NOT NULL,
  step INTEGER NOT NULL DEFAULT 1,
  next_due TEXT NOT NULL,             -- YYYY-MM-DD in the user's time zone
  correct_reviews INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active', -- active | retired
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, quiz_question_id)
);
CREATE TABLE IF NOT EXISTS activity_days (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  PRIMARY KEY (user_id, day)
);

CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  discipline TEXT NOT NULL,
  areas TEXT NOT NULL,                -- JSON area ids
  task TEXT NOT NULL,
  tools TEXT NOT NULL,
  workflow TEXT NOT NULL,
  link TEXT,
  result TEXT NOT NULL,
  time_before_min REAL,
  time_after_min REAL,
  watch_out TEXT NOT NULL,
  affiliation_ok INTEGER NOT NULL,
  no_proprietary_ok INTEGER NOT NULL,
  is_example INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'published', -- pending | published | removed
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS reactions (
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,                 -- worked | failed
  created_at TEXT NOT NULL,
  PRIMARY KEY (post_id, user_id)
);
CREATE TABLE IF NOT EXISTS comments (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  parent_id TEXT,
  body TEXT NOT NULL,
  helpful INTEGER NOT NULL DEFAULT 0, -- marked helpful by the post author
  status TEXT NOT NULL DEFAULT 'published',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  target_type TEXT NOT NULL,          -- post | comment
  target_id TEXT NOT NULL,
  reporter_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS changelog_posts (
  id TEXT PRIMARY KEY,
  release_id TEXT NOT NULL UNIQUE REFERENCES releases(id),
  title TEXT NOT NULL,
  body TEXT NOT NULL,                 -- Markdown-lite
  featured_post_ids TEXT NOT NULL DEFAULT '[]',
  needs_review INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS email_outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  to_email TEXT NOT NULL, kind TEXT NOT NULL,
  subject TEXT NOT NULL, body TEXT NOT NULL,
  status TEXT NOT NULL,               -- sent | logged | failed
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS page_visits (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day TEXT NOT NULL,                  -- UTC day, for WAU/retention
  PRIMARY KEY (user_id, day)
);

-- Server-side settings, e.g. the secret that signs test tokens (generated on first use).
CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- Each finished test token is saved once, so a retried or repeated finish/claim returns the same attempt.
CREATE TABLE IF NOT EXISTS used_test_tokens (
  sig TEXT PRIMARY KEY,
  attempt_id TEXT NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL
);

-- Sign-in link requests, for rate limiting (rows older than a day are pruned).
CREATE TABLE IF NOT EXISTS login_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  ip TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_login_requests_email ON login_requests(email, created_at);

-- Emails waiting to be sent by the cron job (monthly refresh emails are queued when a release is published).
CREATE TABLE IF NOT EXISTS email_queue (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  ref_id TEXT,                        -- e.g. the release id
  status TEXT NOT NULL DEFAULT 'pending', -- pending | sent | failed
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  sent_at TEXT,
  UNIQUE (user_id, kind, ref_id)
);
