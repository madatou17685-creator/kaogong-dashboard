# 速算练习模块 · 实现说明（M20）

> 路由：`/suansuan`（首页）、`/suansuan/drill`（练习）
> 数据源：`/Users/faust/Downloads/考公资料/速算练习`（四海速算提升训练营 61/62 期）
> 代码：`dashboard/packages/suansuan/`、`dashboard/apps/web/src/components/suansuan/`、
> `dashboard/scripts/{build-suansuan,e2e-suansuan}.ts`、`dashboard/scripts/checks/suansuan.ts`
> 任务书：`速算练习-任务书.md`

本模块只在本机使用：题库生成物在 `dashboard/content/suansuan/`（gitignored），
练习记录只写浏览器 localStorage，不写 SQLite、不请求粉笔、不接 AI。
源资料是第三方训练营材料，页面标注「个人学习 · 非官方」，不对外分发。

---

## 1. 源与计数

### 1.1 源文件

数据源目录共 **34 个文件**：**31 份 PDF + 1 份 HTML + 2 个 `.DS_Store`**（.DS_Store 跳过）。

| 期 | 讲义 | 作业 | 答案 PDF | 说明 |
|---|---|---:|---:|---|
| 61期 | 14 页 | 30 页 | 14 份 | 完整 |
| 62期 | 14 页 | 30 页 | 13 份 | **缺作业十三** |
| HTML | `资料分析速算技巧笔记.html` | — | — | 约 2MB；8 章方法笔记、3 道真题、22 张内嵌图；只作方法参考，不入题库 |

- 两期讲义文字几乎相同；两期作业结构相同、题目不同；答案 PDF 不能跨期复用。
- 答案文件名不规范：62期第 1 份叫 `速算1答案.pdf`，其余叫 `速算练习N.pdf`；
  按文件名中的数字映射，不按排序位置（附录 A）。

### 1.2 题库计数（固定基线）

| 项 | 61期 | 62期 | 合计 |
|---|---:|---:|---:|
| 作业 | 14 | 14 | 28 |
| 题 | 658 | 658 | **1,316** |
| 作答 | 868 | 868 | **1,736** |
| 答案 PDF | 14 | 13 | 27 |
| 有答案对照（keyed） | 658 | 611 | **1,269** |
| 仅公式计算（missing） | 0 | 47 | **47** |

- 每套 47 题 / 62 作答：求和 2、减法 4、乘法 8、除法 14、比较 4、假设分配 15
  （假设分配每题 A、X 两个作答，所以作答数比题数多 15）。
- `matched 1,267 + excluded 2 = 1,269（keyed）`；`missing 47`；`unexplained 0`。
- `manifest.json` 的 `bankHash` 由题库规范 JSON 计算（无时间戳），重复构建一致；
  当前 `12f7e2fd133478f840fb942dc373e1cba3549e3127eb9b35ac5b10380b52b082`。
- 62期作业十三的 47 题：`keyStatus="missing"`、`answerSource="computed"`、
  `answerPdfPage=null`；首页与开始门都显示「答案 PDF 缺失，47 题答案由公式计算」。

### 1.3 两条 excluded

两条答案 PDF 与公式/作业不一致，按任务书 §7.2 标 `excluded`、改用公式值判分，
但保留 `answerPdfPage` 便于追溯；**不允许**为通过断言改成 `matched`。

| 题 id | 套 / 题型 | 答案 PDF | 公式 | 原因 |
|---|---|---|---|---|
| `ss-61-06-assume-04` | 61-06 / assume | A=80938、X=14893，A+X=95831 | B=95830，精确 A=80937.5 → A=80938、X=14892 | 答案 PDF 的 A、X 各自四舍五入，两个 .5 同时进位，A+X 比 B 多 1 |
| `ss-62-05-compare-02` | 62-05 / compare | 985/4267 vs 2154/9059（`<`） | 985/4267 vs 400/9059（`>`） | 答案 PDF 与作业 PDF 的操作数不一致；无法判断是解析错还是源答案错，按源答案歧义排除 |

