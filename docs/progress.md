# 进展记录

> 格式：`日期 / 任务ID / 实际耗时 / 偏差原因`
> 每完成一个任务卡追加一行。**不要事后补记**。

| 日期 | 任务 | 耗时 | 备注 |
|---|---|---|---|
| 2026-10-18 | 环境初始化（T0.1 部分） | 0.5h | 建仓库、workspaces、`@kg/fenbi`、`@kg/web`、`@kg/db`；`verify.ts` 9/9 通过 |
| 2026-10-19 | T1.1 迁移器与建库 | 0.4h | 11 张表一次建全；重复执行幂等；checksum 变更会拒绝执行。偏差：SQL 列定义末尾多逗号导致首次 `near ")"`，已修（注释移到 `);` 之后） |
| 2026-10-19 | T1.3 回填练习历史 | 0.3h | 13 页 / 375 条；`verify` 17/17。偏差：初版把「重复 id」判重放在 `break` 之后，末页 15 条未计入 `seen`（`unique=360`），已调整判重顺序到 `break` 之前 |
| 2026-10-19 | T1.2 请求封装加固 | 0.3h | 429/5xx 指数退避 3 次（1s/2s/4s ±20%）、20s 超时、`RequestCounter` 回调、4xx 不重试、AuthError 不重试；新增 5 条 verify 断言。偏差：①verify 里「排名」断言因全站用户数从 12446083 增至 12458802 而失败（排名 392913→393530），已用未改动的原始 `http.ts` 复现同样数值，确认与本次改动无关；②为验证重试加了 `FENBI_HOST_OVERRIDE` / `FENBI_RETRY_BASE_MS` / `FENBI_TIMEOUT_MS` 三个仅测试用的环境变量，`FENBI_HOST_OVERRIDE` 在 `NODE_ENV=production` 下失效 |
| 2026-10-19 | 修正 `verify.ts` 排名断言 | 0.1h | 按批准方案把「绝对名次相等」改为「百分位 ±0.01pt」。理由：全站用户每日增长，绝对名次必然漂移（10-18 基线 392913/12446083 = 3.1569%；10-19 实测 393530/12458802 = 3.1587%，差 0.0017pt）。断言基线仍取自任务书 §1.1 的 392913/12446083，**未放宽验收值**，只换了比较维度 |
| 2026-10-19 | T1.4 拉取单场 report | 0.9h | 151/151 成功、0 失败；chapters 263、keypoints 4772、name_source 138/125/0；`verify` 33/33。三处修正均落地：①status=0 只打印跳过、不写字段（4224866735 验证）；②`upsertHistoryRows` 增加 0→1 状态自愈（清 report_status/attempts/last_tried_at，1→1 不动）；③`applyReport` 不写 name。偏差：`--ids 123` 不在库仅记 `sync_runs.error`、不建行，故 absent 的落库行为改由「不在库的 id」这一分支体现，未污染 sessions 表 |
| 2026-10-19 | T1.4 扩展 answers 骨架写入 | 0.2h | **设计变更，非回归**：`applyReport` 新增 `answers` 骨架写入（`correct`/`answer_status` 来自 `report.answers`），因为 T1.5 发现 `detail.userAnswers` 没有正确性字段，逐题对错只能由 report 阶段产生。用 UPSERT 而非先删后插，避免 `--reports --force` 回退 T1.5 的明细列。`--reports --force` 重跑后 answers 4109 / chapters 263 / keypoints 4772 均不变 |
| 2026-10-19 | T1.5 逐题作答明细 | 0.8h | 两阶段写入：阶段 1（`--reports`）写 4109 行骨架，阶段 2（`--details`）125 次请求补 time/flag/choice/question_index，updated=988 timed=948 orphan=0。`verify` 45/45。偏差：`time_sec IS NULL` 实测 236 而非预期的 276（实际构成 = 236 条 NULL + 40 条 `time=0`，合计 276 与预期一致）；60 套样本与模块 depth=0 全部复现任务书 §1.5 新表，包括 `69.3`/`61.7` 双分母 |
| 2026-10-19 | T1.6 报告快照 + T1.7 错题清单 | 0.7h | 新增 0003 迁移（4 组变更）、`repo/reports.ts`、`repo/errors.ts`、`syncReport.ts`、`syncErrors.ts`。快照 append-only（连跑两次 → 2 条快照 / 610 行 stats）；错题 849 道、模块 255/201/95/94/91/76/37、`full_path` 全部以 module 开头。`verify` 58/58。偏差：①任务书「3451 条记录」是**原始记录数**（含父子重复），不是节点数；实测 306 节点 / 849 唯一题，已按实测走；②报告树 `correctCount` 字段 305/305 缺失，stats 的 `correct_count` 用 `answerCount × correctRatio / 100` 反算；③`wrong_questions.miss_count` 默认值是 1 而非 0，写入层必须显式赋值 0（已在 0003 注释说明） |
| 2026-10-19 | T2.1 日汇总 + 0004 蓝图 | 0.7h | 98 天 / 375 场 / 151 完成 / 2837 已答 / 1985 对 / 93832 秒 / 126 场有耗时；双向 EXCEPT 0 行；by_module 4109/1985；蓝图一级 90 / 子行 10 / effective 10·20；typecheck + build 通过。偏差：①`sync_runs id=10` 为 absent 分支的合成测试，非真实失败；②成功 rollup 不单独写 `sync_runs`（避免每天 288 条），只有失败才写；③`--json` 仍仅支持 `--status` 与 `verify`，README 已注明 |
| 2026-10-19 | T2.2 覆盖与可信度 | 0.5h | 新增 `queries/coverage.ts`：最新快照 305 节点、六模块覆盖率 2.20/3.19/7.83/2.55/7.49/6.14%、总计 1699/28663=5.93%；父子不求和（63 父 / 44 相等 / 19 不等 / 0 父<最大子）；收缩正确率 prior=最近 n≥30 祖先，唯物史观 53.3147%。ADR 补 D19/D20。偏差：M2-09 初版误把 depth=3 求和（1636）也断言 >1699，已改为逐层精确断言 1699/1980/2184/1636；M2 组随 T2.4 一起提交 |
| 2026-10-19 | T2.3 缺口与 ROI | 0.5h | 新增 `queries/priority.ts`：ROI 用 effective_q（政治 8 / 常识 7 / 言语 15 / 数量 10 / 判断 20 / 资料 20），只取叶子 n>0，n=0 单列未接触；排序 ROI DESC + keypoint_id ASC。Top3 重要会议讲话 0.0777161 / 经济建设 0.0742062 / 和差倍比 0.0565015；模块 ROI 数量 0.2271 / 资料 0.1915 / 常识 0.1178 / 言语 0.1157 / 政治 0.1053 / 判断 0；并列关系 0.0239489。ADR D21（effective_q 与量纲）已随 T2.2 提交。偏差：为让 T2.3 单独可编译，把 `loadActiveBlueprint` 从 projection 移到 priority（同一实现，无行为变化） |
| 2026-10-19 | T2.4 蓝图折算分 + M2 组 | 0.8h | 新增 `queries/projection.ts`：完整蓝图题量（数量 15、判断 25），子行数字推理/科学推理各 5；A=60.2988，B=61.8544，B−A=1.5556；科推 60% 情景 +3.3333；模块正确率默认原始值，收缩版仅敏感性分析。返回 `method` 与每行来源 report/session/zero/scenario；B 来源覆盖 6/1/1。新增 `scripts/checks/metrics.ts` 20 条并挂入 verify：M2 20/20、全量 83/83；typecheck + build 通过。偏差：M2-09 初版误断言 depth=3 求和 >1699，已改为精确 1699/1980/2184/1636；`loadActiveBlueprint` 复用 priority 的 loader，避免两套校验 |
| 2026-10-19 | T2.5 速度指标 | 0.4h | 新增 `queries/speed.ts`：last60 模块均值 55.0/62.4/65.2/111.7/33.5/42.7，all125 57.8/65.8/112.7/81.8/34.2/42.7；last60 整体 61.7 秒/卷面、69.3 秒/已答；all125 67.7；整体中位数/P90（all125，948 条 time>0）=58/164。模块级无中位数/P90（answers 无 module/keypoint_id），M2-24 断言字段不存在。ADR 补 D22。偏差：① all125 的 988 是 `time_sec IS NOT NULL`，不是 `sessions.answer_count` 983（差 5 条 status=10 但有耗时），两个分母都返回；② last60 整体中位数/P90 为 53/141（448 条），M2-23 按用户口径用 all125 的 948 条 |
| 2026-10-19 | T2.6 习惯指标（含 T2.5 修正） | 0.5h | 新增 `queries/habits.ts`：活跃日 98/57/56；最长连续 6（answered>0）；最近作答 2026-04-20（asOf=2026-10-19，182 天）；断档 any 326（2023-02-09→2024-01-01）/ answered 400（2024-10-15→2025-11-19）；完成率 40.3% / 未完成 59.7% / 弃卷 59.5%（223/375）；时段峰值 17:51 / 19:32 / 00:28。ADR 补 D23。**T2.5 修正**：P90 写死线性插值并新增 M2-25（last60=141.2，nearest-rank 会得 144）；`timedRecords` 改名 `recordsWithTimeField`（988 含 40 条 time=0），删除 `secondsPerTimedRecord`；新增 `secondsPerPositiveRecord`=87.3，保留 `secondsPerSessionAnswered`=84.2（分母 983，与 988 差 5 条：4 场 choice='' 异常）。偏差：T2.5 已单独提交，本轮修正随 T2.6 commit 落地；verify 93/93 |
| 2026-10-19 | T2.7 错题负债 | 0.3h | 新增 `queries/errors.ts`：活跃 849 / 清除 0 / Σmiss 0；模块 255/201/95/94/91/76/37（含非大纲，Σ=849）；负债率 849/3230=26.28%；`tracking_since=2026-10-19`、`tracking_days=0`、`aging_mode='observed_since_tracking'`；周新增/清除因 tracking<7 天返回 null；账龄 0-6 天桶 849，明确标注「观测账龄」。ADR 补 D25（D24 留给 T2.8 有效套卷阈值）。偏差：模块顺序按 `MODULE_ORDER`（政治在前），计数与用户顺序一致；M2-31~33，verify 96/96 |
| 2026-10-19 | T2.8 套卷指标 | 0.4h | 新增 `queries/sessions.ts`：有效套卷阈值 0.9（与分数无关）；valid 15 套均值 64.21 / 总体 sd 3.92 / 最低 57 / 最高 73.3 / 平均百分位 60.7；partial 11 套均值 14.20 / 最低 0 / 最高 33 / 平均百分位 0.2，stdDev=null 且不参与 valid；all 26 只给计数/清单、stats=null；云南卷 3900638915 = 73.3/63.3/77；总览 375/151/224/223，套卷完成 26 / 有效 15。ADR 插入 D24（总体标准差公式与阈值理由）。M2-34~38，verify 101/101。偏差：partial 标准差按需求返回 null（不计算）；all 不提供均值 |
| 2026-10-19 | T2.9 指标纯函数单测 | 0.4h | 不装 vitest/jest，Node 24.22 `node --test` 直接跑 `.test.ts`；7 个测试文件、8 组纯函数/算法、**35 个用例，pass 35 / fail 0**。覆盖 shrink、roi、projectionA/B、coverage 聚合（父不 sum 子）、dailyRollup NULL 语义、validExam 0.89/0.9/0.91、streakGap（空/单日/连续 6/断档 326·400）、percentile（1..100→P90 90.1/P50 50.5）。为共享公式，生产代码抽出并复用纯函数：coverage shrink/ratio/summarizeDepth0、priority roiScore、projection projectionScore、rollup deriveDailyRollupTiming；数值无变化。`npm test` 35/35，verify 101/101，typecheck + build 通过 |
| 2026-10-19 | T3.1 Next.js 初始化 | 0.4h | 依赖 `next-themes@0.4.6` / `lucide-react@1.59.0` / `@kg/db`（workspace）；`dev` / `start` 绑定 `127.0.0.1`。偏差：① 首次 build 在 TS 检查阶段报 TS5097（workspace 包内部用 `.ts` 后缀导入），按约定先试 `transpilePackages` 无效，确认 Turbopack 已 `Compiled successfully` 后移除；最终在 `apps/web/tsconfig.json` 加 `allowImportingTsExtensions`，build 通过。② 临时 spike 验证 `/spike` 为 ◐ Partial Prerender（`io()` 生效），`.next/static` 无 `node:sqlite` / `DatabaseSync` / `@kg/db`；无库 build exit 0 且不建库，`/spike` 200 含「数据库不可用」，恢复后显示 375；spike 已删除 |
| 2026-10-19 | T3.2 设计令牌 | 0.4h | `globals.css` 两套 CSS 变量 + `@custom-variant dark` + `@theme` 颜色映射；深色默认 `#0A0A0A` / `#111` / white 8% / `#2DD4BF`；移除 Geist，改系统 CJK 字体栈；根布局 `suppressHydrationWarning` + `ThemeProvider`；`ThemeToggle` 带挂载占位；`body` 改 `min-h-dvh`；`/theme-preview` 临时展示 12 色块 / 字号阶梯 / 卡片 / 数字 / 按钮。验证：build 通过；产物含 `--color-accent:var(--accent)`、`--color-canvas`、`--radius-card:.75rem`、`.dark{...--canvas:#0a0a0a...}`、`min-height:100dvh`；`/theme-preview` 200 + `lang="zh-CN"` + `<title>考公仪表盘</title>` + next-themes 注入 `kg-theme`；ThemeToggle 实测 dark→light（body `#0A0A0A`→`#FAFAFA`，accent `#2DD4BF`→`#0D9488`，localStorage=`light`）；CDP 390/1440 均 `scrollWidth === innerWidth` 且无超宽元素；typecheck、`npm test` 35/35、verify 101/101。偏差：① Tailwind v4 `@theme inline` 不把 `--color-*` 写入产物，改为普通 `@theme`（主题切换仍走运行时变量）；② T3.1 删除 spike 后 `.next/dev/types` 残留旧路由，build 报 TS2307，清 `.next` 后恢复；③ headless Chrome `--window-size=390` 实际最小 500px，改用 CDP `Emulation.setDeviceMetricsOverride` 验证真实 390/1440 |
| 2026-10-19 | T3.4 数据访问层 | 0.4h | 新增 `lib/db.ts`（`server-only`、从 cwd 向上找 `kaogong-dashboard`、`resolveDbPath` 进程内缓存、`globalThis` 只读单例、懒加载、`query_only`、`DbUnavailableError`）、`lib/queries/meta.ts`、`/api/health`（`await io()`、200/375、无库 503、`no-store`）。验证：build 路由 `/api/health`=ƒ；有库 200/375；无库 build exit 0 且不建库，health 503 + theme-preview 200，dev 日志含「health: 数据库不存在：...」，恢复后 1,650,688 字节且 200/375；`.next/static` 无 `node:sqlite`/`DatabaseSync`/`@kg/db`；`openReader` 仅 `lib/db.ts` 1 处；typecheck、35/35、101/101。偏差：Turbopack 报 2 条动态 fs tracing 警告，不影响本地运行，已记入 backlog，未加 `turbopackIgnore` |
| 2026-10-19 | T3.3 AppShell + 8 路由 | 0.5h | 新增 `AppShell`（240px 固定侧栏、移动端抽屉、遮罩/Esc/路由切换关闭、body overflow 锁定）、`TopbarMeta`（`await io()` + Suspense、Asia/Shanghai、三档新鲜度、DB 不可用只坏顶栏）、`/` redirect、8 个占位页；`theme-preview` 移入 `settings/preview`，去掉重复 ThemeToggle/嵌套 `<main>`。验证：build 路由 `/`=○、8 页 + preview=◐、health=ƒ；9 路由 200，`/` 307→/overview，`/theme-preview` 404；`/settings/preview` 的设置链接 `href="/settings"` + `aria-current="page"`；390/1440 `scrollWidth === innerWidth`、offenders=[]；抽屉打开 `body overflow=hidden`、关闭恢复；无库 `/overview` 200 含「数据库不可用」、aria-current 正确、无 500，恢复后「数据截至 10-19 19:34」；`.next/static` 无 `node:sqlite`/`DatabaseSync`/`@kg/db`/`readTopbarMeta`；typecheck、35/35、101/101。偏差：① `git mv` 需先建 `settings/preview` 目录；② 移动后多一个 `</div>`，已修；③ 删除 `/theme-preview` 后 `.next/dev/types` 残留旧路由，清 `.next` 重建；④ dev 日志有 Next 的 `Could not validate instant`（NEXT_REDIRECT）提示，生产 build/307 正常，未改 redirect |
| 2026-10-19 | T3.5 本地访问边界 | 0.3h | README 补本地使用边界与 Tailscale `tailscale serve` 反代说明；dashboard README 补命令速查表（含写库/不写库）、`--json` 范围、`--reports` vs `--incremental`、`DB_PATH`；新增 `scripts/checks/web.ts` 6 条静态断言并挂入 verify。验证：WEB 6/6、全量 107/107、typecheck 通过；dev 3108 监听 `127.0.0.1:3108`，局域网 `10.246.8.4:3108` curl exit 7；生产 3109 监听 `127.0.0.1:3109`，health 200/375，局域网 curl exit 7；生产无库 health 503 + `/overview` 200 含「数据库不可用」，恢复后 200/375 + 「数据截至 10-19 19:34」。偏差：root README 的 Tailscale 写法用 `tailscale serve` 反代（应用只监听回环，不能直连 tailscale-ip:3000）；dashboard README 的 101 改 107；未新增 `rollup` alias，命令表用现有 `npm run sync -- --rollup` |
| 2026-10-19 | T3.6 基础组件库 | 0.5h | 新增 `KpiCard` / `Panel` / `CoverageRing` / `Heatmap` / `DataTable` / `EmptyState` / `Skeleton` / `ErrorState` / `Sparkline`，全部 Server Component，零新增依赖；`sparkline` 内联 SVG，`Heatmap` CSS grid，`DataTable` 走 URL 排序/分页。`/settings/preview` 保留令牌展示 + 6 个组件区，静态 fixture 8 行 / pageSize 5，`searchParams` 由 Suspense 包裹，非法参数回退。验证：build `/settings/preview`=◐；默认页含 68.29 / 5.9% / 热力图 35 天 / DataTable 表头 / EmptyState / Skeleton / ErrorState / `aria-sort="descending"`；p1 首行「逻辑填空」，p2（accuracy asc, page 2）首行「增长率」，accuracy th `aria-sort="ascending"`，分页「第 2 / 2 页」「共 8 条」，name 链接 `sort=name&dir=desc&page=1`；非法参数回退 n desc / 第 1 / 2 页；`page=999` clamp 到第 2 / 2 页；CDP 390/1440 `scrollWidth === innerWidth`、offenders=[]，390 下 DataTable 容器 `560 > 324` 内部可滚、1440 不滚；bundle 无 `node:sqlite`/`DatabaseSync`/`@kg/db`；无库预览 200 + 「数据库不可用」+ 组件仍渲染，恢复后「数据截至」；typecheck、35/35、107/107。偏差：HTML 分页文案被 React 注释与 RSC payload 拆开，验证时先去 `<script>`/注释再取文本；流式 HTML 中空态表 footer 先于真实表出现，p1/p3 用「第 1 / 2 页」存在性判定；未引入 number-flow/recharts，按用户要求用内联 SVG / CSS grid |

