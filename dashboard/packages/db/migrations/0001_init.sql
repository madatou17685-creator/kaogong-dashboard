-- 0001_init.sql —— 建库（T1.1）
--
-- 说明：
-- 1. PRAGMA 不写在本文件里。`journal_mode = WAL` 不能在事务内切换
--    （实测报 `cannot change into wal mode from within a transaction`），
--    统一由 packages/db/src/db.ts 的 openWriter() 在开启事务前设置。
-- 2. 本文件建 10 张业务表；第 11 张 `schema_migrations` 由 migrate.ts 的
--    ensureLedger() 创建（它必须在执行迁移前就存在，无法自建自己）。
--    任务书 §3.1 中未给 DDL 的 5 张表延后：
--    blueprints / plan_weeks / plan_tasks / wrong_snapshots / settings。
-- 3. 时间字段一律为「毫秒时间戳」（INTEGER）。归日一律 Asia/Shanghai。

-- ---------------------------------------------------------------------------
-- sessions：一次练习 / 套卷（T1.3 回填历史 + T1.4 补 report）
-- ---------------------------------------------------------------------------
CREATE TABLE sessions (
  exercise_id       INTEGER PRIMARY KEY,
  exercise_key      TEXT,
  name              TEXT NOT NULL,
  sheet_type        INTEGER,
  status            INTEGER,              -- 1=已完成 0=未完成（实测只有这两个值）
  difficulty        REAL,                 -- 优先 report.difficulty（1 位小数）
  created_time      INTEGER,              -- report.createdTime；未拉 report 时为 NULL
  updated_time      INTEGER,              -- history.updatedTime，唯一的「发生时间」
  client            TEXT,                 -- report.client：IPAD / ANDROID / APP_WEB
  quiz_id           INTEGER,              -- 单场卷种，**不是**账号当前考试口径
  question_count    INTEGER NOT NULL DEFAULT 0,   -- report.questionCount（history 对真题恒 0）
  answer_count      INTEGER NOT NULL DEFAULT 0,   -- report.answerCount
  correct_count     INTEGER NOT NULL DEFAULT 0,
  score             REAL NOT NULL DEFAULT 0,      -- 仅 paper_id IS NOT NULL 时有意义
  full_mark         REAL NOT NULL DEFAULT 0,      -- 仅 paper_id IS NOT NULL 时有意义
  elapsed_time      INTEGER NOT NULL DEFAULT 0,   -- 秒
  preset_time       INTEGER NOT NULL DEFAULT 0,   -- 秒
  paper_id          INTEGER,                      -- report.paperId；接口用 0 占位，已归一化为 NULL
  paper_avg_score   REAL,
  paper_rank_pct    REAL,                 -- report.paperScoreRank，0-100 百分位
  paper_highest     REAL,
  -- 采集运维字段（断点续跑的唯一判据，见 T1.4）
  report_fetched_at INTEGER,
  detail_fetched_at INTEGER,
  report_status     TEXT CHECK (report_status IN ('ok', 'absent', 'invalid', 'error')),
  report_attempts   INTEGER NOT NULL DEFAULT 0,
  report_last_tried_at INTEGER,
  report_last_error TEXT
);

-- ---------------------------------------------------------------- 口径陷阱 --
-- 以下几条必须写死在表旁边，后来者一定会踩：
--
-- 1. 判断「已拉过 report」只能用 report_fetched_at IS NOT NULL。
--    **禁止用 score != 0 / score > 0 / question_count > 0**：
--    id=2600372547（type=1）answerCount=0、score=0 是合法真值；
--    26 套真题里 score 非 0 的只有 25 套；7 套真题 paperScoreRank=0 也是合法真值。
--
-- 2. score / full_mark 只对 paper_id IS NOT NULL 有意义；
--    练习场这两列恒为 0，不能当「未作答」或「0 分」解读。
--    断言：WHERE paper_id IS NOT NULL AND full_mark = 0 必须返回 0 行。
--
-- 3. question_count 是题量，answer_count 是「已作答」；
--    单场正确率 = correct_count / answer_count，
--    单场完成度 = answer_count / question_count。
--    两者分母不同，禁止混用。
--
-- 4. updated_time 是 history 的更新时间；report.createdTime 与之相差 0-20ms，
--    不要用它做归日（D6 规定归日用 updated_time）。
-- ---------------------------------------------------------------------------
CREATE INDEX idx_sessions_updated ON sessions(updated_time DESC);
CREATE INDEX idx_sessions_type    ON sessions(sheet_type, status);
CREATE INDEX idx_sessions_report  ON sessions(status, report_fetched_at);

