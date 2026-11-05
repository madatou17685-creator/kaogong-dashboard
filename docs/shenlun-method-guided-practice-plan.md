# M23 申论方法论 · 真题分步带做实施任务书

> 版本：v1.0  
> 编写日期：2026-11-05  
> 预计执行：**3 次新会话**  
> 项目根：`/Users/faust/Documents/考公必胜！`  
> 代码根：`/Users/faust/Documents/考公必胜！/dashboard`  
> 入口：`http://127.0.0.1:3108/shenlun/method`

---

## 0. 每次新会话的开场指令

将下面这段发给执行会话，再附上对应会话章节：

```text
请执行 docs/shenlun-method-guided-practice-plan.md 的「会话 N」。
先完整阅读本任务书、AGENTS.md、学习仪表盘-任务书.md、docs/adr/0001-metrics.md、
docs/progress.md 和上一会话交接记录，再检查当前代码与 git 状态。
本任务书是执行范围，不得擅自扩展到其他章节；发现与源码不一致时先诊断并记录，
不要猜测题库字段或修改旧验收来迁就实现。完成后按任务书贴真实验证输出、
写 progress 和会话交接，并按指定任务卡提交。
```

执行约束：

1. 路径含中文和全角「！」，所有 shell 路径必须加双引号。
2. 所有命令默认在 `dashboard/` 下执行；先 `cd "/Users/faust/Documents/考公必胜！/dashboard"`。
3. 不改旧 MCP，不读取/打印 cookie，不请求粉笔，不写 SQLite，不新增运行时依赖。
4. 不手改 `content/**` 生成物；作者态修改后必须重新构建。
5. 每次会话先查看当前分支；若仍在 main，先创建 `feat/m23-shenlun-guided` 再改代码。三个会话在同一功能分支接续，不擅自 merge/push。
6. 每完成一个任务卡单独提交；一次会话不得提前做下一会话的正文内容。
7. 任何测试失败都如实保留输出；不得把失败写成通过，不得删除既有断言换取绿灯。
8. 遇到内容或字段不确定，先读题库作者态和生成物核对；无法确认才向用户提问。

---

## 1. 背景与现状

### 1.1 要解决的问题

当前 `/shenlun/method` 是 4 章 17 节的阅读教程，已有 16 道单选自测和多处 2025 真题静态拆解，但存在三个缺口：

1. 题干、材料、答案和要点主要手工转录在 `course.ts`，与题库没有稳定引用，更新可能漂移。
2. `flow` 只是静态步骤，学习者没有先判断、找点、归并、成句，再看解释的过程。
3. 阅读、自测、正式作答之间缺少“老师带做一遍，再独立做一遍”的中间层。

目标不是再加一批文字，而是形成：

```text
方法规则 → 学习者先做一步 → 分级提示 → 对照中间产物 → 解释取舍
        → 下一步 → 完整示范 → 跳题库独立实战 → 现有人工复盘/改写
```

### 1.2 已确认的范围

- 第一轮覆盖 **7 节**：`slm-03 / 04 / 06 / 07 / 09 / 13 / 14`。
- 带做直接嵌入方法页，不另建一套教程路由。
- 使用 **5 道典型真题**，其中 Q1 和 Q4 跨节复用，减少认知负担。
- 带做状态本机保存，与已读、自测、正式作答严格分开。
- 客观步骤即时反馈；开放步骤展示参考思路，由学习者自对照，**不做伪 AI 评分**。
- 不伪造 `slm-08` 的对策真题。当前题库提出对策为 0，本轮不补题、不冒充。

### 1.3 可复用现状

