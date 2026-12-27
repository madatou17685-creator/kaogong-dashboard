# 题库刷题（`/qbank`）与「资料分析 600 题（`ziliaofenxi-600`）」只读全面审阅与分批迭代蓝图（2026-12-27）

> **审阅基准 Commit**：`9d40f0d5`（`main`，工作区起始干净）
> **审阅范围**：`/qbank` 首页、`/qbank/[bankKey]/set/[setNo]`（整套模考 & 单篇精练）、`/qbank/[bankKey]/drill`（5 类专项队列）、`packages/qbank`、`packages/db/src/qbank-repo.ts`、`apps/web/src/app/api/qbank/*`、`apps/web/src/app/qbank/[bankKey]/assets/*`、`content/qbank/ziliaofenxi-600/` 全量 30 套 JSON（600 题）与 178 张图片资产、自动化门禁及核心文档。
> **证据来源标注**：全文严格区分 **`[亲身体验]`**（阶段一隔离沙盒真实浏览器先体验后封存日志）、**`[读文件确认]`**（阶段二逐行源码与配置核实）、**`[程序化扫描]`**（阶段二对全部 30 套 JSON、178 张资产与构建诊断产物运行脚本全量扫描）。
> **零污染与隔离声明**：
> - 全程未修改任何业务代码、内容 JSON、数据库或配置文件；仅新增本审计报告 `docs/audit-qbank-zlx600-2026-12-27.md`。
> - 严禁且未读取 `dashboard/.secrets/` 或 `dashboard/.env`。
> - 所有动态浏览器走读均在独立沙盒端口 `http://127.0.0.1:3199` 完成，启动参数显式隔离 `KG_LEARNING_DB_PATH=<scratch>/blind-learning.db`、`DB_PATH=<scratch>/fenbi.db`（只读副本）与 `KG_ALLOWED_HOSTS="127.0.0.1:3199,localhost:3199"`，走读完毕后立即关闭 `3199` 进程。
> - 真实库 SHA-256 核验：`dashboard/data/learning.db`、`learning.db-shm`、`learning.db-wal` 任务前后 **100% 一致（`OK`）**；`dashboard/data/fenbi.db*` 在 15:27:34 发生变化系宿主机既有后台常驻采集进程 `apps/collector/src/index.ts --watch`（PID `21651`，自周四起持续运行）正常增量同步所致，与本次沙盒进程（已隔离 `DB_PATH` 且 Web 端只读打开）无关。
> - 阶段一盲测日志封存哈希：`1365971d309aaa2ade6493bae9973b96142238d9697ab693373e3ce15278da3a`（封存后零改动）。

---

## 一、6 维度健康度评分表与核心结论

**综合健康度：7.1 / 10（600 题内容提取干净、底层防剧透剥离与首答防洗白设计扎实、明暗双主题护眼图表质感出色；但在模考断点落盘、单题耗时接入 FSRS-6、非文字材料高亮、专项大队列导航与盲测重做、以及工程门禁覆盖上存在多处可量化的高影响短板）**

| 维度 | 评分 | 核心结论（含证据来源） | 问题分布 |
|---|---:|---|---|
| **1. 600 题内容、定位高亮与静态资产** | **7.4 / 10** | `[程序化扫描]` 30 套 / 120 篇 / 600 题解析与材料提示 100% 完整、0 重复题干、0 提交前剧透、178/178 资产零孤立；**但定位高亮有效率仅 54.8%（271/600 题零高亮，含 Set 28 8 条空 `quote` 与 Set 2 2 条越界 `paragraphIndex`）**，「其他」类聚集 101 题（16.8%，含 21 题明确错归），2 张表缺 `columns`/`headerRows`，15 张 PNG 超 300 KB。 | P0: 1 · P1: 2 · P2: 2 |
| **2. 盲测防剧透、首答不变量与 FSRS-6 闭环** | **6.4 / 10** | `[亲身体验]`+`[读文件确认]` 单篇精练首答防洗白生效（`重做答对（首答错）`不改首答率）、API 服务端判分严谨；**但直访 `?mode=material` 绕过模考中防剧透守卫**、**模考从未传 `questionDurationsMs` 致 FSRS-6 配速降档空转**、**错题本/收藏打开即直接摊牌答案与笔记**、重刷模考残留旧草稿笔迹与收藏星标。 | P0: 3 · P1: 1 · P2: 0 |
| **3. 整套模考、单篇精练与专项刷题体验** | **6.2 / 10** | `[亲身体验]`+`[读文件确认]` 模考战报分篇耗时/题型失分直观，四图选项与题干放大弹窗流畅；**但模考 15s 自动保存定时器因闭包依赖每秒重置永久不触发且缺卸载冲刷（实测刷新丢答 `3→1`、计时回跳 +12s、题号错位）**、暂停不遮题、复盘答题卡零对错色标、240 坑题大队列无跳题/无筛选/无顶层模式切换、首页主按钮写死第 01 套。 | P0: 1 · P1: 4 · P2: 2 |
| **4. 数据层、API 健壮性与运行时/RSC 性能** | **7.2 / 10** | `[读文件确认]`+`[程序化扫描]` Schema v11 向后兼容、同源校验与路径穿越防护严谨、3 路由首屏 JS 均 `< 680 KB`；**但 `qbank-repo` 聚合硬截断 `limit: 200`**、单题提交每次全表扫描 600 题快照、`/drill` RSC 载荷按题重复打包整篇材料（`pitfall` 240 题 `1,099 KB`，去重立省 `388 KB`）、草稿笔迹双轨写路径分裂（`save-annotation` 死代码）、千行工作台每秒整树重渲染。 | P0: 0 · P1: 4 · P2: 1 |
| **5. 视觉令牌、双主题可读性、响应式与无障碍** | **7.5 / 10** | `[亲身体验]`+`[读文件确认]` `check:visual-tokens` 0 命中、`outline-none` 0 处、0 外部 CDN、Light/Midnight Dark 护眼统计图可读性好、390px 零横向溢出；**但 390px 触控热区大面积不达标（首页 79/81、单篇 24/31、专项 17/21 `< 44px`）**、弹窗不响应 `Esc`、多级大表桌面左侧窄栏裁切右列、1 处违禁 `transition-all`、子页缺主题切换。 | P0: 0 · P1: 2 · P2: 1 |
| **6. 工程门禁、跨模块闭环与多科扩展性** | **6.8 / 10** | `[读文件确认]` `lint` / `typecheck` / `qbank:verify` / 12 条题库单测与集成测试全绿；**但 `/qbank*` 未接入 `verify`、`UI-05`、`a11y:touch`、`check:tutorial-responsive`**，复用组件向题库用户误推「讲义夹原地清零」（实则被 `excludeCoursePrefixes: ["qbank:"]` 隔离），`/overview` 对题库零感知，`validator.ts` 硬编码 `4×5=20` 阻断未来四科接入，5 份核心文档停留在 Schema v10。 | P0: 0 · P1: 3 · P2: 0 |

---

## 二、阶段一真机走读与阶段二自动化量化基线

### 2.1 阶段一只读盲测走读覆盖矩阵（`127.0.0.1:3199`，`1440×900` & `390×844`，Light & Midnight Dark）

- **入口与导航**：`/qbank`（0 作答初态、模考后更新态、6 个科目 Tab、30 套网格、双主题、390px 溢出与 81 个控件触控热区实测）。
- **整套模考全流程**：`Set 01`（`/qbank/ziliaofenxi-600/set/1?mode=mock`）配置限时 → 计时/暂停/Esc → 排除选项 → 手写草稿跨题持久 → 切换材料与答题卡跳转 → 刷新页面断点续做校验 → 模考中点击 Tab 切换与直接 URL 切 `?mode=material` 绕过实测 → 未答确认弹窗与 Esc → 交卷战报（Light/Dark）→ 逐题复盘（仅看错题、文字/图表/表格三类定位高亮、错因标签/收藏/笔记持久）→ 历史战报入口与再刷模考防剧透。
- **单篇精练（一拖五）与边界题抽查**：`Set 02`（M1–M4 逐题作答、`不会，直接看解析`、首答错后当场重做防洗白核验、定位高亮、390px 折叠材料与触控实测）+ `Set 03 / 05`（四图选项题 `s03-q10`/`s05-q14`/`s05-q19`、题干配图题 `s05-q15` 放大灯箱与 Esc、多级合并表头大表 `s02-m1`/`s05-m4`、暗黑模式统计图可读性）。
- **专项刷题 5 类队列**：`/qbank/ziliaofenxi-600/drill`（`pitfall` 240 题、`category` 比重 123 题 & 其他 101 题抽样、`review` 到期 0 空态、`tab=wrong` 26 题含重做 FSRS 更新、`tab=favorite` 1 题、盲测防剧透、`?mode=wrong` 路由容错、双主题与 390px 实测）。
- **未覆盖声明**：阶段一抽样实测第 01/02/03/05 套（其余 26 套数据/结构/资产/定位在阶段二通过全量程序化脚本 100% 扫描）。

