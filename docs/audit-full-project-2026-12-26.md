# kaogong-dashboard 全景只读深度审阅与迭代蓝图（2026-12-26）

> **审阅基准 Commit**：`9d1fc97`（`main`）
> **审阅范围**：行测 7 门统一 IR 教程（含未盲审 `shutui`）、速算训练（`/suansuan`）、粉笔驾驶舱 8 大页面、申论工坊（`/shenlun`）、双 SQLite 数据与采集链路、自动化门禁与事实源文档体系。
> **零污染声明**：全程仅新增本审计报告；未修改任何业务代码、内容文件或配置文件；`dashboard/data/*`（含 `-wal` / `-shm`）任务前后 `shasum -a 256` 完全一致；所有动态浏览器与脚本实测均在独立端口 `127.0.0.1:3199`（隔离 `/tmp/kaogong-audit-3199/` 副本与空白学习库）完成并在结束后关闭进程。

---

## 一、全项目健康度总评与 6 维度打分表

**全项目综合健康度：6.9 / 10（底盘架构扎实、局部演进迅速，但主干现役门禁已现红灯，且存在未盲审域防剧透漏网、包体积超标与文档边界冲突等亟待止血项）**

| 维度 | 评分 | 核心健康度判断 | 关键问题分布 |
|---|---:|---|---|
| **1. 未盲审域与跨模块闭环** | **7.2 / 10** | 驾驶舱 8 页口径严密、跨模块 Query 链接无死链、速算常规 6 题型与 `ink-engine` 扎实；但 **`shutui` 漏出例题去重白名单致 14 讲 100% 剧透且正课剧透 43 题**，速算无限练公式/持久化闭环断裂，四省考情预设在多处 ROI 与刷题池未对齐。 | P0: 1 · P1: 4 · P2: 3 |
| **2. 前端架构、包体积与运行时性能** | **6.5 / 10** | React 19 Compiler 0 报错、`fenbi.db` 已配 `data_version` 缓存、2D/3D 教具已动态拆包；但 **`/shenlun/q/[paperId]/[questionId]` 首屏 JS 达 `1,117 KB`**、**`/speed`/`/trend`/`/overview` 同步打入 Recharts 突破 `900 KB`**、`tuxing-c6-p1`/`ketui-c2-p1` 挂载即下载 `1,781 KB`/`1,054 KB`、`learning.db` 无同请求去重导致 `/shenlun/*` 每次导航重复全表扫描 2 次、千行编辑组件输入重渲染整树。 | P0: 3 · P1: 3 · P2: 2 |
| **3. 视觉一致性、响应式与无障碍** | **7.6 / 10** | 全站 Light/Dark 对比度、焦点环（0 处 `outline-none`）、0 外部 CDN、0 横向溢出（25 路由 × 3 断点 × 双主题实测全过）表现优秀；但 **`npm run a11y:touch` 实测 18 页 550 控件中仍有 69 处 `<44px` 失败**、`tuxing-visual-lab.tsx` 仍留 76 处硬编码 hex、`lazy-scratchpad.tsx:23` 违禁 `bg-canvas/95`、另有 `<div onClick>` 键盘不可达与 3 处 `transition-all`。 | P0: 0 · P1: 4 · P2: 1 |
| **4. 数据层、采集器与安全/并发边界** | **7.8 / 10** | 双库物理隔离、`fenbi.db` Web 只读 + `query_only=ON`、`isSameOrigin` 防 DNS rebinding、路径穿越校验与 `payload-guards` 主体严谨；但 **`learning.db` 损坏/半初始化态会击穿主面板致 500**、采集器非 `--json` 信号中断遗留 3 分钟写锁、`sync-http` 生产环境透传 `stderr`、`setPref(province)` 缺值触发 500、`next.config.ts` 漏 `[::1]`。 | P0: 0 · P1: 8 · P2: 6 |
| **5. 自动化门禁与测试覆盖盲区** | **5.5 / 10** | `verify` 共 **29 组 / 363 条**、单测 **854 条 / 46 suites**；但 **主干已有 2 处现役红灯（`npm test` 失败 `853/854`、`KT-03` 失败）**、**40+ 条 live 断言锁死 2026-10-30 历史快照**（`frozen` 仅占 `1.38%`）、**所有 HTTP 路由与 Server Actions 零集成测试**、`e2e-suansuan.ts` 与现行写路径冲突、`shutui` 缺 `IR-12G` 门禁。 | P0: 2 · P1: 4 · P2: 3 |
| **6. 文档与代码事实源一致性** | **6.0 / 10** | `DESIGN.md` 与 `globals.css` 高度一致；但 **`PRODUCT.md`/`README.md` 否认云端/Tailscale 部署与代码实装直接冲突**，5 份核心文档及 `verify.ts` 计数漂移（`362` vs `363`、`844` vs `854`、`1,550` vs `1,540`），`backlog.md` 误报单测全绿，`metrics.md` 冻结在 2026-10-30，ADR `0002` 重号，19 个重定向路由及 900KB+ 过程文档待收口。 | P0: 1 · P1: 3 · P2: 2 |

> **过往盲审（2026-12-22~25）整改现状核验**：`compile.ts:1-8` 已将 `ziliaofenxi`、`tuxing`、`yanyu`、`panduan`、`shuliang`、`ketui` 纳入 `DEDUPE_WORKED_EXAMPLE_COURSES`；申论 390px 窄屏裁切（`shenlun-guided-material-pane.tsx:614`、`split-workspace.tsx:995`）、44px FSRS 按钮（`shenlun-arsenal-view.tsx:1043-1067`）、图鉴占位防 CLS（`shenlun-teach-renderer.tsx:35`）与放弃模考解锁（`practice-directory.tsx:261`）**已在最新源码中修复**，不再重复列为新缺陷。

---

## 二、自动化门禁与 3199 隔离沙盒实测基线汇总

### 2.1 只读工程门禁实测结果（`dashboard/`）

| 检查命令 | 实测结果 | 退出码 | 关键明细与核验结论 |
|---|---|---:|---|
| `npm run lint` | **通过** | `0` | ESLint + React 19 Compiler 检查 0 error / 0 warning |
| `npm run typecheck` | **通过** | `0` | `tsc --noEmit -p tsconfig.check.json` 0 error |
| `npm test`（配 `/tmp/` `KG_LEARNING_DB_PATH`） | **失败** | **`1`** | **46 suites / 854 tests：853 通过，1 失败** —— `packages/tutorial/src/ir/m3-enrichments.test.ts:18` 断言 `ZILIAOFENXI_VISUAL_LABS` 键数为 `3`，实为 `7`（`7 !== 3`） |
| `npm run check:visual-tokens` | **通过** | `0` | 扫描 107 文件 0 命中（注：规则未覆盖 `text-[#...]` 与 SVG hex） |
| `npm run verify -- --mode=frozen` | **通过** | `0` | `FRZ` 5/5 通过（`/tmp` 合成库口径锁） |
| `npm run verify -- --only=KT-03,UI,COL` | **失败** | **`1`** | `COL` 12/12、`UI` 7/7 通过；**`KT-03` 失败**（`ketui-c1-p1-d01/d02`、`c3-p1-d01/d02` 的 `isRealQuestion` 为 `false`，`KT-03` 仍锁旧版 `85` 真题） |
| `npm run verify -- --help` | — | `0` | 实时基线为 **29 组 / 363 条**（`IR 19`，非文档所写 `362` / `IR 18`） |
| `npm run build` | **通过** | `0` | Next.js 16.4.6（Turbopack）静态 50/50 页成功；**出现 3 条动态 FS tracing 警告**（`lib/db.ts:34,71`、`lib/learning-db.ts:20`） |

### 2.2 独立端口 `3199` 沙盒实测（Chrome CDP + 隔离库）

