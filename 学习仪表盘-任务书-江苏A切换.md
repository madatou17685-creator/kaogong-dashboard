# 学习仪表盘 · 江苏省考 A 类切换任务书

> 版本：2026-10-30 v1  
> 目标考试：**2026-12-06 江苏省公务员录用考试（A 类）**  
> 执行方式：新开会话，按本文件 T1–T6 执行；建议分两次会话（T1–T3 / T4–T6）。  
> 本文件是本次切换任务的执行书；`学习仪表盘-任务书.md` 是广东口径的历史任务书，**只读，不改**。

---

## 0. 执行前必读

1. `AGENTS.md`
2. `docs/adr/0001-metrics.md`（D1/D2 是广东/国考历史口径；本次新增 D30）
3. `docs/progress.md`
4. 本文件

### 硬约束（摘自 AGENTS.md，必须遵守）

- 不修改旧 MCP：`opencode项目/粉笔mcp/` 下的 `src/`、`dist/`、`package.json`、`cookie.txt` 一行不动。
- 不读取、打印、提交 cookie 内容；只通过 `FENBI_COOKIE_FILE` 路径引用。
- `apps/web` 只读；只有 `apps/collector` 能写库。
- 不并发请求粉笔；复用 `packages/fenbi` 的 150ms 串行队列。
- 不把 `data/`、`.secrets/`、`*.db`、`node_modules/` 提交进 git。
- 不用 mock 数据进页面；库为空就显示空态与引导。
- 不改原任务书的验收标准；本次是**目标考试变更**，新基线写进 ADR / `docs/progress.md`，并把旧基线标记为历史。
- 每个任务卡完成后：`npm run build` 通过、有真实输出、断言进 `scripts/verify.ts`、`docs/progress.md` 追加一行、不跨范围。

---

## 1. 已确认事实（2026-10-30 实测）

### 1.1 考试与结构

目标：**江苏省考 A 类**，行测 **135 题 / 120 分钟**。

按粉笔 2025 江苏A 真题（paperId `4189914`，2024-12-08）逐题拆分：

| 模块 | 题量 | 报告目标 | 说明 |
|---|---:|---:|---|
| 政治理论 | 15 | 65% | 第 1–15 题 |
| 常识判断 | 5 | 65% | 第 16–20 题 |
| 言语理解与表达 | 30 | 82% | 第 21–50 题 |
| 数量关系 | 20 | 65% | 父行；第 51–70 题 |
| └ 数字推理 | 5 | 82% | 第 51–55 题；从父行拆出 |
| └ 数学运算 | 15 | 55% | 第 56–70 题；父行剩余 |
| 判断推理 | 45 | 75% | 第 71–115 题 |
| 资料分析 | 20 | 88% | 第 116–135 题 |
| **合计** | **135** | — | 一级模块和 = 135 |

> 2026/2027 官方大纲若调整结构，以官方为准，改 `0007` 的模块行；本任务书以 2025 A 真题为基线。

### 1.2 粉笔实时报告（2026-10-30 验证）

`ke/api/v3/user/analysis` 当前返回：

- `userQuiz`：`id=31`，`name=江苏省考（A类）`，`quizFullMark=100`
- 预测分：**68.29495193897563**
- 答题：**3230** 道 / 正确 **2305** 道（71.36%）
- 全站平均预测分 56.8，历史最高 99.0

模块统计（最新报告树）：

| 模块 | n | 正确 | 正确率 | 目标 | 题库量 |
|---|---:|---:|---:|---:|---:|
| 政治理论 | 51 | 26 | 50.98% | 65% | 2,461 |
| 常识判断 | 98 | 44 | 44.90% | 65% | 2,975 |
| 言语理解与表达 | 549 | 412 | 75.05% | 82% | 7,880 |
| 数量关系 | 94 | 45 | 47.87% | 65% | 3,892 |
| └ 数字推理 | 16 | 14 | 87.50% | 82% | 765 |
| └ 数学运算 | 78 | 31 | 39.74% | 55% | 3,127 |
| 判断推理 | 698 | 537 | 76.93% | 75% | 8,846 |
| 资料分析 | 321 | 250 | 77.88% | 88% | 4,456 |
| **大纲内合计** | **1,811** | — | — | — | **30,510** |

> 覆盖率预计 **1,811 / 30,510 = 5.94%**（刷新快照后以实际值为准）。

### 1.3 当前数据库状态

