# 架构

> 最后校准：2026-12-27 ｜ 对齐 `main` 真实架构（双 SQLite v11 + 7 门行测 IR + 独立题库 `/qbank` + 申论工坊 + FSRS-6 + 速算训练）
> 口径细节见 [`adr/0001-metrics.md`](adr/0001-metrics.md)，指标字典见 [`metrics.md`](metrics.md)，
> 运维与验收见 [`handover.md`](handover.md)，产品与视觉事实源见 [`../dashboard/apps/web/PRODUCT.md`](../dashboard/apps/web/PRODUCT.md) 与 [`../dashboard/apps/web/DESIGN.md`](../dashboard/apps/web/DESIGN.md)。

## 1. 一句话

一个 Node.js 24 进程运行 Next.js 16（App Router + RSC + Turbopack），一个独立 collector 进程按 ≥150ms 串行队列采集粉笔数据。
系统采用**双 SQLite（WAL）** 物理隔离：
- `dashboard/data/fenbi.db`（9 份迁移）：由 `apps/collector` 唯一写入，`apps/web` 以 `readonly: true` 只读打开；
- `dashboard/data/learning.db`（Schema **v11**）：承接全站 7 门行测 IR 精学/FSRS-6 间隔复习/笔记批注、独立题库（`/qbank`）整套模考会话与专项刷题、申论工坊全量作答与 AI 精批归档、速算训练记录，由 `apps/web` 通过同源 API（`/api/learning`、`/api/shenlun`、`/api/qbank`）读写。

## 2. 系统数据流与读写边界

```mermaid
flowchart LR
  API["粉笔 Web API<br/>tiku.fenbi.com / ke.fenbi.com"]

  subgraph COL["apps/collector（fenbi.db 唯一写进程）"]
    SYNC_JOBS["syncHistory / syncSession / syncDetail<br/>syncErrors / syncReport / syncIncremental"]
    GUARDS["payload-guards<br/>树完整性与防腰斩闸门"]
    SETTINGS_W["settings.ts<br/>设置与蓝图独立 writer"]
  end

  subgraph FDB["SQLite data/fenbi.db（9 迁移 · WAL）"]
    FT["sessions / answers / report_snapshots<br/>keypoint_stats / keypoint_catalog<br/>wrong_questions / daily_rollup<br/>sync_runs / blueprints / plan_weeks"]
  end

  subgraph LDB["SQLite data/learning.db（Schema v11 · WAL）"]
    LT1["行测学习 + 独立题库 + FSRS-6<br/>lesson_progress / question_states<br/>question_attempts / interactive_block_states<br/>user_notes / user_annotations / drill_runs<br/>qbank_sessions（qbank:* 隔离命名空间）"]
    LT2["申论工坊<br/>shenlun_attempts / shenlun_reviews<br/>shenlun_annotations / shenlun_paper_sessions<br/>shenlun_ai_feedback / essay & small work"]
    LT3["速算训练<br/>suansuan_runs / suansuan_state"]
  end

  subgraph CONTENT["本地只读内容与编译产物（content/）"]
    IR["content/.ir/*<br/>7 门行测 IR（193 讲 / 1,540 题）"]
    QB["content/qbank/*<br/>独立成套题库（资料分析 600 题等）"]
    SLB["content/shenlun/*<br/>3 省 21 卷 61 题 + 44 份方法模型"]
    SSB["content/suansuan/*<br/>61/62 期速算题库"]
  end

  subgraph WEB["apps/web（Next.js 16 · 127.0.0.1:3108）"]
    RSC["RSC 页面 + 工作台"]
    API_R["同源 API<br/>/api/health · /api/sync<br/>/api/learning · /api/shenlun · /api/qbank<br/>/api/practice/queue · /api/tutorials/search"]
    ACT["Server Action（设置写路径）"]
  end

  API --> SYNC_JOBS --> GUARDS --> FT
  FT -->|"readonly: true"| RSC
  IR --> RSC
  QB --> RSC
  SLB --> RSC
  SSB --> RSC
  RSC <--> BROWSER["浏览器（仅 loopback / Tailscale）"]
  BROWSER <--> API_R
  API_R <--> LT1
  API_R <--> LT2
  API_R <--> LT3
  ACT --> SETTINGS_W --> FT
  API_R -->|"/api/sync（60s 防抖）"| SYNC_JOBS
```

