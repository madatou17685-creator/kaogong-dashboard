# 开发进度日志（活跃版）

> 2026-10-18 至 2026-12-25 的完整历史阶段记录（479 KB）已归档至 [`archive/progress-history-2026.md`](archive/progress-history-2026.md)。
> 历史阶段专项过程文档（原 `tutorial-module.md`、申论早期过程文档群与 2026-11 审查计划）已统一归档至 [`archive/`](archive/)。

| 日期 | 里程碑 / 批次 | 关键交付与实测结果 |
|---|---|---|
| 2026-12-26 | **全景只读深度审计** | 产出 [`audit-full-project-2026-12-26.md`](audit-full-project-2026-12-26.md)，完成 6 维度 50 项发现盘点与 5 批次执行蓝图拍板。 |
| 2026-12-26 | **Batch 1A · 纯工程止血** | 恢复主干 `npm test` 与 `verify --only=KT-03` 双绿灯（`P0-2`）；`ensureLearningSchema` 单事务建表 + `withLearningReader` 损坏降级（`P1-13`）；`setPref(province)` 白名单与学习接口数值/时间边界校验（`P1-17`）；`sync-http` 生产错误脱敏（`P1-15`）；`next.config.ts` 补齐 `[::1]`（`P1-18`）。 |
| 2026-12-26 | **Batch 1B · `shutui` 防剧透专项** | `"shutui"` 接入 `DEDUPE_WORKED_EXAMPLE_COURSES`（`P0-1`）；脱敏 43 处正课/总表/教具原题泄底并经 Python 验算补齐独立盲测题；更新 `ST-03` 并接入 `IR-12G` 反剧透门禁（`P1-23`）。 |
| 2026-12-26 | **Batch 2 · 速算/考情/触控升级** | 速算无限练口径与规范化判分闭环（`P1-1`/`P1-2`）；四省考情预设过滤统一至 `/overview`/`/plan`/`/tutorials`/`/shenlun`（`P1-4`/`P2-1`/`P2-2`/`P2-3`/`P2-8`）；分层治理移动端粗指针触控与 `tuxing-visual-lab` 令牌迁移（`P1-8`/`P1-9`/`P1-10`/`P1-11`）。 |
| 2026-12-26 | **Batch 3 · 拆包/缓存/采集加固** | `/shenlun/q/[paperId]/[questionId]` 首屏 JS 压降至 `654.2 KB`，`/overview`/`/speed`/`/trend` 全部 ≤ `525 KB`（`P0-3`/`P0-4`/`P2-4`/`P2-14`）；3D/物理教具 `IntersectionObserver` 自动懒加载；`/shenlun` 补 `prefetch={false}` + `<Suspense>`（`P0-5`）；`learning.db` 接入 `React.cache` + `data_version` 缓存（`P1-5`/`P1-6`）；编辑态低风险隔离（`P1-7`）；采集器载荷闸门与信号释放锁加固（`P1-12`/`P1-14`/`P1-15`/`P1-16`/`P1-19`）。 |
| 2026-12-26 | **Batch 4 · 门禁解耦/集成测试/文档收口** | 扩充 `frozen-seed.sql` 至 `FRZ-01..13` 并将 `HIS`/`SES`/`ANS`/`SNP`/`ERR`/`M2`/`M4` 全面转为数据增长安全不变量（`P0-6`）；5 处测试与 `COL-03` 统一走真实迁移脚本（`P2-13`）；新增 `/api/{learning,shenlun,practice/queue,tutorials/search,sync}` 与 `settings/actions.ts` 端到端 HTTP 集成测试（`P1-20`）；修复 `e2e-suansuan.ts` 写路径冲突并强制隔离 `KG_LEARNING_DB_PATH`（`P1-21`）；彻底下线遗留重定向路由与空壳 `(reader)/layout.tsx`（`P2-16`）；统一 CDP 脚手架并覆盖 2.0 新路由与 `390×844` 深浅对比度巡检，修复 `verify-tutorial.ts --tutorial all` 缺课静默退出 0（`P1-23`/`P2-15`）；统一部署边界口径（`P0-7`）、重写 `metrics.md`（`P1-25`）、消解 ADR `0002` 重号并标 `0004–0007` 为 `Superseded`（`P1-26`）、归档 1.1 MB 历史过程文档（`P2-17`）并校准全站事实源计数与暂缓清单（`P1-24`）。 |