| 项 | 当前值 |
|---|---|
| active 蓝图 | `广东省考`，90 题，90 分钟，exam_date `2026-12-06` |
| 蓝图模块 | 政治 8 / 常识 7 / 言语 15 / 数量 15（数推 5）/ 判断 25（科推 5）/ 资料 20 |
| 报告快照 | 仅 1 条：`国考-行政执法类`（quizId 27），2026-10-19 15:10 |
| 计划 | `plan_weeks` 7 行，10-15 → 12-06，广东主题，目标套卷 11 |
| 单场 | 375 场 / 151 完成 / 2,837 已答 |
| 最近作答 | **2026-04-20**（距今 193 天） |
| 错题 | 849 道活跃；标签来自国考错题树 |

### 1.4 你的江苏练习情况

已完成（B 类，历史）：

| 卷子 | 题量 | 已答 | 对 | 得分 |
|---|---:|---:|---:|---:|
| 2019 江苏B | 135 | 135 | 81 | 60.41 |
| 2024 江苏B | 135 | 35 | 25 | 19.0 |
| 2023 江苏B | 135 | 20 | 13 | 10.4 |
| 2022 江苏B（两场） | 135 | 15 / 20 | 10 / 15 | 7.1 / 12.0 |

未完成/只打开：

- 2020 江苏A、2020 江苏B、2025 江苏B、2025 江苏C：status=0，0 题。
- 2026 广东卷：2026-10-15 打开，0 题。

**关键判断：**

1. 你还没有做过一套完整的江苏A卷；B 类练习只能作为历史，不是目标结构。
2. 唯一完整做完的 135 题卷是 2019 江苏B（60.41），说明主要风险不只是知识点，还有**135 题 / 120 分钟的整卷耐力与时间分配**。
3. 最近一次作答是 2026-04-20，距今 193 天；新计划第一周必须是**恢复周**，不能直接上高强度套卷。

### 1.5 学习诊断与提分优先级

A 类各模块权重与目标差距：

| 模块 | 题量 | 权重 | 当前 | 目标 | 差距 | 达标后的分数增益 |
|---|---:|---:|---:|---:|---:|---:|
| 判断推理 | 45 | 33.3% | 76.93% | 75% | 已达标 | 0（保持 76.93；若压到 75 反而 −0.64） |
| 言语理解 | 30 | 22.2% | 75.05% | 82% | 6.95pt | +1.55 |
| 资料分析 | 20 | 14.8% | 77.88% | 88% | 10.12pt | +1.50 |
| 数量关系 | 20 | 14.8% | 47.87% | 65% | 17.13pt | +1.97（数推已 87.5，只补数学） |
| 政治理论 | 15 | 11.1% | 50.98% | 65% | 14.02pt | +1.56 |
| 常识判断 | 5 | 3.7% | 44.90% | 65% | 20.10pt | +0.74 |

> “分数增益”= 该模块加权正确数增量 / 135 × 100；不是承诺，实际受难度、时间、临场影响。  
> 若上述五个低于目标的模块都达标、判断保持 76.93%，折算分约 **68.84 + 7.32 = 76.16**（约 76.2），不是 79+。

**计划含义：**

- 主攻：**数量（数推保持 + 数学高频）、资料、言语、政治**。
- 维持：**判断**（45 题、已高于目标，不能掉；每天 20 题保持手感）。
- 低投入：**常识**（只有 5 题，每天 5 题即可，不占大块时间）。
- 每周必须有一整套 **135 题 / 120 分钟** 的限时卷；否则“会做但做不完”的风险无法解决。

---

## 2. 目标状态

### 2.1 蓝图

`blueprints` 唯一 active 行：

- name：`江苏省考（A类）`
- total_questions：`135`
- duration_min：`120`
- exam_date：`2026-12-06`

`blueprint_modules` 7 行：

| module | parent_module | question_count | target_accuracy | sort_order |
|---|---|---:|---:|---:|
| 政治理论 | NULL | 15 | 65 | 10 |
| 常识判断 | NULL | 5 | 65 | 20 |
| 言语理解与表达 | NULL | 30 | 82 | 30 |
| 数量关系 | NULL | 20 | 65 | 40 |
| 数字推理 | 数量关系 | 5 | 82 | 45 |
| 判断推理 | NULL | 45 | 75 | 50 |
| 资料分析 | NULL | 20 | 88 | 60 |

校验：一级和 `15+5+30+20+45+20 = 135`；子行 `数字推理 5 ≤ 数量关系 20`；`effective_q`：数量 15、判断 45。

### 2.2 折算分口径

`getProjection(db)` 改为「active 蓝图 + 最新报告树」驱动：

- 7 行：政治 15 / 常识 5 / 言语 30 / 数量剩余 15 / 数字推理 5 / 判断 45 / 资料 20。
- 数字推理：取报告树直接子节点（`n=16`，`87.50%`），来源 `report`。
- 数量剩余（数学）：用父节点减数字推理反算  
  `(94×47.87% − 16×87.5%) / (94−16) = 31 / 78 = 39.7436%`，`n=78`。