---

## 2. 题库契约

### 2.1 文件与入口

```text
dashboard/content/suansuan/           # 本地生成物，gitignored
├── source/                           # 源 PDF/HTML 副本（保留 61期/62期 结构）
├── raw/{raw.json,issues.json}        # PyMuPDF 提取结果
├── bank.json                         # 完整题库（服务端 drill 才读）
├── manifest.json                     # 计数、keyParity、源文件 SHA-256
└── review.md                         # 逐条答案对照与 20 题抽查记录
```

- `@kg/suansuan` 的 `.` 入口：客户端安全纯逻辑（types / bank-index / grading /
  session / storage / stats / methods / rubric），**不导出** `bank.ts`。
- `@kg/suansuan/bank`：仅服务端读取器（`node:fs` + `node:crypto`）；
  默认根目录由 `import.meta.url` 向上三级推导到 `dashboard/`，不依赖 cwd。

### 2.2 题目 schema

```ts
type SuansuanType = "sum" | "subtract" | "multiply" | "divide" | "compare" | "assume";
type SuansuanSection = "basic" | "divide" | "compare" | "assume";
type SuansuanCohort = 61 | 62;
type SuansuanKeyStatus = "matched" | "missing" | "excluded";
```

每种题型带题干操作数与答案字段：

| 题型 | 题干字段 | 答案字段 | 展示 |
|---|---|---|---|
| `sum` | `operands: [n,n,n,n]` | `answer`、`exact` | 整数 |
| `subtract` | `left`、`right` | `answer`、`exact` | 整数 |
| `multiply` | `base`、`ratePct` | `answer`、`exact` | 1 位小数 |
| `divide` | `numerator`、`denominator` | `answerPct`、`exactPct` | 2 位小数 + `%` |
| `compare` | `left/right: {numerator,denominator}` | `answer: "<" \| ">"` | `<` / `>` |
| `assume` | `current`（B）、`ratePct`（R） | `answerA`、`answerX`、`exactA` | `A=…，X=…` |

### 2.3 ID 与来源页

- ID：`ss-{期}-{套两位}-{题型}-{序号两位}`，例如 `ss-61-01-sum-01`。
- `index`：同题型内序号，1 起；`assignment`：1–14；`cohort`：61/62。
- 作业 N 的 PDF 页 = `2N+1`、`2N+2`，印刷页 = `2N`、`2N+1`。
- 答案 PDF：第 1 页对应练习一/二，第 2 页对应练习三；缺失为 `null`。
- 顺序：期 61→62；套 1→14；分节 basic→divide→compare→assume；
  题型 sum→subtract→multiply→divide→compare→assume；序号升序。

### 2.4 bank index

首页只接收索引（`buildSuansuanBankIndex`）：

- `questionCount`、`responseCount`、`keyedCount`
- `computedOnly`（47 个题 id）、`excluded`（2 个题 id）
- `questionIds`（按题库原顺序）
- `byCohort`、`byType`、`byAssignment`（每套带 `byType`，供「单题型 + 指定作业」算可选题量）

drill 才接收选中的完整题目（整套 47 / 单题型 ≤50 / 重练 ≤50）。

---

## 3. 判分与容差

速算只要求“算出差不多的数”，乘/除用 **±1% 相对容差**；假设分配的 A、X
分别判分（同一绝对容差）；加减与比较仍精确。口径决策见
`docs/adr/0002-suansuan-tolerance.md`。

