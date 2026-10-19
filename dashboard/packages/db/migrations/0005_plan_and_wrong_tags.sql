-- 0005_plan_and_wrong_tags.sql —— M4-C：7 周计划 + 错题多标签 + 考期默认值
--
-- 为什么单独一个迁移：0001-0004 已应用，改它们会触发 checksum 校验失败（D12）。
--
-- 本文件三部分：
--   1. plan_weeks：7 周冲刺计划（主题 + 套卷目标）
--   2. wrong_question_tags：错题树的**全部节点成员**（多标签）
--   3. blueprints.exam_date：迁移里给默认考期，设置页只负责改
--
-- 为什么需要 wrong_question_tags（T4.7 的关键）：
--   wrong_questions.leaf_name 按 D16 只保存「最深、同级 ordinal 最小」的一条
--   canonical 路径，仅作展示；它分组求和恰好等于 849，但**无法还原接口的
--   多标签计数**。实测「对应关系-前后呼应」：
--     - wrong_questions.leaf_name 分组 = 27
--     - API 叶子节点 827846 的 questionIds = 82
--   任务书 T4.7 要求「前后呼应 82 可定位」，且 849 不能被聚类求和替代，
--   所以必须把错题树全部节点成员落库，页面用 is_leaf=1 聚合，并明确标注
--   「多标签，可重复」。
--
-- 标签表不参与 wrong_questions 的生命周期判断；它只是接口树的快照。

-- ---------------------------------------------------------------------------
-- 1. plan_weeks
--
-- target_questions 留 NULL：计划原文只给了套卷数（1/1/1/1/2/3/2）和每日配额，
-- 没有给每周总题量。填一个数只能靠估算，会把「估算」伪装成「计划目标」，
-- 违反 AGENTS §2.5。UI 对 NULL 显示「—」，并注明「计划未给周题量」。
-- ---------------------------------------------------------------------------
CREATE TABLE plan_weeks (
  week_no          INTEGER PRIMARY KEY CHECK (week_no BETWEEN 1 AND 99),
  start_date       TEXT NOT NULL,
  end_date         TEXT NOT NULL,
  theme            TEXT NOT NULL,
  target_sets      INTEGER NOT NULL DEFAULT 0 CHECK (target_sets >= 0),
  target_questions INTEGER CHECK (target_questions IS NULL OR target_questions >= 0),
  note             TEXT,
  CHECK (start_date <= end_date)
);

INSERT INTO plan_weeks (
  week_no, start_date, end_date, theme, target_sets, target_questions, note
) VALUES
  (1, '2026-10-15', '2026-10-25', '诊断 + 科推/政治/数推三大启动', 1, NULL, '2026 广东卷（诊断）'),
  (2, '2026-10-26', '2026-11-01', '扫盲收尾（科推学完）', 1, NULL, '2022 乡镇卷'),
  (3, '2026-11-02', '2026-11-08', '主力模块强化（资料/判断/言语）', 1, NULL, '2023 乡镇卷'),
  (4, '2026-11-09', '2026-11-15', '常识法律攻坚 + 全科巩固', 1, NULL, '2022 县级卷'),
  (5, '2026-11-16', '2026-11-22', '限时提速 + 查漏', 2, NULL, '2023 县级卷 + 模考'),
  (6, '2026-11-23', '2026-11-29', '全真冲刺', 3, NULL, '2024 卷 + 2025 卷 + 模考'),
  (7, '2026-11-30', '2026-12-06', '考前周：保温 + 背诵', 2, NULL, '模考 ×2（周中前完成）');

-- ---------------------------------------------------------------------------
-- 2. wrong_question_tags
--
-- 一题可出现在父子多个节点；主键 (question_id, keypoint_id) 去掉同一节点的
-- 重复 questionId。module 取 depth=0 的根节点名，便于页面直接显示。
-- is_leaf = 该节点没有 children；聚类查询只取 is_leaf=1。
--
-- 写入方：apps/collector/src/syncErrors.ts
--   - 同一事务内先 DELETE 全表，再插入本轮树的所有成员；
--   - 空树已在 syncErrors 里直接 return，不会误删标签。
-- ---------------------------------------------------------------------------
CREATE TABLE wrong_question_tags (
  question_id INTEGER NOT NULL REFERENCES wrong_questions(question_id) ON DELETE CASCADE,
  keypoint_id INTEGER NOT NULL,
  module      TEXT NOT NULL,
  name        TEXT NOT NULL,
  path        TEXT NOT NULL,
  depth       INTEGER NOT NULL CHECK (depth >= 0),
  is_leaf     INTEGER NOT NULL CHECK (is_leaf IN (0, 1)),
  PRIMARY KEY (question_id, keypoint_id)
);

CREATE INDEX idx_wrong_tags_leaf
  ON wrong_question_tags(is_leaf, keypoint_id);

CREATE INDEX idx_wrong_tags_module
  ON wrong_question_tags(module);

-- ---------------------------------------------------------------------------
-- 3. 考期默认值
--
-- 2026-12-06 是《备考计划-广东行测7周冲刺.md》的 W7 结束日与当前考期假设；
-- 只填 NULL 的 active 蓝图，不覆盖用户后来在设置页改过的值。
-- 设置页负责后续修改，不负责首次初始化。
-- ---------------------------------------------------------------------------
UPDATE blueprints
   SET exam_date = '2026-12-06'
 WHERE is_active = 1
   AND exam_date IS NULL;
