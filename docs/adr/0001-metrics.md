# 0001 · 指标口径决策

> 日期：2026-10-18 ｜ 状态：已定 ｜ 影响：所有页面、所有查询

本文件记录**为什么某些数字这样算**。任何实现与本文冲突，以本文为准；要改先改本文并写理由。

---

<a id="d1"></a>

## D1. 报告口径固定为「国考-行政执法类」

> **历史口径（2026-10-30 起被 D31 取代）**：当前报告口径是「江苏省考（A类）」。
> 本节只保留国考时期的决策与验证记录，不再作为当前实现依据。

**事实**：`ke/api/v3/user/analysis` 返回的 `userQuiz.name = "国考-行政执法类"`（quizId=27）。

**已验证**：传 `quizId` / `quiz_id` / `quiz` / `tikuQuizId` / `userQuizId` / `categoryId` / `examType` / cookie / header，服务端**全部忽略**，返回同一份报告。

**决定**：报告页显示的 68.3 分、排名、考点树，全部标注为「国考-行政执法类口径」，不冒充广东省考。

**推导**：目标考试是 2027 广东省考，所以必须另算一版折算分（见 D2）。

---

<a id="d2"></a>

## D2. 广东省考折算分由本系统自算

> **历史口径（2026-10-30 起被 D31 取代）**：当前目标考试是 2026-12-06 江苏省考 A 类，
> 折算分改为「active 蓝图 + 最新报告树」，见 D31。本节保留广东 90 题时期的推导。

**问题**：国考行政执法大纲不含**科学推理**、**数字推理**，而广东卷里这两块合计约 10 题（约 11%）。直接用 68.3 会高估。

**决定**：

```
折算分 = Σ(模块蓝图题量 × 模块正确率) / Σ(蓝图题量) × 100
```

广东 90 题蓝图（种子数据，可在设置页改）：

| 模块 | 题量 |
|---|---|
| 政治理论 | 8 |
| 常识判断 | 7 |
| 言语理解与表达 | 15 |
| 数量关系 | 15 |
| 判断推理 | 25 |
| 资料分析 | 20 |

**未覆盖模块的处理**：科学推理/数字推理若报告里无数据，正确率按 **0** 计入，并在 UI 标注「科推未计入，实际可能更高」。这是保守估计，避免自我安慰。

**验收**：当前数据下折算分应落在 **62–66**，低于 68.3。

**T2.4 修订（2026-10-19，实测后）**：

- 数字推理/科学推理各 **5 题**，从父模块拆出：
  数量 15 = 数推 5 + 数学 10；判断 25 = 科推 5 + 其余 20。
  依据：ADR 记录两块合计约 10 题（约 11%）；科推 5 题按 60% 计正好 +3.33 分。
- 折算分用**完整蓝图题量**（数量 15、判断 25），缺失模块默认按 0：
  **A = 60.2988**；B（数字推理按单场 28%，科学 0）= **61.8544**；B−A = 1.5556。
  任务书旧验收 62–66 对应的是「数字推理按数量模块 40.54%」的情景（62.5511），不是 A/B。
- 模块正确率用**报告原始值**；D5 收缩版只做敏感性分析（A=60.5809、B=62.1365）。
- **默认 A**，符合 D2 的保守口径；B 只做 UI 情景开关，标注来源与 n，
  **不得进入模块卡、缺口、ROI**。因此不启用 D3 例外；若将来把 B 设为默认，必须先在
  D3 写入窄例外。

---

<a id="d3"></a>

## D3. 三个并列的「正确率」，永不混算

单场数据里有三个分母不同的比率，**名字必须显式写清分母**，
禁止统称「正确率」，禁止互相替代。

| 指标 | 公式 | 当前值（整批 151 场） | 用途 |
|---|---|---|---|
| **作答正确率** | `correct_count / answer_count` | 1985 / 2837 = **70.0%** | 单场表现、速度散点、与粉笔报告对齐 |
| **卷面得分率** | `correct_count / question_count` | 1985 / 4109 = **48.3%** | **仅单场**（练习/套卷的「拿分效率」） |
| **完成度** | `answer_count / question_count` | 2837 / 4109 = **69.0%** | 独立维度，**不进正确率** |

**为什么必须分开**：

- 未作答的题在「作答正确率」里不出现（分母是已答），在「卷面得分率」里计 0（分母是卷面）。
  同一份卷子，两个数可以差 20 个点以上。混用会让「我做了 70% 对」和「我拿 48 分」变成同一句话。
- 完成度是**独立维度**：一份 100 题只答 10 题全对的卷子，作答正确率 100%、
  卷面得分率 10%、完成度 10%。三个数都对，缺一个就会误判。

> **2026-10-19 修正（T4.1）**：本节初版把「卷面得分率」列为「模块/考点掌握度」的依据，
> 那是错的。报告树 `keypoint_stats` **有** `answer_count`，所以模块/考点级可以算
> 作答正确率；`correct / question_count` 只是覆盖率的镜像（言语 408/6948 = 5.87%），
> 不是得分率。模块/考点掌握度一律用作答正确率，卷面得分率只用于单场数据。详见 D26。

**硬约束**：

1. `session_keypoints` **没有 `answer_count` 列**（接口不返回逐考点已答数），
   因此**单场数据的模块级、考点级无法计算作答正确率**，只能用卷面得分率。
   注意：报告树的 `keypoint_stats` **有** `answer_count`，两级不要混为一谈（见 D26）。
2. UI 上模块卡必须标注「**正确率（已答为分母）**」，不得简写为「正确率」；
   单场副行必须标注「**单场练习卷面得分率（未答计 0，最近 60 套）**」。
3. 三者禁止混用：禁止把作答正确率当卷面得分率、禁止用完成度修正得分率、
   禁止把模块级作答正确率与场级卷面得分率放在同一根轴或同一个排序里比较。

**与报告口径的关系（原 D3 内容保留）**：

| 来源 | 用途 | 当前值（言语为例） |
|---|---|---|
| 报告 `keypoint_stats` | 考点**掌握度**、缺口、ROI | 75.0% |
| 单场 `session_keypoints` | **速度**、单场表现、行为分析 | 85.9%（卷面得分率） |