### 2.2 阶段二只读工程校验与程序化全量扫描基线

| 校验项 | 实测结果 | 关键量化数据 |
|---|---|---|
| `npm run lint` / `typecheck` / `check:visual-tokens` | **通过（0 错）** | 112 文件 token 门禁 0 命中；React 19 Compiler 0 报错 |
| `npm run qbank:verify` | **通过（0 错）** | 30 套 / 120 篇 / 600 题 / 178 张图片资产全部通过现有强门禁 |
| 题库专项 `node --test`（3 个测试文件） | **12 / 12 通过** | `qbank.test.ts`、`qbank-repo.test.ts`、`qbank-route.integration.test.ts` 全绿 |
| 3 路由首屏未压缩 JS（`.next/diagnostics/route-bundle-stats.json`） | **均 ≤ 680 KB** | `/qbank` `528.5 KB` · `/drill` `635.7 KB` · `/set/[setNo]` `674.7 KB`（注：尚未入 `UI-05`） |
| 600 题定位高亮实际渲染命中率 | **54.8%（329/600 题）** | 1,020 条 locator 中仅 **622 条（61.0%）** 可在段落渲染 `<mark>`；**271 题零高亮**（纯图表材料 130 题 + 混合/文字材料 141 题）；8 条空 `quote`（Set 28）；2 条 `paragraphIndex` 越界（Set 2）；19 条可直配表格单元格但未渲染 |
| 600 题分类归一化分布 | **「其他」101 题（16.8%）** | 比重 `123` / 增长率 `113` / 综合分析 `110` / **其他 `101`** / 增长量 `74` / 基期 `45` / 平均数与倍数 `34`；「其他」含 `平均类` 15 题 + `盐水类` 6 题（错归）+ 简单计算与查找比较 78 题 + 容斥 2 题 |
| 59 张统计表与 178 张图片资产 | **0 孤立 / 0 剧透** | 59 表：`columns` 30 张、`headerRows` 27 张、**两者皆无 2 张（`s19.m2`/`s27.m3`）**、空 `title` 1 张（`s03.m1`）、宽/大表 31 张（最大 12 列 / 27 行）；资产 178/178 引用，总计 `17.07 MB`，**15 张 > 300 KB（最大 457 KB）**；`.cache` `214 MB` 已 `.gitignore` |
| 内容完整性与重复/剧透扫描 | **核心字段完整** | 解析 600/600、材料提示 600/600、花生批注 328/600（54.7%，含 208 处等宽图示）、四图选项题 21 题、题干配图题 13 题、非通用题干重复 0 组、扩展 8 类剧透正则 0 命中 |

---

## 三、去重后的 P0 / P1 / P2 问题清单

### 【P0】阻断性缺陷、防剧透击穿与核心闭环断裂（共 5 项）

#### P0-1 · 模考自动保存 15s 定时器每秒自毁永不触发且缺卸载冲刷，刷新页面丢答、计时回跳、题号错位
- **来源标注**：`[亲身体验]` + `[读文件确认]` · **工作量**：`S`
- **精确位置与证据**：
  - `dashboard/apps/web/src/components/qbank/qbank-set-workbench.tsx:224-272`：`persistMockProgress` 的 `useCallback` 依赖数组包含每秒递增的 `mockElapsedSec` 与 `mockMaterialDurations`（`:257-260`），而 15 秒定期落盘 `useEffect`（`:266-272`）又依赖 `persistMockProgress`。结果每过 1 秒 `useEffect` 清理并重建 15,000ms `setInterval`，**定期自动保存永远不会触发**。
  - 同时，答题/切题仅走 450ms 防抖 `setTimeout`（`:235-251`），快速连点或未满 450ms 刷新会取消上一次待发请求，且组件未监听 `pagehide` / `visibilitychange` 触发 `fetch(..., { keepalive: true })` 立即冲刷。
  - `[亲身体验]` Set 01 模考实测刷新前 `已答 3/20`（Q1=C, Q6=C, Q11=B）、计时 `剩 23:59`、当前第 11 题；`page.reload()` 后退回 `已答 1/20`（Q6 与 Q11 丢失）、计时回跳 12 秒至 `剩 24:11`、当前题错位至第 6 题。
- **对刷题者的实际伤害**：25 分钟限时模考中误刷新、切后台或浏览器崩溃时直接丢失已选答案与真实已用时长，破坏「断点续做」核心承诺。
- **具体改法**：
  1. 用 `latestMockStateRef` 持有 `{ cursor, answers, excluded, elapsedSec, materialDurations, questionDurationsMs }`，使 `persistMockProgress` 与 15s `setInterval` 仅依赖 `activeSession?.id` / `mockStage` / `mode`，消除每秒重建。
  2. 选答/排除改为短防抖（≤150ms）或即时异步落盘（序列化串行队列防乱序覆盖）；监听 `visibilitychange === "hidden"` 与 `pagehide`，以 `fetch("/api/qbank", { method: "POST", keepalive: true, ... })` 立即冲刷最新状态（含 `elapsedSec` 与 `currentIndex`）。
- **可自动化验收标准**：
  - 集成测试 / Playwright 用例：开始模考 → 连续作答 Q1/Q6/Q11 并停留在 Q11 静默等待 16 秒后立即 `reload()` → 断言刷新后 `answeredCount === 3`、`currentIndex === 10`、`elapsedSec` 误差 `≤ 2s`。

#### P0-2 · 模考进行中直访 `?mode=material`（及首页卡片直链）绕过防剧透守卫，可原地偷看当套答案与解析
- **来源标注**：`[亲身体验]` + `[读文件确认]` · **工作量**：`S`
- **精确位置与证据**：
  - `dashboard/apps/web/src/app/(dashboard)/qbank/[bankKey]/set/[setNo]/page.tsx:27`：`const initialMode = rawMode === "material" ? "material" : "mock";`，未检查 `data.activeMockSession` 是否存在。
  - `dashboard/apps/web/src/components/qbank/qbank-set-workbench.tsx:157, 369-396`：`mode` 直接用 `initialMode` 初始化，守卫弹窗 `confirmLeaveMockOpen` 仅在点击页内「单篇精练」Tab 时触发（`:779`）。
  - `dashboard/apps/web/src/components/qbank/qbank-home.tsx:513-531`：即使某套卷已显示「模考进行中」，其卡片下方仍保留可点击的 `单篇精练（一拖五）`（`?mode=material`）直链。
  - `[亲身体验]` Set 01 模考进行中时直接访问 `/qbank/ziliaofenxi-600/set/1?mode=material`，零弹窗拦截；提交 Q2 立即看到 `答案 B`、`81%`、完整解析与花生批注，返回 `?mode=mock` 后原模考会话仍保持在 `剩 24:11`。
- **对刷题者的实际伤害**：学习者误点首页「单篇精练」或地址栏切换即击穿模考防剧透隔离，既提前泄题又污染进行中的模考成绩真实性；且后端 `submit-question`（`actions.ts:276-326`）也未校验该套是否存在进行中模考。
- **具体改法**：
  1. `qbank-set-workbench.tsx` 在 `initialData.activeMockSession !== null` 时强制锁定初始 `mode = "mock"`，若 `initialMode === "material"` 则自动弹出 `confirmLeaveMockOpen` 守卫弹窗要求先交卷或放弃。
  2. `qbank-home.tsx` 对存在 `activeMock` 的套卷卡片禁用或改为提示态的「单篇精练」入口（提示先完成/放弃当前模考）。
  3. 后端 `actions.ts` `submit-question` 在同套存在 `status = 'in_progress' AND mode = 'mock'` 会话时返回 `409 Conflict`（或明确提示先交卷/放弃模考）。
- **可自动化验收标准**：
  - `qbank-route.integration.test.ts` 新增用例：启动 Set 1 模考后调用 `POST /api/qbank { action: "submit-question", questionId: "zlx600-s01-q02" }` 返回 `409`；Playwright 实测模考进行中直访 `?mode=material` 自动落回模考并弹出守卫弹窗。

