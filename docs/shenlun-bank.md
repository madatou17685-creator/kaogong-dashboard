# 申论题库契约与运维（M22）

> 适用代码：`packages/tutorial/src/shenlun-bank.ts`、`packages/tutorial/src/shenlun-bank-io.ts`、
> `scripts/build-shenlun-bank.ts`、`apps/web/src/lib/shenlun-bank*.ts`
> 适用路由：`/shenlun`、`/shenlun/bank`、`/shenlun/q/[paperId]/[questionId]`、
> `/shenlun/papers`、`/shenlun/papers/[paperId]`、`/shenlun/method`

## 0. M24 更新（2026-11-06）

- manifest 的 `ShenlunBankManifestQuestion` 新增派生 `answerOrigin`（来自 `entry.source.answerOrigin`），**不参与 questionHash**；28 题 hash 逐题 0 差异。
- 2026 参考只在 UI 显示映射：`小马哥方法·改写` / `白鹭方法·改写` / `网络公开解析（唐棣）`；不改 references 源 JSON、organization/notes。
- bank 列表对 `answerOrigin === "public-analysis"` 的题显示「公开解析」chip；题型筛选隐藏 0 题类型（不再显示「提出对策 0」）。
- 列表口径：`题型覆盖（整卷题也计入）`；作文题显示「复盘 x/y 项」，非作文保留「要点」。
- 单题页加载期不再闪 0：本地进度未就绪时显示「正在读取本机作答记录…」。
- 计划第 4 周链接只做渲染映射，跟随目标卷；不改 `SHENLUN_PLAN_WEEKS` 原文。

## 1. 目录与职责

```
packages/tutorial/src/shenlun-bank/source/
  sources.json                 册级来源与版权声明
  index.json                   卷索引（paperId / year / 题目清单 / 材料池引用）
  paper.json                   2025 卷唯一内容源（21 页构建与题库保真共用）
  papers/<paperId>.json        卷级材料池 + 收录题号（作者态）
  questions/<paperId>-<qid>.json  单题作者态（question + answerNote + source + rightsNote）

content/shenlun/bank/          构建产物（gitignored）
  manifest.json
  papers/<paperId>.json
  questions/<paperId>/<qid>.json
```

**为什么不是 `data/`**：根 `.gitignore` 有 `data/` 规则，会匹配任意层级的 `data` 目录；
在“不改 .gitignore 规则”的前提下，作者态源文件放在 `source/` 才能进版本库。
构建器只认 `source/`，输出仍写 `content/shenlun/bank/**`。

## 2. 数据契约

单题复用 `ShenlunQuestion`（不另发明题目类型）：

- `questionKey = ${paperId}/${question.questionId}`，`questionId = q{ordinal}`；
- `materialIds = m1..mN`，材料池在该卷 `papers/<paperId>.json` 中唯一存储；
- `materialEvidence.quote` 必须是材料段落中的连续原文，构建器逐条校验，未命中即失败；
- `questionHash` 直接调用 `computeShenlunQuestionHash(question)`，不另写哈希；
- 参考答案字段全部保留 `sourceName / sourceUrl / sourceKind / independence /
  referenceGroup / reviewed / notes`；
- 作文 `reviewMode = "essay"`，`essayCriteria` 固定 5 条 `q4-e1..e5`；
- 公文 `points[0].label` 以「格式：」开头（2025 q3 遗留例外见 §5）；
- 派生要点统一标注「参考要点（据参考答案拆条，非官方评分标准）」。

`index.json` 的 `questionIds` / `materialIds` 必须与 `papers/<paperId>.json` 一致，
不一致构建失败。部分卷按 `q1..q4` 差集如实写 `missingQuestionIds`，不补造。