智能练习是针对性选题，天然偏简单，所以单场卷面得分率系统性偏高。
「模块掌握度」只读报告；「秒/题」「慢题」「弃卷」只读单场；
任何试图把两者相加、平均、互相校验的实现都是错的。

---

<a id="d4"></a>

## D4. 累计答题 3230 ≠ 大纲覆盖 1699

**事实**：报告 `answerCount = 3230`，但六模块 `answerCount` 之和 = 1699。差额 1531（47%）落在当前大纲考点树之外（云南卷、江苏卷等）。

**决定**：
- 总览页两个数字**并排显示**，且都标注口径
- 覆盖率分母用「大纲题库量 28663」，分子用 1699，**不用 3230**
- 加一行说明：「另 1531 题为大纲外作答（其他省份卷），不计入覆盖率」

---

<a id="d5"></a>

## D5. 小样本必须收缩

**问题**：报告里存在「唯物史观 100%（n=1）」「几何公式类-立体图形 100%（n=2）」这类噪声。

**决定**：排序与颜色一律用**贝叶斯收缩正确率**：

```
shrunk = (correct + prior × k) / (n + k)      k = 20
prior  = 上级模块的正确率（缺失时取 0.60）
```

UI 同时显示原始正确率与 `n`；`n < 10` 加灰标「样本不足」。

**先验落地（2026-10-19，T2.2）**：

- 「上级模块」不是固定取一级模块，而是**从 parent 向上最近的、`answer_count >= 30` 的祖先**；
  找不到则 prior = 0.60。`k = 20`。
- 唯物史观：自身 n=1/c=1；马哲 n=3、马克思主义 n=4 都不够 30；
  最近合格祖先是政治理论（n=51，50.9804%）。
  `shrunk = (1 + 0.509804×20) / 21 = 53.3147%`，满足 <70%。
- 若直接用马哲 66.67% 作先验，会得到 68.25%，仍 <70 但先验只基于 n=3，噪声大；
  因此统一用 n>=30 规则。

---

<a id="d6"></a>

## D6. 时区与归日

**决定**：所有日期归并一律 `Asia/Shanghai`。`updatedTime` 是毫秒时间戳，归日时**不能**用本地时区默认值（服务器可能是 UTC）。

**影响**：`daily_rollup.date` 为 `YYYY-MM-DD` 字符串，由 `Asia/Shanghai` 计算得出。

**T2.1 日汇总落地（2026-10-19）**：

- `daily_rollup` **全量重算**（单事务 DELETE + INSERT），不做增量；`recomputed_at` 是元数据，
  幂等比较时排除。
- `status=1` 的 `updated_time` 视为完成时间；`status=0` 是最后更新时间，不是完成时间。
  跨天卷只能记在完成日；UI 必须标注。
- `minutes` 只存 `elapsed_time` 的已知值：`timed_sessions=0` 时 `minutes` 与
  `seconds_known` 均为 `NULL`，不写 0（0 会被误读为「学了 0 分钟」）。禁止用
  `preset_time` 或题数估算。
- 活跃日三口径：98 有记录 / 57 有完成 / 56 有作答。任务书 baseline 的 98 保留为
  「有任意记录」，不能单独称为「学习天数」。

---

<a id="d7"></a>

## D7. 真题/模考没有耗时数据

**事实**：`sheet_type IN (1,2)` 的 `elapsed_time` 与逐题 `time` **全为 0**（可能在纸上作答或另一设备）。

**决定**：
- 速度相关查询硬过滤 `time_sec > 0`
- 速度页常驻说明：「仅统计智能练习；真题/模考无耗时记录」
- **禁止**用 `presetTime` 或题数估算耗时来填补

---

<a id="d8"></a>

## D8. 错题统计必须按 questionId 去重

**事实**：`errors/keypoint-tree` 父子节点重复包含同一 questionId（3,451 条记录 → 849 道唯一题）。

**决定**：所有错题计数先 `DISTINCT question_id`，再聚合；`wrong_questions` 表以 `question_id` 为主键。

---

<a id="d9"></a>

## D9. 完成率与弃卷的定义

```
完成率     = status=1 的会话数 / 总会话数
弃卷       = status=0 且 updated_time 距今 > 7 天
弃卷率     = 弃卷数 / 总会话数
```

**当前基线**：375 总会话 / 151 完成（40.3%）/ 224 未完成。

未完成不等于弃卷——最近 7 天内开始的卷子还在进行中。UI 要区分这两者。

---

<a id="d10"></a>

## D10. 「实时」的定义

粉笔无 webhook。本系统的实时性来自：

| 模式 | 间隔 | 触发 |
|---|---|---|
| 增量轮询 | 5 分钟 | collector `--watch` |
| 手动刷新 | 即时 | `POST /api/sync`（60s 防抖） |
| 页面轮询 | 60 秒 | 前端 |

**决定**：UI 顶部常驻「数据截至 HH:mm」，**禁止**使用「实时」字样，除非距离上次同步 < 2 分钟。

---

<a id="d12"></a>

## D12. 迁移文件不再就地修改

`0001_init.sql` 已于 2026-10-19 最后一次就地改注释（DDL 未变，已用
「去注释后 diff」验证一致）。自此之后，任何 schema 或注释变更一律新建
`000N_*.sql`，不再修改已应用的迁移文件，避免 checksum 冲突。

**原因**：`migrate.ts` 用 sha256 前 16 位校验已应用迁移的内容，
就地修改会让任何用旧版建过库的环境直接 `migrate failed`。
本地单用户场景可以删库重灌（见 `dashboard/README.md`），
但这不该成为常规操作。

---

<a id="d13"></a>

## D13. 逐题对错唯一权威是 report.answers，两阶段写入

`answers` 表由两个阶段写入，**职责严格分离**：

| 阶段 | 触发 | 写入列 | 来源 | 写入方式 |
|---|---|---|---|---|
| 1 | `--reports` | `correct` / `answer_status` | `report.answers` | **UPSERT** |
| 2 | `--details` | `time_sec` / `flag` / `choice` / `question_index` | `detail.userAnswers` | **UPDATE** |

