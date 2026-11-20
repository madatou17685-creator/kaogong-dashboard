# 申论方法论教程（第 8 教程）

> 状态：M18.5d 已完成（2026-11-02）；M19.3–M19.8 内容打磨、可勾选清单与断言已完成（2026-11-02）；**M23 七节真题带做已完成（2026-11-05）**；**M26 大作文方法升级（2026-11-06）**；**M63 小题方法工作台双省闭环（2026-11-19）**——4 章 / 17 页 / 193 块 / 19 道自测 / 7 节带做 / 5 个工作台模型；**M27 模板工坊（2026-11-06）**——4 个骨架 × 3 种文体。
> 入口：`http://127.0.0.1:3108/tutorials/shenlun-fangfa`
> 学习中心：`/tutorials/shenlun-hub`（聚合页，不注册为第 9 个教程）
> 内容源：`dashboard/packages/tutorial/src/shenlun-fangfa/course.ts`
> 生成物：`dashboard/content/shenlun-fangfa/`（gitignored，可随时再生）

> **M22.4 迁移（2026-11-05）**：新入口为 `/shenlun/method`（目录）与
> `/shenlun/method/[pageId]`（阅读）；旧 `/tutorials/shenlun-fangfa/**` 仍可访问。
> `registry.ts` 的 basePath 已改为 `/shenlun/method`，`asset-url.ts` 同步。
> 阅读进度 key 仍是 `kg:tutorial:v1:shenlun-fangfa`，与 basePath 无关；
>
> **M24.3 / M24.9 / M24.11 更新（2026-11-06）**：目录显示阅读 / 自测 / 带做三轴；
> 主 CTA 指向继续阅读；新增待复习 / 笔记 / 收藏入口（支持 `tutorial` / `tab` query）。
> 1024–1279 仅方法论把左目录收进抽屉（正文 720px），其他教程保持原 ReaderShell 行为；
> 带做状态同时进入工具栏与右栏 PageLearningStatus。
> 实机用同一份 localStorage 快照验证 5/17 → 5/17 不变，slm-16/17 勾选仍写原 key。

本教程讲**方法**，与第七个教程《申论 · 2025 江苏 A 卷》的真题练习卷分开：
方法论负责「怎么读、怎么审、怎么写、怎么复盘」，真题卷负责「在真实题目上练」。
两者共用教程阅读器，但内容、页面 id 与进度存储互不影响。

## 1. 来源与改写口径

来源是本地申论训练方法笔记（小马哥 / 白鹭 / 袁东体系）、
《27 袁东大作文专项班复盘笔记》与 shared references。
只读参考、**全部改写**，不整体复制；不声称官方答案，也不替代真题评分。
大作文专项的参考提纲逐条锚定题库里的袁东版范文，构建时校验原文锚点。

| 标记 | 处理方式 | 本教程例子 |
|---|---|---|
| ✅ 已证实 | 写成可执行规则 | 题干四要素、加分制与采分点覆盖、8 类信号词、总分留总 / 并分全留或全丢、归纳概括不写总括句、综合分析必须有总括句、作答 7 条铁律、对策三来源 |
| ⚠️ 待验证 | 标「参考」，不写成硬性判据 | 就近合并、自拟概括词、条件 / 假设关系、公文五把钥匙 |
| ❌ 未复现 / 已证伪 | 只进「常见误区」，明确「不作为规则」 | 3W 十六字方针、按领域归类、字数 85%–95%、第一句必须总括句 |

**自测口径**：19 道全部是 `source: "本教程自测"`、`isRealQuestion: false`、
`wrongNotebookEligible: false`；每题 4 个选项、答案唯一、`answer ∈ options[].key`，
题干不出现「真题 / 官方答案」。自测只用于检查方法记忆，不是真题，也不进错题库。
M19.4 在 `slm-10` 新增 3 道「我该学哪版」自测（8A / 8B / 8C），总数 13 → 16；
M26 在 `slm-13/14/15` 各补 1 道（题干没有影响词 / 只举未证 / 7 天提纲训练），总数 16 → 19。

M18.5d 修正的 4 处口径：

