# 申论学习中心（M19）

> 日期：2026-11-02 ｜ 路由：`/tutorials/shenlun-hub` ｜ 状态：M19.1–M19.8 完成
> 关联：`docs/shenlun-module.md`（真题卷 21 页）、`docs/shenlun-fangfa.md`（方法论 17 页）、`docs/tutorial-module.md` §25

## 0.00 M64 全模块重构（2026-11-20，最新）

- **共享外壳**：新增 `ShenlunPage` + `ShenlunNav`，一级导航固定 6 页（首页 / 方法 / 题库 / 整卷 / 大作文 / 复盘），窄屏 3×2；省份切换固定在页头 actions，题库/整卷/大作文/复盘不再各自实现。
- **复盘页**：新增 `/shenlun/review`，四个标签（待改进 / 待自评 / 错题本 / 4 周计划）；首页只留紧凑复盘入口，错题本与计划从首页移入复盘页，编辑仍在 slm-16 / slm-17。
- **首页**：新增「今日两件事」第二件（方法为主时补一道当前主题题；练习为主时补方法/复盘）；学习路径四个 badge 变成链接。
- **题库**：新增状态筛选（未做 / 有草稿 / 待自评 / 待改进 / 已复盘）与排序（默认 / 待改进 / 最近），顶部「下一题」；状态/排序写入 URL，题目链接带 `?from=bank`，作答页可回题库并保留筛选。
- **整卷**：列表加目标卷 badge 与概览带；完成按钮上方显示「已提交 / 已复盘 / 待改进 / 待自评」摘要；新增「放弃本次会话」；下一套整卷优先目标卷。
- **大作文**：四页共用二级标签（方法训练 / 提纲 / 模板 / 句库），删除三套不同顺序的学习路径条；`?question=` 在 train/template 同步到 URL，essay 页可展开指定题卡。
- **大作文编辑器共享（M64.5）**：`useSentenceExplorer` + `SentenceFilterBar` + `SentenceResults`（standalone/embedded）统一句库页与 train 内嵌句库；`EssayOutlineFields` 统一题卡与作答页提纲；`EssayTemplateFields` / `EssayTemplateLiveCheck` / `EssayTemplateReference` 统一模板工坊与 train 内嵌模板。train 内层收成 3 步（拆题 / 填模板 / 上手写），句库改为「查本题句库」抽屉。
- **跨卷队列（M64.5）**：新增 `kg:shenlun-queue:v1`，题库按行动优先级取最多 10 题；题库条可开始 / 继续 / 结束，作答页显示「连续训练 x/n」与队列上一题 / 下一题 / 完成队列。
- **复盘页错题衔接（M64.5）**：待改进行内可记 A–H（仅 2025 江苏 A），写入 `kg:shenlun-hub:v1:errors`，来源记「复盘页记入」；编辑仍在 slm-16。
- **旧 hub 退役（M64.5）**：`/tutorials/shenlun-hub` 308 → `/shenlun`，删除 6 个 legacy 组件，`a11y` / `screenshots` / legacy e2e 同步。
- **工作台恢复（M64.5，M65 扩到 12 模型，M66 扩到 20 模型）**：从 `shenlun-workbench-m63-m64` 分支合并回 M63/M64 工作台线；首页方法论摘要下方恢复「工作台 x/10（江苏）/ x/10（浙江）」入口，`/shenlun/workbench` 目录 + `/shenlun/workbench/[paperId]/[questionId]` 五阶段详页可用；M65 补 4 个江苏 A 模型（2024 Q1–Q3、2026 Q2），M66 补 8 个浙江 A 小题（2021 Q1、2023–2026 Q1/Q2），备份信封第 9 个 key 与 `e2e:shenlun-workbench` 一并保留。
- **方法阅读器**：返回 `/shenlun/method`（带省份），不再回首页。
- 验证（M64.5 + 工作台恢复）：`npm test` **967/967**；build 通过；全量 verify **470/471**（仅 RPT-07 live 漂移）；`e2e:shenlun-bank` **118/118**（含队列与旧 hub 重定向）；`e2e:shenlun-workbench` **62/62**；`e2e:shenlun-experience` **220/226**（6 条既有：slm-10 / slm-04 / 教程首页复习汇总）；`e2e:shenlun-zhejiang` **253/261**（8 条既有）；`e2e:shenlun-essay-train` **76/77**（「写作框恢复」偶发时序，见 backlog）；responsive 8 路由 × 390/768/1440 **24/24**，工作台 390/768/1440 **3/3**。