## M2 总结（2026-10-19）

- **9 张任务卡全部完成**：T2.1–T2.9；实际耗时 0.7 + 0.5 + 0.5 + 0.8 + 0.4 + 0.5 + 0.3 + 0.4 + 0.4 = **4.5h**。
- **verify 101 条断言**：RPT 9 / HIS 8 / SES 11 / ANS 12 / SNP 9 / ERR 4 / INV 5 / RTY 5 / M2 38。
- **8 组纯函数单测 / 35 个用例**：`node --test`，pass 35 / fail 0；不新增依赖，测试不读库。
- **新增迁移 0004_blueprint.sql**：`blueprints` / `blueprint_modules` / `daily_rollup.seconds_known` / `timed_sessions`。
- **关键口径**：D19 报告树不是分区；D20 收缩先验 n≥30；D21 ROI 用 effective_q；D22 速度四分母 + P90 线性插值；D23 习惯 streak/双断档；D24 有效套卷 0.9 + 总体标准差；D25 错题观测账龄。
- 数据层与指标层就绪；M3 全部完成（T3.1–T3.6）。

## 当前状态

- [x] 仓库根 `git init`（分支 main）
- [x] `dashboard/package.json`（`kaogong-dashboard`，workspaces）
- [x] `packages/fenbi`：config / http / api 已库化，新增 `getExerciseReport` / `getExerciseDetail` / `getQuizzes`
- [x] `.secrets/cookie.txt`（600，已 gitignore）
- [x] `apps/web`：Next.js 16.4.2 脚手架，`npm run build` 通过
- [x] `scripts/verify.ts`：报告口径 9 项断言全过
- [x] `AGENTS.md`、`docs/adr/0001-metrics.md`
- [x] T1.1 迁移器与建库（11 张表，`npm run db:migrate` 幂等）
- [x] T1.3 回填练习历史（375 条，`verify.ts` 17/17）
- [x] T1.2 请求封装加固（退避重试 / 20s 超时 / 请求计数，`verify.ts` 21/22）
- [x] T1.4 拉取单场 report（151/151，chapters 263 / keypoints 4772，`verify.ts` 33/33）
- [x] T1.5 逐题作答明细（answers 4109，两阶段写入，`verify.ts` 45/45）
- [x] T1.6 报告快照与考点树（305 节点 / depth 6-29-119-151，append-only）
- [x] T1.7 错题清单（849 道 / 7 模块，按自然日判定清除，`verify.ts` 58/58）
- [ ] T0.3 `.env` 实际写入（目前只有 `.env.example`）
- [ ] T1.8 增量同步策略