1. `slm-14`「分论点从哪来」第 3 行改为「客观题（目标导向）：作为目标导向的补充，
   不替代题干和材料；不要把『前面小题材料』等同于客观题」。
2. `slm-13` 第 6 种开头保留 5.5「背景 + 成绩 + 问题 + 过渡 + 总论点」，标注
   「来自同文件 5.5 单主题模板，不是讲义 5 行之一」；折叠标题改为
   「6 种开头：讲义 5 式 + 单主题模板」。
3. `slm-13` 双主题开头不再整段照抄，改为结构骨架：古语起手 → 近些年统筹 A 与 B
   的进步 → 三个「事关」排比 → A 与 B 不冲突、相互统一；只保留短句示例。
4. `slm-15`「范文逐段对应」的论证段改标「问题对策型」：
   金句 / 原理 → 现状 / 问题 → 分层对策 → 回扣（以原理句代名言）。

## 2. 页面结构（17 页）

| 章 | 页 | 标题 | 自测 |
|---|---|---|---:|
| 一 通用方法 | `slm-01` | 课程导览：这套教程怎么用 | 0 |
| | `slm-02` | 申论底层：材料至上与采分点 | 1 |
| | `slm-03` | 审题：题干四要素 | 1 |
| | `slm-04` | 阅读：8 类信号词与两种关系 | 0 |
| | `slm-05` | 作答铁律：句子、字数、概括词 | 1 |
| 二 小题方法 | `slm-06` | 归纳概括题 | 1 |
| | `slm-07` | 综合分析题 | 1 |
| | `slm-08` | 对策启示题 | 1 |
| | `slm-09` | 公文写作题 | 1 |
| | `slm-10` | 双视角：小马哥 vs 白鹭 | 4 |
| 三 大作文 | `slm-11` | 袁东总纲：累进四类文 | 1 |
| | `slm-12` | 主题类型：单/双/多与 AB/ABC | 1 |
| | `slm-13` | 标题、总论点与开头 | 1 |
| | `slm-14` | 分论点与论证 | 2 |
| | `slm-15` | 结尾、范文拆解与进阶档 | 2 |
| 四 训练闭环 | `slm-16` | 错题库：记录、归因与复发提醒 | 1 |
| | `slm-17` | 命题预判与 4 周训练计划 | 0 |

- 页面 id 固定为 `slm-01` … `slm-17`，不随标题变化；合计 19 道自测。
- 其中 `slm-03 / 04 / 06 / 07 / 09 / 13 / 14` 各嵌入 1 个真实题库带做块，共 7 节；其余 10 页只有阅读与自测。
- 默认页 `slm-01`，末页 `slm-17`。
- `slm-01` 的 CTA 分别指向 `slm-02` / `slm-06` / `slm-11`；`slm-17` 回到
  `slm-01` / `slm-16`。目标页都在本教程 outline 内。
- 页内导航 `sectionNav` 共 111 项，构建时逐项校验目标块存在。

## 2.1 M19.3 / M19.4 打磨说明

M19.3 打磨 slm-01…09：

- `slm-01`：加「按当前状态选入口」决策流与 `/tutorials/shenlun-hub` 入口说明。
- `slm-02`：加 Q1 同一题的「照抄细节 vs 概括成效」差/好对照。
- `slm-03`：用 Q1 真实题干拆四要素（资料 1-4 / 归纳概括 / 20 分 / 250 字 / 一段话）。
- `slm-04`：用 `m1-p4`（总分）与 `m5-p4`（并分 / 递进）原文做标色演示。
- `slm-05`：差/好对照扩到 4 组，并加「为什么好」判断表。
- `slm-06` / `slm-07` / `slm-09`：分别用 Q1 / Q2 / Q3 参考答案示范归纳、分析、公文。
- `slm-08`：Q3 原题是公文（简讯），只借用其「现成做法」练对策来源中的「概括」，
  并明确标注为题型迁移，不把 Q3 答成对策清单。

M19.4 打磨 slm-10…15：

