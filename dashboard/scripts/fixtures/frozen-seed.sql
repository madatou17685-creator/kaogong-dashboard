-- M39.1 frozen fixture（只给 FRZ-01..05 用，不复制生产库）
--
-- 时间基准：ASOF = 2026-11-16T00:00:00+08:00 = 1794758400000。
-- 所有 updated_time 都写成绝对毫秒，避免测试随运行日期漂移。
--
-- 期望值推导（手推，不许跑一次抄输出）：
--   FRZ-01：6 场 = 完成 3 + 未完成 3；未完成里 updated_time 为 -30d/-8d 的 2 场
--           早于 asOf 的 7 天 cutoff（-1d 那场仍算进行中）。
--           完成率 3/6=50%，未完成率 3/6=50%，弃卷率 2/6=33.33%。
--   FRZ-02：overview total=6、completed=3、uncompleted=3、abandoned=2；
--           sheet_type IN (1,2) 且 status=1 的真题 2 套，answer_count/question_count
--           均为 10/10，达到 0.9 有效套卷阈值，所以 valid=2。
--   FRZ-03：练习场只有 S3（status=1, sheet_type=3）；正耗时样本
--           [10,20,30,40,50] → median=30；
--           P90 线性插值 idx=(5-1)*0.9=3.6 → 40 + (50-40)*0.6 = 46
--           （nearest-rank 会得到 50，所以这条锁死算法）。
--   FRZ-04：14 天 ×（answered 10 / correct 7 / seconds_known 600）
--           = 140 / 98 / 8400。
--   FRZ-05：wrong_questions 5 行 = 3 active + 2 cleared；
--           最新 snapshot answer_count=30；
--           debtRatio = active / reportAnswerCount = 3/30 = 10%。

BEGIN;

-- ── sessions：6 行 ────────────────────────────────────────────────────────
INSERT INTO sessions (
  exercise_id, name, sheet_type, status, updated_time,
  question_count, answer_count, correct_count, score, full_mark,
  elapsed_time, paper_id, report_fetched_at, report_status,
  detail_fetched_at, detail_status
) VALUES
  (1001, '2026 江苏A 模考一', 1, 1, 1791302400000,
   10, 10, 7, 70, 100, 0, 9001, 1791302400000, 'ok', NULL, 'not_applicable'),
  (1002, '2026 江苏A 模考二', 2, 1, 1793030400000,
   10, 10, 6, 60, 100, 0, 9002, 1793030400000, 'ok', NULL, 'not_applicable'),
  (1003, '智能练习一', 3, 1, 1794585600000,
   15, 15, 10, 0, 0, 150, NULL, 1794585600000, 'ok', 1794585600000, 'ok'),
  (1004, '未完成一', 3, 0, 1792166400000,
   10, 3, 1, 0, 0, 0, NULL, NULL, NULL, NULL, NULL),
  (1005, '未完成二', 3, 0, 1794067200000,
   10, 0, 0, 0, 0, 0, NULL, NULL, NULL, NULL, NULL),
  (1006, '未完成三', 3, 0, 1794672000000,
   10, 0, 0, 0, 0, 0, NULL, NULL, NULL, NULL, NULL);

-- ── answers：35 行 = S1 10 + S2 10 + S3 15 ────────────────────────────────
-- 真题（S1/S2）逐题 time_sec 恒 0（D7）；练习 S3 只有 5 条正耗时。
INSERT INTO answers (session_id, question_id, question_index, choice, correct, answer_status, time_sec, flag) VALUES
  -- S1：7 对 3 错
  (1001, 1101, 1, 'A', 1, 1, 0, 0),
  (1001, 1102, 2, 'B', 1, 1, 0, 0),
  (1001, 1103, 3, 'C', 1, 1, 0, 0),
  (1001, 1104, 4, 'D', 1, 1, 0, 0),
  (1001, 1105, 5, 'A', 1, 1, 0, 0),
  (1001, 1106, 6, 'B', 1, 1, 0, 0),
  (1001, 1107, 7, 'C', 1, 1, 0, 0),
  (1001, 1108, 8, 'D', 0, -1, 0, 0),
  (1001, 1109, 9, 'A', 0, -1, 0, 0),
  (1001, 1110, 10, 'B', 0, -1, 0, 0),
  -- S2：6 对 4 错
  (1002, 1201, 1, 'A', 1, 1, 0, 0),
  (1002, 1202, 2, 'B', 1, 1, 0, 0),
  (1002, 1203, 3, 'C', 1, 1, 0, 0),
  (1002, 1204, 4, 'D', 1, 1, 0, 0),
  (1002, 1205, 5, 'A', 1, 1, 0, 0),
  (1002, 1206, 6, 'B', 1, 1, 0, 0),
  (1002, 1207, 7, 'C', 0, -1, 0, 0),
  (1002, 1208, 8, 'D', 0, -1, 0, 0),
  (1002, 1209, 9, 'A', 0, -1, 0, 0),
  (1002, 1210, 10, 'B', 0, -1, 0, 0),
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

-- ── daily_rollup：14 行连续，2026-11-01 .. 2026-11-14 ─────────────────────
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

-- ── wrong_question_tags：3 行，归属已知 ───────────────────────────────────
INSERT INTO wrong_question_tags (
  question_id, keypoint_id, module, name, path, depth, is_leaf
) VALUES
  (2001, 3001, '言语理解与表达', '对应关系-前后呼应',
   '言语理解与表达 > 逻辑填空 > 对应关系-前后呼应', 2, 1),
  (2002, 3002, '判断推理', '图形推理-数量类',
   '判断推理 > 图形推理 > 数量类', 2, 1),
  (2003, 3003, '资料分析', '增长率',
   '资料分析 > 增长率', 1, 1);

-- ── report_snapshots：1 行，只给 FRZ-05 做分母 ────────────────────────────
INSERT INTO report_snapshots (
  captured_at, quiz_id, quiz_name, forecast_score, answer_count, correct_count
) VALUES (1794672000000, 31, '江苏省考（A类）', 69.0, 30, 20);

COMMIT;