| 能力 | 现有位置 |
|---|---|
| 方法正文唯一作者态 | `packages/tutorial/src/shenlun-fangfa/course.ts` |
| 方法构建与校验 | `packages/tutorial/src/shenlun-fangfa/build.ts`、`scripts/build-shenlun-fangfa.ts` |
| 题库作者态与引用校验 | `packages/tutorial/src/shenlun-bank/source/`、`packages/tutorial/src/shenlun-bank.ts` |
| 题库服务端读取 | `apps/web/src/lib/shenlun-bank.ts`、`packages/tutorial/src/shenlun-bank-io.ts` |
| 阅读器块分发 | `apps/web/src/components/tutorial/tutorial-reader-page.tsx`、`block-renderer.tsx` |
| 独立作答与人工复盘 | `apps/web/src/components/tutorial/shenlun-practice-card.tsx` |
| 正式作答状态 | `apps/web/src/lib/shenlun-learning.ts`，key `kg:shenlun:v1` |
| 方法阅读/自测状态 | `apps/web/src/lib/tutorial-learning.ts`，key `kg:tutorial:v1:shenlun-fangfa` |
| 题库 E2E | `scripts/e2e-shenlun-bank.ts` |
| 响应式/无障碍 | `scripts/check-tutorial-responsive.ts`、`scripts/a11y.ts` |

题库当前为 10 卷 28 题；已有题干、要求、字数、材料、参考答案、`paragraphId / pointId / criterionId` 和证据 quote 连续命中校验。

---

## 2. 总体设计契约

### 2.1 题目与课程映射

| 方法页 | guideId（固定） | questionKey | 教学目标 |
|---|---|---|---|
| `slm-03` | `slm-03-q1-review` | `jiangsu-a-2025/q1` | 审题四要素，形成作答约束 |
| `slm-04` | `slm-04-q1-reading` | `jiangsu-a-2025/q1` | 信号词、结构与证据取舍 |
| `slm-06` | `slm-06-q1-summary` | `jiangsu-a-2025/q1` | 定位、筛选、归并、概括、成句 |
| `slm-07` | `slm-07-q2-analysis` | `jiangsu-a-2023/q2` | “游必有方”句意、事例与逻辑层次 |
| `slm-09` | `slm-09-q3-briefing` | `jiangsu-a-2025/q3` | 简讯格式、事实要素、亮点与意义 |
| `slm-13` | `slm-13-q4-opening` | `jiangsu-a-2025/q4` | 标题、总论点、开头一致性 |
| `slm-14` | `slm-14-q4-argument` | `jiangsu-a-2025/q4` | 分论点、例证、解释与回扣 |

实战链接统一为：

```text
/shenlun/q/{paperId}/{questionId}
```

例如 Q1：`/shenlun/q/jiangsu-a-2025/q1`。

### 2.2 内容模型

建议新增 `packages/tutorial/src/shenlun-fangfa/guided-practice.ts`，只保存教学脚本和题库引用；真实题干、材料、答案和 rubric 不在这里复制。

推荐作者态结构（字段可按现有代码风格微调，语义不得减少）：

```ts
interface ShenlunGuideDefinition {
  guideId: string;
  guideVersion: string;
  methodPageId: string;
  questionKey: string;
  title: string;
  intro: string;
  steps: ShenlunGuideStep[];
  practiceHref: string;
}

interface ShenlunGuideStep {
  stepId: string;
  title: string;
  instruction: string;
  kind: "single" | "multiple" | "sort" | "draft";
  methodExplanation: string;
  focusParagraphIds?: string[];
  relatedPointIds?: string[];
  relatedCriterionIds?: string[];
  hints: [string, string]; // 先方法提示，再范围提示
  sample: string;          // 本步中间产物，不是整题评分
  // objective steps additionally contain options/items and accepted answers;
  // draft steps must not contain auto correctness or scoring fields.
}
```

要求：

