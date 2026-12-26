-- frozen fixture（FRZ-01..13，不复制生产库；在 openFileTestDb 跑完 9 份迁移后灌入）
--
-- 时间基准：ASOF = 2026-11-16T00:00:00+08:00 = 1794758400000。
-- 所有时间戳均使用绝对毫秒，避免测试随运行日期漂移。
--
-- 手推期望值摘要（全部由公式推导，严禁跑一次抄输出）：
--   FRZ-01：7 场 = 完成 4 + 未完成 3；未完成中 updated_time 为 -30d/-8d 的 2 场
--           早于 asOf 的 7 天 cutoff（-1d 那场仍算进行中）。
--           完成率 4/7，未完成率 3/7，弃卷率 2/7。
--   FRZ-02：真题 3 套 = valid 2（S1=70 avg=62 pct=80; S2=60 avg=65 pct=50）+
--           partial 1（S7=30 avg=60 pct=10, 5/10=0.5 < 0.9）。
--           valid mean=65，总体 stdDev = sqrt((25+25)/2) = 5（样本 stdDev ≈ 7.071）；
--           partial stdDev=null；all.stats=null；S1 delta=+8，S7 delta=-30。
--   FRZ-03：练习场 S3 正耗时 [10,20,30,40,50] → median=30；
--           P90 线性插值 idx=(5-1)*0.9=3.6 → 40 + (50-40)*0.6 = 46（nearest-rank=50）。
--   FRZ-04：daily_rollup 16 天（2026-10-01 + 2026-10-15 仅记录 + 2026-11-01..14 连续 14 天）
--           → answered=150, correct=105, seconds_known=9000。
--   FRZ-05：wrong_questions 5 行（3 active + 2 cleared），snapshot.answer_count=300
--           → debtRatio = 3/300 = 1%；wrong_question_tags 5 行（3 叶子行 / 2 叶子节点 /
--           2 叶子覆盖题 / 1 仅父节点兜底题），Top1 聚类 n=2；observationCount=0 → weekly=null。
--   FRZ-06：活跃日 any=16 / completed=15 / answered=15；
--           asOf=2026-11-16 → longest=14, current=0, daysSince=2；
--           asOf=2026-11-15 → longest=14, current=14, daysSince=1；
--           双断档：anyRecord 2026-10-15→2026-11-01 (17d) vs answeredDay 2026-10-01→2026-11-01 (31d)。
--   FRZ-07：六模块 depth=0 求和 outlineAnswered=200 / outlineBank=2000 → coverage=10%，
--           outsideOutline = 300 - 200 = 100；逻辑填空(301) answer=30 < 子节点之和 20+15=35。
--   FRZ-08：贝叶斯收缩（k=20, PRIOR_MIN_N=30）：
--           唯物史观(n=1,c=1,父政治n=40≥30,prior=0.50) → (1+10)/21 = 11/21；
--           法律基础(n=10,c=5,父常识n=10<30→默认prior=0.60) → (5+12)/30 = 17/30。
--   FRZ-09：ROI 公式与零缺口截断：
--           判断推理(n=40,c=36,target=75%) → shrunk=(36+12)/60=0.80 ≥ 0.75 → gap=0, roi=0；
--           叶子 ROI 按 gap * effectiveQ * share / (1 + ln(1 + unans)) 精确对齐。
--   FRZ-10：0007 迁移种子：江苏A 135 题 / 7 行 / effectiveQ 数量=15 判断=45 / 6 周 7 套。
--   FRZ-11：折算分（raw）：政治 15*0.5 + 常识 5*0.5 + 言语 30*0.7 + 数量剩余 15*0.5 +
--           数推 5*0.8 + 判断 45*0.9 + 资料 20*0.8 = 99.0 → 99/135*100 = 220/3；
--           数量剩余正确率 (18-8)/(30-10) = 0.50 ≠ 父正确率 0.60；
--           情景模拟 math→0.60 差值 = (0.60-0.50)*15/135*100 = 10/9。
--   FRZ-12：快照排名 200/1000 = 20%；keypoint_stats 与 keypoint_catalog 16 节点全对齐。
--   FRZ-13：模块下钻（言语理解与表达）、同模块弱项 TopN 与错题路径前缀计数。

BEGIN;

