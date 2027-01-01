# DESIGN.md · Paper-and-Ink Risograph 设计系统

> **唯一视觉事实源（Single Source of Truth）**，对应实现位于 [globals.css](src/app/globals.css) 与 [layout.tsx](src/app/layout.tsx)。

---

## 1. 设计理念

- **美学基调**：**精致化 Paper-and-Ink Risograph（外稳内静 / Editorial Risograph）**。浅色模式以暖棉纸画布 + 奶油纸卡 + 深靛墨字为基底，辅以珊瑚红（Coral）、薄荷青绿（Mint）、黄油黄（Butter）三色专色油墨；深色模式为配套 **Midnight Risograph**（柔和象牙墨线 `46%` + 护眼暖灰介质纸 `#cac3b5`），保证双主题正文与交互控件均满足 WCAG AA（≥ 4.5:1）。
- **四层视觉克制原则（一屏至多一处视觉焦点）**：
  - **焦卡（主行动 / 今日焦点）**：仅在核心焦卡使用 `.riso-card-active`（`2px solid var(--line-strong)` + `5px 5px 0 var(--riso-coral)`），形成全屏唯一主焦点；
  - **常规内容卡（结构卡片）**：`.riso-card` / `.riso-card-sm` 收敛为轻盈的 `1.5px solid var(--line-sheet)` + 克制纸面微投影（`--shadow-card` / `--shadow-card-sm`），告别全屏厚黑框与重硬影；
  - **内静（阅读正文 / 讲义积木）**：使用 `.riso-sheet`（`1.5px solid var(--line-sheet)` + 轻纸面底影），避免正文阅读区被粗黑框切碎；
  - **轻控（高频工具栏图标 / 次级筛选）**：使用 `.riso-tool`（细线无重影），悬停再给专色反馈；
  - **浮层景深与粘性顶栏边界**：模态弹窗与手机侧边抽屉遮罩允许使用专用语义类 `.overlay-scrim`（`var(--scrim)` + 轻度 `backdrop-filter: blur(3px)`）搭配 `shadow-overlay` 浮层投影；**粘性顶栏与正文严禁使用 `backdrop-blur-*` 或半透明 `bg-canvas/95`**，始终保持实心 `bg-canvas`；
  - **暗色图片融底安全底线**：**严禁对图推或扫描件使用 CSS `invert`**（黑白块题翻转会破坏逻辑语义）。Dark 模式 `--media-paper` 降亮为护眼柔和暖灰 `#cac3b5`，且在 `figure.tsx` / `zoomable-image.tsx` 中仅对兼容白底位图（`.png`/`.jpg`/`.jpeg`/`.webp`，绝不对 `.svg` 或透明矢量图误加）启用 `.media-bitmap-blend`（`mix-blend-mode: multiply`），彻底消除 Light/Dark 双重白贴纸补丁；3D 教具自绘 2D 展开图 SVG 直接跟随主题 `bg-surface-2` + `text-ink` 与调色板变量；
  - **数字与 KPI 字体**：所有 `.num` 与 KPI 统计数字统一使用干净现代的 `var(--font-sans)` + `tabular-nums`（`tnum`），禁用带斜杠零 `Ø` 的 `JetBrains Mono`（`<code>` / `<pre>` / `<kbd>` 代码片段仍用 `--font-mono`）；
  - 默认笔迹强调墨色使用 `#bd3c2f`（深色模式渲染自动映射至高对比亮朱砂 `#ff9486`）。

---

## 2. 色彩系统（CSS Custom Properties + `@theme`）

> 所有令牌均在 `:root`（浅色）与 `.dark`（深色）中定义，并通过 Tailwind v4 普通 `@theme` 映射为 `--color-*` 工具类。

### 2.1 画布、表面与文字