**为什么必须分两阶段**：

- `detail.userAnswers` **没有正确性字段**（实测全字段无 `correct` / `isCorrect` /
  `answerStatus`），逐题对错只能来自 `report.answers`。
- 真题（`sheet_type IN (1,2)`）**永不拉 detail**（逐题 time 恒 0，D7），
  它们那 2885 行只能由阶段 1 产生。
- 因此「行集来自 report、明细来自 detail」不是优化，是唯一可行的结构。

**硬约束**：

1. 阶段 1 **必须用 UPSERT**，`DO UPDATE` 只碰 `correct` / `answer_status`。
   **禁止先删后插**：那会把阶段 2 已写入的 `time_sec` / `choice` /
   `question_index` / `flag` 重置，而 `detail_fetched_at` 仍是「已拉过」，
   导致速度指标静默归零、且断点判据认为数据完好。
2. 阶段 2 只 UPDATE，**不 INSERT / DELETE**：行集由阶段 1 独占。
   detail 里出现但 answers 没有的题号计入 `orphanEntries`，不落库。
3. `question_index` **只从 detail 取**，取不到写 NULL。
   禁止用 `report.answers` 的数组下标冒充——那个顺序无接口契约保证。
4. `status = 10`（未作答）写 `correct = 0`，原值保留在 `answer_status`。
5. `applyReport` 必须先校验 **`answers.length === questionCount`**，
   不满足则整场 `invalid`、**不写 `report_fetched_at`**，下次重跑还能再试。
   这条替代了「空数组时 delete-all」那种会永久丢数据的兜底。

---

<a id="d14"></a>

## D14. 报告快照不存预测分趋势

`report_snapshots` 只存单次聚合指标（预测分、排名、答题量、套数、天数）。

官方 `trends` 数组（11 个点，稀疏且时间戳不规则）**不落库**；
自建趋势一律用 `report_snapshots` 的时间序列（T2.1 的 `daily_rollup`
才是真正的时间轴）。需要官方趋势时现场调 `getReport({ includeTrend: true })`，
不持久化。

**原因**：官方 trends 的点位与我们的采集节奏无关，混进时间序列会让
「预测分走势」出现两个不可比的数据源。

---

<a id="d15"></a>

## D15. 错题清除按自然日，连续 2 天未出现才清

`wrong_questions` 是生命周期表：

| 事件 | 动作 |
|---|---|
| 本轮出现 | `last_seen_at = now`、`cleared_at = NULL`（复活）、`miss_count = 0`、`last_miss_at = NULL` |
| 本轮未出现（同一天内首次） | `miss_count += 1`、`last_miss_at = now` |
| 本轮未出现（同一天内再次运行） | **不累加**（`date(now) > date(last_miss_at)` 才 +1） |
| `miss_count >= 2` 且首次满足 | `cleared_at = now` |
| 已 cleared 的题 | 不再累加，保持幂等 |

**为什么按自然日而不是「1 小时窗口」**：1 小时挡不住「上午跑一次、下午调代码
再跑两次」这种真实场景。按日后，调代码时随便重跑都不会误清。
代价是清理延迟约 24 小时 —— 错题本不是实时指标，可接受；误清 849 道才是事故。

**硬约束**：拉取失败或错题树为空时，**绝不执行差集**。空树一律视为失败、不写库
（`incrementMisses` 收到空 `presentIds` 会直接抛错）。无法区分「接口异常返回空」
与「用户真的清空错题本」，后者极罕见，前者会误清全部。

---

<a id="d16"></a>

## D16. 错题的模块归属只认 depth=0

错题树父子重复包含同一 `questionId`（306 节点 / 3451 条原始记录 / 849 唯一题），
一题最多出现 9 次。但实测：

- `depth=0` 的 7 个一级节点题数相加 = **849** = 唯一题数
- 跨模块重叠 = **0**（一题不会同时属于两个一级模块）

所以 `module` 取 **depth=0 的节点名**，一题只归一个模块，模块分布可精确等于
`GROUP BY module`。`leaf_name` / `full_path` 取「depth 最大、同级 ordinal 最小」
的那条，**仅作展示，不参与任何统计**。

`module` 存接口原值（包括 `"非行测考试大纲的题目"`），不简写。UI 要缩成
「非大纲」在前端截断，不污染数据库。

**陷阱**：错题树的子节点字段名是 `children`，报告树是 `keypoints`。
写错不会报错，只会静默少算节点（表现是「树只有 7 个根节点」）。

---

<a id="d17"></a>

## D17. 报告树的 correct_count 是反算值，不是接口原值

粉笔 API 的 `tikuReport.keypoints` 节点只有 `correctRatio`，**没有 `correctCount`**
（实测 305/305 节点缺失），三级及以下的节点也没有。

因此 `keypoint_stats.correct_count` 与 `keypoint_catalog` 的统计一律由：

```
correct_count = round(answerCount × correctRatio / 100)
```

反算。实测全部 305 个节点的乘积与整数最大偏差 **2.842e-14**，
取整无歧义；`answerCount = 0` 的 47 个节点反算结果为 0，符合预期。

**禁止**用 `questionCount` 反算（那是卷面题量，口径不同）。
若将来需要精确正确数，只能从单场 `report.answers` 逐题统计，不能用报告树。

> 注意：`answerCount × correctRatio / 100` 之所以能得到整数，是因为
> `correctRatio` 本身就是 `correctCount / answerCount × 100`。这是往返恒等式，
> 不是巧合；但依赖浮点运算，所以必须 `Math.round`，不能直接截断。

---

<a id="d18"></a>

## D18. sessions 是可变状态，不是历史事实

`sessions` 的 `difficulty` / `question_count` / `score` / `paper_rank_pct` 等字段
**每次重拉 report 都会被覆盖**（T1.8 的 S2 实测：重拉后 `difficulty` 与之前一致，
但机制上会被改写；接口若改了这套卷的难度，值就会跟着变）。

因此：

| 分析类型 | 数据源 | 例子 |
|---|---|---|
| **当前状态** | `sessions` | 最新分数、当前覆盖率、最新排名 |
| **跨时间** | `report_snapshots` 或 `session_keypoints` 的历史快照 | 难度趋势、分数变化、正确率演变 |

