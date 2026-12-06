# 架构

> 最后更新：2026-11-26 ｜ 对应架构与工程演进对齐（双库 + 申论 2.0 + 8 门 IR 教程）
> 口径细节见 [`adr/0001-metrics.md`](adr/0001-metrics.md)，指标字典见 [`metrics.md`](metrics.md)，
> 运维步骤见 [`handover.md`](handover.md)。

## 1. 一句话

一个 Node 24 进程跑 Next.js RSC，一个独立 collector 进程按 150ms 串行队列采集粉笔数据。
系统采用**双 SQLite** 分工：`data/fenbi.db` 由 collector 唯一写入、web 只读打开；
`data/learning.db`（Schema v7）承接全站本地学习、申论 2.0 与速算账本，由 web 的同源 API 读写并在 Mac / iPad 间实时同步。

## 2. 数据流

```mermaid
flowchart LR
  API["粉笔 Web API<br/>tiku.fenbi.com / ke.fenbi.com"]

  subgraph COL["apps/collector（唯一写库）"]
    H["syncHistory<br/>练习历史"]
    R["syncSession<br/>单场 report"]
    D["syncDetail<br/>逐题明细"]
    E["syncErrors<br/>错题树"]
    S["syncReport<br/>报告快照"]
    I["syncIncremental<br/>--watch 编排"]
  end

  subgraph DB["SQLite data/fenbi.db（WAL）"]
    T1["sessions / session_chapters / session_keypoints"]
    T2["answers"]
    T3["report_snapshots / keypoint_stats / keypoint_catalog"]
    T4["wrong_questions / wrong_question_tags"]
    T5["daily_rollup / sync_runs / blueprints / plan_weeks"]
  end

  subgraph Q["packages/db"]
    M["queries / metrics<br/>覆盖 · ROI · 折算分 · 速度 · 习惯 · 错题负债"]
  end

  subgraph WEB["apps/web（只读）"]
    RSC["RSC 页面 + Server Components"]
    ACT["Server Action<br/>设置写路径"]
    SYNC["POST /api/sync<br/>60s 防抖"]
  end

  API --> H
  API --> R
  API --> D
  API --> E
  API --> S
  I --> H
  I --> R
  I --> D
  H --> T1
  R --> T1
  R --> T2
  D --> T2
  S --> T3
  E --> T4
  H --> T5
  R --> T5
  D --> T5

  T1 --> M
  T2 --> M
  T3 --> M
  T4 --> M
  T5 --> M
  M --> RSC
  RSC --> BROWSER["浏览器<br/>http://127.0.0.1:3108"]
  ACT --> WRITER["apps/collector/src/settings.ts<br/>独立 writer 进程"]
  WRITER --> T5
  SYNC --> I
```

关键点：

- **所有粉笔请求串行**：`packages/fenbi/src/http.ts` 的全局队列，请求间隔 ≥150ms；
  重试也在同一队列槽位内，绝不并发。
- **写库只有 collector**：web 通过 `openReader()` 以 `readonly: true` 打开；
  `apps/web/src/lib/db.ts` 带 `import "server-only"`。
- **设置写路径**：Server Action 只做 FormData 解析，`spawn` collector 的 settings writer，
  writer 重新校验后单事务写库（ADR D30）。
- **手动同步**：`POST /api/sync` 先做 Origin/Host 校验与 60s 防抖，再 spawn
  `collector --incremental --json`，stdout 只取最后一行 JSON（ADR D10）。

## 3. Workspaces

| 包 | 路径 | 职责 | 写库 |
|---|---|---|---|
| `@kg/fenbi` | `packages/fenbi` | 粉笔 HTTP 客户端：cookie、150ms 串行队列、重试、超时、接口封装 | 否 |
| `@kg/db` | `packages/db` | 双库 schema/迁移（`fenbi.db` + `learning.db` v7）、读写连接、repo、查询与指标纯函数 | `fenbi.db` writer + `learning.db` repo |
| `@kg/collector` | `apps/collector` | 采集 CLI：history / report / detail / errors / snapshot / incremental / watch / settings | **`fenbi.db` 唯一写进程** |
| `@kg/web` | `apps/web` | Next.js 16 App Router + RSC；页面、工作台、`/api/health`、`/api/sync`、`/api/learning`、`/api/shenlun` | `fenbi.db` 只读；`learning.db` 同源 API 读写 |