- **环境配置**：`DB_PATH=/tmp/kaogong-audit-3199/fenbi.db`（只读副本，`sessions=386`）、`KG_LEARNING_DB_PATH=/tmp/kaogong-audit-3199/learning.db`（空白库起步）、`KG_ALLOWED_HOSTS="127.0.0.1:3199,localhost:3199"`。
- **`next dev` `/shenlun` 重编译复现校验**：以 `next dev -H 127.0.0.1 -p 3199` 启动并用无头 Chrome 访问 `/shenlun` 观察 8 秒，日志输出 **`GET /shenlun 200 in 227ms`** 单次完成，**未复现无限重编译死循环**（表明 `bab72801` 时的现象可能受当时 HMR 状态或特定交互路径影响，详见维度 2 静态诱因分析）。
- **`next start` 生产构建 25 路由全量 CDP 抽检（Light & Dark × `390×844` / `768×1024` / `1440×900`）**：
  - **通过项**：25/25 路由均返回 200；**0** Console/Page Error、**0** ≥400 失败请求、**0** 外部 CDN 请求、**0** 破损图片、**0** `backdrop-filter`、**0** 横向溢出（含 `check:tutorial-responsive --tutorial shutui` **42/42 通过**）、Tab 焦点遍历 **0** 处 `outline: none`；Light（`rgb(250, 244, 232)` / `rgb(30, 27, 58)`）与 Midnight Dark（`rgb(21, 19, 41)` / `rgb(250, 244, 232)`）主画布/主墨字令牌渲染准确。
  - **暴露问题项**：
    1. **`npm run a11y:touch -- --base=http://127.0.0.1:3199` 失败**：18 个代表路由共 550 个可见控件，**69 处 `< 44px` 失败**（`/tutorials` 15 处、`/errors` 14 处、`/tutorials/tuxing/tuxing-c1-p3` 12 处、`/tutorials/tuxing/tuxing-c3-p2` 7 处、`/shenlun/q/jiangsu-a-2026/q1` 6 处、`/overview` 5 处、`/modules` 4 处、`/plan` 2 处等）。另 CDP 扫描发现 `/shenlun/arsenal` 未豁免微按钮达 477 个（含大量卡片内紧凑标签/星标按钮）。
    2. **首屏与运行时 JS 体积超限**（结合 `.next/diagnostics/route-bundle-stats.json` 与 CDP `decodedBodySize`）：
       - 静态路由包超 900 KB：`/shenlun/q/[paperId]/[questionId]` **1,117 KB**（CDP 实测 `1,110 KB`）、`/speed` **933 KB**（CDP `926 KB`）、`/trend` **908 KB**（CDP `900 KB`）、`/overview` **906 KB**（CDP `959 KB`）；
       - 动态挂载首屏拉取超 900 KB：`/tutorials/tuxing/tuxing-c6-p1` 路由静态为 740 KB，但因默认页签直接渲染 3D 教具，CDP 首屏实测拉取 **`1,781 KB`** JS；`/tutorials/ketui/ketui-c2-p1` 首屏实测拉取 **`1,054 KB`** JS。

---

## 三、去重后的 P0 / P1 / P2 问题清单

### 【P0】阻断级缺陷、盲测失效、门禁红灯与边界冲突（共 7 项）

#### P0-1 · `shutui` 未加入例题去重白名单且正课讲义大面积剧透盲测题
- **维度**：维度 1（未盲审域） · **状态**：`新发现` · **工作量**：`M` · **收益**：彻底恢复 `shutui` 14 讲 89 题真实盲测效度
- **精确证据**：
  - `dashboard/packages/tutorial/src/ir/compile.ts:1-8, 1357-1370`：`DEDUPE_WORKED_EXAMPLE_COURSES` 仅含 `ziliaofenxi`、`tuxing`、`yanyu`、`panduan`、`shuliang`、`ketui`，**遗漏 `"shutui"`**，导致编译期 `removedWorkedExampleDuplicates` 恒为 `0`，全部 14 讲 `worked-example` 母题留在 `practiceQuestions`（共 89 题）。
  - `dashboard/packages/tutorial/src/shutui/ch1-overview.ts:81-150`（`st-c1-p1-t2` 40 题总表直接列出真题数列与规律）、`ch3-gd-highfreq.ts:811-843, 1018-1055`、`ch4-graphic-special.ts:38-90, 318-360`、`dashboard/packages/tutorial/src/ir/shutui-enrichments.ts:557-663`（`STEP_DRILL_SPECS`）、`dashboard/apps/web/src/components/tutorial/blocks/shutui-visual-lab.tsx:31-53`（`SEQ_CASES` 预设数列 `[2,3,5,6,8,12,11,24,14]->48` 等）：实测 `content/.ir/shutui/` 共 **43 道**练习题数列在同讲 `teachBlocks`/`triggerCard`/`intro` 中原样泄底。
  - `dashboard/scripts/checks/tutorial-ir.ts:1413-1419`（`ST-03`）锁死 `82` 真题且缺少 `IR-12G` 反剧透门禁。
- **修复建议**：将 `"shutui"` 加入 `DEDUPE_WORKED_EXAMPLE_COURSES`；为 `shutui` 每讲补足独立盲测题并改写 `st-c1-p1-t2` 总表/`STEP_DRILL_SPECS`/`SEQ_CASES` 中的数列为教学同构数；同步更新 `ST-03` 并接入 `IR-12G`。

#### P0-2 · 主干现役自动化门禁双红灯：`npm test`（`m3-enrichments.test.ts`）与 `verify --only=KT-03` 均失败
- **维度**：维度 5（自动化门禁） · **状态**：`新发现`（直接推翻 `docs/backlog.md:7`「当前 0 项 P0、单测全过」描述） · **工作量**：`S` · **收益**：恢复 CI/本地回归门禁真实可信度
- **精确证据**：
  - `dashboard/packages/tutorial/src/ir/m3-enrichments.test.ts:16-18`：断言 `Object.keys(ZILIAOFENXI_VISUAL_LABS).length === 3`，当前源码已扩展至 **7 个**，导致 `npm test` 返回退出码 `1`（`853/854`）。
  - `dashboard/scripts/checks/tutorial-ir.ts:1164-1210`（`KT-03`）：仍断言 85 道真题 / 340 选项 / `isRealQuestion === true`，而 `ketui` 盲测整改后实际 IR 为 **75 题 / 300 选项**且含 4 道 `handout-drill`（`ketui-c1-p1-d01/d02`、`ketui-c3-p1-d01/d02`），`npm run verify -- --only=KT-03` 返回退出码 `1`（被 `AGENTS.md:52` 常用 `--only=` 命令略过 `KT` 所掩盖）。
- **修复建议**：更新 `m3-enrichments.test.ts` 校验全部 7 个资料分析教具；按 `sourceTier` 重构 `KT-03` 校验 75 盲测题 + 母题 + `handout-drill` 完整度。

#### P0-3 · `/shenlun/q/[paperId]/[questionId]` 首屏 JS 达 `1,117 KB`，同步打入全本课纲与武器库/复盘模块
- **维度**：维度 2（包体积与性能） · **状态**：`backlog 已有 / 状态更新`（由 `1,111 KB` 增至 `1,117 KB`） · **工作量**：`M` · **收益**：预计削减 `~430–480 KB` 首屏 JS，降至 `~640–680 KB`（≤900 KB 门禁）
- **精确证据**：
  - `apps/web/.next/diagnostics/route-bundle-stats.json:3` 实测 `1,144,105 B`（`1,117 KB`；3199 CDP 实测 `1,110 KB`）。
  - `apps/web/src/components/shenlun/workspace/split-workspace.tsx:19, 933` 为取 1 个 `{ slug, title }` 静态导入 `@kg/tutorial/shenlun-curriculum`，打包整块 `~177 KB` 课程/方法数据；`:38-40, 57` 同步导入默认关闭的 `ArsenalSideDrawer`（含 176 张武器卡 `~133 KB` + 公文图鉴 `~47 KB`）、仅复盘态展示的 `DiagnosisPanel`（1,104 行，含 `AiFeedbackCard`/`RevisionDiffPanel`）及分题型面板 `BailuSmallBar` / `YuanDongEssayPanel`。
- **修复建议**：服务端 `loadShenlunUnifiedQuestion` 直接下发 `matchedLesson: { slug, title }` 消除 `@kg/tutorial/shenlun-curriculum` 客户端引用；对 `DiagnosisPanel`、`ArsenalSideDrawer`、`BailuSmallBar`、`YuanDongEssayPanel` 改用 `next/dynamic({ ssr: false })` 按阶段懒加载。

#### P0-4 · `/speed`（933 KB）、`/trend`（908 KB）、`/overview`（906 KB）首屏 JS 全超 900 KB（Recharts 同步打包）
- **维度**：维度 2（包体积与性能） · **状态**：`新发现` · **工作量**：`S` · **收益**：3 个高频看板路由首屏各直降 `~350–450 KB`，`/sessions`（867 KB）同步受益
- **精确证据**：
  - `.next/diagnostics/route-bundle-stats.json` 实测 `/speed=933 KB`、`/trend=908 KB`、`/overview=906 KB`（3199 CDP 实测 `/overview=959 KB`、`/speed=926 KB`、`/trend=900 KB`）。
  - `apps/web/src/app/(dashboard)/overview/page.tsx:6`、`speed/page.tsx:6-8`、`trend/page.tsx:5-7` 直接导入 `components/charts/*.tsx`（如 `volume-accuracy-chart.tsx:3-12` 顶层同步导入 `recharts`）。
  - 关联运行时发现：`/tutorials/tuxing/tuxing-c6-p1` 与 `/tutorials/ketui/ketui-c2-p1` 虽通过 `visual-lab-block.tsx` 通过静态路由 `740 KB` 门禁，但因默认首屏直接渲染 3D/物理教具，CDP 运行时实测仍分别下载 `1,781 KB` 与 `1,054 KB` JS，建议在重型 3D/交互实验卡增加「点击启动交互实验室」轻量预览门帘或延后到视口交汇加载。
- **修复建议**：为 `components/charts/*` 建立统一 `next/dynamic({ ssr: false })` 薄包装与定高骨架；评估重型 3D 实验室首屏按交互展开挂载。

