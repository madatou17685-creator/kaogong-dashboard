# 申论浙江省考 A 类接入任务书

> 版本：v1.0（2026-11-12）  
> 状态：已完成（M30.1 / M30.2 / M31 / M32 / M32.5，2026-11-12）
> 任务编号：M30–M32  
> 适用仓库：`/Users/faust/Documents/考公必胜！`  
> 代码根：`/Users/faust/Documents/考公必胜！/dashboard`  
> 浙江资料源（只读）：`/Users/faust/Downloads/考公资料/浙江省考申论A类_近五年`  
> 目标：把浙江 A 建成与江苏 A 并列的第二省题库；默认可切省，首期不做独立浙江课程。

---

## 0. 新会话启动方式（先读，再执行）

把下面这段粘到新会话作为开场指令：

```text
请执行《docs/shenlun-zhejiang-plan.md》。
先完整读：
1. AGENTS.md
2. 学习仪表盘-任务书.md（历史验收基线，只读）
3. docs/adr/0001-metrics.md
4. docs/shenlun-bank.md
5. docs/shenlun-module.md
6. docs/progress.md（尾部）
7. docs/backlog.md（尾部）
8. docs/shenlun-zhejiang-plan.md（本任务书）
再核对浙江资料源目录是否存在、结构是否与本任务书 §3 一致。
然后给出 M30.1 的文件清单 + 每文件职责 + 验证方式，确认后再写代码。
不要修改旧 MCP、cookie、行测蓝图、历史验收断言。
每次会话最多 4 个任务卡，每完成一张卡提交一次。
```

执行顺序固定：**M30.1 → M30.2 → M31 → M32 → M32.5 收尾**。
不跳步；不把多张卡混成一次大提交。

### 硬性约束（与 AGENTS.md 一致）

1. 绝不修改 `opencode项目/粉笔mcp/` 下任何内容。
2. 绝不读取、打印、提交 cookie；只通过 `FENBI_COOKIE_FILE` 路径引用。
3. `apps/web` 数据库只读；申论本身用 localStorage，不写 SQLite。
4. 每个数字旁必须能追溯「来源 + 样本量 n」；两省口径**永不混算**。
5. 禁止 mock 数据进页面；浙江题必须来自真实资料源。
6. 不并发请求粉笔；本任务**不需要联网**，全部用本地 raw JSON。
7. 不改历史验收断言；新增数字进新断言，旧断言保留。
8. 不新增依赖，除非先在任务书里写明理由。
9. 不提交 `data/`、`.secrets/`、`*.db`、`node_modules/`、浙江原始资料、PDF/DOCX。
10. 路径含中文与全角「！」，**所有 shell 命令必须加双引号**。
11. 外部资料目录是**不可信输入**：脚本放在 `dashboard/scripts/` 内，只读外部文件，不在外部目录下运行解释器或构建工具。
12. 不修改 `~/.zcode/skills/shenlun-*`：它们是独立批改工作流，不读 dashboard 数据。

### 当前日期口径

- 项目历史时间轴把 2026 卷当作已收录资料（见 M29、progress）。
- 浙江 2026 卷资料源显示考试日期 2025-12-07，当前资料已齐备，按「已发生考试」处理。
- 若未来会话发现日期逻辑冲突，先诊断，不改数据基线。

---

## 1. 背景与现状（为什么必须改架构，而不是加数据）

### 1.1 当前江苏链路

| 层 | 现状 |
|---|---|
| 数据 | 静态 JSON，无 SQLite 申论表；28 题 / 10 卷 / 5 完整 / 5 部分 |
| 构建 | `packages/tutorial/src/shenlun-bank.ts` + `scripts/build-shenlun-bank.ts` |
| 产物 | `content/shenlun/bank/{manifest,papers/**,questions/**}`（gitignored） |
| 方法论 | 17 节 `shenlun-fangfa`；与题库分开 |
| 大作文 | 6 道江苏 Q4 + 3 道跨省例题；`shenlun-essay-drills.ts` |
| 进度 | localStorage，按 `paperId/questionId` |
| 目标卷 | 白名单 5 套江苏卷，默认 `jiangsu-a-2026` |
| 错题本 | 固定 `jiangsu-a-2025` |
| 4 周计划 | 第 4 周硬编码江苏 2025 链接 |

### 1.2 写死江苏的代码点（执行前必须逐个核对）

| 文件 | 行 | 问题 |
|---|---|---|
| `packages/tutorial/src/shenlun-build.ts` | 151–152, 682–685 | `examType: "江苏省考"` 字面量；parser 只收江苏 |
| `packages/tutorial/src/shenlun-bank.ts` | 28–34, 43–44, 267, 290–291, 575–576 | 题号只 `q1–q4`；`examType/paperCategory` 写死；ordinal 上限 4 |
| `packages/tutorial/src/shenlun-bank-io.ts` | 32–33 | `QUESTION_ID_PATTERN = /^q[1-4]$/` |
| `apps/web/src/lib/shenlun-target-paper.ts` | 9–18, 63–83 | 白名单只有 5 套江苏卷；默认 2026 |
| `apps/web/src/components/shenlun/hub-page.tsx` | 363, 463, 471, 603, 828 | 文案/链接写死江苏 2026、28 题 |
| `apps/web/src/components/shenlun/paper-overview.tsx` | 25–30, 191 | 完整卷 = 4 题齐全 |
| `apps/web/src/lib/shenlun-bank-next-action.ts` | 88, 199, 267, 347, 379 | 文案 `江苏 A` |
| `apps/web/src/lib/shenlun-bank-stats.ts` | 94–230 | 聚合所有题，不分省 |
| `packages/tutorial/src/shenlun-fangfa/checklists.ts` | 35, 227–248 | 错题本/计划写死 `jiangsu-a-2025` |
| `packages/tutorial/src/shenlun-fangfa/guided-practice.ts` | 114–1453 | 7 条带做全指江苏题 |
| `packages/tutorial/src/shenlun-essay-drills.ts` | 138–467 | 6 条 drills 全江苏 Q4；`drillId = year` 会撞车 |
| `scripts/checks/shenlun-bank.ts` | 93–147, 468–522 | 28/10/5、2026 四题、公文 8、作文 6、部分卷 5 断言 |