核心边界：
- **串行采集**：`packages/fenbi/src/http.ts` 维护全局串行队列，请求间隔 ≥150ms；重试也在同一队列槽位内，绝不并发打上游。
- **双库隔离**：`apps/web/src/lib/db.ts` 带 `import "server-only"`，只以 `readonly: true` 打开 `fenbi.db`；设置写路径通过 Server Action 解析 FormData 后 `spawn` `apps/collector/src/settings.ts` 单事务落盘（ADR D30）。
- **同源校验**：`/api/learning`、`/api/shenlun`、`/api/qbank`、`/api/sync` 与 Settings Server Actions 强制同源 `Host` / `Origin` 校验（loopback + 可选 `KG_ALLOWED_HOSTS`）与请求体上限控制。
- **零外部 CDN**：字体走本地 `@fontsource/{fraunces,plus-jakarta-sans,jetbrains-mono}`，教程、独立题库（`/qbank/[bankKey]/assets/*`）与申论资产走本地静态路由，无第三方遥测或外链依赖。

## 3. Workspaces 与脚本

代码根位于 `dashboard/`（npm workspaces）：

| 包 | 路径 | 职责 | 数据库权限 |
|---|---|---|---|
| `@kg/fenbi` | `dashboard/packages/fenbi` | 粉笔 HTTP 客户端：cookie、150ms 串行队列、重试、超时、`AuthError`（401/453） | 无 |
| `@kg/db` | `dashboard/packages/db` | 双库 Schema/迁移（`fenbi.db` 9 迁移 + `learning.db` v11）、repo（含 `qbank-repo.ts`）、指标纯函数、`fsrs.ts`（FSRS-6）、4 考情预设 | `fenbi.db` writer + `learning.db` repo |
| `@kg/tutorial` | `dashboard/packages/tutorial` | 7 门行测教程定义与 IR 编译器（`ir/`）、考点映射、申论 3 省题库/15 讲课表/176 素材卡/44 份方法模型/Murphy MIT 方格引擎 | 无 |
| `@kg/suansuan` | `dashboard/packages/suansuan` | 速算 61/62 期题库解析、容差判分与统计纯函数 | 无 |
| `@kg/qbank` | `dashboard/packages/qbank` | 独立成套题库 schema / 注册表 / 定位高亮匹配（`locator.ts`）/ 结构驱动多科校验器（`validator.ts`） | 无 |
| `@kg/collector` | `dashboard/apps/collector` | 粉笔采集 CLI（`history`/`reports`/`details`/`errors`/`snapshot`/`incremental`/`watch`/`status`/`settings`）与载荷闸门 | **`fenbi.db` 唯一写进程** |
| `@kg/web` | `dashboard/apps/web` | Next.js 16 + React 19 仪表盘、7 门行测 IR 工作台、独立题库（`/qbank`）、申论工坊、速算训练与同源 API | `fenbi.db` 只读；`learning.db` 经同源 API 读写 |

核心工程脚本（`dashboard/scripts/`）：
- `verify.ts`（`scripts/checks/*`）：**30 组 / 375 条**（`FRZ` 13 条离线公式锁 + live 362 条不变量校验，含 `QB` 独立题库门禁组），支持 `--mode=frozen|live|all`、`--only=`、`--json`。
- `backup.ts` / `restore.ts`：`VACUUM INTO` 双库（`fenbi.db` + `learning.db`）快照备份（各保留 14 份）与安全恢复（支持 `--target learning`）。
- 内容构建与校验：`build-*.ts`、`build-tutorial-ir.ts`、`verify-tutorial.ts`、`build-qbank-zlx600.ts`、`verify-qbank.ts`、`build-shenlun-bank.ts`、`build-shenlun-method-models.ts`、`audit-shenlun-method-models.ts`、`build-suansuan.ts`。
- 视觉与交互门禁：`check-tutorial-visual-tokens.ts`、`check-tutorial-responsive.ts`、`check-touch-targets.ts`、`a11y.ts`、`screenshots.ts`、`perf.ts`、`e2e-suansuan.ts`。

