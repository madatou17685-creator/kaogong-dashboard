# 申论小题方法工作台（M63–M65）

> 目标：把「审题 → 找点 → 归并 → 概括词 → 成句 → 复盘」从方法页上的静态规则，变成真题上可操作、可对照、可迁移的练习。
> 当前覆盖 20 个模型：归纳 4（浙江 2021 Q1、江苏 2024/2025/2026 Q1）、分析 5（江苏 2023/2024/2025/2026 Q2、浙江 2021 Q2）、公文 11（江苏 2024/2025/2026 Q3、浙江 2023–2026 Q1/Q2）。
> 工作台不等于正式作答，不计分、不生成 attempt。

## 1. 入口与路由

| 方法页 | 省份 | 工作台 | 题目 |
|---|---|---|---|
| `slm-06` | 江苏 | `/shenlun/workbench/jiangsu-a-2024/q1` | 2024 江苏 A Q1 归纳概括 |
| `slm-06` | 江苏 | `/shenlun/workbench/jiangsu-a-2025/q1` | 2025 江苏 A Q1 归纳概括 |
| `slm-06` | 江苏 | `/shenlun/workbench/jiangsu-a-2026/q1` | 2026 江苏 A Q1 归纳概括 |
| `slm-06` | 浙江 | `/shenlun/workbench/zhejiang-a-2021/q1` | 2021 浙江 A Q1 归纳概括 |
| `slm-07` | 江苏 | `/shenlun/workbench/jiangsu-a-2023/q2` | 2023 江苏 A Q2 综合分析 |
| `slm-07` | 江苏 | `/shenlun/workbench/jiangsu-a-2024/q2` | 2024 江苏 A Q2 综合分析 |
| `slm-07` | 江苏 | `/shenlun/workbench/jiangsu-a-2025/q2` | 2025 江苏 A Q2 综合分析 |
| `slm-07` | 江苏 | `/shenlun/workbench/jiangsu-a-2026/q2` | 2026 江苏 A Q2 综合分析 |
| `slm-07` | 浙江 | `/shenlun/workbench/zhejiang-a-2021/q2` | 2021 浙江 A Q2 综合分析 |
| `slm-09` | 江苏 | `/shenlun/workbench/jiangsu-a-2024/q3` | 2024 江苏 A Q3 公文（点评） |
| `slm-09` | 江苏 | `/shenlun/workbench/jiangsu-a-2025/q3` | 2025 江苏 A Q3 公文（简讯） |
| `slm-09` | 江苏 | `/shenlun/workbench/jiangsu-a-2026/q3` | 2026 江苏 A Q3 公文（讲座总结） |
| `slm-09` | 浙江 | `/shenlun/workbench/zhejiang-a-2023/q1` | 2023 浙江 A Q1 公文（座谈会发言） |
| `slm-09` | 浙江 | `/shenlun/workbench/zhejiang-a-2023/q2` | 2023 浙江 A Q2 公文（短评） |
| `slm-09` | 浙江 | `/shenlun/workbench/zhejiang-a-2024/q1` | 2024 浙江 A Q1 公文（微评论） |
| `slm-09` | 浙江 | `/shenlun/workbench/zhejiang-a-2024/q2` | 2024 浙江 A Q2 公文（公众号文章） |
| `slm-09` | 浙江 | `/shenlun/workbench/zhejiang-a-2025/q1` | 2025 浙江 A Q1 公文（献策约稿） |
| `slm-09` | 浙江 | `/shenlun/workbench/zhejiang-a-2025/q2` | 2025 浙江 A Q2 公文（短评） |
| `slm-09` | 浙江 | `/shenlun/workbench/zhejiang-a-2026/q1` | 2026 浙江 A Q1 公文（简报） |
| `slm-09` | 浙江 | `/shenlun/workbench/zhejiang-a-2026/q2` | 2026 浙江 A Q2 公文（短评） |

方法页按 `?province=jiangsu-a|zhejiang-a` 只显示对应省份的工作台入口；`course.ts` 的 `shenlun-workbench` 块带 `province`，由阅读器在服务端过滤。现有 6 步「真题带做」保留，作为老师带做；工作台是新增的**半独立练习层**。

### 1.1 目录页

