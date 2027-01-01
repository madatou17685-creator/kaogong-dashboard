/**
 * 教程 2.0 独立本机学习数据库 Schema（data/learning.db）
 *
 * 与只读的 data/fenbi.db 严格隔离：
 *  - fenbi.db 只由 apps/collector 写入，记录粉笔采集快照与真题数据；
 *  - learning.db 只记录个人教程学习进度、答题历史、间隔复习排期、笔记、批注与训练记录。
 */

export const LEARNING_SCHEMA_VERSION = 12;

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
  fsrs_state_json TEXT,
  lapses INTEGER NOT NULL DEFAULT 0,
  leech INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (course_key, question_id)
);

CREATE INDEX IF NOT EXISTS idx_question_states_due
  ON question_states (course_key, due_at)
  WHERE due_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_question_states_due_global
  ON question_states (due_at)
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

-- ============================================================
-- 申论 2.0 统一持久化表（Schema v2）
-- ============================================================

CREATE TABLE IF NOT EXISTS shenlun_attempts (
  id TEXT PRIMARY KEY,
  question_key TEXT NOT NULL,
  paper_id TEXT NOT NULL,
  paper_session_id TEXT,
  mode TEXT NOT NULL CHECK(mode IN ('draft', 'initial', 'revision', 'retest')),
  input_medium TEXT NOT NULL DEFAULT 'keyboard' CHECK(input_medium IN ('keyboard', 'paper')),
  answer_text TEXT NOT NULL DEFAULT '',
  char_count INTEGER NOT NULL DEFAULT 0,
  grid_cells INTEGER NOT NULL DEFAULT 0,
  elapsed_sec INTEGER NOT NULL DEFAULT 0,
  scaffold_json TEXT,
  question_hash TEXT,
  rubric_version TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  submitted_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_sl_attempts_q
  ON shenlun_attempts (question_key, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_sl_attempts_paper
  ON shenlun_attempts (paper_id);

CREATE INDEX IF NOT EXISTS idx_sl_attempts_session
  ON shenlun_attempts (paper_session_id)
  WHERE paper_session_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS shenlun_reviews (
  attempt_id TEXT NOT NULL REFERENCES shenlun_attempts(id) ON DELETE CASCADE,
  question_key TEXT NOT NULL,
  item_kind TEXT NOT NULL CHECK(item_kind IN ('point', 'essay_criterion')),
  item_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('covered', 'partial', 'missed', 'strong', 'adequate', 'needs-work')),
  error_causes_json TEXT,
  matched_quote TEXT,
  note TEXT,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (attempt_id, item_kind, item_id)
);

CREATE INDEX IF NOT EXISTS idx_sl_reviews_q
  ON shenlun_reviews (question_key, status);

CREATE TABLE IF NOT EXISTS shenlun_annotations (
  id TEXT PRIMARY KEY,
  question_key TEXT NOT NULL,
  paper_id TEXT NOT NULL,
  material_id TEXT NOT NULL,
  paragraph_id TEXT NOT NULL,
  start_offset INTEGER NOT NULL,
  end_offset INTEGER NOT NULL,
  quote TEXT NOT NULL,
  tag TEXT NOT NULL CHECK(tag IN ('problem', 'cause', 'measure', 'effect', 'quote')),
  refined_phrase TEXT,
  starred INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sl_ann_q
  ON shenlun_annotations (question_key, paragraph_id);

CREATE INDEX IF NOT EXISTS idx_sl_ann_starred
  ON shenlun_annotations (starred, updated_at DESC)
  WHERE starred = 1;

CREATE TABLE IF NOT EXISTS shenlun_paper_sessions (
  id TEXT PRIMARY KEY,
  paper_id TEXT NOT NULL,
  province TEXT NOT NULL,
  exam_mode INTEGER NOT NULL DEFAULT 1,
  duration_limit_sec INTEGER NOT NULL DEFAULT 9000,
  started_at INTEGER NOT NULL,
  completed_at INTEGER,
  abandoned_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_sl_sessions_paper
  ON shenlun_paper_sessions (paper_id, started_at DESC);

CREATE TABLE IF NOT EXISTS shenlun_prefs (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

-- ============================================================
-- 申论 2.0 大作文冲刺兜底工坊表（Schema v3）
-- ============================================================

CREATE TABLE IF NOT EXISTS shenlun_essay_work (
  question_key TEXT PRIMARY KEY,
  drill_json TEXT,
  template_id TEXT,
  genre TEXT,
  slots_json TEXT,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS shenlun_essay_assets (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK(kind IN ('saved_template', 'custom_material')),
  title TEXT NOT NULL,
  theme TEXT,
  payload_json TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sl_essay_assets_kind
  ON shenlun_essay_assets (kind, updated_at DESC);

-- ============================================================
-- 速算练习统计表（Schema v4）
-- ============================================================

CREATE TABLE IF NOT EXISTS suansuan_runs (
  id TEXT PRIMARY KEY,
  mode TEXT NOT NULL,
  practice_mode TEXT NOT NULL,
  label TEXT NOT NULL,
  item_count INTEGER NOT NULL,
  answered_count INTEGER NOT NULL,
  correct_count INTEGER NOT NULL,
  active_ms INTEGER NOT NULL,
  at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_suansuan_runs_at
  ON suansuan_runs (at DESC);

-- ============================================================
-- 申论 2.0 小题专项工坊表（Schema v5）
-- ============================================================

CREATE TABLE IF NOT EXISTS shenlun_small_work (
  question_key TEXT PRIMARY KEY,
  audit_json TEXT,
  find_json TEXT,
  buckets_json TEXT,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS shenlun_micro_drills (
  id TEXT PRIMARY KEY,
  skill_kind TEXT NOT NULL CHECK(skill_kind IN ('trap-hunt', 'compress', 'grouping', 'gongwen-format')),
  total_count INTEGER NOT NULL,
  correct_count INTEGER NOT NULL,
  payload_json TEXT,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sl_micro_drills_skill
  ON shenlun_micro_drills (skill_kind, created_at DESC);

-- ============================================================
-- 速算完整状态跨端同步表（Schema v6）
-- ============================================================

CREATE TABLE IF NOT EXISTS suansuan_state (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

-- ============================================================
-- 行测正文互动块状态表（Schema v8，与题库 question_states 物理隔离）
-- ============================================================

CREATE TABLE IF NOT EXISTS interactive_block_states (
  course_key TEXT NOT NULL,
  block_id TEXT NOT NULL,
  lesson_id TEXT,
  choice TEXT NOT NULL,
  correct INTEGER NOT NULL CHECK(correct IN (0, 1)),
  payload_json TEXT,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (course_key, block_id)
);

-- ============================================================
-- 申论外部 AI 精批反馈与结构化回填表（Schema v9）
-- ============================================================

CREATE TABLE IF NOT EXISTS shenlun_ai_feedback (
  attempt_id TEXT PRIMARY KEY REFERENCES shenlun_attempts(id) ON DELETE CASCADE,
  question_key TEXT NOT NULL,
  style TEXT NOT NULL DEFAULT 'standard' CHECK(style IN ('standard', 'upgrade')),
  raw_text TEXT NOT NULL,
  estimated_score REAL,
  tier TEXT,
  summary TEXT,
  top_actions_json TEXT,
  parsed_json TEXT,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sl_ai_feedback_q
  ON shenlun_ai_feedback (question_key, updated_at DESC);

-- ============================================================
-- 独立题库刷题会话表（Schema v11，支持 20 题整套模考断点续做与各篇耗时）
-- ============================================================

CREATE TABLE IF NOT EXISTS qbank_sessions (
  id TEXT PRIMARY KEY,
  bank_key TEXT NOT NULL,
  set_no INTEGER NOT NULL,
  mode TEXT NOT NULL CHECK(mode IN ('mock', 'material', 'topic', 'pitfall', 'review')),
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK(status IN ('in_progress', 'completed', 'abandoned')),
  material_no INTEGER,
  time_limit_sec INTEGER,
  elapsed_sec INTEGER NOT NULL DEFAULT 0,
  current_index INTEGER NOT NULL DEFAULT 0,
  answers_json TEXT NOT NULL DEFAULT '{}',
  excluded_json TEXT NOT NULL DEFAULT '{}',
  material_durations_json TEXT NOT NULL DEFAULT '{}',
  question_durations_json TEXT NOT NULL DEFAULT '{}',
  total_questions INTEGER NOT NULL DEFAULT 20,
  answered_count INTEGER NOT NULL DEFAULT 0,
  correct_count INTEGER NOT NULL DEFAULT 0,
  started_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  completed_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_qbank_sessions_lookup
  ON qbank_sessions (bank_key, set_no, mode, status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_qbank_sessions_bank
  ON qbank_sessions (bank_key, updated_at DESC);

-- ============================================================
-- 用户考情与考期偏好表（Schema v12，冷启动无 fenbi.db 时独立落盘）
-- ============================================================

CREATE TABLE IF NOT EXISTS user_exam_prefs (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  preset_key TEXT,
  exam_date TEXT,
  target_score REAL,
  updated_at INTEGER NOT NULL
);
`;
