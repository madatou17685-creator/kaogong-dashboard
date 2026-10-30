-- 0007_jiangsu_a_blueprint.sql —— 目标考试切换到 2026-12-06 江苏省考 A 类
--
-- 为什么单独一个迁移：0001–0006 已应用，改它们会触发 checksum 校验失败（D12）。
--
-- 本文件两部分：
--   1. active 蓝图：广东 90 题 → 江苏A 135 题 / 120 分钟 / 2026-12-06
--   2. plan_weeks：广东 7 周 → 江苏A 6 周（10-30 → 12-06，目标套卷 7）
--
-- 结构基线（2025 江苏A 真题 paperId 4189914，2024-12-08 逐题拆分）：
--   政治 15 / 常识 5 / 言语 30 / 数量 20 / 判断 45 / 资料 20 = 135。
--   数量父行 20 = 数字推理 5（第 51–55 题）+ 数学运算 15（第 56–70 题）；
--   数字推理从父行拆出，projection 取报告树直接子节点，数学用父减子反算。
--   判断 45 不再拆科学推理（江苏A 无此模块），整行用报告模块正确率。
--
-- 不改表结构；不删历史 sessions / report_snapshots / wrong_questions。
-- 0007 应用后不要就地修改；如需修正，新增 0008 或恢复备份。

-- ---------------------------------------------------------------------------
-- 1. active 蓝图
--
-- 只改唯一 active 行；历史蓝图（若有多行）保持原样。
-- ---------------------------------------------------------------------------
UPDATE blueprints
   SET name = '江苏省考（A类）',
       total_questions = 135,
       duration_min = 120,
       exam_date = '2026-12-06'
 WHERE is_active = 1;

-- 模块行整体替换：先删后插，避免旧广东模块行残留。
DELETE FROM blueprint_modules
 WHERE blueprint_id = (SELECT id FROM blueprints WHERE is_active = 1);

INSERT INTO blueprint_modules (
  blueprint_id, module, parent_module, question_count, target_accuracy, sort_order
)
SELECT b.id, m.module, m.parent_module, m.question_count, m.target_accuracy, m.sort_order
  FROM blueprints b
  JOIN (
    SELECT '政治理论' AS module, NULL AS parent_module, 15 AS question_count, 65 AS target_accuracy, 10 AS sort_order
    UNION ALL
    SELECT '常识判断', NULL, 5, 65, 20
    UNION ALL
    SELECT '言语理解与表达', NULL, 30, 82, 30
    UNION ALL
    SELECT '数量关系', NULL, 20, 65, 40
    UNION ALL
    SELECT '数字推理', '数量关系', 5, 82, 45
    UNION ALL
    SELECT '判断推理', NULL, 45, 75, 50
    UNION ALL
    SELECT '资料分析', NULL, 20, 88, 60
  ) m ON 1 = 1
 WHERE b.is_active = 1;

-- ---------------------------------------------------------------------------
-- 2. plan_weeks：6 周（2026-10-30 → 2026-12-06）
--
-- target_questions 仍留 NULL：计划原文只给套卷数与每日最低时长，
-- 没有周题量；填估算值会把「估算」伪装成「计划目标」（AGENTS §2.5）。
--
-- 目标套卷合计：1 + 1 + 1 + 2 + 2 + 0 = 7。
-- ---------------------------------------------------------------------------
DELETE FROM plan_weeks;

INSERT INTO plan_weeks (
  week_no, start_date, end_date, theme, target_sets, target_questions, note
) VALUES
  (1, '2026-10-30', '2026-11-05', '诊断 + 政治/常识起步', 1, NULL, '2025 江苏A（诊断）· 45–60min/天'),
  (2, '2026-11-06', '2026-11-12', '数量/资料/数推', 1, NULL, '2024 江苏A · 60min/天'),
  (3, '2026-11-13', '2026-11-19', '判断/言语强化', 1, NULL, '2023 江苏A · 60min/天'),
  (4, '2026-11-20', '2026-11-26', '全科 + 限时', 2, NULL, '2022/2021 江苏A · 75min/天'),
  (5, '2026-11-27', '2026-12-03', '全真冲刺', 2, NULL, '2020 江苏A + 模考 · 75min/天'),
  (6, '2026-12-04', '2026-12-06', '考前保温', 0, NULL, '错题/政治/公式 · 30min/天');