## 0.0 M63.1 首页信息架构整理（2026-11-20）

- `/shenlun` 首页按学习路径重排：页头省份切换 → 下一步 → 真实进度 → 学习路径 → 考情卡（浙江）→ 方法论 → 题型目录 → 大作文 → 当前整卷 → 复盘 → 本机数据与来源。
- 省份切换收进 `PageHeader.actions`（inline 变体）；删除顶部独立省份条、来源条与重复 loading，来源/备份移到页尾 `<details>`。
- KPI 改用全站 `StatRibbon` / `Stat`；零状态仍不显示 0 KPI（e2e 契约）。
- 四个题型卡合并为一个「题型目录」`Panel`（4 格 hairline），题型从 `stats.byType` 动态生成；脚注只留一条。
- 方法论摘要上移到学习路径之后并压成 2×2 章节；CTA 进 header；浙江方法 / 计划链接保留 `?province=`。
- 大作文入口改为 `SectionHeader` + 按钮行；当前整卷改 `Panel`；复盘改两栏（待改进 + 计划 / 错题本）。
- 实测：Hub 1440 **1911px** / 390 **2938px**；`e2e:shenlun-experience` **214/224**（10 条既有旧断言，见 backlog）；`e2e:shenlun-zhejiang` **250/261**（11 条既有）；responsive `/shenlun` **3/3**。

## 0.1 M24 更新（2026-11-06）

M24 把 Hub 从"目录"收成"总览"，并让整卷成为一次真实会话：

- Hub 只保留：Header 一行计数、下一步、紧凑进度（方法 / 题型覆盖 / 整卷会话 / 待改进）、四题型卡、当前整卷、方法论 4 章摘要、待改进 Top3 + 计划摘要 + 错题摘要。
- 28 题全量在 `/shenlun/bank`；10 个年份在 `/shenlun/papers`；17 节在 `/shenlun/method`；20 项计划在 `slm-17`。Hub 不再渲染完整列表，也不保留隐藏 DOM。
- 整卷会话：`kg:shenlun-paper:v1`，开始 / 继续 / 完成 / 计时；只有完整卷开放，部分卷显示「部分卷，按题练习」。
- 当前整卷链：**active session → 最近 completed session → target → 默认 2026**。target 用 `kg:shenlun-hub:v1:target`，只接受完整卷，坏数据回退 2026。
- 题型覆盖与会话完成分开：`题型覆盖 x/28` 只算当前版本 attempt；`整卷会话完成 y/5` 只算 completed session。
- 复习入口：方法论目录加待复习 / 笔记 / 收藏，指向 `/tutorials/review?tutorial=shenlun-fangfa`；ReviewCenter 支持 `tutorial` / `tab` query，不传时保持旧的"全部教程"。
- 2026 参考标签只在 UI 映射，manifest 派生 `answerOrigin`；不改 references 源数据与 28 题 hash。
- 实测：Hub 1440 1530px / 390 2341px；1024 方法论正文 720px；最终 verify 310/324（同 14 条既有漂移）。
- M26 在四题型卡下新增一条紧凑「大作文专项」入口：`/shenlun/essay`（6 道江苏 A 提纲 + 3 道跨省例题）、`/shenlun/template`（4 个骨架 + 3 种文体）与 `/shenlun/sentences`（72 条句库）；不把 6 道题再次铺进 Hub。
- M27 模板工坊只加一个入口链接，不在 Hub 展开 4 个骨架或 7 个槽位；模板细节留在 `/shenlun/template`。
- M29 大作文方法训练把 Hub 的大作文主入口改为「方法训练」`/shenlun/essay/train`，保留「练提纲 / 模板工坊 / 查句库」三个次级入口；不在 Hub 展开四段训练。
- 详细决策见 `docs/adr/0004-shenlun-paper-session.md`。