| 用途 | CSS 变量 | Tailwind 类 | Light | Dark |
|---|---|---|---|---|
| 纸张画布 | `--canvas` | `bg-canvas` | `#faf4e8` | `#151329` |
| 主卡片纸面 | `--surface` | `bg-surface` | `#fffdf7` | `#1e1b3a` |
| 次级纸面 / 表头 | `--surface-2` | `bg-surface-2` | `#f4ecdc` | `#28244a` |
| 槽位 / 分隔区底 | `--surface-3` | `bg-surface-3` | `#e8dec8` | `#35305e` |
| 侧栏底色 | `--shell` | `bg-shell` | `#f6efe0` | `#100e20` |
| 细分割线 | `--line` | `border-line` | `rgb(30 27 58 / 18%)` | `rgb(250 244 232 / 16%)` |
| 阅读纸卡墨线 | `--line-sheet` | `border-line-sheet` | `rgb(30 27 58 / 32%)` | `rgb(250 244 232 / 26%)` |
| 强轮廓墨线 | `--line-strong` | `border-line-strong` | `#1e1b3a` | `rgb(250 244 232 / 46%)` |
| 主墨字 | `--ink` | `text-ink` | `#1e1b3a` | `#faf4e8` |
| 次级说明字 | `--muted` | `text-muted` | `#474368` | `#cdc6e0` |
| 元数据 / 辅助字 | `--subtle` | `text-subtle` | `#595578` | `#b1a9ca` |
| 模态遮罩层 | `--scrim` | `bg-scrim` / `.overlay-scrim` | `rgb(25 22 48 / 45%)` | `rgb(11 9 23 / 72%)` |
| 白底位图底纸 | `--media-paper` | `bg-media-paper` | `#faf4e8` | `#cac3b5`（位图配 `.media-bitmap-blend` 正片叠底，严禁 `invert`） |

### 2.2 Risograph 三色专色与语义强调

| 用途 | CSS 变量 | Light | Dark | 搭配规范 |
|---|---|---|---|---|
| 珊瑚专色 | `--riso-coral` | `#ff7b6b` | `#ff8676` | 高亮底色统一搭配 `text-riso-ink` |
| 薄荷专色 | `--riso-mint` | `#6fd3b8` | `#78dcc2` | 高亮底色统一搭配 `text-riso-ink` |
| 黄油专色 | `--riso-butter` | `#ffd66b` | `#ffe082` | Light 选中高亮与 `::selection`；Dark 侧栏/大面积选中态改用琥珀微光描边与淡底（`dark:bg-riso-butter/14 dark:border-riso-butter/60 dark:text-riso-butter`） |
| 专色深墨字 | `--riso-ink` | `#1e1b3a` | `#151329` | 专色块内正文必须用 `--riso-ink` |
| 主强调（朱砂红） | `--accent` | `#bd3c2f` | `#ff9486` | 主 CTA、焦点环 `--focus`、批注默认笔色 |
| 主强调（按压态） | `--accent-strong` | `#982b20` | `#ffaba0` | hover / active 深一阶 |
| 次强调（松烟绿） | `--mark` | `#1a6654` | `#78dcc2` | 当前路径指示、方法要点高亮 |
| 今日聚焦纸面 | `--today-surface` | `#fff9e6` | `#252046` | 与 `.riso-card-active` 组合使用 |
| 正向 / 达标 | `--positive` | `#186650` | `#78dcc2` | 正确率达标、提升 |
| 负向 / 超限 | `--negative` | `#b83428` | `#ff9486` | 错题警告、申论超格红线 |
| 警告 / 复盘 | `--warning` | `#7a4f00` | `#ffe082` | 配速偏慢、待诊断提醒 |

### 2.3 禁止使用的硬编码模式

- 禁止业务组件直接写 `bg-black/*`、`bg-ink/35 dark:bg-black/65` 等临时遮罩色 —— 一律用 `bg-scrim` 或模态专用 `.overlay-scrim`。
- 禁止在组件源码中使用 `backdrop-blur-*` 工具类或半透明粘性顶栏 `bg-canvas/95` —— 轻度背景模糊仅允许通过 `globals.css` 中的 `.overlay-scrim` 用于全屏模态/抽屉遮罩，粘性顶栏统一使用实心 `bg-canvas`。
- 禁止任意 Tailwind 阴影（如 `shadow-[6px_6px_0_...]`）—— 使用 `.riso-card`、`.riso-card-sm`、`.riso-card-active`、`shadow-control`、`shadow-overlay`。
- 禁止对图推或媒体图片使用 CSS `invert` —— 白底位图统一使用 `bg-media-paper` + `.media-bitmap-blend`。

---

## 3. 阴影、圆角与 Risograph 组件原语

### 3.1 圆角与层级投影

| Token | 数值 / 定义 | 用途 |
|---|---|---|
| `--radius-card` / `--radius-panel` | `0.875rem`（14px） | 面板与常规内容卡 |
| `--radius-control` | `0.625rem`（10px） | 输入框、辅助标签、搜索高亮 `<mark>` |
| `--shadow-card` | `0 2px 0 rgb(30 27 58 / 12%), 0 8px 20px -14px rgb(30 27 58 / 22%)`（暗深靛柔和底影） | 常规内容卡 `.riso-card` |
| `--shadow-card-sm` | `0 1.5px 0 rgb(30 27 58 / 11%), 0 4px 12px -8px rgb(30 27 58 / 18%)` | 次级网格卡、预设卡 `.riso-card-sm` |
| `--shadow-card-hover` | `3px 3px 0 #ff7b6b`（暗 `#ff8676`） | 可交互纸卡悬停态 |
| `--shadow-control` | `2px 2px 0 #1e1b3a`（暗 `#090716`） | 按钮 / `.riso-pill` 胶囊控件 |
| `--shadow-overlay` | `0 20px 50px -12px rgb(30 27 58 / 32%)` + `1px` 细描边（暗加重景深） | `⌘K` 搜索弹窗、手机侧边抽屉等浮层 `shadow-overlay` |

