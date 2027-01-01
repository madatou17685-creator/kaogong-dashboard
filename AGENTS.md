# kaogong-dashboard · 项目守则（Antigravity 常驻规则）

> 仓库根：本仓库根目录（相对路径 `.`） · 代码根：`dashboard/`（所有 `npm run` 命令在 `dashboard/` 下执行）。
> 本文仅列硬约束与索引，不重复全文；细节以引用的事实源文档为准。

## 1. 工程地图

- **npm workspaces**（`dashboard/package.json`）：`dashboard/packages/{fenbi,db,tutorial,suansuan,qbank}`、`dashboard/apps/{collector,web}`。
- **栈与边界**：Node.js `>= 24`（内置 `node:sqlite`、`--experimental-strip-types`、`node --test`）、Next.js `16`（Turbopack、`cacheComponents`）、React `19`（ESLint 含 React 19 Compiler 检查）、Tailwind v4（`next-themes` class 深色策略）。仅监听本机 loopback（`127.0.0.1:3107` 开发 / `127.0.0.1:3108` 生产），写接口与 Server Actions 强制同源 `Host`/`Origin` 校验。
- **事实源索引**：[README.md](dashboard/README.md) · [PRODUCT.md](dashboard/apps/web/PRODUCT.md) · [DESIGN.md](dashboard/apps/web/DESIGN.md) · [ink-engine.md](dashboard/docs/ink-engine.md) · [backlog.md](docs/backlog.md)。
- **保护文件**：`dashboard/apps/web/AGENTS.md` 由 Next.js 自动生成维护，**严禁删除或改动**。

## 2. 数据与安全边界

- **`dashboard/data/fenbi.db`**（`DB_PATH` 覆盖，可选）：仅 `dashboard/apps/collector` 可写；`dashboard/apps/web` 以 `readonly: true` 只读打开。无 `fenbi.db` 的冷启动态必须保持 `/overview`、`/settings`、`/api/health` 与 4 大本机工坊 100% 开箱即用。
- **`dashboard/data/learning.db`**（Schema **v12**，`dashboard/packages/db/src/learning-schema.ts`，`KG_LEARNING_DB_PATH` 覆盖）：经同源 API（`/api/learning`、`/api/shenlun`、`/api/qbank`）读写，承载冷启动用户考情/考期配置（`user_exam_prefs`，老用户缺省时自动继承 `fenbi.db` 既有配置）与全库学习进度；全库 JSON 备份与恢复入口统一位于 `/settings#backup`。
- **测试与审查隔离**：强制使用 `KG_LEARNING_DB_PATH` 指向临时沙盒库，或运行 `npm run verify -- --mode=frozen`；**严禁污染真实 `dashboard/data/*.db`**。
- **保密与离线**：严禁读取、打印或提交 `dashboard/.secrets/cookie.txt` 与 `dashboard/.env`；**零外部 CDN 请求**（字体用本地 `@fontsource/*`，教程图走本地静态路径）。

## 3. 视觉、交互与包体积红线

规范详见 `dashboard/apps/web/DESIGN.md`、`dashboard/scripts/checks/ui.ts`、`dashboard/scripts/check-tutorial-visual-tokens.ts`：