-- ---------------------------------------------------------------------------
-- session_chapters：单场的大题章节（任务书 §3.1 有、§3.2 未给 DDL）
--
-- 实测：125 场练习的 name 为 NULL，且只有此时与 keypoints 同序可对齐
--       （125/125）。26 场真题里 chapters 长度与 keypoints 相同仅 19 场，
--       questionCount 对齐仅 8 场 —— 所以 ordinal 只是本表序号，
--       **不得跨表映射**到 session_keypoints.ordinal。
-- ---------------------------------------------------------------------------
CREATE TABLE session_chapters (
  session_id     INTEGER NOT NULL REFERENCES sessions(exercise_id) ON DELETE CASCADE,
  ordinal        INTEGER NOT NULL,               -- 本表序号，0 起；不跨表映射
  name           TEXT,                           -- 可为 NULL（125 场练习）
  name_source    TEXT NOT NULL DEFAULT 'chapter'
                 CHECK (name_source IN ('chapter', 'keypoint', 'missing')),
  question_count INTEGER NOT NULL DEFAULT 0,
  correct_count  INTEGER NOT NULL DEFAULT 0,
  score          REAL NOT NULL DEFAULT 0,        -- 求和 != report.score
  accurate_score REAL,                           -- 求和 == report.score（151/151），章节得分用这列
  preset_score   REAL,
  preset_time    INTEGER,
  elapsed_time   INTEGER,
  description    TEXT,                           -- 接口字段名是 desc，SQL 关键字需改名
  PRIMARY KEY (session_id, ordinal)
);

-- ---------------------------------------------------------------------------
-- session_keypoints：单场考点树（扁平化）
--
-- 实测：场内 keypoint_id 无重复（151/151），(session_id, keypoint_id) 可作主键。
-- 陷阱：question_count / time_sec 都是**累计包含**语义（父包含子）——
--       全节点题量和 = 报告题量的加权 417.8%（17168/4109）；
--       109/151 场的叶子和超过报告题量。
--       只有 depth = 0 的求和恒等于 report.questionCount（151/151）。
--       时间同理：断言只能 SUM(...) WHERE depth = 0。
-- ---------------------------------------------------------------------------
CREATE TABLE session_keypoints (
  session_id     INTEGER NOT NULL REFERENCES sessions(exercise_id) ON DELETE CASCADE,
  keypoint_id    INTEGER NOT NULL,
  parent_id      INTEGER,
  name           TEXT NOT NULL,
  path           TEXT NOT NULL,           -- "判断推理 > 图形推理 > 空间类"
  depth          INTEGER NOT NULL,        -- 实测 0-3
  question_count INTEGER,
  correct_count  INTEGER,
  time_sec       INTEGER,                 -- 累计语义，只能 depth=0 求和
  score          REAL,
  total_score    REAL,
  ordinal        INTEGER,                 -- 同级序号，0 起
  PRIMARY KEY (session_id, keypoint_id)
);
CREATE INDEX idx_skp_path ON session_keypoints(path);

-- ---------------------------------------------------------------------------
-- answers：逐题作答（T1.5 写）
-- ---------------------------------------------------------------------------
CREATE TABLE answers (
  session_id    INTEGER NOT NULL REFERENCES sessions(exercise_id) ON DELETE CASCADE,
  question_id   INTEGER NOT NULL,
  question_index INTEGER,
  choice        TEXT,
  correct       INTEGER,                  -- 1/0
  answer_status INTEGER,                  -- 1=对 -1=错 10=未作答（判错）
  time_sec      INTEGER,                  -- 真题恒 0（D7），速度查询必须过滤
  flag          INTEGER DEFAULT 0,
  PRIMARY KEY (session_id, question_id)
);
CREATE INDEX idx_answers_q ON answers(question_id);