## 4. 双 SQLite 数据库与新鲜度边界

### 4.1 `fenbi.db`（9 份迁移 `0001_init.sql`..`0009_sync_runs_index.sql`）

| 概念 | 表/字段 | 语义 |
|---|---|---|
| 采集日志 | `sync_runs` | 每次运行一条：mode / status / requests / failed / error / `heartbeat_at` / 起止时间 |
| 数据截至 | `dataAsOf` | 最后一次**成功的数据写入**（排除 `rollup`），失败回退见 ADR D27 |
| 日汇总 | `daily_rollup` | 按 `Asia/Shanghai` 归日的可重算汇总；`recomputed_at` 不是数据新鲜度 |
| 报告快照 | `report_snapshots` | append-only；预测分 / 排名 / 覆盖的横截面 |
| 错题生命周期 | `wrong_questions` | `cleared_at IS NULL` = 活跃；连续 2 个自然日未出现才标记清除（ADR D15） |
| 考情蓝图 | `blueprints` / `blueprint_modules` | 支持国考 / 江苏 A / 浙江 A / 广东 4 套预设；`target_accuracy` 已接入 `priority.ts` 缺口与 ROI 计算 |

三个时间字段**严禁混用**：`sync_runs.finished_at`（本地采集完成）、`report_snapshots.captured_at`（报告快照抓取）、`daily_rollup.recomputed_at`（汇总重算）。顶栏只显示 `dataAsOf`。

### 4.2 `learning.db`（Schema v11，`packages/db/src/learning-schema.ts`）

| 业务域 | 核心数据表 | 说明 |
|---|---|---|
| 行测精学与 FSRS-6 | `course_meta`、`lesson_progress`、`question_states`、`question_attempts`、`interactive_block_states`、`user_notes`、`user_annotations`、`drill_runs` | Schema v8 将正文互动块与盲测题池物理隔离；Schema v10 在 `question_states` 新增 `fsrs_state_json` / `lapses` / `leech` 支撑 `ts-fsrs` |
| 独立题库（`/qbank`） | `qbank_sessions`（并复用 `question_states` / `question_attempts` / `user_notes` / `user_annotations` 的 `qbank:*` 隔离命名空间） | Schema v11 新增 `qbank_sessions` 记录整套模考/专项会话进度、逐题耗时、作答与排除快照；所有统计查询通过 `course_key = 'qbank:<bankKey>'` 与 7 门教程物理隔离 |
| 申论工坊 | `shenlun_attempts`、`shenlun_reviews`、`shenlun_annotations`、`shenlun_paper_sessions`、`shenlun_prefs`、`shenlun_essay_work`、`shenlun_essay_assets`、`shenlun_small_work`、`shenlun_micro_drills`、`shenlun_ai_feedback` | 覆盖初稿/二稿/重测、12 类统一错因、段落批注、整卷模考、小题/大作文工坊状态与外部 AI 精批结构化回填（Schema v9） |
| 速算训练 | `suansuan_runs`、`suansuan_state` | 记录速算组次成绩、耗时与跨端状态 |
| 元数据与迁移 | `schema_meta`、`migration_log` | Schema 版本管理与旧 `localStorage` 一次性幂等迁移日志 |

## 5. 行测 7 门统一 IR 精学工作台（`/tutorials`）

行测全部 7 门课程统一经 `packages/tutorial/src/ir/` 编译为结构化 `dashboard/content/.ir/<courseKey>/`（`manifest.json` + `lessons/*.json`），由同一套「**1 · 学方法 ↔ 2 · 盲测练**」双阶段工作台渲染：