- `slm-10`：Q1 的 `q1-r2` / `q1-r3` 两份同源参考答案并列，左「按小马哥结构整理」、
  右「按白鹭结构整理」；标 `referenceGroup=fenbi`、`independence=same-source`、
  同源组 1，声明不是两位老师原答案、同源组内不构成独立机构共识；新增 3 道自测。
- `slm-11`：用 Q4 与 `q4-r2` 演示累进四类文；只演示判断逻辑，不给分数。
- `slm-12`：Q4 判为「单主题 + 双落点」，不硬套 AB / ABC；明确判不出时按单主题多维度写。
- `slm-13`：Q4 标题与开头逐句标注（名言 → 指示 → 影响 → 总论点）。
- `slm-14`：Q4 资源活化段拆解（分论点句 → 原理句 → 例子 → 解释 → 反面 → 回扣）。
- `slm-15`：`q4-r2` 对应 Q4 的 5 个篇章维度（`q4-e1..e5`）做映射表；声明这是自检框架，
  不是阅卷分值、不做 AI 评分、不是唯一正确结构；保留补充段可选与文无定式。

## 2.3 M26 大作文方法升级（2026-11-06）

在**不新增页面、不重编号**的前提下，把《27 袁东大作文专项班复盘笔记》的方法补进现有 5 页：

- `slm-12`：新增「特殊 ABC：题干另给一个领域 C」表；区分并列对策 + 指定领域、
  递进关系、两个动作 + 一个目标。
- `slm-13`：新增关键词定位 4 步、6 条万能影响、标题三方案（常规 / 万能 / 比喻）、
  标题三个跑题信号；补 1 道自测「题干没有影响词」。
- `slm-14`：新增找分论点 4 步、3 个江苏 A 例子（2021/2022/2026）、三种分论点句式、
  事例论证四要素、客观题改写三步；补 1 道自测「只举未证」。
- `slm-15`：新增结尾 3 模板、袁东 8 问、7 天提纲训练；补 1 道自测「7 天提纲训练」。
- `slm-11` 的总纲与「文无定式」边界不变；新增内容仍以「模板不是评分标准」为前提。

配套新增：

- `/shenlun/essay`：6 道江苏 A Q4 提纲训练，参考提纲从题库袁东版范文提炼，
  每条分论点带原文锚点；另附 3 道跨省例题，单独标注「非江苏 A」，不计入江苏 A 统计。
- `/shenlun/sentences`：72 条句库，按标题 / 开头 / 过渡 / 分论点 / 论证 / 结尾 / 影响分类，
  支持正文与用法搜索；只作表达参考，不替代论证。
- `/shenlun/q` 的作文写作前新增「第一步 · 先列提纲（可选）」：
  与 `/shenlun/essay` 共用 `kg:shenlun-essay-outline:v1`，不写 `kg:shenlun:v1`、
  不生成 attempt、不计入作答字数；不列提纲也能直接写正文。

## 2.4 M27 模板工坊（2026-11-06）

在方法页之外新增 `/shenlun/template`，把「方法 → 模板 → 真题 → 成文」串起来：

- 4 个骨架：单主题 / 双主题 AB / 双主题 ABC / 多主题；
- 3 种文体：议论文 / 策论文 / 政论文；
- 7 个槽位：标题、总论点、3 个分论点、开头（可选）、结尾（可选）；
- 规则检查：关键词覆盖、分论点重复、包装混用、材料依据；只提示，不评分；
- 「套到本题提纲」写 `kg:shenlun-essay-outline:v1`，不写 `kg:shenlun:v1`、不生成 attempt；
- 我的模板存 `kg:shenlun-template:v1`；套用 3 次后提示「该脱模板了」，不强制。

模板不是整篇范文；方法页仍负责「为什么」，模板工坊负责「怎么填」，真题页负责「写全文」。
详细规则见 [`docs/shenlun-template.md`](shenlun-template.md)。

