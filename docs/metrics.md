# 指标字典

> 最后更新：2026-12-26 ｜ 适配 **4 套考情预设（国考 / 江苏 A / 浙江 A / 广东）** + `target_accuracy` 联动 + **7 门统一 IR 教程（193 讲 / 1,540 盲测题）** + FSRS-6 智能间隔复习。
> 所有粉笔数据口径以 [`adr/0001-metrics.md`](adr/0001-metrics.md) 为准（含 `#d1`…`#d31` 锚点，D11 编号跳过）。本文为「公式 / 来源 / 口径边界 / 校验断言」索引；具体公式精确值由 `FRZ-01..13`（`dashboard/scripts/fixtures/frozen-seed.sql`）锁死，生产库 live 校验仅断言跨表一致性、单调性与范围不变量（不绑死历史快照数值）。

---

## 0. 先分清五组数据源（严禁混算）

| 数据域 | 物理库与表 | 分母 / 语义 | 用在哪 |
|---|---|---|---|
| **报告口径** | `fenbi.db` · `report_snapshots` | 粉笔账号全部历史作答（含大纲外） | 预测分、排名百分位、错题负债率分母 |
| **大纲树口径** | `fenbi.db` · `keypoint_stats`（`depth=0`） | 当前考区 6 个一级模块题库量 | 覆盖率、模块掌握度、ROI、折算分 |
| **单场 sessions** | `fenbi.db` · `sessions` / `answers` | 已完成单场记录（真题与智能练习分列） | 三个正确率、速度（中位数/P90）、有效套卷 |
| **日汇总** | `fenbi.db` · `daily_rollup` | 按 `Asia/Shanghai` 归日聚合 | 趋势窗口、热力图、活跃日、连续日与双断档 |
| **个人学习库** | `learning.db`（Schema v10） | 行测 7 门 IR、申论 5.0、速算本地记录 | 盲测过关率、FSRS-6 到期队列、Leech、申论复盘与速算汇总 |

> 不同数据域的分母不可互换或相加（例如报告累计答题 ≠ 大纲内已答 ≠ 单场 `sessions.answer_count`）。

---

## 1. 四套考情预设与激活蓝图（`blueprints` / `blueprint_modules`）

系统在 `packages/db/src/exam-presets-pure.ts` 内置 4 套考情预设，可在 `/settings` 一键切换（同步更新 `fenbi.db` 的唯一 `is_active = 1` 蓝图与 `learning.db` 的申论考区偏好）：

| 预设 ID | 考情名称 | 总题量 | 时长 | 一级模块题量与默认 `target_accuracy` | 拆分子行 | 非本考区降权/过滤课程（`nonExamCourseKeys`） |
|---|---|---:|---:|---|---|---|
| `guokao` | 国家公务员（地市/执法） | 130 | 120m | 政治 20(70%) · 常识 15(65%) · 言语 30(82%) · 数量 10(70%) · 判断 35(78%) · 资料 20(88%) | 无 | `ketui`、`shutui` |
| `jiangsu-a` | 江苏省考（A类） | 135 | 120m | 政治 15(65%) · 常识 5(65%) · 言语 30(82%) · 数量 20(65%) · 判断 45(75%) · 资料 20(88%) | 数字推理 5（归属数量，82%） | `ketui` |
| `zhejiang-a` | 浙江省考（A类） | 120 | 120m | 政治 15(70%) · 常识 10(65%) · 言语 25(82%) · 数量 20(65%) · 判断 30(78%) · 资料 20(85%) | 数字推理 5（归属数量，80%） | `ketui` |
| `guangdong` | 广东省考 | 90 | 90m | 政治 10(70%) · 常识 5(65%) · 言语 15(82%) · 数量 15(65%) · 判断 25(78%) · 资料 20(88%) | 数字推理 5（数量，82%）；科学推理 10（判断，78%） | 教程分组与刷题默认过滤非粤考区子题型 |

