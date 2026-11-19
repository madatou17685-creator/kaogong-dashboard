# 申论题库契约与运维（M22 / M30–M32）

> 适用代码：`packages/tutorial/src/shenlun-bank.ts`、`shenlun-bank-io.ts`、
> `scripts/build-shenlun-bank.ts`、`scripts/import-zhejiang-bank.ts`、
> `apps/web/src/lib/shenlun-bank*.ts`、`shenlun-province*.ts`
> 适用路由：`/shenlun`、`/shenlun/bank`、`/shenlun/q/[paperId]/[questionId]`、
> `/shenlun/papers`、`/shenlun/papers/[paperId]`、`/shenlun/essay*`、`/shenlun/template`
> 学习分母永远只取**当前省切片**；全量 43 题只允许作为运维口径。

## 0. 版本演进（只记与当前口径有关的变化）

- **M22**：题库 28 题 / 10 卷（江苏 A），构建产物只服务学习页。
- **M24**：manifest 派生 `answerOrigin`（不参与 hash）；2026 公开解析在 UI 映射；
  bank 隐藏 0 题题型；计划第 4 周链接只做渲染映射。
- **M30.1**：schema 增加 `province`；`SHENLUN_BANK_PROVINCES` / `PROVINCE_META`；
  `counts.byProvince`；`sliceShenlunBankManifest`；题号上限 q1–q9。
- **M30.2**：浙江 A 5 卷 / 15 题入库；答案下限按省（江苏 ≥2、浙江 ≥1）。
- **M31**：页面按 `?province=` 切片；目标卷按省 key；两省统计/进度/错题隔离。
- **M64**：共享 6 页导航；题库增加 `state` / `sort` 查询与「下一题」；题目链接带 `?from=bank` 回题库保留筛选；整卷完成摘要、放弃会话、下一套优先目标卷；新增 `/shenlun/review` 复盘页。**M64.5** 增加跨卷连续训练队列 `kg:shenlun-queue:v1`（最多 10 题，开始 / 继续 / 结束），作答页显示「连续训练 x/n」与队列上一题 / 下一题 / 完成队列；旧 `/tutorials/shenlun-hub` 改 308。
- **M32**：浙江 5 道 Q3 进入作文训练；新增浙江考情卡；SLE/SET/SLT 按省扩展。

## 1. 目录与职责

```
packages/tutorial/src/shenlun-bank/source/
  sources.json                       册级来源、版权、省份来源说明
  index.json                         卷索引（paperId / province / year / 题型清单 / 材料池引用）
  paper.json                         江苏 2025 卷唯一内容源（21 页构建与题库保真共用）
  papers/<paperId>.json              卷级材料池 + 收录题号（作者态）
  questions/<paperId>-<qid>.json     单题作者态（question + answerNote + source + rightsNote）

content/shenlun/bank/                构建产物（gitignored）
  manifest.json
  papers/<paperId>.json
  questions/<paperId>/<qid>.json
```

- 作者态源文件放 `source/`，不进 `data/`（根 `.gitignore` 的 `data/` 规则会误伤）。
- 江苏 2025 的 `paper.json` 仍是 21 页教程与题库的共同内容源；浙江没有 21 页副本。
- `content/shenlun/bank/**` 只由构建器写出，页面只读。

## 2. 数据契约

### 2.1 省份与 ID

- 省份只能是 `jiangsu-a` / `zhejiang-a`（`SHENLUN_BANK_PROVINCES`）。
- `paperId` 形如 `jiangsu-a-2026` / `zhejiang-a-2025`。
- `questionKey = ${paperId}/${question.questionId}`；`questionId = q{ordinal}`。
- `materialIds = m1..mN`，卷级材料池在该卷 `papers/<paperId>.json` 唯一存储。
- `materialEvidence.quote` 必须是材料段落中的连续原文；构建器逐条校验，未命中即失败。
- `questionHash` 直接调用 `computeShenlunQuestionHash(question)`，不另写哈希。

### 2.2 省份元数据

| province | examType | paperCategory | 期望题号 | 默认卷 |
|---|---|---|---|---|
| `jiangsu-a` | 江苏省考 | A类 | `q1..q4` | `jiangsu-a-2026` |
| `zhejiang-a` | 浙江省考 | A类 | `q1..q3` | `zhejiang-a-2026` |

