-- 0002_detail_status.sql —— 逐题明细采集的运维字段（T1.5）
--
-- 为什么单独一个迁移文件：0001 已经应用过，改它会触发 checksum 校验失败
-- （migrate.ts 会拒绝执行并提示「已应用的迁移不允许修改」）。
--
-- 与 report 那套运维字段（report_status / report_attempts /
-- report_last_tried_at / report_last_error）完全对称，便于复用选择器逻辑。
--
-- ⚠️ detail_status 多一个取值 'not_applicable'：
--    真题/模考（sheet_type IN (1,2)）**不拉 detail**（逐题 time 恒为 0，D7），
--    它们逐题对错已从 report.answers 拿到，没有明细可补。
--    标成 not_applicable 后，选择器永久跳过；此时 detail_fetched_at 保持 NULL，
--    **禁止**用 now 冒充「已拉过」—— 那会让 T1.8 增量同步误判成最新数据。

ALTER TABLE sessions ADD COLUMN detail_status TEXT
  CHECK (detail_status IN ('ok', 'absent', 'invalid', 'error', 'not_applicable'));

ALTER TABLE sessions ADD COLUMN detail_attempts INTEGER NOT NULL DEFAULT 0;

ALTER TABLE sessions ADD COLUMN detail_last_tried_at INTEGER;

ALTER TABLE sessions ADD COLUMN detail_last_error TEXT;

-- 选择器用：待补明细的会话（status=1 且非真题 且 还没成功拉过）
CREATE INDEX idx_sessions_detail
  ON sessions(sheet_type, detail_fetched_at, detail_status);