脚本：`scripts/verify.ts`（动态分组，实时列表见 `npm run verify -- --help`）、`scripts/backup.ts` / `restore.ts`（双库快照与恢复）、
`scripts/build-site-stage.ts`（`KG_READONLY_SITE=1` 只读站打包；learning.db 指向 `$DATA_DIR` 并放行学习写入）、`scripts/pull-site-learning.ts`（部署前把线上学习数据拉回本机）、`screenshots.ts` / `a11y.ts` / 各类 `e2e-*.ts`、`perf.ts`、`explain.ts`。

## 4. 数据库与新鲜度

| 概念 | 表/字段 | 语义 |
|---|---|---|
| 采集日志 | `sync_runs` | 每次运行一条：mode / status / requests / failed / error / 起止时间 |
| 数据截至 | `dataAsOf` | 最后一次 **成功的数据写入**（排除 `rollup`），失败时的回退见 D27 |
| 日汇总 | `daily_rollup` | 按 Asia/Shanghai 归日的可重算汇总；`recomputed_at` 不是数据新鲜度 |
| 报告快照 | `report_snapshots` | append-only；预测分/排名/覆盖的横截面 |
| 错题生命周期 | `wrong_questions` | `cleared_at IS NULL` = 活跃；清除按自然日连续 2 天未出现（D15） |

**不要把三个时间混用**：

1. `sync_runs.finished_at`：本地采集完成时间；
2. `report_snapshots.captured_at`：报告快照抓取时间；
3. `daily_rollup.recomputed_at`：汇总重算时间（跑 `--rollup` 就会变）。

顶栏只显示 `dataAsOf`；页脚可并列报告快照与汇总重算时间。

## 5. 页面与查询边界

| 页面 | 主要数据源 | 关键口径 |
|---|---|---|
| `/overview` | `report_snapshots` + `daily_rollup` | 报告掌握度与单场行为分列 |
| `/trend` | `daily_rollup` | Asia/Shanghai 归日；无作答日留空 |
| `/modules` | `keypoint_stats` | 掌握度 = 作答正确率；父节点禁止 sum 子节点 |
| `/sessions` | `sessions` | 单场卷面得分率 / 完成度；真题单独成组 |
| `/sessions/[id]` | `sessions` + `session_chapters` + `answers` | 真题无逐题耗时 |
| `/speed` | `answers` + `session_keypoints` | last60 / all125；模块只给均值 |
| `/errors` | `wrong_questions` + `wrong_question_tags` | 负债 849；聚类多标签不可相加 |
| `/plan` | `plan_weeks` + `daily_rollup` + 蓝图 | 周目标套卷与每日作答分开 |
| `/settings` | `blueprints` + `sync_runs` | 只读展示 + 写路径转发 |

## 6. 部署与运行

```text
launchd
├── com.kaogong.dashboard.web       npm start → next start -H 127.0.0.1 -p 3108
└── com.kaogong.dashboard.collector npm run sync -- --watch（SYNC_INTERVAL_MS=300000）
```

- web 只监听 `127.0.0.1:3108`；开发用 3107，生产用 3108；远程访问通过 Tailscale Serve（不改 `0.0.0.0`、不用 Funnel）。
- `KG_READONLY_SITE=1` 时，`api/sync` 与设置 Server Action 返回只读拒绝；若同时 `KG_ALLOW_LEARNING_WRITES=1`，`api/learning` 与 `api/shenlun` 仍可写，但 learning.db 指向平台 `$DATA_DIR`（临时目录，重启/重新部署清空）。静态/部署打包由 `scripts/build-site-stage.ts` 复制 `learning.db`、`fenbi.db.gz`（启动时解压到 `$DATA_DIR`，规避单文件 25MB 上限）、`method-models/`、`deepening/option-notes.json` 与 `content/.ir/`；部署前用 `npm run site:pull` 把线上进度拉回本机。
- 日志：`logs/web.log`、`logs/web.err.log`、`logs/collector.log`、`logs/collector.err.log`。
- 备份：`npm run backup`（`VACUUM INTO` 同时导出 `fenbi.db` 与 `learning.db`，各保留 14 份）；恢复：`npm run restore -- <file>`（支持 `--target learning`）。
- 恢复前停 web/collector；恢复后需重启 web（清理进程内缓存）。

## 7. 失败与降级