- `/shenlun/workbench`：20 个模型按「归纳 → 分析 → 对策 → 公文」、年份降序排列；支持题型/省份筛选，筛选写回 URL（`?province=&type=`），刷新/分享可保持。
- 每张卡显示：题型、省份、完成状态（未开始 / 进行中 · 第 x/5 阶段 / 已完成）、独立完成/用提示完成、采分点数、参考份数、字数、`继续/开始`、作答页、同类题。
- **覆盖行**：目录头部按当前省份显示 `题库 N 题 · 小题 M（已建 x） · 大作文 y 不在工作台`；有未建模型小题时给「去题库看未建模型的题」入口。浙江 15 题 = 10 小题（10 个模型）+ 5 篇大作文；江苏 28 题 = 22 小题（10 个模型）+ 6 篇大作文。
- **完成口径**：五阶段全部完成才算「已完成」；`review.submitted` 或历史 `completedAt` 单独出现不能把 2/5 的进度标成完成。
- 提出对策仍 0 题：目录只放诚实占位卡，链接 `slm-08`，不生成空模型。
- Hub 页头 meta 增加 `工作台 x/10`（江苏/浙江各 10 个模型），按省过滤，零状态也可见；只有工作台进度时不再显示零状态 hero。
- Hub 零状态高度从 2150 压到 **1982**（≤2000）：零状态把「本机数据备份」折叠成一行 details（仍可展开导入/导出），主容器间距 24→12px。

### 1.2 同类题标签

- 模型的 `nextQuestions` 在服务端与题库 manifest join，复盘页与目录页显示「2025 江苏 A Q2 · 综合分析」，不再显示裸 `questionKey`。
- 同类题若已建模型，目录页直接去 `/shenlun/workbench/<questionKey>` 工作台，并标「工作台」；未建模型的题去 `/shenlun/q/<questionKey>` 作答页，标「作答页」，不伪装成工作台入口。

## 2. 数据层

### 2.1 作者态

- 类型与校验：`dashboard/packages/tutorial/src/shenlun-method-model.ts`
- 模型目录：`dashboard/packages/tutorial/src/shenlun-method-models/<paperId>/<questionId>.json`
- 构建脚本：`dashboard/scripts/build-shenlun-method-models.ts`
- 构建产物（gitignored）：`dashboard/content/shenlun/method-models/{manifest.json,<paperId>/<questionId>.json}`

模型按 `questionKey` 引用题库；题干、材料、参考答案、rubric 与证据不复制第二份。

### 2.2 字段

| 字段 | 作用 |
|---|---|
| `audit.chunks` | 题干切块（动词/名词/范围/要求/分值），提交审题后逐块解释 |
| `audit.expected` | 题型、对象、范围、答案形式、句数区间、要点数区间 |
| `candidates` | 真实材料候选句；正向候选带 `pointId`，干扰项带 `trap` |
| `buckets` | 参考归并：桶名、理由、候选、材料顺序、对应采分点 |
| `shapes` | 双版本（小马哥/白鹭）或单版本（`single`）结构、句式、字数、风险、适用场景 |
| `referenceAnchors` | 每个采分点在参考答案里的连续原句 |
| `checks` | 总括句规则、概括词字数、单句上限、形式要求、水词、公文 `formatChecklist` |
| `nextQuestions` | 同题型迁移题 |

### 2.3 单版本与公文

- 题库只有一版参考答案时，`shapes` 必须只有 1 条 `version:"single"`；复盘只显示一列「参考答案（单版本）」，明确「不伪造小马哥/白鹭第二版」。
- 题库有多版答案时，`shapes` 必须同时有小马哥/白鹭两条；否则构建失败。
- `questionType:"公文写作"` 的模型必须带 `checks.formatChecklist`，至少一个 `required` 项；只做关键词/首行/称谓/分条/结束语提醒，不判格式分。

### 2.4 校验

构建期强制：

