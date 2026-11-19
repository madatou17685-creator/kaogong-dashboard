# 申论学习模块（M18 / M19）

> 日期：2026-11-02 ｜ 范围：M18.0–M18.4、M19.1–M19.8 ｜ 状态：单卷训练闭环 + 学习中心完成
> 路由：`/tutorials/shenlun`、`/tutorials/shenlun/[pageId]`、`/tutorials/shenlun-hub`
> 内容：本机 `dashboard/content/shenlun/`（gitignored，不提交、不分发）

## 0. M24 更新（2026-11-06）

- 单题页 `hub-answer-workspace`：≥1280 同屏材料；<1280 / 专注模式收进抽屉；移动端 sticky「材料 / 上一题 / 下一题」。
- 写作期不显示 rubric 证据与 answerNote；提交后才恢复；复盘首屏「我的答案」，要点行不重复全文。
- 整卷会话 `kg:shenlun-paper:v1`：开始 / 继续 / 完成 / 计时；覆盖只算会话开始后、当前 questionHash/rubricVersion 的 attempt。
- 单题 h1 改为题干，考试信息放副标题；paper `<title>` 用试卷名，不用 paperId。
- 2026 参考答案使用显示映射（不改源数据与 hash）；单题页 `referenceYear/answerOrigin` 只在题库单题页传入。
- 1024 方法论目录收进抽屉只作用于 `shenlun-fangfa`，其他教程仍显示目录；方法论正文 720px。

## 1. 一句话

一套真实的 2025 江苏省考申论 A 卷，完成**材料阅读 → 独立初稿 → 多参考答案与材料证据对照 → 人工逐项复盘 → 针对薄弱点改写 / 空白闭卷重做 → 相邻稿比较**的闭环；作答只存本机浏览器，不接 AI、不计算正确率、不写数据库。

M19 把真题卷从 13 页重组为 **21 页**，并新增 `/tutorials/shenlun-hub` 聚合页与首页合并卡。M19.2 的三段结构为：

- **方法导入页 `m2-pN`**：从方法论教程只读投影 2–3 个块，先看方法再作答；
- **作答页 `c2-pN`**：保留原题干、要求、参考答案、rubric 与 `questionHash`；
- **复盘指引页 `r2-pN`**：回本题自评、回方法页对照、去 slm-16 记录错因。

旧 13 页 id（`c0-p0` / `c1-p1..7` / `c2-p1..4` / `c3-p0`）全部继续可访问；`questionHash`、`rubricVersion` 与旧 attempt 数据不变。M19 的 hub 是聚合页，不注册为第 9 个教程；首页显示 7 张卡，底层仍是 8 个教程。

M18.4 的训练口径：

- **独立写与看反馈分开**：初稿、改写、闭卷重做都有自己的书写状态；书写时收起参考答案与复盘。
- **待自评 ≠ 待改进**：未评点单独计数；`partial / missed / 待改进` 才是待改进。
- **大作文不再只看内容点**：审题立意、标题开头、结构与分论点、材料使用与论证、语言与卷面各有独立人工维度。
- **当前版本才进入完成统计**：`questionHash` 或 `rubricVersion` 不匹配的旧稿保留为历史，不混入当前进度。

## 2. 内容来源与审计

| 项 | 值 |
|---|---|
| paperId | `jiangsu-a-2025` |
| 试卷 | 2025 年江苏省公考《申论》题（A、乡镇选调卷） |
| 来源 | 粉笔题库回忆版整理（用户提供） |
| sourceKind | `recollection` |
| 权利 | `rightsConfirmed: true`；仅本机个人学习，不公开、不分发、不商用 |
| 材料 M | 7（资料 1–7） |
| 自然段 | 46 |
| 题目 Q | 4 |
| 参考答案 R | 11（Q1–Q3 各 3，Q4 2） |
| 内容点 | 18 |
| 大作文篇章维度 | 5（Q4；审题立意 / 标题开头 / 结构 / 论证 / 语言卷面） |
| 材料证据 | 33 条 |
| 内容页 P = M+Q+2 | 13 |
| 构建总页 | 21（+4 方法导入 +4 复盘指引） |
| 缺口 | 0 |

- Q4 使用 `reviewMode: "essay"`；内容点保留为参考立意线索，篇章维度单独人工判断，
  不折合计分，也不把某一版范文的结构当作唯一正确答案。