> 执行时先 `grep -rn "江苏" dashboard/apps/web/src dashboard/packages/tutorial/src dashboard/scripts`，确认没有遗漏；本表不替代实际搜索。

### 1.3 为什么不能直接塞 15 题进现有题库

- 浙江 A 每卷 **3 题**，江苏 **4 题**；按 4 题判定会把浙江全标为「部分卷」。
- 浙江 2026 答案来自粉笔官方导出，江苏 2026 是公开解析；SBL-08 的「2026 必须 public-analysis」会误伤。
- 同一年份两省题会混入 `?year=2025` 筛选；28 题分母会被污染。
- 大作文 drills 的 `drillId` 用年份，两省同年会冲突。
- 目标卷白名单会把浙江整卷会话忽略。

---

## 2. 目标与非目标

### 2.1 目标（首期范围）

- 浙江 A 作为**并列第二省**接入；`/shenlun` 顶部可切省。
- 5 套浙江卷、15 题全部进入题库与整卷：材料同屏、作答、参考答案、逐点自评、整卷会话。
- 5 道浙江 Q3 大作文进入提纲/模板/成文训练。
- 浙江考情卡：卷面结构、题型分布、与江苏差异、2022 缺卷说明。
- 两省统计、进度、目标卷、错题本完全隔离。
- 江苏现有 28/10/5 基线与 questionHash 不变。

### 2.2 非目标（记 backlog，不做）

- 浙江独立 17 节方法论课程、浙江专属带做、浙江 4 周计划。
- 补造 2022 浙江卷；不用其他省份卷冒充。
- 完整作答解析（demonstrate）逐段上屏；首期只入库到源文件备注/后续扩展。
- 修改 `/tutorials/shenlun*` 2025 江苏单卷教程。
- 修改行测蓝图、目标考试、站点级「江苏 A」品牌文案。
- 修改 `~/.zcode/skills/shenlun-*`。
- 跨省合计能力分、申论正确率、预测分。

### 2.3 默认决策（已为用户选定，可在执行前改）

| 决策点 | 取值 |
|---|---|
| 浙江定位 | 并列第二省；默认视图仍是江苏 |
| 首期范围 | 题库 + 整卷 + 逐点自评 + 大作文专项 + 考情卡 |
| 入口 | Hub 顶部切省；子页 `?province=`；不带参数 = 江苏 |
| 采分点 | 15 题全部按江苏同标准：逐点 + 材料证据 100% 命中 |
| 方法论 | 两省共用 17 节；浙江视图标注「带做示例为江苏卷」 |

---

## 3. 浙江资料源审计（执行前必须先跑一遍）

### 3.1 目录结构

```
浙江省考申论A类_近五年/
├── README.md
├── raw/                       粉笔原始 JSON（唯一机器可读源）
│   ├── 2021_102329.json
│   ├── 2023_209063.json
│   ├── 2024_4508683.json
│   ├── 2025_6758563.json
│   └── 2026_5254748.json
├── 答案与解析/                 DOCX / PDF / 完整版.md（人工核对用）
└── 试卷PDF/                   打印用；不入库
```

### 3.2 卷面事实（以 README + raw 为准）

| 年份 | 考试日期 | 材料数 | 题量 | 总分 | 主题 |
|---|---|---|---|---|---|
| 2026 | 2025-12-07 | 9 | 3 | 100 | 电力发展 |
| 2025 | 2024-12-08 | 10 | 3 | 100 | 服务业 |
| 2024 | 2023-12-10 | 7 | 3 | 100 | 杭州亚运会 / 后亚运 |
| 2023 | 2022-12-17 | 7 | 3 | 100 | 青年就业 |
| 2021 | 2021-01-17 | 9 | 3 | 100 | 科技创新 |

- **2022 缺卷**：粉笔题库无浙江 A 2022，合集以 2021 补足五套。
- **2024 第 3 题**：粉笔未提供「规范词积累」；其余题均有。
- 答案配图未导出，文字答案完整。
- 使用范围：个人学习，不传播、不商用。

### 3.3 raw JSON 结构（已实测）

```text
root: { card, materials, name, solutions }
name: "2026年浙江省公考《申论》题（A卷）"
materials[]: { accessories, content, globalId, id, tikuPrefix }
  content: 富文本 AST 字符串；children[].name === "p" 为自然段
solutions[]: { accessories, content, correctAnswer, globalId, id, keypoints,
               quizId, solution, solutionAccessories, source, tikuPrefix, type }
  accessories[0]: { blankType, materialIndexes, score, title, type, wordCount, ... }
  solutionAccessories[]: label = "reference" | "demonstrate" | "zstz"
```

每卷 `materials.length` 与 `solutions.length`：

```text
2021: 9 材料 / 3 题
2023: 7 材料 / 3 题
2024: 7 材料 / 3 题
2025: 10 材料 / 3 题
2026: 9 材料 / 3 题
```

### 3.4 题型映射（人工判定，不靠 keypoints 自动分类）

| 年份 | Q1（20 分） | Q2（30 分） | Q3（50 分） |
|---|---|---|---|
| 2026 | 公文写作（简报） | 公文写作（短评） | 综合写作 |
| 2025 | 公文写作（约稿） | 公文写作（短评） | 综合写作 |
| 2024 | 公文写作（微评论） | 公文写作（公众号文章） | 综合写作 |
| 2023 | 公文写作（座谈会发言） | 公文写作（短评） | 综合写作 |
| 2021 | 归纳概括 | 综合分析 | 综合写作 |

合计：归纳 1 / 分析 1 / 公文 8 / 综合 5。

> 若执行时人工复核认为某题应改类，必须在任务书 §9 记录理由；不得为凑数改类。

### 3.5 审计命令（只读，不修改外部目录）