- 每节建议 **4–6 步**，每步只训练一个明确动作。
- `single / multiple / sort` 是客观步骤，可以即时判选项并解释。
- `draft` 是开放步骤，只能保存草稿、揭示参考中间产物和人工自对照。
- `sample` 必须与本步任务一致，不能每一步都提前泄露完整答案。
- `focusParagraphIds / relatedPointIds / relatedCriterionIds` 必须在对应题库真实存在。
- 证据 quote 继续由题库构建链验证；带做引用也要在方法构建或专用校验中解析验证。
- `questionKey` 是稳定关联键；禁止按标题、题号文字或数组下标猜题。

### 2.3 页面块与服务端投影

在 `raw-types.ts` 增加严格类型，例如 `RawShenlunGuidedBlock`，并加入 `RawBlock` union 与 `KNOWN_BLOCK_TYPES`。

`course.ts` 的对应 7 页只插入带做块声明和必要文字：

```ts
{
  id: "slm-06-guided",
  type: "shenlun-guided",
  guideId: "slm-06-q1-summary"
}
```

构建/加载时解析为客户端可渲染的数据，至少包含：

- guide 元数据、版本和步骤；
- 真实题干、要求、字数、题型与来源；
- 本步所需材料段落；
- 本步允许揭示的证据/要点；
- 独立实战链接。

**服务端优先**：在 `/shenlun/method/[pageId]` 的服务端边界解析题库，再交给共享阅读器；不要从 client 组件 import `server-only` 或 `node:fs`。可给 `TutorialReaderPage` 增加可选 `guidedBlock` 投影参数，保持其他教程零影响。

缺题、缺 guide、引用失效时显示中文空态与修复提示，不显示 mock，不让整页 500。

### 2.4 通用交互

新增 `apps/web/src/components/tutorial/shenlun-guided-practice.tsx`，必要时拆小子组件；不要改动静态 `flow` 的既有语义。

必须实现：

1. 顶部标“真题带做”，展示试卷、题号、当前步骤 `x/n`。
2. 题干与要求可查看；材料按本步范围展示，可展开上下文。
3. 上一步、下一步、继续带做、重新开始。
4. 客观步骤：选择/排序 → 提交 → 选项级解析 → 允许修改重做。
5. 开放步骤：局部输入 → 自动保存 → 主动点击“对照参考思路”。
6. 两级提示：“给我方法提示”→“缩小材料范围”；已看提示如实标记。
7. 中间示范和证据按需揭示，未操作时不能一屏展示所有答案。
8. 每步显示“为什么”，关联当前方法规则；不只写“回答正确/错误”。
9. 最后一步展示完整学习小结和“去独立实战”入口。
10. 重新开始需二次确认，只清当前 guide，不清阅读、自测或正式作答。

视觉沿用 `canvas / surface / line / accent / positive / negative`、12px 卡片圆角、无渐变重阴影；按钮和输入支持键盘、可见焦点和中文 accessible name。

### 2.5 本机状态隔离

新增客户端安全纯函数层与 hook，例如：

- `apps/web/src/lib/shenlun-guided-learning.ts`
- `apps/web/src/components/tutorial/use-shenlun-guided-progress.ts`

使用独立 key：

```text
kg:shenlun-method-guide:v1
```

按 `guideId + guideVersion + questionKey` 保存：

- 当前步骤和已完成步骤；
- 客观题选择/排序及提交状态；
- 开放草稿；
- 提示、证据和参考思路揭示状态；
- 更新时间和完成时间。

要求：

- localStorage 不可用时保留内存态并提示，不阻断阅读。
- 损坏 JSON、错误类型、超大数据要容错。
- guide 版本变化后旧数据不混入当前进度，也不静默删除。
- 每个 guide 的草稿和答案长度设合理上限，避免无限增长。
- 不写 `kg:shenlun:v1`，不生成正式 `attempt`。
- 不写 `kg:tutorial:v1:shenlun-fangfa` 的自测 answers。
- 带做完成不等于独立实战完成，不产生正确率、掌握度、预测分或能力评分。

### 2.6 目录与已读口径