- 11 份答案全部 `reviewed: true`，全部粉笔系同源：`referenceGroup: "fenbi"`、
  `independence: "same-source"`；页面统一标「粉笔系同源 · 同源组 1」，
  **不声称独立机构共识**，只称「参考答案」。
- 4 份源文件 sha256 记录在 `content/shenlun/source.json`；`SLN-01` 每次校验。
- 17 页带格用户卷只作 source 副本，不作内容源。

## 3. 内容模型与页面投影

唯一事实来源：`packages/tutorial/src/shenlun-bank/source/paper.json`。构建器
`packages/tutorial/src/shenlun-build.ts` 做 unknown 校验、ID/引用/证据校验、
`questionHash` 与页面投影；`scripts/build-shenlun.ts` 只负责 IO。

三种内容 RawBlock + 两种辅助页块：

| 块 | 页面 | 内容 |
|---|---|---|
| `shenlun-material` | `c1-p1` … `c1-p7` | 一份材料全文 + 稳定 `paragraphId` 锚点 |
| `shenlun-practice` | `c2-p1` … `c2-p4` | 题干、要求、关联材料快照、全卷 `materialIndex`、参考答案、rubric、`questionHash` |
| `shenlun-review` | `c3-p0` | 全卷只读元数据（题目、rubricVersion、评分点、答案数） |
| `shenlun-method-bridge` | `m2-p1` … `m2-p4` | 题型、对应方法论页、3 个只读源块、作答页入口 |
| `shenlun-review-guide` | `r2-p1` … `r2-p4` | 回本题、回对应方法页、去 slm-16 记录错因 |

`c0-p0` 是试卷导览。内容页固定 `P = M + Q + 2 = 13`；构建总页再加每题 2 个辅助页，共 **21 页**：

```text
c0-p0
→ c1-p1 … c1-p7
→ [m2-p1 → c2-p1 → r2-p1] ×4
→ c3-p0
```

`m2-p*` / `r2-p*` 不计题、不改变作答/复盘分母；只有 `c2-pN` 进入 `buildShenlunStats` 的题目统计。

**跨材料证据**：Q4 的 `materialIds` 是资料 7，但评分点 4 的证据取自资料 6。
`materialIndex` 是不带正文的「materialId → 材料页」索引，证据链接按它跳到
`/tutorials/shenlun/c1-p6#shenlun-paragraph-m6-p3`，不会错改成资料 7，也不会丢证据。
`SLN-05` 校验 `materialIndex` 覆盖全部材料且证据材料都在索引内。

**跨页合并段落**：资料 1 的 10 个自然段在 `paper.json` 中按语义合并，页面逐段渲染
`id="shenlun-paragraph-{paragraphId}"`；E2E 校验 10/10 锚点存在且文本与源一致。

## 4. 方格引擎移植

- 上游：<https://github.com/Murphy3569/shenlun-answer-sheet>
- 固定 commit：`08c3a63ebfb0506a22c96b972d84496bf49b855a`（MIT）
- 目录：`packages/tutorial/src/shenlun-layout/`
- 只移植：`types / punctuationRules / numberRules / lineBreakRules / cellAllocator /
  tokenizer / profile / layoutEngine / index` + `testUtils` + 5 个 `node:test` 用例
  + 上游 `LICENSE` + 本地 `README.md`。
- 不移植：`caret.ts`（原生 textarea，不做 caret → cell 映射）、React 应用、
  PDF/DOCX、字体、Vitest、mock。
- 本地改动只有两类：相对 import 补 `.ts`；为满足本仓库 `noUncheckedIndexedAccess`
  补非空断言（循环边界已保证下标有效）。逐文件清单见该目录 `README.md`。
- 测试：`node --test packages/tutorial/src/shenlun-layout/*.test.ts`，**132/132**；
  覆盖数字两两成组、标点避头尾/挤占/压缩、换行、容量与溢出、分页、
  配置开关、回归与固定种子不变量。
- 页面常驻说明：「方格用于篇幅练习；规则包含常见书写约定，不代表当年官方答题纸或阅卷计字标准。」

## 5. 本机存储

key：`kg:shenlun:v1`（与旧教程 `kg:tutorial:v1:*` 完全隔离）。

M19 新增的错题勾选与计划 key 不在本文件：`kg:shenlun-hub:v1:errors` / `kg:shenlun-hub:v1:plan`，
详见 `docs/shenlun-hub.md`；两边不互相覆盖。