#### P0-5 · `next dev` `/shenlun` 重编译诱因定位（实时实测未复现循环，但架构级诱因仍存在）
- **维度**：维度 2（Next.js 16 架构） · **状态**：`backlog 已有 / 状态更新` · **工作量**：`M` · **收益**：消除开发态 HMR 与 `partialPrefetching` 并发预取震荡隐患
- **精确证据**：
  - 3199 隔离 `next dev` + 无头 Chrome 访问 `/shenlun` 实测 `GET /shenlun 200 in 227ms` 单次结束，未复现循环；静态排查已排除 `fs.watch`、渲染期写盘及 `"use cache"`。
  - 现存架构风险组合位于 `apps/web/next.config.ts:34-35`（`cacheComponents: true` + `partialPrefetching: true`）、`apps/web/src/app/(dashboard)/shenlun/page.tsx:37,40`（顶层 `export const instant = false` 且直接 `await io()` 无内部 `<Suspense>`），以及 `apps/web/src/components/shenlun/shenlun-home-view.tsx` 中 20+ `<Link>` 未设 `prefetch={false}`（对比 `shenlun-nav.tsx:76` 已设 `prefetch={false}`），在 `partialPrefetching` 下会并发触发多课节及 CSS 块预编译。
- **修复建议**：为 `shenlun-home-view.tsx` 课节卡片 `<Link>` 统一补齐 `prefetch={false}`，并将 `shenlun/page.tsx` 改为 `overview/page.tsx` 同款 `<Suspense>` 隔离结构。

#### P0-6 · 40+ 条 `verify` 生产断言强耦合 2026-10-30 历史快照精确值，阻断日常数据同步
- **维度**：维度 5（自动化门禁） · **状态**：`backlog 已有 / 范围扩展`（`backlog.md` 仅列 `SNP/M2/M4`，实际 `HIS/SES/ANS/ERR` 同病） · **工作量**：`L` · **收益**：解除日常 `--incremental` / `--errors` / `--report-snapshot` 后全量 `verify` 必败枷锁
- **精确证据**：
  - `dashboard/scripts/checks/types.ts:46-83`（`BASELINE` / `SHEET_TYPE_BASELINE`）、`history.ts:151`（`HIS-05`）、`session.ts:111`（`SES-04`）、`answers.ts:180`（`ANS-06` 锁 `2885`）、`snapshot.ts:48-245`（`SNP-02..09` 锁 `68.295`、`849`、`江苏省考（A类）`）、`errors.ts:31,56-68,126`（`ERR-01,02,04` 锁 `849` 与 `cleared === 0`）、`metrics.ts` 20+ 处（`M2-*` 锁 `68.8435735359` 等）、`m4.ts` 7+ 处（`M4-*` 锁 `streak.longest === 6`、`mathDelta 1.695156` 等）。当前 `FRZ` 仅 5 条（`1.38%`），`live` 占 `98.62%`。
- **修复建议**：将公式精确值计算全部迁入 `FRZ`（扩充 `frozen-seed.sql`），上述 40+ 条 live 断言改为跨表一致性、单调性与非负范围不变量。

#### P0-7 · 部署安全边界文档直接冲突：`PRODUCT.md` / `README.md` 否认云端与 Tailscale 部署，代码实际已完整支持
- **维度**：维度 6（文档与代码一致性） · **状态**：`新发现` · **工作量**：`S` · **收益**：避免安全边界误判与运维脚本误删
- **精确证据**：
  - `dashboard/apps/web/PRODUCT.md:19` 明确宣称「无 cloud/Tailscale 镜像部署」，`dashboard/README.md:11,51-53` 亦称仅本机 loopback、不支持 launchd 以外自动部署；
  - 实际代码 `dashboard/deploy/linux/{install.sh,uninstall.sh,publish.sh,kaogong-web.service,kaogong-collector.service}`、`dashboard/.env.example:17-21`、`apps/web/src/lib/same-origin.ts:88-94`、`apps/web/next.config.ts:21-39` 已完整实现 Linux systemd + Tailscale MagicDNS 自动注入 `KG_ALLOWED_HOSTS` + `X-Forwarded-Host` 校验（仅 `docs/architecture.md:200` 与 `docs/handover.md:83-90` 同步记录了该能力）。
- **修复建议**：统一更新 `PRODUCT.md:19` 与 `dashboard/README.md:11,51-53`，明确「默认本机 loopback 闭环；可选 Linux systemd + Tailscale 私有组网 + `KG_ALLOWED_HOSTS` 白名单，严禁暴露公网」。

---

### 【P1】高价值体验升级、安全/并发边界、查询性能与门禁盲区（共 26 项）

#### 维度 1：未盲审域与跨模块闭环（4 项）
1. **P1-1 · 速算「无限练」混合增长率口径/容差失真且数字解析未复用规范化**（`新发现` · `S`）
   - `packages/suansuan/src/infinite-drill.ts:138-152, 220-238`：`buildMixedGrowth` 仅写 `A 部分 baseA（增速 rA）` 却直接按 `baseA` 权重算平均值并设固定 `±0.5` 容差（未区分基期/现期，大增速差下偏差 >1pp）；`gradeInfiniteAnswer` 未复用 `grading.ts:51-77` 的 `normalizeSuansuanNumber`，拒收千分位逗号/全角数字且放行 `1e3`。
   - **修复**：题干明确标注「基期量」或改按现期推基期计算期望值并匹配动态容差；`gradeInfiniteAnswer` 接入 `normalizeSuansuanNumber`。
2. **P1-2 · `/suansuan` 首页未消费 `suansuan_runs`，无限练完成后的 `router.refresh()` 无效且文案过期**（`新发现` · `S/M`）
   - `apps/web/src/components/suansuan/suansuan-home.tsx:317, 761`：`<InfiniteDrillPanel onRunSynced={() => router.refresh()} />` 写 `suansuan_runs` 后刷新服务端，但 `apps/web/src/app/(dashboard)/suansuan/page.tsx:1-27` 完全未读 `learning.db`（`getSuansuanSummary`），仅靠读 `suansuan_state` 的本地 hook 渲染统计；同时 `suansuan-home.tsx:317` 仍写「只保存在本机浏览器，不上传」。
   - **修复**：在 `suansuan/page.tsx` 通过 `withLearningReader` 传入 `learning.db` 汇总并更新提示文案。
3. **P1-3 · `/suansuan/drill` 整组中途刷新无断点续做且退出不留草稿**（`backlog 已有` · `M`）
   - `apps/web/src/components/suansuan/suansuan-drill.tsx:860-945`：47 题整组中途误刷新会按同 `seed` 归零重来。
4. **P1-4 · 四省考情预设 `nonExamCourseKeys` 跨模块过滤不一致**（`新发现` · `S/M`）
   - `apps/web/src/lib/queries/overview.ts:191`（`/overview` Top5 ROI）、`apps/web/src/lib/queries/plan.ts:132`（`/plan` Top3 ROI）、`apps/web/src/lib/queries/tutorial-practice.ts:80-83`（`weakTargets`）及 `practice-setup-panel.tsx:128-140` / `practice-engine.ts:654-680`（默认 `course=all`）均未按 `XINGCE_NON_EXAM_COURSES_BY_PRESET` 过滤非本考区模块，与同页 `/overview` 今日建议、`/tutorials` 分组自相矛盾。
   - **修复**：抽离考情过滤纯函数统一应用于 Top ROI、`weakTargets` 及「当前考区核心课」默认刷题池。

#### 维度 2：前端查询效率与重渲染热点（3 项）
5. **P1-5 · `learning.db` 零请求级/版本级缓存，`/shenlun/*` 每次导航重复全表扫描 2 次**（`新发现` · `S`）
   - `apps/web/src/app/(dashboard)/shenlun/layout.tsx:18` 与各子页（`shenlun/page.tsx:66`、`practice/page.tsx:58`、`review/page.tsx:76`、`arsenal/page.tsx:77`、`q/[paperId]/[questionId]/page.tsx:86`、`learn/[slug]/page.tsx:251`）同请求内调用两次 `getShenlunOverviewSnapshot(db)`；`learning-db.ts` 未接入 `React.cache` 或 `PRAGMA data_version` 缓存。
6. **P1-6 · `getDueReviewQueue` 相关子查询 N+1 与 `readOverview` 重复 `getTopRoi`**（`新发现` · `S`）
   - `packages/db/src/learning-queries.ts:469-470` 每行执行 2 个 `question_attempts` 相关子查询；`apps/web/src/lib/queries/overview.ts:191-192` 背靠背调用 `getTopRoi(db, 5)` 与 `getTopRoi(db, 15)`。
7. **P1-7 · 千行工作台状态托管在顶层导致每次按键整树重渲染与同步正则卡顿**（`新发现` · `L`）
   - `split-workspace.tsx:316,490-544,1231-1255`（1,876 行）将 `answerText` 放顶层并向 1,470 行的 `MaterialAnnotator` 传内联回调；`shenlun-guided-walkthrough.tsx:163`（2,174 行）单组件含 33 个 `useState`。建议将 `answerText` / 实时体检下沉至隔离编辑区或用 `useDeferredValue`。