```bash
ls -la "/Users/faust/Downloads/考公资料/浙江省考申论A类_近五年"
cat "/Users/faust/Downloads/考公资料/浙江省考申论A类_近五年/README.md"
jq -r '"\(.name) | materials=\(.materials|length) | solutions=\(.solutions|length)"' \
  /Users/faust/Downloads/考公资料/浙江省考申论A类_近五年/raw/*.json
```

预期：5 个 raw 文件，材料/题量与 §3.2 一致；缺文件或数量不符时**停止执行并报告**，不要继续造数。

---

## 4. 数据契约设计（M30.1 的蓝图）

### 4.1 新增省份维度

在 `packages/tutorial/src/shenlun-bank.ts` 新增：

```ts
export const SHENLUN_BANK_PROVINCES = ["jiangsu-a", "zhejiang-a"] as const;
export type ShenlunBankProvince = (typeof SHENLUN_BANK_PROVINCES)[number];

export const SHENLUN_BANK_PROVINCE_META: Record<
  ShenlunBankProvince,
  {
    examType: "江苏省考" | "浙江省考";
    paperCategory: "A类";
    label: string;           // "江苏 A" / "浙江 A"
    shortLabel: string;      // "江苏" / "浙江"
    expectedQuestionIds: readonly string[];  // q1..q4 / q1..q3
    defaultPaperId: string;  // jiangsu-a-2026 / zhejiang-a-2026
  }
>;
```

### 4.2 类型扩展

| 类型 | 新增字段 |
|---|---|
| `ShenlunBankPaperSource` | `province: ShenlunBankProvince` |
| `ShenlunBankPaper` | `province` |
| `ShenlunBankQuestion` | `province`；`examType` 放宽为两省字面量联合 |
| `ShenlunBankManifestPaper` | `province` |
| `ShenlunBankManifestQuestion` | `province` |
| `ShenlunBankManifest.counts` | `byProvince: Record<ShenlunBankProvince, ProvinceCounts>` |

`ProvinceCounts` 与现有 `counts` 同形：`papers / questions / completePapers / partialPapers / byQuestionType / byYear / evidence`。

### 4.3 关键函数

- `expectedQuestionIds(province)`：替代 `SHENLUN_BANK_EXPECTED_QUESTION_IDS`。
- `sliceShenlunBankManifest(manifest, province): ShenlunBankManifest`：返回只含该省卷/题的视图，`counts` 用该省值。供所有页面统计使用。
- `buildShenlunBankPaper`：`complete` 按该省 `expectedQuestionIds` 判定。
- `parseShenlunBankQuestionSource` / `buildShenlunBankQuestion`：ordinal 上限放宽到 9，仍校验 `questionId === q${ordinal}`。
- `parseShenlunPaper`：`examType` 接受 `["江苏省考", "浙江省考"]`。

### 4.4 ID 与存储

- 浙江 `paperId = zhejiang-a-YYYY`，`questionKey = zhejiang-a-YYYY/qN`。
- 现有 localStorage 键按 `paperId/questionId`，天然隔离；**不迁移、不清空**。
- 目标卷按省分键：
  - 江苏继续 `kg:shenlun-hub:v1:target`（兼容旧数据）。
  - 浙江新增 `kg:shenlun-hub:v1:target:zhejiang-a`。
- 错题本 key 不变，但查询按省选卷；江苏仍 2025，浙江默认 2026。
- 大作文训练/提纲/模板/批注都按 `questionKey`，不新增省字段到存储。

### 4.5 统计口径（铁律）

- 所有 KPI 先 `sliceShenlunBankManifest`，再 `buildShenlunBankStats`。
- 不出现「合计 43 题」作为学习分母；合计只允许出现在运维/文档。
- `?year=` 在省内过滤；跨省同年不混。
- 大作文分母：江苏 6，浙江 5。
- 方法论 17 节为共用资源，不计入省份题库分母。

---

## 5. 任务卡

> 每张卡都必须满足 AGENTS.md 的 DoD：代码落盘、build 通过、无新增 any、可复现验证命令 + 真实输出、断言进 verify、progress 追加一行、范围外记 backlog。
> 每张卡单独提交；message 用 `feat(m30.1): ...` 等形式。

### M30.1 数据契约多省化（零内容新增，先证零回归）

> 状态：完成（2026-11-12）
> 已完成：province 进入 schema（source / paper / question / manifest）；`expectedQuestionIds(province)`；`counts.byProvince`；`sliceShenlunBankManifest`；题号上限 q1–q9；构建器按省校验 index/卷；`index.json` 10 条与 10 份卷文件各 +1 行 `province`；新增 SBL-09（省份契约与江苏零回归），SBL 9/9；28 题 / 10 卷 / 5 完整 / 5 部分与 2025 四题 hash 不变。
> 遗留问题：① `docs/shenlun-bank.md` 仍写「SBL 8 条」与 q1–q4 说明，按计划留到 M32.5 统一更新；② SBL-09 当前锁定「浙江 0」，M30.2 接入后需同步改为两省非零断言（原 SBL-09/10 已顺延为 SBL-10/11）；③ 构建器暂未校验 `paperId` 前缀与 province 一致，已记 backlog。

**目的**：在不加入浙江内容的前提下，把省份变成 schema 字段，并证明江苏 28/10/5 与 questionHash 完全不变。

**改动文件**

- `packages/tutorial/src/shenlun-build.ts`：`ShenlunPaper.examType` 放宽；parser 接受两省。
- `packages/tutorial/src/shenlun-bank.ts`：新增 province 常量/类型/元数据；`expectedQuestionIds`；`sliceShenlunBankManifest`；manifest `byProvince`；ordinal 上限 9。
- `packages/tutorial/src/shenlun-bank-io.ts`：`QUESTION_ID_PATTERN = /^q[1-9]$/`；校验 province。
- `scripts/build-shenlun-bank.ts`：synthetic 校验按 `paper.province` 取 examType；index 读取/校验 province；2025 保真仍只作用于 `jiangsu-a-2025`。
- `packages/tutorial/src/shenlun-bank/source/index.json`：每条加 `"province": "jiangsu-a"`。
- `packages/tutorial/src/shenlun-bank/source/papers/jiangsu-a-*.json`：每份加 `"province": "jiangsu-a"`。
- `packages/tutorial/src/shenlun-bank/source/questions/jiangsu-a-*.json`：可不加 province（从 paper 派生），若加则必须与 paper 一致。
- 相关测试 fixture：`packages/tutorial/src/shenlun-bank.test.ts`、web 测试里的 manifest 夹具补 province。
- `scripts/checks/shenlun-bank.ts`：新增 SBL-09（省份契约与江苏零回归），SBL-01–08 不改。
- `scripts/verify.ts`：注册 SBL-09，分组数 SBL 8→9、总数 340→341。