#### P0-3 · 整套模考从未采集或提交单题耗时 `questionDurationsMs`，致 FSRS-6 配速降档完全失效
- **来源标注**：`[读文件确认]` · **工作量**：`S`
- **精确位置与证据**：
  - 后端全链路已打通：`learning-schema.ts:340` 已建 `question_durations_json` 列，`actions.ts:212-246` 解析 `body.questionDurationsMs` 并映射 `speedBudgetSec = getCourseSpeedBudgetSec("qbank:ziliaofenxi-600", preset)`（`fsrs.ts:215-228`，资料分析预算约 75s/题），传给 `submitQbankMockSession` → `recordQuestionAttempt` → `scheduleXingceFsrsReview`。
  - 但前端 `qbank-set-workbench.tsx:177-182, 212-218, 240-248, 312-327` **完全没有声明 `questionDurationsMs` 状态**，每秒仅累加 `mockMaterialDurations`，`save-session` 与 `submit-mock-session` 均未传 `questionDurationsMs`。
  - 导致模考交卷后全部 20 题以 `durationMs: null` 写入 `question_attempts` 与 FSRS-6，单题耗时 3 分钟答对仍被评为 `Good` 而非超时降档 `Hard`，且战报无法定位「单题超时卡壳题」。
- **对刷题者的实际伤害**：资料分析极度依赖配速（75s/题），FSRS-6 的「超时答对降档重测」能力在最重要的整套模考场景下完全空转，复盘也看不到单题卡壳耗时。
- **具体改法**：
  1. 在 `qbank-set-workbench.tsx` 中用 `questionDurationsMsRef` 按切题时间戳（或与秒级计时同步，暂停时停止累加）精确累计当前题 `questionId` 的 `durationMs`，随 `save-session` 持久化并在 `submit-mock-session` 提交 `questionDurationsMs`。
  2. 在战报与逐题复盘页展示单题耗时与「超 75s 预算」标记。
- **可自动化验收标准**：
  - 单测 + 集成测试：模拟模考每题停留不同毫秒数后交卷，核验 `qbank_sessions.question_durations_json` 与 `question_attempts.duration_ms` 均非空，且超时答对题在 `schedulesByQuestionId` 中 `rating === "hard"`。

#### P0-4 · 材料定位高亮在 45.2% 题目（271/600）与 39.0% 定位条完全失效，且按钮虚假提示「已高亮材料原文」
- **来源标注**：`[亲身体验]` + `[读文件确认]` + `[程序化扫描]` · **工作量**：`M`
- **精确位置与证据**：
  - `dashboard/apps/web/src/components/qbank/qbank-material-panel.tsx:76-153`：仅对 `block.type === "paragraph"` 执行 `highlightParagraph(block.text, quotes)`，**完全忽略 `table`、`figure`、`note` 三类块**，且高亮后无自动滚动定位（`scrollIntoView`）。而复用的 `DataTable`（`data-table.tsx:28, 421`）原生支持 `renderText` 高亮钩子却未被传入。
  - `qbank-analysis-card.tsx:140-156`：只要 `revealed.materialLocators.length > 0` 就展示按钮并切换为 `已高亮材料原文`，不判断左侧材料是否真有任何匹配命中。
  - `[程序化扫描]` 全量 30 套 JSON（1,020 条 locator / 600 题）：
    - **实际可渲染段落 `<mark>` 仅 622 / 1,020 条（61.0%）、329 / 600 题（54.8%）**；**271 题（45.2%）点击后零视觉反馈**（其中纯图表/纯表格材料 26 篇 / 130 题，含文字的混合材料 141 题）。
    - **8 条空 `quote: ""`**（全部在 Set 28：`s28-q01..q05`, `q11`, `q12`, `q15`）。
    - **2 条 `paragraphIndex` 越界**（`zlx600-s02-q03`、`zlx600-s02-q05`：`paragraphIndex: 2`，但该篇仅 1 段文字，`2` 是 `blocks` 数组下标而非段落下标，导致正文原句存在却未命中）。
    - **19 条可直接匹配表格单元格文本**却因 `DataTable` 未接 `renderText` 未渲染；**379 条为图表/表格/跨句概括描述**（如 `图 2018~2022年我国农民工人数`、`全省 39845；珠三角九市合同数之和`）。
  - `[亲身体验]` Set 1 M4 Q16、Set 2 M1 Q1/Q2/Q3、Set 5 M4 Q17 点击按钮均变为 `已高亮材料原文` 但左侧材料 `0` 处高亮；Set 2 M2 Q6 反而高亮到了第 1 段无关句。
- **对刷题者的实际伤害**：点击「在材料中高亮定位」后按钮显示「已高亮材料原文」却满屏找不到任何高亮，削弱用户对复盘工具的信任。
- **具体改法**：
  1. **渲染层升级**：给 `QbankMaterialLocator` 扩展结构化目标类型（`targetType?: "paragraph" | "table" | "figure" | "note"` 与可选 `blockIndex` / `rowKeywords` / `colKeywords`）；在 `QbankMaterialBlocks` 中为 `DataTable` 传入 `renderText` 高亮匹配单元格/表头、为 `note` 块接入文本高亮、为目标 `figure` / `table` 容器加高亮外框与定位徽章，并在点击按钮时定位滚动至首个高亮块（经 `lib/motion.ts` 遵循 `prefersReducedMotion`）。
  2. **数据层修复与兜底**：修复 Set 28 的 8 条空 `quote` 与 Set 2 的 2 条 `paragraphIndex` 越界；对未能精确匹配原文子串的图表概括 locator，映射到对应 `table`/`figure` 块做块级高亮，同时将按钮文案区分「定位到对应图表/表格」与「已高亮材料原文」，零匹配时不虚假宣称已高亮。
- **可自动化验收标准**：
  - 在 `packages/qbank/src/validator.ts` 增加 `LOCATOR_EMPTY_QUOTE`、`LOCATOR_PARAGRAPH_OOB`、`LOCATOR_UNMATCHED` 校验，要求 600/600 题块级或词级定位命中率达到 **100%**（段落精确命中 + 表格/图表块级命中）。

#### P0-5 · 专项刷题「错题本 / 收藏」打开即直接剧透答案、解析、真题出处与个人笔记，违背盲测重做原则
- **来源标注**：`[亲身体验]` + `[读文件确认]` · **工作量**：`S`
- **精确位置与证据**：
  - `dashboard/apps/web/src/lib/queries/qbank.ts:389-393`：
    ```ts
    const shouldReveal = options.mode === "review" && reviewTab === "due"
      ? false
      : hasSubmitted;
    ```
  - `dashboard/apps/web/src/components/qbank/qbank-drill-workbench.tsx:265-270`：仅对 `mode === "review" && reviewTab === "due"` 屏蔽 `currentChoice`；`wrong`、`favorite` 以及 `pitfall`/`category` 中曾做过的题目在打开页面瞬间即直接展示参考答案、正确率、题型分类、实战解析、花生批注、真题出处及个人笔记（`测试复盘笔记-Q1`）。
  - `[亲身体验]` 打开 `错题本 26` 与 `收藏 1`，未作答前答案已全盘裸露，必须先看到答案再点「重做本题（保留首答记录）」。
- **对刷题者的实际伤害**：刷错题本与收藏夹的核心价值是「遮住答案主动回忆重做」；进门就剧透把刷题退化成了「看解析」，失去 FSRS 复习意义。
- **具体改法**：
  1. `错题本`、`收藏` 与 `到期复习` 默认统一以**盲测重做态**进入（服务端不提前下发 `revealed`，客户端隐藏 `currentChoice` 与历史笔记），同时在题目右上角提供显式开关「直接看历史解析/复盘模式」供只想翻看笔记的用户一键切换（见产品拍板选项 #1）。
  2. `pitfall` 与 `category` 队列增加「过滤已做题 / 仅刷未做题」与「重刷全部（盲测态）」选项。
- **可自动化验收标准**：
  - `qbank-route.integration.test.ts` 新增断言：`GET /api/qbank?mode=drill&filter=wrong` 与 `filter=favorite` 默认响应体不包含 `"answer"` / `"analysis"` / `"sourceExam"`；用户提交重做后才返回 `revealed`。

---

### 【P1】高价值体验升级、分类重构、性能与门禁补盲（共 13 项）