在 `/shenlun/method` 增加第三个并列学习状态：“真题带做 x/7”，以及“继续带做”入口；保留“已读 x/17”和“16 道自测”。

同时修正现有已读文案。实际实现是滚动至 85% 并持续 1.5 秒，不是“打开过即算已读”。目录和页脚统一为：

```text
已读：阅读至页内约 85% 并短暂停留后记录；自测用于方法记忆；带做与独立实战分别记录。
```

不在 `/shenlun` 总览把带做数混入正式作答统计。

---

## 3. 七节教学内容清单

以下为最低内容要求，不允许只换皮成“下一步看答案”。

### 3.1 `slm-03`：2025 Q1 审题

1. 单选题型与要素：识别“归纳概括 + 成效”。
2. 多选作答边界：资料 1–4、五个地区、只写效果、一段话、250 字。
3. 辨析“做法≠成效”“一段话≠必须编号分条”。
4. 开放写一句作答约束，如“按地区归并，每点写做法带来的文化/产业效果”。
5. 对照题干四要素中间产物，再进入独立实战。

### 3.2 `slm-04`：2025 Q1 阅读

1. 在指定段落识别信号词及其作用。
2. 判断总分/并分关系，说明留总还是保留并列要点。
3. 多选哪些原文信息回答“成效”，排除纯流程和背景细节。
4. 将证据与对应地区/要点匹配。
5. 对照取舍解释，强调同一材料随题干改变取舍。

### 3.3 `slm-06`：2025 Q1 归纳概括

1. 从一条南京材料定位有效证据。
2. 剔除过细流程，区分做法与成效。
3. 将相邻证据按地区归并，不按领域自创分类。
4. 开放提炼概括词和一句“做法 + 成效”。
5. 让学习者处理另一条地区材料，再对照五点中间产物。
6. 最后比较按地区分条与其他组织方式，完整答案最后揭示。

### 3.4 `slm-07`：2023 Q2“游必有方”

1. 开放写出“游必有方”的当代句意，不机械翻译。
2. 从三个事例分别提炼陪伴、尽忠、忠孝两全等材料含义，以真实题库为准。
3. 分类“是什么/为什么/怎么办”，辨析哪些内容材料并未支持。
4. 组织“总括句 + 分层分析 + 材料支持的收束”。
5. 对照参考结构，明确不硬套 3W 十六字方针。

### 3.5 `slm-09`：2025 Q3 简讯

1. 判断文种、目的和简讯所需格式，不套所有公文同一骨架。
2. 选择时间、地点、人物、事件等事实要素。
3. 将活动信息归并为真实材料支持的三个亮点。
4. 开放写一句导语或主体句。
5. 对照标题—导语—主体—意义中间结构。
6. 保留现有 2022 Q3 宣传单作静态对照，说明称谓、参与方式、落款等随文种变化。

### 3.6 `slm-13`：2025 Q4 标题与开头

1. 圈出“文化创新创造”及两个真实落点，不硬套 AB/ABC。
2. 开放拟“对策 + 影响”标题。
3. 开放写总论点，检查与标题同义呼应。
4. 排序或组合开头成分：名言/背景、影响、总论点。
5. 对照袁东参考结构，强调文无定式，不机械凑四句四步。

### 3.7 `slm-14`：2025 Q4 分论点与论证

1. 开放提炼一个与总论点一致的分论点。
2. 选择南京、苏州等真实材料例证，避免例子与论点脱节。
3. 开放补“例后共性解释”，如可感知、可参与、可消费的体验。
4. 判断尾句是否回扣主题，区分重复例子与完成论证。
5. 对照参考段，说明该例用原理句替代名言也成立，论证不是五步打卡。

---

## 4. 会话一：底层能力 + Q1 三连课

**任务卡：M23.1、M23.2**  
**目标：从 `/shenlun/method/slm-03、04、06` 真正完成带做，刷新可恢复，能跳 Q1 独立实战。**  
**建议工作量：3–5 小时，含首轮组件与 E2E 建设。**  
**边界：不写 slm-07/09/13/14 正文。**

