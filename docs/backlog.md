# 待办与范围外想法

> 最后校准：2026-12-29（已完成申论工坊 **Batch 4 内容打磨 + 6 项高 ROI 体验跃迁** 并全量验真；此前已按 [`docs/audit-full-project-2026-12-26.md`](audit-full-project-2026-12-26.md) 完成全项目 5 批闭环、按 [`docs/audit-qbank-zlx600-2026-12-27.md`](audit-qbank-zlx600-2026-12-27.md) 完成 `/qbank` 全 4 批闭环并完成 `tuxing-700` 入库；2026-10 至 2026-11 已完结历史条目归档于 [`archive/backlog-history.md`](archive/backlog-history.md)）。
> 遵循 `AGENTS.md` §4：任务范围外的想法记录在此，不顺手做。

---

## P0（阻断 / 数据安全 / 回归红线）

> **当前 0 项 P0**。2026-12-26 全景审计清单的全部 7 项 P0 与 2026-12-27 `/qbank` 深度审阅的全部 5 项 P0 / 13 项 P1 / 6 项 P2 均已清零：
> - 实测工程基线：`npm run lint`（0 error / 0 warning）、`npm run typecheck`（0 error）、`npm test`（**952/952**，48 suites，含 HTTP API、FSRS 闪卡原子写与 Batch 4 压字/光标/匹配/进化测试）、`npm run build` 与 `npm run qbank:verify` 通过；`npm run verify` 共 **30 组 / 376 条**（`FRZ` **13/13** 离线公式锁 + live **363** 条数据增长安全不变量，含 `QB` 4 条独立题库门禁与 `SL2` 20 条申论门禁），7 门统一 IR 共 **193 讲 / 2,269 教学块 / 1,540 盲测题**，独立题库 `ziliaofenxi-600`（30 套 / 120 篇 / 600 题）+ `tuxing-700`（35 套 / 700 题）共 **65 套 / 1,300 题**。

---

## P1 / P2 · Wave 2 显式暂缓的 Batch C 备忘录（3 项）

本轮全链路 UX 升级优先落地 Batch A（稳定止血、防剧透、触控与去黑话）与 Batch B（冷启动解耦、统一今日备考与跨模块复习流、速算/题库效率升级、申论作答重构、深色媒体与视觉令牌精修）。以下 3 项改动面大、偏结构瘦身与性能重构的任务记入 Batch C，留待后续单开专项推进：

| 编号 | 主题 | 范围与后续切入点 |
|---|---|---|
| **`C1`** | 粉笔 6 页分析区瘦身 | 精简 `/overview`、`/modules`、`/sessions`、`/speed`、`/trend`、`/errors` 中低频重复卡片与次级说明区块，压缩信息密度、聚焦高频诊断指标 |
| **`C2`** | Recharts 换轻量 SVG + 速算 SSR 注水 | 将粉笔分析页中的基础折线/面积/柱状图逐步替换为零依赖轻量 SVG 组件以进一步压降首屏 JS，并为 `/suansuan` 补齐服务端初始状态注水（消除首屏空态闪动） |
| **`C3`** | 合并速算双轨与超千行工作台拆解 | 收敛 `/suansuan/drill` 与 `/suansuan/infinite` 的重复状态与草稿板逻辑，并按领域拆分超千行高耦合工作台组件（`practice-question-view.tsx`、`lesson-workbench.tsx`、`qbank-mock-runner.tsx` 等），同步维护 `WEB-07`、`SS-13` 等回归门禁 |

---

## P1 / P2 · 2026-12-26 全景审计显式暂缓项（共 9 项，来自报告 §4.3）

以下 9 项经 ROI、改动面与回归风险权衡，本轮 5 批计划显式暂缓，留待后续按需单开专项推进：