**禁止**

- 不改 `source/paper.json` 的 2025 内容；不改任何 question 的 hash 相关字段。
- 不改 SBL 现有 8 条断言。
- 不加浙江内容。

**验证（必须真实输出）**

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"
npm run shenlun:bank:build -- --dry-run
npm run shenlun:bank:build
npm run verify -- --only=SBL
npm test
npm run typecheck
npm run build
```

**通过标准**

- manifest 仍 28 题 / 10 卷 / 5 完整 / 5 部分；题型 5/8/9/6。
- 2025 四题 hash 与 `docs/shenlun-bank.md` §7 完全一致：`727c4ba9bf21`、`a2e6f2224cb9`、`cf982044bdcd`、`3d66ce574492`。
- SBL 9/9；typecheck 0；build 通过。
- `git diff` 不含浙江内容，不含 question 内容变更。

**提交**：`feat(m30.1): parameterize shenlun bank by province`

---

### M30.2 浙江 5 卷 15 题接入

> 状态：完成（2026-11-12）
> 已完成：5 卷 / 15 题 / 材料 42 份 215 段入库；题干、要求、分值、字数、材料范围、参考答案逐题对照 raw 与 `完整版.md`；2025/2026 Q3 保留参考答案一/二；采分点 85 个、证据 139 条全部命中；SBL 11/11；江苏 28/10/5/5 与 2025 四题 hash 不变。
> 遗留问题：① `demonstrate`（作答解析）与 `zstz`（规范词）本卡只用于人工拆条，未入库、未上屏，已记 backlog；② `docs/shenlun-bank.md` 仍写 SBL 8 条与 q1–q4，留 M32.5 统一更新；③ 旧 UI/E2E 仍按江苏旧数字，M31 再按省适配。

**目的**：把真实浙江资料转为与江苏同标准的作者态 JSON，构建进题库。

**新增文件**

- `scripts/import-zhejiang-bank.ts`：一次性导入器，只读外部目录；默认 dry-run；空 rubric 骨架只写 `--out-dir` 临时目录。
- `scripts/import-zhejiang-bank.test.ts`：导入器纯函数测试（10 条，不依赖外部资料目录）。
- `packages/tutorial/src/shenlun-bank/source/papers/zhejiang-a-{2021,2023,2024,2025,2026}.json`
- `packages/tutorial/src/shenlun-bank/source/questions/zhejiang-a-YYYY-q{1,2,3}.json`（15 份）
- `packages/tutorial/src/shenlun-bank/source/sources.json`：新增 `provinces` 分组，记录浙江来源、raw 文件清单、2022 缺卷与权利说明。
- `source/index.json`：追加 5 条浙江记录（最后写入，15 题完整后才登记）。

**导入器输入/输出契约**

```text
输入：--source-dir "<浙江资料目录>"
      --dry-run（默认）：打印逐卷/逐题审计表，并与已入库题逐项比对 raw
      --write --out-dir "<临时目录>"：生成 papers + questions 骨架（rubric 为空）
      --write（无 --out-dir）：校验 15 题已完整后，写 papers / sources / index 到正式 source