-- ── sessions：7 行（valid 真题 2 + partial 真题 1 + 练习完成 1 + 未完成 3）───
INSERT INTO sessions (
  exercise_id, name, sheet_type, status, updated_time,
  question_count, answer_count, correct_count, score, full_mark,
  paper_avg_score, paper_rank_pct,
  elapsed_time, paper_id, report_fetched_at, report_status,
  detail_fetched_at, detail_status
) VALUES
  (1001, '2026 江苏A 模考一', 1, 1, 1791302400000,
   10, 10, 7, 70, 100, 62, 80, 0, 9001, 1791302400000, 'ok', NULL, 'not_applicable'),
  (1002, '2026 江苏A 模考二', 2, 1, 1793030400000,
   10, 10, 6, 60, 100, 65, 50, 0, 9002, 1793030400000, 'ok', NULL, 'not_applicable'),
  (1007, '2026 江苏A 中断卷', 1, 1, 1793894400000,
   10, 5, 3, 30, 100, 60, 10, 0, 9003, 1793894400000, 'ok', NULL, 'not_applicable'),
  (1003, '智能练习一', 3, 1, 1794585600000,
   15, 15, 10, 0, 0, NULL, NULL, 150, NULL, 1794585600000, 'ok', 1794585600000, 'ok'),
  (1004, '未完成一', 3, 0, 1792166400000,
   10, 3, 1, 0, 0, NULL, NULL, 0, NULL, NULL, NULL, NULL, NULL),
  (1005, '未完成二', 3, 0, 1794067200000,
   10, 0, 0, 0, 0, NULL, NULL, 0, NULL, NULL, NULL, NULL, NULL),
  (1006, '未完成三', 3, 0, 1794672000000,
   10, 0, 0, 0, 0, NULL, NULL, 0, NULL, NULL, NULL, NULL, NULL);

-- ── answers：45 行 = S1 10 + S2 10 + S7 10 + S3 15 ─────────────────────────
-- 真题（S1/S2/S7）逐题 time_sec 恒 0（D7）；练习 S3 只有 5 条正耗时。
INSERT INTO answers (session_id, question_id, question_index, choice, correct, answer_status, time_sec, flag) VALUES
  -- S1：7 对 3 错
  (1001, 1101, NULL, NULL, 1, 1, 0, 0),
  (1001, 1102, NULL, NULL, 1, 1, 0, 0),
  (1001, 1103, NULL, NULL, 1, 1, 0, 0),
  (1001, 1104, NULL, NULL, 1, 1, 0, 0),
  (1001, 1105, NULL, NULL, 1, 1, 0, 0),
  (1001, 1106, NULL, NULL, 1, 1, 0, 0),
  (1001, 1107, NULL, NULL, 1, 1, 0, 0),
  (1001, 1108, NULL, NULL, 0, -1, 0, 0),
  (1001, 1109, NULL, NULL, 0, -1, 0, 0),
  (1001, 1110, NULL, NULL, 0, -1, 0, 0),
  -- S2：6 对 4 错
  (1002, 1201, NULL, NULL, 1, 1, 0, 0),
  (1002, 1202, NULL, NULL, 1, 1, 0, 0),
  (1002, 1203, NULL, NULL, 1, 1, 0, 0),
  (1002, 1204, NULL, NULL, 1, 1, 0, 0),
  (1002, 1205, NULL, NULL, 1, 1, 0, 0),
  (1002, 1206, NULL, NULL, 1, 1, 0, 0),
  (1002, 1207, NULL, NULL, 0, -1, 0, 0),
  (1002, 1208, NULL, NULL, 0, -1, 0, 0),
  (1002, 1209, NULL, NULL, 0, -1, 0, 0),
  (1002, 1210, NULL, NULL, 0, -1, 0, 0),
  -- S7（中断卷）：3 对 2 错 5 未答
  (1007, 1701, NULL, NULL, 1, 1, 0, 0),
  (1007, 1702, NULL, NULL, 1, 1, 0, 0),
  (1007, 1703, NULL, NULL, 1, 1, 0, 0),
  (1007, 1704, NULL, NULL, 0, -1, 0, 0),
  (1007, 1705, NULL, NULL, 0, -1, 0, 0),
  (1007, 1706, NULL, NULL, 0, 10, 0, 0),
  (1007, 1707, NULL, NULL, 0, 10, 0, 0),
  (1007, 1708, NULL, NULL, 0, 10, 0, 0),
  (1007, 1709, NULL, NULL, 0, 10, 0, 0),
  (1007, 1710, NULL, NULL, 0, 10, 0, 0),
  -- S3：正耗时 5 条（10/20/30/40/50），另有 5 条 time=0、5 条 NULL
  (1003, 1301, 1, 'A', 1, 1, 10, 0),
  (1003, 1302, 2, 'B', 1, 1, 20, 0),
  (1003, 1303, 3, 'C', 1, 1, 30, 0),
  (1003, 1304, 4, 'D', 1, 1, 40, 0),
  (1003, 1305, 5, 'A', 1, 1, 50, 0),
  (1003, 1306, 6, 'B', 1, 1, 0, 0),
  (1003, 1307, 7, 'C', 1, 1, 0, 0),
  (1003, 1308, 8, 'D', 1, 1, 0, 0),
  (1003, 1309, 9, 'A', 1, 1, 0, 0),
  (1003, 1310, 10, 'B', 1, 1, 0, 0),
  (1003, 1311, 11, '', 0, -1, NULL, 0),
  (1003, 1312, 12, '', 0, -1, NULL, 0),
  (1003, 1313, 13, '', 0, -1, NULL, 0),
  (1003, 1314, 14, '', 0, -1, NULL, 0),
  (1003, 1315, 15, '', 0, -1, NULL, 0);