**内容来源与标注**：Q1–Q4 题干、参考答案、评分点、5 个篇章维度与 `m1-p4` / `m5-p4`
原文仍以 `packages/tutorial/src/shenlun-bank/source/` 为唯一作者态。七节带做通过
`questionKey` 在服务端运行时投影题干、材料、证据与参考答案，不在 `course.ts` 维护第二份；
其余静态方法页保留的示例性引用，以及方法解释、对照改写与自测，仍留在 `course.ts`。
题库构建会校验题干 / 参考答案 / 证据 quote 的连续命中，带做引用另由
`guided-practice.ts` 与 `scripts/checks/tutorial.ts` 的 SLM-24 校验（见 §6）。

### 2.2 M19.5 可勾选清单

- `slm-16` 新增 `shenlun-error-checklist`：A–H 8 类、29 个可勾选项；H2 已并入 C4，
  只在 `retiredCodes` 展示，不可勾选、不可独立计数。
- `slm-17` 新增 `shenlun-plan-checklist`：4 周 20 项；本教程内页用 `targetPageId`，
  真题卷等跨教程项用 `href` 文字链接，不写 `targetPageId`。
- 两个块的数据源统一为 `packages/tutorial/src/shenlun-fangfa/checklists.ts`；
  页面组件不复制第二份分类/计划。
- 存储为 `kg:shenlun-hub:v1:errors` 与 `kg:shenlun-hub:v1:plan`，详见
  `docs/shenlun-hub.md`；方法论阅读进度仍用 `kg:tutorial:v1:shenlun-fangfa`，三套 key 隔离。

### 2.3 M19.7 SLM+ 断言

在 `shenlunFangfaGroup.extraChecks` 追加 5 条；内容未构建时统一 skip：

| id | 检查 |
|---|---|
| SLM-19 | slm-10 Q1 两版并列，左「按小马哥结构整理」、右「按白鹭结构整理」，同源组 1 / same-source / 非老师原答案 |
| SLM-20 | slm-15 范文 ↔ 5 个篇章维度映射表存在且五维齐全 |
| SLM-21 | slm-16 含 `shenlun-error-checklist`，A–H 完整，H2 只在 `retiredCodes` |
| SLM-22 | slm-17 含 `shenlun-plan-checklist`，4 周 20 项，跨教程项用 `href` |
| SLM-23 | slm-02 + slm-05 差/好对照合计 ≥4 组（当前实测 6 组，不把 6 写死） |

## 3. 注册与路由

| 项 | 值 |
|---|---|
| key | `shenlun-fangfa` |
| contentDir | `content/shenlun-fangfa` |
| basePath | `/shenlun/method`（旧 `/tutorials/shenlun-fangfa` 仍兼容） |
| moduleName | `null`（没有行测报告树，不伪造「申论」节点） |
| keypoints | `{}`；`resolveTutorialKeypointPaths` 返回 `[]` |
| 存储 key | 教程学习进度沿用 `kg:tutorial:v1:shenlun-fangfa` |

首页学习中心按 registry 自动出现第 8 张卡；构建命令为
`npm run tutorial:build:shenlun-fangfa`。

## 4. 构建与验收

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"

npm run tutorial:build:shenlun-fangfa
# 17 页 / 4 章 / 193 块 / 19 道自测 / 7 个带做块；未知块 0；缺失资源 0

npm run tutorial:verify -- --tutorial shenlun-fangfa
# 17/17，无 partial

npm run tutorial:verify -- --tutorial all
# 8 个底层教程各 17/17（首页显示 7 张卡；hub 不注册）

npm run verify -- --only=SLM
# 25/25：SLM-01～17 内容检查 + SLM-18 结构 + SLM-19～24（含 7 节带做映射）+ SLM-25 材料可达性

npm test
npm run typecheck
npm run build

npm run e2e:shenlun-guided -- --base=http://127.0.0.1:3108 \
  --out=docs/evidence/m23/final-e2e.json
# 21 步 / 162 断言：Q1 三节回归 + Q2 + Q3 + Q4 两节 + 目录 0→4/7 + 隔离

npm run e2e:shenlun-bank -- --base=http://127.0.0.1:3108 \
  --out=docs/evidence/m23/final-bank-e2e.json
# 95/95：题库 12 步回归

npm run check:tutorial-responsive -- --tutorial shenlun-fangfa \
  --pages all --viewports 390,768,1440 \
  --out=docs/evidence/m23/final-responsive.json