| `courseKey` | 课程名称 | 所属模块 | 课节数 | 教学块 | 盲测题池 | 说明 |
|---|---|---|---:|---:|---:|---|
| `ziliaofenxi` | 资料分析（花生十三） | 资料分析 | 30 | 416 | 252 | 149 真题 + 103 讲义精编；支持估算填空 |
| `yanyu` | 张弓言语十二箭 | 言语理解与表达 | 29 | 405 | 152 | 76 真题 + 76 讲义精编；附 70 页 PDF 原稿 |
| `panduan` | 判断推理（程意＋薛睿＋聂佳） | 判断推理 | 38 | 415 | 428 | 融合形式/论证/三段论/定义/类比/一拖五；388 真题 + 38 精编 + 2 管综 |
| `tuxing` | 图形推理 · 命题思维（刘义恒） | 判断推理 | 36 | 417 | 119 | 111 真题 + 8 精编；第 6 讲配 R3F v9 3D 空间实验室 |
| `shuliang` | 数量关系（王炎＋小P） | 数量关系 | 32 | 340 | 425 | 372 真题 + 53 精编；数字推理独立拆分至 `shutui` |
| `ketui` | 科学推理 · 广东省考突破 | 判断推理 | 14 | 140 | 75 | 71 盲测真题 + 4 讲义演练（母题已剥离），配矢量原理/电路示意图 |
| `shutui` | 数字推理 · 广东省考突破 | 数量关系 | 14 | 136 | 89 | 82 真题 + 7 精编，全量母题去重与同构脱敏（`IR-12G`） |
| **合计** | **7 门统一 IR 课程** | — | **193** | **2,269** | **1,540** | 全 7 门均纳入编译期防剧透去重与 `IR-12B..G` 门禁 |

关键架构约束：
- **零剧透与防虚假过关**：编译期将 `worked-example` 母题示范与盲测计分池隔离；无标签刷题模式（题型秒判 / 专项小测 / 薄弱诊断 / 到期复习）提交前隐藏课节名、考点标签与图片 `alt` 关键词；禁止看答案后原地重做绕过首答成绩触发虚假 `mastered`。
- **重型互动教具懒加载（`UI-05`）**：15 个动态互动实验室（含图推第 6 讲 R3F v9 + drei + `three-bvh-csg` 3D 空间教具，以及 Mafs / GSAP / Rough.js / React Flow 2D 教具）统一经 `apps/web/src/components/tutorial/blocks/visual-lab-block.tsx` 以 `next/dynamic({ ssr: false })` 按需加载，保证首屏未压缩 JS ≤ 900KB。
- **统一刷题中心与讲义夹**：`/tutorials/practice` 采用轻量首屏 + `/api/practice/queue` 按需组卷（复用 `PracticeQuestionView` 内核直写 `learning.db`）；`/tutorials/notebook` 汇集错题档案、收藏、笔记书签与 7 门课全站速查手册；`/api/tutorials/search` 100% 走 IR 索引且绝不泄露未作答解析。

## 6. 申论工坊架构（`/shenlun`）

申论工坊已全面收敛为基于 `learning.db` 的多省协同通用题型工作台（不再依赖 `localStorage` 主存，不向行测报告树伪造节点）：

- **多省题库基线**（`content/shenlun/bank/manifest.json`）：覆盖 **3 省 / 21 份试卷（16 完整卷 + 5 部分卷）/ 61 道真题 / 447 条原文采分依据（100% 命中）**：
  - `jiangsu-a`（江苏 A）：10 卷（5 完整 + 5 部分，含 2026 回忆参考卷）、28 题、145 条依据；
  - `zhejiang-a`（浙江 A）：5 完整卷、15 题、131 条依据；
  - `guangdong`（广东省市 + 县镇）：6 完整卷、18 题、171 条依据（含 4 道真实「提出对策」题）。
  - 按题型分布：归纳概括 12 / 综合分析 9 / 提出对策 4 / 公文写作 19 / 综合写作 17。