#### P1-1 · 题型归一化将 101 题（16.8%）压入「其他」，含 21 题明确错归与 78 题独立高频题型
- **来源标注**：`[亲身体验]` + `[程序化扫描]` + `[读文件确认]` · **工作量**：`S`
- **精确位置与证据**：
  - `dashboard/packages/qbank/src/client.ts:33-44`：`normalizeQbankCategory` 仅匹配 `综合分析` / `比重` / `平均数|倍数|比值` / `增长量|增量` / `增长率|增速|年均增长|拉动增长|贡献率|混合增长` / `基期`。
  - `[程序化扫描]` 101 题「其他」精确构成：
    - **明确错归（21 题）**：`平均类之一般平均值`（13）+ `查找比较+平均类之一般平均值`（1）+ `平均类之时间平均值`（1）= **15 题**（漏匹配 `平均类`/`平均值`）；`盐水类之两部分量之比`（2）+ `盐水类之量之比`/`三排序`/`定量分析`/`三浓度排序`（各 1）= **6 题**（属混合增长率/十字交叉盐水专题）。
    - **高频独立题型（78 题）**：`简单计算`（38）+ `比较类之查找比较`（15）+ `查找比较+简单计算`（7）+ `查找比较`（5）+ `比较类之查找比较+简单计算`（3）+ `简单查找`（2）+ `比较类之替代比较`（2）+ 其余查找/比较/计算（6）= **78 题**。
    - 仅 `特殊考点之容斥问题`（2 题）属于真正长尾考点。
- **对刷题者的实际伤害**：专项刷题首页「其他 101 题」成为第 4 大桶，掩盖了「查找比较与简单计算」提速专项，并把 15 道平均数题与 6 道盐水混合题漏出对应专项练习。
- **具体改法**：扩充 `normalizeQbankCategory`：将 `平均类|平均值|之比` 归入 `平均数与倍数`、`盐水` 归入 `增长率`（或单列 `盐水/混合`），新增 **`简单计算与查找比较`** 主分类桶，使「其他」从 101 题（16.8%）收敛至 ≤ 2 题（0.3%）；重新同步 30 套 JSON 的 `category` 与 `manifest.json`（见产品拍板选项 #2）。
- **可自动化验收标准**：`qbank.test.ts` 覆盖全部 22 类原「其他」样本标签；`qbank:verify` 校验 `q.category === normalizeQbankCategory(q.questionType)` 且「其他」占比 `< 2%`。

#### P1-2 · 专项刷题大队列无跳题、无筛选、无顶层模式切换，移动端缺材料折叠且 `?mode=wrong` 路由静默回落
- **来源标注**：`[亲身体验]` + `[读文件确认]` · **工作量**：`M`
- **精确位置与证据**：
  - `dashboard/apps/web/src/components/qbank/qbank-drill-workbench.tsx:175-234, 443-466`：240 题 `pitfall`、123 题 `比重`、101 题 `其他` 仅底部「上一题 / 下一题」两个按钮，无题号跳板/页码/按套或状态筛选；`mode === "pitfall"` 时 `<nav aria-label="专项切换">` 渲染为空标签（`:175`），无法在页内切换到 `category` 或 `review`；移动端无 `收起材料` 按钮（对比单篇精练有折叠开关），每次切题需滚过 ~670px 材料。
  - `dashboard/apps/web/src/app/(dashboard)/qbank/[bankKey]/drill/page.tsx:22-30`：仅识别 `mode=category|review|pitfall`，直接访问 `?mode=wrong` 或 `?mode=favorite` 静默落回 `pitfall`。
- **对刷题者的实际伤害**：无法定位到坑题第 50/180 题，无法跳过已做题只刷未做题，无法在专项间切换，手机端每题都要大幅滚动。
- **具体改法**：
  1. 顶部增加统一 3 态切换条（`按题型分类` / `低正确率坑题` / `复习与错题`），`page.tsx` 兼容重定向或映射 `?mode=wrong` → `review&tab=wrong`、`?mode=favorite` → `review&tab=favorite`。
  2. 增加紧凑型分页题卡抽屉/跳题输入 + 筛选胶囊（`全部` / `未做` / `错题` / `按套卷`），并支持记住上次刷到的游标位置（或 URL `?i=`）。
  3. 移动端复用「收起/展开材料」粘性折叠条。
- **可自动化验收标准**：Playwright 实测 `/drill?mode=pitfall` 可一键跳转至第 180 题、筛选未做题、页内切换至 `review`；`?mode=wrong` 正确进入错题本；390px 支持一键折叠材料。

#### P1-3 · 模考「暂停计时」无遮罩防偷看、全部确认弹窗不响应 `Esc` 与焦点管理、复盘答题卡零对错色标
- **来源标注**：`[亲身体验]` + `[读文件确认]` · **工作量**：`S`
- **精确位置与证据**：
  - `qbank-set-workbench.tsx:203-220, 809-819`：`mockPaused` 仅停止 `setInterval`，左侧材料与右侧题干选项完全暴露在屏幕上，按 `Esc` 无响应。
  - `qbank-set-workbench.tsx:1568-1676`：`confirmLeaveMockOpen` 与 `confirmSubmitOpen` 两个 `role="dialog"` 均未监听 `Escape` 关闭，也无打开时自动聚焦与关闭后焦点回退。
  - `qbank-set-workbench.tsx:1518-1531`：复盘答题卡仅按 `i === reviewCursor` 高亮当前题，对题、错题、未答题共用完全相同的 `border-line bg-surface text-muted` 样式。
- **对刷题者的实际伤害**：暂停模考无法防止下意识继续读题（真实模拟失真）；键盘党无法 `Esc` 关闭交卷弹窗；复盘 20 题时在答题卡上一眼看不出哪几题做对/做错/漏答。
- **具体改法**：
  1. `mockPaused === true` 时在工作区覆盖实心遮罩卡（`bg-scrim` + `.riso-card` 居中显示已用时与「继续模考」按钮，支持 `Esc` 恢复，隐藏材料与题干）。
  2. 抽离共用 `useModalA11y`（`Esc` 关闭 + 初始焦点 + 关闭回焦）接入两个确认弹窗。
  3. 复盘答题卡按每题结算状态区分色标：答对（`bg-positive-soft border-positive/50 text-positive`）、答错（`bg-negative-soft border-negative/50 text-negative`）、未答（虚线 `border-dashed border-line text-subtle`），当前题叠加 `ring-2 ring-line-strong`，并用 10 列等宽网格避免 20 号孤行换行。
- **可自动化验收标准**：Playwright 实测暂停后材料/题干不可见（`hidden`/被遮罩覆盖）；两弹窗按 `Escape` 均关闭；复盘答题卡中对/错/未答题 `data-result="correct|wrong|unanswered"` 与视觉色标区分清晰。

#### P1-4 · 移动端（`390×844`）大量交互控件不足 `44×44px`，且 `/qbank*` 完全未纳入 4 项工程门禁
- **来源标注**：`[亲身体验]` + `[读文件确认]` · **工作量**：`M`
- **精确位置与证据**：
  - `[亲身体验]` `390×844` 实测触控热区 `< 44×44px` 比例：
    - `/qbank`：**79 / 81** 控件不达标（顶栏图标 `36×36`、科目 Tab `36px`、主按钮 `40px`、7 题型胶囊 `40px`、60 个套卷卡链接 `36px`）。
    - `/set/2?mode=material`：**24 / 31** 控件不达标（计时暂停/重置 **`24×24px`**、模式切换 **`72×24px`**、`手写草稿` `86×26px`、子题 Tab `48×32px`、`收藏`/`排除` `32×32px`）。
    - `/drill?mode=pitfall`：**17 / 21** 控件不达标（`+ 添加本题笔记` **`139×16px`**、`编辑草稿` `98×26px`、`高亮定位` `126×28px`）。
  - `[读文件确认]` 门禁缺口：
    - `dashboard/scripts/check-touch-targets.ts:30-60`：`ROUTES` 26 条路由中 **0 条 `/qbank*`**。
    - `dashboard/scripts/checks/ui.ts:132-139`：`UI-05` 首屏 JS 预算表 **未含 `/qbank`、`/qbank/[bankKey]/set/[setNo]`、`/qbank/[bankKey]/drill`**。
    - `dashboard/scripts/verify.ts:55-85`：29 个检查组 **未纳入 `qbank` 检查组**（`qbank:verify` 游离于主 `npm run verify` 之外）。
    - `dashboard/scripts/check-tutorial-responsive.ts`：默认批量检查不含 `/qbank*`。
- **对刷题者的实际伤害**：手机/平板刷题高频误触（尤其是 `24×24px` 暂停按钮和 `16px` 高的笔记链接），且后续改动缺少门禁回归兜底。
- **具体改法**：
  1. 移动端（`@media (pointer: coarse)` 或 `min-h-11` / 扩大 `.tap-expand` 伪元素至确保 `≥44×44px`）补齐高频按钮热区（套卷卡按钮、顶栏按钮、模式切换、计时控制、笔记按钮）。
  2. 将 `/qbank`、`/qbank/ziliaofenxi-600/set/1?mode=mock`、`/qbank/ziliaofenxi-600/set/2?mode=material`、`/qbank/ziliaofenxi-600/drill?mode=pitfall` 纳入 `check-touch-targets.ts`；将 3 条 `/qbank*` 路由纳入 `UI-05`（预算建议 `≤ 750 KB`）；在 `scripts/verify.ts` 注册 `QB` 组调用 `validateQbankBank`。
