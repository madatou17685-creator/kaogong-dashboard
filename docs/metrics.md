# 指标字典

> 最后更新：2026-10-20 ｜ 对账基线：`docs/evidence/m7/reconciliation.md`
> 所有口径以 [`adr/0001-metrics.md`](adr/0001-metrics.md) 为准。本文只做「公式 / 来源 / 样本量 / 坑」的索引，
> 不替代 ADR。ADR 原文已加 `#d1`…`#d30` 锚点（D11 编号跳过）。

## 0. 先分清四组数

| 组 | 当前值 | 分母 | 用在哪 |
|---|---|---|---|
| 报告口径 | 累计答题 **3,230** / 正确 **2,305** | 粉笔账号全部作答 | 预测分、覆盖率、错题负债 |
| 大纲内 | 已答 **1,699** / 题库 **28,663** | 当前国考大纲考点树 | 覆盖率 5.93% |
| 单场 sessions | 已答 **2,837** / 卷面 **4,109** | 151 场已完成（含 26 场真题） | 三个正确率、速度、套卷 |
| 日汇总 | 已答 **2,837** / 正确 **1,985** | `daily_rollup` 按日聚合 | 趋势、习惯、周题量 |

这四组**不是同一个分母**。3,230 ≠ 2,837 ≠ 1,699；任何跨组相加/替换都是错的。

## 1. 预测分（报告口径）

```
预测分 = 粉笔 tikuReport.forecastScore
```