## 0. M22.4 迁移（2026-11-05）

申论已从「教程聚合页」独立为一级入口，**本节优先于下方 M19 历史描述**：

- 新入口：侧栏「申论」→ `/shenlun`（八块 Hub）；旧 `/tutorials/shenlun-hub` 仍可访问，不再有入口。
- 方法论：`/shenlun/method`（4 章 17 节目录）、`/shenlun/method/[pageId]`（复用 `TutorialReaderPage`）。
- 题库：`/shenlun/bank`、`/shenlun/q/[paperId]/[questionId]`、`/shenlun/papers(/[paperId])`。
- 教程首页 `/tutorials` 只保留 6 张行测卡；`shenlun` / `shenlun-fangfa` 永久过滤。
- `registry.ts` 的 `shenlun-fangfa.basePath` = `/shenlun/method`，`asset-url.ts` 同步；
  `shenlun.basePath` 仍为 `/tutorials/shenlun`（旧 21 页兼容）。
- 方法论阅读进度 key 仍是 `kg:tutorial:v1:shenlun-fangfa`，与 basePath 无关；
  错题 / 计划 key 仍是 `kg:shenlun-hub:v1:errors` / `plan`，未迁移。
- 新 Hub 八块：Header 口径 chips、下一步、四 KPI（方法 x/17、专项 x/28、整卷 y/5、待改进 n）、
  学习路径、题型四卡、整卷列表、方法论目录、错题本 + 4 周计划。
- 下一步纯函数：`apps/web/src/lib/shenlun-bank-next-action.ts`，优先级
  方法未读完 → 草稿 → 未自评 → 待改进 → 未做专项 → 未做整卷 → 闭卷重做。
- 断言：SLH-02 改为「首页不再引用 ShenlunHubCard、只渲染 6 卡」；SLH-05 的首页卡检查
  改为「新 `/shenlun` hub 同含 `buildShenlunBankStats` 与 `buildShenlunBankNextAction`，
  且 next-action 实参包含 `stats`」；next-action 9 分支测试逐条断言 kind+href；
  SLH-01/03/04 未动，SLN 18 条未动。
- 题库契约与运维见 `docs/shenlun-bank.md`。

## 1. 定位（M19 历史，已被 §0 取代）

申论学习中心是**聚合页**，不是第 9 个教程：

- 首页 `/tutorials` 把 `shenlun` 与 `shenlun-fangfa` 两张卡合并成一张「申论 · 方法 + 真题」大卡；
- 大卡点击进入 `/tutorials/shenlun-hub`；
- `TUTORIAL_REGISTRY` 仍保留 **8 个底层教程**，hub 不注册、没有 `moduleName`；
- 因此 `tutorial:verify -- --tutorial all` 继续校验 8 个底层教程，首页只显示 **7 张卡**。

## 2. 页面结构

| 区域 | 数据来源 | 口径 |
|---|---|---|
| 本机进度总览 | 方法论 `useTutorialLearning` + 真题 `buildShenlunStats` | 方法阅读 x/17、真题作答 x/4、完成复盘 x/4、待改进 N |
| 下一步动作 | `buildShenlunHubNextAction` | 方法未读完优先方法；方法读完再委托 `pickShenlunNextAction` |
| 方法论 17 节 | `buildHubMethodSections` | 只显示已读/未读，不显示正确率 |
| 真题卷 21 页 | `buildHubPaperView` | 只有 `c2-p1..4` 参与作答/复盘，`m2/r2` 是支持页，分母固定 4 |
| 四周训练计划 | `SHENLUN_PLAN_WEEKS` + `kg:shenlun-hub:v1:plan` | 4 周 20 项，只显示真实 x/20 |
| 错题本 | `kg:shenlun-hub:v1:errors` | 按 errorCode 汇总涉及题数；不跨题合并 occurrences |

首页合并卡与 hub 都只调用 `buildShenlunHubSummary`，组件不另写统计口径。

## 3. 本机存储

两个 key 均为 schema v1，与 `kg:shenlun:v1`、`kg:tutorial:v1:*` 完全隔离；只存本机 localStorage，不写数据库、不请求粉笔。