- **可自动化验收标准**：`npm run a11y:touch -- --only=qbank` 0 失败；`npm run verify -- --only=UI,QB` 全部通过。

#### P1-5 · 跨模块文案冲突与闭环断裂：题库内误导去「讲义夹原地清零」，且 `/overview` 对题库零感知
- **来源标注**：`[亲身体验]` + `[读文件确认]` · **工作量**：`M`
- **精确位置与证据**：
  - `dashboard/apps/web/src/components/tutorial/workbench/practice-question-view.tsx:710, 745`：硬编码文案 `已标记「${tag}」并同步至讲义夹·错因清零` 与 `当天可随时在讲义夹原地清零`。
  - 但 `dashboard/apps/web/src/lib/queries/tutorial-notebook.ts:117`、`tutorial-practice.ts:180-181,339`、`tutorial-workbench.ts:161,165` 与 `overview-learning.ts:248,253` **全部显式传入 `excludeCoursePrefixes: ["qbank:"]`**！
  - 结果：学习者在题库标错因后，被提示「去讲义夹清零」，但讲义夹里根本没有题库错题；同时 `/overview` 首页仪表盘完全看不到题库的 600 题进度、模考次数、到期复习数与顽固错题。
- **对刷题者的实际伤害**：学习者在 `/qbank` 刷了 600 题、产生 26 道错题和到期复习，回到主看板 `/overview` 却像什么都没发生；按提示去「讲义夹」又找不到任何题库记录。
- **具体改法**：
  1. 为 `PracticeQuestionView` 增加 `reviewDestinationLabel?: string`（或判断 `isQbankCourseKey(courseKey)`），题库场景文案改为 `已记入题库错题本并按 FSRS 排入次日重测队列；可在「错题本」随时重做清零`。
  2. 在 `/overview` 增加独立的「独立题库实战」轻量卡片（展示 `资料分析 600 题` 已做题数、首答正确率、最近模考与花生均分差值、FSRS 到期数及一键进入复盘/续做链接），保持与 7 门教程指标口径隔离但汇总可见（见产品拍板选项 #3）。
- **可自动化验收标准**：单测断言 `qbank:*` 下 `PracticeQuestionView` 渲染不含「讲义夹」字样；`/overview` 渲染测试验证存在题库摘要卡与跳转链接。

#### P1-6 · `qbank-repo` 历史会话聚合硬截断 200 条、单题提交全表扫描快照、首页重读 30 套 JSON
- **来源标注**：`[读文件确认]` · **工作量**：`S/M`
- **精确位置与证据**：
  - `dashboard/packages/db/src/qbank-repo.ts:672`：`const sessions = listQbankSessions(db, { bankKey, limit: 200 });`——首页统计的 `completedMockSessions`、`bestMockCorrect`、`completedMockCount` 全部基于这 200 条结果在内存中汇总。一旦累计模考/放弃会话超过 200 条（30 套 × 刷 7 轮或多次中途放弃），旧战绩会被静默截断丢失！
  - `dashboard/packages/db/src/qbank-repo.ts:557, 608`：`getQbankBankStats` 查询 `question_states` / `question_attempts` 未校验 `hasTable`（虽然 `withLearningReader` 外层有 `isDegradableLearningDbError` 兜底，但直接调用 repo 单测/脚本对空库会抛错）。
  - `dashboard/apps/web/src/app/api/qbank/actions.ts:258, 313`：每次 `submit-question` 均调用 `getCourseLearningSnapshot(db, courseKey)` 扫描该题库全部 600 题状态 + 笔记 + 批注，仅为了取 `snapshot.questions[questionId]` 单条记录！
  - `dashboard/apps/web/src/lib/queries/qbank.ts:118-137`：`loadQbankHomeData` 先 `loadAllReadyQbankSets` 读满 30 套完整 JSON，再同时查 `getQbankBankStats` + `getCourseLearningSnapshot`（重复全表扫描 `question_states` 和 `question_attempts` 两次），且未复用 `withCachedLearningReader`（`learning-db.ts:43`）。
- **对刷题者的实际伤害**：高频刷题后历史最佳模考成绩可能突然“蒸发”；随着作答与笔记/草稿增多，单题提交与首页加载响应变慢。
- **具体改法**：
  1. `getQbankBankStats` 改为 SQL `GROUP BY set_no` 直接聚合 `COUNT(*)` / `MAX(correct_count)` / 最新 `completed_at` 与 `in_progress` 会话，彻底解除 200 条上限；同时 `recentSessions` 单独 `LIMIT 20` 查询；补齐 `hasTable` 守卫。
  2. `packages/db` 新增点查函数 `getQuestionLearningState(db, courseKey, questionId)`，替换 `submit-question` 的全量 `getCourseLearningSnapshot`。
  3. `loadQbankHomeData` 复用 `withCachedLearningReader`，并在 `manifest.json` 缓存 `questionId → category` 映射或单次遍历消除 DB 双扫。
- **可自动化验收标准**：`qbank-repo.test.ts` 新增 250 条会话插入测试，验证第 1 条最高分（20/20）在 250 条会话下仍准确统计为 `bestMockCorrect === 20` 且 `completedMockSessions === 250`。

#### P1-7 · `/drill` RSC 载荷按题重复序列化整篇材料（`pitfall` 达 `1,099 KB`，去重可立省 `388 KB`）
- **来源标注**：`[程序化扫描]` + `[读文件确认]` · **工作量**：`S`
- **精确位置与证据**：
  - `dashboard/apps/web/src/lib/queries/qbank.ts:386-401`：`items` 数组中每道题都完整内嵌了一份 `material: { ...publicMat, questions: [] }`（含完整段落与 12 列大表）。
  - `[程序化扫描]` 在 `pitfall`（240 题，覆盖 112 篇去重材料）下，未去重序列化体积达 **`1,099 KB`**，按 `materialId` 归一化为 `materialsById: Record<string, QbankPublicMaterial>` 后降至 **`711 KB`**，**立省 `388 KB`（-35.3%）**；`综合分析`（`564 KB`）、`比重`（`536 KB`）、`增长率`（`442 KB`）同等受益。
- **对刷题者的实际伤害**：每次切换专项/分类页签都要经网络传输并由 React 水合近 1 MB 冗余 JSON，窄带宽或低配设备上切换明显迟滞。
- **具体改法**：将 `QbankDrillPageData` 重构为 `{ materialsById: Record<string, QbankPublicMaterial>, items: Array<{ question, materialId, setNo, setTitle, revealed? }> }`，每篇材料仅序列化一次。
- **可自动化验收标准**：对 `loadQbankDrillPageData("ziliaofenxi-600", { mode: "pitfall" })` 序列化字节数加单测上限断言（`<= 760 KB`）。

#### P1-8 · 手写草稿写路径双轨分裂（`/api/qbank` `save-annotation` 死代码），且重刷模考/专项残留旧笔迹与收藏星标
- **来源标注**：`[亲身体验]` + `[读文件确认]` · **工作量**：`M`
- **精确位置与证据**：
  - `dashboard/apps/web/src/components/tutorial/workbench/lazy-scratchpad.tsx:318-329` 与 `use-learning-session.tsx:161-180`：`LazyQuestionScratchpad` 消费 `LearningSessionProvider` 并向 **`POST /api/learning`** 写入笔迹，而 `QbankSetWorkbench` / `QbankDrillWorkbench` 的其余写操作全走 **`POST /api/qbank`**，导致 `apps/web/src/app/api/qbank/actions.ts:442-463` 的 `case "save-annotation"` 彻底沦为死代码。
  - 同时 `QbankSetWorkbench` 与 `LearningSessionProvider` 各自维护一份 `snapshot` 状态，`LazyQuestionScratchpad` 写完笔迹后不会同步回 `QbankSetWorkbench` 的 `snapshot`。
  - `[亲身体验]` 在 Set 01 首次模考留下的红色手写笔迹与 Q1 收藏星标，在「再刷一套模考」和 `/drill` 所有队列打开 Material 1 时直接叠加显示在题面上（如果用户在草稿里写过中间算式或圈过数据，即构成变相剧透）。