| 失败 | 行为 |
|---|---|
| cookie 失效 | HTTP 401/453 或文案命中 → `AuthError` → `sync_runs.status=auth_error`，页面红横幅 |
| 网络断 | 指数退避重试 3 次 → `failed`；页面红横幅，保留旧数据 |
| 两个 collector 并发 | `sync_runs` 3 分钟僵尸窗口 + 30 秒心跳（`COALESCE(heartbeat_at, started_at)`）+ `id < selfRunId` 互斥 → 后到者 `locked`，不写库 |
| 空库 | 页面显示中文空态与首次采集引导，不造假数字 |
| DB 被移走/不可读 | `/api/health` 503；web 显示数据库不可用，不白屏 |
| 报告树父节点 | 每个节点用自己的值；禁止 sum 子节点（D19） |

## 教程内容流水线（T10，2026-10-22）

资料分析走“站方 API → JSON 快照”；张弓言语、形式逻辑、论证逻辑、图形推理走“本地 PDF → 提取/裁图 → 作者稿 → 构建”。
五条线最终都产出同一套 `RawPage`，由同一个阅读器渲染。

```mermaid
flowchart LR
  A[本地 PDF 14 个 / 89 页] --> B[audit-yanyu.ts<br/>复制 + sha256 + 页数]
  B --> C[extract-yanyu.swift<br/>PDFKit 250dpi JPEG + Vision OCR]
  C --> D[content/yanyu/<br/>source / assets / ocr / audit.json]
  D --> E[作者稿 src/*.json<br/>答案人工核对 answerVerified]
  E --> F[build-yanyu.ts<br/>门禁 + 剥离作者字段]
  F --> G[pages/*.json + outline.json + manifest.json]
  G --> H[apps/web<br/>/tutorials/yanyu/...]
  H --> I[localStorage<br/>进度 / 答案 / 书签 / 笔记 / 批注]
```

**读写边界**：流水线只读源 PDF、只写 `dashboard/content/yanyu/`（gitignored）；
web 只读内容目录，不写数据库，不请求站方。

**质量门禁**（`build-yanyu.ts`，失败不生成 pages）：

1. `page.id` 与文件名一致，且符合 `yanyu-c{章}-p{页}`；
2. 每道 `example-reveal` 必须 `answerVerified: true`，答案 ∈ options；
3. `analysis` 非空；选项 `note` 非空字符串、`noteTone` 白名单；
4. `pdf-page.src` 以 `assets/` 开头且文件存在，`pageNumber` 在 `source-pages.json`，
   `ocrText` 非空，`width/height` 为正；
5. 所有 `sectionNav.targetBlockId` 存在；
6. 构建后剥离 `answerVerified`，`pages/*.json` 是纯 `RawPage`。

**PDF 规格**：250dpi、JPEG q60（q88 单页约 1.3MB，超出 400–800KB 目标）、
文件名 `{sha256}.jpg`、保留整页（页眉/页码/手写批注不裁）。
OCR 只进搜索索引与 `ocrText` 字段，不作为题干/答案来源。

**教程注册表**：`packages/tutorial/src/registry.ts` 统一 key / contentDir / moduleName /
basePath / keypoints / sourceLabel；新增教程只加一条记录 + 一个内容目录。

**T10.5 最终状态（2026-10-23）**：张弓言语 29/29 页全部导入，367 块、142 道互动题、
76 个原稿 `pdf-page`、9/9 章末总结；canonical 66 个正文页 1–66 无缺口无重复。
`tutorial:verify --tutorial all` 三个教程各 17/17，`verify` 174/174。

**M11（2026-10-23）形式逻辑**：源 PDF 是 BOOX 导出——印刷正文为矢量文字、手写批注为
整页位图 + 隐藏 OCR 层、答案是矢量荧光笔笔迹。因此审计改用 `scripts/pdf/extract-xingshi.py`
（Python 3 + PyMuPDF，**仅作者期**）：按字体拆印刷/手写，提取荧光笔 stroke 的 bbox，
250dpi JPEG 由同一脚本渲染。题面切分与「笔迹 × 选项」匹配在
`scripts/lib/xingshi-inventory.ts`（纯函数 + 11 条单测）。构建门禁与言语共用
`scripts/lib/tutorial-build.ts`；yanyu 迁移后 pages/outline 哈希不变。
`pdf-page.pageNumber` 用 PDF 顺序页 1–80（页脚页码按三个分册重排，不能当唯一键）。
当前 34/34 页、343 块、154 道互动题、80 张原稿；第 2–8 章共 34 页。
`tutorial:verify` 17/17，`verify` 174/174。

