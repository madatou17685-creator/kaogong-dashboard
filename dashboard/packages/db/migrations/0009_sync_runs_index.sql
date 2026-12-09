-- 0009_sync_runs_index.sql —— 加速 sync_runs 状态与模式查询
CREATE INDEX IF NOT EXISTS idx_sync_runs_mode_status ON sync_runs(mode, status);
CREATE INDEX IF NOT EXISTS idx_sync_runs_status ON sync_runs(status);