| 题型 | 输入 | 判定 | 展示 |
|---|---|---|---|
| 求和 / 减法 | 整数 | 精确相等 | 整数 |
| 乘法 | 积（1 位小数） | `\|user − exact\| ≤ max(0.05, 1%·\|exact\|) + 1e-9` | 1 位小数；反馈含允许区间 |
| 除法 | 百分数（2 位小数，如 `154.23`） | `\|user − exactPct\| ≤ max(0.005, 1%·\|exactPct\|) + 1e-9`；不截断 >100% | 2 位小数 + `%` |
| 比较 | `<` / `>` | 精确 | `<` / `>` |
| 假设分配/415 | A、X 整数 | `\|A − exactA\| ≤ max(1, 1%·\|exactA\|) + 1e-9` 且 `\|X − exactX\| ≤ 同一容差`，`exactX = B − exactA`；**不要求 `A+X=B`**；负增长率 X 可为负 | `A=…，X=…`；反馈含 A、X 的允许区间 |

- `max(旧下限, …)` 保证新规则**永不比旧口径更严**：乘/除小数值题仍有
  ±0.05 / ±0.005pp 的保护，假设分配 A、X 的下限都是 ±1。
- 假设分配去掉 `A+X=B` 后，旧规则判对的答案仍判对；新增接受 A、X 各自取整后相加不等于 B。
- 容差只作用于**用户作答**；任务书 §7.2 的答案 PDF 对照容差
  （±0.05 / ±0.005pp / A±1）**保持不变**，不要混用。
- 判分基准是 `exact` / `exactPct` / `exactA`（公式值），不是
  `answer` / `answerPct` / `answerA`（可能来自答案 PDF）；假设分配的 X 用
  `B − exactA`，不用 `answerX`。
- 输入归一化：去空格/千分位逗号、全角数字转半角、全角 `－`/`％` 转半角；
  拒绝空、`NaN`、`Infinity`、指数写法、多个小数点。
- 除法输入的是百分数（`154.23`），不会把 `1.54` 自动解释成 154%。
- 乘法输入的是积（`94.3`），不是增长率。
- 展示与提示 API：`expectedSuansuanAnswerText(question)` 给参考答案；
  `suansuanAnswerTolerance(question)` 给乘/除容差（假设分配返回 A 的容差）；
  `suansuanAssumeTolerance(question)` 给 A、X 的精值与共用容差；
  `suansuanAssumeAllowedRanges(question)` 给 A、X 两段整数区间；
  `suansuanAllowedRange(question)` / `suansuanAllowedRangeText(question)` 给允许区间；
  `SUANSUAN_GRADING_NOTE` 供首页口径上屏；
  `gradeSuansuanAnswer(question, draft)` 返回 `{ parsed, correct, answer, expectedText,
  userText, hint, detail }`；页面直接用 `grade.userText`。
- 历史 attempt 只存 `correct: boolean`，切换口径后**不回算**；首页标注生效日期。

---

## 4. 会话模式与选题

`parseSuansuanConfig(searchParams)` → `{ ok, config } | { ok: false, error }`；
`selectSuansuanSession(index, config)` → `{ ok, ids, droppedUnknown } | { ok: false, error }`。

| 模式 | URL 参数 | 题量 | 说明 |
|---|---|---|---|
| 整套 `assignment` | `cohort=61\|62&assignment=1..14` | 固定 47 | 按库序，不洗牌 |
| 单题型 `type` | `type=<6 类>&cohort=mixed\|61\|62&assignment=1..14`（可选）&`count=1..50` | 默认 10，上限 50 | `mixed` 时不允许指定作业；种子洗牌 |
| 错题重练 `review` | `ids=<逗号分隔，1..50>` | ≤50 | 最近错题优先由首页传入；未知 id 过滤并提示「题库已更新」 |

- `practice=practice|timed`，缺省 `practice`；`seed` 只允许 1–64 位字母/数字/下划线/连字符。
- 种子洗牌：`xmur3` + `mulberry32`，同 seed 同序；整套不洗牌。
- 无效参数由 RSC 渲染错误卡，不开始计时、不写任何记录。
- 开始门显示范围、题量、来源页、判分方式、分节标准；62期十三额外显示缺答案说明。
- **`lastConfig` 只在整套/单题型开始时写**；`review` 不覆盖（下一步「继续上次练习」不会变成错题重练）。