- 判断：45 题全部用报告模块正确率 76.93%。
- 不再有科学推理、A/B 方案、`scienceAccuracy`。
- 预计折算分：**68.8436**（以 T3 刷新后的快照为准，容差 ±0.01）。

### 2.3 6 周冲刺计划（按你的学习情况重排）

从 **2026-10-30（周五）** 到 **2026-12-06（周日）**，共 6 周。今天就是 W1 第一天。

| 周 | 日期 | 主题 | 目标套卷 | 卷子 | 每日最低 | 说明 |
|---|---|---|---:|---|---|---|
| W1 | 10-30 → 11-05 | 诊断 + 政治/常识起步 | 1 | 2025 江苏A（诊断） | 45–60 min | 先完整做一套 A 卷，摸清 135 题节奏；政治 15 题/天 + 常识 5 题/天 |
| W2 | 11-06 → 11-12 | 数量/资料/数推 | 1 | 2024 江苏A | 60 min | 数推保持；数学只做高频题型；资料 2 篇/天 |
| W3 | 11-13 → 11-19 | 判断/言语强化 | 1 | 2023 江苏A | 60 min | 判断 20 题/天保持；言语 15 题/天；资料 1 篇/天 |
| W4 | 11-20 → 11-26 | 全科 + 限时 | 2 | 2022 江苏A + 2021 江苏A | 75 min | 开始整卷时间分配；错题复盘优先 |
| W5 | 11-27 → 12-03 | 全真冲刺 | 2 | 2020 江苏A + 1 套江苏A模考 | 75 min | 不再开新难题；模考必须 120 分钟整卷 |
| W6 | 12-04 → 12-06 | 考前保温 | 0 | 错题/政治/公式 | 30 min | 12-04/05 只看错题、政治背诵、资料公式；12-06 考试 |

合计目标套卷：**7 套**（1+1+1+2+2+0）。

**第一周分支规则：**

- 2025 江苏A 诊断 **< 55 分** 或 **未做完**：W2 不加新套卷，先把这套卷复盘完；W2 仍只做 2024 A 一套（或延后）。
- 55–70 分：按上表执行。
- > 70 分：W2 可在周末加做 2024 A 后，再补一套 2025 A 的错题二刷；不盲目加量。

**考场时间分配（135 题 / 120 分钟，建议）：**

| 模块 | 题量 | 建议时间 |
|---|---:|---:|
| 政治理论 | 15 | 13 min |
| 常识判断 | 5 | 4 min |
| 言语理解 | 30 | 27 min |
| 数量关系 | 20 | 19 min |
| 判断推理 | 45 | 39 min |
| 资料分析 | 20 | 18 min |
| **合计** | **135** | **120 min** |

> 涂卡包含在各模块时间内；如果习惯最后统一涂卡，从资料分析里留 3–5 分钟。单题平均 53.3 秒；速度页阈值同步改为 53.3s。

**0007 实际写入的 `plan_weeks` 种子：**

| 周 | start_date | end_date | theme | target_sets | note |
|---|---|---|---:|---|
| 1 | 2026-10-30 | 2026-11-05 | 诊断 + 政治/常识起步 | 1 | 2025 江苏A（诊断）· 45–60min/天 |
| 2 | 2026-11-06 | 2026-11-12 | 数量/资料/数推 | 1 | 2024 江苏A · 60min/天 |
| 3 | 2026-11-13 | 2026-11-19 | 判断/言语强化 | 1 | 2023 江苏A · 60min/天 |
| 4 | 2026-11-20 | 2026-11-26 | 全科 + 限时 | 2 | 2022/2021 江苏A · 75min/天 |
| 5 | 2026-11-27 | 2026-12-03 | 全真冲刺 | 2 | 2020 江苏A + 模考 · 75min/天 |
| 6 | 2026-12-04 | 2026-12-06 | 考前保温 | 0 | 错题/政治/公式 · 30min/天 |

**计划页目标题量：** `target_questions` 继续留 `NULL`，页面显示“—”。每日最低写在 `note` 里，不把估算冒充计划目标。

---

## 3. 任务卡

### T1 · 蓝图与 6 周计划迁移

**目标**：把 active 蓝图从广东 90 题换成江苏A 135 题；把 7 周广东计划换成 6 周江苏A计划。

**文件**

- 新增：`packages/db/migrations/0007_jiangsu_a_blueprint.sql`

**实现要点**

