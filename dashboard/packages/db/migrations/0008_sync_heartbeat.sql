-- 0008_sync_heartbeat.sql —— 全局写互斥锁的心跳列（M37.4）
--
-- 只加一列，不回填：
--   旧行 heartbeat_at 为 NULL，锁判定用 COALESCE(heartbeat_at, started_at) 兜底。
--   旧代码不读该列，功能回滚安全（列会留在库里，不影响 0001–0007 的语义）。
--
-- 为什么需要心跳：固定 10 分钟 TTL 无法区分「长跑仍在写」和「进程已被杀」。
-- collector 每 30s 续期一次，3 分钟无心跳即视为僵尸，允许下一轮接管。

ALTER TABLE sync_runs ADD COLUMN heartbeat_at INTEGER;