- **对刷题者的实际伤害**：重刷套卷时旧草稿直接覆盖在新题材料上干扰读数甚至提示思路；写接口两套入口增加后续维护与权限审计成本。
- **具体改法**：
  1. 为 `LazyQuestionScratchpad` 增加可选 `onSaveAnnotation` 回调（或统一把题库笔迹走 `/api/qbank` `save-annotation`，并按需隔离模考会话笔迹 key 如 `mat:${materialId}:sess:${sessionId}` 或提供「重刷时默认隐藏历史笔迹」开关）。
  2. 模考进行态（`mockStage === "running"`）可选择隐藏历史收藏星标（或在重刷开始时默认隐藏历史手写笔迹，交卷复盘再展示历史草稿）。
- **可自动化验收标准**：网络拦截测试确认 `/qbank` 域内 100% 写请求均命中 `/api/qbank`（0 请求落到 `/api/learning`）；启动 `forceNew: true` 新模考时草稿层初始为空白。

#### P1-9 · 首页主按钮写死「开始第 01 套模考」永不推进，套卷卡缺「查看战报」直链，客户端返回再进套卷触发复盘态滞留
- **来源标注**：`[亲身体验]` + `[读文件确认]` · **工作量**：`S`
- **精确位置与证据**：
  - `dashboard/apps/web/src/components/qbank/qbank-home.tsx:189-195`：主 CTA 硬编码 `/set/1?mode=mock` 与文案 `开始第 01 套模考`，即使第 01 套已显示「已完成」也不推进至「继续进行中模考」或「开始第 02 套模考」。
  - `qbank-home.tsx:510-531`：已完成模考的套卷卡只有「再刷模考」和「单篇精练」，没有「查看战报」快捷入口（须先点「再刷模考」进入配置页再点历史记录里的「查看战报」）。
  - `[亲身体验]` 从 Set 01 Q16 复盘页返回 `/qbank` 后立即点击 Set 01 的「再刷模考」，页面重新回到了旧的 Q16 复盘视图（伴随被中止的 `?_rsc=` 请求），怀疑客户端组件状态/路由缓存与 URL 参数（未将 `stage`/`sessionId` 反映到 URL）联动不足。
- **对刷题者的实际伤害**：刷完第 1 套后首页主按钮依然催着做第 1 套；想回看历史战报路径隐蔽且偶尔卡在旧复盘界面。
- **具体改法**：
  1. 首页主 CTA 动态计算优先级：`进行中的模考（继续第 XX 套模考）` > `首个未完成套卷（开始第 XX 套模考）` > `随机重刷模考`。
  2. 已完成套卷卡增加「历史战报（N）」直达链接（如 `/set/1?mode=mock&view=report&sessionId=...`），并在 `QbankSetWorkbench` 绑定 `key={set.setNo + ":" + initialMode}` 及同步 `searchParams`（支持直链打开指定历史战报）。
- **可自动化验收标准**：完成 Set 01 后访问 `/qbank`，主 CTA 文本变为 `开始第 02 套模考` 且 `href` 指向 `/set/2?mode=mock`；点击 Set 01 卡的「历史战报」直达对应战报视图。

#### P1-10 · 多级合并表头大表在 1440px 桌面左侧栏被 `minWidth` 裁切右列，且 2 张表缺表头语义、1 张表缺标题
- **来源标注**：`[亲身体验]` + `[程序化扫描]` + `[读文件确认]` · **工作量**：`M`
- **精确位置与证据**：
  - `dashboard/apps/web/src/components/tutorial/blocks/data-table.tsx:247-252`：当 `columnCount >= 6` 时强制 `minWidth = Math.max(720, columnCount * 92)px`（11–12 列表宽达 `1012–1104px`）。在 `QbankSetWorkbench`（`lg:col-span-5`，1440px 下约 `424px` 宽）里，**31 张宽/大表**在桌面端全部触发横向裁切，隐藏最右列数据（如 Set 2 M1 城镇/农村列、Set 5 M4 回收金额列），且无首列粘性固定（`sticky left-0`）与横向可滚阴影提示。
  - `[程序化扫描]` 59 张表中：**2 张表既无 `columns` 也无 `headerRows`**（`set-19.json` m2 横向转置表、`set-27.json` m3 二列键值表，渲染出空 `<thead></thead>`）；**1 张表空 `title`**（`set-03.json` m1）。
- **对刷题者的实际伤害**：资料分析做题高频对比左右两列数据，桌面宽屏下还要在 424px 窄缝里反复左右拖滚动条且看不到第一列指标名，极易找错行/看漏列。
- **具体改法**：
  1. 在 `QbankSetWorkbench` / `QbankDrillWorkbench` 中给含宽表的材料提供桌面「宽表展开 / 切换 6:6 或 7:5 分栏」按钮（或大屏 1440px+ 调整默认分栏为 `xl:col-span-6 / xl:col-span-6`）。
  2. `DataTable` 为 `minWidth` 溢出表增加首列 `sticky left-0 bg-surface`（或紧凑字号 `text-xs` 降低 `minWidth` 系数至 `76px/列`）与底部滚动提示。
  3. 补全 `set-27.json` m3 的 `columns: ["保障类别", "人数（万人）"]`、`set-03.json` m1 的表标题，并在 `DataTable` 兼容 `set-19.json` m2 的行头 `<th scope="row">`。
- **可自动化验收标准**：`validator.ts` 新增表格表头/标题完整性检查（0 空标题、0 无表头常规表）；1440px 下打开 Set 2 M1 / Set 4 M1 支持一键宽屏展开或首列固定滚动。

#### P1-11 · `QbankSetWorkbench`（1,679 行）状态耦合导致每秒整树重渲染，且含 1 处违禁 `transition-all`
- **来源标注**：`[读文件确认]` · **工作量**：`M`
- **精确位置与证据**：
  - `dashboard/apps/web/src/components/qbank/qbank-set-workbench.tsx` 单文件达 **1,679 行**，同时承载 `setup` / `running` / `report` / `review` / `material` 5 大界面；`mockElapsedSec` 与 `mockMaterialDurations` 挂在顶层状态（`:175-182`），每 1 秒 `setState` 导致整棵树（含 `QbankMaterialBlocks` 的大表、`LazyQuestionScratchpad`、`PracticeQuestionView`）每秒重渲染一次。
  - `qbank-set-workbench.tsx:1442`：失分进度条使用 `"h-full transition-all"`（违背全站避免 `transition-all` 与需配 `motion-reduce:transition-none` 的规范）。
- **对刷题者的实际伤害**：模考作答期间 CPU 持续空转，手写草稿与长表交互易掉帧；单文件千行级体量使后续维护与单测困难。
- **具体改法**：
  1. 按阶段拆分为 `QbankMockSetup`、`QbankMockRunner`（将秒级时钟独立为隔离的 `<MockClockBadge>` 子组件，仅 ref 同步耗时）、`QbankMockReport`、`QbankMockReview`、`QbankMaterialPractice` 5 个子组件。
  2. 将 `:1442` 的 `transition-all` 改为 `transition-[width] motion-reduce:transition-none`。
- **可自动化验收标准**：拆分后单文件 `<= 450` 行；`grep -rn "transition-all" apps/web/src/components/qbank` 返回 0 命中；React Profiler 验证计时器跳动不触发 `QbankMaterialBlocks` 重渲染。

#### P1-12 · `qbank:verify` 存在 6 大校验盲区，且 `validator.ts` 硬编码 `4×5=20` 阻断未来四科扩展
- **来源标注**：`[读文件确认]` · **工作量**：`M`
- **精确位置与证据**：
  - `dashboard/packages/qbank/src/validator.ts:226, 247, 484`：强硬要求 `setData.materials.length === 4`、`mat.questions.length === 5`、`1..20` 连续题号，且 `benchmark.peanutAvgCorrect + peanutAvgWrong` 强锁 `19.8..20.2`（`:216-223`）。这对未来的 **言语理解（单题无材料）、判断推理（单题/一拖五混合）、图形推理（纯图单题）、数量关系（单题无材料）** 完全不可用！
  - 现有 `validator.ts` 校验盲区：
    1. 未校验 `mat.locators`（空 `quote`、越界 `paragraphIndex`、未匹配任何块）；
    2. 未校验表格 `columns`/`headerRows` 语义完整性与列数对齐；
    3. 未校验 `assets/` 目录是否存在孤立未引用文件或超标大图；
    4. 未校验 `manifest.categoryCounts` / `pitfallQuestionIds` 与 30 套 JSON 实际计数一致，未校验 `q.category === normalizeQbankCategory(q.questionType)`；
    5. 未校验跨套重复题干；
    6. `SPOILER_PATTERNS` 未覆盖 `正确率` / `本题选` / `参考解析` / `花生十三`。