### M23.1 数据契约、构建投影与状态层

文件清单：

- 新增 `packages/tutorial/src/shenlun-fangfa/guided-practice.ts`
- 修改 `packages/tutorial/src/raw-types.ts`
- 修改 `packages/tutorial/src/stats.ts`
- 修改 `packages/tutorial/src/shenlun-fangfa/build.ts`
- 修改 `apps/web/src/app/(dashboard)/shenlun/(reader)/method/[pageId]/page.tsx`
- 修改 `apps/web/src/components/tutorial/tutorial-reader-page.tsx`
- 修改 `apps/web/src/components/tutorial/block-renderer.tsx`
- 新增 `apps/web/src/components/tutorial/shenlun-guided-practice.tsx`
- 新增 `apps/web/src/lib/shenlun-guided-learning.ts`
- 新增对应 `.test.ts` 和 hook/组件文件

执行：

1. 先读 2025 Q1 作者态与 `RawShenlunPracticeBlock`，锁定真实字段。
2. 建 guide 契约、7 个 guide 的注册元数据；本会话只填 Q1 三节完整 steps。
3. 加块类型、union、已知块、计数与校验；原 16 道 `example-reveal` 不变。
4. 在服务端解析题库并投影带做块，验证 questionKey、paragraphId、pointId/criterionId。
5. 实现通用交互和本机状态；处理损坏存储、版本变化、存储不可用、重置确认。
6. 在 `slm-01` 增加简短使用说明：带做先看示范，实战需独立作答。
7. 目录增加带做状态；如果目录依赖尚缺其他四节内容，应按“已配置/已可带做”真实显示，不能提前显示完成。

M23.1 验收：

- [ ] Q1 至少一种客观步骤、开放步骤、提示和证据揭示可操作。
- [ ] 刷新后当前步骤和草稿恢复；重新开始只清本 guide。
- [ ] 原自测答案、已读、正式作答 localStorage 均不变。
- [ ] 无 `any`，无 client → server-only 引用。
- [ ] 错误 questionKey/paragraphId 能被测试或构建校验捕获。
- [ ] 缺题库内容时有中文空态，不 500、不 mock。

提交：

```text
feat(m23.1): add guided practice foundation for shenlun methods
```

### M23.2 完成 `slm-03 / 04 / 06` 教学内容与目录闭环

执行：

1. 按 §3.1–3.3 写完整 4–6 步教学脚本。
2. 所有题干、材料、答案、要点从题库投影；删除或替换这三节中容易漂移的重复手工示例，保留有价值的方法解释。
3. 页内导航加入“真题带做”锚点。
4. 目录显示真实带做完成数、继续入口和已读准确口径。
5. 增加 E2E 覆盖三节导航和 Q1 实战链接；不要把带做提交写成正式 attempt。

M23.2 验收：

- [ ] 三节均可完整走通，不是静态 flow 换皮。
- [ ] 每步有学习者动作、提示、中间示范和原因解释。
- [ ] Q1 三点课程共享同一题，题目内容一致。
- [ ] 目录带做进度刷新恢复，已读和自测数不混算。
- [ ] 实战链接准确到 `/shenlun/q/jiangsu-a-2025/q1`。

提交：

```text
feat(m23.2): guide q1 review reading and summary methods
```

### 会话一验证

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"

npm run shenlun:bank:build
npm run tutorial:build:shenlun-fangfa
npm run tutorial:verify -- --tutorial shenlun-fangfa
npm test
npm run typecheck
npm run build
npm run verify -- --only=SLM
npm run verify -- --only=SBL

npm run e2e:shenlun-bank -- --base=http://127.0.0.1:3108 \
  --out=docs/evidence/m23/session-1-e2e.json