- `audit.chunks.join("") === question.prompt`
- 每个 `paragraphId` 存在，`quote` 是段落连续原文（空白归一化）
- 每个 `pointId` / `referenceId` 存在
- 每个 rubric point 恰好被一个桶覆盖；正向候选落在对应桶；干扰项不进桶
- 结构必须覆盖全部桶；单版本/双版本与题库答案数一致
- 参考答案锚点是该参考答案的连续原文
- 模型 `questionHash` 与题库 manifest / 现场重算一致；不一致时工作台拒绝加载

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"
npm run shenlun:method:build
npm run shenlun:method:build -- --dry-run
npm run shenlun:method:audit -- --strict
npm run shenlun:method:scaffold -- --question=jiangsu-a-2024/q1 --dry-run
```

## 3. 五个阶段

| 阶段 | 用户动作 | 反馈 |
|---|---|---|
| 审题 | 点题干切块；填题型/对象/范围/形式/分值/字数 | 逐项对照 + 本题审题陷阱；对象/范围/形式/分值/字数都从当前模型与题库单题元数据推导；**用户填的答案形式会带到成句阶段**，与模型参考冲突时显式提示 |
| 找点 | **先从材料里自己贴 1–3 句**；再展开候选句做第二遍核对；标角色/信号 | 提交后显示命中条数、覆盖采分点、误选/正确排除、未选证据；自选要点与候选句对照（命中/模型未收录）；审题范围外的候选标「范围外」；角色标错/未标角色/信号词弱校验 |
| 归并 | 新建组、起概括词、把候选/自选要点移进组、排序 | 概括词材料依据检查；与参考桶对照拆/并/漏/多；公文格式空桶按组名匹配；提示按题型切换；自选要点不参与参考 diff |
| 成句 | 每组写一句/一段；组装答案 | 概括词字数/材料依据（公文结构标签跳过）、单句上限、总字数、总括句、水词、形式；公文格式自检；编辑器标题/占位按题型切换；显示 85%–95% 软目标与每组字数预算 |
| 复盘 | 逐点标覆盖/部分/遗漏；选 A–H 错因 | 覆盖点数、我的答案/参考列对照、结构差异、完整参考答案、同类题标签；**系统预判 + 建议错因 + 下一步动作**；显式同步错因；已收录错因可显式「再次出现 +1」 |

「覆盖 3/5 点」是自评计数，不是得分；不显示百分比、正确率、掌握度或预测分。

## 4. 检查规则

- 概括词材料依据：先看整词是否在本题材料出现；否则按二字片段覆盖率 ≥60% 判断（材料常是「沉浸式展陈」，概括词压成「沉浸展陈」）。
- 公文的结构标签（格式/收束）不是概括词，跳过 4–8 字与材料来源检查；改由 `formatChecklist` 检查标题/称谓/分条/结束语。
- 单条超过 `maxSentenceChars`：提醒可拆，不自动改；公文放宽到 80 字。
- 总字数同时显示上限与 85%–95% 软目标区间；只提示，不硬性扣分。
- 总括句：归纳概括 `forbidden`；综合分析 `required`；只提醒，不判分。
- 一段话：检测换行与序号/分条标记。
- 公文格式：关键词命中只说明「检测到」，不代表格式分满分。
- 复盘预判：用本点概括词与句子的二字片段覆盖率分「可能覆盖/部分/遗漏」，再叠加字数/水词/总括句/形式冲突信号；只作提示，不自动写判定。
- 自选要点：必须是对应段落连续原文；只参与分组/成句，不参与参考骨架 diff。

## 5. 本机状态与闭环

- 工作台：`kg:shenlun-method-workbench:v1`，按 `questionKey` 隔离；与 `kg:shenlun:v1`、`kg:shenlun-method-guide:v1`、自测进度完全隔离；已加入备份信封第 9 个 key。
- 自选要点：`find.picks[].manual = { paragraphId, quote }`，可选字段；旧数据没有该字段仍合法；不升 schemaVersion。
- 独立完成：`find.hintLevel`/`group.hintLevel` 都为 0 才算独立完成；完成卡显示「独立完成/用提示完成」。
- Handoff：`kg:shenlun-draft-handoff:v1`，**sessionStorage**，TTL 10 分钟、5000 字上限、一次性消费；不加入备份 key。
  - 工作台「去作答页填入草稿」写入；作答卡初始化时读取。
  - 已有草稿不覆盖，只提示「本题已有草稿」；不自动提交；不生成 attempt。
- 错因同步：`kg:shenlun-hub:v1:errors`，只读汇总 + 用户显式点击「同步未收录错因」。
  - 只取 `partial/missed` 且有有效 A–H 代码的点；同 code 去重。
  - 只新增未收录 key；不传 cause/note、不自动增加 occurrences。
  - 已收录 code 可点「再次出现 +1」：复用 `confirmShenlunHubErrorRecurrence`，同一题同一 code 只允许一次，记在 `review.recurrenceMarks`；刷新/重复点击不累加。
- 工作台阶段不生成 attempt；去作答页提交后才进入正式作答统计。

## 6. 给定资料阅读器

共享组件：`apps/web/src/components/shenlun/shenlun-material-reader.tsx`

- 默认全文；本步焦点段落用 accent 左线 + 浅底标出；支持「只看本步」淡化非焦点。
- 同一段只渲染一次；保留 `data-shenlun-annotation-paragraph`、`data-guided-paragraph`、`data-shenlun-evidence` 等兼容锚点。
- 正文 `text-sm leading-7`（14px/28px），随阅读器 `--reader-scale` 缩放；不再使用固定 12px 材料正文。
- 批注、证据高亮、材料导航复用同一层；批注仍只存 `kg:shenlun-annotation:v1`。
- 布局：窄屏「看材料 / 本步作答」双标签；≥1800px 才在方法页并排。工作台在 ≥1536px 并排，窄屏先步骤后材料。

## 7. 验证

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"
node --test apps/web/src/lib/shenlun-method-workbench-learning.test.ts
node --test apps/web/src/lib/shenlun-workbench-coaching.test.ts
node --test apps/web/src/lib/shenlun-draft-handoff.test.ts
node --test apps/web/src/lib/shenlun-error-sync.test.ts
node --test apps/web/src/lib/shenlun-audit-feedback.test.ts
npm run typecheck
npm test
npm run build
npm run shenlun:method:build
npm run shenlun:method:audit -- --strict
npm run verify -- --only=SBM
npm run verify -- --only=SLM,SBL,SLX,SBM
npm run e2e:shenlun-guided -- --base=http://127.0.0.1:3108 --out=/tmp/e2e-guided.json
npm run e2e:shenlun-annotation -- --base=http://127.0.0.1:3108 --out=/tmp/e2e-annotation.json
npm run e2e:shenlun-workbench -- --base=http://127.0.0.1:3108 --out=/tmp/e2e-workbench.json
```