- 当前值：**68.29495193897563**（UI 显示 68.29，保留完整精度入库）。
- 来源：`ke/api/v3/user/analysis` → `report_snapshots.forecast_score`。
- 口径：**国考-行政执法类**（quizId=27）；`quizId` 等参数被服务端忽略，不能切换。
- 同快照：全站平均 43.5040、全站最高 99、排名 393,530 / 12,458,802。
- 坑：预测分不是广东省考分数；广东要另算折算分（见 §4）。不要用官方 trends 数组做时间序列。
- 断言：RPT-02；ADR [D1](adr/0001-metrics.md#d1)、[D14](adr/0001-metrics.md#d14)。

## 2. 三个正确率（永不混算）

| 指标 | 公式 | 整批 151 场 | 用途 |
|---|---|---|---|
| **作答正确率** | `correct_count / answer_count` | 1,985 / 2,837 = **70.0%** | 掌握度、与粉笔报告对齐 |
| **卷面得分率** | `correct_count / question_count` | 1,985 / 4,109 = **48.3%** | **仅单场**拿分效率 |
| **完成度** | `answer_count / question_count` | 2,837 / 4,109 = **69.0%** | 独立维度，不进正确率 |

- 来源：`sessions`（单场）、`keypoint_stats`（报告树，有 `answer_count`）。
- n：151 场已完成；`question_count` 合计 4,109，`answer_count` 合计 2,837。
- 坑：
  - 未作答在「作答正确率」里不出现，在「卷面得分率」里计 0，两者可差 20pt。
  - 模块/考点掌握度用**作答正确率**（D26），不是 `correct/question_count`。
  - `session_keypoints` 没有 `answer_count`，单场模块级只能算卷面得分率。
  - 三个数禁止相加、平均、互相修正。
- 断言：M2-07、M2-08、M4-01；ADR [D3](adr/0001-metrics.md#d3)、[D26](adr/0001-metrics.md#d26)。

## 3. 覆盖率

```
覆盖率 = 大纲内已答 / 大纲题库量 = 1,699 / 28,663 = 5.93%
大纲外 = 报告累计答题 − 大纲内已答 = 3,230 − 1,699 = 1,531
```

- 来源：`report_snapshots` + `keypoint_stats`（depth=0 六模块）。
- n：六个一级模块；当前 1,699 已答 / 28,663 题库。
- 分模块：政治 2.20%（51/2,314）· 常识 3.19%（113/3,539）· 言语 7.83%（544/6,948）·
  数量 2.55%（74/2,906）· 判断 7.49%（673/8,981）· 资料 6.14%（244/3,975）。
- **live 题库 28,783**：只进 RPT-09 的 `>= 28,663` 下限校验；每日新增 +120 不追。
  UI 分母固定 28,663，所以显示 **5.93%，不是 5.90%**。
- 坑：父节点禁止 sum 子节点（报告树有交叉归类）；只有 depth=0 六模块可相加。
- 断言：RPT-09、M2-07、M2-08、M2-09；ADR [D4](adr/0001-metrics.md#d4)、[D19](adr/0001-metrics.md#d19)。

## 4. 广东省考折算分

```
折算分 = Σ(蓝图模块题量 × 模块正确率) / Σ(蓝图题量) × 100
```

- 蓝图：90 题（政治 8 · 常识 7 · 言语 15 · 数量 15 · 判断 25 · 资料 20）。
- 当前：**A = 60.29879826705344**（数推/科推按 0）；**B = 61.854353822609**（数推按单场 28%）。
  B − A = **1.5555555555556**。
- 来源：`blueprints` / `blueprint_modules` + `keypoint_stats`；报告树不含科学推理/数字推理。
- 坑：
  - 默认 A（保守）；B 只作 UI 情景开关，不进入模块卡/缺口/ROI。
  - 模拟器固定 8 行（数量拆数学 10 + 数推 5，判断拆其余 20 + 科推 5）；数学正确率只影响 10 题。
  - 任务书旧验收 62–66 对应「数推按数量 40.54%」的另一情景，不是 A/B。
- 断言：M2-15、M2-16、M4-10；ADR [D2](adr/0001-metrics.md#d2)、[D29](adr/0001-metrics.md#d29)。

## 5. 错题负债与多标签

```
错题负债率 = 活跃错题 / 最新报告累计答题 = 849 / 3,230 = 26.28%
```

- 来源：`wrong_questions`（`cleared_at IS NULL`）+ `report_snapshots.answer_count`。
- n：活跃 849 / 总 849 / 已清除 0；模块 7 类之和 849。
- 模块：判断 255 · 言语 201 · 常识 95 · 资料 94 · 数量 91 · 政治 76 · 非大纲 37。
- 多标签：`wrong_question_tags` 共 **3,451** 条成员 / **849** 唯一题；
  叶子 **1,217** 次覆盖 **798** 题；**51** 题只挂父节点；Top1=82。
- 坑：
  - 聚类 n **不可相加**当负债总数；负债只认 `wrong_questions` 去重 849。
  - 账龄只能是「观测账龄」（首次同步 2026-10-19），不能叫错题实际账龄。
  - 清除按自然日、连续 2 天未出现才清；空树一律视为失败，不写库。
  - 分母用报告 3,230，不是 sessions.answer_count 2,837。
- 断言：ERR-01、ERR-02、M2-31、M2-32、M4-09；ADR
  [D8](adr/0001-metrics.md#d8)、[D15](adr/0001-metrics.md#d15)、
  [D16](adr/0001-metrics.md#d16)、[D25](adr/0001-metrics.md#d25)、
  [D28](adr/0001-metrics.md#d28)。

## 6. ROI / 优先级指数

```
prior   = 最近 n>=30 祖先的 correct_ratio/100，否则 0.60
shrunk  = (correct_count + prior×20) / (answer_count + 20)
gap     = max(0, target/100 − shrunk)
share   = node.question_count / module.question_count
unans   = max(0, node.question_count − node.answer_count)
ROI     = gap × effective_q(module) × share / (1 + ln(1+unans))
```

- `effective_q`：政治 8 · 常识 7 · 言语 15 · 数量 **10** · 判断 **20** · 资料 20。
- 来源：`keypoint_stats` + `blueprint_modules`；只取叶子、n>0。
- 坑：
  - ROI **只是排序指数**，不是提分预测；禁止跨模块相加或换算成分数。
  - 数量/判断用 effective_q（报告树缺少数推/科推），projection 才用完整 15/25。
  - n<10 保留但打「样本不足」；n=0 单列「未接触」，不参与 Top10。
- 断言：M2-10、M2-13、M2-19；ADR [D5](adr/0001-metrics.md#d5)、
  [D20](adr/0001-metrics.md#d20)、[D21](adr/0001-metrics.md#d21)。

## 7. 速度

| 窗口 | 卷面 | 已答/正耗时 | 秒数 | 秒/卷面 | 秒/已答 |
|---|---:|---:|---:|---:|---:|
| last60 | 548 | 488 | 33,808 | **61.7** | **69.3** |
| all125 | 1,224 | 983（sessions.answer_count） | 82,806 | — | **84.2** |

- 正耗时记录：all125 **948** 条 `time_sec > 0`；`82806 / 948 = 87.3` 秒/正耗时题。
- 整体中位数/P90：**58 / 164**（948 条，线性插值）；last60 中位数/P90 **53 / 141.2**。
- 来源：`answers.time_sec` + `session_keypoints`（模块级 time/question_count）。
- 坑：
  - 真题/模考 `time` 恒为 0，速度只统计智能练习（`sheet_type IN 3,151,253,3122`）。
  - `recordsWithTimeField=988` ≠ `positiveTimeRecords=948`；分母必须写清。
  - 模块级只给均值（`answers` 无 module/keypoint_id）；中位数/P90 只给整体与单场。
  - 69.3 只属于 last60，不能拿去和 all125 的 84.2 比。
- 断言：M2-21 ~ M2-25；ADR [D7](adr/0001-metrics.md#d7)、[D22](adr/0001-metrics.md#d22)。

## 8. 活跃日、streak、断档

- 活跃日三口径：**98 有记录 / 57 有完成 / 56 有作答**。
- 「学习天数 59」是粉笔报告的 `exerciseDay`，**不是**活跃日 98。
- streak：按 `answered > 0`，最长连续 **6 天**，当前连续 0（最近作答 2026-04-20）。
- 断档：any-record **326 天**（2023-02-09→2024-01-01）；answered-day **400 天**（2024-10-15→2025-11-19）。
- 来源：`daily_rollup` / `sessions.updated_time`，按 Asia/Shanghai 归日。
- 坑：有记录 ≠ 有作答（打开卷子又退出）；两个断档不能互相替代。
- 断言：M2-02、M2-26 ~ M2-28；ADR [D6](adr/0001-metrics.md#d6)、[D23](adr/0001-metrics.md#d23)。

## 9. 套卷、完成率、有效套卷

```
完成率   = status=1 / 全部 = 151 / 375 = 40.3%
未完成   = 224 / 375 = 59.7%
弃卷     = status=0 且 updated_time 距 asOf > 7 天 = 223 / 375 = 59.5%
有效套卷 = answer_count / question_count >= 0.9
```

- 有效套卷 **15** 套：均值 **64.21**，总体标准差 **3.92**（÷15；样本口径 ≈4.06），min 57 / max 73.3。
- 中断 11 套均值 14.20 仅参考，不参与 valid；all 统计算术均值不提供。
- 来源：`sessions`；真题/模考单独成组（26 套已完成）。
- 坑：`sessions.score/difficulty` 是可变状态，每次重拉 report 会覆盖；跨时间用快照（D18）。
- 断言：M2-29、M2-34 ~ M2-38；ADR [D9](adr/0001-metrics.md#d9)、
  [D18](adr/0001-metrics.md#d18)、[D24](adr/0001-metrics.md#d24)。

## 10. 计划（7 周 / 11 套）

- `plan_weeks`：**7 周**，目标套卷合计 **11**；`target_questions` 全 **NULL**，UI 显示「—」。
- 周实际套卷：`status=1 AND sheet_type IN (1,2)`；周实际作答来自 `daily_rollup`（含专项），两者分列。
- 考期：2026-12-06；距考期按 Asia/Shanghai 计算。
- 坑：`target_questions` 是「计划未给」，不是 0；不要用估算值填充。
- 断言：M4-08、M4-10；ADR [D29](adr/0001-metrics.md#d29)。

## 11. 快照、新鲜度与「实时」

| 字段 | 含义 | 当前 |
|---|---|---|
| `sync_runs.finished_at` | 本地采集完成时间 | 最后成功 2026-10-20 23:13:03 |
| `dataAsOf` | 最后一次成功的数据写入（排除 rollup） | 同上 |
| `report_snapshots.captured_at` | 报告快照抓取时间 | 2026-10-19 15:10:30 |
| `daily_rollup.recomputed_at` | 汇总重算时间 | 不用于新鲜度 |

- `dataAsOf` 回退：`sync_runs` → `report_snapshots` → `null`；`failed/partial/auth_error` 不算成功。
- 采集节奏：collector `--watch` 300s；页面轮询 60s；手动刷新有 60s 防抖。
- 禁止使用「实时」字样，除非距上次同步 <2 分钟。
- 断言：M4-02；ADR [D10](adr/0001-metrics.md#d10)、[D14](adr/0001-metrics.md#d14)、
  [D27](adr/0001-metrics.md#d27)。

## 12. 两阶段写入与设置写路径

- `answers` 两阶段：`--reports` UPSERT 对错（`report.answers`）；`--details` 只 UPDATE
  耗时/选项（`detail.userAnswers`）。阶段 2 绝不 INSERT/DELETE。
- 真题永不拉 detail；`question_index` 只从 detail 取。
- 设置：Server Action 只转发；collector settings writer 重新校验后单事务写库。
- 断言：M5-02、M4-11；ADR [D13](adr/0001-metrics.md#d13)、[D30](adr/0001-metrics.md#d30)。

## 13. ADR 索引（D1–D30）

| ADR | 主题 | 本文位置 |
|---|---|---|
| [D1](adr/0001-metrics.md#d1) | 报告口径固定国考-行政执法 | §1 |
| [D2](adr/0001-metrics.md#d2) | 广东折算分自算 | §4 |
| [D3](adr/0001-metrics.md#d3) | 三个正确率永不混算 | §2 |
| [D4](adr/0001-metrics.md#d4) | 累计答题 ≠ 大纲覆盖 | §0/§3 |
| [D5](adr/0001-metrics.md#d5) | 小样本收缩 | §6 |
| [D6](adr/0001-metrics.md#d6) | 时区与归日 | §8 |
| [D7](adr/0001-metrics.md#d7) | 真题无耗时 | §7 |
| [D8](adr/0001-metrics.md#d8) | 错题按 questionId 去重 | §5 |
| [D9](adr/0001-metrics.md#d9) | 完成率与弃卷 | §9 |
| [D10](adr/0001-metrics.md#d10) | 「实时」的定义 | §11 |
| D11 | 编号跳过（ADR 无此条） | — |
| [D12](adr/0001-metrics.md#d12) | 迁移不就地修改 | §14 |
| [D13](adr/0001-metrics.md#d13) | answers 两阶段写入 | §12 |
| [D14](adr/0001-metrics.md#d14) | 快照不存预测分趋势 | §1/§11 |
| [D15](adr/0001-metrics.md#d15) | 错题清除按自然日 | §5 |
| [D16](adr/0001-metrics.md#d16) | 错题模块只认 depth=0 | §5 |
| [D17](adr/0001-metrics.md#d17) | correct_count 反算 | §2 |
| [D18](adr/0001-metrics.md#d18) | sessions 是可变状态 | §9 |
| [D19](adr/0001-metrics.md#d19) | 报告树禁止 sum 子节点 | §3 |
| [D20](adr/0001-metrics.md#d20) | 收缩先验 n>=30 | §6 |
| [D21](adr/0001-metrics.md#d21) | ROI 与 effective_q | §6 |
| [D22](adr/0001-metrics.md#d22) | 速度分母与窗口 | §7 |
| [D23](adr/0001-metrics.md#d23) | 习惯指标 | §8 |
| [D24](adr/0001-metrics.md#d24) | 有效套卷与标准差 | §9 |
| [D25](adr/0001-metrics.md#d25) | 错题负债/账龄 | §5 |
| [D26](adr/0001-metrics.md#d26) | 掌握度=作答正确率 | §2 |
| [D27](adr/0001-metrics.md#d27) | dataAsOf 不含 rollup | §11 |
| [D28](adr/0001-metrics.md#d28) | 错题多标签聚类 | §5 |
| [D29](adr/0001-metrics.md#d29) | 折算分 8 行/计划 NULL | §4/§10 |
| [D30](adr/0001-metrics.md#d30) | 设置写路径 | §12 |

## 14. 其他硬规则

- 迁移文件一旦应用不再修改；schema 变更新建 `000N_*.sql`（D12）。
- 报告树 `correct_count` 由 `round(answerCount × correctRatio / 100)` 反算，不是接口原值（D17）。
- 小样本（n<10）只加灰标，不剔除；n=0 单列「未接触」。
- 所有「来源 + n」必须能在页面或 tooltip 追溯；任务书验收数字不得为了对齐而改断言。

## 15. 验收

```bash
npm run verify   # 193/193；RPT 需要网络 + 有效 cookie
npm test         # 162/162
```

教程基线（论证逻辑 manifest）：**78/78 页 / 835 块 / 356 题 / 200 原稿 / 12+12 互动 / 0 unknown / 0 missing**。