# 17 页 × 3 档 = 51/51

npm run a11y -- --base=http://127.0.0.1:3108 \
  --out=docs/evidence/m23/final-a11y.json
# 125 页（含 /shenlun/method/slm-06、slm-13、slm-14、/shenlun/essay、/shenlun/sentences、/shenlun/template 深浅主题）/ 0 对比度失败 / 0 缺 alt / 0 缺 caption/scope / 0 重复 id / 0 无名控件
```

`SLM-18` 只校验结构：4 章、17 页、默认页 `slm-01`、末页 `slm-17`、
19 道 `example-reveal`；不校验正文措辞。`SLM-24` 校验 7 条 guide 注册、7 节接入、
`questionKey` / 题型 / 实战链接映射、`paragraphId / pointId / criterionId` 引用与
draft 无判分字段。内容未构建时 SLM 24 条统一 skip，正式验收不允许 skip。

证据目录：`dashboard/docs/evidence/m18-5/`（M18.5 基线）与 `dashboard/docs/evidence/m19/`
（M19.7/M19.8 的 g-verify、h-responsive、h-a11y、responsive、a11y 与 screenshots）。

## 5. 已知限制

- 内容来自本地方法笔记，不是官方教材；⚠️ 项只能作参考，不能当硬性判据。
- 19 道自测是教程自测，不是真题；`wrongNotebookEligible=false`，
  目前不落盘错题库、不导出、不跨设备同步。
- Q1–Q4 的题干 / 答案 / 评分点 / 5 个篇章维度以 `packages/tutorial/src/shenlun-bank/source/`
  为唯一作者态；七节带做运行时投影，静态方法页中的示例性引用仍需随题库更新手动同步。
- `slm-10` 的两栏是「按小马哥结构整理 / 按白鹭结构整理」，不是两位老师原答案；
  同源组内不构成独立机构共识。
- `slm-15` 的 5 个篇章维度是人工自检框架，不是阅卷分值表；教程不评字迹、不给卷面分。
- 没有行测报告树，也没有考点映射；首页不显示正确率 / 最近答对。
- 不做 AI 批改、不显示建议分、不做遗忘调度。
- 与《申论 · 2025 江苏 A 卷》的联动是文案引导与「去独立实战」链接，不是自动跳题或自动评分。
- 带做只覆盖 7 节，不代表 17 节全部可带做；`slm-08` 没有真实对策真题，本轮不伪造。
- 带做完成 ≠ 独立实战完成，不产生正确率、掌握度、预测分或能力评分。
- 方法笔记可能随考纲更新；改动必须落在 `course.ts` 后重新构建，
  不要手改 `content/` 生成物。

## 6. 真题分步带做（M23）

七节方法页嵌入真实题库带做，不另建第二套教程路由：

| 方法页 | guideId | questionKey | 题型 | 步数 |
|---|---|---|---|---:|
| `slm-03` | `slm-03-q1-review` | `jiangsu-a-2025/q1` | 归纳概括 | 5 |
| `slm-04` | `slm-04-q1-reading` | `jiangsu-a-2025/q1` | 归纳概括 | 5 |
| `slm-06` | `slm-06-q1-summary` | `jiangsu-a-2025/q1` | 归纳概括 | 6 |
| `slm-07` | `slm-07-q2-analysis` | `jiangsu-a-2023/q2` | 综合分析 | 6 |
| `slm-09` | `slm-09-q3-briefing` | `jiangsu-a-2025/q3` | 公文写作 | 6 |
| `slm-13` | `slm-13-q4-opening` | `jiangsu-a-2025/q4` | 综合写作 | 5 |
| `slm-14` | `slm-14-q4-argument` | `jiangsu-a-2025/q4` | 综合写作 | 5 |

- 作者态脚本：`dashboard/packages/tutorial/src/shenlun-fangfa/guided-practice.ts`。
  只保存教学脚本与题库引用；题干、材料、参考答案、证据一律由
  `apps/web/src/lib/shenlun-guided.ts` 在服务端按 `questionKey` 投影。
- 材料可见性：每步由 `focusParagraphIds` 指定精读段落；为空时必须写
  `materialNote` 说明「本步为何不需要材料」，由 `validateShenlunGuides` 在构建期强制。
  页面另外常驻一个「本题材料 · N 份」折叠区，可展开本题全部材料，避免任何步骤
  因漏填段落而变成「有题无材」。
- 步骤类型：`single / multiple / sort` 客观步骤即时判选项并给选项级解析；
  `draft` 开放步骤只保存草稿、揭示参考中间产物，由学习者自对照，
  不含 `answer / answers / correct / score` 等判分字段。
- 完整参考答案只在最后一步提交后揭示；最后一步之前页面不出现完整答案按钮。
- 独立实战链接固定为 `/shenlun/q/{paperId}/{questionId}`，Q1 三节共享
  `/shenlun/q/jiangsu-a-2025/q1`，Q4 两节共享 `/shenlun/q/jiangsu-a-2025/q4`。

### 6.1 本机状态与隔离

- 存储 key：`kg:shenlun-method-guide:v1`（schemaVersion 1），
  与正式作答 `kg:shenlun:v1`、方法自测 `kg:tutorial:v1:shenlun-fangfa`、
  hub 计划/错题 `kg:shenlun-hub:v1:*` 完全隔离。
- 按 `guideId + guideVersion + questionKey` 保存当前步骤、已尝试步骤、
  选择/排序提交、草稿、提示级别、证据/参考揭示与完成时间。
- 首次操作后才写盘；写入防抖 + `pagehide / visibilitychange` flush。
- 版本不一致时返回空进度并提示旧版存在，不在读取时静默删除旧记录。
- 草稿上限 2000 字；损坏 JSON、错误类型、超大数据均容错回退。
- 重新开始需二次确认，只清当前 guide，不清阅读、自测、正式作答或其它 guide。
- 带做完成只记录在本 key，不生成 `attempt`，不写错题库，不伪造已读。

### 6.2 目录口径

`/shenlun/method` 并列显示三套状态，互不混算：

- 已读：阅读至页内约 85% 并短暂停留后记录（`kg:tutorial:v1:shenlun-fangfa`）。
- 自测：19 道 `example-reveal`，用于方法记忆。
- 真题带做：`x/7`，来自 7 个 guide 的真实完成状态；未接入或版本过期不冒充完成。

### 6.3 构建与校验

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"

npm run shenlun:bank:build
npm run tutorial:build:shenlun-fangfa
npm run tutorial:verify -- --tutorial shenlun-fangfa
npm run verify -- --only=SLM
npm run verify -- --only=SBL
npm run e2e:shenlun-guided -- --base=http://127.0.0.1:3108 \
  --out=docs/evidence/m23/final-e2e.json
```