| 编号 | 所属维度 | 问题摘要 | 暂缓原因与后续切入点 |
|---|---|---|---|
| **`P1-3`** | 速算训练 | `/suansuan/drill` 47 题整组中途刷新无断点续做、退出不留草稿 | 需设计整组进度序列化与清理策略，当前整组耗时可控；后续可持久化活跃组草稿至 `suansuan_state` |
| **`P1-22`** | 自动化门禁 | `M5`/`WEB`/`WB`/`PR` ~30 条门禁仍为 `.includes()` 源码扫描，`M15` 停留在旧 `localStorage` 模型 | 重写工作量（L）偏大；Batch 4 已优先补齐 `/api/*` 与 `settings/actions.ts` 端到端 HTTP 集成测试及扩展 CDP 巡检 |
| **`P2-5`** | 前端性能 | `/shenlun/q/[paperId]/[questionId]/page.tsx` 一次性序列化全卷材料、全部参考、模型与个人素材库 | Batch 3 拆包（`P0-3`）已将首屏 JS 压降至 `654.2 KB`（≤ 750 KB），RSC 数据载荷裁剪收益次于 JS 瘦身 |
| **`P2-6`** | 交互与架构 | `lesson-drawers.tsx` 跨断点缺少 `matchMedia` 自动收口；`scratch-pad.tsx` 与 `annotation-canvas.tsx` 指针/橡皮 UI 封装收敛及 66 个 ≥500 行大组件治理 | 属中长期重构债，强行并入易引入笔迹交互回归；后续拆分须同步维护 `WEB-07` 与 `SS-13` 门禁 |
| **`P2-7`** | 采集载荷闸门 | `guardWrongTree` 缺少合法错题本大幅收缩的人工放行开关（`payload-guards.ts`） | 低频运维场景，当前防误清闸门偏保守更安全；仅在真实遇到合法大幅清错并只读核对 `allCount` 后再加显式 CLI flag，禁止放宽为容差 |
| **`P2-9`** | 数据校验 | `importAllLearningData`（`learning-backup.ts`）与 `saveDraft`（`shenlun/actions.ts`）未对内嵌 JSON 字符串执行 `JSON.parse` 合法性校验 | 本机单用户同源受控写入，风险可控；留待备份/导入导出工具升级时一并补齐 |
| **`P2-10`** | 采集器 CLI | `collector/src/index.ts` `--reports` 异常分支未终止 `--details`、单发写命令缺 `wal_checkpoint(TRUNCATE)`、`parseIds` 未去重 | 属非阻断级 CLI 边角打磨，不影响主同步正确性 |
| **`P2-11`** | 降级与边界 | `/api/tutorials/search` 缺查询词长度限制；`overview`/`modules`/`plan`/`settings` 遇 `query-error` 未改用 `<LoadErrorState />` 细分错误类型 | 极端边界与错误提示精细化，风险低，不影响常规读链路与 `learning.db` 容错底线 |
| **`P2-12`** | 数据库连接 | `packages/db/src/learning-db.ts` `initializedFileKeys` 模块级 `Set` 无上限留存 | 仅在长期运行进程反复打开海量不同临时 DB 路径时增长，单库常态部署内存无感知 |

---

## P2 · 内容补源与长期可选演进

### 1. 笔迹内核 iPad 真机复核
- 继续在 iPad + Apple Pencil 真机复核长批注（>2,000 点）重放耗时、旋屏后 `viewAspect` 映射精度、像素橡皮在 1x 画布边缘表现以及「快划变细」手感；后续按需扩展荧光笔/笔宽/局部橡皮。

