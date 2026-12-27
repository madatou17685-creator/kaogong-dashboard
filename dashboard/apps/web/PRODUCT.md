# PRODUCT.md · 公考备考学习台账与交互工作台

> 默认架构于 macOS + `launchd`（`127.0.0.1:3108`），亦可选 Linux `systemd` + Tailscale 私有组网（见 `dashboard/deploy/linux/`），服务 **多省市 / 国考联合备考（国考地市执法 + 江苏 A + 浙江 A + 广东）** 的统一学习台账、教程精学、申论实战与速算训练系统。

---

## 1. 产品定位与核心原则

1. **四考情一盘棋，不强塞非考区内容**：
   - 蓝图与推荐系统支持 **江苏省考（A 类，135 题）**、**浙江省考（A 类，120 题）**、**广东省考（90 题）** 与 **国家公务员（地市/执法，130 题）** 四个预设；
   - 根据当前激活蓝图自动隐藏/降权非本考区模块（如广东跳过定义判断、类比推理、一拖五；浙江/国考跳过科学推理、数字推理），并在「今日作战台」与教程推荐中过滤非考区弱项。
2. **数据口径严格分栏，永不混算**：
   - `data/fenbi.db`（由 `apps/collector` 独占写入，`apps/web` 全程只读）：严格区分**报告口径**（粉笔整树预测分与知识点掌握度）与**单场口径**（`last60` 练习速度、最近场次正确率与按激活蓝图自算的加权折算分）；
   - `data/learning.db`（Schema **v11**，WAL 模式）：持久化教程阅读/刷题/间隔复习、独立题库模考会话（`qbank_sessions`）与作答记录（`qbank:*` 独立命名空间）、笔记与手写批注、速算记录与设置，以及申论工坊全部作答、草稿、逐点诊断、外部 AI 批改归档与错因档案。
3. **严格本机闭环与私有组网边界**：
   - 默认 macOS 本机 loopback 闭环：Web 生产监听 `http://127.0.0.1:3108`（开发 `http://127.0.0.1:3107`）；可选 Linux `systemd`（`dashboard/deploy/linux/`）+ Tailscale 私有组网 + `KG_ALLOWED_HOSTS` 白名单，**严禁暴露公网**；
   - 写操作接口（`/api/learning`、`/api/shenlun`、`/api/qbank`、`/api/sync` 与 Settings Server Actions）强制同源 `Host` / `Origin` 白名单校验（`isSameOrigin`，含 `127.0.0.1` / `localhost` / `[::1]` 与可选 `KG_ALLOWED_HOSTS`）、JSON 请求体大小限制与生产环境错误脱敏。

---

## 2. 五大核心业务域

### 2.1 粉笔数据驾驶舱（`/overview`、`/sessions`、`/modules`、`/errors`、`/plan`、`/settings`）
- **今日作战台**：展示报告预测分、按激活预设加权折算分、近 60 天训练曲线、模块配速对比、Top ROI 弱项考点与基于考期倒计时（≤ 14 天进入冲刺）的多信号今日建议。
- **采集守护**：`apps/collector` 通过 `--watch`（指数退避重试 + 心跳互斥锁 + WAL `TRUNCATE` 检点与历史日志裁剪）从粉笔 API 增量同步练习历史、单场报告、逐题明细、错题生命周期与报告快照。

### 2.2 行测 7 门统一 IR 精学工作台（`/tutorials`）
- 覆盖 **资料分析、言语理解、判断推理（融合形式逻辑、论证推理、三段论、定义判断、类比推理与一拖五）、图形推理、数量关系、科学推理、数字推理** 共 7 门统一课程（193 讲 / 2,269 教学块 / 1,540 盲测题），全部编译为结构化 `content/.ir/` 中间表示；
- 支持「1·学方法 ↔ 2·盲测练」双阶段工作台、分篇/子题型直达筛选、全局 100% IR 全文搜索（不剧透未作答解析）、FSRS-6 智能间隔复习与顽固错题预警队列（`/tutorials/practice`）与错题笔记汇总（`/tutorials/notebook`）。