输出：papers/*.json、questions/*.json（staging）、index.json 的浙江片段、sources.provinces、审计报告
```

**正式 source 的门槛**：`--write` 正式模式先逐题校验 rubric ≥3 点、每点证据非空、作文 5 维、prompt/requirements/wordLimit/maxScore/materialIds/references 与 raw 一致；任一失败即中止，index 不写。空骨架只允许落在显式 `--out-dir`。

**导入规则**

1. 材料：解析 `materials[].content` 的富文本 AST；取 `children[].name === "p"` 的文本节点为自然段；`materialId = m1..mN`，`paragraphId = mX-pY`；`ordinal` 保持原资料序号；`label = 给定资料 N`；`title` 可 null。
2. 题干：`solutions[].content` 提取纯文本，去掉粉笔加粗/下划线标记；与 `完整版.md` 对照。
3. 要求：`accessories[0]` 与 md「要求」段合并成 `requirements[]`。
4. 字数：**以题干与作答要求原文为准**；`accessories[0].wordCount` 只作交叉审计线索（实测普遍为原文上限 +10，大作文为 1300 vs 1000–1200），不得直接当上限。`不超过N字` → `max`；`N~M字` / `N-M字` → `min/max`；`label` 保留原文写法（2021 为 `1000~1200字`，其余年份为 `1000-1200字`）。
5. 分值：`score` → `maxScore`。
6. 材料范围：`accessories[0].materialIndexes` 是材料 `id`（不是 globalId），映射到卷内 ordinal 后生成 `m1..mN`；再用题干「根据资料X」交叉校验；作文用全卷材料池。
7. 参考答案：`solutionAccessories[label=reference]` 只取答案正文。小题「参考答案说明」→ `answerNote`，不混入 `answerText`；作文截掉「文章分析」；2025/2026 Q3 含「参考答案一/二」时拆成 `q3-r1` / `q3-r2`，签名档不入库。全部 `organization = 粉笔题库`、`sourceKind = institution`、`independence = same-source`、`referenceGroup = fenbi`、`reviewed = true`、`sourceUrl = null`，`notes` 区分一/二。
8. 解析/规范词：`demonstrate`（作答解析）与 `zstz`（规范词）本卡只用于人工复核与拆采分点，**不写入 answerNote、不新增 schema 字段、不上屏**；2024 Q3 无规范词，如实缺省。后续是否上屏记 backlog。
9. `source`：`volume = "浙江A真题"`，`sourceQuestionLabel = 第N题`，`answerOrigin = "fenbi"`，`answerOriginNote = null`。
10. `rightsNote`：「粉笔题库（已登录账号导出）参考答案与解析；仅个人本地学习，不公开、不分发。」

**人工复核清单（15 题逐题打勾）**

- [x] 2021 q1 / q2 / q3
- [x] 2023 q1 / q2 / q3
- [x] 2024 q1 / q2 / q3
- [x] 2025 q1 / q2 / q3
- [x] 2026 q1 / q2 / q3

每题必须确认：题干逐字、要求、字数、分值、材料范围、参考答案完整、题型分类、采分点与证据。

> 复核结果（2026-11-12）：15/15 已逐题对照 raw 与 `完整版.md`；题干、要求、分值、字数、材料范围一致，未发现实质差异。

**采分点标准（与江苏一致）**

- 公文题首点 `格式：...`；2026 Q1 简报含标题+正文，无落款；2023 Q1 发言含称谓+正文+结束语；短评含标题+正文。
- 每题 1 个总括/格式点 + 3–6 个内容点；每点 ≥1 条材料原文证据；`quote` 必须连续命中。
- 综合写作 `reviewMode = "essay"`，固定 5 个 `essayCriteria`（e1–e5）：审题立意 / 标题开头 / 结构分论点 / 材料论证 / 语言卷面。
- 作文 `points` 只作立意线索，不折合计分。
- `answerNote` 提取「参考答案说明」；没有则 null，不编造。
- `title` 按「题型：主题」人工补齐，如「公文写作：浙江电力蝶变简报」。

**新增校验**

- `scripts/checks/shenlun-bank.ts`：
  - SBL-01 改用江苏切片：28 题 / 10 卷 / 5 完整 / 5 部分，题型 5/8/9/6。
  - SBL-02 不变；SBL-04/06 覆盖全量 43 题。
  - SBL-08 的江苏特殊规则（2026 public-analysis 4 题、8 个新公文格式点、作文 6、部分卷 5）只在江苏切片执行；浙江 2026 为 `fenbi`，归 SBL-10。
  - SBL-09 改为两省非零：province/examType 全覆盖；江苏 10/28/5/5；浙江 5/15/5/0；两省之和 = 全量。
  - 新增 SBL-10：浙江 5 卷 / 15 题 / 5 完整 / 0 部分；题型 1/1/8/5；年份恰为 2021、2023–2026；每卷 3 题；无 2022；全部 `examType = 浙江省考`、`answerOrigin = fenbi`；作文 q3/50 分/5 维。
  - 新增 SBL-11：全量 15 卷 / 43 题 / 10 完整 / 5 部分；questionKey 跨省无重复；江苏 2025 四题 hash 与 `source/paper.json` 一致；证据总数动态打印且 100% 命中。
- `scripts/verify.ts`：注册 SBL-10/11；SBL 9→11，总数 341→343。

**验证**

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"
node --experimental-strip-types scripts/import-zhejiang-bank.ts \
  --source-dir "/Users/faust/Downloads/考公资料/浙江省考申论A类_近五年" --dry-run
node --test scripts/import-zhejiang-bank.test.ts
npm run shenlun:bank:build -- --dry-run
npm run shenlun:bank:build
npm run verify -- --only=SBL
npm test
npm run typecheck
npm run build
```

**通过标准**

- 构建器 0 错误；浙江 5 卷 / 15 题 / 5 完整 / 0 部分；题型 1/1/8/5；证据 139/139；全量 291/291。
- 全量 15 卷 / 43 题 / 10 完整 / 5 部分；江苏 28/10/5/5 与四题 hash 不变。
- SBL 11/11；无 TODO/待补充/空材料/空答案。
- `git status` 只包含源 JSON、导入器、校验、文档；不含外部资料、PDF/DOCX、临时骨架。

**提交**：`feat(m30.2): import zhejiang a shenlun bank`

---

### M31 省份视图与进度隔离

> 状态：完成（2026-11-12）
> 已完成：新增 `shenlun-province.ts`（URL 解析/回退、切片、切省链接裁剪、各省真实计数）与 `province-switch.tsx`；5 个路由读 `?province=`，江苏省略参数、浙江显式 `zhejiang-a`；Hub/bank/papers/paper-overview/单题按省切片，浙江年份 2021、2023–2026、题型 1/1/8/5、整卷 5×3，不出现 43 分母；目标卷按省 key（江苏旧 key 不变，浙江 `kg:shenlun-hub:v1:target:zhejiang-a`），完整卷集合由切片 manifest 派生；active/completed/target 跨省一律跳过；错题本按 paperId 只读隔离，浙江标注「错题录入待补」；4 周计划浙江不渲染并注明待补；方法论共用；SLX-10 按省修正、新增 SLX-11，SLX 11/11；新增 `e2e:shenlun-zhejiang` 129/129。
> 遗留问题：① 浙江错题本只读，录入入口仍绑定江苏 2025 A–H，留 M32 评估；② 浙江大作文专项/考情卡属 M32，Hub 入口已明确标注「浙江大作文专项待补」；③ `docs/shenlun-bank.md` 的 SBL 8 条/q1–q4 仍留 M32.5。

**目的**：让用户能切省学习，且两省统计/进度/目标卷互不污染。

**新增文件**

- `apps/web/src/lib/shenlun-province.ts`：解析 `?province=`、默认 `jiangsu-a`、导出 `ShenlunProvince`、标签、`buildProvinceHref`、切片封装。
- `apps/web/src/components/shenlun/province-switch.tsx`：顶部切省组件，显示各省题量。

**路由改造**

- `/shenlun`：读 `searchParams.province`；切片后传给 `ShenlunHubPage`。
- `/shenlun/bank`：新增 `readProvince`；链接保留 `province`。
- `/shenlun/papers`：按省过滤。
- `/shenlun/essay`、`/shenlun/essay/train`、`/shenlun/template`：按省过滤 drills/questions。
- `/shenlun/q/[paperId]/[questionId]`、`/shenlun/papers/[paperId]`：不需要 query；从 paperId 推 province，用于文案。

**组件改造**

- `hub-page.tsx`
  - 顶部渲染 `ProvinceSwitch`。
  - KPI、题型覆盖、当前整卷、下一步全部基于切片 manifest。
  - `2026 江苏 A 第一题`、`/shenlun/q/jiangsu-a-2026/q1`、`/shenlun/papers/jiangsu-a-2026` 改为按省默认卷生成。
  - 浙江视图显示考情卡；4 周计划块在浙江视图隐藏并注明「浙江计划待补」。
  - 错题本按省选卷：江苏 `jiangsu-a-2025`，浙江 `zhejiang-a-2026`；文案年份随卷。
- `bank-page.tsx` / `papers-page.tsx`：按省过滤；题型 chip 计数按省；年份只显示该省年份。
- `paper-overview.tsx`：`4 题齐全` 改为按 `paper.questionKeys.length`；缺题标签用 `missingQuestionIds`。
- `hub-question-list.tsx` / `hub-answer-workspace.tsx`：`江苏 A` 改为省份标签。
- `lib/shenlun-bank-next-action.ts`：5 处 `江苏 A` 改为省份标签。
- `lib/shenlun-target-paper.ts` + `use-shenlun-target-paper.ts`
  - 目标卷按省存储；旧江苏 key 兼容。
  - 完整卷 ID 从切片 manifest 派生，不再只认 5 个江苏常量。
  - 浙江默认 `zhejiang-a-2026`。
- `lib/shenlun-essay-view-server.ts`：支持按省加载综合写作题。

**存储兼容**

- 不迁移旧 key；旧江苏数据继续可读。
- 浙江新 key 与江苏不共享；切省不清空任何数据。

**新增 E2E**

`scripts/e2e-shenlun-zhejiang.ts` + `package.json` 增加 `e2e:shenlun-zhejiang`：

- `/shenlun?province=zhejiang-a`：标题含浙江 A；KPI 15 题 / 5 套 / 5 年。
- 切回江苏：28 题 / 10 年 / 5 套完整。
- `/shenlun/bank?province=zhejiang-a`：15 个唯一题目链接；题型 chip 1/1/8/5。
- `/shenlun/papers?province=zhejiang-a`：5 卷，每卷 3 题。
- `/shenlun/q/zhejiang-a-2026/q1`：材料、参考答案、采分点可见；自评可保存。
- 进度隔离：做一题浙江后切江苏，江苏 KPI 不变；浙江目标卷不影响江苏。

**验证**

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"
npm run typecheck
npm test
npm run build
npm run e2e:shenlun-bank
npm run e2e:shenlun-experience
npm run e2e:shenlun-zhejiang
npm run verify -- --only=SLX
```

**通过标准**

- 江苏旧 E2E 全绿；浙江新 E2E 全绿；0 console error / 0 非 GET / 0 外部请求。
- 不带 `province` 的 URL 行为与改造前一致。

**提交**：`feat(m31): add province switch and isolated progress`

---

### M32 浙江大作文专项与考情卡

> 状态：完成（2026-11-12）
> 已完成：`shenlun-essay-drills.ts` 增加 `province`，江苏 6 道 Q4 内容不动，新增浙江 5 道 Q3（`zj-2021/2023/2024/2025/2026`，全部引用真实题库参考答案，chunks/分论点/开头结尾/本题句全部逐字命中）；`shenlunEssayDrillByYear(year, province)` 必传省份。三个作文路由按 `?province=` 过滤 manifest 综合写作题与 drills，非法/跨省 `question` 回退当前省最新默认题（江苏 `jiangsu-a-2026/q4`、浙江 `zhejiang-a-2026/q3`），切省不带旧 question；江苏仍显示 3 道跨省例题，浙江不显示。新增 `shenlun-province-guide.ts` 浙江考情卡（5 卷/15 题/每卷 3 题/总分 100/20-30-50/题型 1/1/8/5/2022 缺卷/Q3 50 分 1000–1200 字/短评 4 题 n=15/复习建议），数字由 manifest 单测校验；江苏 Hub 不渲染。训练/提纲/模板存储继续按 questionKey 隔离，不迁移不清空。SLE 7/7、SET 9/9、SLT 6/6；全量 verify **311/355**；e2e zhejiang **252/252 · 21 步**；390/768/1440 responsive 12/12；浙江 4 页 a11y 0 失败。
> 遗留问题：① 浙江错题录入、浙江 4 周计划、独立浙江方法论仍属后续；② 2025 浙江训练从 q3-r2 四维范文中取前三维，第四维供成文替换，已在 note 写明；③ 短评 4 题为标题规则统计（n=15），不是官方题型分类；④ 模板/训练页选择题目只改客户端状态，未同步到 URL，深链需刷新前手动复制，已记 backlog。

**目的**：5 道浙江 Q3 进入大作文训练；浙江视图有明确考情导向。

**大作文 drills 改造**

- `packages/tutorial/src/shenlun-essay-drills.ts`
  - `ShenlunEssayDrill` 增加 `province: ShenlunBankProvince`。
  - `drillId` 改为唯一字符串：江苏保留 `2021..2026` 或加 `js-` 前缀（选一种并同步测试）；浙江用 `zj-2021` 等。
  - 新增 5 条浙江 drills：
    - 2021「梦想、创新、实干」（多主题）
    - 2023「就业选择」（双主题 AB 或单主题多维度，按袁东体系判定）
    - 2024「后亚运 / 数字乡村」（按题干主旨判定）
    - 2025「生产性服务业赋能新质生产力」（双主题 ABC 或单主题多维度）
    - 2026「电力自由带来产业竞争优势」（单主题多维度）
  - 每条必须填：`chunks`（`chunks.map(c=>c.text).join("") === prompt`）、`themeType`、`keywords`、`referenceId = q3-r1`、`referenceTitle/thesis/points`（quote 在该题参考答案中逐字命中）、`opening/ending`、`phraseIds`、`genre/genreReason`。
  - `findShenlunEssayDrill(questionKey)` 全局唯一；`shenlunEssayDrillByYear(year, province)` 加省参数。
- `apps/web/src/lib/shenlun-essay-train.ts`：统计按传入 drills 过滤；浙江分母 5，江苏 6。
- `essay-page.tsx` / `essay-train-page.tsx` / `template-workspace.tsx` / `essay-train-*-panel.tsx`
  - `6 道江苏 A`、`/6`、`江苏 A Q4` 全部改为按省/按 drill 派生。
  - 浙江 drills 指向 Q3；江苏仍 Q4。
  - 3 道跨省例题仍只在江苏视图展示，不计入浙江统计。
- `packages/tutorial/src/shenlun-essay-drills.test.ts`、`apps/web/src/lib/shenlun-essay-train.test.ts`：fixture 按省更新。

**考情卡**

- 新增 `packages/tutorial/src/shenlun-province-guide.ts`：
  - 5 卷结构、题量/分值、题型分布、与江苏差异、复习顺序、2022 缺卷说明。
  - 只陈述事实，不生成能力评分。
- Hub 浙江视图渲染「浙江 A 考情」卡；链接到公文专项、浙江作文专项。

**校验**

- `scripts/checks/shenlun-essay.ts`：江苏 6 道断言保留；新增浙江 5 道、两省 questionKey 不交叉。
- `scripts/checks/shenlun-essay-train.ts`：统计分母按省拆分（江苏 6 / 浙江 5）；跨省例题只读。
- `scripts/checks/shenlun-template.ts`：fixture 兼容浙江 Q3。

**验证**

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"
npm run verify -- --only=SLE
npm run verify -- --only=SET
npm run verify -- --only=SLT
npm test
npm run typecheck
npm run build
npm run e2e:shenlun-essay-train
npm run e2e:shenlun-zhejiang
```

**通过标准**

- 江苏 6 道、浙江 5 道各自完整；chunks/quote 全部命中。
- `/shenlun/essay?province=zhejiang-a` 只显示 5 张浙江卡。
- `/shenlun/essay/train?province=zhejiang-a&question=zhejiang-a-2026/q3` 可完成三步训练。
- 模板工坊可用浙江 Q3。

**提交**：`feat(m32): add zhejiang essay drills and exam guide`

---

### M32.5 文档、回归与收尾

> 状态：完成（2026-11-12）
> 已完成：`docs/shenlun-bank.md` 改为双省契约 + SBL 11 + 浙江导入器真实参数；`docs/shenlun-module.md` 增加双省模块与已知限制；新增 `docs/adr/0005-shenlun-multi-province.md`；`docs/architecture.md` 增加 M30–M32 架构与 key 表；`dashboard/README.md` 更新 685 tests / 311/355 / 分组 / 双省命令；本任务书标记完成并补最终交付摘要；`docs/progress.md` 追加 M32.5；`docs/backlog.md` 保留后续事项；`学习仪表盘-任务书.md` 只追加 M30–M32 完成索引。
> 最终数字：SBL 11/11、SLX 11/11、SLE 7/7、SET 9/9、SLT 6/6；SLA 4/4、SLN 18/18、SLM 25/25、SLH 5/5；`npm test` 685/685；typecheck 0；build 通过；全量 verify 311/355（44 条既有 RPT/HIS/SES/ANS/M2/M4 漂移）；五组 E2E bank 102/102、experience 224/224、essay-train 74/74、annotation 102/102、zhejiang 252/252；江苏 152/152、浙江 139/139、全量 291/291；江苏 2025 四题 hash 不变；连续构建 manifest 字节一致。
> 证据：`dashboard/docs/evidence/m32/README.md`（复现命令）；同目录含 `final-verify.json`、`final-tests.txt`、`final-typecheck.txt`、`final-build.txt`、五组 E2E JSON、`final-responsive.json`、`final-a11y.json`、`final-data-baseline.txt`。
> 遗留：浙江错题录入、浙江 4 周计划、浙江独立方法论/带做、demonstrate/zstz 上屏、2022 缺卷、作文切题 URL 同步、2025 四维范文与三段训练兼容，均见 `docs/backlog.md`，不冒充已实现。

**文档**

- 新增 `docs/adr/0005-shenlun-multi-province.md`：记录「一个题库 + province 维度、两省统计不混算、默认江苏、2022 缺卷」的决策与代价。
- 更新 `docs/shenlun-bank.md`：浙江 5/15/5、题型 1/1/8/5、新 SBL-10/11、导入器用法。
- 更新 `docs/shenlun-module.md`：双省视图、存储隔离、已知限制。
- 更新 `docs/backlog.md`：浙江独立方法论、浙江带做、浙江 4 周计划、完整解析上屏、2022 缺卷。
- `学习仪表盘-任务书.md` 只追加一节索引（不改历史验收），或仅在本任务书登记，由维护者选择。
- `docs/progress.md` 每张卡追加一行：日期 / 任务ID / 实际耗时 / 偏差原因。

**全量回归**

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"
npm run shenlun:bank:build -- --dry-run
npm run shenlun:bank:build
npm run build
npm run verify -- --only=SBL
npm run verify -- --only=SLE
npm run verify -- --only=SET
npm run verify -- --only=SLT
npm run verify -- --only=SLX
npm run verify -- --only=SLN
npm run verify -- --only=SLM
npm run verify -- --only=SLA
npm test
npm run typecheck
npm run e2e:shenlun-bank
npm run e2e:shenlun-experience
npm run e2e:shenlun-essay-train
npm run e2e:shenlun-annotation
npm run e2e:shenlun-zhejiang
```

**通过标准**

- 上述命令真实输出全绿；若全量 verify 仍有 RPT/HIS/SES/ANS/M2/M4 既有漂移，记录但不在本次修复。
- 无新增 any；无范围外改动。

**提交**：`docs(m32.5): record zhejiang rollout and verification`

### 最终交付摘要（2026-11-12）

| 任务卡 | 提交 | 结果 |
|---|---|---|
| M30.1 数据契约多省化 | `f1e80ef` | province 进入 schema；江苏 0 回归 |
| M30.2 浙江 5 卷 15 题 | `a51eae6` | 浙江 5/15/5/0；证据 139/139 |
| M31 省份视图与进度隔离 | `8347ca7` | SLX 11/11；浙江 E2E 起步 |
| M32 浙江作文与考情卡 | `7226b70` | SLE 7 / SET 9 / SLT 6；浙江 E2E 252/252 |
| M32.5 文档与最终回归 | 本次 `docs(m32.5)` | 全量 311/355；证据入 `docs/evidence/m32/` |

- 学习口径：江苏 28 题 / 10 卷 / 5 完整 / 5 部分；浙江 15 题 / 5 卷 / 5 完整 / 0 部分。
- 全量运维口径：43 题 / 15 卷 / 10 完整 / 5 部分；不得作为学习分母。
- 证据：江苏 152/152、浙江 139/139、全量 291/291。
- 江苏 2025 四题 hash：`727c4ba9bf21`、`a2e6f2224cb9`、`cf982044bdcd`、`3d66ce574492`。
- 未完成事项全部在 `docs/backlog.md`，不在本任务书内标记为已实现。

---

## 6. 页面与文案验收清单（人工）

### 6.1 江苏（回归）

- [ ] `/shenlun`：28 题 / 10 年 / 5 套完整；默认当前整卷 2026 江苏 A。
- [ ] `/shenlun/bank`：28 个唯一题目链接；题型 5/8/9/6。
- [ ] `/shenlun/papers`：10 卷；5 完整 + 5 部分。
- [ ] `/shenlun/essay`：6 道江苏 Q4 + 3 道跨省例题。
- [ ] `/shenlun/q/jiangsu-a-2025/q1`：材料、作答、自评、批注正常。

### 6.2 浙江

- [ ] `/shenlun?province=zhejiang-a`：15 题 / 5 套 / 5 年；年份无 2022。
- [ ] 考情卡显示 3 题制、20/30/50、题型分布、2022 缺卷说明。
- [ ] `/shenlun/bank?province=zhejiang-a`：15 个唯一链接；题型 1/1/8/5。
- [ ] `/shenlun/papers?province=zhejiang-a`：5 卷，每卷 3 题。
- [ ] `/shenlun/q/zhejiang-a-2026/q1`：简报题；材料同屏；参考答案与采分点可见。
- [ ] `/shenlun/q/zhejiang-a-2026/q3`：50 分大作文；1000–1200 字口径正确。
- [ ] `/shenlun/essay?province=zhejiang-a`：5 张浙江作文卡；无江苏 Q4。
- [ ] `/shenlun/essay/train?province=zhejiang-a`：三步训练可用；统计分母 5。
- [ ] `/shenlun/template?province=zhejiang-a&question=zhejiang-a-2026/q3`：模板可填。

### 6.3 隔离

- [ ] 做一题浙江后，江苏 KPI 不变。
- [ ] 浙江目标卷不影响江苏当前整卷。
- [ ] 浙江错题本只显示浙江卷；江苏错题本仍只显示江苏 2025。
- [ ] 方法论阅读进度两省一致（共用资源），不重复计数到题库分母。

---

## 7. 数据基线（构建后应得）

| 口径 | 江苏 | 浙江 | 合计（仅运维） |
|---|---|---|---|
| 卷 | 10 | 5 | 15 |
| 完整卷 | 5 | 5 | 10 |
| 部分卷 | 5 | 0 | 5 |
| 题 | 28 | 15 | 43 |
| 归纳概括 | 5 | 1 | 6 |
| 综合分析 | 8 | 1 | 9 |
| 公文写作 | 9 | 8 | 17 |
| 综合写作 | 6 | 5 | 11 |
| 年份 | 2017–2026 | 2021、2023–2026 | — |

- 江苏 2025 四题 hash 必须保持：`727c4ba9bf21`、`a2e6f2224cb9`、`cf982044bdcd`、`3d66ce574492`。
- 浙江证据命中率 100%；实测 **139/139**（2021 29、2023 26、2024 24、2025 30、2026 30）。
- 全量证据 **291/291**（江苏 152 + 浙江 139）。
- 浙江作文 5 题 × 5 篇章维度 = 25；江苏作文 6 × 5 = 30。

---

## 8. 风险与回退

| 风险 | 处理 |
|---|---|
| raw JSON 结构与实测不符 | 停止导入，报告差异；不猜字段 |
| 题干/答案与 md 不一致 | 以 raw 为准，md 为辅；逐题记录差异 |
| 某题材料范围无法确定 | 标记为待人工，不进入构建；不编造 |
| 证据 quote 无法连续命中 | 调整段落切分或换 quote；不静默删除证据 |
| 浙江 2026 来源被误判 public-analysis | SBL-08 按省区分；浙江保持 fenbi |
| 江苏 hash 变化 | 立即回退该改动；不得改基线 |
| 页面统计混入另一省 | 统一走 `sliceShenlunBankManifest`；加 E2E 断言 |
| 外部资料目录被污染 | 只读；脚本放仓库内；不执行外部脚本 |

**回退策略**：每张卡独立提交；若 M30.2 数据有问题，可只回退该提交，M30.1 的契约保留；若 M31/M32 有 UI 回归，可回退对应提交而不动数据。

---

## 9. 执行日志模板（复制到 progress / handoff）

```text
日期：
任务卡：
实际耗时：
完成内容：
验证命令与真实输出：
偏差原因：
遗留问题：
下一步：
```

## 10. 交接给下一会话

若一次会话未完成全部任务，必须在 `docs/progress.md` 追加当前状态，并在本任务书对应任务卡顶部标注：

```text
> 状态：进行中（YYYY-MM-DD）
> 已完成：…
> 未完成：…
> 下一步：…
```

不要在代码里留 TODO/待补充；未完成的题不要进入构建。
