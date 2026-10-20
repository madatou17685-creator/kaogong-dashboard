-- T5.4 性能索引
--
-- 只新增索引，不改 0001–0005 的任何表/列。
--
-- 1) 慢题 Top10：getSlowestAnswers 的排序是
--      ORDER BY time_sec DESC, session_id DESC, question_id DESC
--    三列顺序与查询绑定；ORDER BY 改了必须重新评估这个索引。
--    单列 (time_sec DESC) 只能消掉 SCAN，仍会留
--    TEMP B-TREE FOR LAST 2 TERMS；三列复合版才能消掉临时排序。
CREATE INDEX IF NOT EXISTS idx_answers_time
  ON answers(time_sec DESC, session_id DESC, question_id DESC);

-- 2) 单场考点统计 / 数字推理：session_keypoints WHERE name = ?
--    当前计划是 SCAN 4,772 行；建索引后为 SEARCH。
CREATE INDEX IF NOT EXISTS idx_skp_name
  ON session_keypoints(name);