npm run check:tutorial-responsive -- --tutorial shenlun-fangfa \
  --pages slm-03,slm-04,slm-06 --viewports 390,768,1440 \
  --out=docs/evidence/m23/session-1-responsive.json
```

如 E2E 需要独立带做断言，优先扩展 `e2e-shenlun-bank.ts` 或新增专用 `e2e-shenlun-guided.ts`，不要覆盖旧证据。生产 build 后确保 3108 运行的是新构建，再跑浏览器验证；不得直接中断用户正在使用的服务而不说明。

手工实测：

1. 打开 `slm-06`，完成一步客观题、填一段草稿、看两级提示、揭示证据。
2. 前进再后退，刷新，确认状态恢复。
3. 打开另一个浏览器临时 profile，确认新用户不继承测试数据。
4. 跳 Q1 实战，确认带做草稿未成为正式作答，未提交前不产生 attempt。

### 会话一交接（必须写入 `docs/progress.md` 或 `docs/evidence/m23/session-1-handoff.md`）

- 完成任务卡、commit hash、实际耗时。
- 新增文件和真实块/步骤数量。
- 测试命令真实结果，失败项与既有漂移分开。
- guideVersion、存储 key、当前服务端投影方式。
- 已知限制和下一会话需要特别复用的组件/API。
- 下一会话起点：只做 `slm-07 / 09`。

---

## 5. 会话二：综合分析 + 公文

**任务卡：M23.3、M23.4**  
**目标：7 节中再完成 2 节，不返工 Q1 基础，不顺手做大作文。**  
**建议工作量：1.5–2.5 小时，主要投入教学脚本与回归。**  
**前置：先读会话一交接并跑 `git status`，基于最新 main/指定分支继续。**

### M23.3 `slm-07` 2023 Q2 带做

执行：

1. 读取 `jiangsu-a-2023/q2` 作者态，核对真实题干、材料、答案、要点，不从本任务书臆造原文。
2. 按 §3.4 写 4–6 步；开放句意和结构组织用 draft，不做关键词自动判分。
3. 每一步引用真实 paragraphId/pointId；材料未支持的“怎么办”不得写成必备答案。
4. 更新该页静态答案展示顺序，避免带做前直接泄露完整解析。
5. 增加此 guide 的内容校验与至少一条 E2E 完整路径。

验收：

- [ ] 句意、事例、逻辑层次、收束均有独立学习动作。
- [ ] 明确“不机械套 3W”，参考结构覆盖真实材料。
- [ ] 实战链接到 `/shenlun/q/jiangsu-a-2023/q2`。
- [ ] 刷新恢复，正式作答记录不被修改。

提交：

```text
feat(m23.3): add guided analysis for 2023 q2
```

### M23.4 `slm-09` 2025 Q3 带做 + 中途回归

执行：

1. 按 §3.5 写完整简讯带做；文种格式不能套成统一倡议书/报告模板。
2. 保留 2022 Q3 宣传单静态文种对照，不额外扩展成第 8 节带做。
3. 检查完整答案只在相应步骤后揭示。
4. 目录累计状态应来自各 guide 实际完成，不硬编码“2/7”。
5. 回归 Q1 三节，确认新步骤类型没有破坏旧 guide。

验收：

- [ ] 简讯事实要素、亮点、导语/主体、意义逐步训练。
- [ ] 2022 Q3 只作文种差异对照，不声称同一结构。
- [ ] 5 节已可用，剩余 `slm-13/14` 明确待接入，不显示已完成。
- [ ] Q1、2023 Q2、2025 Q3 的进度互相隔离。

提交：

```text
feat(m23.4): add guided briefing practice for 2025 q3
```

### 会话二验证

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"

npm run shenlun:bank:build
npm run tutorial:build:shenlun-fangfa
npm run tutorial:verify -- --tutorial shenlun-fangfa
npm test
npm run typecheck
npm run build
npm run verify -- --only=SLM
npm run verify -- --only=SBL
npm run e2e:shenlun-bank -- --base=http://127.0.0.1:3108 \
  --out=docs/evidence/m23/session-2-e2e.json
npm run check:tutorial-responsive -- --tutorial shenlun-fangfa \
  --pages slm-03,slm-04,slm-06,slm-07,slm-09 --viewports 390,768,1440 \
  --out=docs/evidence/m23/session-2-responsive.json
```