## 已知偏差

- ~~`verify.ts` 的「排名」断言绑定 2026-10-18 的实时快照~~ **已解决（2026-10-19）**：
  改为「百分位 ±0.01pt」断言，基线仍取任务书 §1.1 的 `392913/12446083 = 3.1569%`，
  只换比较维度，不放宽验收值。
- **`sync_runs id=10` 为 absent 分支的合成测试，非真实失败**：2026-10-19 用
  `npm run sync -- --reports --ids 999999999` 验证「采集后自动重算 daily_rollup」，
  该 id 不在库，requests=0、absent=1，未写任何 sessions；按审计日志不改写/不删除。

## 任务记录

| 2026-10-19 | T4.1 总览页 | 1.1h | 新增 `getRecentSessions`（确定性排序 `updated_time DESC, exercise_id DESC`）、`queries/trend.ts`（range 白名单 + 逐日补窗 + 月度聚合 + 累计 + 6 档热力图）、`queries/keypoints.ts`（排序白名单/分页/快照/错题前缀/同模块 Top3/建议动作）、`components/charts/volume-accuracy-chart.tsx`（recharts ComposedChart，`"use client"` 叶子）、`lib/queries/overview.ts` + 页面。总览 6 KPI = 68.29 / 60.30 / 5.93% / 0 天 / 0 题 / 26.3%，Top5 = 重要会议讲话→经济建设→和差倍比问题→综合分析→对应关系-前后呼应；30 天窗口锚定 2026-04-20（180 题 / 89.4% / 7 活跃日）；空库 200 + 引导，无库 200 + DbErrorState。ADR：修正 D3、补 D21、新增 D26。verify M4 组 8 条，107→115。偏差：① 折算分与覆盖率均按 4 舍 5 入显示，预测分 68.2949→68.29（不是 68.30），title 给全精度；② 热力图从 5 档改为 6 档（0 无记录 + 仅记录 + 四档题量），否则 98 色块与「41 天最浅色」无法同时成立；③ 图表折线改 `domain=[0,1]` 并加 dot，否则孤立作答日不可见；④ 390 下 Panel 需 `min-w-0`，否则 `truncate` 的 min-content 撑破网格 |