```ts
interface ShenlunProgressV1 {
  schemaVersion: 1;
  drafts: Record<
    string,
    {
      text: string;
      updatedAt: number;
      startedAt?: number | null;
      mode?: "initial" | "revision" | "retest";
      targetPointIds?: string[];
      basedOnAttemptId?: string | null;
    }
  >;
  attempts: Record<
    string,
    Array<{
      /* 原有不可变快照字段保持不变 */
      mode?: "initial" | "revision" | "retest";
      targetPointIds?: string[];
      basedOnAttemptId?: string | null;
      reviews?: Record<
        string,
        {
          status: "covered" | "partial" | "missed";
          cause: ShenlunErrorCause | null;
          note: string;
          /** SLE-1：自评绑定的本稿原句；缺省 = 未绑定，旧记录不补造 */
          userQuote?: string;
          updatedAt: number;
        }
      >;
      essayReviews?: Record<
        string,
        {
          rating: "needs-work" | "adequate" | "strong";
          cause: ShenlunErrorCause | null;
          note: string;
          updatedAt: number;
        }
      >;
    }>
  >; // 最多 20 份/题
}
```

`questionKey = "${paperId}/${questionId}"`。新增字段均为向后兼容的可选字段；
旧 attempt / 草稿缺少 `mode` 时显示「旧记录（模式未标）」，不补造改写或重做历史。

**原句证据（SLE-1）**：`reviews[pointId].userQuote` 记录「本稿哪句话覆盖了这个点」。

- 只从本稿答案的句子列表里点选，不提供自由输入；存储值就是答案原文切片。
- 校验口径：NFKC 全半角归一 + 去空白后逐字 `includes`；**不删标点、不做同义改写**。
- 可选字段：缺省/空白视为「未绑定」，旧记录不补造空串。
- **不参与覆盖口径**：`covered` / `partial` / `weak` / 待改进 KPI 一个都不改；
  未绑定的 covered/partial 只在自评行与复盘汇总里标「未验证」。
- `status` 切到 `missed` 时清空 `userQuote`（未覆盖时不保留原句，避免二稿对比误读）。
- 原句校验失败（`invalid`）只提示重绑，不静默丢弃、不自动改写。

**二稿摘要（SLE-2）**：`compareShenlunAttempts` 在原有逐点状态之外返回 `summary`。

- 档位只用于判方向：`covered=3 / partial=2 / missed=1 / null=0`。
- `newly-reviewed` = 前稿未评、后稿评了（首次判断，**不算退步**）；
  `unreviewed` = 后稿未评（含两稿都未评），同样不计退步。
- `improved` / `regressed` / `kept` 只在两稿都评过时成立。
- 摘要不换算分数、不计算提分；`hash` 或 `rubricVersion` 不同时 `comparable=false`、
  `points` 与 `summary` 全空，只保留历史快照。

- 草稿 500ms 防抖写入；`pagehide` / `visibilitychange(hidden)` / 组件卸载前 flush。
- 提交后追加**不可变 attempt** 并清草稿；重做新增 attempt，不覆盖旧稿。
- 旧 attempt 保存 `questionHash + rubricVersion + answerText + reviews`；
  内容更新后不用新规则重写历史。
- 解析坏 JSON / 坏字段时逐题回退，不清空其他有效记录。
- 内容更新导致 `questionKey` 不在当前卷时，attempt **保留**并在全卷复盘页与首页
  显式提示（orphan），不删除、不并入当前卷统计。
- 写失败（配额/隐私模式）时保留编辑器文本、显示可见错误、提供「复制答案」，
  绝不显示「已保存」。

实现：

- `apps/web/src/lib/shenlun-learning.ts`：解析、不可变更新、统计、二稿比较、orphan；
- `apps/web/src/components/tutorial/use-shenlun-progress.ts`：读写、500ms 防抖、
  三态保存状态、flush、只读快照；
- 组件不重写统计或存储口径。

## 6. 指标口径

| 指标 | 口径 |
|---|---|
| 已作答 | 当前卷**当前版本**至少 1 次 attempt 的不同题数，分母 Q；历史版本不计入 |
| 已完成复盘 | 当前版本最新 attempt 中，全部内容点与篇章维度都有状态的题数 |
| 待自评 | 当前版本最新 attempt 尚未评点的内容点 + 篇章维度数量；不混入待改进 |
| 待改进 | 当前版本最新 attempt 中 `partial + missed` 内容点 + `needs-work` 篇章维度；不累加历次 |
| 人工判断覆盖 | `covered 或 adequate/strong / 已评条目`；没有已评条目显示「—」，不叫正确率 |
| 作答用时 | 本稿从本次开始书写到提交的墙钟时间，含页面停留；不冒充纯书写或思考时间 |
| 正文字符数 | 布局引擎 `countLogicalChars`（不含换行） |
| 已用格数 | 当前 profile 的视觉格数，不声称官方阅卷计字 |
| 参考答案数 | 原始份数；同源组数另列，不称独立机构数 |