1. `UPDATE blueprints SET name='江苏省考（A类）', total_questions=135, duration_min=120, exam_date='2026-12-06' WHERE is_active=1;`
2. `DELETE FROM blueprint_modules WHERE blueprint_id=(SELECT id FROM blueprints WHERE is_active=1);`
3. 插入 7 行模块（见 §2.1）。
4. `DELETE FROM plan_weeks;` 再插入 6 行（见 §2.3 的周次/日期/主题/目标套卷/note；`target_questions` 全 `NULL`）。
5. 不改表结构；不删历史 `sessions` / `report_snapshots` / `wrong_questions`。

**验收**

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"
npm run backup
npm run db:migrate
```

```bash
sqlite3 -readonly data/fenbi.db "SELECT id,name,exam_date,total_questions,duration_min,is_active FROM blueprints WHERE is_active=1;"
sqlite3 -readonly data/fenbi.db "SELECT module,parent_module,question_count,target_accuracy,sort_order FROM blueprint_modules WHERE blueprint_id=(SELECT id FROM blueprints WHERE is_active=1) ORDER BY sort_order;"
sqlite3 -readonly data/fenbi.db "SELECT week_no,start_date,end_date,theme,target_sets,target_questions,note FROM plan_weeks ORDER BY week_no;"
```

期望：

- 蓝图：`江苏省考（A类） / 2026-12-06 / 135 / 120 / 1`
- 模块 7 行；一级和 135；数字推理 5、父行 数量 20
- 计划 6 行；W1 `2026-10-30 → 2026-11-05`；W6 `2026-12-04 → 2026-12-06`；目标套卷和 7

**风险**

- 迁移会覆盖当前蓝图/计划；先备份。
- 0007 应用后不要就地改；如需修正，新增 0008 或恢复备份。
- 迁移期间确认没有 `--watch` 在跑，避免并发写。

---

### T2 · Projection 重构

**目标**：删除广东专用逻辑，改为蓝图 + 报告树驱动；江苏A 折算分约 68.8436。

**文件**

- `packages/db/src/queries/projection.ts`
- `packages/db/src/queries/projection.test.ts`
- `packages/db/src/queries/priority.ts`（仅顶部 effective_q 示例注释：10/20 → 15/45）
- 如删除导出，检查 `packages/db/src/index.ts` 与所有 import

**实现要点**

1. 删除 `FIXED_BLUEPRINT`、`projectionA`、`projectionB`、`projectionScience`、`ModuleAccuracyInput`、`fixedParts`。
2. 删除 `ProjectionMethod`、`scienceAccuracy`、`getDigitalReasoningStats`、`getSingleSessionKeypointStats`（若确认无其他引用）。
3. `getProjection(db, options)` 只保留 `accuracyMode`（默认 `raw`）；`ProjectionResult` 删除 `method`。
4. 遍历 `blueprint.topLevel`：
   - 找报告 depth=0 模块节点。
   - 对每个 blueprint 子行，按 `parentId` 找报告直接子节点；找到就用其 `rawAccuracy`/`shrunkAccuracy` + `n`，来源 `report`。
   - 找不到的子行按 0，来源 `zero`，写入 `missing`。
   - 剩余题量 = 父行 q − 子行 q；剩余正确率 = `(parent.correct − Σ子行.correct) / (parent.n − Σ子行.n)`；若 `parent.n − Σ子行.n <= 0` 则回退父行正确率。
   - 剩余行 `residual=true`，`n` 用剩余 n。
5. 无子行的父模块（判断/资料等）直接用父行正确率。
6. `sourceCounts` 期望：`report=7, session=0, zero=0, scenario=0`；`missing=[]`。
7. 保留 `projectionScore` 纯函数（通用公式），测试改为江苏A fixture。

**验收**

```bash
npm test
npm run typecheck
```

在 T3 之后：

```bash
npm run verify -- --only=M2-15
npm run verify -- --only=M2-17
```

期望：

- `lines` 7 行，题量 `15/5/30/15/5/45/20`
- 数字推理：`source=report`、`n=16`、`accuracy=0.875`
- 数量剩余：`n=78`、`accuracy=0.3974359`
- `score=68.8436 ±0.01`
- `missing=[]`、`sourceCounts.report=7`

**注意**

- 不要用「父模块正确率 × 剩余题量」代替减法；那会把数字推理的 87.5% 重复算进数学，分数虚高约 0.9。
- 不要为了对齐旧断言把数字推理改回 0；江苏A 报告树有该子节点。

---

### T3 · 数据刷新（报告快照 + 错题树）

**目标**：把最新报告快照写成江苏A；把错题标签重拉到江苏A树。

**前置**

- T1 已应用（蓝图 135）。
- T2 已合并（新 projection 能读新快照）。
- 确认没有 `--watch` 在跑。

**命令**

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"
npm run backup
npm run sync -- --report-snapshot
npm run sync -- --errors
```