---

## 5. 本机存储

### 5.1 Key 与 schema

`kg:suansuan:v1`，schema v1；与 `kg:tutorial:v1:*`、`kg:shenlun:v1`、
`kg:shenlun-hub:v1:*` 隔离。不写 SQLite，不打开写库路径。

```ts
interface SuansuanStorageV1 {
  schemaVersion: 1;
  attempts: Record<string, SuansuanAttempt[]>; // 每题最多最近 20 条
  sessions: SuansuanSession[];                  // 最多 50 组，最新在前
  wrong: Record<string, SuansuanWrongEntry>;
  lastConfig: SuansuanConfig | null;            // 只由整套/单题型写
  settings: { practiceMode: "practice" | "timed" };
}

interface SuansuanAttempt {
  at: number;
  answer: SuansuanAnswer;      // number / compare / pair
  correct: boolean;
  elapsedMs: number;           // 本题有效用时，暂停不计
  practiceMode: "practice" | "timed";
  sessionId: string;
}

interface SuansuanWrongEntry {
  questionId: string;
  wrongCount: number;
  firstWrongAt: number;
  lastWrongAt: number;
  lastAnswer: SuansuanAnswer;
}
```

- `SuansuanSession` 含 `itemCount / answeredCount / correctCount / skippedCount / activeMs`，
  以及 `perType`、`perSection` 的 `{ count, answered, correct, activeMs }`。
  跳过计入 `skippedCount` 与分节 `count`，不计 `answered/correct`，不写 attempt。
- 每次提交**立即写** attempt；完成时立即写一次 session（同 id 忽略重复）。
- 错题：答错写入/累加 `wrong`；答对移出 `wrong`。跳过不进出错题。
- 容错：坏 JSON / 坏 schema → 空态；坏字段逐条丢弃，不清空其他有效记录；
  未知题 id 保留在存储，统计时计 `unknownWrongCount`，重练时过滤并提示。
- 保存：attempt/session 立即写；settings/lastConfig 500ms 防抖；
  `pagehide`、`visibilitychange(hidden)`、卸载前 flush；同页 `CustomEvent`、
  跨 Tab `storage` 事件同步。
- 写失败：保留内存态、`data-suansuan-save-state="error"`、错误横幅可见、
  提供「复制备份」与「重试保存」；**绝不显示「已保存」**。
- 建议单标签练习：多标签同时作答可能互相覆盖（已列 backlog）。

### 5.2 统计口径

纯函数 `buildSuansuanStats(storage, index, now)`；组件不各算一套。

| 指标 | 定义 | 口径文案 |
|---|---|---|
| 今日已练 | 本地日期内 attempt 数（含重复作答） | 按作答次数 · 本地日切 |
| 累计正确率 | `correct / attempts`；0 显示 `—` | 全部已作答 · n=attempts |
| 待重练 | `wrong` 中最近一次作答为错、且仍在当前题库的题数 | 按最近一次作答 · 当前题库内 |
| 未知错题 | `wrong` 中不在当前题库的题数 | 另有 N 题不在当前题库 |
| 连续天数 | 从今天/昨天回溯，连续有 attempt 的本地日数 | 本机记录 · 从今天/昨天回溯 |
| 单题中位用时 | **只取 `elapsedMs > 0`** 的作答取中位数；暂停/跳过/0ms 不计 | 只取已作答且 >0ms |
| 分题型正确率 | 该题型 `correct / attempts`，显示 n | 按作答次数 |
| 14 天活跃 | 本地日切桶的 attempt 数 | 按作答次数 |

下一步 `stats.nextAction` 三分支（页面只读 `kind/reason/href`，不另写判断）：