「未验证」（SLE-1）= 选了 `covered` / `partial` 但没绑定有效原句的条目数。它只出现在
自评行、复盘汇总与二稿对比，**不是仪表盘 KPI**，也不改上表任何一行的分子分母。

**禁止出现**：申论正确率、最近答对、AI 分、预测分、与行测预测分合成总分。
申论的 `partial / missed / needs-work` 不进入 `/tutorials/review` 的选择题 `correct=false` 口径。

## 7. 交互流程

1. 作答页展示题干、要求、关联材料入口、字数与原卷分值；书写阶段**不展示**参考答案与复盘。
2. 原生 `textarea`：IME composition 不拦截、不改写；方格只是预览。草稿记录本稿 `startedAt`、`mode`、目标条目和基于哪一稿。
3. 实时统计正文字符数、已用格数、本稿计时；字数提醒严格读 `paper.json`：
   - Q1「不超过 250 字」：超出只提醒，不截断；
   - Q2/Q3/Q4「300/350/1000 字左右」：只给建议区间，不是硬上限。
4. 空答案禁用提交；非空提交生成不可变 attempt，切到「对照与自评」阶段，才展开参考答案与复盘。
5. 参考答案逐份切换 / 并排比较，显示真实来源与 n；同源组不构成独立共识。
6. 每个内容点先显示自己的作答、材料证据与参考表达，再选择 `covered / partial / missed`；大作文另按 5 个篇章维度选择 `待改进 / 基本达成 / 表现较好`，都可填错因与下一步具体改法。
7. 完成复盘后可选：
   - **针对性改写**：带入原稿，列出 partial/missed/待改进条目，收起反馈后书写；
   - **空白闭卷重做**：空白新稿、独立计时，提交后才重新展开反馈；
   - 两者都生成新 attempt 并标注模式，不混称「二稿」。
8. 相邻两稿只有 `questionHash` 与 `rubricVersion` 都相同才比较内容点状态；版本不匹配只保留历史快照。全卷复盘只聚合每题当前版本最新 attempt，不计算正确率。
9. 全文搜索排除申论的 `answerText / references / rubric / essayCriteria / materialEvidence` 和全卷复盘块，提交前不会从搜索旁路返回答案；材料与题干仍可搜索。此限制面向正常学习 UI，不是防作弊安全边界。
10. 材料页接受站内 `returnTo` 参数，提供「返回本题」；作答页可展开关联材料全文并跳证据段落。

## 8. 构建与验收

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"

npm run tutorial:build:shenlun
npm run tutorial:verify -- --tutorial all   # 8 个底层教程各 17/17
npm run verify -- --only=SLN                # 18/18，无 skip
npm run verify                              # 291/291
npm test                                    # 414/414（含方格 132）
npm run typecheck
npm run build

npm run e2e:shenlun -- --base=http://127.0.0.1:3110 --out=docs/evidence/m19/e2e.json
npm run check:tutorial-responsive -- --tutorial shenlun --pages all \
  --viewports 390,768,1440 --out docs/evidence/m19/responsive-shenlun.json