-- ---------------------------------------------------------------------------
-- keypoint_catalog：报告大纲树（全量，T1.6 写）
--
-- 来源：ke/api/v3/user/analysis 的考点树（tikuReport.keypoints）。
-- 实测（2026-10-19）：305 个节点，depth 0-3；报告树内 keypoint_id **全局唯一**，
--   **0 个多路径**（没有任何 id 挂到两条路径下）。
--   故 keypoint_id 可作主键，path 在该树内唯一。
--
-- ⚠️ 那 5 个「一个 id 多条路径」只出现在**单场 report**（session_keypoints），
--   与本表无关。详见 session_keypoints 的注释，不要把两者混淆。
-- ---------------------------------------------------------------------------
CREATE TABLE keypoint_catalog (
  keypoint_id    INTEGER PRIMARY KEY,
  parent_id      INTEGER,
  name           TEXT NOT NULL,
  path           TEXT NOT NULL,
  depth          INTEGER NOT NULL,
  question_count INTEGER                  -- 大纲题库量（来自报告）
);

-- ---------------------------------------------------------------------------
-- report_snapshots / keypoint_stats：报告快照（T1.6 写）
-- ---------------------------------------------------------------------------
CREATE TABLE report_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  captured_at INTEGER NOT NULL,
  quiz_id INTEGER, quiz_name TEXT,
  forecast_score REAL, avg_score REAL, max_score REAL, full_mark REAL,
  answer_count INTEGER, correct_count INTEGER,
  exercise_count INTEGER, exercise_day INTEGER,
  score_rank INTEGER, total_users INTEGER,
  answer_rank INTEGER, max_answer_count INTEGER
);

CREATE TABLE keypoint_stats (
  snapshot_id     INTEGER NOT NULL REFERENCES report_snapshots(id) ON DELETE CASCADE,
  keypoint_id     INTEGER NOT NULL,
  path            TEXT NOT NULL,
  answer_count    INTEGER,
  correct_count   INTEGER,
  question_count  INTEGER,
  correct_ratio   REAL,
  target_ratio    REAL,
  score           REAL,
  PRIMARY KEY (snapshot_id, keypoint_id)
);

-- ---------------------------------------------------------------------------
-- wrong_questions：错题清单 + 生命周期（T1.7 写）
--
-- 陷阱：errors/keypoint-tree 父子节点重复包含同一 questionId
--       （3451 条记录 → 849 道唯一题），必须以 question_id 去重（D8）。
-- ---------------------------------------------------------------------------
CREATE TABLE wrong_questions (
  question_id   INTEGER PRIMARY KEY,
  module        TEXT,
  leaf_name     TEXT,
  full_path     TEXT,
  first_seen_at INTEGER,
  last_seen_at  INTEGER,
  cleared_at    INTEGER,                  -- NULL=仍活跃
  miss_count    INTEGER DEFAULT 1
);

-- ---------------------------------------------------------------------------
-- daily_rollup：日粒度汇总（T2.1 写，可重算）
-- ---------------------------------------------------------------------------
CREATE TABLE daily_rollup (
  date          TEXT PRIMARY KEY,           -- YYYY-MM-DD (Asia/Shanghai)
  sessions      INTEGER DEFAULT 0,
  completed     INTEGER DEFAULT 0,
  answered      INTEGER DEFAULT 0,
  correct       INTEGER DEFAULT 0,
  minutes       INTEGER DEFAULT 0,
  by_module     TEXT,                       -- JSON
  recomputed_at INTEGER
);

-- ---------------------------------------------------------------------------
-- sync_runs：采集运行日志
-- ---------------------------------------------------------------------------
CREATE TABLE sync_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mode TEXT,                                -- history / session_report / ...
  started_at INTEGER,
  finished_at INTEGER,
  status TEXT,                              -- ok / partial / auth_error / cursor_stuck / failed
  requests INTEGER NOT NULL DEFAULT 0,
  failed   INTEGER NOT NULL DEFAULT 0,      -- T1.9 的 --status 要报失败数
  error TEXT
);
CREATE INDEX idx_sync_runs_started ON sync_runs(started_at DESC);