| 2026-10-20 | T4.2 趋势页 | 1.2h | 新增 `queries/trend.ts`（range 解析/逐日补窗/月度聚合/累计/6 档热力图/`resolveLastRecord`）、`charts/daily-area-chart.tsx`（ComposedChart 双轴：面积=题量、线=正确率）、`monthly-bar-chart.tsx`、`cumulative-chart.tsx`、`ScrollToEnd`、`Heatmap` 加 `showMonthLabels` + 6 档。四个 range 实测：7 天 2026-04-14→04-20 10 题 100.0% 1 活跃日；30 天 03-22→04-20 180 题 89.4% 7 天；90 天 01-21→04-20 1473 题 72.7% 21 天；全部 2022-03-03→2026-10-15 2837 题 70.0% 56 天 / 98 记录日。非法 range（365）回退 30 并显示提示条。热力图 98 色块、6 档 1595/42/23/16/6/11。390/1440 scrollWidth===innerWidth。M4-06/M4-07 扩为四区间+渲染序列断言，115/115 不变。偏差：①「全部」必须用最后一条**记录**日（2026-10-15）而非最近作答日，否则 07-08/10-15 两条纯记录日被切掉、记录日只剩 96；②图卡左 margin 原为 -18，46px 的 Y 轴被裁掉首位（1600→600、1200→200），改 0 后恢复；③`captureBeyondViewport` 会触发 ResponsiveContainer 重排导致截图错位，截图脚本改为先拉到整页高度再截视口；④热力图 243 周必然溢出，加 `ScrollToEnd` 默认滚到最近；⑤热力图原 `grid-rows-7` 被挤扁，改显式 `gridTemplateRows: repeat(7,11px)` |