#### 维度 3：视觉、无障碍与硬编码残留（4 项）
8. **P1-8 · `npm run a11y:touch` 实测 18 页 69 处触控热区 `< 44px` 失败**（`新发现` · `M`）
   - 3199 沙盒实测：`/tutorials`（15）、`/errors`（14）、`/tutorials/tuxing/tuxing-c1-p3`（12）、`tuxing-c3-p2`（7）、`/shenlun/q/jiangsu-a-2026/q1`（6）、`/overview`（5）、`/modules`（4）等共 69 处按钮/链接高度仅为 `16–32px`；其中部分 `h-7`（28px）元素即使挂载 `.tap-expand`（`globals.css:586-590` 四周各扩 `6px`，`28+12=40px`）仍未达 `44px` 标准；另有 `.tap-compact` 被用于主要页签切换（`1 · 学方法`）与考场工具按钮（`审题四要素`/`要点篮`/`口诀`）。
9. **P1-9 · `tuxing-visual-lab.tsx` 残留 76 处硬编码 Hex 且 `check:visual-tokens` 存在扫描盲区**（`backlog 已有 / 状态更新` · `M`）
   - `apps/web/src/components/tutorial/blocks/tuxing-visual-lab.tsx:59-88, 339, 388, 816-825` 仍有 76 处 `#DBEAFE`/`#1D4ED8`/`#334155` 等色值；`scripts/check-tutorial-visual-tokens.ts:34-42` 仅扫 `bg-[#...]` 未扫 `text-[#...]` / `border-[#...]`。
10. **P1-10 · `lazy-scratchpad.tsx:23` 存在违禁半透明 `bg-canvas/95`**（`新发现` · `S`）
    - 违反 `DESIGN.md` §2.3 与 `AGENTS.md` §3「禁止 `bg-canvas/95`」，应改为实心 `bg-canvas` 或 `bg-surface`。
11. **P1-11 · 不可聚焦 `<div onClick>` 与 3 处 `transition-all`**（`新发现` · `S`）
    - `shenlun-guided-material-pane.tsx:1012-1017` 为非语义 `<div onClick>` 绑定点击且用 `transition-all` 无 `motion-reduce:transition-none`；`ketui-circuit-lab.tsx:375,379` 与 `recognition-drill-card.tsx:197` 使用 `transition-all`（应明确为 `transition-[width]`）。

#### 维度 4：数据、采集器、安全与并发边界（8 项）
12. **P1-12 · `inspectReportTree` 缺 `missingId` 计数且残缺子节点可绕过闸门在事务内爆错**（`backlog 已有 / 风险核实` · `S`）
    - `apps/collector/src/payload-guards.ts:56-89, 101-129`、`packages/db/src/repo/reports.ts:102-117`、`payload-guards.ts:266`（同步缺 `Number.isFinite` 校验）。
13. **P1-13 · `learning.db` 损坏或半初始化态击穿 `withLearningReader` 致多页 500 崩溃**（`新发现` · `S`）
    - `apps/web/src/lib/learning-db.ts:57-71`、`packages/db/src/learning-db.ts:23-48`、`overview/page.tsx:167`、`plan/page.tsx:515`、`errors/page.tsx:359`、`shenlun/page.tsx:64`：`learning.db` 存在但损坏/未建齐表时直接抛错 500；`ensureLearningSchema` DDL 未包在单事务内。
14. **P1-14 · 采集器非 `--json` 模式与 `runWatch` 二次信号中断未释放 `sync_runs` 锁**（`新发现` · `S`）
    - `apps/collector/src/watch.ts:183-187, 279-296`、`index.ts:116-455`、`settings.ts:323-336`：中断后遗留 `status='running'` 阻塞所有写与设置保存 3 分钟。
15. **P1-15 · `/api/sync` 防抖漏判非增量任务、撞锁/失效误占 60s 冷却且生产环境透传 `stderr`**（`新发现` · `S`）
    - `sync-guard.ts:38-66`（限定 `mode = 'incremental'`）、`manual-sync.ts:268-277`、`sync-http.ts:46-56`（`detail` 未经 `safeErrorMessage` 脱敏直接返回前端）。
16. **P1-16 · `syncIncremental` 异常分支漏写 `sync_runs` 失败记录**（`新发现` · `S`）
    - `apps/collector/src/syncIncremental.ts:363-376, 417-430`：`syncReport` / `syncErrors` 抛非 `AuthError` 异常时只改返回值不写库，致运维状态失真。
17. **P1-17 · `POST /api/shenlun` `setPref(province)` 缺值触发 500 与 `/api/learning` 数值/时间无边界**（`新发现` · `S`）
    - `apps/web/src/app/api/shenlun/actions.ts:429-450` 漏检 `province` 值类型致 `JSON.stringify(undefined)` 撞 `NOT NULL` 500；`learning/actions.ts:144-205, 346-369` 允许负数/小数题数及任意未来时间戳污染 FSRS `due_at`。
18. **P1-18 · `next.config.ts` `serverActions.allowedOrigins` 漏 `[::1]` 与 `isSameOrigin` 不一致**（`新发现` · `S`）
    - `apps/web/next.config.ts:23-29` vs `apps/web/src/lib/same-origin.ts:13`：经 `http://[::1]:3108/settings` 提交设置会被 Server Action 拦截。
19. **P1-19 · `syncHistory` 缺少 `historyItems` 元素级结构校验与乱序翻页早停风险**（`新发现` · `S`）
    - `payload-guards.ts:204-213`、`syncHistory.ts:190-231`。

#### 维度 5 & 维度 6：门禁盲区与文档漂移（7 项）
20. **P1-20 · 全部 HTTP API 路由与 Server Actions 写路径零集成测试**（`新发现` · `M`）
    - 仅单测辅助纯函数，`/api/{learning,shenlun,practice/queue,tutorials/search,sync}` 与 `settings/actions.ts` 均无端到端 Request 集成测试。
21. **P1-21 · `e2e-suansuan.ts` 断言与 `/api/learning` 写路径冲突且污染真实 `learning.db`**（`新发现` · `M`）
    - `scripts/e2e-suansuan.ts:1787-1791` 断言 `0` 非 GET 请求，与 `use-suansuan-storage.ts:130` `POST /api/learning` 直接冲突，且未强制隔离库路径。
22. **P1-22 · `M5/WEB/WB/PR` ~30 条门禁退化为 `.includes()` 源码扫描，`M15` 停留在旧 `localStorage` 模型**（`新发现` · `L`）
    - `scripts/checks/{m5,web,tutorial-workbench,tutorial-practice,tutorial}.ts`。
23. **P1-23 · `shutui` 缺 `IR-12G` 门禁，且 CDP 脚手架漏测 2.0 新路由及移动端深色对比度**（`新发现` · `L`）
    - `tutorial-ir.ts:507-843`（有 `IR-12B..F` 无 `12G`）；`a11y.ts` 仅测 1440px 且与 `screenshots.ts`/`check-touch-targets.ts` 均未覆盖 `ketui`/`shutui`/`practice`/`notebook`/`shenlun/learn`/`arsenal`，反而仍测已退场重定向路由。
24. **P1-24 · 核心文档与 `verify.ts` 计数多处漂移**（`新发现` · `S`）
    - 实测 `verify` = **29 组 363 条**（`IR 19`）、`npm test` = **854 条 / 46 suites**、IR = **2,269 块 / 1,540 盲测题**；`dashboard/README.md`、`PRODUCT.md`、`architecture.md`、`handover.md`、`backlog.md` 及 `verify.ts:6,10,100` 均残留旧数或无效组名 `DY,YTW,LB`。
25. **P1-25 · `docs/metrics.md` 冻结在 2026-10-30 单考情截面**（`新发现` · `M`）
    - `docs/metrics.md:3,10-257` 未覆盖 4 考情预设、`target_accuracy` 接入与 7 门 IR 体系。
26. **P1-26 · `docs/adr/` 编号碰撞（两个 `0002`）及申论早期 ADR 未标 `Superseded`**（`新发现` · `S`）
    - `0002-ink-canvas.md` 与 `0002-suansuan-tolerance.md` 重号；`0004–0007` 缺替代状态标记且 `0006:4` 引用了仓内不存在的文档名。

---

### 【P2】架构债、工程卫生与中长期打磨（共 17 项）

