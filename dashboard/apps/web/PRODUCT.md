# PRODUCT.md · 公考备考学习台账与交互工作台

> 本机构架于 macOS + `launchd`（`127.0.0.1:3108`），服务 **多省市 / 国考联合备考（国考地市执法 + 江苏 A + 浙江 A + 广东）** 的统一学习台账、教程精学、申论实战与速算训练系统。

---

## 1. 产品定位与核心原则

1. **四考情一盘棋，不强塞非考区内容**：
   - 蓝图与推荐系统支持 **江苏省考（A 类，135 题）**、**浙江省考（A 类，120 题）**、**广东省考（90 题）** 与 **国家公务员（地市/执法，130 题）** 四个预设；
   - 根据当前激活蓝图自动隐藏/降权非本考区模块（如广东跳过定义判断、类比推理、一拖五；浙江/国考跳过科学推理、数字推理），并在「今日作战台」与教程推荐中过滤非考区弱项。
2. **数据口径严格分栏，永不混算**：
   - `data/fenbi.db`（由 `apps/collector` 独占写入，`apps/web` 全程只读）：严格区分**报告口径**（粉笔整树预测分与知识点掌握度）与**单场口径**（`last60` 练习速度、最近场次正确率与按激活蓝图自算的加权折算分）；
   - `data/learning.db`（Schema **v9**，WAL 模式）：持久化教程阅读/刷题/间隔复习、笔记与手写批注、速算记录与设置，以及申论工坊全部作答、草稿、逐点诊断、外部 AI 批改归档与错因档案。
3. **严格本机闭环运行**：
   - Web 生产监听 `http://127.0.0.1:3108`（开发 `http://127.0.0.1:3107`）；无公网暴露、无 cloud/Tailscale 镜像部署；
   - 写操作接口（`/api/learning`、`/api/shenlun`、`/api/sync` 与 Settings Server Actions）强制 loopback 同源校验（`isSameOrigin`）、JSON 请求体大小限制与生产环境错误脱敏。

---

## 2. 四大核心业务域

### 2.1 粉笔数据驾驶舱（`/overview`、`/sessions`、`/modules`、`/errors`、`/plan`、`/settings`）
- **今日作战台**：展示报告预测分、按激活预设加权折算分、近 60 天训练曲线、模块配速对比、Top ROI 弱项考点与基于考期倒计时（≤ 14 天进入冲刺）的多信号今日建议。
- **采集守护**：`apps/collector` 通过 `--watch`（指数退避重试 + 心跳互斥锁 + WAL `TRUNCATE` 检点与历史日志裁剪）从粉笔 API 增量同步练习历史、单场报告、逐题明细、错题生命周期与报告快照。

### 2.2 行测 7 门统一 IR 精学工作台（`/tutorials`）
- 覆盖 **资料分析、言语理解、判断推理（融合形式逻辑、论证推理、三段论、定义判断、类比推理与一拖五）、图形推理、数量关系、科学推理、数字推理** 共 7 门统一课程（193 节方法课），全部编译为结构化 `content/.ir/` 中间表示；
- 支持「1·学方法 ↔ 2·盲测练」双阶段工作台、分篇/子题型直达筛选、全局 100% IR 全文搜索（不剧透未作答解析）、3/7/14 天遗忘间隔复习队列（`/tutorials/practice`）与错题笔记汇总（`/tutorials/notebook`）。

### 2.3 申论工坊多省协同工作台（`/shenlun`）
- **题库规模**：覆盖 **江苏 A / 浙江 A / 广东**（含省市卷与县镇卷）共 21 份试卷（16 份完整真卷 + 5 份部分收录）、61 道真题、462 条原文采分依据与 44 道小题句级透视模型；
- **单主战区收敛闭环**：所有完整作答、150 分钟考场限时模考、逐点诊断、外部 AI 精批回填（`shenlun_ai_feedback` + `batchUpsertShenlunReviews`）与二稿 Diff 统一收拢至 `/shenlun/q/[paperId]/[questionId]`；`/shenlun/xiaoti` 与 `/shenlun/essay` 聚焦 3 分钟微训与写前审题/找点/归并/提纲工坊并一键携带草稿直入单战区；配合 `/shenlun/method`（4 篇 15 节方法手册）、`/shenlun/practice` 与 `/shenlun/review` 完成全周期复盘；切换「国考」蓝图时在筛选旁给出明确说明。

### 2.4 资料分析高频速算（`/suansuan`）
- 与行测资料分析配速预警联动；内置阶梯题型训练、键盘快捷作答与共享 SVG 自由笔迹草稿板（笔迹内核 `ink.ts` 复用 `@fontsource` 与 Risograph 朱砂墨色）。

---

## 3. 视觉系统与质量门禁

- **视觉规范**：见 [DESIGN.md](file:///Users/faust/Documents/考公必胜！/dashboard/apps/web/DESIGN.md)（Paper-and-Ink Risograph + 双主题高对比度 + 本地捆绑 `@fontsource/{fraunces,plus-jakarta-sans,jetbrains-mono}`）。
- **工程验收命令**：
  - `npm run lint`（ESLint + React 19 Compiler 检查，要求 0 错误 0 警告）
  - `npm run typecheck`（TypeScript 全量静态类型检查）
  - `npm test`（`node --test` 纯函数与双 SQLite repo 单测）
  - `npm run build`（Next.js 16 生产构建）
  - `npm run verify`（`scripts/verify.ts`，覆盖 **33 组 / 427 条** 数据基线与前后端不变量校验）