-- ── daily_rollup：16 行（10-01 + 10-15 仅记录 + 11-01..11-14 连续 14 天）───
INSERT INTO daily_rollup (
  date, sessions, completed, answered, correct, minutes,
  by_module, recomputed_at, seconds_known, timed_sessions
) VALUES
  ('2026-10-01', 1, 1, 10, 7, 10, NULL, 1794758400000, 600, 1),
  ('2026-10-15', 1, 0, 0, 0, NULL, NULL, 1794758400000, NULL, 0);

INSERT INTO daily_rollup (
  date, sessions, completed, answered, correct, minutes,
  by_module, recomputed_at, seconds_known, timed_sessions
)
SELECT
  '2026-11-' || substr('00' || CAST(day_no AS TEXT), -2),
  1, 1, 10, 7, 10, NULL, 1794758400000, 600, 1
FROM (
  SELECT 1 AS day_no UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4
  UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8
  UNION ALL SELECT 9 UNION ALL SELECT 10 UNION ALL SELECT 11 UNION ALL SELECT 12
  UNION ALL SELECT 13 UNION ALL SELECT 14
);

-- ── wrong_questions：3 active + 2 cleared ─────────────────────────────────
INSERT INTO wrong_questions (
  question_id, module, leaf_name, full_path,
  first_seen_at, last_seen_at, cleared_at, miss_count, last_miss_at
) VALUES
  (2001, '言语理解与表达', '对应关系-前后呼应',
   '言语理解与表达 > 逻辑填空 > 对应关系-前后呼应',
   1793894400000, 1794672000000, NULL, 0, NULL),
  (2002, '判断推理', '图形推理-数量类',
   '判断推理 > 图形推理 > 数量类',
   1793894400000, 1794672000000, NULL, 0, NULL),
  (2003, '资料分析', '增长率',
   '资料分析 > 增长率',
   1793894400000, 1794672000000, NULL, 0, NULL),
  (2004, '常识判断', '法律常识',
   '常识判断 > 法律常识',
   1793894400000, 1794585600000, 1794585600000, 2, 1794585600000),
  (2005, '数量关系', '工程问题',
   '数量关系 > 工程问题',
   1793894400000, 1794499200000, 1794499200000, 2, 1794499200000);

-- ── wrong_question_tags：5 行（多标签 + 仅父节点兜底）─────────────────────
-- 2001: 叶子 3001 + 非叶子父节点 3000
-- 2002: 双叶子 3001 + 3002（多标签验证）
-- 2003: 仅挂非叶子父节点 3003（parentOnlyQuestions = 1）
INSERT INTO wrong_question_tags (
  question_id, keypoint_id, module, name, path, depth, is_leaf
) VALUES
  (2001, 3000, '言语理解与表达', '逻辑填空',
   '言语理解与表达 > 逻辑填空', 1, 0),
  (2001, 3001, '言语理解与表达', '对应关系-前后呼应',
   '言语理解与表达 > 逻辑填空 > 对应关系-前后呼应', 2, 1),
  (2002, 3001, '言语理解与表达', '对应关系-前后呼应',
   '言语理解与表达 > 逻辑填空 > 对应关系-前后呼应', 2, 1),
  (2002, 3002, '判断推理', '图形推理-数量类',
   '判断推理 > 图形推理 > 数量类', 2, 1),
  (2003, 3003, '资料分析', '资料分析',
   '资料分析', 0, 0);