**验收**

```bash
sqlite3 -readonly -header -column data/fenbi.db "SELECT id,quiz_id,quiz_name,forecast_score,answer_count,correct_count,captured_at FROM report_snapshots ORDER BY captured_at DESC, id DESC LIMIT 3;"
sqlite3 -readonly -header -column data/fenbi.db "SELECT name,answer_count,correct_count,question_count,target_ratio,depth FROM keypoint_stats WHERE snapshot_id=(SELECT id FROM report_snapshots ORDER BY captured_at DESC, id DESC LIMIT 1) AND depth=0 ORDER BY rowid;"
sqlite3 -readonly -header -column data/fenbi.db "SELECT COUNT(*) total, SUM(CASE WHEN cleared_at IS NULL THEN 1 ELSE 0 END) active FROM wrong_questions;"
sqlite3 -readonly -header -column data/fenbi.db "SELECT COUNT(*) rows, COUNT(DISTINCT question_id) questions FROM wrong_question_tags;"
```

期望：

- 最新快照：`quiz_id=31`、`quiz_name=江苏省考（A类）`、`forecast_score=68.29495193897563`、`answer_count=3230`、`correct_count=2305`。
- 6 个 depth=0 模块；数字推理在数量关系下；大纲 n 和 1,811、题库 30,510。
- 错题：**记录实际值**，不强行保留 849；`--errors` 后模块分布/标签行数可能变化。
- `getProjection` 分数 68.8436；`getCoverageTotals` 5.94%。

**注意**

- 报告快照是 append-only；旧国考快照保留，最新一条生效。
- `--errors` 可能改变 849 条活跃错题的生命周期/模块分布；这是切换到江苏A树的预期结果。不要为了旧断言恢复旧数据。
- 如果 cookie 失效：只更新 `.secrets/cookie.txt`，不要打印内容；重试一次。

---

### T4 · 页面改造（总览 / 计划 / 速度 / 设置）

**目标**：页面上不再出现广东/国考/科推/90 题/8 行/60s 的旧口径；所有数字来自新快照 + 新蓝图。

**文件**

- `apps/web/src/app/(dashboard)/overview/page.tsx`
- `apps/web/src/lib/queries/overview.ts`
- `apps/web/src/app/(dashboard)/plan/page.tsx`
- `apps/web/src/lib/queries/plan.ts`
- `apps/web/src/components/scenario-simulator.tsx`
- `apps/web/src/lib/projection-scenario.ts`
- `apps/web/src/lib/projection-scenario.test.ts`
- `apps/web/src/lib/speed.ts`
- `apps/web/src/app/(dashboard)/speed/page.tsx`
- `apps/web/src/components/charts/speed-scatter-chart.tsx`
- `apps/web/src/app/(dashboard)/settings/page.tsx`
- `apps/web/src/components/blueprint-form.tsx`
- `apps/web/src/app/(dashboard)/settings/preview/page.tsx`

**实现要点**

1. **总览**
   - KPI 标题：`广东折算分` → `江苏A折算分`。
   - 口径条动态：`报告口径 = {snapshot.quizName}`、`折算分按 {blueprint.name} {totalQuestions} 题自算`、`覆盖率分母 {coverage.outlineBank}`；快照缺失时显示“报告快照缺失”，不要回退国考。
   - 删除 `scienceLine` / `scienceQ` / “科推按 0”。
   - 折算分 caption 改为：`数字推理 {q} 题按报告 n={n} · {acc}%`（从 `projection.lines` 取，不写死）。
   - 预测分 caption fallback 改“报告口径”，不写国考。
2. **计划**
   - 标题/说明：`7 周` → `6 周`（`PageHeader`、Panel 标题、注释、空态文案 `0005 种子` → `0007 种子`）。
   - 模拟器行数、总题量、公式分母全部动态：`projection.lines` → `scenarioLines`；`/135` 不写死。
   - 删除 `8 行`、`90 题`、`科推`、`B 方案 61.85`、`数学 10 题 +1.61`；`判断推理（除科推）` 标签改 `判断推理`。
   - `incomplete.questionCount > 0 ? ... : 90` 的回退改成 `blueprint.totalQuestions`（当前 135）。
   - 断档提示改为动态：优先查 `status=0 AND name LIKE '%江苏%' ORDER BY updated_time DESC` 的未完成场次；没有江苏未完成时，回退到当前周 `plan_weeks.note`。不要写死“2026 广东卷”。
   - W1 说明改成 `2025 江苏A（诊断）`；W1 实际套卷以 `daily_rollup/sessions` 为准，不写死“2026 广东卷 status=0”。