`SLM-24` 校验：7 条注册 / 7 节接入；Q1、Q2、Q3、Q4 的 `questionKey` 与题型映射；
每个 `shenlun-guided` 块与页面、`blockId` 一致；`paragraphId / pointId /
criterionId` 全部命中题库；实战链接与 `questionKey` 一致；draft 不含判分字段。
`packages/tutorial/src/shenlun-fangfa/guided-practice.test.ts` 与
`apps/web/src/lib/shenlun-guided-learning.test.ts` 另覆盖引用失效、损坏存储、
版本变化、重置、guide 间隔离、Q4 两节共享题目但进度独立、7/7 完成状态。

证据：`dashboard/docs/evidence/m23/`（session-1/2/3 E2E、响应式、a11y 与交接）。

## 7. 小题方法工作台（M63–M66）

方法页之外的「半独立练习层」。它不替代 7 套带做，而是让学习者在真题上自己走
「审题 → 找点 → 归并 → 成句 → 复盘」，把带做里的动作迁移到可重复的流程。

当前 20 个模型（江苏 10 / 浙江 10）：

| 方法页 | 省份 | 题目 | 类型 |
|---|---|---|---|
| `slm-06` | 江苏 | `jiangsu-a-2024/q1` | 归纳概括 |
| `slm-06` | 江苏 | `jiangsu-a-2025/q1` | 归纳概括 |
| `slm-06` | 江苏 | `jiangsu-a-2026/q1` | 归纳概括 |
| `slm-06` | 浙江 | `zhejiang-a-2021/q1` | 归纳概括（单版本） |
| `slm-07` | 江苏 | `jiangsu-a-2023/q2` | 综合分析 |
| `slm-07` | 江苏 | `jiangsu-a-2024/q2` | 综合分析 |
| `slm-07` | 江苏 | `jiangsu-a-2025/q2` | 综合分析 |
| `slm-07` | 江苏 | `jiangsu-a-2026/q2` | 综合分析 |
| `slm-07` | 浙江 | `zhejiang-a-2021/q2` | 综合分析（单版本） |
| `slm-09` | 江苏 | `jiangsu-a-2024/q3` | 公文（点评） |
| `slm-09` | 江苏 | `jiangsu-a-2025/q3` | 公文（简讯） |
| `slm-09` | 江苏 | `jiangsu-a-2026/q3` | 公文（讲座总结） |
| `slm-09` | 浙江 | `zhejiang-a-2023/q1` | 公文（座谈会发言，单版本） |
| `slm-09` | 浙江 | `zhejiang-a-2023/q2` | 公文（短评，单版本） |
| `slm-09` | 浙江 | `zhejiang-a-2024/q1` | 公文（微评论，单版本） |
| `slm-09` | 浙江 | `zhejiang-a-2024/q2` | 公文（公众号文章，单版本） |
| `slm-09` | 浙江 | `zhejiang-a-2025/q1` | 公文（献策约稿，单版本） |
| `slm-09` | 浙江 | `zhejiang-a-2025/q2` | 公文（短评，单版本） |
| `slm-09` | 浙江 | `zhejiang-a-2026/q1` | 公文（简报，单版本） |
| `slm-09` | 浙江 | `zhejiang-a-2026/q2` | 公文（短评，单版本） |