**M12（2026-10-24）论证逻辑**：同一份 BOOX PDF 的论证逻辑分册（213 页，教程范围 p1–p200）。
作者期管线固定为 **PDF → PyMuPDF 审计 → 作者稿 src → build → pages**：

```mermaid
flowchart LR
  A[本地 PDF<br/>213 页 / 47.4 MB] --> B[scripts/pdf/extract-lunzheng.py<br/>PyMuPDF：文字层 / 红笔 stroke / 250dpi JPEG]
  B --> C[scripts/audit-lunzheng.ts<br/>+ scripts/lib/lunzheng-inventory.ts<br/>题面切分 + 红笔候选]
  C --> D[content/lunzheng/<br/>source / assets / ocr / lines / highlights / inventory]
  D --> E[作者稿 src/*.json<br/>356 题 answerVerified + 12+12 互动]
  E --> F[scripts/build-lunzheng.ts<br/>78 页 PLAN + option-spillover 门禁]
  F --> G[pages/*.json + outline.json + manifest.json]
  G --> H[apps/web<br/>/tutorials/lunzheng/...]
  H --> I[localStorage<br/>kg:tutorial:v1:lunzheng]
```

**读写边界**：`dashboard/content/lunzheng/` 是**本机只读内容目录**，web 只读不写；
其中 `source/`、`assets/`（200 张 250dpi JPEG，约 91 MB）、`ocr/`、`pages/`、
`outline.json`、`manifest.json`、`source.json`、`source-pages.json`、`lines.json`、
`highlights.json`、`question-inventory.json` 全部 **gitignored**，不提交、不分发。
只有作者稿 `src/*.json`、`gen-*.mjs`、`README.md`、`canonical-map.md`、
`question-inventory.md` 进 git。运行时不需要 Python / PyMuPDF，也不需要访问 PDF 源文件。

**当前状态（2026-10-24）**：78/78 页、835 块、356 题、200 张原稿、12 组结构拆解 +
12 组分类互动、0 未知块 / 0 缺失资源。四教程 `tutorial:verify` 各 17/17；
`npm run verify` 193/193；`npm test` 162/162；`npm run e2e:lunzheng` 188/188 断言。
证据在 `dashboard/docs/evidence/t13-lunzheng/`（15 张截图 + responsive / a11y / e2e）。

**M14（2026-10-26）图形推理**：第五个教程，源是 136 页讲义 + 171 页笔记，讲义无文本层，
题目是“复合位图 + 矢量文字”，选项行有稳定竖线边框。管线固定为
**PDF → 250dpi 渲染/OCR → inventory → 作者稿 src → build → pages**：

```mermaid
flowchart LR
  A[讲义 136 页 + 笔记 171 页<br/>本地 PDF] --> B[scripts/pdf/extract-tuxing.py<br/>PyMuPDF 250dpi + Tesseract chi_sim]
  B --> C[content/tuxing/<br/>render / ocr / assets<br/>question-inventory.json / exceptions.json]
  C --> D[作者稿 src/*.json<br/>36 页 / 161 题 / 134+27 选项]
  D --> E[scripts/build-tuxing.ts<br/>36 页 PLAN + 门禁]
  E --> F[pages/*.json + outline.json + manifest.json]
  F --> G[apps/web<br/>/tutorials/tuxing/...]
  G --> H[localStorage<br/>kg:tutorial:v1:tuxing]
```

**裁图要点**：题干取复合图上带；选项用竖线列投影切格（5 竖线=4 格、6 竖线=5 格）；
解析图只取「破解出题者小心思」面板内嵌图；文字选项直接使用 inventory `text`；
特殊布局（2×2、parts、text-options、row、显式 bbox）写 `crop-overrides.json`，
例外写 `exceptions.json`（56 条 resolved / 0 open）。

**读写边界**：`dashboard/content/tuxing/` 是**本机只读内容目录**，web 只读不写；
`source/`、`render/`、`ocr/`、`assets/`（约 1.1k 张 PNG）、`pages/`、`outline.json`、
`manifest.json`、PDF 全部 **gitignored**，不提交、不分发。只有作者稿 `src/*.json`、
`README.md`、`answer-key.json`、`question-inventory.json`、`qa-crops.md`、
`exceptions.json`、`crop-overrides.json`、`source-pages.json` 进 git。
运行时不需要 Python / Tesseract，也不访问 PDF 源文件。