- 解析器技术上允许 `q1..q9`，但 `complete` 必须按该省 `expectedQuestionIds` 判定；
  江苏缺 q4、浙江缺 q3 都只能是部分卷，不补造。
- `complete = missingQuestionIds.length === 0`；`missingQuestionIds` 按省期望题号差集生成。
- 单题 `province` 可从源省略，构建时从所属卷派生；若填写必须与卷一致。

### 2.3 答案与作文

- 参考答案保留 `sourceName / sourceUrl / sourceKind / independence /
  referenceGroup / reviewed / notes`。
- **答案下限按省**：江苏 A 每题至少 2 份参考答案；浙江 A 真实资料多为 1 份粉笔答案，
  每题至少 1 份。浙江不复制、不伪造第二份答案。
- 作文 `reviewMode = "essay"`，`essayCriteria` 固定 5 条；江苏作文 Q4、浙江作文 Q3。
- 公文 `points[0].label` 以「格式：」开头；江苏 2025 q3 是遗留例外（见 §7）。
- 派生要点统一标注「参考要点（据参考答案拆条，非官方评分标准）」。

### 2.4 manifest 与切片

`ShenlunBankManifest` 顶层 `counts` 是两省合计，同时包含：

```ts
counts.byProvince: Record<"jiangsu-a" | "zhejiang-a", {
  papers; questions; completePapers; partialPapers;
  byQuestionType; byYear; evidence;
}>
```

`sliceShenlunBankManifest(manifest, province)`：

- `papers` / `questions` 只保留该省；
- 顶层 `counts` 重新按该省计数；
- `counts.byProvince` **保留切片前的两省完整快照**（不是把另一省清零）；
- 返回新对象，不修改传入 manifest。

页面统计的唯一入口是：

```ts
const sliced = sliceShenlunBankManifest(full, province);
const stats = buildShenlunBankStats(sliced, progress, sessions);
```

不得直接用全量 43 题做学习分母，也不得用 `counts.byProvince` 冒充当前省口径。