- 数据层：`shenlun-method-model.ts` + `shenlun-method-models/<paperId>/<questionId>.json`；
  按 `questionKey` 引用题库，不改 `questionHash`。
- 构建：`npm run shenlun:method:build`；产物在 `content/shenlun/method-models/`（gitignored）。
- 生产工具：`npm run shenlun:method:scaffold -- --question=...` 生成草稿；
  `npm run shenlun:method:audit -- --strict` 逐点审计；`SBM-09` 纳入 verify。
- 状态：`kg:shenlun-method-workbench:v1`，与带做 / 自测 / 正式作答完全隔离；不计分、不生成 attempt。
- 入口：`slm-06/07/09` 的「方法工作台」块，按 `province` 只显示当前省份；`?province=zhejiang-a` 切换。
- 找点：先自选材料原句，再看候选；自选要点不参与参考骨架 diff。
- 复盘：启发式预判 + 建议错因 + 下一步动作；判定仍由用户点。
- 错因同步：复盘只读汇总 + 显式「同步未收录错因」；已收录 code 可显式「再次出现 +1」。
- 目录：`?province=&type=` 写 URL；同类题有模型时直达工作台；完成卡区分「独立完成/用提示完成」；头部显示「题库 N 题 · 小题 M（已建 x） · 大作文 y 不在工作台」。
- 带去作答：`kg:shenlun-draft-handoff:v1`（sessionStorage，10 分钟、5000 字、一次性）；已有草稿不覆盖、不自动提交。
- 方法页新增「本页依据与边界」callout：区分 ✅ 已验证、⚠️ 仅参考、❌ 不作规则；
  带做页的来源徽标仍由 `ShenlunProvenanceBadge` 提供。
- 给定资料改为共享 `ShenlunMaterialReader`：默认全文、本步高亮、同段只渲染一次；
  窄屏双标签，方法页 ≥1800px 并排。

详见 `docs/shenlun-method-workbench.md` 与 `docs/adr/0007-shenlun-method-workbench.md`。
SBM-01…09 由 `npm run verify -- --only=SBM` 覆盖；`npm run e2e:shenlun-workbench` 覆盖 11 步 / 70 条断言。