npm run a11y -- --base=http://127.0.0.1:3110 --out=docs/evidence/m19/a11y.json
```

当前实测（2026-11-02，M19.7 / M19.8 后）：

- `SLN 18/18`（SLN-01～12 旧断言 + SLN-13～18 新页结构；无 skip）
- 8 个底层教程各 17/17；全量 `verify 291/291`（SLH 5 + SLM 23 + SLN 18）
- `npm test 414/414`；typecheck / build 通过
- E2E **162/162 断言 / 22/22 步**（含搜索防泄露、改写模式、闭卷计时、Q4 五个篇章维度、旧版本隔离）
- 响应式 **21 页 × 3 档 = 63/63**；方法论 17 页 × 3 档 = 51/51；hub 3/3
- 截图 **240/240**（80 路由 × 3 档，含 hub、slm-10/16/17、m2-p1、r2-p1）
- a11y **100 页 / 0 对比度失败 / 0 缺 alt / 0 缺 caption+scope / 0 重复 id / 0 无名控件**（minNormal 4.55）
- 运行时边界：E2E 记录 **0 外部请求 / 0 模型请求 / 0 非 GET 请求**；同源搜索 GET 为学习者主动行为

SLN-13～18 分别锁 21 页页序、新页/旧页可加载、`questionHash` 重算、`m2-p*` 方法导入块与题型映射、`r2-p*` 复盘指引块。SLN-03 / SLN-10 的 21 页与命名空间调整仍是 M19.2 的授权例外，未再扩大。

## 9. 已知限制

- 只有一套卷（2025 江苏 A），不做多试卷、多年度题库；因此也不做跨卷能力画像或自动选题。
- 参考答案全部同源（粉笔系），不能当独立机构共识或官方标准答案。
- 人工复盘没有 Gold/校准/holdout，不产生任何分数或预测；大作文维度也只是自检框架，不是阅卷分值。
- 没有遗忘调度、到期队列或自动“今日复习”；闭卷重做由学习者主动发起，记录间隔天数不等于掌握度。
- 方格是常见书写约定，不是官方答题纸；不提供 PDF/DOCX 导出或格内直接编辑。
- 只存本机浏览器：换浏览器/清站点数据即丢失；无跨设备同步、无多 Tab 冲突解决。教程首页“导出进度 JSON”已包含申论草稿、attempt、自评与备注，文件含私人作答，需自行保管。
- 每题最多 20 次 attempt 是存储上限，不是学习指标；达到上限保留最新 20 份。
- 内容缺失时 `SLN-01～11` 与 `SLN-13～18` 统一 skip（不是 pass），`SLN-12` 与 Node 测试仍运行；正式验收不允许 skip。
- 方法导入页 `m2-p*` 的只读投影会进入申论搜索索引，与方法论教程可能出现重复结果；当前未加搜索排除，见 `docs/backlog.md`。

## 10. 故障排查

| 现象 | 原因 / 处理 |
|---|---|
| `tutorial:build:shenlun` exit 1 且提示缺 `paper.json` | 本机内容未就位；按 `content/shenlun/README.md` 整理，不生成示例卷 |
| 页面显示「教程内容尚未导入」 | 未构建或 `outline.json` 缺失；运行 `npm run tutorial:build:shenlun` |
| 证据链接跳不到段落 | 检查 `materialIndex` 是否覆盖该材料；`SLN-05` 会直接失败 |
| 保存状态一直「保存失败」 | 浏览器存储被禁用/配额满；用「复制答案」备份，清理站点数据后重试 |
| 旧作答不显示在统计里 | 可能是 orphan（内容更新后 questionKey 不在当前卷）；全卷复盘页会列出 |
| 相邻稿显示「版本不同」 | `questionHash` 或 `rubricVersion` 变了；只保留历史快照，属预期行为 |
| 页面数字与预期不符 | 先跑 `npm run verify -- --only=SLN`；不改断言，先诊断内容或解析 |

## 11. M22：题库与 21 页卷的关系

M22 没有重写 2025 卷，而是在同一份内容源上并行两条视图：

| 视图 | 路由 | 内容 | 用途 |
|---|---|---|---|
| 旧 21 页卷 | `/tutorials/shenlun/*` | `source/paper.json` 的 21 页投影（1 导览 + 7 材料 + 4×3 + 1 复盘） | 方法导入、逐页材料、作答、复盘指引 |
| 题库单题 | `/shenlun/q/jiangsu-a-2025/qN` | 同一 `ShenlunQuestion` + 单题材料快照 + `answerNote` | 一站式作答、材料同屏 |
| 题库整卷 | `/shenlun/papers/jiangsu-a-2025` | 卷级材料池 + 题序 | 整卷顺序练习 |

- 两边的 `questionKey` 都是 `jiangsu-a-2025/qN`，`questionHash` 逐题相同；
  旧 attempt 在新单题页继续可见，A1 决策未改 `answerText` / `references` / `rubricVersion`。
- 2025 卷的 `source/paper.json` 是唯一内容源；SLN 18 条夹具、
  21 页构建、e2e、screenshots 与题库构建均读它，不再保留 `content/` 副本。
- 题库另外收录 2017–2026 其余 24 题，共 28 题 / 10 卷；21 页卷仍只覆盖 2025 一卷。
- 新入口 `/shenlun` 与 `/shenlun/bank`、`/shenlun/papers`、`/shenlun/method`；
  旧 `/tutorials/shenlun` 与 `/tutorials/shenlun-hub` 继续可访问，不加重定向。
- 口径：题库要点标「参考要点（据参考答案拆条，非官方评分标准）」；21 页卷的
  `rubricPoint` 与题库 `pointId` 同名但用途不同（前者页面自评，后者题库自评）。
- 已知限制：21 页卷的 Q4 `materialIds` 仍只含 `m7`（保 hash），题库作文页用卷级
  材料池展示全卷；旧 `/tutorials/shenlun-fangfa` 的工具栏链接已按 registry 指向
  `/shenlun/method`。

## 12. M26：大作文专项与写作前提纲

M26 在不改 `kg:shenlun:v1` attempt 契约的前提下，新增三个并列入口：

| 入口 | 路由 | 作用 | 存储 |
|---|---|---|---|
| 大作文专项 | `/shenlun/essay` | 6 道江苏 A Q4 提纲训练 + 3 道跨省例题 | `kg:shenlun-essay-outline:v1` |
| 模板工坊 | `/shenlun/template` | 4 个骨架 × 3 种文体；槽位 + 规则检查 | `kg:shenlun-template:v1` |
| 句库 | `/shenlun/sentences` | 72 条句式 / 短句，搜索与筛选 | 无 |
| 写作前提纲 | `/shenlun/q/[paperId]/q4` | 写作阶段先列标题 / 总论点 / 3 分论点 | 同上，按 questionKey 共享 |

- 提纲不是 attempt：不写 `kg:shenlun:v1`、不生成 attempt、不计入作答字数。
- 5 个字段（主题类型 + 标题 + 总论点 + 3 分论点）全非空才算「已填」；
  只表示填完，不表示正确，不折算分数。
- 「成文」仍由题库 `attempts > 0` 计；「复盘」仍由 5 个篇章维度全评完计；
  三个数字不合成能力分。
- 参考提纲从题库袁东版范文提炼，每条分论点带原文锚点；SLE-02 构建时校验，
  找不到就失败，不能手写「看起来对」的提纲。
- 跨省例题单独标注「非江苏 A」，不进入江苏 A 题库统计。
- 已知限制：提纲只在写作阶段显示；不跨设备同步；句库未做收藏 / 分页。

## 13. M27：模板工坊

M27 在 `/shenlun/template` 增加一层「骨架 + 槽位 + 规则」，不改变任何 attempt 契约：

- 4 个内置骨架：单主题 / 双主题 AB / 双主题 ABC / 多主题；每个支持议论文 / 策论文 / 政论文。
- 7 个槽位：标题、总论点、3 个分论点、开头（可选）、结尾（可选）；前 5 个必填。
- 规则检查：关键词覆盖、分论点重复、包装混用、材料依据；只提示，不评分。
- 「套到本题提纲」只写 `kg:shenlun-essay-outline:v1`；已有内容先二次确认。
- 我的模板存 `kg:shenlun-template:v1`；套用 3 次后提示「该脱模板了」，不强制。
- 模板草稿按 `templateId::questionKey` 自动保存；我的模板需要手动命名保存。
- 模板不是整篇范文；方法页讲「为什么」，模板页练「怎么填」，作答页写「全文」。

已知限制：固定 4 个骨架，不支持自定义骨架；没有模板版本历史；不跨设备同步；
规则检查是字符级启发式，不能判断论证是否成立。

## 14. M28：给定资料文字批注

M28 在不改 `kg:shenlun:v1` 与题库内容的前提下，给「给定资料」加一层文字批注：

- 只作用于段落文本：选中同一段内的文字 → 青绿/黄/红三色高亮，或写备注；
- 批注按 `questionKey` 隔离：Q1 标的句子不会出现在 Q2；
- 作答页 `/shenlun/q/...` 与方法论「真题带做」页共用渲染层与 `kg:shenlun-annotation:v1`；
- 材料栏顶部显示「本题批注 n」；列表可定位、编辑、删除；失效批注标「原文已更新」；
- 备注需显式保存；删除需二次确认；有备注的高亮带小圆点；
- 批注不是 attempt，不计入 KPI、正确率、掌握度、预测分或整卷会话覆盖；
- offset 为段落 `text` 的 UTF-16 下标，另存 quote 以便原文变化后按唯一位置恢复；
- 同一段允许多条批注重叠，渲染时切成互不重叠 segment，原文不丢字。

已知限制：只存本机；不支持跨段落、题干/答案、手写画布；不跨设备同步；
不进入现有「导出进度 JSON」。详细规则与验证命令见 `docs/shenlun-annotations.md`。

## 15. M29：大作文方法训练

M29 在 M26/M27 的内容之上加一层「题目驱动的四段训练」，不改题库与 attempt 契约：

- 入口 `/shenlun/essay/train`，可带 `?question=<questionKey>`；只覆盖 6 道江苏 A Q4。
- 四段：真题拆题站（判主题类型 → 圈材料/主题/限定/任务 → 定骨架 → 总结）/ 句库 / 填模板 / 上手写。
- 训练写作只写 `kg:shenlun-essay-train:v1`；不写 `kg:shenlun:v1`、不生成 attempt、不进正确率/预测分。
- 写作门禁：第 3 步通过 + 提纲 5 个字段填完；不满足只显示「去拆题 / 去填模板」。
- 对照为本地文字比对（断句/片段/最长连续匹配/覆盖率），只给建议自评，不是评分。
- 填模板复用 `kg:shenlun-template:v1` 与 `kg:shenlun-essay-outline:v1`，与完整工坊/大作文页互通。
- 跨省例题仍只在 `/shenlun/essay` 阅读，不进入训练统计。

已知限制：只有 6 道江苏 A；参考提纲与开头/结尾骨架是人工提炼；不做语义判断；
不跨设备同步；无模板版本历史。详细规则见 `docs/shenlun-essay-train.md`。

## 16. M30–M32：江苏 / 浙江双省模块

> 日期：2026-11-12 ｜ 状态：首期双省视图完成
> 任务书：`docs/shenlun-zhejiang-plan.md`
> 说明：第 1–15 节保留 M18–M29 的历史口径（2025 江苏单卷 + 江苏题库）；
> 本节只描述 M30–M32 之后**实际存在**的双省行为，不改写历史教程。

### 16.1 路由与功能

| 路由 | 功能 | 省份来源 |
|---|---|---|
| `/shenlun` | 学习中心：当前省 KPI、题型卡、当前整卷、下一步、错题本、方法论、考情卡（浙江） | `?province=`，缺省江苏 |
| `/shenlun/bank` | 当前省题型专项；type/year 筛选保留省份 | 同上 |
| `/shenlun/papers` | 当前省整卷列表；完整卷可开整卷会话 | 同上 |
| `/shenlun/papers/[paperId]` | 卷概览、会话、目标卷、题目顺序 | 由 paper 的 province 决定 |
| `/shenlun/q/[paperId]/[questionId]` | 单题作答、材料同屏、自评、批注 | 由 question 的 province 决定 |
| `/shenlun/essay` | 当前省作文提纲训练 | `?province=` + drills |
| `/shenlun/essay/train` | 当前省三步拆题 / 句库 / 填模板 / 上手写 | `?province=` + `?question=` |
| `/shenlun/template` | 当前省模板工坊 | `?province=` + `?question=` |

### 16.2 省份 URL 规则

- 不带 `province` = 江苏（旧 URL、旧链接、旧文案、旧进度保持不变）。
- 浙江显式 `?province=zhejiang-a`。
- 非法值、重复参数、数组参数一律回退江苏。
- 切省链接会裁剪目标省不存在的 `type` / `year`；例如江苏 `?year=2022` 切浙江时去掉 year。
- 详情页不依赖 query：`paper.province` / `entry.province` 决定省份标签、统计和目标卷。

### 16.3 统计与目标卷

- 所有题库统计先 `sliceShenlunBankManifest(full, province)`，再 `buildShenlunBankStats`。
- 学习分母：江苏 28、浙江 15；全量 43 只作运维口径，任何页面不得显示为学习分母。
- 完整卷：江苏 5 套、浙江 5 套；`complete` 按省期望题号判定（江苏 q1–q4、浙江 q1–q3）。
- 目标卷 key：
  - 江苏：`kg:shenlun-hub:v1:target`（旧 key、旧 payload 兼容）；
  - 浙江：`kg:shenlun-hub:v1:target:zhejiang-a`。
- currentPaper 链：active → 最近 completed → target → 当前省默认卷；
  四层都只接受当前省完整卷，跨省/部分卷/未知 id 跳过。

### 16.4 作文专项

- 江苏 6 道 Q4（`jiangsu-a-2021..2026/q4`），参考来源仍为「袁东版范文」。
- 浙江 5 道 Q3（`zhejiang-a-2021/2023/2024/2025/2026/q3`），参考来源统一「粉笔参考答案」。
- 江苏保留 3 道跨省例题；浙江不渲染跨省例题，也不把两省合成 11 道。
- `?question=` 必须属于当前省且有 drill；跨省/非法 question 回退当前省最新默认题
  （江苏 `jiangsu-a-2026/q4`、浙江 `zhejiang-a-2026/q3`）。
- 训练/模板/正式作答互链保留 `province` 与合法 `question`。
- 已知限制：训练/模板页切换题目只改客户端状态，不同步 URL；刷新回当前 URL 的题或
  当前省最新默认题，训练记录按 questionKey 恢复。

### 16.5 方法论与带做

- 方法论 17 节两省共用，不复制第二套教程，不新增第二套阅读进度。
- 阅读 / 自测 / 带做沿用原存储；浙江视图明确标注「真题带做示例为江苏卷」。
- 浙江独立方法论/带做仍属后续，不在首期实现。

### 16.6 浙江考情卡

- 只在浙江 Hub 渲染；江苏 Hub 不显示。
- 事实：5 卷 / 15 题 / 每卷 3 题 / 总分 100 / 分值 20-30-50 /
  年份 2021、2023–2026 / 2022 缺卷 / 题型 1/1/8/5 / Q3 50 分 1000–1200 字。
- 材料份数随卷变化（当前 7–10 份），不写死。
- 「短评/微评论 4 题」按标题逐题统计，样本 n=15，不是官方题型分类。
- 复习顺序标为「建议（非官方备考要求）」。
- 数字由 `shenlun-province-guide.test.ts` 对照 manifest，不在卡片另维护一套。

### 16.7 错题本与 4 周计划

- 错题本按 paperId 隔离：江苏只读 `jiangsu-a-2025`，浙江只读 `zhejiang-a-2026`。
- 江苏 2025 可录入（slm-16 仍绑定江苏 2025 A–H）。
- 浙江当前只读，不提供会写错卷的录入入口；空态/页脚明确「浙江卷错因录入待补」。
- 江苏 4 周计划保持原样；浙江不渲染江苏计划，显示「浙江 4 周计划待补」。

### 16.8 本机存储隔离

| key | 隔离依据 | 说明 |
|---|---|---|
| `kg:shenlun:v1` | `questionKey` | 作答草稿 / attempt / 自评；两省不混算 |
| `kg:shenlun-paper:v1` | `paperId` | 整卷会话；浙江会话不进入江苏统计 |
| `kg:shenlun-hub:v1:errors` | `paperId/questionId/errorCode` | 错题；Hub 按 paperId 过滤后展示 |
| `kg:shenlun-annotation:v1` | `questionKey` | 材料批注；仅本题可见 |
| `kg:shenlun-essay-outline:v1` | `questionKey` | 作文提纲；浙江 Q3 与江苏 Q4 独立 |
| `kg:shenlun-essay-train:v1` | `questionKey` | 三步训练；江苏 6 / 浙江 5 分母 |
| `kg:shenlun-template:v1` | `templateId + questionKey` | 模板草稿 / 我的模板 |
| `kg:shenlun-hub:v1:target` | 江苏 | 旧 key 兼容 |
| `kg:shenlun-hub:v1:target:zhejiang-a` | 浙江 | 独立 key |
| `kg:shenlun-hub:v1:plan` | 江苏 4 周计划 | 浙江暂不使用 |

M62.2 起：`kg:shenlun:v1` 与 `kg:shenlun-paper:v1` 在跨标签页 `storage` 事件下按「保留较新」合并；`/shenlun` 提供 8 个 key 的备份导出/导入，导入前快照到 `kg:shenlun:backup:<timestamp>`。坏 JSON / 版本不匹配时暂停自动保存，不再用空态覆盖原始数据。

M62.3 起：浙江访问共享方法页 `slm-16` / `slm-17` 时渲染只读待补卡，不写江苏错题/计划。

### 16.9 首期已知限制

- 浙江错题录入入口、浙江 4 周计划、独立浙江方法论/带做未实现。
- `demonstrate` / `zstz` 未上屏。
- 2022 浙江卷不补造。
- 浙江 2025 作文训练只取四维范文前三维，第四维供成文替换。
- 全量 43 题只允许运维口径；页面不出现 43 分母。