**硬约束**：

1. 禁止用 `sessions.difficulty` 做「难度 vs 正确率」之类的跨时间分析。
   那样得到的「难度越高正确率越低」其实是**被覆盖后的当前值**与历史正确率
   的错配，结论无效。
2. `report_snapshots` 目前**没有 `difficulty` 列**。若 T2.x 需要
   「难度-正确率」相关性分析，必须新增快照列（`0004_*.sql`），
   禁止用 `sessions` 代替。
3. 同理，`sessions.score` 只代表「最后一次拉取时的分数」，
   不是「用户在这套卷子上的历史最好成绩」。需要历史时读快照。

---

<a id="d19"></a>

## D19. 报告树不是分区：父节点用自己的值，禁止 sum 子节点

**事实**（2026-10-19 最新快照，305 节点）：

- 63 个有子节点的父节点里，44 个父 `answer_count` = 子节点之和，**19 个父 < 子之和**，
  **0 个父 < 最大子节点**。
- 典型：资料分析父 244，12 个一级子节点之和 489；政治理论父 51，子之和 87；
  逻辑填空父 284，子之和 710。
- depth 求和：0=1699、1=1980、2=2184、3=1636。只有 depth=0 的六个模块之和
  等于报告大纲内已答 1699。

**解释**：父节点是**去重后的并集**，子节点之间存在交叉归类。资料分析同时有
「题型」子节点（增长率/比重/…）和「材料类型」子节点（文字资料/统计图/…），
同一题会进两组，所以子之和约为父的两倍。这不是 `session_keypoints` 的累计包含语义。

**决定**：

1. 每个节点的覆盖率 = **自己的** `answer_count / question_count`。
2. 父节点直接用自己的值；**禁止 sum 子节点**，也不要用子节点加权平均。
3. 总计只加 depth=0 六模块：1699 / 28663 = 5.93%。
4. Treemap 只对 depth=0 做，或改用叶子排序表；不要对中间层子节点直接做面积图，
   否则面积会重复计算。

代码：`packages/db/src/queries/coverage.ts`；断言：`M2-09`。

---

<a id="d20"></a>

## D20. 收缩先验：最近的 n>=30 祖先，否则 0.60

D5 的「上级模块正确率」落地为：

```
prior(node) = 从 parent 向上最近的、answer_count >= 30 的祖先的 correct_ratio / 100
              找不到则 0.60
k = 20
shrunk = (correct_count + prior × 20) / (answer_count + 20)
```

**唯物史观**：自身 n=1/c=1；马哲 n=3、马克思主义 n=4 都不够 30；
最近合格祖先是政治理论（n=51，50.9804%）。收缩值 **53.3147%**，满足 <70%。
若直接用马哲 66.67% 会得到 68.25%，仍 <70，但先验只基于 n=3，噪声大。

代码：`coverage.ts`；断言：`M2-10`。

---

<a id="d21"></a>

## D21. ROI 是排序指数，blueprint q 用 effective_q

**公式**（`ln` 为自然对数）：

```
prior   = 最近 n>=30 祖先的 correct_ratio/100，否则 0.60
shrunk  = (correct_count + prior×20) / (answer_count+20)
gap     = max(0, target/100 − shrunk)
share   = node.question_count / module.question_count
unans   = max(0, node.question_count − node.answer_count)
ROI     = gap × effective_q(module) × share / (1 + ln(1+unans))
```

**effective_q = 蓝图父行 q − Σ 子行 q**：

| 模块 | 完整 q | effective_q |
|---|---:|---:|
| 政治理论 | 8 | 8 |
| 常识判断 | 7 | 7 |
| 言语理解与表达 | 15 | 15 |
| 数量关系 | 15 | **10** |
| 判断推理 | 25 | **20** |
| 资料分析 | 20 | 20 |

为什么不用完整 q：报告树不含数字推理/科学推理，数量/判断能被报告数据覆盖的
题量只有 10/20。用 15/25 会把数学运算放大 50%、判断叶子放大 25%。
**projection 用完整 q（缺失模块按 0），ROI 用 effective_q；两者不可互换。**

**范围与展示**：

- 只取叶子节点（当前快照内无子节点）且 n>0。
- n=0 单列「未接触」，不参与 Top10，不算 ROI。
- 排序：`ROI DESC, keypoint_id ASC`；只用于排序，不对外显示绝对值或「能提多少分」。
- n<10 保留，但打「样本不足」灰标。

**2026-10-19 补充（T4.1）**：UI 允许显示 4 位小数值（总览 Top5、模块卡、考点表
「优先级指数」列），但必须**同时标注警示**「排序指数，不是提分预测」，
且在列头/标题里给出 title。仍然**禁止**跨模块相加、禁止换算成分数、
禁止写成「补 X 题能提 Y 分」。

**实测**：和差倍比 ROI = 0.0565015（effective q=10）；若误用 15 会得到 0.0847522。
模块 ROI：数量 0.2271 > 资料 0.1915 > 常识 0.1178 > 言语 0.1157 > 政治 0.1053 >
判断 0。任务书旧验收的「数量/常识/政治排在言语/资料前」只在按缺口排序时成立，
已删除，改为「Top10 稳定 + 判断整体 ROI=0」。

代码：`packages/db/src/queries/priority.ts`；断言：`M2-11` ~ `M2-13`、`M2-19`。

---

<a id="d22"></a>

## D22. 速度指标：模块只给均值，中位数/P90 只给整体与单场

**事实**：`answers` 表字段为
`session_id | question_id | question_index | choice | correct | answer_status | time_sec | flag`，
**没有 module / keypoint_id**；`session_keypoints` 只有模块级聚合，没有题 id。
因此「按模块的中位数」算不出来。

**决定**：

1. 模块级只输出**均值**：`Σ keypoint.time_sec / Σ keypoint.question_count`，
   分母是**卷面题量**，不是已答。UI 标注「均值」。
2. 中位数/P90 只输出**整体**与**单场**，且只对 `answers.time_sec > 0`。
3. 窗口：
   - `last60`：最近 60 场练习（默认，任务书 §1.5）
   - `all`：全部 125 场练习
   练习定义：`status=1 AND sheet_type IN (3,151,253,3122)`。