1. `wrong` 非空 → `{ kind: "review", ids, href, reason, wrongCount, unknownCount }`；
2. 否则 `lastConfig != null` 且不是 review → `{ kind: "continue", config, href, reason }`；
3. 否则 → `{ kind: "start", type, href, reason }`：n=0 从求和；有数据但无 n≥5 题型也从求和；
   n≥5 时选正确率最低的题型，并在 reason 写出 n 与正确率依据。

不做预测分、不做「掌握度」百分比。

---

## 6. 路由与交互

### 6.1 路由

| 路由 | 类型 | 职责 |
|---|---|---|
| `/suansuan` | RSC + client home | `await io()`；读 bank index；口径条、4 KPI、下一步、三入口、分题型表、14 天活跃、最近 5 组、6 张方法卡；空态 |
| `/suansuan/drill` | RSC + client drill | `await connection()` + `await searchParams`；解析配置、选题；开始门、计时、答题、反馈、暂停、汇总 |

- 两页 `export const instant = false;`；不新增 API route。
- 首页只传索引；drill 才传选中题；题库缺失/损坏只显示空态 + `suansuan:build` 命令，不显示 KPI。
- 导航：`app-shell.tsx` 的 `NAV_ITEMS` 在「教程」后增加「速算练习」`/suansuan`。

### 6.2 drill 状态机

`gate → answering →（practice: feedback）→ … → finished`；暂停是 `paused` 遮罩态。

- **开始门**：显示范围、题量、来源页、判分方式、分节标准；点击「开始」后才计时。
- **计时**：`performance.now()`；暂停冻结并遮住题目；切后台自动暂停（回来保持暂停）。
  `data-suansuan-phase` 的值为 `gate / answering / feedback / paused / finished`。
- **练习模式**：提交后显示「正确 / 再看一遍」+ 参考答案 + 方法提示 + 错因说明；
  Enter 或「下一题」继续。
- **计时模式**：提交后自动下一题，不显示对错；只在汇总显示正确率。
- **跳过**：不计作答、不写 attempt、不进错题；练习模式显示「未作答」与参考答案；
  汇总单列「未作答」。
- **键盘**：Enter 提交/下一题；假设分配 A 输入后 Enter 跳到 X；比较题 `<` / `>`
  或左右方向键直接提交；Esc 暂停/恢复。
- **退出**：确认框；已作答 attempt 保留，未完成组不写 session、不计入整组记录。
- **完成**：立即写一次 session，进入汇总。
- **自动暂停的手工验证**（E2E 不伪造）：开始任意一组 → 切到其他标签页或最小化 Chrome
  → 回到本页，应看到「已暂停」且文案为「页面切到后台，已自动暂停」；计时冻结，
  点「继续」恢复。E2E 只断言手动暂停，因为合成 `visibilitychange` 不能证明真实后台行为。

### 6.3 汇总

- 本组正确率：`correct / answered`，显示 `n=已作答`；未作答单独列。
- 有效用时：总用时、单题中位用时（只取已作答且 >0ms）、分节用时。
- 分节表：分节 / 题量 / 用时 / 错题 / 网页优秀 / 网页及格 / 结果。
- **只按分节对照网页标准**，材料「合计」列未填，不算总评级。
- 网页标准 = 材料标准 + 题量×输入补偿（基础/除法 5s、比较 1s、假设分配 10s）；
  错题阈值不变。表格主数字是网页标准，小字保留材料原值与补偿。
- 结果只有三种：`达到优秀`、`达到及格`、`继续练`；只满足一半时写
  「用时达标、错题超标」或「错题达标、用时超标」。
- 题量与分节题量不一致 → 「题量不匹配 · 不评级」。
- **分节有未作答** → 即使用时/错题达标也按「继续练」展示，并写
  「未作答 N 题，按未完成分节处理」；跳过仍不计错题。