1. **P2-1（维度 1 · `新发现` · `S`）**：`/shenlun/page.tsx:116` 调用 `getLessonBlueprintPriority(lesson, null)` 硬编码 `null`，未联动当前激活考情预设。
2. **P2-2（维度 1 · `新发现` · `S`）**：`/plan/page.tsx:560-567` 情景模拟器页脚注记仅检查 `数字推理`，遗漏广东省考 `科学推理` 子项扣除说明。
3. **P2-3（维度 1 · `新发现` · `S`）**：`/modules`、`/errors` 一级模块卡对「数量关系/判断推理」仅单向跳转主课，可为广东/江苏预设补齐子科快捷入口（`keypoint-links.ts:154-174`）。
4. **P2-4（维度 2 · `新发现` · `S`）**：`visual-lab-block.tsx:17,31,171,185,199,227,241,381,395,409` 共 10 个动态实验室 `loading` 骨架未设 `min-h` 预留高度（懒加载 CLS 位移）。
5. **P2-5（维度 2 · `新发现` · `S`）**：`/shenlun/q/[paperId]/[questionId]/page.tsx:157-170` 向客户端一次性序列化全卷材料、全部参考、模型与个人素材库，考场态载荷过重。
6. **P2-6（维度 3/2 · `backlog 已有` · `M`）**：`lesson-drawers.tsx` 移动抽屉缺跨断点 `matchMedia` 自动收口；`scratch-pad.tsx` 与 `annotation-canvas.tsx` 指针防误触/橡皮 UI 封装尚待收敛（连带全站 66 个 ≥500 行客户端组件拆分治理）。
7. **P2-7（维度 4 · `backlog 已有` · `S`）**：`guardWrongTree` 缺少合法收缩的显式人工放行开关（`payload-guards.ts:154-168`）。
8. **P2-8（维度 4 · `新发现` · `S`）**：`auth_error` 仅 `/overview` 显式横幅告警，其余页面 `TopbarMeta`（`topbar-meta.tsx:139`）仍显示绿点，且 `/settings` 缺 Cookie 更新指引。
9. **P2-9（维度 4 · `新发现` · `S`）**：`importAllLearningData`（`learning-backup.ts`）与 `saveDraft`（`shenlun/actions.ts:96-97`）未对内嵌 JSON 字符串执行 `JSON.parse` 合法性校验。
10. **P2-10（维度 4 · `新发现` · `S`）**：`collector/src/index.ts:255, 444-480` `--reports` 异常分支未终止 `--details`、单发写命令缺 `wal_checkpoint(TRUNCATE)`、以及 `parseIds` 未去重。
11. **P2-11（维度 4 · `新发现` · `S`）**：`/api/tutorials/search` 缺查询词长度限制；`overview/modules/plan/settings` 遇 `query-error` 未像 `sessions/errors/speed/trend` 改用 `<LoadErrorState />` 区分错误类型。
12. **P2-12（维度 4 · `新发现` · `S`）**：`packages/db/src/learning-db.ts:12` `initializedFileKeys` 模块级 `Set` 无上限留存。
13. **P2-13（维度 5 · `新发现` · `S`）**：`sessions.test.ts`、`speed.test.ts`、`habits.test.ts`、`sync-guard.test.ts` 与 `COL-03` 使用手写 `:memory:` DDL，脱离真实 9 份迁移约束。
14. **P2-14（维度 5 · `backlog 已有 / 扩展` · `S`）**：`UI-05` 未纳管 `/shenlun/q/...` 与超标看板路由，且与 `PR-06` 隐式依赖 `npm run build` 产物。
15. **P2-15（维度 5 · `backlog 已有 / 扩展` · `S`）**：CDP 脚本默认端口分裂（`3107`/`3108`/`3112`）、硬编码 macOS Chrome、视口上限 `1536`、`verify-tutorial.ts --tutorial all` 缺课静默 skip 退出 0。
16. **P2-16（维度 6 · `backlog 已有 / 精确盘点` · `M`）**：`shenlun` 与 `tutorials` 共有 **19 个专用重定向路由文件**（含空壳 `(reader)/layout.tsx`）被 `SL2-12`/`PR-05` 门禁绑死长期滞留。
17. **P2-17（维度 6 · `新发现` · `S`）**：`docs/` 下 `progress.md`（474KB）、`tutorial-module.md`（149KB）、旧版申论文档群等 **900KB+ 历史过程文档**未归档至 `docs/archive/`。

---

## 四、已拍板决策与定稿执行路线图（5 批次）

> 本节已按架构与产品拍板结论定稿，作为后续 5 批次分阶段迭代的唯一执行蓝图。全清单 50 项发现（`P0: 7` + `P1: 26` + `P2: 17`）全部纳入 5 批计划或显式暂缓列表，确保 100% 闭环无遗漏。

### 4.1 已拍板关键决策（Execution Decisions）

以下 6 条决策为后续各批次执行的不可违背约束：

1. **分批策略**：将原 Batch 1 拆分为 **`Batch 1A（纯工程极速止血）`** 与 **`Batch 1B（shutui 教研防剧透专项）`**，全计划共 **5 批**；每批必须单独开启新会话执行、独立提交并通过全套门禁。
2. **3D / 物理重型教具加载策略（`P0-4`）**：对 `tuxing-c6-p1`、`ketui-c2-p1` 等重型教具采用 **`IntersectionObserver` 滚入视口附近自动懒加载 + 固定 `min-h` 骨架防 CLS**，**不引入**“手动点击按钮才启动”的额外交互门槛；`/shenlun/q/[paperId]/[questionId]` 与 Recharts 看板页（`/overview` `/speed` `/trend`）无条件按阶段/动态拆包至 **≤ 750 KB**。
3. **移动端触控治理策略（`P1-8`）**：采取分层治理——所有主操作按钮、页签切换、筛选与独立控件在粗指针下必须 **≥ 44px**（调优 `.tap-expand` 覆盖 `h-7` 按钮，纠正主 tab 误用 `.tap-compact`）；武器库等卡片内高密度行内微徽标/微操作按 `DESIGN.md` §5.2 规范使用 `data-inline-trigger` 豁免，严禁粗暴撑胖桌面 Risograph 视觉密度，最终使 `npm run a11y:touch` 实测失败归零。
4. **部署安全边界口径（`P0-7`）**：**保留**已实现的 Linux `systemd` + Tailscale 私有组网部署代码，统一更新 `PRODUCT.md` 与 `dashboard/README.md` 对齐 `docs/handover.md`（「默认 macOS 本机 loopback 闭环；可选 Linux systemd + Tailscale 私有组网 + `KG_ALLOWED_HOSTS` 白名单，严禁暴露公网」）。
5. **遗留重定向路由去留（`P2-16`）**：在 **Batch 4 彻底下线** 19 个遗留重定向路由与空壳 `(reader)/layout.tsx`，并同步更新 `SL2-12`、`SL2-18`、`PR-05`、`a11y.ts`、`screenshots.ts` 与 `auto-refresh-guard.ts`。
6. **千行工作台性能优化边界（`P1-7`）**：仅做**低风险状态隔离手术**（将 `answerText` 与实时硬伤体检下沉至隔离编辑子组件或接入 `useDeferredValue`，稳定传给 `MaterialAnnotator` 的回调引用，消除每次按键整树重渲染）；**禁止**借机大拆 `split-workspace.tsx` 与 `shenlun-guided-walkthrough.tsx` 整体状态机，确保草稿自动保存与模考锁定零回归。

---

### 4.2 定稿 5 批次执行蓝图

#### Batch 1A · 纯工程极速止血（恢复主干双红灯 + 崩溃/安全底线）
- **目标**：第一时间恢复主干 `npm test` 与 `verify --only=KT-03` 绿灯，封堵 `learning.db` 损坏致 500、写接口缺参撞 `NOT NULL`、生产错误细节泄露与 `[::1]` 来源拦截等高危工程底线。
- **纳入编号与精确改动范围**：
  - `P0-2`：`dashboard/packages/tutorial/src/ir/m3-enrichments.test.ts` 对齐 7 个资料分析教具；`dashboard/scripts/checks/tutorial-ir.ts`（`KT-03`）按 `sourceTier` 对齐 `ketui` 75 道盲测题 + 母题 + 4 道 `handout-drill`。
  - `P1-13`：`dashboard/packages/db/src/learning-db.ts`（`ensureLearningSchema` 纳入单事务建表）与 `dashboard/apps/web/src/lib/learning-db.ts`（`withLearningReader` 损坏/半初始化降级兜底，防止 `/overview`/`/plan`/`/errors`/`/shenlun` 直接 500）。
  - `P1-17`：`dashboard/apps/web/src/app/api/shenlun/actions.ts`（`setPref(province)` 补齐白名单与类型校验，畸形入参返回 400）与 `dashboard/apps/web/src/app/api/learning/actions.ts`（补齐题数整数/非负与时间戳合理边界校验）。
  - `P1-15`（安全脱敏部分）：`dashboard/apps/web/src/lib/sync-http.ts` 生产环境通过 `safeErrorMessage` 剥离 `stderr` 原始细节。
  - `P1-18`：`dashboard/apps/web/next.config.ts` `serverActions.allowedOrigins` 补齐 `[::1]`（与 `same-origin.ts` 对齐）。
  - 对应单测补充，并同步修正 `docs/backlog.md` 中“单测全绿 / 当前 0 项 P0”误报。
- **明确 Non-Goals**：不触碰 `shutui` 题库、讲义与 IR 编译配置；不改动 `apps/collector` 锁逻辑；不拆前端包；不处理 `P1-15` 中 `sync-guard.ts`/`manual-sync.ts` 防抖与锁判逻辑（留待 Batch 3）。
- **必须激活的项目技能（如适用）**：无强制专项技能（纯工程止血，严格遵守 `AGENTS.md` 数据与安全边界红线）。
- **强制验收命令与实测标准**：
  - `npm run lint`、`npm run typecheck`、`npm run build` 均 0 报错；
  - `KG_LEARNING_DB_PATH=/tmp/kaogong-b1a-test.db npm test` **100% 通过（0 fail）**；
  - `npm run verify -- --mode=frozen` 与 `npm run verify -- --only=KT-03,COL,UI` **100% 通过**；
  - 新增单测实证：损坏/半初始化 `learning.db` 读取降级不抛 500、`setPref(province)` 缺值/非法值返回 400、`sync-http` 生产态不泄露 `stderr`、`[::1]` 同源校验与 `allowedOrigins` 一致。