3. **速度**
   - `SPEED_SLOW_SECONDS = 53.3`（135 题 / 120 分钟）。
   - 新增 `SLOW_QUESTION_SECONDS = 120`；慢题 KPI 用 120，不再用 `SPEED_SLOW_SECONDS * 2`。
   - 页面文案：`x=53.3s（江苏A 135 题 / 120 分钟）`；移动端 `x>53.3s`。
   - 散点图阈值线用 `SPEED_SLOW_SECONDS`。
4. **设置**
   - `blueprint-form` 底部“一级 Σ=90” → 动态 `{totalQuestions}`（当前 135）。
   - 设置页“先跑迁移写入广东 90 题种子” → `江苏A 135 题种子`。
   - `settings/preview` 的 `国考行政执法类` fixture → `江苏省考（A类）` 或“示例”。
5. **模拟器**
   - 行由 `projection.lines` 生成，过滤 `questionCount > 0`；当前应为 7 行。
   - 标签：政治/常识/言语/`数学运算（数量剩余）`/数字推理/判断/资料；不要出现科学推理。
   - 底部说明：`共 {n} 行 / {total} 题；滑杆只改正确率，不改题量`。
   - 当前分卡片：`当前折算分`，不写“A 方案”。

**验收**

```bash
npm run build
```

页面实测（dev 3108 或 prod 3109）：

- `/overview`：200；包含 `江苏A折算分`、`江苏省考（A类）`、`68.84`、`5.94%`；不包含硬编码口径 `报告口径 = 国考-行政执法类`、`广东折算分`、`科推`。历史场次名称（如最近 5 场里的“2026年广东省…”）可以出现，不算口径错误。
- `/plan`：200；包含 `6 周冲刺计划`、`7 行滑杆`、`135 题`、`2025 江苏A`；不包含硬编码 `先把 10-15 打开的 2026 广东卷做完`、`8 行`、`90 题`、`科推`；`最近未完成`优先显示江苏卷。
- `/speed`：200；包含 `53.3s`、`135 题 / 120 分钟`；不包含 `60s（广东`。
- `/settings`：200；包含 `一级合计 135 / 135`、`江苏省考（A类）`。
- 390 / 1440 宽度 `scrollWidth === innerWidth`，无横向溢出。

---

### T5 · 验证基线重算

**目标**：把 M2/M4 的广东基线换成江苏A基线；容差不变，不通过放宽断言“修绿”。

**文件**

- `scripts/checks/metrics.ts`
- `scripts/checks/m4.ts`
- `apps/web/src/lib/projection-scenario.test.ts`
- `packages/db/src/queries/projection.test.ts`
- 必要时 `scripts/verify.ts`（只改分组/名称，不改验收逻辑）

**必须更新的断言**

| 断言 | 旧值 | 新值（T3 后以实际为准） |
|---|---|---|
| M2-14 蓝图 | 90 题 / 6 一级 / 8 行 / effective 10·20 | 135 题 / 6 一级 / 7 行 / effective 15·45 |
| M2-15 折算 | A=60.2988，report 6 / zero 2，missing 数推+科推 | 68.8436，report 7 / zero 0，missing `[]` |
| M2-16 B/科推 | B=61.8544，B−A=1.5556，单场数推 9 场/50/14/28% | 删除；改为“数字推理按报告 n=16 / 87.5% / source=report” |
| M2-17 residual | 子行 2 / Σ=10 / 数量 residual 10 / 判断 20 | 子行 1 / Σ=5 / 数量 residual 15 / 判断 45 |
| M2-19 ROI | 和差倍比 ROI=0.0565014710，q_eff=10/full=15 | 用新 Top keypoint 重算；保持“effective_q 反证”逻辑，不放宽 |
| M2-20 来源 | report 6 / session 1 / zero 1 / 科推 +3.3333 | report 7 / session 0 / zero 0 / 无科推情景 |
| M4-01 总览 | 68.29 / 60.30 / 5.93% / 负债 26.28% | 68.29 / 68.8436 / 5.94% / 负债按 T3 实际 |
| M4-04 Top5 | 重要会议讲话→经济建设→和差倍比→综合分析→对应关系 | 按 T3 实际 `getTopRoi(db,5)` 更新 |
| M4-08 模块卡 | 6 模块 acc/cov/roi 旧值 | 新 acc/cov/roi；覆盖率见 §1.2；wrongTotal 按 T3 实际 |
| M4-09 错题 | 849 / 模块 76·95·201·91·255·94·37 / 标签 3451·1217·849·798·51 / Top1 82 | 按 T3 `--errors` 后实际值更新 |
| M4-10 计划 | 7 周 / 11 套 / 47 天 / A-B / 数学 +1.6066 | 6 周 / 7 套 / 37 天 / 7 行 135 / 数学 +1.6952 |
| M4-11 设置 | 8 行 / Σ=90 / badChild 16 / missing slice 0,7 | 7 行 / Σ=135 / badChild 21 / missing slice 0,6 |