- **配套教研资产**：
  - **44 / 44 道小题句级方法透视模型**（`content/shenlun/method-models/`，`shenlun:method:audit` 0 hard / 0 soft）；
  - **17 篇大作文拆题**（江浙粤全覆盖，均配 ≥300 字结构点评 `SL2-02`）；
  - **176 张零重叠高 ROI 素材武器卡**（`packages/tutorial/src/shenlun-arsenal/`，支持个人星标与 FSRS-6 闪卡）+ **5 档公文 25 格视觉图鉴**；
  - **Murphy MIT 25 格方格布局引擎**（`packages/tutorial/src/shenlun-layout/`，纯 TypeScript 物理占格计算，无外部 UI 依赖）。
- **四格主航道与单主战区**：
  1. `/shenlun` → `/shenlun/learn/[slug]`：**6 篇 15 讲**统一题型课表，贯穿「1 · 学方法（真题示范剧场）↔ 2 · 例题带练（4 步自由划线）↔ 3 · 真题实战」；
  2. `/shenlun/practice`：真题考场（单题配速倒计时、150 分钟省考 / 180 分钟国考整卷模考、10 分钟大作文立意提纲）；
  3. `/shenlun/review`：精修复盘中心与 12 类统一错因处方；
  4. `/shenlun/arsenal`：176 张素材武器卡 + FSRS-6 间隔闪卡 + 5 档公文格纸图鉴；
  5. `/shenlun/q/[paperId]/[questionId]`：统一双栏作答战区（25 格实时硬伤体检、写作期与考场锁定期间严禁剧透证据与透视 `SL2-08`、纸笔手写免打字交卷 `SL2-09`、同屏 10 秒快评、零 API 成本外部 AI 精批 Prompt 打包与 `shenlun_ai_feedback` 结构化回填、红笔二稿逐字 Diff）。
- **遗留路由彻底下线**：原 `/shenlun/method*`（含空壳 `(reader)/layout.tsx`）、`/shenlun/course/[slug]`、`/shenlun/bank`、`/shenlun/papers*`、`/shenlun/workbench*`、`/shenlun/essay*`、`/shenlun/sentences`、`/shenlun/template`、`/shenlun/xiaoti`、`/shenlun/drills` 及 `/tutorials/{review,shenlun-hub,[tutorialKey]/drills}` 等遗留重定向路由已全部下线移除（由 `SL2-12` 与 `PR-05` 守卫）。

## 7. FSRS-6 智能间隔复习体系（`ts-fsrs`）

全站间隔复习由共享纯函数模块 `packages/db/src/fsrs.ts` 统一驱动（基于 `ts-fsrs@^5.4.2` FSRS-6 参数，零 Node/SQLite/DOM 依赖，关闭 fuzz 以确保确定性与可测试性）：

- **行测与独立题库刷题侧**（`learning.db` v11：`question_states.{fsrs_state_json, lapses, leech}`）：
  - 首答正确且无存疑标签不入队；答错按 `Rating.Again` 排入次日重测队列并 `lapses + 1`。
  - **防虚假过关**：答对但超速或自标「不会 / 蒙对 / 大类定偏 / 方法不熟 / 公式题型误判 / 力度辨析 / 推理方向」时自动降档为 `Rating.Hard`。
  - **顽固错题（Leech）**：累计 `lapses ≥ 3` 触发 Leech 预警，需按期连对 3 次解除。
  - **考期钳制与毕业**：结合设置页考试倒计时动态钳制最大间隔（默认上限 90 天）；按期连对 4 次且记忆稳定度 ≥ 14 天毕业出队。
- **申论素材卡侧**（`apps/web/src/lib/shenlun-arsenal-srs.ts` + `shenlun_prefs`）：
  - 176 张素材武器卡支持四档评分（生疏 / 模糊 / 记牢 / 秒背），默认最大间隔 60 天，自动向后兼容历史无 `fsrs` 字段条目。

## 8. 速算训练与统一笔迹内核