## 3. 构建

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"
npm run shenlun:bank:build -- --dry-run   # 打印每题字数/材料/要点/证据/hash 对照
npm run shenlun:bank:build                # 写 content/shenlun/bank/**
```

- `builtAt` = 源文件 mtime 最大值，不用 `Date.now()`；连续跑两次产物字节一致。
- `sourceHash` = `source/` 下按相对路径排序后的内容哈希。
- 2025 卷做往返保真：bank `questionHash` 必须等于
  `computeShenlunQuestionHash(parseShenlunPaper(source/paper.json).questions[i])`；
  `entry.question` 还必须与解析结果深度相等。
- 构建失败时逐条打印路径，不静默删除证据、不写盘。

## 4. 来源与口径

| 年份 | 答案来源 | `answerOrigin` | `organization` |
|---|---|---|---|
| 2026 | 网络公开解析（唐棣讲申论，2026-11） | `public-analysis` | 网络公开解析 |
| 2017–2025 | 粉笔题库（已登录账号导出） | `fenbi` | 粉笔题库 |

- 2026 四题页面必须显示「网络公开解析 · 非粉笔官方」。
- 小马哥 / 白鹭 / 袁东范文按 docx 原文入库，`notes` 记录来源与去空白字数。
- `sourceUrl` 一律 `null`；不伪造链接。
- 专项与整卷分别聚合、分别上屏；不出现正确率 / 得分 / 掌握度 / 预测分。

## 5. 已知例外（SBL 必须按此执行）

1. **2025 q3 格式点**：`jiangsu-a-2025/q3` 是 M18 遗留 rubric，`points[0]` 为
   「标题与导语：时间、地点、事件、与会人员齐全」。
   SBL 校验公文格式点时：8 道新公文题要求 `points[0].label` 以「格式：」开头；
   `jiangsu-a-2025/q3` 允许其首点为「标题与导语：…」，判定条件为 label 同时含
   「标题」与「导语」。原因：改 label 会破 hash，与 A1 冲突。
2. **2025 q4 材料引用**：`paper.json` 的 q4 `materialIds` 只有 `m7`；题库页在
   `reviewMode="essay"` 时用卷级材料池展开全卷 7 份，证据 `m6` 可见。
   不改数据层 `materialIds`，因为会破 2025 q4 hash。
3. **2025 答案正文**：`paper.json` 的 `answerText` 与 docx `【参考答案】` 正文逐字一致，
   未被截断；差额只是 `参考答案说明` 与优点点评，按 §6.2 进 `answerNote`。
   A1 决策保留 `questionHash`，不升 `rubricVersion`。
4. **2025 paper 唯一源**：`source/paper.json` 是唯一内容源；
   `scripts/build-shenlun.ts`、`scripts/checks/shenlun.ts`（SLN 夹具）、
   e2e/screenshots/bank 构建均读它。`content/shenlun/src/paper.json` 已删除，
   不再有兼容副本。

## 6. SBL 断言（8 条）

| id | 检查 |
|---|---|
| SBL-01 | manifest 28 题 / 10 卷（完整 5）；题型 5/8/9/6；questionKey 唯一且 = paperId/questionId |
| SBL-02 | 现场解析 `source/paper.json`，逐题重算 questionHash 与单题/manifest 比对（不写死） |
| SBL-03 | `/shenlun` 路由存在；侧栏 href/label；tutorial-home 不含 ShenlunHubCard |
| SBL-04 | 作答页 RSC `materialMode="inline"`；28 题 materials 与 materialIds 一一对应；无 `/c1-p` |
| SBL-05 | 统计模块同存 byType/byPaper；新增源码 0 处「正确率/预测分/掌握度/得分」 |
| SBL-06 | 28 题无 TODO / 待补充 / TEST- / 空题干 / 空材料 / 空答案 |
| SBL-07 | `/tutorials/shenlun-hub`、`/tutorials/shenlun/c2-p1`、`/tutorials/shenlun-fangfa/slm-01` 路由/内容存在 |
| SBL-08 | 2026 来源标注；8 新公文「格式：」+ 2025 q3 遗留例外；作文 6×5 维度；5 份部分卷缺题清单非空 |

`npm run verify -- --only=SBL` 必须 8/8。

## 7. 验证

```bash
npm run shenlun:bank:build -- --dry-run
npm run shenlun:bank:build
node --test packages/tutorial/src/shenlun-bank.test.ts
npm test
npm run typecheck
npm run build
npm run e2e:shenlun-bank
npm run e2e:shenlun
npm run verify
```

当前基线：28 题 / 10 卷（完整 5、部分 5）/ 要点 137 + 维度 30 / 证据 152 条全部命中；
2025 四题 hash：`727c4ba9bf21`、`a2e6f2224cb9`、`cf982044bdcd`、`3d66ce574492`。