4. 速度分母有四种，禁止混用：

| 字段 | 计算 | all125 |
|---|---|---:|
| `paperQuestions` | Σ sessions.question_count | 1,224 |
| `sessionAnswerCount` | Σ sessions.answer_count | 983 |
| `recordsWithTimeField` | `answers.time_sec IS NOT NULL` | 988 |
| `positiveTimeRecords` | `answers.time_sec > 0` | 948 |

- **禁止**把 `recordsWithTimeField` 叫 `timedRecords`：988 里有 40 条
  `time_sec=0`（点了没选/整场无计时），真正有耗时的只有 948 条。
- `84.2` = 82,806 / 983（`secondsPerSessionAnswered`，分母是 sessions.answer_count）。
- `87.3` = 82,806 / 948（`secondsPerPositiveRecord`，分母是 time_sec>0）。
- 983 与 988 差 5 条：4 场 `choice=''` 的异常场次里，有 5 条
  `answer_status=10` 但 `time_sec>0`；明细见 T1.5。
- last60：548 卷面 / 488 recordsWithTimeField / 33,808 秒 /
  61.7 秒每卷面 / 69.3 秒每已答。
- all125 整体中位数/P90 = **58 / 164**（948 条 time>0）。

**P90 算法写死为线性插值**：

```
idx = (n - 1) * 0.9
lo = floor(idx), hi = ceil(idx)
P90 = v[lo] + (v[hi] - v[lo]) * (idx - lo)
```

与 Excel `PERCENTILE.INC` / numpy 默认一致。last60 的 P90 = **141.2**；
nearest-rank 会得到 144，M2-25 专门锁死这一点。中位数用同一函数（p=0.5），
两种算法在 n=948/448 下同值，但注释必须说明。

代码：`packages/db/src/queries/speed.ts`；断言：`M2-21` ~ `M2-25`。

---

<a id="d23"></a>

## D23. 习惯指标：streak 用 answered>0，断档保留两条

**决定**：

1. 活跃日三口径：98 有记录 / 57 有完成 / 56 有作答。任务书 baseline 的 98
   只表示「有任意记录」，不能单独叫「学习天数」。
2. streak 严格按 `answered > 0`，即 56 天口径；当前连续只从 asOf 或 asOf-1
   向前算。最长连续 = **6 天**（2026-03-06 → 2026-03-11）。
3. 断档保留两条，UI 必须分标签：
   - any-record：**326 天**（2023-02-09 → 2024-01-01）
   - answered-day：**400 天**（2024-10-15 → 2025-11-19）
4. 完成率 = completed / 375；未完成 = 224 / 375；弃卷 = `status=0` 且
   `updated_time` 距 asOf > 7 天 = 223 / 375。未完成不等于弃卷。
5. 时段统计用 `sessions.updated_time` 的 Asia/Shanghai 小时；
   峰值 17:51 / 19:32 / 00:28。
6. `asOf` 可注入：verify 固定 2026-10-19，保证「182 天」可复现；UI 默认今天。

代码：`packages/db/src/queries/habits.ts`；断言：`M2-26` ~ `M2-30`。

---

<a id="d24"></a>

## D24. 有效套卷阈值 0.9，均值只算 valid

**决定**：有效套卷 = `answer_count / question_count >= 0.9`。

**为什么不用 `score >= 40`**：阈值必须与分数**无关**。用分数筛卷会让「低分」既是
筛选条件又是被统计对象，低分卷被循环排除，均值被系统性抬高。完成度只看答了多少，
不看答对多少。

**实测**：

| 分组 | 场次 | 均值 | 总体标准差 | 最低 | 最高 | 平均百分位 |
|---|---:|---:|---:|---:|---:|---:|
| valid（≥0.9） | 15 | 64.21 | 3.92 | 57.0 | 73.3 | 60.7 |
| partial（<0.9） | 11 | 14.20 | —（null） | 0.0 | 33.0 | 0.2 |
| all | 26 | **不提供** | — | — | — | — |

- `partial` 的均值只作参考，`stdDev` 固定 `null`，不参与 valid 统计。
- `all.stats` 固定 `null`，只给计数与清单，防止 43.05 被误用。
- 标准差用**总体标准差** `sqrt(Σ(x−mean)² / n)`（÷n）。15 套 = **3.92**；
  样本标准差（÷n−1）会是 4.05，M2-38 专门锁这一点。
- 百分位直接用 `paper_rank_pct`（0–100），不换算名次。
- 完成度 = `answer_count / question_count`；真题 `elapsed_time` 多为 0，
  不能用它判断是否做完。
- 未完成 224 与弃卷 223 分开：弃卷 = `status=0 AND updated_time < now−7d`。

代码：`packages/db/src/queries/sessions.ts`；断言：`M2-34` ~ `M2-38`。

---

<a id="d25"></a>

## D25. 错题负债：区分活跃/清除，账龄只能是观测账龄

**事实**：`wrong_questions.first_seen_at` 全部等于首次同步时刻
（2026-10-19 15:10:31），粉笔接口不提供错题实际产生时间。当前只有 1 次
`wrong_questions` 成功观测。

**决定**：

1. 活跃（`cleared_at IS NULL`）与清除（`cleared_at IS NOT NULL`）**分开计数**，
   禁止用 `total − cleared` 反推活跃。
2. 负债率 = 活跃 / 最新 `report_snapshots.answer_count`（当前 849/3230=26.28%）；
   快照为空则返回 `null`。**不用** sessions.answer_count 2837。
3. 账龄必须返回：
   - `tracking_since`（当前 2026-10-19）
   - `tracking_days`（当前 0）
   - `aging_mode = 'observed_since_tracking'`
   - 文案「观测账龄」，不能写「错题账龄」。
4. 周新增/清除在 `tracking_days < 7` 或成功观测 < 2 次时返回 **null**，不返回 0。
5. 未来实现「本周新增」必须用 `first_seen_at`，**不能用 `last_seen_at`**；
   `last_seen_at` 是最近一次仍在错题本里的时间，不是产生时间。