| 2026-10-20 | T4.3 模块与考点页 | 1.4h | 新增 `lib/queries/modules.ts`（6 卡 + 叶子排序/分页 + Treemap 数据）、`module-card.tsx`、`charts/module-treemap.tsx`、`keypoints/row-trigger.tsx`（整行按钮 + 选中态，T4.4 接抽屉）、`modules/page.tsx`。6 卡：政治 51.0/65/覆盖2.20/42.7s/0.1053；常识 47.8/65/3.19/33.5/0.1178；言语 75.0/82/7.83/62.4/0.1157；数量 40.5/65/2.55/111.7/0.2271；判断 77.0/75/7.49/55.0/0；资料 80.7/88/6.14/65.2/0.1915（缺口用收缩值 11.5/15.4/7.5/20.3/0/8.8）。表 198 行 / 10 页，默认 ROI 降序，n<10 共 127 行有灰标；`sort=n&dir=desc` 首行变为「对应关系-前后呼应」，非法参数回退 roi/desc 且 page clamp 到 10。390/1440 scrollWidth===innerWidth。M4-08 扩为「模块卡数字 + 排序白名单 + 同模块 Top3 + 错题前缀」，仍 115/115。偏差：① 政治卡的秒/卷面题实测 42.7s（§1.5 与 getSpeedSummary 一致），任务消息里的 55.0s 实际是判断推理；② 模块卡缺口原用「目标−原始正确率」，与 ROI 的「目标−收缩」不一致，已统一为 getModulePriority().gap；③ recharts Treemap 在 ResponsiveContainer 下同一页两次加载会出现整块空白（测量竞态），改为服务端确定性的二分切分布局（纯 CSS 百分比），只画 depth=0 六块；④ 390 下 Treemap 隐藏、改为模块清单；⑤ DataTable 增加 `minWidthClassName`，窄屏表格从 560 收到 480 |