- **风险与沙盒隔离要求**：所有单测与校验必须指定 `/tmp/` 下临时 `KG_LEARNING_DB_PATH`；改动前后对 `dashboard/data/*`（含 `-wal`/`-shm`）校验只读零污染；严禁修改 `dashboard/apps/web/AGENTS.md`。

#### Batch 1B · `shutui` 数字推理防剧透与教研闭环专项
- **目标**：彻底清零 `shutui` 14 讲例题重复与 43 道正课/总表/教具同构原题泄底，补齐独立盲测题并接入自动反剧透门禁 `IR-12G`。
- **纳入编号与精确改动范围**：
  - `P0-1`：
    - `dashboard/packages/tutorial/src/ir/compile.ts` 将 `"shutui"` 加入 `DEDUPE_WORKED_EXAMPLE_COURSES`；
    - 脱敏改写 `dashboard/packages/tutorial/src/shutui/ch1-overview.ts`（含 `st-c1-p1-t2` 40 题总表）、`ch3-gd-highfreq.ts`、`ch4-graphic-special.ts`、`dashboard/packages/tutorial/src/ir/shutui-enrichments.ts`（`STEP_DRILL_SPECS`）及 `dashboard/apps/web/src/components/tutorial/blocks/shutui-visual-lab.tsx`（`SEQ_CASES` 预设数列）中的 43 处原题泄底为教学同构数列；
    - 为去重后不足的课节补齐独立盲测练习题，**全部新题与脱敏数列须经 Python 精算验算**（核验唯一规律、答案唯一性与干扰项合理性），且尽量只增不删既有 `questionId`；
    - 重编译产出 `dashboard/packages/tutorial/content/.ir/shutui/`。
  - `P1-23`（`IR-12G` 部分）与 `ST-03`：`dashboard/scripts/checks/tutorial-ir.ts` 更新 `ST-03` 题量口径，并新增 `IR-12G`（`shutui` 反剧透门禁：例题 0 重叠、正课/总表/微练/预设 0 盲测原题泄密）。
  - 完成后在独立沙盒端口补做 `shutui` 轻量盲测复核。
- **明确 Non-Goals**：不改动其他 6 门已盲审课程内容与 IR；不调整全站 UI 主题/布局样式；不改造 `a11y.ts`/`screenshots.ts` 脚本（留待 Batch 4）。
- **必须激活的项目技能（如适用）**：`blind-learner-audit`（用于完成后的 `shutui` 隔离沙盒轻量盲测复核；若调整 `shutui-visual-lab.tsx` 教具渲染细节可按需参考 `interactive-math-motion-lab`）。
- **强制验收命令与实测标准**：
  - `npm run tutorial:ir` 无错误完成，且编译报告 `shutui` 重复例题已清除；
  - `npm run lint`、`npm run typecheck`、`KG_LEARNING_DB_PATH=/tmp/kaogong-b1b-test.db npm test` 100% 通过；
  - `npm run verify -- --only=ST,IR,UI` **100% 通过**，其中 `ST-03` 与新增 `IR-12G` 实测 0 例题重叠、0 正课原题泄底；
  - `npm run check:tutorial-responsive -- --tutorial shutui`（隔离沙盒端口）全量通过，轻量盲测复核零剧透。
- **风险与沙盒隔离要求**：优先保留既有 `questionId` 避免破坏真实 `learning.db` 历史作答记录；所有新题与同构示例须留存 Python 验算脚本于会话临时目录核验；轻量盲测复核必须在独立端口 + `/tmp/` 空白 `KG_LEARNING_DB_PATH` + 只读 `fenbi.db` 副本下执行，结束后关闭沙盒进程。

#### Batch 2 · 高感知体验升级：速算闭环、四省考情统一与视觉/触控修复
- **目标**：打通 `/suansuan` 数据与公式口径闭环，拉齐四省考情预设在全站 ROI/刷题/申论入口的过滤口径，并按分层策略清零移动端触控 `<44px` 失败与视觉硬编码残留。
- **纳入编号与精确改动范围**：
  - 速算闭环：`P1-1`（`packages/suansuan/src/infinite-drill.ts` 明确混合增长率基期/现期口径与合理容差，`gradeInfiniteAnswer` 复用 `grading.ts` 的 `normalizeSuansuanNumber`）、`P1-2`（`apps/web/src/app/(dashboard)/suansuan/page.tsx` 通过 `withLearningReader` 传入 `getSuansuanSummary` 汇总，`suansuan-home.tsx` 消费并更新“仅本地浏览器”过期提示文案）。
  - 四省考情与跨模块闭环：`P1-4`（抽离 `nonExamCourseKeys` 过滤纯函数，统一接入 `lib/queries/overview.ts` Top5 ROI、`lib/queries/plan.ts` Top3 ROI、`lib/queries/tutorial-practice.ts` `weakTargets` 及 `practice-setup-panel.tsx`/`practice-engine.ts` 默认考区核心课刷题池）、`P2-1`（`shenlun/page.tsx` 接入激活考情蓝图优先级替代 `null`）、`P2-2`（`plan/page.tsx` 情景模拟器页脚注记补齐广东省考「科学推理」子项扣除说明）、`P2-3`（`keypoint-links.ts` 为广东/江苏预设补齐子科快捷入口）、`P2-8`（`topbar-meta.tsx` 全局显式告警 `auth_error` 并在 `/settings` 补齐 Cookie 更新指引）。
  - 视觉与分层触控治理：
    - `P1-8`（严格遵循 4.1 决策 3：主操作按钮、页签切换、筛选与独立控件在粗指针下 ≥44px，调优 `globals.css` `.tap-expand` 覆盖 `h-7` 按钮，纠正主 tab 与考场工具误用 `.tap-compact`；武器库等卡片内高密度行内微徽标/微操作按 `DESIGN.md` §5.2 标注 `data-inline-trigger` 豁免，保持桌面 Risograph 紧凑视觉密度）；
    - `P1-9`（迁移 `tuxing-visual-lab.tsx` 76 处硬编码 hex 至 Risograph CSS 变量，同步扩展 `scripts/check-tutorial-visual-tokens.ts` 扫描 `text-[#...]` 与 `border-[#...]`）；
    - `P1-10`（`lazy-scratchpad.tsx:23` 替换违禁 `bg-canvas/95` 为实心 `bg-canvas`/`bg-surface`）；
    - `P1-11`（`shenlun-guided-material-pane.tsx:1012-1017` 替换不可聚焦 `<div onClick>` 为语义 `<button>` 并补 `motion-reduce:transition-none`；将 `ketui-circuit-lab.tsx:375,379` 与 `recognition-drill-card.tsx:197` 的 `transition-all` 收窄为明确属性如 `transition-[width]`）。
- **明确 Non-Goals**：不做 `P1-3`（速算 47 题整组跨刷新断点续做）；不做 `P2-6`（笔迹画布 UI 合并与跨断点抽屉重构）；不拆前端大包（留待 Batch 3）。
- **必须激活的项目技能（如适用）**：`web-design-guidelines`（触控分层、语义按钮、焦点与动效规范）、`interactive-math-motion-lab`（`tuxing-visual-lab.tsx` 令牌迁移规范）。
- **强制验收命令与实测标准**：
  - `npm run lint`、`npm run typecheck`、`KG_LEARNING_DB_PATH=/tmp/kaogong-b2-test.db npm test`、`npm run build` 100% 通过；
  - `npm run check:visual-tokens`（含新增 `text-[#...]` / `border-[#...]` 规则）**0 命中**；
  - `npm run verify -- --only=UI,SS` 100% 通过；
  - 独立沙盒端口运行 `npm run a11y:touch -- --base=http://127.0.0.1:3199` 失败数由 **69 归零（0 fail）**，且 `npm run check:tutorial-responsive`（390/768/1440）**0 横向溢出**；
  - 浏览器抽检验证：四套考情预设切换后 `/overview`、`/plan`、`/tutorials`、`/tutorials/practice`、`/shenlun` 过滤口径一致；Light/Dark 下 `tuxing-visual-lab` 配色与桌面密度无退化。
- **风险与沙盒隔离要求**：粗指针热区扩容须限定 `@media (pointer: coarse)` 或使用伪元素热区，避免撑胖桌面卡片；`data-inline-trigger` 严禁滥用于独立主操作按钮；所有浏览器实测均在独立端口 + `/tmp/` 隔离库运行并在结束后关停。