### 2. 行测 7 门 IR 教程内容补源与元数据完善
- **`estimatedMinutes` 填报**：`dashboard/packages/tutorial/src/registry.ts` 中 7 门课程仅在取得真实课时/讲义建议时长后补填，**禁止**按页数或题量推算。
- **言语原稿残缺题补录**：张弓言语少量因扫描件缺失选项或材料而降级为静态 `pdf-page` / callout 的例题（如第 1 箭例 3、第 6 箭例 5、极涡、隐私计算等），待拿到完整原稿后按追加 `blockId` 规则补录互动。
- **全文搜索覆盖个人笔记**：`/api/tutorials/search` 当前仅索引 IR 教学内容，后续可在不泄露未作答解析的前提下提供本机 `user_notes` 合并检索。
- **科学推理（`ketui`）2026-12-25 盲测审查内容增强项**：
  - 50 道图示题补充独立解析叠注版 SVG（受力箭头、光路法线、动态电路节点与等高线剖面）；
  - 电路交互教具扩展串/并联开关切换、电源电压调节与重置按钮；
  - 课节页顶部工具栏开关弹窗后偶发折叠/展开跳变排查。

### 3. 申论工坊题库补源与高阶工作流
- **卷源补全与校勘**：`jiangsu-a-2026` 当前为考后回忆整理参考卷，拿到正式官方卷与多机构解析后可替换校勘；浙江 2022 A 卷因源题库未收录保持缺卷，拿到授权完整原件后可补录。
- **2025 江苏历史 hash 边界**：`jiangsu-a-2025/q3` 首条格式点前缀与 `q4` `materialIds` 仅列 `m7` 为保护历史 `questionHash` 兼容而保留；仅在明确授权迁移旧 `attempt` hash 时再统一规范。
- **二稿语义提醒与原生导出**：Batch 4 已落地素材卡翻面去重与 56 组规范词短句对比、8 道原超格小题控格示范（零 `questionHash` 漂移）、外部 AI `revision-audit` 二稿对比精批、25 格纸双向光标定位、四刀压字教练、二稿三联工作台与进化卡、全卷 A4 空白 25 格打包打印与配速对比图、大作文 Top 8 素材推荐与分论点反交叉提醒、首页每日 10 卡微默写与复盘中心二稿收金句入卡；二稿 Diff 本地仍为逐字对比（未做离线语义「表面换词」检测），原生 PDF/DOCX 导出留作可选增强。

### 4. 速算训练与粉笔驾驶舱细化分析
- **速算源答案差异复核**：`ss-61-06-assume-04` 与 `ss-62-05-compare-02` 两处源答案 PDF 存在算术/题干差异，当前标 `excluded` 并按公式值判分，待拿到勘误后再复核。
- **模块考点下钻深化**：`/modules/[module]` 后续可按需增加单场口径「每考点秒/题（严禁与报告正确率混算）」与「二级分支 ROI 排序」；`/sessions/[id]` PPR 返回 HTTP 200+404 内容页与 standalone 构建 Turbopack dynamic fs tracing 警告按需评估。

### 5. 独立题库（`/qbank`）长期演进（来自 2026-12-27 审阅报告 §6）
- **模考成绩趋势图与分套配速雷达**：在 `/qbank` 积累 ≥3 套模考记录后，提供按套次折线图对比「我的得分 vs 花生均分」与「四篇平均配速趋势」（按 `next/dynamic({ ssr: false })` 懒加载 Recharts，严禁拉高 `/qbank` 首屏 JS）。
- **单篇精练「四篇连刷」与单题键盘快捷键提示卡**：在单篇精练打通一键切到下一篇且支持 `?` 唤出快捷键速查（`1–4`/`A–D` 选答、`P` 草稿、`Enter` 提交）。
- **专项刷题自定义组合队列与断点落库**：支持组合筛选（如「仅近 10 套 + 正确率 <55% + 未掌握」），并复用 `qbank_sessions` 已预留的 `topic`/`pitfall`/`review` 会话枚举持久化跨设备断点进度。
- **未来三科（言语/判断/数量）题库导入模板**：`tuxing-700`（`standalone-sets`，35 套 / 700 题）已完结；后续基于 `QbankStructureSpec`（`standalone-sets` / `material-sets`）沉淀标准化 `qbank-authoring.md` 导入流水线与校验脚手架。