## 待记录

- 首次 `npm install` 出现 `5 high severity vulnerabilities`（Next.js 依赖树），暂不处理，等 M5 性能阶段统一评估。
- `create-next-app` 在 `dashboard/` 下用 `apps/web` 目标成功；用 `apps/web` 且父目录不存在时会报 "path is not writable"，需先 `mkdir -p apps`。

- 2026-10-19 可复现性验证通过 ✓（从零重建：migrate → history 13 次 → reports 151 次 → details 125 次，共 289 次请求；answers 4109 / timed 948 / 82806 秒 / zero 2925 / null 236 / qidx 988 / choice 988 / chapters 263 / keypoints 4772 / detail ok 125·na 26·null 224 / 60 套 548-488-33808，与重建前逐项相等；verify 45/45）

- 2026-10-19 可复现性验证通过 ✓（T1.6/T1.7 之后，从零重建 5 条写入路径：migrate 3 个迁移 → history 13 → reports 151 → details 125 → report-snapshot 1 → errors 2，共 292 次请求；sessions 375 / answers 4109 / timed 948 / 82806 秒 / chapters 263 / keypoints 4772 / snapshots 1 / stats 305 / catalog 305 / 错题 849（255-201-95-94-91-76-37）/ 60 套 548-488-33808，除快照条数（重建跑 1 次 vs 提交时跑 2 次，属预期）外与备份逐项相等；verify 58/58）