#### Batch 3 · 性能拆包、查询去重与采集器稳健性加固
- **目标**：将超标路由首屏 JS 全部压降至 ≤ 750 KB 并消除重型 3D/物理教具首屏全量拉取与 CLS，消除 `learning.db` 同请求重复扫描与编辑区整树重渲染，补齐采集器载荷闸门与锁生命周期边界。
- **纳入编号与精确改动范围**：
  - 前端拆包与视口懒加载：
    - `P0-3`：`apps/web/src/app/(dashboard)/shenlun/q/[paperId]/[questionId]/page.tsx` 由服务端 `loadShenlunUnifiedQuestion` 直接下发 `matchedLesson: { slug, title }`，移除 `split-workspace.tsx` 对 `@kg/tutorial/shenlun-curriculum` 的客户端静态导入；`DiagnosisPanel`、`ArsenalSideDrawer`、`BailuSmallBar`、`YuanDongEssayPanel` 改用 `next/dynamic({ ssr: false })` 按阶段懒加载。
    - `P0-4` + `P2-4`：`apps/web/src/components/charts/*` 统一封装 `next/dynamic({ ssr: false })` 与定高骨架消除 `/overview`/`/speed`/`/trend` 同步打入 Recharts；按 4.1 决策 2，在 `visual-lab-block.tsx` 为 `tuxing-c6-p1`、`ketui-c2-p1` 等重型 3D/物理教具增加 **`IntersectionObserver` 滚入视口附近自动懒加载**，并为 10 个动态实验室 `loading` 骨架补齐固定 `min-h` 防 CLS（不设手动点击启动按钮）。
    - `P0-5`：`shenlun-home-view.tsx` 课节卡片 `<Link>` 统一补齐 `prefetch={false}`，`shenlun/page.tsx` 改为 `overview/page.tsx` 同款 `<Suspense>` 边界隔离。
    - `P2-14`：`dashboard/scripts/checks/ui.ts` 扩充 `UI-05` 纳管 `/shenlun/q/[paperId]/[questionId]` 与 `/overview`、`/speed`、`/trend` 看板路由，并在缺 `.next` 产物时给出显式提示。
  - 查询去重与低风险编辑态隔离：
    - `P1-5`：`apps/web/src/lib/learning-db.ts` 接入 `React.cache`（同请求去重）与 `PRAGMA data_version` 校验，消除 `/shenlun/*` `layout` 与 `page` 双倍全表扫描。
    - `P1-6`：`packages/db/src/learning-queries.ts` 重构 `getDueReviewQueue` 消除相关子查询 N+1；`apps/web/src/lib/queries/overview.ts` 合并重复 `getTopRoi(db, 5)`/`getTopRoi(db, 15)` 调用。
    - `P1-7`（严格遵循 4.1 决策 6）：仅做低风险状态隔离手术——将 `answerText` 与实时硬伤体检下沉至隔离编辑子组件或接入 `useDeferredValue`，稳定传给 `MaterialAnnotator` 的回调引用，消除每次按键整树重渲染；不动整体状态机。
  - 采集器与同步链路稳健性：
    - `P1-12`：`apps/collector/src/payload-guards.ts` 为 `inspectReportTree` 补 `missingId` 计数与 `Number.isFinite` 校验，阻断残缺子节点进入 `repo/reports.ts` 事务。
    - `P1-14`：`apps/collector/src/{watch,index}.ts` 补齐非 `--json` 模式与二次 `SIGINT`/`SIGTERM` 下的 `sync_runs` 写锁释放。
    - `P1-15`（防抖与锁判部分）：`apps/web/src/lib/{sync-guard,manual-sync}.ts` 放开全模式运行锁检查，撞锁/鉴权失效不误占 60s 冷却。
    - `P1-16`：`apps/collector/src/syncIncremental.ts` `syncReport`/`syncErrors` 非 `AuthError` 异常分支补写 `sync_runs` 失败记录。
    - `P1-19`：`payload-guards.ts` 与 `syncHistory.ts` 补齐 `historyItems` 元素级结构校验与乱序翻页防早停保护。
- **明确 Non-Goals**：**严禁**借机大拆 `split-workspace.tsx` 与 `shenlun-guided-walkthrough.tsx` 整体状态机；不引入“手动点击才启动 3D 实验室”的交互门槛；不重构 `verify.ts` 历史快照断言（留待 Batch 4）；不处理 `P2-5` 服务端载荷裁剪与 `P2-10` 采集器杂项（已暂缓）。
- **必须激活的项目技能（如适用）**：`vercel-react-best-practices`（Next.js 16 `cacheComponents` / `React.cache` / 动态拆包 / `useDeferredValue`）、`spatial-3d-lab` 与 `interactive-math-motion-lab`（按需：3D/物理教具 `IntersectionObserver` 与 `min-h` 骨架防 CLS）。
- **强制验收命令与实测标准**：
  - `npm run lint`、`npm run typecheck`、`KG_LEARNING_DB_PATH=/tmp/kaogong-b3-test.db npm test`、`npm run build` 100% 通过；
  - 检查 `apps/web/.next/diagnostics/route-bundle-stats.json`：`/shenlun/q/[paperId]/[questionId]`、`/overview`、`/speed`、`/trend` 首屏未压缩 JS **全部 ≤ 750 KB**；`npm run verify -- --only=UI,COL`（含扩展后的 `UI-05`）**100% 通过**；
  - 独立沙盒端口 CDP 实测：`/tutorials/tuxing/tuxing-c6-p1` 与 `/tutorials/ketui/ketui-c2-p1` 首屏未滚入教具时不触发重型 3D/物理 chunk 下载，滚入视口附近自动加载且无明显 CLS；`/shenlun/q/...` 连续输入验证草稿自动保存、划词批注与模考锁定无回归；
  - 新增单测覆盖 `inspectReportTree(missingId)`、`syncHistory` 元素校验、采集器信号释放锁、`sync-guard` 非增量锁判与 `syncIncremental` 异常落库。
- **风险与沙盒隔离要求**：`split-workspace.tsx` 改完后务必在沙盒实测“草稿自动保存 → 刷新恢复 → 交卷评分 → 模考锁定/放弃”完整链路；采集器单测全部使用内存/临时 `/tmp/` DB，严禁接触真实 `dashboard/data/fenbi.db` 与 `.secrets/cookie.txt`。

#### Batch 4 · 门禁解耦、API 集成测试与文档/路由收口
- **目标**：彻底解除 40+ 条历史快照断言对日常同步的枷锁，补齐 HTTP API 集成测试与新路由无障碍巡检，按拍板口径统一部署文档、下线 19 个遗留重定向路由并归档 900KB+ 历史过程文档。
- **纳入编号与精确改动范围**：
  - 门禁解耦与测试基础设施：
    - `P0-6`：扩充 `dashboard/scripts/fixtures/frozen-seed.sql` 将 `M2`/`M4`/`SNP`/`ERR`/`HIS`/`SES`/`ANS` 的精确数值公式验证全部迁入 `FRZ`；live 检查（`types.ts`、`history.ts`、`session.ts`、`answers.ts`、`snapshot.ts`、`errors.ts`、`metrics.ts`、`m4.ts`）转为跨表一致性、单调性与非负范围不变量。
    - `P2-13`：`sessions.test.ts`、`speed.test.ts`、`habits.test.ts`、`sync-guard.test.ts` 与 `COL-03` 统一改走真实迁移脚本，废弃手写 `:memory:` DDL。
    - `P1-20`：为 `/api/{learning,shenlun,practice/queue,tutorials/search,sync}` 与 `settings/actions.ts` 补齐基于隔离 `/tmp/` SQLite 的 HTTP Request 端到端集成测试（覆盖同源校验、入参校验、写入持久化与错误脱敏）。
    - `P1-21`：修复 `dashboard/scripts/e2e-suansuan.ts` 与 `POST /api/learning` 的旧断言冲突，强制校验并要求隔离 `KG_LEARNING_DB_PATH`。
    - `P1-23`（CDP 脚手架部分）+ `P2-15`：统一 `a11y.ts`、`screenshots.ts`、`check-touch-targets.ts`、`verify-tutorial.ts` 的默认端口、跨平台 Chrome 探测与视口高度上限，覆盖 `ketui`/`shutui`/`practice`/`notebook`/`shenlun/learn`/`arsenal` 新路由并新增 `390×844` Light/Dark 对比度巡检；修正 `verify-tutorial.ts --tutorial all` 缺课静默退出 0。
  - 路由下线与文档事实源收口：
    - `P2-16`（严格遵循 4.1 决策 5）：彻底下线 19 个遗留重定向路由与空壳 `(reader)/layout.tsx`，并同步更新 `SL2-12`、`SL2-18`、`PR-05`、`a11y.ts`、`screenshots.ts` 与 `auto-refresh-guard.ts`。
    - `P0-7`（严格遵循 4.1 决策 4）：保留 `dashboard/deploy/linux/*` 与 Tailscale 白名单实装，更新 `dashboard/apps/web/PRODUCT.md:19` 与 `dashboard/README.md:11,51-53` 对齐 `docs/handover.md`（「默认 macOS 本机 loopback 闭环；可选 Linux systemd + Tailscale 私有组网 + `KG_ALLOWED_HOSTS` 白名单，严禁暴露公网」）。
    - `P1-24`：校准 `dashboard/README.md`、`PRODUCT.md`、`docs/architecture.md`、`docs/handover.md`、`docs/backlog.md` 与 `dashboard/scripts/verify.ts`（删除无效组名 `DY,YTW,LB` 并对齐最新组数/条数、单测数与 IR 计数）。
    - `P1-25`：重写 `docs/metrics.md` 适配 4 套考情预设、`target_accuracy` 与 7 门统一 IR 体系。
    - `P1-26`：消解 `docs/adr/` `0002` 重号碰撞，为 `0004–0007` 补齐 `Superseded` 状态并修复 `0006:4` 失效文档引用。
    - `P2-17`：将 `docs/progress.md`（474KB）、`docs/tutorial-module.md`（149KB）及旧版申论过程文档群等 900KB+ 历史文档归档至 `docs/archive/` 并更新索引链接。