- 错题清单：题目、你的答案、参考答案、来源页、方法提示；未作答单独标「未作答」。
- 按钮：**「重练本组错题/未作答」**（实际集合 = 本组 `status !== "correct"`，
  即答错 + 跳过，最多 50 题，不读全局错题本）、「再练一组」、「返回速算首页」。

### 6.4 分节时间标准

材料原值来自作业 PDF 第 2 页自我测评表；网页作答按题加输入补偿，判级用网页标准。
只按分节，不计算材料未给的合计评级。

```
网页标准 = 材料时间 + 题量 × 每题输入补偿
```

| 分节 | 题量 | 材料优秀 | 材料及格 | 网页优秀 | 网页及格 |
|---|---:|---|---|---|---|
| 基础运算（加、减、乘） | 14 | 6:00 / 错 ≤1 | 7:00 / 错 ≤1 | 7:10 / 错 ≤1 | 8:10 / 错 ≤1 |
| 除法拆分 | 14 | 7:00 / 错 ≤1 | 8:30 / 错 ≤2 | 8:10 / 错 ≤1 | 9:40 / 错 ≤2 |
| 分数大小比较 | 4 | 4:00 / 错 ≤1 | 5:30 / 错 ≤1 | 4:04 / 错 ≤1 | 5:34 / 错 ≤1 |
| 假设分配/415 | 15 | 17:00 / 错 ≤3 | 21:00 / 错 ≤5 | 19:30 / 错 ≤3 | 23:30 / 错 ≤5 |

- 输入补偿：`SUANSUAN_INPUT_OVERHEAD_SECONDS` = 基础/除法 5s、比较 1s、假设分配 10s。
- `SUANSUAN_RUBRIC` 每行同时保留 `material` 与 `web`；`evaluateSuansuanRubric` 用 `web`。
- 计时与练习模式都用网页标准；练习模式的反馈时间不计入有效用时。

### 6.5 手写草稿（M20.5 / M20.6 题上书写）

- 答题区「提交」右侧有「草稿」开关；反馈块旁也有同一开关（看答案后可继续重算）。
  展开后**题干卡片本身**变成书写面：工具条出现在卡片上方，题干框增高到
  `min-h-72 sm:min-h-80`，透明书写层覆盖整张题干卡片；题目与笔迹同屏，不再把题干滚出视口。
- 工具：画笔 / 橡皮（16px 半径整笔删除）/ 手形（让手指滚页）；撤销 / 重做 / 清空；
  「收起」。所有按钮 ≥44px、有 `aria-label`，开关带 `aria-expanded` / `aria-controls`。
- 输入：触控笔、鼠标、手指都直接可画；笔压走 EMA 平滑，鼠标/手指用速度模拟压感。
  不复用教程的 `kg:annotation:pen-seen` 笔模式，否则手机手指会被静默忽略。
- **只在本组内存**：换题 / 重新开始清空；暂停时 drill 提升状态保留，恢复后笔迹还在；
  刷新丢失（与「未完成组不跨刷新续做」一致）。不写 localStorage，不动 `kg:suansuan:v1`。
- 计时不暂停：书写属于解题过程，继续计入有效用时。
- 键盘：`Cmd/Ctrl+Z` 撤销、`Shift+Cmd/Ctrl+Z` 重做（焦点在输入框时不拦截，保留文本撤销）；
  Enter / Esc / 比较题 `<` `>` 仍走 drill 原逻辑。
- 渲染复用 `lib/annotation/ink.ts` + `history.ts` 的纯函数；渲染颜色用主题 `--accent`，
  深色为青绿、浅色为深青绿，不另存颜色 token。
- 展开时只做 `scrollIntoView({ block: "nearest" })`，把题干框带回视口，不跳页。
- a11y：题干框仍是 `role="img"`，工具条与书写层是它的兄弟节点（不把按钮塞进 img role）；
  题面 SVG 有 `aria-label/title`，指针层 `aria-hidden`；功能为手写补充，
  键盘用户仍可完全作答。