6. 模块分布包含「非行测考试大纲的题目」，7 个模块之和必须 = 活跃数 849。

代码：`packages/db/src/queries/errors.ts`；断言：`M2-31` ~ `M2-33`。

---

<a id="d26"></a>

## D26. 报告树掌握度 = 作答正确率（correct / answer_count）

**背景（2026-10-19，T4.1 修正）**：D3 初版把「卷面得分率（correct / question_count）」
写成模块/考点掌握度的依据，这是错的。报告树 `keypoint_stats` **有** `answer_count`，
模块/考点级完全算得出来作答正确率；`correct / question_count` 只是覆盖率的镜像。

**三个比率，各不相同**：

| 层级 | 指标 | 公式 | 实测（言语） | 用途 |
|---|---|---|---|---|
| 报告树（模块/考点） | **作答正确率** | `correct_count / answer_count` | 408 / 544 = **75.0%** | 掌握度、目标、缺口、ROI、折算分 |
| 单场（练习/套卷） | **卷面得分率** | `correct_count / question_count` | 135 题卷面 85.9%（最近 60 套） | 单场拿分效率、速度页、套卷页 |
| 报告树/单场 | **覆盖率** | `answer_count / question_count` | 544 / 6948 = **7.83%** | 大纲进度，与正确率并列展示 |

**决定**：

1. 模块卡、考点表、TOP 榜的**主数字**一律是作答正确率，标签写
   「**正确率（已答为分母）**」，不写「正确率」三个字就完。
2. 模块卡**副行**才出现单场口径：`getSpeedSummary(..., 'last60').modules[].paperScoreRate`，
   标签「**单场练习卷面得分率（未答计 0，最近 60 套）**」，并给 n（卷面题量）。
3. 覆盖率单独成列/成行，`answer_count / question_count`，不与正确率共用一根轴。
4. 缺口 `gap = max(0, target − 收缩作答正确率)`、ROI、折算分的公式**不变** ——
   它们本来就用 `correct / answer_count`（D21），本次只是把 UI 文案与 D3 的表述改对。
5. 三者禁止混算：禁止把 5.87% 当「得分率」、禁止用覆盖率修正正确率、
   禁止把单场卷面得分率写进缺口/ROI。

**代码**：`packages/db/src/queries/coverage.ts`（作答正确率与收缩）、
`speed.ts`（单场卷面得分率）；页面文案见 `apps/web/src/app/(dashboard)/modules/page.tsx`。
**断言**：M4-01、M4-08，以及 M2 组既有的覆盖/ROI 断言不受影响。

---

<a id="d27"></a>

## D27. 数据截至 = 最后一次成功的数据写入（不是 rollup）

**问题**：T4.1 初版顶栏用 `MAX(daily_rollup.recomputed_at)` 当「数据截至」。
那是**汇总重算时间**：跑一次 `--rollup` 就会把它刷新到现在，但一条采集数据都没更新。
结果是顶栏显示「刚刚同步」，实际数据可能已经几天没动 —— 这正是 T5.1 要防的误读。

**决定**：

```
dataAsOf = MAX(sync_runs.finished_at)
           WHERE status = 'ok'
             AND mode IN ('history','session_report','session_detail',
                          'report_snapshot','wrong_questions','incremental')
           -- 显式排除 'rollup'
        ?? MAX(report_snapshots.captured_at)   -- 没有任何成功采集记录时回退
        ?? null
```

1. `rollup` 只重算 `daily_rollup`，**不改变数据新鲜度**，必须排除。
2. `status='ok'` 是硬条件；`failed` / `partial` / `auth_error` 都不算「成功写入」。
3. 回退顺序写死：`sync_runs` → `report_snapshots.captured_at` → `null`。
   新库或从未成功同步时，报告快照时间至少能表示「这份数据是什么时候抓的」。
4. 顶栏只显示 `dataAsOf`；页脚可以并列显示
   「报告快照 MM-DD HH:mm · 汇总重算 MM-DD HH:mm · append-only」，
   两者语义不同，**禁止**用一个替代另一个。

**为什么不用 `sessions.updated_time`**：那是粉笔侧的练习时间，
不是本地采集时间；用它会让「数据截至」变成「最近一次做题」。

**代码**：`apps/web/src/lib/queries/meta.ts`（`readTopbarMeta` 返回
`dataAsOf` / `dataAsOfSource` / `reportSnapshotAt` / `rollupAt`）；
`apps/web/src/components/topbar-meta.tsx` 只消费 `dataAsOf`。
**断言**：M4-02 锁「本周题量按今天算」；D27 的 SQL 形态由 M4 组人工复核 + 本 ADR 约束
（本组保持 8 条，不因口径修正扩编）。

---

<a id="d28"></a>

## D28. 错题聚类用多标签叶子标签，不用 `leaf_name`

**事实（2026-10-20，T4.7）**：

- `wrong_questions.leaf_name` 是 D16 的 canonical 展示路径（每题一条），
  按它分组求和 = **849**，但「对应关系-前后呼应」只有 **27**。
- 粉笔错题树的节点是多标签：接口叶子 `827846` 的 `questionIds` 有 **82** 道；
  这 82 道里有 55 道在 canonical 路径上被更深/更靠前的叶子抢走。
- 错题树共 306 个节点 / **3,451** 条成员；其中 `is_leaf=1` 的成员 **1,217** 条，
  覆盖 **798** 道唯一题；另有 **51** 道只挂在非叶子父节点（不进入 Top 聚类）。
- 全部标签（含父节点）覆盖 849 道唯一题；聚类 Top10 合计 **399** 次。

**决定**：

1. `wrong_questions` 仍是负债/模块分布的唯一口径：活跃 849、模块分布 7 类求和 849。
2. 新增 `wrong_question_tags(question_id, keypoint_id, module, name, path, depth, is_leaf)`，
   由 `syncErrors` 在同一事务里全量替换（3,451 条）。
3. Top 错题聚类只取 `is_leaf=1`，按 `COUNT(DISTINCT question_id)` 计数；
   **不得**把聚类 `n` 相加当负债总数，也不得用 `leaf_name` 分组冒充 82。
