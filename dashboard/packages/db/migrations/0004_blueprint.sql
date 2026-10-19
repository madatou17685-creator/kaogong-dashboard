-- 0004_blueprint.sql —— 广东蓝图 + T2.1 日汇总可追溯性
--
-- 为什么单独一个迁移文件：0001-0003 已应用，改它们会触发 checksum 校验失败（D12）。
--
-- 本文件分三部分：
--   1. blueprints / blueprint_modules：目标考试蓝图
--   2. 种子：广东 90 题 + 数字推理/科学推理两个拆分项
--   3. daily_rollup：补 seconds_known / timed_sessions，保证「学习时长」可追溯
--
-- 蓝图的核心语义（必须写死在表旁边）：
--   - parent_module IS NULL 的行是**一级模块**，question_count 是该模块总题量。
--   - parent_module IS NOT NULL 的行是**从父模块中拆出的专项**，
--     question_count 已包含在父行里，**不额外增加总题量**。
--   - 因此：Σ 一级模块 question_count = total_questions；
--           Σ 子行 question_count 是拆分项之和，不是总题量。
--   - ROI 用 effective_q = parent.q − Σ child.q（报告树能覆盖的题量）；
--     projection 用 parent.q（完整蓝图题量，缺失专项按 0）。
--     两者不可互换（ADR D21）。
--
-- 数字推理/科学推理为什么各 5 题：
--   ADR D2 记录这两块合计约 10 题（约 11%）；广东 90 题蓝图下 5+5 是唯一
--   与「科推按 60% 计约 +3 分」吻合的拆分（5 × 0.6 / 90 × 100 = 3.33）。
--   报告树没有这两个节点，必须作为独立子行显式存在，否则 projection 只能猜。

-- ---------------------------------------------------------------------------
-- 1. 蓝图
-- ---------------------------------------------------------------------------
CREATE TABLE blueprints (
  id              INTEGER PRIMARY KEY,
  name            TEXT NOT NULL,
  exam_date       TEXT,                       -- YYYY-MM-DD；NULL=考期未定，不猜
  total_questions INTEGER NOT NULL CHECK (total_questions > 0),
  duration_min    INTEGER,
  is_active       INTEGER NOT NULL DEFAULT 0 CHECK (is_active IN (0, 1)),
  created_at      INTEGER NOT NULL
);

-- 同一时间只允许一条 active 蓝图。SQLite 部分唯一索引，设置页切换 active 时
-- 必须先取消旧的，否则第二条 INSERT/UPDATE 会直接报 UNIQUE 冲突。
CREATE UNIQUE INDEX idx_blueprints_one_active
  ON blueprints(is_active) WHERE is_active = 1;

-- ---------------------------------------------------------------------------
-- 2. 蓝图模块
-- ---------------------------------------------------------------------------
CREATE TABLE blueprint_modules (
  blueprint_id    INTEGER NOT NULL REFERENCES blueprints(id) ON DELETE CASCADE,
  module          TEXT NOT NULL,
  parent_module   TEXT,                       -- NULL=一级模块；非 NULL=父模块内的拆分项
  question_count  INTEGER NOT NULL CHECK (question_count > 0),
  target_accuracy REAL NOT NULL CHECK (target_accuracy BETWEEN 0 AND 100),
  note            TEXT,
  sort_order      INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (blueprint_id, module),
  CHECK (parent_module IS NULL OR parent_module <> module)
);

CREATE INDEX idx_blueprint_modules_parent
  ON blueprint_modules(blueprint_id, parent_module);

-- ---------------------------------------------------------------------------
-- 3. daily_rollup：T2.1 可追溯性
--
-- minutes 只存「已知耗时」，不估算（D7）：
--   - timed_sessions = 当天 elapsed_time > 0 的场次数
--   - seconds_known  = 当天这些场次的 elapsed_time 之和；没有一场有耗时则 NULL
--   - minutes        = seconds_known / 60 四舍五入；seconds_known IS NULL 时也写 NULL
-- 0 与 NULL 必须区分：0 会被误读成「学了 0 分钟」，NULL 表示「没有耗时数据」。
-- ---------------------------------------------------------------------------
ALTER TABLE daily_rollup ADD COLUMN seconds_known INTEGER;
ALTER TABLE daily_rollup ADD COLUMN timed_sessions INTEGER NOT NULL DEFAULT 0;

-- ---------------------------------------------------------------------------
-- 4. 种子：广东省考 90 题
--
-- 一级模块 target 取报告目标值：65/65/82/65/75/88。
-- 子行 target 与父行一致（不参与 projection，但用于未来子模块缺口）。
-- sort_order 固定，避免依赖中文排序；子行紧跟在父行后面。
-- ---------------------------------------------------------------------------
INSERT INTO blueprints (
  id, name, exam_date, total_questions, duration_min, is_active, created_at
) VALUES (
  1, '广东省考', NULL, 90, 90, 1,
  CAST(strftime('%s', 'now') AS INTEGER) * 1000
);

INSERT INTO blueprint_modules (
  blueprint_id, module, parent_module, question_count, target_accuracy, sort_order, note
) VALUES
  (1, '政治理论',       NULL,       8,  65, 10, '报告目标值 65%'),
  (1, '常识判断',       NULL,       7,  65, 20, '报告目标值 65%'),
  (1, '言语理解与表达', NULL,      15,  82, 30, '报告目标值 82%'),
  (1, '数量关系',       NULL,      15,  65, 40, '父行总题量；含数字推理 5'),
  (1, '数字推理',       '数量关系', 5,  65, 45, '从父行拆出；报告树无此节点，父行题量已含'),
  (1, '判断推理',       NULL,      25,  75, 50, '父行总题量；含科学推理 5'),
  (1, '科学推理',       '判断推理', 5,  75, 55, '从父行拆出；报告树无此节点，父行题量已含'),
  (1, '资料分析',       NULL,      20,  88, 60, '报告目标值 88%');