手工实测：完整走一遍“游必有方”和简讯，特别检查长材料、草稿换行、上一步修改、参考答案揭示时机和实战跳转。

交接：记录两节步骤数、commit、真实测试输出、尚未完成的 `slm-13/14`、下一会话总验收待办。

---

## 6. 会话三：大作文 + 全量验收交付

**任务卡：M23.5、M23.6、M23.7**  
**目标：7/7 完整可用，证据、文档、构建和浏览器验收齐全。**  
**建议工作量：2–4 小时，若全量回归暴露问题，先完成修复再交付，不压缩验证。**

### M23.5 `slm-13` 标题、总论点与开头

按 §3.6 实现 4–6 步，引用 `jiangsu-a-2025/q4` 真实题干、参考与 criterion。

- 标题和总论点只能参考对照，不自动判唯一正确。
- 主题类型与本教程既有“单主题 + 双落点”保持一致。
- 实战链接到 `/shenlun/q/jiangsu-a-2025/q4`。
- 增加 guide 校验、刷新恢复和至少一条 E2E。

提交：

```text
feat(m23.5): add guided essay title and opening practice
```

### M23.6 `slm-14` 分论点与论证

按 §3.7 实现 4–6 步：

- 例子必须可定位真实材料；解释必须服务分论点。
- 保留“文无定式”，不把五步模板作为自动正误。
- 与 `slm-13` 共用 Q4 但 guideId、进度和教学产物独立。
- 完成目录 7/7 状态与继续学习边界：带做 7/7 后引导独立实战，不伪装“申论已掌握”。

提交：

```text
feat(m23.6): add guided essay argument practice
```

### M23.7 测试、文档与最终交付

执行：

1. 完善 `packages/tutorial/src/shenlun-fangfa/build.test.ts` 和 guided learning 测试：契约、引用、损坏存储、版本、重置、隔离、完成状态。
2. 扩展 `scripts/checks/tutorial.ts` 的 SLM 断言：
   - 7 个指定页面各 1 个有效 guide；
   - questionKey 与题型映射正确；
   - 引用完整，实战 href 正确；
   - 原 16 道自测保持，带做不进入错题或能力指标；
   - draft 无自动正误/评分字段；
   - 7 节带做计数来自真实数据。
3. 既有断言若因本轮真实块数变化需要更新，只改结构计数并在 progress 说明；不得放宽旧内容规则。
4. 更新 `学习仪表盘-任务书.md`：追加 M23 范围与验收，不改历史任务验收。
5. 更新 `docs/shenlun-fangfa.md`：新入口、带做模型、存储隔离、题目映射、构建命令、非自动评分边界；删除“本期不做运行时投影/多试卷”等已过时描述。
6. `docs/progress.md` 按任务卡追加真实日期/耗时/偏差。
7. 范围外事项写入 `docs/backlog.md`：补真实对策题、剩余节带做、错题/计划自动联动、跨设备同步、AI 批改。
8. 保存证据到 `dashboard/docs/evidence/m23/`，不要提交 localStorage 快照、个人答案或 cookie。
9. 若站点部署有独立内容 staging，按现有 `site:build` 流程确认新类型和生成物被包含；不擅自部署公网。

提交：

```text
test(m23.7): verify guided shenlun method learning
```

### 会话三完整验收

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"