**当前状态（2026-10-26）**：36/36 页、427 块、161 题、134 图片选项 + 27 文字选项、
725 图（723 唯一）/ 28 表、0 未知块 / 0 缺失资源。五教程 `tutorial:verify` 各 17/17；
`npm run verify` **216/217**（仅 RPT-07 排名百分位基线漂移）；`npm test` 162/162；
`npm run e2e:tuxing` 135/135 断言；36 页 × 390/768/1440 = 108/108；截图 174/174；
a11y 56 页 / 0 失败。证据在 `dashboard/docs/evidence/m14.5/`。

**全局 media clamp（M14.4）**：`apps/web/src/lib/media.ts` 的
`clampMaxWidth(value)` 统一返回 `min(value, 100%)`，接入 `Figure` /
`ZoomableImage` / `QuestionCard` / `RichText` / `HintHighlight` / `DataTable`。
图推作者稿里的 `44rem` / `52rem` / `8.5rem` 不再在 768/390 撑破正文；
原始值不改，页面仍用同一套组件。M14.5 修复了 `question-card` 把
`text: []` 当成“有文字”的判定，图片选项恢复 2×2/4 列网格。

**M17（2026-10-31）数量关系**：第六个教程，13 份笔记 144 页 + 3 份讲义 + 1 份课后解析；
12 份笔记无文本层，统一 250dpi 渲染 + Vision OCR。管线：

```text
数量关系 PDF（13 册 / 144 页）
  → PDFKit 250dpi + Vision OCR（复用 scripts/pdf/extract-yanyu.swift，不改）
  → content/shuliang/{source,assets,ocr,source-pages.json,audit.json}
  → question-inventory.json（pp.1–144 共 326 条记录 / 325 个不同例；178 导入）
  → gen-c1..c13.mjs → src/*.json（48 页）
  → build-shuliang.ts（48 页 PLAN）→ pages/outline/manifest
  → apps/web /tutorials/shuliang/...
```

- `source-pages.json` 只映射 13 份笔记的 144 页；讲义/课后解析只作校对，不进页码表。
- `scripts/audit-shuliang.ts` 先复制 17 个源文件并核对附录 A sha256，再串行渲染；
  `--check` 只读校验 144/144 asset+ocr、页码 1–144 连续、footerMismatches 均带 reason。
- 构建复用 `scripts/lib/tutorial-build.ts` 门禁；`build-shuliang.ts` 只写 48 页 PLAN、
  meta id 4、manifest `shuliang/xiaop-13`、默认 `shuliang-c1-p0`。
- `content/shuliang/` 与 `content/ziliaofenxi` 等一样是**本机只读内容目录**：
  web 只读，不写 DB；`source/`、`assets/`、`ocr/`、`pages/`、`outline.json`、
  `manifest.json` gitignored；作者稿与文本清单 `git add -f`。
- 当前全量 **48/48 页 / 747 块 / 178 题 / 144 原稿**；`tutorial:verify` 六教程各 17/17；
  `verify` **245/245**；证据 `dashboard/docs/evidence/m17-full/`。

## 申论内容流水线（M18，2026-11-02）

第七个教程，也是第一个**非行测**教程：没有粉笔报告树，`moduleName=null`，
不伪造考点 badge、不计算正确率。唯一内容源是 `packages/tutorial/src/shenlun-bank/source/paper.json`。

```mermaid
flowchart LR
  A[用户提供 4 份原件<br/>试卷 / 答案解析 / 带格卷 / docx] --> B[content/shenlun/source/<br/>只读副本 + sha256]
  B --> C[packages/tutorial/src/shenlun-bank/source/paper.json<br/>7 材料 / 4 题 / 11 答案 / 18 评分点]
  C --> D[packages/tutorial/src/shenlun-build.ts<br/>unknown 校验 + 证据连续 + questionHash]
  D --> E[scripts/build-shenlun.ts<br/>pages/outline.json/manifest.json]
  E --> F[apps/web /tutorials/shenlun/...]
  F --> G[localStorage kg:shenlun:v1<br/>草稿 / attempt / 逐点复盘]
  F --> H[packages/tutorial/src/shenlun-layout/<br/>Murphy MIT 方格引擎（纯函数）]
```