- **速算训练**（`/suansuan`、`/suansuan/drill`）：由 `@kg/suansuan` 驱动，收录 61/62 期四海速算题库与 6 类题型速查卡；支持阶梯训练与无限刷题，记录写入 `learning.db`（`suansuan_runs` / `suansuan_state`），与资料分析配速预警联动。
- **原生笔迹内核（`ink-engine`）**：见 [`../dashboard/docs/ink-engine.md`](../dashboard/docs/ink-engine.md)。教程手写批注与速算草稿板共用 `apps/web/src/lib/annotation/{ink,ink-canvas,ink-settings,history}.ts` 的增量 Canvas 绘制内核，已彻底移除第三方 `perfect-freehand` 依赖。

## 9. 粉笔驾驶舱页面与查询边界

| 页面 | 主要数据源 | 关键口径 |
|---|---|---|
| `/overview` | `report_snapshots` + `daily_rollup` + `learning.db` | 报告预测分、按激活预设加权折算分、近 60 天曲线与跨模块今日建议 |
| `/trend` | `daily_rollup` | `Asia/Shanghai` 归日；无作答日留空 |
| `/modules` / `/modules/[module]` | `keypoint_stats` + `blueprints` | 掌握度 = 作答正确率；父节点禁止 sum 子节点；支持按蓝图 `target_accuracy` 计算缺口 |
| `/sessions` / `/sessions/[id]` | `sessions` + `session_chapters` + `answers` | 单场卷面得分率 / 完成度；真题单独成组且无逐题耗时 |
| `/speed` | `answers` + `session_keypoints` | `last60` / `all125`；模块只给均值 |
| `/errors` | `wrong_questions` + `wrong_question_tags` | 活跃错题负债；聚类多标签不可直接相加 |
| `/plan` | `plan_weeks` + `daily_rollup` + `blueprints` | 周目标套卷与每日作答分列 |
| `/settings` | `blueprints` + `sync_runs` | 4 考情预设切换、考期设置、只读同步记录与写路径转发 |

## 10. 部署、运行与降级策略

### 10.1 双形态本机 / 私有部署

```text
macOS launchd（dashboard/deploy/launchd/）
├── com.kaogong.dashboard.web        npm start → next start -H 127.0.0.1 -p 3108
└── com.kaogong.dashboard.collector  npm run sync -- --watch（SYNC_INTERVAL_MS=300000）

Linux systemd（dashboard/deploy/linux/，可选云端私用）
├── kaogong-web.service              npm start（127.0.0.1:3108 + Tailscale + KG_ALLOWED_HOSTS）
└── kaogong-collector.service        npm run sync -- --watch
```

- 备份：`npm run backup`（`VACUUM INTO` 同时导出 `fenbi.db` + `learning.db`，各保留 14 份）；恢复前必须停止 web 与 collector，恢复后重启 web 清进程内缓存。
- 历史 ZCode Sites 只读站打包方案（`KG_READONLY_SITE` / `build-site-stage.ts`）已下线移除。

### 10.2 失败与降级矩阵

| 失败场景 | 系统行为 |
|---|---|
| cookie 失效 | HTTP 401/453 或响应文案命中 → `AuthError` → `sync_runs.status=auth_error`，停止继续空转并在前端显示红色横幅 |
| 网络中断 / 限流 | 指数退避重试（尊重 429 `Retry-After`）→ 失败写 `failed`，前端显示红色横幅并保留旧数据 |
| 采集载荷异常 | `payload-guards.ts` 拦截部分树 / 空页 / 错题数不一致 → 写入 `bad_page` / `too_many_pages` / `empty_page` / `duplicate_exercise`，不写脏库；`sync-banner.ts` 统一按红色失败横幅展示（`UI-04`） |
| 两个 collector 并发 | `sync_runs` 3 分钟僵尸窗口 + 30 秒心跳（`COALESCE(heartbeat_at, started_at)`）+ `id < selfRunId` 互斥 → 后到者标 `locked` 退出，不写库 |
| 空库 | 页面展示中文空态与首次采集/构建引导，不造假数字 |
| `fenbi.db` 不可读 | `/api/health` 返回 503；Web 渲染数据库不可用降级页，不白屏 |
| 报告树父节点 | 每个节点使用自身统计值，禁止 sum 子节点（ADR D19） |