npm run shenlun:bank:build
npm run tutorial:build:shenlun-fangfa
npm run tutorial:verify -- --tutorial shenlun-fangfa
npm test
npm run typecheck
npm run build
npm run verify -- --only=SLM
npm run verify -- --only=SBL
npm run e2e:shenlun-bank -- --base=http://127.0.0.1:3108 \
  --out=docs/evidence/m23/final-e2e.json
npm run check:tutorial-responsive -- --tutorial shenlun-fangfa \
  --pages all --viewports 390,768,1440 \
  --out=docs/evidence/m23/final-responsive.json
npm run a11y -- --base=http://127.0.0.1:3108 \
  --out=docs/evidence/m23/final-a11y.json
npm run verify
```

`a11y.ts` 当前固定路由清单。先把 `/shenlun/method/slm-06` 和 `/shenlun/method/slm-14` 加入审计，再运行；不能只测 `slm-01` 就宣称覆盖带做。

必须补充的 E2E 断言：

- 7 节均有带做且步骤可完成；objective 正误与解析符合配置。
- draft 刷新恢复，不出现“回答正确率/AI 得分”。
- 两级提示、证据揭示、完整答案揭示顺序正确。
- 上一步修改、继续带做、重置确认、guide 间隔离正确。
- 目录 0→部分→7/7 来自真实状态；无记录显示空态。
- 带做不写正式 attempt，不改自测答案，不伪造已读。
- 5 个实战链接全部准确。
- 0 页面异常、0 console error、0 非预期外部请求、0 非 GET 网络请求。

全量 `verify` 若仍有既有 HIS/M2/M4 数据漂移，贴出原始失败并标注“既有/本轮未触碰”；SLM、SBL 和本轮新增测试不得 skip 或失败后宣告完成。

最终手工路径：

```text
/shenlun/method → 继续带做 → slm-06 完成 Q1 归纳 → 独立实战
/shenlun/method/slm-07 → 完成“游必有方” → 独立实战
/shenlun/method/slm-14 → 写例后解释 → 对照参考 → Q4 独立实战
```

检查 390px 下材料、输入、提示和底部操作无横向溢出，键盘可完成所有步骤，焦点可见，中文控件名明确。

---

## 7. 总结 Definition of Done

只有全部满足才可宣告 M23 完成：

- [ ] 7 节方法页都有真实题库分步带做，使用 5 道指定真题。
- [ ] 每节有学习者动作、分级提示、中间示范、方法解释与独立实战入口。
- [ ] 题干/材料/答案/证据通过 questionKey 等稳定引用，不在 course.ts 维护第二份。
- [ ] 客观步骤即时反馈；开放步骤无伪自动评分。
- [ ] 带做进度本机保存、刷新恢复、版本隔离、可单独重置。
- [ ] 已读、16 道自测、带做、正式 attempt 四套语义不混算。
- [ ] `slm-08` 未伪造对策真题，题库空态与错误态诚实。
- [ ] `npm test`、typecheck、build、SLM/SBL 和新增 E2E 真实通过。
- [ ] 17 页三档响应式检查通过，带做代表页完成深浅主题无障碍审计。
- [ ] 全量 verify 已运行并如实报告；不改旧断言掩盖失败。
- [ ] 任务书、方法文档、progress、backlog 和证据已更新。
- [ ] 每个任务卡独立提交，工作区只剩明确说明的用户既有改动。
- [ ] 未引入任务书外功能、依赖、网络采集或数据库写入。

---

## 8. 明确不做

本轮不要顺手实现：

- 17 节全部带做、补对策真题、自动选题或所谓“智能推荐”。
- AI 批改、字符串匹配评分、自动四类文定档、能力正确率/掌握度。
- 带做结果自动写错题库或 4 周计划。
- 题库作答页双模式重构、跨设备同步、账号系统。
- 新图表、新颜色体系、无关 UI 优化。
- 外部部署或向外部服务发送个人作答。

这些可记 backlog，需另行批准排期。