- 2026-10-19 事故记录：`023b235` 误删 ADR D17（暂存区残留的删除被一并提交），`d533f4f` 已恢复，净效果为零。此后提交文档一律用 `git commit -- <path>` 显式带路径，且提交前必须看 `git diff --cached --stat` 逐行核对。
- 2026-10-19 / T1.8 增量同步 / 0.9h / 增量自愈（不记游标，只查库算差集）、互斥 `id < selfRunId`（先到先得）、detail 闸门仅在增量模式生效、时钟兜底 `now+1d`、history 翻页上限 3 页、预算 report/detail 各 40；verify 63/63。偏差：①互斥初版用 `id != selfRunId` 导致自锁（S1 暴露 `total requests=0`），已改 `id < selfRunId`；②S3-B 无法用 `--reports` 测（非增量只补 NULL 不刷新过期），改用探针验证判据 + S3-D 端到端（改 DB 的 `updated_time` 比 API 旧，让 history 覆盖回真实值，`requests=1+1+1=3`）；③S4/S5 各被 1 小时退避静默挡住一次，属测试构造问题，已记入 backlog（手工测试必须清 `*_last_tried_at`）
- 2026-10-19 / T1.9 + T1.10 / 0.6h / T1.10 把 verify 拆成 8 组（RPT/HIS/SES/ANS/SNP/ERR/INV/RTY = 9+8+11+12+9+4+5+5 = 63），每条带唯一 id 与失败 repro（SQL 或可直接执行的命令）；`--only` 支持前缀/精确 id/排除，排除优先于包含；`--json` 走 stdout 单行。T1.9 `--status` 分两级（默认 7 行 / `--verbose` 展开），加库大小、待处理队列、上次同步 requests/failed/duration、新鲜度三档（<6h/6-24h/>24h），并支持 `--status --json`（纯读连接、无符号）；`--help` 标注每个命令是否写库。重构前后 63 条 detail 逐条一致（归一化 id 前缀与耗时毫秒后 diff 为空）。偏差：①`--json` 无法通过普通 `npm run` 使用（npm banner 污染 stdout），改用 `node --experimental-strip-types scripts/verify.ts --json` 或 `npm run --silent`，已在 README 注明；②采集写库命令暂未支持 `--json`（本轮范围是 status/verify），记入 backlog；③任务书 T1.9 的 `--full` / `--watch` 未实现，`--watch` 由 T6.2 launchd 覆盖，记入 backlog