### 3.2 内置工具类（`globals.css` `@layer components`）

- `.riso-card`：`var(--surface)` + `1.5px solid var(--line-sheet)` + `var(--radius-card)` + `var(--shadow-card)`
- `.riso-card-sm`：同上 + `var(--shadow-card-sm)`
- `.riso-card-active`：`var(--today-surface)` + `2px solid var(--line-strong)` + `5px 5px 0 var(--riso-coral)`（全屏唯一主焦卡）
- `.riso-sheet`：`var(--surface)` + `1.5px solid var(--line-sheet)` + `var(--radius-card)` + `0 2px 0 var(--line)`（阅读区/内容积木统一表面）
- `.riso-tool`：`1.5px solid var(--line-sheet)` + `rounded-full` + `var(--surface)`（高频工具栏图标与次级按钮，去重影）
- `.riso-pill`：`border: 2px solid var(--line-strong)` + `rounded-full` + `var(--shadow-control)`（主 CTA 与强状态徽标；Dark 禁用态自动去脏粉收敛为深靛清晰态）
- `.overlay-scrim`：`background-color: var(--scrim)` + `backdrop-filter: blur(3px)`（仅限模态弹窗与手机侧边抽屉全屏遮罩）
- `.media-bitmap-blend`：`mix-blend-mode: multiply`（仅用于 `.bg-media-paper` 内的白底 `.png`/`.jpg`/`.jpeg`/`.webp` 位图，严禁用于 `.svg`）

---

## 4. 字体排版（全本地捆绑，零外部 CDN 请求）

所有字体均通过 `@fontsource/*` 在 `apps/web/src/app/layout.tsx` 本地捆绑引入，离线 / `127.0.0.1` 启动无需外网：

| 角色 | CSS 变量 | 捆绑包与字重 | 中文系统兜底 |
|---|---|---|---|
| Display / 主标题 | `--font-display` | `@fontsource/fraunces`（600, 700） | `Songti SC`, `STSong`, `Noto Serif CJK SC`, `Source Han Serif SC` |
| Sans / 正文与 KPI 数字 | `--font-sans` | `@fontsource/plus-jakarta-sans`（400, 500, 600, 700） | `PingFang SC`, `Hiragino Sans GB`, `Noto Sans CJK SC` |
| Mono / 代码与眉标 | `--font-mono` | `@fontsource/jetbrains-mono`（400, 500, 600, 700） | `ui-monospace`, `SFMono-Regular`, `Menlo` |

字号阶梯：`--text-2xs`（`0.6875rem`）、`--text-display`（`clamp(1.75rem, 2.8vw, 2.35rem)`）、`--text-hero`（`clamp(2.5rem, 4.8vw, 3.75rem)`）；`.num` 与 `.catalog-no` 统一走 `--font-sans` + `tabular-nums`（消除斜杠零 `Ø`），`.eyebrow` 与 `<code>`/`<kbd>` 保留 `--font-mono`。

---

## 5. 无障碍与交互规范

1. **焦点环（`UI-01` 静态检查门禁）**：全站禁止 `outline-none`。统一通过 `:focus-visible` 规则输出 `outline: 2px solid var(--focus)` + `outline-offset: 2px`。
2. **WCAG 2.5.8 分层触控与沉浸顶栏**：独立按钮在粗指针下保持 ≥ 44px（或通过 `.tap-expand` 伪元素透明扩区保持视觉精致）；行内微角标（`data-inline-trigger`）与复选框本体（由外层 `<label>` 提供 44px 热区）绝不被撑爆；进入课节/申论作答/速算实战路由时，全站顶栏自动收起，合并为单一 52–56px 粘性工作台栏，并同步 `--sticky-chrome-h` 驱动 `scroll-padding-top`。
3. **减弱动画**：卡片位移与进度条过渡均附带 `motion-reduce:transition-none` / `motion-reduce:transform-none`。
4. **多考情预设呈现**：设置页预设选择器为 4 列响应网格（`sm:grid-cols-2 lg:grid-cols-4`），覆盖 **江苏 A / 浙江 A / 广东 / 国考**，选中卡使用 `.riso-card-sm` + `bg-riso-butter/35` + Risograph 胶囊徽标。