> 另外：M4-05「最近 5 场」如果因为你在切换期间做了新卷而变化，按实际 `getRecentSessions(db,5)` 的 IDs 更新断言；不要为了旧断言阻止正常练习。最稳妥是 T3 后、开始做新卷前先跑一次 `verify` 记录基线。

**M4-10 具体期望**

- `weeks.length=6`；目标套卷和 `7`
- W1 `2026-10-30 → 2026-11-05`，`targetSets=1`
- W6 `2026-12-04 → 2026-12-06`，`targetSets=0`
- `today=2026-10-30`，`daysLeft=37`
- `w1TotalDays=7`，`w1Elapsed=1`
- W1 `daily.sessions/completed/answered`、`sets.n` 以 T3 实际为准（预期全 0；若用户已做题则按实际）
- `proj.score=68.8436`；`scenarioLines.length=7`；`scenario.totalQuestions=135`
- `scenario.score=68.8436`；`mathDelta=1.6952`

**数学差值公式**

```
(0.55 − 0.3974359) × 15 / 135 × 100 = 1.6952
```

**验收**

```bash
npm test
npm run typecheck
npm run build
npm run verify
```

要求：

- `npm test` 全过；记录通过数（旧基线 151，本次预计约 150，以实际为准）。
- `npm run verify` 全过；记录 `passed/failed/skipped`。
- 贴出真实输出；不接受“应该没问题”。
- 任何旧断言失败，先判断是“数据变了”还是“代码错了”；数据变了就按新基线更新，并注明原因，不放宽容差。

---

### T6 · 文档与收尾

**文件**

- `docs/adr/0001-metrics.md`：新增 **D30**，并把 D1/D2 标记为历史口径。
- `docs/metrics.md`：当前指标段改为江苏A；保留历史广东段落并标注历史。
- `docs/progress.md`：追加一行。
- `docs/backlog.md`：记录“多考试蓝图并行”作为后续想法。
- 代码注释清理：`grep -rn "广东\|国考-行政执法\|科推" dashboard/packages dashboard/apps dashboard/scripts --include="*.ts" --include="*.tsx"`，只改注释/文案，不改逻辑；重点看 `packages/db/src/repo/answers.ts` 的 2026 广东卷注释。
- `README.md` / `dashboard/README.md` / `docs/handover.md`：如有广东/90 题表述，改为江苏A或标注历史。  
  **注意**：仓库里 `README.md`、`dashboard/README.md`、`docs/progress.md` 当前已有未提交改动（用户工作）；先 `git diff` 看清，只做最小 edit，不要整文件覆盖。

**D30 建议内容**

- 日期：2026-10-30。
- 决定：目标考试从 2027 广东切到 2026-12-06 江苏A；蓝图 135/120；模块 15/5/30/20/45/20；数字推理 5 从数量拆出。
- 折算：数字推理取报告子节点；数学剩余用父减子；无科推；预计 68.8436。
- 计划：6 周，7 套，W1 10-30 诊断。
- 错题：重拉江苏A树，849 基线不再保证。
- 历史：D1/D2 的国考/广东口径保留为 2026-10-30 前历史；旧任务书不改。

**progress 行格式**

```
| 2026-10-30 | T6.1 江苏A切换 | Xh | 目标考试从广东切江苏A；蓝图 135/120；6 周计划；快照/错题树重拉；M2/M4 基线重算；偏差：... |
```

**验收**

- `git status` 不含 `data/`、`.secrets/`、`*.db`、`node_modules/`。
- `docs/progress.md` 有本次记录。
- `docs/adr/0001-metrics.md` 有 D30，D1/D2 有历史标注。
- `docs/metrics.md` 不再把 60.30/广东当作当前值。

---

## 4. 执行顺序

```
0. 读 AGENTS.md / 本文件 / ADR / progress
1. npm run backup
2. T1 写 0007 migration（先不跑）
3. T2 改 projection + tests
4. npm run db:migrate        # 应用 0007
5. T3 npm run sync -- --report-snapshot
6. T3 npm run sync -- --errors
7. 记录新基线（SQL + getProjection + verify 失败项）
8. T4 改页面
9. T5 更新 M2/M4 断言
10. npm test / npm run typecheck / npm run build / npm run verify
11. 页面 390/1440 实测
12. T6 文档 + progress + commit
```

> T1/T2 必须在跑 `db:migrate` 前完成，避免只换蓝图、旧 projection 先跑出错误数字。  
> T3 后再改页面/断言，因为页面和断言都要用新快照的实际值。