**两条 localStorage key 的边界**：

| key | 归属 | 内容 | 写入方 |
|---|---|---|---|
| `kg:tutorial:v1:{tutorialKey}` | 旧教程 + 申论阅读进度 | `lastPageId`、页阅读百分比、书签、笔记、批注 | `TutorialProgressProvider` |
| `kg:shenlun:v1` | 申论作答 | `drafts`（含本稿 startedAt/mode/目标条目）、`attempts`（最多 20/题，含内容点 reviews 与大作文 essayReviews）、改写/闭卷模式 | `use-shenlun-progress` |

两者互不改 schema：申论答案不写进 `kg:tutorial:v1:*` 的 `choice/correct`；
阅读进度仍走旧 key。申论的 `partial/missed/needs-work` 不进入选择题复习中心。
新增字段全部为可选，旧记录不改写；`questionHash` 或 `rubricVersion` 不匹配的
attempt 只作为历史保留，不计入当前卷统计。

**读写边界**：`content/shenlun/` 本机只读；web 不写 DB、不请求外网、不调模型。
全文搜索只允许同源 GET `/api/tutorials/search`，且申论索引排除
`references / rubric / essayCriteria / materialEvidence / answerText`；
E2E 记录作答全程 0 外部请求 / 0 模型请求 / 0 非 GET 请求。

**页面投影**：`paper.json → M+Q+2 = 13 页`。作答页除本题材料快照外，还带
不带正文的 `materialIndex`，用于把评分点证据（可能来自关联材料之外，如 Q4 证据在资料 6）
准确跳回材料页段落锚点。

**方格引擎**：只移植 Murphy3569/shenlun-answer-sheet 固定 commit `08c3a63` 的
纯 TypeScript 布局文件（MIT），不搬 React 应用、caret 编辑器、PDF/DOCX、字体或新依赖。
详见 `docs/shenlun-module.md` 与 `packages/tutorial/src/shenlun-layout/README.md`。

## 申论 M24 整卷会话与目标卷（2026-11-06）

```mermaid
flowchart LR
  A[/shenlun Hub] --> B[active session]
  B --> C[最近 completed session]
  C --> D[target paper]
  D --> E[默认 2026]
  A --> F[/shenlun/papers/:id]
  F --> G[kg:shenlun-paper:v1]
  G --> H[/shenlun/q/:paper/:q?from=paper]
  H --> I[kg:shenlun:v1 attempts]
  I --> J[本次会话覆盖 = submittedAt >= startedAt + 当前 hash/rubric]
```

- 新 key `kg:shenlun-paper:v1` 只存会话；`kg:shenlun:v1` attempt schema 不变。
- `kg:shenlun-hub:v1:target` 只存完整卷 paperId；坏数据回退 2026。
- Hub 的 28 题 / 10 卷 / 17 节 / 20 项计划全部回子页；Hub 不保留隐藏列表。
- 详细决策见 `docs/adr/0004-shenlun-paper-session.md`。

## 申论 M28 给定资料批注（2026-11-07）

| key | 归属 | 内容 | 写入方 |
|---|---|---|---|
| `kg:shenlun-annotation:v1` | 给定资料文字批注 | 按 `questionKey` 分组的字符级批注：`paragraphId + start/end + quote + color + note` | `use-shenlun-annotations` |

- 批注只属于一道题，`paperId/questionId` 不同即不可见；
- 作答页 aside/抽屉与方法论「真题带做」页共用同一 key 与渲染层；
- 只存本机，不写 DB、不请求服务端；不进入 KPI/正确率/掌握度；
- offset 是段落 `text` 的 UTF-16 下标，quote 用于原文变化后的唯一位置恢复；
- 详细规则见 `docs/shenlun-annotations.md`。

## 申论 M29 大作文方法训练（2026-11-10）

| key | 归属 | 内容 | 写入方 |
|---|---|---|---|
| `kg:shenlun-essay-train:v1` | 大作文方法训练 | 按 `questionKey` 分组的三步作答、训练草稿、训练提交与自评 | `use-shenlun-essay-train` |

- 只存本机；不写 `kg:shenlun:v1`、不生成 attempt、不进正确率 / 预测分；
- 与 `kg:shenlun-essay-outline:v1`（提纲）、`kg:shenlun-template:v1`（模板草稿）并排，互不改 schema；
- 路由：`/shenlun/essay/train`，服务端只投影题干、分值、字数、采分点标签与给定资料，不带完整范文；
- 详细规则见 `docs/shenlun-essay-train.md`。