- **明确 Non-Goals**：不重写 `P1-22` 存量 ~30 条静态源码检查（`M5/WEB/WB/PR` 与 `M15` 已显式暂缓）；不新增业务功能页面；不修改 `dashboard/apps/web/AGENTS.md`。
- **必须激活的项目技能（如适用）**：无强制专项技能（更新 `a11y.ts` 390 深浅对比度规则时可按需参考 `web-design-guidelines`）。
- **强制验收命令与实测标准**：
  - `npm run lint`、`npm run typecheck`、`KG_LEARNING_DB_PATH=/tmp/kaogong-b4-test.db npm test`（含新增 API 集成测试）、`npm run build` 100% 通过；
  - `npm run verify -- --mode=frozen`（扩充后的 `FRZ`）与 `npm run verify`（使用只读 `fenbi.db` 副本及模拟增量后数据）全量 **100% 通过**（0 历史快照耦合红灯）；
  - 独立沙盒端口执行更新后的 `npm run a11y:touch` 与 `a11y.ts`（含 390 Light/Dark 对比度与 2.0 新路由）**100% 通过**；
  - 仓内全局检索确认已下线的 19 个遗留路由无残留死链引用，`docs/` 关键计数与 `verify --help` / `npm test` 实测一致。
- **风险与沙盒隔离要求**：下线 19 个重定向路由前须全局 `grep` 确认无站内 `<Link>` / `router.push` / 脚本引用遗漏；迁移 live 断言到 `FRZ` 时确保公式逻辑完全等价、无口径回退；所有测试与脚本跑在 `/tmp/` 隔离库，完成后关停沙盒服务并核验真实 DB 零污染。

---

### 4.3 本轮显式暂缓项（Deferred to `docs/backlog.md`）

以下 **9 项**发现经权衡 ROI、改动面与风险后，本轮明确不纳入 5 批计划，统一登记回流 `docs/backlog.md` 待后续按需评估：

| 编号 | 所属维度 | 问题摘要 | 暂缓原因 |
|---|---|---|---|
| **`P1-3`** | 维度 1（速算） | `/suansuan/drill` 47 题整组中途刷新无断点续做、退出不留草稿 | 需设计整组进度序列化与清理策略，当前整组耗时可控，优先级低于公式口径与首页汇总闭环 |
| **`P1-22`** | 维度 5（门禁） | `M5/WEB/WB/PR` ~30 条门禁退化为 `.includes()` 源码扫描，`M15` 停留旧模型 | 重写工作量（L）偏大，Batch 4 新增 HTTP API 集成测试与扩展 CDP 巡检已先覆盖高风险运行链路 |
| **`P2-5`** | 维度 2（性能） | `/shenlun/q/[paperId]/[questionId]/page.tsx` 一次性序列化全卷材料与参考素材库 | Batch 3 拆包（`P0-3`）已将首屏 JS 降至 ≤750 KB，RSC 数据载荷裁剪收益次于 JS 瘦身 |
| **`P2-6`** | 维度 3/2（架构） | `lesson-drawers.tsx` 跨断点收口、两套笔迹画布 UI 封装收敛及 66 个大组件治理 | 属于长期重构债，强行并入易引入笔迹交互回归，遵循最小必要改动原则暂缓 |
| **`P2-7`** | 维度 4（采集器） | `guardWrongTree` 缺合法错题本大幅收缩的人工放行开关 | 低频运维场景，当前防误清闸门偏保守更安全，待真实遇到合法大幅清错后再加 CLI flag |
| **`P2-9`** | 维度 4（数据） | `importAllLearningData` 与 `saveDraft` 未对内嵌 JSON 字符串做 `JSON.parse` 校验 | 本机单用户同源受控写入，风险可控，留待后续备份/导出工具升级一并补齐 |
| **`P2-10`** | 维度 4（采集器） | `collector/src/index.ts` `--reports` 异常未终止 `--details`、缺 `wal_checkpoint(TRUNCATE)`、`parseIds` 未去重 | 属非阻断级 CLI 边角打磨，不影响主同步正确性，优先级低于锁释放与载荷闸门 |
| **`P2-11`** | 维度 4（降级态） | `/api/tutorials/search` 缺查询词长度限制；4 个看板页未改用 `<LoadErrorState />` | 极端边界与错误提示精细化，风险低，不影响常规读链路与 `learning.db` 容错底线 |
| **`P2-12`** | 维度 4（数据） | `packages/db/src/learning-db.ts` `initializedFileKeys` 模块级 `Set` 无上限留存 | 仅在长期运行进程反复打开海量不同临时 DB 路径时增长，单库常态部署内存无感知 |

#### 全量 50 项发现覆盖核对表（100% 闭环）

| 分组 | 纳入编号 | 计数（按主归属） |
|---|---|---:|
| **Batch 1A** | `P0-2`, `P1-13`, `P1-15`（安全脱敏）, `P1-17`, `P1-18`（+ 同步修正 `backlog.md` 误报） | 5（含 `P1-15` 拆分前半） |
| **Batch 1B** | `P0-1`, `P1-23`（`IR-12G` + `ST-03`） | 2（含 `P1-23` 拆分前半） |
| **Batch 2** | `P1-1`, `P1-2`, `P1-4`, `P1-8`, `P1-9`, `P1-10`, `P1-11`, `P2-1`, `P2-2`, `P2-3`, `P2-8` | 11 |
| **Batch 3** | `P0-3`, `P0-4`, `P0-5`, `P1-5`, `P1-6`, `P1-7`, `P1-12`, `P1-14`, `P1-15`（防抖与锁判）, `P1-16`, `P1-19`, `P2-4`, `P2-14` | 13（含 `P1-15` 拆分后半） |
| **Batch 4** | `P0-6`, `P0-7`, `P1-20`, `P1-21`, `P1-23`（CDP 路由与 390 对比度）, `P1-24`, `P1-25`, `P1-26`, `P2-13`, `P2-15`, `P2-16`, `P2-17` | 12（含 `P1-23` 拆分后半） |
| **4.3 显式暂缓** | `P1-3`, `P1-22`, `P2-5`, `P2-6`, `P2-7`, `P2-9`, `P2-10`, `P2-11`, `P2-12` | 9 |
| **去重总计** | **P0: 7 项（`P0-1`..`P0-7`）· P1: 26 项（`P1-1`..`P1-26`）· P2: 17 项（`P2-1`..`P2-17`）** | **50 / 50（100%）** |

---

## 五、核心文件与检查证据索引

- **门禁与测试**：`dashboard/scripts/verify.ts`、`dashboard/scripts/checks/{tutorial-ir,ui,types,metrics,m4,snapshot,errors,history,session,answers,collector,m5,web,tutorial-workbench,tutorial-practice,tutorial,suansuan}.ts`、`dashboard/packages/tutorial/src/ir/m3-enrichments.test.ts`、`dashboard/scripts/{check-tutorial-visual-tokens,check-tutorial-responsive,check-touch-targets,a11y,e2e-suansuan,verify-tutorial}.ts`
- **未盲审域与跨模块**：`dashboard/packages/tutorial/src/ir/compile.ts`、`dashboard/packages/tutorial/src/shutui/**`、`dashboard/packages/suansuan/src/{infinite-drill,grading}.ts`、`dashboard/apps/web/src/app/(dashboard)/{suansuan,overview,plan,modules,errors,shenlun}/page.tsx`、`dashboard/apps/web/src/lib/queries/{overview,plan,tutorial-practice}.ts`
- **性能与视觉**：`dashboard/apps/web/next.config.ts`、`dashboard/apps/web/.next/diagnostics/route-bundle-stats.json`、`dashboard/apps/web/src/components/shenlun/workspace/split-workspace.tsx`、`dashboard/apps/web/src/components/shenlun/learn/{shenlun-guided-walkthrough,shenlun-guided-material-pane}.tsx`、`dashboard/apps/web/src/components/tutorial/blocks/{tuxing-visual-lab,visual-lab-block,ketui-circuit-lab}.tsx`、`dashboard/apps/web/src/components/tutorial/workbench/lazy-scratchpad.tsx`
- **数据安全与并发**：`dashboard/apps/collector/src/{payload-guards,watch,index,settings,syncIncremental,syncHistory}.ts`、`dashboard/apps/web/src/app/api/{learning,shenlun}/actions.ts`、`dashboard/apps/web/src/lib/{learning-db,sync-guard,manual-sync,sync-http,same-origin}.ts`、`dashboard/packages/db/src/{learning-db,learning-queries,learning-backup}.ts`
- **文档与部署**：`AGENTS.md`、`dashboard/README.md`、`dashboard/apps/web/{PRODUCT,DESIGN}.md`、`docs/{architecture,handover,metrics,backlog}.md`、`docs/adr/*`、`dashboard/deploy/linux/*`