---

## 7. 方法速查

- 6 类题型各一张 `<details>`：何时用、3–5 条要点、一个微例子（显式标「示例」）、来源。
- 内容从讲义/HTML 改写，不整段复制；未核实的「21/12 分段法」「错位叠加法」
  只写方法名，不编步骤。
- 来源标注「四海速算讲义 61/62期；资料分析速算技巧笔记.html（个人学习整理）」。
- HTML 里的 3 道真题不入题库，列 backlog。

---

## 8. 断言与验收

### 8.1 SS 断言（14 条）

| id | 名称 | 断言 |
|---|---|---|
| SS-01 | 题库产物与 manifest | schema、`bankHash`、32 份源文件 SHA-256；缺失时 skipped + 构建命令 |
| SS-02 | 题量与结构基线 | 1,316/1,736；28 套 × 47/62；61/62 各 658/868 |
| SS-03 | 题型分布与编号 | 每套 2/4/8/14/4/15；id 唯一；期/套/序一致 |
| SS-04 | 计算答案自洽 | 求和/减法/乘法/除法/比较/假设分配公式自洽；A+X=B；分母非 0 |
| SS-05 | 答案 PDF 对照 | `matched + excluded = 1,269`；`missing = 47`；`unexplained = 0`；排除项有 reason |
| SS-06 | 62期十三缺答案标记 | 恰好 47 题 `missing` + `computed`；`answerPdfPage=null` |
| SS-07 | 判分与容差 | 精确/±1%/下限保护/>100%/负增长率/A±1/X±1/全角/千分位 |
| SS-08 | 会话选择 | 整套 47；单题型 1–50；review 过滤未知；种子确定；坏参数 |
| SS-09 | 本机存储 schema | 空/坏 JSON/坏 schema 回退；attempt 20；session 50；错题进出；不可变 |
| SS-10 | 统计口径 | 今日；正确率 n；中位有效用时；连续天数；14 天桶；下一步分支 |
| SS-11 | 路由/导航/空态 | 路由文件、nav 项、drill 读 searchParams、空态含 `suansuan:build` |
| SS-12 | 方法卡覆盖 | 6 类齐全；每类 ≥3 要点 + 例子 + 来源；错题提示覆盖 6 类 |
| SS-13 | 题目内手写草稿 | 题干卡片内书写层；6 题型接入；开关/暂停保留/换题清空；不写本机存储；不新增绘图依赖 |
| SS-14 | 分节评级（网页补偿） | material 保留 PDF 原值；web = material + 题量×补偿；基础 430s 优秀、490s 及格、491s 继续练 |

### 8.2 命令

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"

# 题库（首次或换源）
npm run suansuan:build -- --source "/Users/faust/Downloads/考公资料/速算练习"

npm run typecheck
npm test
npm run build
npm run verify -- --only=SS      # 13/13
npm run verify                   # 304/304

# 3108 已启动时
npm run e2e:suansuan -- --base=http://127.0.0.1:3108 --out=docs/evidence/m20/e2e.json
npm run a11y -- --base=http://127.0.0.1:3108 --only=suansuan
npm run a11y -- --base=http://127.0.0.1:3108 --only=suansuan-drill
npm run check:tutorial-responsive -- --base=http://127.0.0.1:3108 --path /suansuan --viewports 390,768,1440
npm run check:tutorial-responsive -- --base=http://127.0.0.1:3108 \
  --path "/suansuan/drill?mode=type&type=sum&count=3&practice=practice&seed=final" \
  --viewports 390,768,1440
npm run screenshots -- --base=http://127.0.0.1:3108 \
  --only=suansuan,suansuan-drill --out=docs/evidence/m20/screenshots