- **对刷题者的实际伤害**：数据缺陷（如 Set 28 的 8 条空定位、Set 2 的 2 条越界段号）能绿灯通过 `qbank:verify`；扩展言语/判断/图推/数量题库时被迫大改 schema 和校验器。
- **具体改法**：
  1. 在 `QbankBankDefinition` 或 `manifest.json` 增加结构配置 `structure: { kind: "material-sets" | "standalone-sets", materialsPerSet?: number, questionsPerMaterial?: number, questionsPerSet: number, hasBenchmark: boolean }`，让 `validator.ts` 按配置驱动而非硬编码 `4×5=20`。
  2. 为 `validator.ts` 补齐上述 6 项校验规则（定位有效性、表格语义、孤立/超大资产、manifest 分类/坑题一致性、重复题干检测、扩展防剧透正则），并接入 `npm run verify`。
- **可自动化验收标准**：`qbank.test.ts` 新增「单题型题库（如 `yanyu` / `tuxing`）校验通过」与「空 `quote` / 越界 `paragraphIndex` / 孤立资产被拦截」单测用例。

#### P1-13 · 核心事实源文档全面滞后于 Schema v11 与 `/qbank` 实装
- **来源标注**：`[读文件确认]` · **工作量**：`S`
- **精确位置与证据**：
  - `AGENTS.md` §1–§2：工作区列表漏 `packages/qbank`，数据库仍写 `learning.db`（Schema **v10**），写 API 漏 `/api/qbank`。
  - `dashboard/README.md`、`dashboard/apps/web/PRODUCT.md`、`docs/architecture.md:30,102-108`、`docs/handover.md:122`：均仍标注 Schema v10，未记录 `qbank_sessions` 表、`packages/qbank`、`qbank:verify` 与 `/qbank` 三大路由。
- **对刷题者的实际伤害**：（间接）后续协作或自动化 Agent 依据事实源文档会产生 Schema 版本、API 边界与门禁覆盖误判。
- **具体改法**：同步更新上述 5 份核心文档至 Schema v11 与 `/qbank` 现行架构（含 `qbank:*` 命名空间隔离策略与 `/qbank*` 门禁清单）。
- **可自动化验收标准**：`grep -rn "Schema v10" AGENTS.md dashboard/README.md docs/architecture.md docs/handover.md` 返回 0 命中（历史变更日志说明除外）。

---

### 【P2】体验打磨、极端输入收紧与资产轻量化（共 6 项）

#### P2-1 · `/qbank` 零作答引导摩擦与「预留」科目空页体验
- **来源标注**：`[亲身体验]` + `[读文件确认]` · **工作量**：`S`
- **证据与伤害**：`qbank-home.tsx:99-165`：① `到期复习 0` 在 0 条到期时仍以亮黄主胶囊高权重呈现；② 副标题直接出现 `FSRS-6` 术语未作通俗解释；③ 4 个「预留」科目 Tab（言语/判断/图推/数量）未设 `disabled` 或提示气泡，点击后整屏资料分析 600 题消失、仅剩一张「待接入」空卡。
- **具体改法**：0 到期时将顶栏胶囊降级为静默样式或显示「暂无到期」；副标题改为「智能间隔复习（FSRS）」；「预留」科目 Tab 改为 `aria-disabled` 弱化胶囊（或保持下方激活题库可见并弹出轻提示）。
- **验收标准**：0 作答初态下主视觉焦点集中于「开始第 01 套模考」，点击预留科目不会清空整页主内容。

#### P2-2 · `/set` 与 `/drill` 顶栏缺少主题切换，且题干图右上角「点击放大」徽章轻微遮挡数据点
- **来源标注**：`[亲身体验]` + `[读文件确认]` · **工作量**：`S`
- **证据与伤害**：`qbank-set-workbench.tsx:729-785`、`qbank-drill-workbench.tsx:148-171` 沉浸顶栏缺少主题切换按钮（暗黑/浅色切换须退回 `/qbank`）；`Set 5 M3 Q15` 题干折线图右上角「点击放大」悬浮胶囊轻微覆盖折线末点。
- **具体改法**：在沉浸顶栏右侧增加轻量主题切换图标按钮；`Figure` 的「点击放大」提示移至图注栏或悬停显现，不遮盖统计图数据区域。
- **验收标准**：`/set` 与 `/drill` 顶栏一键切换明暗主题生效；`s05-q15` 折线图末点完全无遮挡。

#### P2-3 · `到期复习 0` 空态未联动同页「错题本 / 坑题」，复盘答题卡 20 号孤行换行
- **来源标注**：`[亲身体验]` + `[读文件确认]` · **工作量**：`S`
- **证据与伤害**：`qbank-drill-workbench.tsx:241-257` 当 `due === 0` 但 `wrong === 26` 时，空态仅提供「返回题库首页」单一按钮，忽略就在上方的 26 道错题；`qbank-set-workbench.tsx:1517-1532` 复盘答题卡在 1440px 下 1–19 排第一行、20 独自掉入第二行。
- **具体改法**：空态优先根据 `counts.wrong > 0` 提供「去刷错题本（N）」/「去练低正确率坑题」快捷按钮；复盘答题卡改用 `grid-cols-10`（移动端 `grid-cols-5`）整齐分两行。
- **验收标准**：`due=0, wrong>0` 时空态展示直达错题本 CTA；1440px 下 20 题复盘答题卡规整呈 2×10 排列。

#### P2-4 · 15 张统计图 PNG 超过 300 KB（总资产 17.07 MB），可无损/WebP 轻量化
- **来源标注**：`[程序化扫描]` · **工作量**：`S`
- **证据与伤害**：`content/qbank/ziliaofenxi-600/assets/` 178 张 PNG 共 `17.07 MB`，其中 15 张 `> 300 KB`（最大 `bf35f22b...png` 达 `457 KB`），在 Tailscale 远程/移动端加载略慢。
- **具体改法**：批量转为高清晰度无损/近无损 WebP（或 `oxipng`/`pngquant` 压缩），更新 SHA-256 文件名与 JSON 引用，预计资产总大小可压缩 50%–70%。
- **验收标准**：单张资产 `<= 200 KB`（`qbank:verify` 设 warning 阈值），视觉清晰度无退化。

#### P2-5 · `POST /api/qbank` 极端输入校验仍有细粒度加固空间
- **来源标注**：`[读文件确认]` · **工作量**：`S`
- **证据与伤害**：`apps/web/src/app/api/qbank/actions.ts`：① `submit-question`（`:280-296`）未限制 `choice` 仅允许 `A|B|C|D|__GIVE_UP__`；② `sanitizeStringRecord`（`:75-83`）未限制 `answers` 键数上限（虽然受 `DEFAULT_MAX_JSON_BYTES` 兜底）；③ `save-note` 未限制 `noteText` 字符上限、`save-annotation` 未校验 `strokesJson` 为合法 JSON 数组；④ `submit-mock-session`（`:214-219`）对非法 `elapsedSec` 静默归零而未复用 `parseOptionalNonNegativeFinite` 返回 400。
- **具体改法**：补齐 `choice` 枚举校验、`answers` 条数上限（≤200）、`noteText` 长度上限（≤20,000 字）与 `elapsedSec` 严格校验。
- **验收标准**：`qbank-route.integration.test.ts` 新增非法 `choice="Z"`、负数 `elapsedSec`、超长 `noteText` 返回 `400` 的断言。

#### P2-6 · 花生批注覆盖率（328/600 = 54.7%）与无批注题目说明
- **来源标注**：`[程序化扫描]` · **工作量**：`S`
- **证据与伤害**：328/600 题含 `peanutNotes`（208 处等宽结构化算式/树图），272 题为 `[]`（多为原书该题本身未附独立批注框的简单计算或综合分析题），`diagramMedia` 当前为 0。属正常数据形态，无需强造，但建议后续抽检若原书有漏提批注再补录。
- **具体改法**：维持现状，仅在质检脚本保留覆盖率统计基线防回退。
- **验收标准**：`qbank:verify` 输出批注覆盖率指标并防止意外降幅。

---

## 四、分批迭代优化蓝图（按收益与风险排序）

> 以下 4 个批次遵循 **「先止血核心可信度（防丢答/防剧透/FSRS 真打通）→ 再拉满刷题与复盘体感 → 再强健数据层/大队列性能与工程门禁 → 最后收口文档与多科扩展」** 原则，每批改动边界清晰、可独立验收、可独立回滚。