4. UI 必须分开写：
   - 模块分布：「7 类，合计 849 道唯一题」；
   - 聚类：「多标签叶子，合计 1,217 次 / 798 道唯一题；另有 51 道只挂父节点，
     标签表整体覆盖 849 道；不可相加当负债总数」。
5. `leaf_name` 继续只作展示，不参与任何聚类/负债统计。

**代码**：`packages/db/src/repo/errors.ts`（`flattenWrongTags` / `replaceWrongTags`）、
`packages/db/src/queries/errors.ts`（`getWrongClusters` / `getWrongTagStats`）、
`apps/collector/src/syncErrors.ts`。
**断言**：M4-09 锁 3,451 / 1,217 / 798 / 51 / Top1=82 / canonical 和 849。

---

<a id="d29"></a>

## D29. 折算分模拟器按 8 行，数学只影响 10 题

> **历史口径（2026-10-30 起被 D31 取代）**：江苏A 为 7 行 / 135 题，
> 数学剩余 15 题、判断 45 题、无科学推理。本节保留广东 90 题时期的口径。

**事实（2026-10-20，T4.8）**：

- 广东 90 题蓝图把数量父行 15 拆成 **数学 10 + 数推 5**，
  判断父行 25 拆成 **其余 20 + 科推 5**。
- 报告口径初始正确率：政治 50.98 / 常识 47.79 / 言语 75.00 /
  数学 40.54 / 数推 0（A）/ 判断 76.97 / 科推 0 / 资料 80.74。
- A = **60.29879826705344**；B（数推 28%）= **61.854353822609**；
  B−A = **1.5555555555556**。
- 数学 40.54→55 只影响 10 题：
  `10 × (0.55 − 0.405405405) / 90 × 100 = +1.6066066066`。

**决定**：

1. 模拟器固定 8 行，公式 `Σ(q×acc)/90×100`；纯函数放
   `apps/web/src/lib/projection-scenario.ts`，**不 import `@kg/db`**。
   测试文件可以 import `projectionA/projectionB` 做交叉断言，页面组件不行。
2. 任务书 T4.8 的「+2~3」改为「+1.6（数学 10 题口径；精确 +1.6066）」。
   这是修正错误的验收值，不是放宽：M4-10 锁 1.6066。
3. UI 必须标「当前 A 方案」「数推/科推按 0」「B 方案 61.85 只作情景参考」；
   滑杆只改正确率，不改题量。
4. `plan_weeks.target_questions` 留 NULL：计划原文只给套卷数与每日配额，
   没有周题量；UI 显示「—」，不拿估算值冒充目标。
5. 周实际作答来自 `daily_rollup`（含专项练习）；实际套卷另查
   `sessions.status=1 AND sheet_type IN (1,2)`，两者分列，不混算。

---

<a id="d30"></a>

## D30. 设置写路径：Server Action 只转发，collector writer 写库

**背景（2026-10-20，T4.9）**：AGENTS §2.3 规定 `apps/web` 只读、只有
`apps/collector` 能写库；但设置页需要改蓝图与考期，且用户要求 Server Action。

**决定**：

1. `apps/web/src/app/(dashboard)/settings/actions.ts` 只负责解析 FormData、
   调 `runSettingsWriter()`、成功后 `revalidatePath`：
   `/settings`、`/overview`、`/modules`、`/plan`。
2. `runSettingsWriter()` 用 `spawn` 启动
   `apps/collector/src/settings.ts`，stdin 传 JSON，stdout 只收一行 JSON；
   超时 10s，非 0/非法 JSON 返回可读错误。**不走 shell**。
3. writer 内部重新做完整校验，单事务写 `blueprints.exam_date` +
   `blueprint_modules`，写完再 `loadActiveBlueprint` 复核；不信任 action 值。
4. 校验：白名单行数 = 当前蓝图（江苏A 7 行）、模块名/父子关系不变、
   一级 Σ=`total_questions`（当前 135）、子 Σ≤父、
   question_count 正整数、target 0–100、考期合法 `YYYY-MM-DD` 或空。
5. 页面不提供删库/清空/重灌/导出 JSON；手动刷新在 T5.2。
6. 同步状态卡只读：最近 run、上次成功数据写入（排除 rollup）、
   待处理 report/detail、`dataAsOf`。`dataAsOf` 取 D27 的动态值，
   **不写死 15:44**；T4.7 的 `--errors` 回填会把 dataAsOf 推进到
   2026-10-20 05:14:26，这是正确行为。

**代码**：`packages/db/src/queries/blueprint-edit.ts`（校验）、
`apps/collector/src/settings.ts`（writer）、
`apps/web/src/lib/settings-writer.ts`（spawn）、
`apps/web/src/app/(dashboard)/settings/actions.ts`（Server Action）。
**断言**：M4-11 锁 7 行 / Σ135 / 子 5≤20 / 拒绝 top9、child21、target101 / 考期。

---

<a id="d31"></a>

## D31. 目标考试切换到 2026-12-06 江苏省考 A 类

> 任务书称本决策为「D30」；但 `D30` 已被设置写路径占用，为避免锚点冲突顺延为 **D31**。

**日期**：2026-10-30。

**决定**：

1. **考试与蓝图**：目标考试从 2027 广东切到 2026-12-06 江苏省考 A 类；
   active 蓝图 `江苏省考（A类）`，**135 题 / 120 分钟**。
   一级模块：政治 15 / 常识 5 / 言语 30 / 数量 20 / 判断 45 / 资料 20；
   数字推理 5 从数量父行拆出（子行），判断不再拆科学推理。
   `effective_q`：数量 15、判断 45；模块目标 65/65/82/65/75/88。
2. **折算分**：`getProjection(db)` 改为「active 蓝图 + 最新报告树」驱动。
   - 7 行：政治 15 / 常识 5 / 言语 30 / 数量剩余 15 / 数字推理 5 / 判断 45 / 资料 20。
   - 数字推理取报告树的直接子节点：`n=16 / 87.50%`，来源 `report`。
   - 数学剩余用父减子：`(94×47.87% − 16×87.5%) / (94−16) = 31/78 = 39.7436%`，
     `n=78`；禁止用「父正确率 × 剩余题量」代替。
   - 判断 45 全部用报告模块正确率 76.93%；无科学推理、无 A/B 方案。
   - 当前折算分 **68.8435735359**（页面 68.84），`report=7 / missing=[]`。