# M20.5 手写草稿证据（输出到 m20-5）
npm run e2e:suansuan -- --base=http://127.0.0.1:3108 --out=docs/evidence/m20-5/e2e.json
npm run a11y -- --base=http://127.0.0.1:3108 --only=suansuan-drill \
  --out=docs/evidence/m20-5/a11y-drill.json
npm run check:tutorial-responsive -- --base=http://127.0.0.1:3108 \
  --path "/suansuan/drill?mode=type&type=sum&count=3&practice=practice&seed=scratch" \
  --viewports 390,768,1440 --out=docs/evidence/m20-5/responsive-drill.json
```

### 8.3 E2E 覆盖（246/246）

`scripts/e2e-suansuan.ts`（Node 24 全局 WebSocket + Chrome CDP + 临时 profile，不引依赖）：

1. `/overview` 点侧栏「速算练习」→ `/suansuan`；1,316/1,736、1,269、47、2 excluded、
   4 KPI、下一步、6 张方法卡。
2. `type=sum&count=3&seed=final`：首题与 `selectSuansuanSession` 一致；正确/再看一遍/
   跳过；汇总 1/2、未作答、不评级。
3. 比较题键盘 `<` / `>`（记录实际符号）；假设分配 A→Enter→X，A、X 分别在容差内判对（不要求 A+X=B），超出判错。
4. 计时模式提交后不显示对错；手动暂停→遮题→继续；汇总才显示正确率。
5. 汇总分节用时、未完成分节「继续练 + 未作答 1 题」、错题清单；
   重练带实际 `ids`（答错 + 跳过），review 不覆盖 `lastConfig`。
6. 刷新首页：4 个 KPI 与 `buildSuansuanStats(localStorage)` 一致；
   attempt 总数 = 各组 answered 之和；perType/perSection 自洽；lastConfig 只由单题型写。
7. localStorage `setItem` 抛错：`saveState=error`、错误可见、复制备份、不显示「已保存」，
   恢复后重试落盘。
8. 62期十三开始门：「答案 PDF 缺失，47 题答案由公式计算」。
9. 网络：0 外部请求、0 非 GET、0 API 请求；0 console error；结束清 localStorage 与 profile。
10. **手写草稿（M20.5）**：默认收起；展开/收起；画笔落笔、撤销/重做、
    `Cmd+Z` / `Shift+Cmd+Z`、清空；暂停→恢复笔迹保留；换题清空；
    画笔/橡皮/手形切换；书写层 `touch-action: none`；
    390/768/1440 展开态无横向溢出；落 `scratch-open.png` 截图。

E2E 用 `readSuansuanBank()` + `parseSuansuanConfig()` + `selectSuansuanSession()`
计算每组 expected 题，不硬编码题目或答案。

---

## 9. 已知限制

- **只在本机**：无认证，仅监听 `127.0.0.1`；记录只在本机浏览器。
- **建议单标签**：多标签同时练习可能互相覆盖 localStorage；未做合并。
- **未完成组不跨刷新续做**：暂停只在页内有效；已作答 attempt 保留，但刷新后要重新开始一组；
  未完成组不写 session。
- **不做导出/导入**（JSON 复制备份只用于排障）、不做 Word/PDF 导出、不做跨设备同步。
- **不接 AI**：无自动批改、解析、评分预测。
- **题库只有 61/62 期**；不做资料分析整题练习；HTML 里 3 道真题未纳入。
- **不做完整 7 章方法教程**：只有 6 张方法速查卡 + 错题提示。
- **答案口径**：有答案 PDF 的题以答案 PDF 为对照、公式值判分；2 条 excluded 与
  47 条 missing 已在题库/界面/文档标注。
- **自动暂停**：E2E 只验手动暂停；真实切后台行为需按 §6.2 手工验证。
- **草稿不持久化**：只在本组内存；换题/刷新丢失，不做跨题保留或草稿导出。
- **版权**：源与生成物只在本机 `content/`（gitignored）；方法卡改写；不对外分发。
