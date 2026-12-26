# 待办与范围外想法

> 最后校准：2026-12-26（已按 [`docs/audit-full-project-2026-12-26.md`](audit-full-project-2026-12-26.md) 与 Batch 1A / Batch 1B / Batch 2 / Batch 3 实施现状校准；2026-10 至 2026-11 已完结及已被新架构取代的历史条目已完整归档至 [`archive/backlog-history.md`](archive/backlog-history.md)）。
> 遵循 `AGENTS.md` §4：任务范围外的想法记录在此，不顺手做。

---

## P0（阻断 / 数据安全 / 回归红线）

> **Batch 1A 已清零工程门禁双红灯（`P0-2`）及高危底线（`P1-13`、`P1-15` 脱敏、`P1-17`、`P1-18`）**；**Batch 1B 已清零 `shutui` 数字推理防剧透缺陷（`P0-1`、`ST-03` 更新与 `P1-23` 中 `IR-12G` 门禁）**；**Batch 2 已完成速算闭环（`P1-1`/`P1-2`）、四省考情统一与跨模块补齐（`P1-4`/`P2-1`/`P2-2`/`P2-3`/`P2-8`）及视觉/分层触控治理（`P1-8`/`P1-9`/`P1-10`/`P1-11`）**；**Batch 3 已完成前端大包拆分与视口自动懒加载（`P0-3`/`P0-4`/`P2-4`/`P0-5`/`P2-14`）、查询去重与编辑态隔离（`P1-5`/`P1-6`/`P1-7`）及采集器稳健性加固（`P1-12`/`P1-14`/`P1-15`/`P1-16`/`P1-19`）**：`/shenlun/q/[paperId]/[questionId]` 首屏 JS 由 `1,117.2 KB` 降至 `654.2 KB`，`/speed`、`933.4→507.0 KB`，`/trend`、`907.7→507.4 KB`，`/overview`、`905.9→524.9 KB`，`npm test`（885/885）与 `verify --only=UI,COL`（19/19，含扩展后 `UI-05`）全绿。以下为 [`docs/audit-full-project-2026-12-26.md`](audit-full-project-2026-12-26.md) 第四节定稿蓝图中待后续批次推进的其余 P0 项：

- ~~**`P0-3` / `P0-4` / `P0-5`（已于 Batch 3 清零）**~~：`/shenlun/q/[paperId]/[questionId]` 与 `/speed` `/trend` `/overview` 首屏 JS 全部压至 ≤750 KB，重型 3D/物理教具接入 `IntersectionObserver` 滚入视口自动懒加载 + 固定 `min-h` 骨架，`/shenlun` 已补齐 `prefetch={false}` 与 `<Suspense>` 隔离。
- **`P0-6` / `P0-7`（排期 Batch 4）**：40+ 条 `verify` 历史快照精确值断言迁移至 `FRZ` 解耦；统一 `PRODUCT.md` / `dashboard/README.md` 与 Linux systemd + Tailscale 白名单部署边界口径。

---

## P1（近期高价值工程卫生与数据维护）

### 1. 报告快照刷新与 `verify` 精确断言解耦
- `fenbi.db` 的 `report_snapshots` 仍锚定历史基准截面，`RPT-07`（live 排名百分位）随粉笔全站人数自然漂移。
- 若后续执行 `npm run sync -- --report-snapshot` 刷新生产快照，必须把绑定旧快照精确值的断言（`SNP-02/04/05/06/07/09`、`M2-*`、`M4-*`）迁移为结构不变量或 `FRZ` 合成库断言；**禁止**刷新后直接改写硬编码期望值绕过。

### 2. 采集载荷闸门稳健性补强（`dashboard/apps/collector/src/payload-guards.ts`）
- ~~**`inspectReportTree` 补充 `missingId` 计数**~~：**已于 Batch 3（`P1-12`）清零**，`inspectReportTree` 已新增 `missingId` 计数并校验 `Number.isFinite`，`guardReportTree` 前置拦截且不可被 `allowShrink` 绕过。
- **`guardWrongTree` 评估合法收缩逃生口（`P2-7` 显式暂缓）**：当前 `apiCount !== flatCount` 为硬相等阻断，缺少类似 `KG_ALLOW_TREE_SHRINK` 的显式人工放行开关。若粉笔调整 `allCount` 口径或用户大规模清空错题本导致合法收缩，需先只读比对 `allCount` 与 `flattenWrongTree` 唯一题数，再决定是否加显式环境变量放行；**禁止**把相等判定放宽为容差。

---

## P2（可选体验增强与中长期演进）

### 1. 笔迹内核 UI 封装收敛与 iPad 真机复核
- **指针/仲裁封装合并**：`apps/web/src/components/suansuan/scratch-pad.tsx` 与 `apps/web/src/components/tutorial/annotation-canvas.tsx` 已共用底层 `lib/annotation/ink*.ts`，但指针采样、防误触仲裁与橡皮 UI 仍各自维护两份；若抽公共 hook，须同步维护 `WEB-07` 与 `SS-13` 门禁。
- **iPad + Apple Pencil 真机实测**：继续实测长批注（>2,000 点）重放耗时、旋屏后 `viewAspect` 映射精度、像素橡皮在 1x 画布边缘表现，以及「快划变细」手感是否保留；后续按需扩展荧光笔/笔宽/局部橡皮。