3. **计划**：`plan_weeks` 6 行，2026-10-30 → 2026-12-06，目标套卷 7；
   W1 2025 江苏A 诊断（10-30→11-05），W6 考前保温（12-04→12-06）。
   `target_questions` 仍为 NULL，每日最低写在 note。
4. **报告快照**：最新 `quiz_id=31 / 江苏省考（A类）`，预测分 68.29495193897563，
   答题 3230 / 正确 2305；371 个节点，depth 0:6 / 1:33 / 2:175 / 3:157；
   大纲内 **1811 / 30510 = 5.9358% → 5.94%**，大纲外 1419。
5. **错题**：活跃 849 未变；`wrong_question_tags` 从 3,451 → **3,525** 行，
   叶子 1,217 → **1,268** 行、覆盖 798 → **824** 道，父节点兜底 51 → **25** 道；
   canonical 177 → **187** 组、Σ 仍 849；Top1 对应关系-前后呼应 82、Top10 420。
6. **RPT-07 / SNP-04 排名口径**：
   - 江苏A live 池 `totalUserCount=739,815`，`scoreRankIndex=206,420`，
     百分位 **27.9016%**；旧国考 3.1569% 不再适用。
   - live 名次随全站用户增长漂移，RPT-07 只做量级校验，容差 **±1.0pt**；
   - 本地快照 `report_snapshots` 是固定值，SNP-04 仍精确到 **±0.01pt**。
7. **教程 TX-18 映射**：江苏A 报告树没有「空间类-立体拼合」节点，
   `tuxing-c6-p6` 改挂父节点「判断推理 > 图形推理 > 空间类」；
   **不在 `keypoint_catalog` 伪造节点**，教程 badge 精度损失记入 backlog。

**历史**：D1/D2 的国考/广东口径保留为 2026-10-30 前历史；旧任务书
`学习仪表盘-任务书.md` 不改；本次验收以 `学习仪表盘-任务书-江苏A切换.md` 为准。

**代码**：`packages/db/migrations/0007_jiangsu_a_blueprint.sql`、
`packages/db/src/queries/projection.ts`、`apps/web/src/lib/queries/{overview,plan}.ts`、
`scripts/checks/{report,snapshot,m4,metrics,types}.ts`。
**参考**：ADR [D1](#d1)、[D2](#d2)、[D29](#d29)、[D30](#d30)。

---

<a id="d32"></a>

## D32. M39 验收基线重置：exact → frozen/live

> 日期：2026-11-16。本决策只改**验收体系**，不改任何产品口径、查询公式或 schema。

**背景**：M38 结束时 verify 仍是 44 条「精确值」红（RPT-08 在用户把粉笔报告切回江苏A后自愈，实际为 43 条）。这些断言混了三类东西：数据增长（sessions/answers/题量）、报告口径（live 池与快照）、冻结日期/ID（asOf、exerciseId、today）。结果是「真回归」和「数据每天增长」无法区分。

**决定**：

1. **live 只断言不变量**：数量只锁 `>0`、排序/包含关系、范围（0–100、0–1）、守恒（分组和 = 总数、模块和 = 窗口合计）、逐场对账（mismatch=0）。数据增长不再让 live 变红。
2. **精确公式/口径进 frozen**：新增 `scripts/checks/frozen.ts` 的 FRZ-01..05，只在 `verify --mode=frozen` 创建的 `/tmp/kg-verify-frozen-<pid>.db` 上跑；fixture 是 `scripts/fixtures/frozen-seed.sql`，期望值全部手推：
   - FRZ-01 完成/未完成/弃卷 = 3/6、3/6、2/6（弃卷 cutoff 按 7 天）。
   - FRZ-02 total/completed/uncompleted/abandoned = 6/3/3/2；exams/valid = 2/2。
   - FRZ-03 `[10,20,30,40,50]` → median 30、P90 46（线性插值 `idx=3.6`）。
   - FRZ-04 14 天 ×（10 answered / 7 correct / 600s）= 140/98/8400。
   - FRZ-05 错题负债 = active 3 / snapshot.answer_count 30 = 10%。
3. **mode 元数据**：`Check.mode?: "frozen" | "live"`，默认 live；`verify --mode=all|frozen|live`，默认 all，先按 mode 再按 `--only` 过滤。JSON 每行带 `mode`，summary 分 `frozen` / `live`。
4. **RPT-08 不降级**：保持「`report.userQuiz.name === loadActiveBlueprint().name`」。当前 active = 江苏省考（A类），报告也是同名。禁止改成恒真或删除。
5. **快照有意不刷新**：本地最新 `report_snapshots` 仍是 2026-10-30 江苏A（3230/2305/68.2950），live 报告已到 3245/2318/69.0076。RPT-02/07 只做 0–100 + 与快照 ±5pt 的量级校验；快照精确值仍由 SNP 组锁。若未来刷新快照，SNP/M2/M4 的旧精确值必须按 M39 规则统一转 invariant/frozen，不能直接改期望值。
6. **skipped 默认失败**：`ok = failed===0 && 未放行 skipped===0`；只有 `--allow-skip=TUT,YAN` 才放行对应组前缀。门禁不再把「内容缺失」当通过。
7. **门禁退出条件**：a11y 合并全部计数（含 largeFailures / 缺 alt / 缺 caption/scope / 重复 id / 无名控件）；screenshots 的 pass 追加错误文本与阅读器 article；perf 用 `PERF_BUDGET`（TTFB 800ms / LCP 3000ms / reader 900KB），默认 `--gate`。

**影响**：verify 从 386/429（43 failed）变为 **434/434（0 failed / 0 skipped）**。live 断言的价值从「记住昨天的数字」变成「发现结构/一致性回归」；公式与口径由 frozen fixture 以可手推的固定样本锁死。

**不做**：不刷新 report snapshot；不改任何查询/产品行为；不改 schema；不把 RPT-08 改成恒真。
