# 申论内容审阅（2026-11-19）

> 范围：`/shenlun` 全模块的内容来源、细节、互动与功能
> 结论：内容真实、数字可复算；主要问题集中在「来源没上屏、本机数据会丢、双省边界可绕过」
> 修复任务：`申论溯源与数据安全-任务书.md`（M62.1–M62.3）

## 1. 内容是怎么做出来的

### 1.1 来源链

| 内容 | 原始来源 | 制作方式 | 可追溯性 |
|---|---|---|---|
| 江苏 A 28 题（2017–2026） | 本地 4 册 docx，仓库外 | `extract_docx.py` 只做题头/材料/参考答案分离；人工录入并拆采分点；`build-shenlun-bank.ts` 构建 | 中：有册名/题号；原始 docx 无 sha256；`sourceUrl` 全为 null |
| 江苏 2025 单卷 | 4 份 PDF/DOCX（8 页试卷、36 页解析等） | 粉笔回忆版整理 → `source/paper.json` → 21 页教程与题库同源 | 高：4 个源文件有 sha256；但 UI 未标「回忆版」 |
| 浙江 A 15 题（2021/2023–2026） | 5 份粉笔导出 JSON，仓库外 | `import-zhejiang-bank.ts`（默认 dry-run）→ 15 题 | 中：有逐题复核；raw 无 sha256；2022 缺卷 |
| 方法 17 节 | 本地笔记（小马哥/白鹭/袁东） | 人工改写；19 道自测为自编；7 个带做引用 5 道真题 | 低：无逐页出处，仅 README 说明 |
| 大作文 6 道 | 题库 Q4 | 从袁东版范文提炼参考提纲 | 中：SLE-02 锚定范文 |
| 页面数字 | `content/shenlun/bank/manifest.json` | 构建器复算；SBL/SLN/SLX 断言锁定 | 高：不是写死数字 |

仓库内没有 OpenAI/Anthropic/DeepSeek 等生成调用；链路是「外部资料 → 脚本提取/导入 → 人工编辑拆条 → 构建」。

### 1.2 数据基线

| 项 | 基线 |
|---|---|
| 江苏 A | 28 题 / 10 卷 / 5 完整 / 5 部分；题型 5 归纳、8 分析、0 对策、9 公文、6 作文 |
| 浙江 A | 15 题 / 5 卷 / 5 完整 / 0 部分；题型 1/1/0/8/5 |
| 全量 | 43 题 / 15 卷 / 10 完整 / 5 部分 |
| 证据 | 江苏 152/152、浙江 139/139、全量 291/291 |

## 2. 内容细节问题

### 2.1 来源元数据「存在但没上屏」（M62.1 修复）

- `dashboard/packages/tutorial/src/shenlun-bank/source/sources.json` 有册名、年份、`rightsNote`、浙江 `missingYears: [2022]`。
- `dashboard/scripts/build-shenlun-bank.ts:150-156` 的 `readSources()` 只校验并打印册数，不写进 manifest。
- 作答页只显示 `来源：{source.volume} · {source.sourceQuestionLabel}`（`hub-answer-workspace.tsx:484`），例如「01_归纳概括题 · 第一题」，用户无法判断这是哪套卷、什么来源。

### 2.2 2025 卷是回忆版，但 UI 没有任何标注

- `source/paper.json:8-9`：`sourceKind: "recollection"`、`sourceName: "粉笔题库（2025年江苏省考申论A卷回忆版整理）"`。
- 全站 `apps/web/src` 搜索「回忆版」0 命中。
- 它恰好是 21 页教程、`slm-16` 错题本、7 个真题带做的主力基线。

### 2.3 14/15 卷没有卷级来源字段

- `ShenlunBankPaperSource`（`shenlun-bank.ts:113-124`）只有 `rightsNote`，没有 `sourceKind/sourceName`。
- 2026 卷只写「题干、作答要求与给定资料据原卷 PDF 录入」（`papers/jiangsu-a-2026.json:179`），但仓库内没有 2026 PDF，无法自证。

### 2.4 参考答案元数据粒度不一致

- 2026 江苏 q1 的 r2/r3：`referenceGroup: "fenbi"`，`sourceName` 却是「小马哥方法论 / 白鹭方法论」（`questions/jiangsu-a-2026/q1.json:47-64`）。
- 浙江：`sourceName` 是文件名「2026年浙江省公考《申论》题（A卷）_答案与解析」，`sourceKind: "institution"`（`questions/zhejiang-a-2026/q3.json:44-60`），实际是粉笔导出。
- 现有 `shenlun-reference-label.ts` 已把 2026 映射为「小马哥方法·改写 / 白鹭方法·改写 / 网络公开解析（唐棣）」，但浙江仍显示文件名。

### 2.5 浙江作文缺少结构点评

- `questions/zhejiang-a-2026/q3.json:521`：`answerNote: null`；复盘只显示「本题暂无结构点评」。
- 江苏 2025 q4 的 `answerNote` 约 2518 字，含逐段点评，两省解析层厚度不一致。

