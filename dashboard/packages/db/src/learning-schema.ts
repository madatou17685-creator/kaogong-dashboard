/**
 * 教程 2.0 独立本机学习数据库 Schema（data/learning.db）
 *
 * 与只读的 data/fenbi.db 严格隔离：
 *  - fenbi.db 只由 apps/collector 写入，记录粉笔采集快照与真题数据；
 *  - learning.db 只记录个人教程学习进度、答题历史、间隔复习排期、笔记、批注与训练记录。
 */

export const LEARNING_SCHEMA_VERSION = 1;

export const LEARNING_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS schema_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS course_meta (
  course_key TEXT PRIMARY KEY,
  last_lesson_id TEXT,
  last_visited_at INTEGER
);

CREATE TABLE IF NOT EXISTS lesson_progress (
  course_key TEXT NOT NULL,
  lesson_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'unstarted' CHECK(status IN ('unstarted', 'methods_read', 'mastered')),
  read_percent INTEGER NOT NULL DEFAULT 0,
  bookmarked INTEGER NOT NULL DEFAULT 0,
  last_visited_at INTEGER,
  methods_read_at INTEGER,
  mastered_at INTEGER,
  PRIMARY KEY (course_key, lesson_id)
);

CREATE TABLE IF NOT EXISTS question_states (
  course_key TEXT NOT NULL,
  question_id TEXT NOT NULL,
  lesson_id TEXT,
  current_choice TEXT,
  current_correct INTEGER,
  current_at INTEGER,
  draft_choice TEXT,
  draft_excluded_json TEXT,
  draft_payload TEXT,
  draft_updated_at INTEGER,
  favorite INTEGER NOT NULL DEFAULT 0,
  error_tags_json TEXT,
  error_tags_updated_at INTEGER,
  due_at INTEGER,
  streak INTEGER NOT NULL DEFAULT 0,
  first_attempt_untraceable INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (course_key, question_id)
);

CREATE INDEX IF NOT EXISTS idx_question_states_due
  ON question_states (course_key, due_at)
  WHERE due_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS question_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_key TEXT NOT NULL,
  question_id TEXT NOT NULL,
  lesson_id TEXT,
  source TEXT NOT NULL DEFAULT 'lesson' CHECK(source IN ('lesson', 'practice', 'drill')),
  choice TEXT NOT NULL,
  correct INTEGER NOT NULL CHECK(correct IN (0, 1)),
  duration_ms INTEGER,
  at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_question_attempts_lookup
  ON question_attempts (course_key, question_id, at);

CREATE TABLE IF NOT EXISTS user_notes (
  course_key TEXT NOT NULL,
  target_id TEXT NOT NULL,
  lesson_id TEXT,
  note_text TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (course_key, target_id)
);

CREATE TABLE IF NOT EXISTS user_annotations (
  course_key TEXT NOT NULL,
  target_id TEXT NOT NULL,
  strokes_json TEXT NOT NULL,
  aspect REAL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (course_key, target_id)
);

CREATE TABLE IF NOT EXISTS drill_runs (
  id TEXT PRIMARY KEY,
  course_key TEXT NOT NULL,
  kind TEXT NOT NULL,
  chapter INTEGER,
  size INTEGER NOT NULL,
  correct INTEGER NOT NULL,
  duration_ms INTEGER NOT NULL,
  at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_drill_runs_course
  ON drill_runs (course_key, at DESC);

CREATE TABLE IF NOT EXISTS migration_log (
  storage_key TEXT PRIMARY KEY,
  migrated_at INTEGER NOT NULL,
  item_count INTEGER NOT NULL DEFAULT 0
);
`;