### Batch 1：模考可信度、防剧透闭环与 FSRS-6 配速止血（高收益 · 低风险 · 建议优先）
- **涵盖项**：`P0-1`（断点自动保存修复 + 卸载 `keepalive` 冲刷）、`P0-2`（直访 `?mode=material` 与首页直链防剧透锁 + 后端 `409` 守卫）、`P0-3`（单题 `questionDurationsMs` 采集与入库，真打通 FSRS-6 配速降档）、`P0-5`（错题本/收藏默认盲测重做态）、`P1-3`（暂停遮罩 + 弹窗 `Esc`/焦点 + 复盘答题卡对错色标）。
- **改动边界**：仅限 `components/qbank/qbank-set-workbench.tsx`、`qbank-drill-workbench.tsx`、`qbank-home.tsx`、`app/(dashboard)/qbank/[bankKey]/set/[setNo]/page.tsx`、`app/api/qbank/actions.ts`、`lib/queries/qbank.ts` 及对应集成测试；**不改动 30 套 JSON 内容文件与 DB Schema**。
- **前置依赖**：需您拍板 **决策项 #1**（错题本/收藏默认盲测态是否保留一键切换「复盘看解析」开关）。
- **验收标准**：模考刷新零丢答/计时误差 ≤2s；模考中任何路径切精练均拦截；模考超时题 FSRS 降档 `Hard` 生效；暂停遮罩与 `Esc` 生效；现有 12 条 + 新增 8 条测试全绿。

### Batch 2：定位高亮全量修复、题型分类重构与专项大队列可用性升级（高收益 · 中风险）
- **涵盖项**：`P0-4`（表格/图表/注释定位高亮 + 自动滚动 + 修复 Set 28 8 条空 `quote` 与 Set 2 2 条越界 `paragraphIndex`）、`P1-1`（重构 `normalizeQbankCategory` 消灭 21 题错归并新增 `简单计算与查找比较`，同步 30 套 JSON 与 `manifest.json`）、`P1-2`（专项顶层 3 态切换 + 跳题/筛选器 + 移动端折叠材料 + `?mode=wrong` 路由兼容）、`P1-9`（首页主 CTA 动态推进 + 套卷卡历史战报直链）、`P1-10`（宽表展开/首列粘性 + 修复 `s19.m2`/`s27.m3`/`s03.m1` 表语义）、`P2-1`、`P2-2`、`P2-3`。
- **改动边界**：涉及 `packages/qbank/src/{types,client}.ts`、`components/qbank/*`、`components/tutorial/blocks/data-table.tsx`（仅向后兼容增强）、`app/(dashboard)/qbank/[bankKey]/drill/page.tsx` 及少量定向更新 `content/qbank/ziliaofenxi-600/`（30 套 `category` 字段、Set 2/3/19/27/28 局部定位与表头、`manifest.json`）。
- **前置依赖**：Batch 1 完成；需您拍板 **决策项 #2**（题型分类新桶方案）。
- **验收标准**：600/600 题定位高亮/块定位有效率 100%；「其他」分类占比 `< 2%`；240 坑题队列支持 1 步跳题与筛选；390/768/1440 全量零溢出。

### Batch 3：数据层性能、草稿写路径统一、组件拆分与工程门禁补盲（中高收益 · 中低风险）
- **涵盖项**：`P1-4`（390px 触控热区 ≥44px 修复 + `/qbank*` 接入 `a11y:touch` / `UI-05` / `verify` `QB` 组）、`P1-5`（修正「讲义夹」误导文案 + `/overview` 题库摘要闭环）、`P1-6`（解除 `qbank-repo` 200 条聚合截断 + 单题点查替代全表快照 + 首页读缓存）、`P1-7`（`/drill` RSC 材料按 `materialId` 去重省 388 KB）、`P1-8`（统一手写草稿写路径至 `/api/qbank` 并隔离重刷旧笔迹）、`P1-11`（拆分 1,679 行 `QbankSetWorkbench` 消除秒级整树重渲染 + 清理 `transition-all`）、`P2-5`（API 极端输入收紧）。
- **改动边界**：`packages/db/src/qbank-repo.ts`、`apps/web/src/lib/queries/{qbank,overview-learning}.ts`、`apps/web/src/components/qbank/*`（拆分子组件）、`practice-question-view.tsx`（文案参数化）、`scripts/{verify.ts,checks/ui.ts,check-touch-targets.ts}`。
- **前置依赖**：Batch 1 & Batch 2 完成；需您拍板 **决策项 #3**（`/overview` 整合形态）与 **决策项 #4**（重刷模考历史手写笔迹处理策略）。
- **验收标准**：`npm run a11y:touch`、`npm run verify -- --only=UI,QB`、`npm run lint`、`npm run typecheck`、250 条会话聚合单测与 `/drill` 载荷体积单测全绿。

### Batch 4：多科扩展架构重构、强门禁升级、资产轻量化与事实源文档同步（长期架构收益 · 低风险）
- **涵盖项**：`P1-12`（`validator.ts` 去硬编码 `4×5=20`，支持言语/判断/图推/数量单题型题库 + 补齐 6 大校验规则）、`P1-13`（同步 `AGENTS.md`、`README.md`、`PRODUCT.md`、`docs/architecture.md`、`docs/handover.md` 至 Schema v11 与 `/qbank` 现状）、`P2-4`（15 张 >300 KB PNG 资产无损/WebP 轻量化）。
- **改动边界**：`packages/qbank/src/{types,registry,validator}.ts`、资产压缩脚本、5 份核心文档。
- **前置依赖**：Batch 2（定位与分类规则定型后固化进 `validator.ts`）。
- **验收标准**：`qbank.test.ts` 通过多科（材料题 + 单题型）校验回归测试；`npm run qbank:verify` 0 错；5 份文档与代码 Schema v11 100% 一致。

---

## 五、需要您拍板的 4 项产品决策

1. **决策项 #1（影响 Batch 1 · `P0-5`）——「错题本 / 收藏」默认打开形态**：
   - **选项 A（推荐）**：默认以**盲测重做态**打开（遮住答案、解析、真题出处与个人笔记，逼自己重新算一遍再判定），同时右上角提供一键切换按钮「查看历史解析/笔记」照顾只想翻看笔记的场景。
   - **选项 B**：`错题本` 默认盲测重做态，`收藏` 默认复盘看解析态（因为收藏有时用于当好题本直接回看）。
2. **决策项 #2（影响 Batch 2 · `P1-1`）——101 道「其他」题型重归方案**：
   - **选项 A（推荐）**：`平均类/之比`（15 题）归入 `平均数与倍数`，`盐水类`（6 题）归入 `增长率`，新增 **`简单计算与查找比较`**（78 题）为第 7 大主分类，剩余仅 2 题容斥留 `其他`（共 8 类，0 错归）。
   - **选项 B**：同上，但把 `盐水类` 单独与混合增长率合并为独立分类 `混合与盐水`。
3. **决策项 #3（影响 Batch 3 · `P1-5`）——`/overview` 首页如何呈现独立题库数据**：
   - **选项 A（推荐）**：保持与 7 门教程统计口径物理隔离，但在 `/overview` 增设一张紧凑的「独立题库实战」卡片（展示已做题数、首答正确率、最新模考 vs 花生均分、到期复习数与直达按钮）。
   - **选项 B**：完全不在 `/overview` 展示，保持 `/qbank` 作为完全独立的侧栏工坊入口（仅修复「讲义夹」误导文案）。
4. **决策项 #4（影响 Batch 3 · `P1-8`）——重刷套卷 / 专项刷题时的历史手写草稿**：
   - **选项 A（推荐）**：手写草稿按材料保存但「再刷一套模考」默认开启**空白草稿层**（按模考会话隔离，或在开始新模考时默认隐藏旧笔迹，交卷复盘可切回查看），防止旧算式剧透思路。
   - **选项 B**：保留全材料共享一张草稿纸，仅在进入新模考前提示是否一键清空本套历史草稿。

---

## 六、建议记入 `docs/backlog.md` 的范围外优化建议

1. **模考成绩趋势图与分套配速雷达**（长期）：在 `/qbank` 积累 ≥3 套模考记录后，提供按套次折线图对比「我的得分 vs 花生均分」与「四篇平均配速趋势」（按 `next/dynamic` 懒加载 Recharts，避免拉高 `/qbank` 首屏 JS）。
2. **单篇精练「四篇连刷」与单题键盘快捷键提示卡**：在单篇精练打通一键切到下一篇且支持 `?` 唤出快捷键速查（`1–4`/`A–D` 选答、`P` 草稿、`Enter` 提交）。
3. **专项刷题支持自定义组合队列**（如「仅近 10 套 + 正确率 <55% + 未掌握」）及断点进度跨设备落库（复用 `qbank_sessions` 的 `topic`/`pitfall`/`review` 模式，目前数据库枚举已预留但前端尚未启用）。
4. **未来四科（言语/判断/图推/数量）题库接入模板**：待 Batch 4 解除 `4×5=20` 校验硬编码后，沉淀标准化 `qbank-authoring.md` 导入流水线与校验脚手架。