当前基线（2026-11-20，M66）：`npm test` 994/994；`npm run build` 通过；SBM 9/9（20 模型）；SLM 30/30；`e2e:shenlun-workbench` 70/70；SBL 12/12。

SBM 断言：

| id | 内容 |
|---|---|
| SBM-01 | 20 个模型产物完整 |
| SBM-02 | 逐模型校验（chunks/quote/point/bucket/shape/anchor） |
| SBM-03 | questionHash / rubricVersion 对齐 |
| SBM-04 | 工作台入口与路由（20 个 questionKey） |
| SBM-05 | 无正向分数口径 |
| SBM-06 | 模型无自动判分字段 |
| SBM-07 | 本机备份包含工作台 key |
| SBM-08 | 20 模型题型计数（归纳 4 / 分析 5 / 公文 11）、单版本/双版本、公文格式清单 |
| SBM-09 | 逐点候选与锚点覆盖（hard：点无候选/无锚点；soft：候选<2、无干扰项等） |

## 8. 已知限制

- 提出对策仍是 0 题：不建空模型，保留 `slm-08`「暂无提出对策真题」；等完整题源（prompt+全部材料+参考答案+可拆证据）再补。
- 浙江 5 篇作文 `answerNote` 仍为空；2025 江苏 Q3 格式点 legacy 未动（改 label 会破 `questionHash`）。
- 错因同步只做「只读汇总 + 显式新增/显式复发」；不做自动同步、来源标注、自动复发累计、撤销联动。浙江 A–H 错因编码仍未定义。
- 公文格式检查是关键词启发式，可能漏检/误检；只作提醒，不判分。
- Handoff 只在同标签页有效；关闭标签页/超过 10 分钟失效；不跨设备。
- 概括词二字片段检查是启发式，可能放过部分自创词，也可能对极短材料偏严。
- 方法页 ≥1800px 才并排；1280–1799px 使用双标签，避免两栏被压到 300px。
- 工作台目前 20 个模型（江苏 10 / 浙江 10）；浙江 8 个新模型全部只有一版参考答案，`shapes:"single"`，复盘只显示一列参考，不伪造第二版。
- 浙江 2021 Q1 参考 254 字 > 题干 250 字；p1 总括点在参考中没有独立句，模型标 `summarySentence:"optional"`，不因未写总括判遗漏。
- 浙江 2023 Q1 的 p1 与 p5 都涉及结尾；模型口径 p1 只查称谓/开场感谢，结尾号召/致谢归 p5，避免重复计分。
- 浙江 2024 Q1 题干未写「题目自拟」，但 rubric 要求自拟标题；模型按 rubric 要求标题，并在 commonTraps 提示口径差异。
- 江苏仍有 12 道小题未建模型（归纳 2 / 分析 4 / 公文 6），目录覆盖行会提示「去题库看未建模型的题」；浙江 5 篇大作文不在工作台，去大作文模块。
- 目录页筛选已写 URL；同类题有模型时直达工作台，无模型时去作答页。
- 审题对象/范围判断是二字片段覆盖率与材料序号解析的启发式；同义改写可能被判「接近」而非「对上」。
- 找点统计的「覆盖采分点」只看是否选中该点的任一正向候选，不代表答案已写好；复盘覆盖仍由用户逐点自评。
- 自选要点不参与参考骨架 diff；纯自选桶不会出现在「和参考归并比一比」里。
- 复盘预判是关键词覆盖率启发式，可能把同义改写判成「可能遗漏」，最终以用户判断为准。