---

## 5. 最终验收清单

- [ ] `blueprints`：江苏A / 135 / 120 / active；模块 7 行，一级和 135
- [ ] `plan_weeks`：6 行，10-30→12-06，目标套卷 7
- [ ] 最新 `report_snapshots`：quiz 31 / 江苏A / 68.29495 / 3230 / 2305
- [ ] 最新 `keypoint_stats`：6 模块；数字推理 n=16/87.5%；大纲 n=1,811 / bank=30,510
- [ ] `getProjection`：7 行 / 135 题 / 68.8436 / report 7 / missing 0
- [ ] `getCoverageTotals`：5.94%
- [ ] 错题树已重拉；849 若变化，记录新值，不强行恢复
- [ ] `/overview`：江苏A折算分 68.84；报告口径江苏A；覆盖率 5.94%；无「广东折算分/科推/国考口径」（历史场次名可出现）
- [ ] `/plan`：6 周 / 7 套；7 行 / 135 题；数学 55% 差值 1.6952；无 8 行/90/科推/2026 广东卷
- [ ] `/speed`：阈值 53.3s；135 题 / 120 分钟；慢题 >120s 独立
- [ ] `/settings`：一级合计 135/135；江苏A 蓝图 7 行
- [ ] 390/1440 无横向溢出
- [ ] `npm test` / `npm run typecheck` / `npm run build` / `npm run verify` 全过，贴真实输出
- [ ] `docs/adr` D30；`docs/metrics` 当前段；`docs/progress` 一行
- [ ] `git status` 无 data/.secrets/*.db/node_modules

---

## 6. 风险与边界

1. **结构风险**：2025 江苏A 真题是当前可用的最新 A 类卷；2026/2027 官方大纲若调整模块题量，以官方为准，新增 0008 修正，不改已应用的 0007。
2. **报告类型**：2026-10-30 实测粉笔报告是江苏A；如果执行时变成别的考试，先停下诊断，不要硬刷新。接口传 `quizId` 无效，只能在粉笔 App/网页切考试类型。
3. **错题树**：`--errors` 可能改变 849 条的模块分布/生命周期；这是预期。不要为了旧断言恢复旧数据。
4. **基线重算**：M2/M4 的精确值会变；只换基线，不放宽容差。所有变化写进 ADR/progress。
5. **多考试并行**：本次是单 active 蓝图替换；不实现广东/江苏双蓝图并行。该想法记 `docs/backlog.md`。
6. **历史数据**：不删旧 `sessions`、旧 `report_snapshots`、旧错题；只让最新快照/蓝图生效。
7. **原任务书**：`学习仪表盘-任务书.md` 是广东口径历史文档，不改；本次验收以本文件为准。

---

## 7. 新会话交接话术

在新会话里直接发：

> 执行 `学习仪表盘-任务书-江苏A切换.md`，从 T1 开始。先读 `AGENTS.md`、本文件、`docs/adr/0001-metrics.md`、`docs/progress.md`。每次任务卡完成后跑 `npm test` / `npm run typecheck` / `npm run build` / `npm run verify` 并贴真实输出；最多推进 4 个任务卡，建议 T1–T3 一次会话、T4–T6 一次会话。不要修改旧 MCP、不要打印 cookie、不要并发请求粉笔。

---

## 8. 命令速查

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"

# 备份
npm run backup

# 迁移（应用 0007）
npm run db:migrate

# 数据刷新
npm run sync -- --report-snapshot
npm run sync -- --errors

# 构建 / 测试 / 验证
npm test
npm run typecheck
npm run build
npm run verify

# 只跑某一组
npm run verify -- --only=M2-15
npm run verify -- --only=M2-17
npm run verify -- --only=M4-10
npm run verify -- --only=M4-11
```

只读 SQL：

```bash
sqlite3 -readonly -header -column data/fenbi.db \
  "SELECT id,name,exam_date,total_questions,duration_min,is_active FROM blueprints WHERE is_active=1;"

sqlite3 -readonly -header -column data/fenbi.db \
  "SELECT module,parent_module,question_count,target_accuracy FROM blueprint_modules WHERE blueprint_id=(SELECT id FROM blueprints WHERE is_active=1) ORDER BY sort_order;"

sqlite3 -readonly -header -column data/fenbi.db \
  "SELECT week_no,start_date,end_date,theme,target_sets,note FROM plan_weeks ORDER BY week_no;"

sqlite3 -readonly -header -column data/fenbi.db \
  "SELECT id,quiz_id,quiz_name,forecast_score,answer_count,correct_count FROM report_snapshots ORDER BY captured_at DESC, id DESC LIMIT 1;"
```
