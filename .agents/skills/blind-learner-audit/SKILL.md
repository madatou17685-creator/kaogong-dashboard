---
name: blind-learner-audit
description: >-
  Executes a two-phase blind learner experience audit for any Xingce tutorial
  course or the Shenlun workshop: Phase 1 locks commit and SHA-256 DB baselines,
  starts an isolated sandbox port, and conducts zero-spoiler real-browser
  testing with sealed logs; Phase 2 quantifies root causes in source and IR and
  writes a structured report. Use this skill when the user requests a blind
  review, learner UX audit, or anti-spoiler diagnostic report.
---

# Blind Learner Audit（两阶段盲体验审查 Runbook）

> 提炼自本仓库三份历史审查报告（`review-tuxing-blind-2026-12-23.md`、`review-ziliaofenxi-blind-2026-12-22.md`、`shenlun-workshop-experience-report.md`）。核心报告结构与故意犯错矩阵见 [references/report-template.md](./references/report-template.md)。

## 0. 审计铁律（贯穿全程）

1. **两阶段严格隔离**：阶段一完成并封存原始日志前，**严禁**阅读源码、`dashboard/content/`、`README.md`、`PRODUCT.md`、`docs/` 或 `git log`，仅以纯学习者身份操作真实 Web 页面。
2. **先写日志后揭晓**：每道盲测题必须先在 `<scratch>/blind-answer-log.md` 写下观察、推理与拟选答案，再点击提交查看正误与解析。
3. **证据标注诚实**：全文区分 **`[亲身体验]`**（阶段一真实踩到的现象）、**`[读文件确认]`**（阶段二核实的源码/IR/文档事实）、**`[分析推断]`**（教研推论）；未覆盖课节与功能必须如实声明。
4. **全程只读零污染**：不改业务代码、不改内容文件、不写入真实 `dashboard/data/*.db`，不读取 `.secrets/` 或 `.env`。

## Phase 0：版本锁定、SHA-256 基线与沙盒启服

1. **锁定版本与干净树**：
   ```bash
   git rev-parse HEAD
   git status --short
   ```
2. **记录真实库 SHA-256 基线**（覆盖全部文件含 `-wal` / `-shm`，切勿用 sqlite 写操作打开）：
   ```bash
   mkdir -p "<scratch>"
   cd dashboard && shasum -a 256 data/* > "<scratch>/data-sha256.baseline"
   ```
3. **启动隔离端口沙盒服务**（避开 `3107` 开发 / `3108` 生产）：
   - 核查 `dashboard/apps/web/.next/BUILD_ID` 时间戳是否早于 HEAD 提交；若落后或无构建产物，优先用 `next dev` 起独立端口，确保运行代码与锁定 commit 100% 一致。
   - **必设两个关键环境变量**：
     - `KG_LEARNING_DB_PATH="<scratch>/blind-learning.db"`（从空白学习库起步）
     - `KG_ALLOWED_HOSTS="127.0.0.1:3199,localhost:3199"`（确保 `apps/web/next.config.ts` Server Actions 同源白名单放行 `3199` 端口）
   - 若需额外确保 `fenbi.db` 隔离，可先只读拷贝副本至 `<scratch>/fenbi-copy.db` 并设置 `DB_PATH`。
   - 示例：
     ```bash
     cd dashboard && \
       KG_LEARNING_DB_PATH="<scratch>/blind-learning.db" \
       KG_ALLOWED_HOSTS="127.0.0.1:3199,localhost:3199" \
       npx --workspace @kg/web next dev -H 127.0.0.1 -p 3199
     ```
   - 确认 `http://127.0.0.1:3199/api/health` 返回正常后再进入阶段一。

## Phase 1：纯学习者零剧透真实浏览器走读

1. **入口与主链路走读**：`/overview` → `/tutorials`（或 `/shenlun`）→ 课程目录 → 单讲「1·学方法 ↔ 2·盲测练」（申论走 3 Tab + 考场 `/shenlun/q/...`）→ 讲义夹 / 错题档案 / 复盘中心 → 统一刷题（到期复习 / 题型秒判 / 专项小测 / 薄弱诊断 / 错因清零）→ 关联模块（`/modules`、`/errors`、`/suansuan` 或 `/shenlun/arsenal`）。
2. **分层抽样规则**：覆盖全部章/篇（至少每章 1 讲核心实操课 + 导学页 + 总复盘页），明确记录抽样规则与未覆盖项，绝不冒充全量体验。
3. **先写日志后揭晓**：逐题在 `<scratch>/blind-answer-log.md` 记录题号、观察要点、推理、拟选答案、是否疑似在学方法阶段被剧透，然后提交并截图记录异常。
4. **故意犯错测试矩阵**：按 [references/report-template.md](./references/report-template.md) 逐项实测行测 6 类场景（用错规律蒙对+错因标签、差一/方向反/相对面错误、当场看答案重做能否虚假过关、不会/跳过/超时止损、复习队列二次答错、无标签模式与 `img alt` 泄密）或申论 4 大题型（超 25 格/空帽串台、对策 3:1 倒挂/套话/越权、公文错档称谓/第三人称口吻、大作文偏题/套壳）。
5. **窄屏与桌面对比**：在 `1280×900`（或 `1440×900`）与 `390×844` 双视口实测关键题型，重点检查横向溢出、长条图可读性、四图选项比对布局、`≥ 44×44px` 触控热区、状态徽章是否折行溢出。
6. **封存阶段一日志**：
   ```bash
   shasum -a 256 "<scratch>/blind-answer-log.md" > "<scratch>/blind-answer-log.sha256"
   ```
   封存后严禁回改阶段一日志。

## Phase 2：只读源码、IR 与文档量化定位

1. **只读核查范围**：`dashboard/content/.ir/<course>/`、`dashboard/packages/tutorial/src/`、`dashboard/apps/web/src/`、`dashboard/packages/db/src/learning-common.ts`、`dashboard/README.md`、`dashboard/apps/web/PRODUCT.md`。
2. **必查量化项**：
   - 学方法（`worked-example` / 沙盒预设 / 微练 / 附表）与计分盲测池原题交集数量与比例；
   - `mastered`（`已过关`）判定条件（是否仅看当场 `latestPct` 或忽略首答/超格/自查）；
   - 缺解析图比例、错乱选项注数量、模板化套话命中数；
   - `img alt` / `aria-label` / 刷题顶部课节名泄密数量；
   - 跨讲复用槽位比例、文档宣称 vs 实际代码/体验偏差表。
3. **根因定位**：每条问题给出精确 `file:line` 根源、学习者伤害、具体改法与可自动化验收标准，按 P0 / P1 / P2 分级。

## Phase 3：报告交付与零污染复核

1. 按 [references/report-template.md](./references/report-template.md) 写入 `dashboard/docs/review-<course>-blind-YYYY-MM-DD.md`。
2. 停止 `3199` 测试服务。
3. 复核源库与工作区零污染：
   ```bash
   cd dashboard && shasum -a 256 -c "<scratch>/data-sha256.baseline"
   shasum -a 256 -c "<scratch>/blind-answer-log.sha256"
   git status --short
   ```
   确认 `dashboard/data/*` 全部 `OK`、封存日志哈希未变、无任何业务代码与数据库改动。