## 3. 构建

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"
npm run shenlun:bank:build -- --dry-run   # 打印每题字数/材料/要点/证据/hash 对照
npm run shenlun:bank:build                # 写 content/shenlun/bank/**
```

- `builtAt` = 源文件 mtime 最大值，不用 `Date.now()`；连续跑两次产物字节一致。
- `sourceHash` = `source/` 下按相对路径排序后的内容哈希。
- 江苏 2025 卷做往返保真：bank `questionHash` 必须等于
  `computeShenlunQuestionHash(parseShenlunPaper(source/paper.json).questions[i])`；
  `entry.question` 还必须与解析结果深度相等。
- 构建失败时逐条打印路径，不静默删除证据、不写盘。
- 构建器校验 `index.province === paper.province`；`paperId` 前缀硬校验暂未强制（见 backlog）。

## 4. 内容基线（2026-11-12）

| 口径 | 江苏 A | 浙江 A | 全量（仅运维） |
|---|---|---|---|
| 卷 | 10 | 5 | 15 |
| 题 | 28 | 15 | 43 |
| 完整卷 | 5 | 5 | 10 |
| 部分卷 | 5 | 0 | 5 |
| 归纳概括 | 5 | 1 | 6 |
| 综合分析 | 8 | 1 | 9 |
| 提出对策 | 0 | 0 | 0 |
| 公文写作 | 9 | 8 | 17 |
| 综合写作 | 6 | 5 | 11 |
| 证据命中 | 152/152 | 139/139 | 291/291 |
| 年份 | 2017–2026 | 2021、2023–2026 | — |

- 浙江 2022 卷粉笔题库未收录，保持缺卷，不补造。
- 江苏 2025 四题 hash 必须保持：
  `727c4ba9bf21`、`a2e6f2224cb9`、`cf982044bdcd`、`3d66ce574492`。
- 全量 43 题只用于运维/构建/结构检查；页面只显示 28 或 15。

## 5. 来源与口径

| 省份 / 年份 | 答案来源 | `answerOrigin` | `organization` |
|---|---|---|---|
| 江苏 2026 | 网络公开解析（唐棣讲申论，2026-11） | `public-analysis` | 网络公开解析 |
| 江苏 2017–2025 | 粉笔题库（已登录账号导出） | `fenbi` | 粉笔题库 |
| 浙江 2021–2026 | 粉笔题库（已登录账号导出） | `fenbi` | 粉笔题库 |

- 江苏 2026 四题页面显示「网络公开解析 · 非粉笔官方」；浙江不出现该 chip。
- 小马哥 / 白鹭 / 袁东范文按 docx 原文入库；浙江只称「粉笔参考答案」，不改称袁东范文。
- `sourceUrl` 一律 `null`；不伪造链接。
- 专项与整卷分别聚合、分别上屏；不出现正确率 / 得分 / 掌握度 / 预测分。

### 5.1 展示层 provenance（M62.1）

- `source/sources.json` 为 `schemaVersion: 2`，`provenance[province]` 记录：
  `sourceKind`、`displayName`、`rightsNote`、`notes`、`missingYears`、`files[]`。
- 卷级例外在 `paperOverrides`：
  - `jiangsu-a-2025` → `fenbi-recollection`，4 份源文件 sha256；
  - `jiangsu-a-2026` → `answerSourceKind: "public-analysis"`。
- 构建器把 provenance 写进 `manifest.provenance`；只写文件名与短 hash，**不写本机绝对路径**。
- 徽标四类：`本地转录 / 粉笔导出 / 回忆版 / 公开解析`；作答页来源行改为可读中文。
- 只改展示层：`references`、`organization`、`rubric`、`questionHash` 一行不动；旧 attempt 不失效。
- 原始 docx/raw 在仓库外，sha256 只是**本机存证**；缺失文件标 `missing`，不编造 hash。
- 断言：SBL-12 校验两省 provenance 齐全、2025 回忆版、2026 四题公开解析、浙江 2022 缺卷、无绝对路径。

## 6. 浙江导入器（M30.2）

脚本：`scripts/import-zhejiang-bank.ts`。只读外部资料目录，不执行其中脚本，不复制 raw/PDF/DOCX 进仓库。

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"

# 默认 dry-run：只审计，不写盘
node --experimental-strip-types scripts/import-zhejiang-bank.ts \
  --source-dir "/Users/faust/Downloads/考公资料/浙江省考申论A类_近五年"

# staging：写 papers/questions 骨架 + index/sources 到临时目录（rubric 为空）
node --experimental-strip-types scripts/import-zhejiang-bank.ts \
  --source-dir "/Users/faust/Downloads/考公资料/浙江省考申论A类_近五年" \
  --write --out-dir /tmp/zj-bank-staging

# 正式：校验 source/questions 已完整后，写 papers/index/sources
node --experimental-strip-types scripts/import-zhejiang-bank.ts \
  --source-dir "/Users/faust/Downloads/考公资料/浙江省考申论A类_近五年" --write
```

真实参数行为：

- `--source-dir`：必需；目录下必须有 `raw/*.json`。
- `--dry-run`：默认；不写盘，逐题打印材料数/段落数/图片数/入库状态/与 raw 的差异。
- `--write`：写盘；不带 `--out-dir` 时先校验 15 题 rubric 完整，再写
  `papers/`、`index.json`、`sources.json`；不覆盖已人工补全的 `questions/`。
- `--out-dir`：只用于 staging；禁止指向正式 `source/questions`。
- `--audit-questions` **当前不存在**；审计结果在 dry-run/staging 输出中逐题打印。

数据口径：

- 题干、要求、字数、材料范围、参考答案按 raw 原文；字数一律取题干要求。
- raw 的 `wordCount` 仅作审计参考，常比题干多约 10 字，不作为 wordLimit。
- `demonstrate`（作答解析）与 `zstz`（规范词）当前只用于人工拆采分点，**未入库、未上屏**。
- 2025/2026 Q3 有两份粉笔答案时同源保留（`q3-r1` / `q3-r2`），不删除、不合并。
- 2021 Q3 原文使用 `1000~1200字`；其余卷为 `1000-1200字`。

## 7. 已知例外（SBL 必须按此执行）