### 2.3 申论工坊多省协同工作台（`/shenlun`）
- **题库规模**：覆盖 **江苏 A / 浙江 A / 广东**（含省市卷与县镇卷）共 21 份试卷（16 份完整真卷 + 5 份部分收录，其中 `jiangsu-a-2026` 明确标注为回忆参考卷）、61 道真题、447 条原文采分依据（100% 命中）、44 道小题句级透视模型、17 篇大作文拆题与 176 张零重叠高 ROI 素材武器卡（支持个人星标 FSRS-6 闪卡）；
- **通用全题型均衡主航道**：以 **6 篇 15 讲统一题型课表**（`/shenlun` → `/shenlun/learn/[slug]`）贯穿「1·学方法 ↔ 2·例题带练 ↔ 3·真题实战」，全面去省份偏置并支持 **150 分钟（省考）/ 180 分钟（国考）** 双套考场配速与整卷模考（`/shenlun/practice`）；单主战区 `/shenlun/q/[paperId]/[questionId]` 收拢 25 格实时硬伤校验、提纲限时带入、同屏 10 秒快评、诚实多源共识标示（本地方法示范稿不计入机构共识）、零 API 成本外部 AI 精批回填（`shenlun_ai_feedback` + `batchUpsertShenlunReviews`）与红笔二稿 Diff，并与 `/shenlun/arsenal`、`/shenlun/review` 构成完整错因闭环。

### 2.4 资料分析高频速算（`/suansuan`）
- 与行测资料分析配速预警联动；内置阶梯题型训练、键盘快捷作答与共享 SVG 自由笔迹草稿板（笔迹内核 `ink.ts` 复用 `@fontsource` 与 Risograph 朱砂墨色）。

### 2.5 独立题库刷题工坊（`/qbank`）
- **定位与隔离**：面向独立成套真题的实战刷题工坊（`/qbank`、`/qbank/[bankKey]/set/[setNo]`、`/qbank/[bankKey]/drill`），在 `learning.db`（Schema v11）中使用 `qbank_sessions` 与 `qbank:*` 独立命名空间，与 7 门行测教程严格隔离；同时在 `/overview` 首页提供轻量只读「独立题库实战」摘要卡直达续刷与到期复习。
- **首期题库（`ziliaofenxi-600`）**：花生十三资料分析 600 题（30 套 / 120 篇 / 600 题 / 178 张图表资产，600/600 定位高亮与 328 题花生结构化批注），内置三大实战形态：
  - **整套 20 题模考**：自动断点续做、卸载 `keepalive` 冲刷、逐题耗时入 FSRS-6 配速降档、按会话隔离空白草稿板、暂停隐藏题面遮罩、对标花生均分战报与逐题材料定位高亮复盘；
  - **单篇精练（一拖五）**：支持逐题盲测、首答不可篡改锁定、模考进行中防剧透锁定与宽表展开；
  - **专项 5 队列（`/drill`）**：按题型分类、低正确率坑题（240 题）、FSRS-6 到期复习、默认盲测错题本与收藏（支持只读切换查看历史解析/笔记），配筛选器与分页跳题。
- **多科扩展预留**：通过 `QbankStructureSpec`（`material-sets` / `standalone-sets`）驱动校验器，为后续接入言语、判断、图推、数量四科成套题库预留结构化底座。

---

## 3. 视觉系统与质量门禁

- **视觉规范**：见 [DESIGN.md](DESIGN.md)（Paper-and-Ink Risograph + 双主题高对比度 + 本地捆绑 `@fontsource/{fraunces,plus-jakarta-sans,jetbrains-mono}`）。
- **工程验收命令**：
  - `npm run lint`（ESLint + React 19 Compiler 检查，要求 0 错误 0 警告）
  - `npm run typecheck`（TypeScript 全量静态类型检查）
  - `npm test`（`node --test` 纯函数、双 SQLite repo 与 HTTP API 集成测试，当前 910 条 / 46 suites）
  - `npm run build`（Next.js 16 生产构建）
  - `npm run qbank:verify`（独立题库结构、定位高亮、分类与资产门禁）
  - `npm run verify`（`scripts/verify.ts`，覆盖 **30 组 / 375 条**，其中 `FRZ` 13 条离线公式锁 + live 362 条不变量校验，含 `QB` 3 条独立题库门禁）