-- ── report_snapshots：1 行（id=1）─────────────────────────────────────────
INSERT INTO report_snapshots (
  id, captured_at, quiz_id, quiz_name, forecast_score,
  answer_count, correct_count, exercise_count, exercise_day,
  score_rank, total_users
) VALUES (
  1, 1794672000000, 31, '江苏省考（A类）', 69.0,
  300, 210, 20, 15,
  200, 1000
);

-- ── keypoint_stats：16 节点（depth=0: 6, depth=1: 8, depth=2: 2）──────────
-- 六模块 depth=0 合计：answer=200, bank=2000 → coverage=10%, outside=100。
-- 逻辑填空(301) answer=30 < 子节点之和 (20+15=35) 验证非分区树。
INSERT INTO keypoint_stats (
  snapshot_id, keypoint_id, parent_id, name, path, depth,
  answer_count, correct_count, question_count, correct_ratio, target_ratio
) VALUES
  -- 1. 政治理论（n=40 >= 30，给子节点提供 prior=0.50）
  (1, 100, NULL, '政治理论', '政治理论', 0, 40, 20, 200, 50.0, 65.0),
  (1, 101, 100, '唯物史观', '政治理论 > 唯物史观', 1, 1, 1, 50, 100.0, 65.0),
  (1, 102, 100, '重要会议', '政治理论 > 重要会议', 1, 15, 6, 100, 40.0, 65.0),
  (1, 103, 100, '未接触政理', '政治理论 > 未接触政理', 1, 0, 0, 50, NULL, 65.0),
  -- 2. 常识判断（n=10 < 30，子节点回退 DEFAULT_PRIOR=0.60）
  (1, 200, NULL, '常识判断', '常识判断', 0, 10, 5, 200, 50.0, 65.0),
  (1, 201, 200, '法律基础', '常识判断 > 法律基础', 1, 10, 5, 100, 50.0, 65.0),
  -- 3. 言语理解与表达（3 层，含父子节点交叉：301.n=30 < 20+15=35）
  (1, 300, NULL, '言语理解与表达', '言语理解与表达', 0, 40, 28, 400, 70.0, 82.0),
  (1, 301, 300, '逻辑填空', '言语理解与表达 > 逻辑填空', 1, 30, 21, 250, 70.0, 82.0),
  (1, 302, 301, '对应关系-前后呼应', '言语理解与表达 > 逻辑填空 > 对应关系-前后呼应', 2, 20, 12, 200, 60.0, 82.0),
  (1, 303, 301, '关联关系-并列关系', '言语理解与表达 > 逻辑填空 > 关联关系-并列关系', 2, 15, 9, 100, 60.0, 82.0),
  -- 4. 数量关系（含直接子节点「数字推理」，用于验证剩余反算 (18-8)/(30-10)=0.50）
  (1, 400, NULL, '数量关系', '数量关系', 0, 30, 18, 400, 60.0, 65.0),
  (1, 401, 400, '数字推理', '数量关系 > 数字推理', 1, 10, 8, 100, 80.0, 82.0),
  (1, 402, 400, '和差倍比问题', '数量关系 > 和差倍比问题', 1, 20, 10, 200, 50.0, 65.0),
  -- 5. 判断推理（shrunk=0.80 >= target=0.75 → gap=0, roi=0）
  (1, 500, NULL, '判断推理', '判断推理', 0, 40, 36, 400, 90.0, 75.0),
  (1, 501, 500, '图形推理', '判断推理 > 图形推理', 1, 20, 18, 200, 90.0, 75.0),
  -- 6. 资料分析
  (1, 600, NULL, '资料分析', '资料分析', 0, 40, 32, 400, 80.0, 88.0),
  (1, 601, 600, '综合资料', '资料分析 > 综合资料', 1, 40, 32, 400, 80.0, 88.0);

-- ── keypoint_catalog：与 keypoint_stats 同构 17 节点 ──────────────────────
INSERT INTO keypoint_catalog (
  keypoint_id, parent_id, name, path, depth, question_count
)
SELECT keypoint_id, parent_id, name, path, depth, question_count
  FROM keypoint_stats
 WHERE snapshot_id = 1;

COMMIT;