1. **江苏 2025 q3 格式点**：`jiangsu-a-2025/q3` 是 M18 遗留 rubric，`points[0]` 为
   「标题与导语：时间、地点、事件、与会人员齐全」。SBL 校验公文格式点时：江苏 8 道新
   公文题要求 `points[0].label` 以「格式：」开头；该题允许 label 同时含「标题」与「导语」。
   原因：改 label 会破 hash。
2. **江苏 2025 q4 材料引用**：`paper.json` 的 q4 `materialIds` 只有 `m7`；题库页在
   `reviewMode="essay"` 时用卷级材料池展开全卷 7 份，证据 `m6` 可见。不改数据层
   `materialIds`，因为会破 2025 q4 hash。
3. **江苏 2025 答案正文**：`paper.json` 的 `answerText` 与 docx `【参考答案】` 正文逐字一致；
   差额只是「参考答案说明」与优点点评，进 `answerNote`。
4. **浙江 2022 缺卷**：粉笔题库未收录，SBL-10 明确断言不存在 2022，不拿别省卷冒充。
5. **浙江 2024 Q3 无规范词积累**：`zstz` 为空是真实资料状态，不补造。
6. **浙江 2025 作文四维范文**：`zhejiang-a-2025/q3` 的 `q3-r2` 含研发/技术/金融/物流
   四维；训练按三段结构取前三维，第四维供成文替换。题库保留完整四维答案。
7. **浙江短评统计**：考情卡的「短评/微评论 4 题（n=15）」按标题逐题统计，不是官方题型分类。

## 8. SBL 断言（11 条）

| id | 检查 |
|---|---|
| SBL-01 | 江苏切片 28 题 / 10 卷 / 完整 5；题型 5/8/9/6；questionKey 唯一且 = paperId/questionId |
| SBL-02 | 现场解析 `source/paper.json`，逐题重算 questionHash 与单题/manifest 比对（不写死） |
| SBL-03 | `/shenlun` 路由存在；侧栏 href/label；tutorial-home 不含 ShenlunHubCard |
| SBL-04 | 作答页 RSC `materialMode="inline"`；全量 43 题 materials 与 materialIds 一一对应；无 `/c1-p` |
| SBL-05 | 统计模块同存 byType/byPaper；源码 0 处「正确率/预测分/掌握度/得分」 |
| SBL-06 | 全量 43 题无 TODO / 待补充 / TEST- / 空题干 / 空材料 / 空答案 |
| SBL-07 | `/tutorials/shenlun-hub`、`/tutorials/shenlun/c2-p1`、`/tutorials/shenlun-fangfa/slm-01` 路由/内容存在 |
| SBL-08 | 江苏切片：2026 来源标注；8 新公文「格式：」+ 2025 q3 遗留例外；作文 6×5 维度；5 份部分卷缺题清单非空 |
| SBL-09 | 省份契约：两省 province/examType 全覆盖；江苏 10/28/5/5、浙江 5/15/5/0；两省之和 = 全量 |
| SBL-10 | 浙江基线：5 卷 / 15 题 / 完整 5 / 部分 0；题型 1/1/8/5；年份 2021、2023–2026（无 2022）；作文 q3 / 50 分 / 5 维 |
| SBL-11 | 全量 15 卷 / 43 题 / 10 完整 / 5 部分；江苏 2025 四题 hash 与 paper.json 一致；证据 291/291 |

`npm run verify -- --only=SBL` 必须 **11/11**。

## 9. 验证

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"
npm run shenlun:bank:build -- --dry-run
npm run shenlun:bank:build
node --test packages/tutorial/src/shenlun-bank.test.ts
node --test scripts/import-zhejiang-bank.test.ts
npm test
npm run typecheck
npm run build
npm run verify -- --only=SBL
npm run e2e:shenlun-bank
npm run e2e:shenlun-zhejiang
npm run verify
```

当前基线：江苏 28 题 / 10 卷（完整 5、部分 5）/ 要点 137 + 维度 30 / 证据 152；
浙江 15 题 / 5 卷（完整 5、部分 0）/ 证据 139；全量 43 题 / 15 卷 / 证据 291。
2025 江苏四题 hash：`727c4ba9bf21`、`a2e6f2224cb9`、`cf982044bdcd`、`3d66ce574492`。