- **跨模块一致过滤**：`/overview`（Top ROI 与今日建议）、`/plan`（Top ROI）、`/tutorials`（核心/拓展分组）、`/tutorials/practice`（默认 `course=exam` 考区核心课与 `weakTargets`）以及 `/shenlun` 首页课表优先级均共用激活预设过滤函数，保证切预设后全站口径一致。
- **断言**：`FRZ-10`、`M2-14`、`M2-17`、`M4-11`；ADR [D31](adr/0001-metrics.md#d31)。

---

## 2. 预测分与排名百分位（报告口径）

```text
预测分       = report_snapshots.forecast_score          （0–100，保留原始浮点精度）
排名百分位   = score_rank / total_users × 100%          （越小越靠前）
```

- **来源**：`ke/api/v3/user/analysis` → `report_snapshots`（append-only，查询取 `ORDER BY captured_at DESC, id DESC LIMIT 1`）。
- **防坑**：预测分反映粉笔端当前绑定考区的整树模型，不等价于本地按激活预设自算的蓝图折算分；不用粉笔 `trends` 数组充当时间序列。
- **断言**：`FRZ-12`、`RPT-02`、`RPT-07`、`SNP-02`..`SNP-04`；ADR [D1](adr/0001-metrics.md#d1)、[D14](adr/0001-metrics.md#d14)。

---

## 3. 三个正确率（永不混算）

| 指标 | 公式 | 用途 |
|---|---|---|
| **作答正确率** | `correct_count / answer_count` | 掌握度、与粉笔报告对齐（D26） |
| **卷面得分率** | `correct_count / question_count` | **仅单场**拿分效率（未答计 0） |
| **完成度** | `answer_count / question_count` | 独立维度，用于判定有效套卷（≥ 0.9） |

- **防坑**：`session_keypoints` 无 `answer_count`，单场模块级只算卷面得分率；三者严禁相加、平均或互相替代。
- **断言**：`ANS-03`、`M2-06`、`M2-07`；ADR [D3](adr/0001-metrics.md#d3)、[D17](adr/0001-metrics.md#d17)、[D26](adr/0001-metrics.md#d26)。

---

## 4. 覆盖率与非分区树规则

```text
大纲内已答   = Σ keypoint_stats.answer_count   WHERE depth = 0
大纲题库量   = Σ keypoint_stats.question_count WHERE depth = 0
覆盖率       = 大纲内已答 / 大纲题库量
大纲外答题   = max(0, report_snapshots.answer_count − 大纲内已答)
```

- **防坑**：报告考点树存在交叉归类（部分父节点 `answer_count ≠ Σ 子节点`），**严禁把子节点相加代替父节点**；仅 `depth = 0` 六大一级模块允许相加。
- **断言**：`FRZ-07`、`RPT-09`、`SNP-05`..`SNP-09`、`M2-07`..`M2-09`；ADR [D4](adr/0001-metrics.md#d4)、[D19](adr/0001-metrics.md#d19)。

---

## 5. 蓝图折算分与子行剩余反算（`projection.ts`）

```text
等权折算分       = Σ(行题量 × 行正确率) / Σ(蓝图总题量) × 100
估算加权折算分   = Σ(行题量 × 估算单题分值 × 行正确率) / Σ(行题量 × 估算单题分值) × 100
父行剩余正确率   = (parent.correct − Σ child.correct) / (parent.n − Σ child.n)
```

- **规则**：
  - 无子行的父模块直接使用报告树一级节点正确率（默认 `raw`，可选 `shrunk`）；
  - 含子行（如江苏/浙江/广东的「数字推理」、广东的「科学推理」）时，子行直接取报告树同名直接子节点，父行扣除子行题量后的剩余部分用**父减子反算**，严禁用父模块总正确率直接乘剩余题量；
  - 若报告树无该子专项或 `n = 0`，该行 `source = "zero"` 并记入 `missing`，不伪造非零成绩；
  - 情景模拟差值 `scenarioDelta(lines, key, targetAcc)` 满足 `(targetAcc − line.accuracy) × line.q / totalQ × 100`。
- **断言**：`FRZ-11`、`M2-15`..`M2-17`、`M2-20`、`M4-10`；ADR [D2](adr/0001-metrics.md#d2)、[D31](adr/0001-metrics.md#d31)。

---

## 6. 贝叶斯收缩、蓝图 `target_accuracy` 与 ROI 排序指数（`coverage.ts` / `priority.ts`）

```text
prior   = 最近 answer_count ≥ 30 祖先的 correct_ratio / 100，否则 DEFAULT_PRIOR = 0.60
shrunk  = (correct_count + prior × 20) / (answer_count + 20)         （k = 20）
target  = 激活蓝图对应子模块/一级模块 target_accuracy / 100（若 > 0），否则回退报告树 target_ratio / 100
gap     = max(0, target − shrunk)
share   = node.question_count / module.question_count
unans   = max(0, node.question_count − node.answer_count)
ROI     = gap × effective_q(module) × share / (1 + ln(1 + unans))
```

- **`effective_q` 解析**：当某一级模块配置了蓝图子行且报告树**缺少**该子行直接节点时，扣除缺失子行题量；若报告树已存在该子行直接节点，保留父模块对应覆盖题量。
- **达标截断与样本分栏**：当 `shrunk ≥ target` 时 `gap = 0` 且 `ROI = 0`；`n < 10` 的叶子打 `lowSample` 标记；`n = 0` 的叶子单列为「未接触」（`getUnseenKeypoints`），不参与 Top-N ROI。
- **防坑**：ROI 仅作排序指数，不是提分预测，禁止跨模块相加。
- **断言**：`FRZ-08`、`FRZ-09`、`FRZ-13`、`M2-10`..`M2-13`、`M2-19`、`M4-04`、`M4-08`、`M4-12`；ADR [D5](adr/0001-metrics.md#d5)、[D20](adr/0001-metrics.md#d20)、[D21](adr/0001-metrics.md#d21)。

---

## 7. 错题负债、观测账龄与多标签聚类（`errors.ts`）

```text
错题负债率 = active（cleared_at IS NULL） / 最新 report_snapshots.answer_count
```

- **生命周期**：连续 2 个自然日未出现在错题树才标记 `cleared_at`；空树由 `guardWrongTree` 阻断，不写库。
- **观测账龄与周口径**：粉笔接口不提供错题真实产生时间，账龄以首次同步 `MIN(first_seen_at)` 为起点（`agingMode = "observed_since_tracking"`）；仅当 `trackingDays ≥ 7` 且 `wrong_questions` 成功观测 ≥ 2 次时才计算周新增/周清除，否则返回 `null`（不伪造 `0`）。
- **多标签聚类**：`wrong_question_tags` 允许一题同时归属多个叶子，仅用于发现高频失分簇；负债总数只认 `wrong_questions` 按 `question_id` 去重计数，模块分布包含「非行测考试大纲的题目」且之和恒等于 `active`。
- **断言**：`FRZ-05`、`ERR-01`..`ERR-04`、`M2-31`..`M2-33`、`M4-09`；ADR [D8](adr/0001-metrics.md#d8)、[D15](adr/0001-metrics.md#d15)、[D16](adr/0001-metrics.md#d16)、[D25](adr/0001-metrics.md#d25)、[D28](adr/0001-metrics.md#d28)。

---

## 8. 速度、习惯、双断档与有效套卷

### 8.1 速度（`speed.ts`）
- **过滤**：真题/模考（`sheet_type IN (1, 2)`）逐题 `time_sec` 恒 0（D7）；速度统计仅采智能练习（`sheet_type IN (3, 151, 253, 3122)`），分 `last60` 与 `all` 两窗口。
- **分位算法**：中位数与 P90 仅对 `time_sec > 0` 记录按**线性插值**计算（`idx = (n − 1) × p`，非 nearest-rank）。模块级仅提供均值（秒/卷面题），不提供中位数/P90。
- **断言**：`FRZ-03`、`ANS-05`..`ANS-12`、`M2-21`..`M2-25`；ADR [D7](adr/0001-metrics.md#d7)、[D22](adr/0001-metrics.md#d22)。

### 8.2 习惯、连续日与双断档（`habits.ts`）
- **归日时区**：全部按 `Asia/Shanghai`（UTC+8 固定偏移）。
- **活跃日三口径**：`any（有记录） ≥ completed（有完成） ≥ answered（有作答）`；连续日（`streak`）严格基于 `answered > 0`。
- **双断档并存**：`anyRecord` 断档与 `answeredDay` 断档同时保留，满足 `answeredGap ≥ anyRecordGap`。
- **弃卷边界**：`status = 0` 且 `updated_time < endOfDayShanghai(asOf) − 7d`。
- **断言**：`FRZ-01`、`FRZ-04`、`FRZ-06`、`M2-01`..`M2-05`、`M2-26`..`M2-30`、`M4-02`、`M4-03`、`M4-06`、`M4-07`；ADR [D6](adr/0001-metrics.md#d6)、[D9](adr/0001-metrics.md#d9)、[D23](adr/0001-metrics.md#d23)。

### 8.3 有效套卷与总体标准差（`sessions.ts`）
- **有效判定**：`answer_count / question_count ≥ 0.9`（与分数解耦，防止循环剔除低分卷）。
- **统计分组**：`valid` 提供均值、**总体标准差**（`sqrt(Σ(x−μ)² / n)`，除以 `n` 而非 `n−1`）、最小/最大与 `paper_rank_pct` 均值；`partial` 仅作参考且 `stdDev = null`；`all` 禁止算术均值（`stats = null`）。
- **断言**：`FRZ-02`、`HIS-01`..`HIS-08`、`SES-01`..`SES-11`、`M2-34`..`M2-38`；ADR [D18](adr/0001-metrics.md#d18)、[D24](adr/0001-metrics.md#d24)。

---

## 9. 7 门统一 IR 教程、FSRS-6 与速算/申论学习口径（`learning.db` v10）

### 9.1 行测 7 门统一 IR 课程基线
| `courseKey` | 课程名称 | 所属模块 | 课节数 | 教学块 | 盲测题池 |
|---|---|---|---:|---:|---:|
| `ziliaofenxi` | 资料分析（花生十三） | 资料分析 | 30 | 416 | 252 |
| `yanyu` | 张弓言语十二箭 | 言语理解与表达 | 29 | 405 | 152 |
| `panduan` | 判断推理（程意＋薛睿＋聂佳） | 判断推理 | 38 | 415 | 428 |
| `tuxing` | 图形推理 · 命题思维（刘义恒） | 判断推理 | 36 | 417 | 119 |
| `shuliang` | 数量关系（王炎＋小P） | 数量关系 | 32 | 340 | 425 |
| `ketui` | 科学推理 · 广东省考突破 | 判断推理 | 14 | 140 | 75 |
| `shutui` | 数字推理 · 广东省考突破 | 数量关系 | 14 | 136 | 89 |
| **合计** | **7 门统一 IR 课程** | — | **193** | **2,269** | **1,540** |

- **防剧透与首答过关口径**：全部 7 门课均纳入编译期母题去重（`DEDUPE_WORKED_EXAMPLE_COURSES`）与正课反剧透门禁（`IR-12B..G`）；课节 `mastered` 判定绑定独立首答表现，禁止查看答案后原地重做刷出虚假过关。
- **FSRS-6 智能间隔复习（`packages/db/src/fsrs.ts`）**：答错按 `Again` 入队并 `lapses + 1`；答对但超速或带存疑错因标签自动降档 `Hard`；`lapses ≥ 3` 触发 Leech 顽固错题预警；间隔受激活蓝图考期倒计时钳制（上限 90 天）；按期连对 4 次且稳定度 ≥ 14 天毕业出队。
- **速算判分与汇总**：加减/比较精确判分，乘/除/假设分配 A 与 X 采用 ±1% 相对容差（详见 [`adr/0008-suansuan-tolerance.md`](adr/0008-suansuan-tolerance.md)）；无限练与常规练同步入库 `suansuan_runs` / `suansuan_state` 并由 `/suansuan` 首页服务端汇总消费。
- **申论工坊**：3 省 21 卷 61 题（16 套完整卷 + 5 套部分卷）、447 条原文采分依据、44/44 小题句级模型、17 篇大作文拆题、176 张零重叠素材武器卡（FSRS-6 闪卡上限 60 天）；不向行测粉笔报告树伪造节点。

---

## 10. 新鲜度、`dataAsOf` 与写路径边界

- **`dataAsOf`**：取最后一次成功的数据写入 `sync_runs.finished_at`（排除 `rollup`、`failed`、`partial`、`auth_error`、`locked`），无记录时回退 `report_snapshots.captured_at`；`daily_rollup.recomputed_at` 不代表数据新鲜度（ADR [D27](adr/0001-metrics.md#d27)）。
- **两阶段与单写进程**：`fenbi.db` 仅 `apps/collector` 可写（`answers` 经 `--reports` 与 `--details` 两阶段写入，D13；设置页经 Server Action 转发给 `collector/src/settings.ts`，D30）；`learning.db` 由 `apps/web` 经同源校验 API 读写。
- **ADR 总表**：[`0001-metrics.md`](adr/0001-metrics.md)（D1–D31） · [`0002-ink-canvas.md`](adr/0002-ink-canvas.md) · [`0003-suansuan-web-rubric.md`](adr/0003-suansuan-web-rubric.md) · [`0004`–`0007`](adr/)（历史申论早期决策，已标 `Superseded`） · [`0008-suansuan-tolerance.md`](adr/0008-suansuan-tolerance.md)。