## 申论 M30–M32 多省题库与视图（2026-11-12）

```mermaid
flowchart LR
  A[content/shenlun/bank/manifest.json<br/>两省合计 43 题] --> B[sliceShenlunBankManifest<br/>province]
  B --> C[buildShenlunBankStats<br/>当前省 28 / 15]
  B --> D[当前省 papers / questions]
  D --> E[Hub / bank / papers / q]
  D --> F[essay drills<br/>江苏 6 Q4 / 浙江 5 Q3]
  C --> G[localStorage<br/>paperId / questionKey 隔离]
```

- 单一题库 + `province`；江苏默认、浙江显式 `?province=zhejiang-a`；非法回退江苏。
- `complete` 按省期望题号判定（江苏 q1–q4、浙江 q1–q3）；全量 43 只作运维口径。
- 详情页由 `paper.province` / `question.province` 决定文案，不依赖 query。
- 浙江 2022 缺卷；浙江参考统一「粉笔参考答案」，不冒充袁东范文。
- 浙江考情卡在 `packages/tutorial/src/shenlun-province-guide.ts`，Hub 只在浙江渲染。
- 决策与代价见 `docs/adr/0005-shenlun-multi-province.md`；题库契约见 `docs/shenlun-bank.md`。

### 申论相关 localStorage key（M30–M32 后）

| key | 归属 | 隔离依据 | 说明 |
|---|---|---|---|
| `kg:shenlun:v1` | 作答 / 自评 | `questionKey` | 两省不混算；最多 20 attempt/题 |
| `kg:shenlun-paper:v1` | 整卷会话 | `paperId` | 浙江会话不进入江苏 `x/5` |
| `kg:shenlun-hub:v1:errors` | 错题 | `paperId/questionId/errorCode` | Hub 按当前卷 paperId 过滤 |
| `kg:shenlun-annotation:v1` | 材料批注 | `questionKey` | 仅本题可见 |
| `kg:shenlun-essay-outline:v1` | 作文提纲 | `questionKey` | 浙江 Q3 与江苏 Q4 独立 |
| `kg:shenlun-essay-train:v1` | 三步训练 | `questionKey` | 江苏 6 / 浙江 5 分母 |
| `kg:shenlun-template:v1` | 模板草稿/我的模板 | `templateId + questionKey` | 同年不同题不串 |
| `kg:shenlun-hub:v1:target` | 江苏目标卷 | 江苏完整卷 | 旧 key + 旧 payload 兼容 |
| `kg:shenlun-hub:v1:target:zhejiang-a` | 浙江目标卷 | 浙江完整卷 | 独立 key，不写江苏 |
| `kg:shenlun-hub:v1:plan` | 4 周计划 | 江苏 | 浙江暂不使用 |

### 新增脚本与数据位置

- `scripts/import-zhejiang-bank.ts`：浙江 5 卷 raw 导入器；默认 dry-run，`--write` 才写盘；
  只读外部资料目录，不复制 raw/PDF/DOCX。
- `scripts/e2e-shenlun-zhejiang.ts`：`e2e:shenlun-zhejiang`，覆盖切省、统计隔离、
  目标卷隔离、错题隔离、浙江作文/训练/模板、批注冒烟与运行时边界。
- `packages/tutorial/src/shenlun-province-guide.ts`：浙江考情事实卡；
  数字由单测对照 manifest，不在 UI 另维护。
- `packages/tutorial/src/shenlun-essay-drills.ts`：两省作文 drills；
  江苏 6 Q4、浙江 5 Q3，`shenlunEssayDrillByYear(year, province)` 必传省份。

- 当前状态随后续里程碑持续演进：行测已扩展至 **8 门 IR 教程**（含资料分析、言语、形式逻辑、论证逻辑、图形推理、数量关系、定义判断、一拖五）+ 统一刷题中心 `/tutorials/practice` + 错题本 `/tutorials/notebook`；申论已演进为 **申论 2.0（`learning.db` 持久化 + `/shenlun/*`）**，所有学习、速算、申论记录不再依赖浏览器隔离的 `localStorage` 作为主存。
- 下方章节保留早期流水线与 key 契约记录作历史口径参考。