### 2.6 提出对策 0 题，但方法有对策页

- `manifest.counts.byQuestionType["提出对策"] = 0`。
- 方法教程有「对策启示题」页，`slm-08` 带做因题库无真实对策题未接入（progress M23.7 / backlog）。
- 结果是「教了方法，没有真题可练」。

### 2.7 2025 q3 格式点 legacy

- 首个采分点不是「格式：」开头，SBL-08 明示为唯一例外；改 label 会破 `questionHash`，因此保留。

## 3. 互动与功能问题

### 3.1 跨标签页整包覆盖（M62.2 修复）

- `use-shenlun-progress.ts:64-71` 每次把整个 `progress` 写回 `kg:shenlun:v1`。
- 同文件 `:175-210` 只监听 `visibilitychange/pagehide`，**没有 `storage` 事件**。
- 两个标签页同时作答时，后写覆盖前写，attempt / draft 丢失。

### 3.2 schema 不匹配静默清空（M62.2 修复）

- `shenlun-learning.ts:455-457`：`schemaVersion !== 1` 直接返回 `emptyShenlunProgress()`。
- `use-shenlun-progress.ts:47-61` 不区分「坏数据」和「版本不匹配」；下一次输入以空进度写回，旧 attempts 永久丢失。

### 3.3 没有全量备份出口（M62.2 修复）

- `/shenlun` 没有导出/导入入口。
- 导出按钮只在行测首页 `/tutorials`（`tutorial-home.tsx:521`），申论用户基本发现不了。
- 现有备份只覆盖 `slm-16` 错题（「复制错题备份」）和 `slm-17` 计划（「复制计划备份」）。

### 3.4 浙江可写江苏错题（M62.3 修复）

- `shenlun-error-checklist.tsx:39` 只认 `block.paperId`，不读省份。
- `content/shenlun-fangfa/pages/slm-16.json:122` 固定 `paperId: "jiangsu-a-2025"`。
- `/shenlun/method/[pageId]/page.tsx:23-38` 完全不读 `province`。
- 首页虽然对浙江设 `entryAvailable={false}`（`hub-page.tsx:896`），但直接访问 `/shenlun/method/slm-16` 仍能勾选并写入。

### 3.5 slm-17 对浙江仍渲染江苏计划（M62.3 修复）

- `shenlun-plan-checklist.tsx:35-37` 调用 `useShenlunTargetPaper()` 不带省份，默认江苏上下文。
- 计划内真题链接通过 `resolveShenlunPlanHref` 映射到默认江苏目标卷。
- 首页对浙江隐藏江苏计划（`hub-page.tsx:862-875`），共享方法页却仍渲染，口径不一致。

### 3.6 错题本文案数字混用（M62.3 修复）

- `hub-page.tsx:894` 传 `totalQuestions={manifest.counts.questions}`（江苏 28）。
- `shenlun-hub-view.ts:559` 文案变成「不冒充 28 题全量」；实际只覆盖 2025 卷 4 题。

### 3.7 错题本与自评是两套体系（不在本轮）

- 自评 7 类 `cause` 写在 attempt 内；`slm-16` 的 A–H 是独立手工勾选，只覆盖 2025 江苏 A 的 q1–q4。
- 练 2026 或浙江的题没有错题入口；需要新 ADR 与数据迁移。

### 3.8 其他

- 大作文靠 `maxScore >= 40` 判定（`hub-answer-workspace.tsx:114-115`），未来 40 分公文会被误判。
- 首页大作文数来自 drills，专项页来自题库（`hub-page.tsx:123` vs `essay-page.tsx:54`），可能不同步。
- `/shenlun/plan` 不存在；计划入口在 `slm-17`。
- 旧 `/tutorials/shenlun*` 仍可访问；`ShenlunHubCard` 是死代码。
- 整卷完成后再从 `?from=paper` 进入显示「未开始」；重复完成会覆盖上次 `completedAt`。

## 4. 值得保留的部分

- 写作期不泄题（SLX-02）；提交后才显示证据与参考答案。
- 逐点三态自评 + 原句绑定（SLQ-01）；「未验证」不改变覆盖计数。
- 整卷独立会话；覆盖只算会话开始后且当前 `questionHash/rubricVersion` 的 attempt。
- 两省切片不混算；全量 43 题只作运维口径。
- 无正确率、预测分、掌握度；采分点明确标注「据参考答案拆条，非官方评分标准」。

## 5. 修复映射

| 问题 | 卡 |
|---|---|
| 来源元数据不上屏、2025 未标回忆版、浙江答案来源显示文件名 | M62.1 |
| 跨标签页覆盖、schema 静默清空、无备份出口 | M62.2 |
| 浙江可写江苏错题、slm-17 渲染江苏计划、错题本文案 28 | M62.3 |
| 错题本与自评打通、内容补题、文档状态、旧路由 | 记入 backlog |