### 3.1 错题勾选 `kg:shenlun-hub:v1:errors`

```ts
interface ShenlunHubErrorsV1 {
  schemaVersion: 1;
  entries: Record<
    string,
    {
      errorCode: string; // A1..A4 / B1..B4 / C1..C5 / D1..D4 / E1..E2 / F1..F3 / G1..G4 / H1/H3/H4
      cause: "material-reading" | "method" | "missing-point" | "structure" | "expression" | "time" | "other" | null;
      note: string;
      occurrences: number;
      firstAt: number;
      lastAt: number;
    }
  >;
}
```

- key 形如 `jiangsu-a-2025/q1/A1`；
- 首次勾选 `occurrences=1`；改归因/备注只更新元数据，不累加、不改 `firstAt/lastAt`；
- 只有用户明确点「再次出现 +1」才 `occurrences+1` 并更新 `lastAt`；
- 1 次 = 初现，2 次 = 复发，≥3 次 = 顽固；
- 取消勾选删除整条记录，重新勾选从 1 开始，不保留虚假复发次数；
- H2「分论点并列无递进」已并入 C4，**不可勾选、不可独立计数**，只在 slm-16 的 `retiredCodes` 展示；
- 坏 JSON / 坏 schema / 坏 key / key 与 errorCode 不一致 / occurrences≤0 逐条丢弃，其他有效记录保留。

### 3.2 四周计划 `kg:shenlun-hub:v1:plan`

```ts
interface ShenlunHubPlanV1 {
  schemaVersion: 1;
  completed: Record<string, { completedAt: number }>;
}
```

- key 形如 `w1/slm-02`，week 固定 1..4；
- 勾选写入 `completedAt`；取消勾选删除该键；不显示百分比或掌握度；
- 跨教程项（真题第 1–4 题、全卷复盘）用 `href` 文字链接，不写 `targetPageId`；
- 非法周次、空 itemId、坏 `completedAt` 丢弃，其他有效勾选保留。

## 4. 断言（SLH）

新建 `dashboard/scripts/checks/shenlun-hub.ts`，5 条，**始终运行**（内容未构建也不 skip）：

| id | 检查 |
|---|---|
| SLH-01 | hub 路由存在；`getTutorialDefinition("shenlun-hub")` 为 null；registry 无该 key |
| SLH-02 | registry 8 教程；首页合并两张申论卡并保留其余 6 卡；合并卡指向 hub |
| SLH-03 | errors v1 解析、record/update/confirm/remove、H2 拒绝、坏数据回退 |
| SLH-04 | plan v1 解析、勾选/取消、按周计数、非法周次/空 itemId 回退 |
| SLH-05 | method-start / method-continue / start / review / revise / draft / rework / retest / empty 分支；summary 与首页/hub 同源 |

SLH 只做纯函数、文件与源码契约检查，不读写真实 localStorage、不写库、不发网络。

## 5. 验收命令

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"

npm run verify -- --only=SLH          # 5/5
npm run verify -- --only=SLM          # 23/23
npm run verify -- --only=SLN          # 18/18
npm run verify                        # 291/291

npm run check:tutorial-responsive -- --path=/tutorials/shenlun-hub \
  --viewports 390,768,1440
```

## 6. 已知限制

- 只存本机浏览器：换浏览器、清站点数据或多设备即丢失；**无跨设备同步**。
- 不计算正确率、预测分、掌握度或 AI 分；错题勾选只是人工训练记录，不进入行测错题本。
- 错题本与计划只提供 JSON 复制备份，尚未做导入恢复、导出 Word/PDF。
- 方法导入页 `m2-p*` 从方法论只读投影 3 个块，申论教程搜索索引可能与方法论教程重复；当前未加 `sourceTutorialKey` 排除，已记 `docs/backlog.md`。
- 计划跨教程项用文字链接，不走 `cta-panel.targetPageId`；如果未来要统一站内导航，需要先扩展内容契约。
- hub 不是教程：没有 `TUTORIAL_REGISTRY` 项、没有独立存储 key、没有考点 badge。