### 2. 阅读器抽屉跨断点收口与验收脚本小修
- **抽屉跨断点自动收口**：`apps/web/src/components/tutorial/workbench/lesson-drawers.tsx` 等移动抽屉在打开状态下若视口跨断点切换，缺少 `matchMedia` 监听自动关闭并释放滚动/焦点锁。
- **脚本运维体验**：`scripts/check-touch-targets.ts` 默认 `--base` 仍指向 `http://127.0.0.1:3107`（未启动 dev 服务时需显式传入 `3108`）；`scripts/screenshots.ts` 视口白名单最高 `1536`，若需超宽 `1920` 检查需先扩展白名单。

### 3. 行测 7 门 IR 教程内容补源与元数据完善
- **`estimatedMinutes` 填报**：`dashboard/packages/tutorial/src/registry.ts` 中 7 门课程均未填 `estimatedMinutes`（UI 自动隐藏）；仅在取得真实课时/讲义建议时长后补填，**禁止**按页数或题量推算。
- **言语原稿残缺题补录**：张弓言语少量因扫描件缺失选项或材料而降级为静态 `pdf-page` / callout 的例题（如第 1 箭例 3、第 6 箭例 5、极涡、隐私计算等），待拿到完整原稿后按追加 `blockId` 规则补录互动。
- **全文搜索覆盖个人笔记**：`/api/tutorials/search` 当前仅索引 IR 教学内容，尚未合并检索 `learning.db` 中的 `user_notes` 与错因标注；后续可在不泄露未作答解析的前提下提供本机合并检索。
- **科学推理（`ketui`）2026-12-25 盲测审查暂缓项**：
  - `P1-2`：50 道图示题补充独立解析图（如受力箭头、光路法线、动态电路节点与等高线剖面叠注版解析 SVG），体量较大，单列为后续内容增强专题。
  - `P2-7`：电路交互教具扩展串/并联开关切换、电源电压调节与重置按钮（当前为单滑变串联模拟）。
  - `P2-10`：课节页顶部工具栏开关弹窗后偶发折叠/展开跳变，以及页内补示目录页已有的预估时长（`estimatedMinutes`）。
- ~~**5 门核心课交互教具 2026-12-25 体检暂缓项（`P2-02`）**~~：**已于 Batch 2（`P1-9`）清零**，`tuxing-visual-lab.tsx` 全部 76 处硬编码 hex 已迁移至 Risograph CSS 变量且 `check:visual-tokens` 已扩展扫描 `text-[#...]` / `border-[#...]`。

### 4. 申论工坊题库补源与高阶工作流
- **卷源补全与校勘**：`jiangsu-a-2026` 当前为考后回忆整理参考卷，拿到正式官方卷与多机构解析后可替换校勘；浙江 2022 A 卷因源题库未收录保持缺卷，拿到授权完整原件后可补录。
- **2025 江苏历史 hash 边界**：`jiangsu-a-2025/q3` 首条格式点前缀与 `q4` `materialIds` 仅列 `m7` 为保护历史 `questionHash` 兼容而保留；仅在明确授权迁移旧 `attempt` hash 时再统一规范。
- **二稿语义提醒与打印导出**：二稿 Diff 目前提供逐字对比与人工要点勾选，未检测「表面换词未改实质」；原生 PDF/DOCX 导出与可打印 A4 空白 25 格工作纸留作可选增强。
- ~~**申论工坊 2026-12-25 盲测审查暂缓工程项（`P2-5`，详见 `dashboard/docs/review-shenlun-blind-2026-12-25.md`）**~~：**已于 Batch 3（`P0-3` / `P0-5`）清零**：
  - `shenlun-home-view.tsx` 课节/入口 `<Link>` 已统一补齐 `prefetch={false}`，`shenlun/page.tsx` 已改为 `<Suspense>` 隔离结构；
  - `/shenlun/q/[paperId]/[questionId]` 已将 `matchedLesson` 移至服务端下发并按阶段动态拆包 `DiagnosisPanel` / `ArsenalSideDrawer` / `BailuSmallBar` / `YuanDongEssayPanel`，首屏 JS 由 `1,117.2 KB` 压降至 `654.2 KB`（并纳入 `UI-05` ≤ 750 KB 门禁）。

### 5. 速算训练与粉笔驾驶舱细化分析
- **速算源答案差异复核与扩展**：`ss-61-06-assume-04` 与 `ss-62-05-compare-02` 两处源答案 PDF 存在算术/题干差异，当前标 `excluded` 并按公式值判分，待拿到勘误后再复核；未完成组跨刷新续做、新增期数以及与 `/plan` 联动（需先定义是否计入当日任务口径）留作可选增强。
- **模块考点下钻深化**：`/modules/[module]` 后续可按需增加单场口径「每考点秒/题（严禁与报告正确率混算）」与「二级分支 ROI 排序」；`/sessions/[id]` PPR 返回 HTTP 200+404 内容页，以及 `lib/db.ts` 在 standalone 构建下的 Turbopack dynamic fs tracing 警告均留待实际需要时再评估。

### 6. 遗留 Redirect 兼容路由待决策项
- **18 个纯重定向路由 + 1 个空壳 layout + 3 处动态路由旧参数兼容跳转**：本轮已拍板暂保留兼容旧书签；若后续确认彻底下线，需同步调整 `scripts/checks/shenlun2.ts`（`SL2-12` / `SL2-18`）、`scripts/checks/tutorial-practice.ts`（`PR-05`）、`scripts/a11y.ts`、`scripts/screenshots.ts` 与 `apps/web/src/lib/auto-refresh-guard.ts`。