- **Paper-and-Ink Risograph**：焦卡（`.riso-card-active`，一屏至多一处焦点）、常规轻卡（`.riso-card` / `.riso-card-sm`，`1.5px solid var(--line-sheet)` + 克制微投影）、内静（`.riso-sheet`）、轻控（`.riso-tool` / `.riso-pill`）+ Light / Midnight Dark 双主题 CSS 变量（`dashboard/apps/web/src/app/globals.css`）。
- **暗色媒体与选中态规范**：Dark 模式 `--media-paper` 使用护眼柔和暖灰（`#cac3b5`）；仅对白底位图（`.png`/`.jpg`/`.jpeg`/`.webp`，绝不对 `.svg` 误加）启用 `.media-bitmap-blend`（`mix-blend-multiply`），**严禁对图推或扫描件使用 CSS `invert`**；3D 教具自绘 2D SVG 直接跟随主题 `bg-surface-2` + `text-ink`。Dark 侧栏/大面积选中态采用琥珀微光描边与淡底（`dark:bg-riso-butter/14 dark:border-riso-butter/60 dark:text-riso-butter`）。
- **禁止项**：禁在组件源码写 `backdrop-blur-*` 与半透明粘性顶栏（如 `bg-canvas/95`；轻度模糊仅允许经 `globals.css` 语义类 `.overlay-scrim` 用于全屏模态/抽屉遮罩）；禁硬编码遮罩色（统一 `bg-scrim` / `.overlay-scrim`）；禁任意 `shadow-[...]` 与 `shadow-lg`（浮层投影用 `shadow-overlay`）；教程/题库组件禁 `bg-[#...]` / 裸 `bg-white` / `rounded-xl` / `rounded-[8px]`；数字与 KPI 统一 `.num`（`font-sans tabular-nums`，禁用斜杠零 `Ø` 的等宽字体）。
- **UI 门禁**：
  - `UI-01`：`dashboard/apps/web/src` 中 `outline-none` 出现次数必须为 `0`。
  - `UI-02`：`globals.css` 禁 `0.01ms` 全局动画压制。
  - `UI-05`：`/tutorials/[tutorialKey]/[pageId]` 与 `/shenlun/learn/[slug]` 首屏未压缩 JS `≤ 900KB`，`/qbank`、`/qbank/[bankKey]/set/[setNo]`、`/qbank/[bankKey]/drill` 首屏未压缩 JS `≤ 750KB`；所有重型 3D/数学/动效教具强制经 `dashboard/apps/web/src/components/tutorial/blocks/visual-lab-block.tsx` 以 `next/dynamic({ ssr: false })` 懒加载。
  - `UI-06`：`behavior: "smooth"` 仅限 `dashboard/apps/web/src/lib/motion.ts`；所有新增动效必须尊重 `prefersReducedMotion()`。
  - `UI-09`：`backdrop-blur` 仅限模态 `.overlay-scrim`，粘性顶栏保持实底 `bg-canvas`，且媒体层 0 `invert`。
- **笔迹内核**：手写批注与速算草稿统一沿用原生 `ink-engine`（`dashboard/docs/ink-engine.md`、`dashboard/apps/web/src/lib/annotation/ink.ts`），禁止用第三方画布库替换。

## 4. 教研与盲测不变量

- 学方法（`worked-example`、沙盒预设、微练、附表示范）与计分盲测池**严禁原题或答案剧透**。
- 严禁当场查看答案后重做绕过首答成绩触发虚假 `已过关`（`mastered`）。
- 无标签刷题模式（题型秒判 / 专项小测 / 薄弱诊断 / 到期复习）提交前不得泄露课节名、考点标签或 `img alt` / `aria-label` 关键词。
- 统一复习流（`/tutorials/practice?mode=due` 与 `/errors` 跨模块复盘）合并已作答 `qbank:*` 到期/错题时，**必须严格过滤 `status = 'in_progress'` 模考会话中尚未交卷的套题题目**，严禁提前剧透。
- 范围外想法写入 `docs/backlog.md`，不顺手做。

## 5. 标准验收与项目技能

在 `dashboard/` 下运行（实时分组与总条数以 `npm run verify -- --help` 为准）：

```bash
npm run lint                                    # ESLint + React 19 Compiler
npm run typecheck                               # 全量 TypeScript 检查
npm test                                        # node --test 单测
npm run build                                   # Next.js 16 生产构建
npm run verify -- --only=UI,QB                  # 或 --mode=frozen / --only=FRZ,INV,COL,M5,UI,QB,SL2,WB,PR,IR,SS
npm run qbank:verify                            # 独立题库（/qbank）结构、定位与资产门禁
npm run check:visual-tokens                     # 教程视觉令牌门禁
npm run check:tutorial-responsive               # 390/768/1440 横向溢出检查（含 --qbank 预设）
npm run a11y:touch                              # 粗指针触控目标检查（含 /qbank* 路由）
```

按需激活的项目技能（`.agents/skills/`）：
- `spatial-3d-lab`：图形推理第 6 讲（6.1 / 6.4 / 6.5 / 6.6）R3F v9 + drei + `three-bvh-csg` 空间 3D 教具。
- `interactive-math-motion-lab`：Mafs + GSAP/Motion + React Flow + Rough.js 2D 数学坐标、矢量步进动画与逻辑树教具。
- `blind-learner-audit`：两阶段盲体验审查（沙盒隔离 + SHA-256 基线 + 先写日志后揭晓 + 源码量化定位）。
