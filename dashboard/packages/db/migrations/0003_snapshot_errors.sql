-- 0003_snapshot_errors.sql —— T1.6 报告快照 / T1.7 错题清单
--
-- 注意：ALTER TABLE ADD COLUMN **不能带 CHECK 约束**（SQLite 限制），
-- 所以 detail_status 那套 CHECK 写法在这里用不了；新增列一律允许 NULL，
-- 由写入层保证非空。
--
-- 另外：wrong_questions.miss_count 当年的 DEFAULT 是 1，语义不理想
-- （首次插入若省略该列会变成「已错过 1 次」）。SQLite 不支持修改列默认值，
-- 因此写入层必须**显式**赋值 0，不能依赖默认值。

-- ---------------------------------------------------------------------------
-- 1. 错题表：按自然日去重所需的 last_miss_at
--
-- 为什么需要它：清了错题的判定是「连续 2 个自然日未出现」。
-- 同一自然日内无论跑多少次同步，miss_count 只 +1 —— 这样调代码时
-- 反复重跑不会把 849 道错题误清。
-- 语义：最后一次「被判定为未出现」的时间；从未错过则 NULL。
-- ---------------------------------------------------------------------------
ALTER TABLE wrong_questions ADD COLUMN last_miss_at INTEGER;

-- ---------------------------------------------------------------------------
-- 2. keypoint_stats：补层级字段（M2 覆盖率必需）
--
-- 问题：现在只有 path（字符串）。T2.2 算逐级覆盖率时若想按层级过滤，
-- 只能数 path 里有多少个 " > "，脆弱且易错；T2.4 的 ROI 需要 depth=0 的
-- question_count，若不存 depth 就只能 join keypoint_catalog ——
-- 而 catalog 是「当前口径」，历史快照会串味。
--
-- 代价：每个快照多 3 列 × 305 行，可忽略。
-- 若不现在补，等 M2 发现要 join 时就得重建所有历史快照。
-- ---------------------------------------------------------------------------
ALTER TABLE keypoint_stats ADD COLUMN parent_id INTEGER;
ALTER TABLE keypoint_stats ADD COLUMN name TEXT;
ALTER TABLE keypoint_stats ADD COLUMN depth INTEGER;

-- ---------------------------------------------------------------------------
-- 3. 快照查询索引
--
-- 下游取最新快照统一用 ORDER BY captured_at DESC LIMIT 1，
-- 或 WHERE captured_at = (SELECT MAX(captured_at) ...)。
-- 一天可能产生多条（每次运行 +1，Append-only，不去重）。
-- ---------------------------------------------------------------------------
CREATE INDEX idx_snapshots_captured ON report_snapshots(captured_at DESC);

-- ---------------------------------------------------------------------------
-- 4. 错题常用查询索引
--
-- module + cleared_at：T2.7 的模块分布、T4.7 的负债卡都按这两列过滤。
-- last_seen_at DESC：错题页按最近出现排序。
-- ---------------------------------------------------------------------------
CREATE INDEX idx_wrong_module ON wrong_questions(module, cleared_at);
CREATE INDEX idx_wrong_lastseen ON wrong_questions(last_seen_at DESC);
