# DESIGN.md · Paper-and-Ink Risograph 设计系统

> **唯一视觉事实源（Single Source of Truth）**，对应实现位于 [globals.css](file:///Users/faust/Documents/考公必胜！/dashboard/apps/web/src/app/globals.css) 与 [layout.tsx](file:///Users/faust/Documents/考公必胜！/dashboard/apps/web/src/app/layout.tsx)。

---

## 1. 设计理念

- **美学基调**：**精致化 Paper-and-Ink Risograph（外稳内静 / Editorial Risograph）**。浅色模式以暖棉纸画布 + 奶油纸卡 + 深靛墨字为基底，辅以珊瑚红（Coral）、薄荷青绿（Mint）、黄油黄（Butter）三色专色油墨；深色模式为配套 **Midnight Risograph**（柔和象牙墨线 `46%` + 护眼暖灰介质纸 `#e3dccb`），保证双主题正文与交互控件均满足 WCAG AA（≥ 4.5:1）。
- **三层视觉克制原则**：
  - **外稳（结构大卡 / 主行动）**：使用 `.riso-card` / `.riso-card-active`（`2px solid var(--line-strong)` + 硬偏移阴影）确立页面骨架；
  - **内静（阅读正文 / 讲义积木）**：使用 `.riso-sheet`（`1.5px solid var(--line-sheet)` + 轻纸面底影），避免正文阅读区被粗黑框切碎；
  - **轻控（高频工具栏图标 / 次级筛选）**：使用 `.riso-tool`（细线无重影），悬停再给专色反馈；
  - 不用玻璃拟态（禁止 `backdrop-blur`、`bg-canvas/95` 等半透明叠加在正文内容上）；
  - 所有数字（分数、正确率、耗时、格数、序号）启用 `.num`（`tabular-nums` + `tnum`）；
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
| 模态遮罩层 | `--scrim` | `bg-scrim` | `rgb(25 22 48 / 45%)` | `rgb(11 9 23 / 72%)` |
| PDF/图片底纸 | `--media-paper` | `bg-media-paper` | `#faf4e8` | `#e3dccb`（配合 `brightness(0.92)` 护眼） |

### 2.2 Risograph 三色专色与语义强调

| 用途 | CSS 变量 | Light | Dark | 搭配规范 |
|---|---|---|---|---|
| 珊瑚专色 | `--riso-coral` | `#ff7b6b` | `#ff8676` | 高亮底色统一搭配 `text-riso-ink` |
| 薄荷专色 | `--riso-mint` | `#6fd3b8` | `#78dcc2` | 高亮底色统一搭配 `text-riso-ink` |
| 黄油专色 | `--riso-butter` | `#ffd66b` | `#ffe082` | 选中高亮、文本 `::selection` 底色 |
| 专色深墨字 | `--riso-ink` | `#1e1b3a` | `#151329` | 专色块内正文必须用 `--riso-ink` |
| 主强调（朱砂红） | `--accent` | `#bd3c2f` | `#ff9486` | 主 CTA、焦点环 `--focus`、批注默认笔色 |
| 主强调（按压态） | `--accent-strong` | `#982b20` | `#ffaba0` | hover / active 深一阶 |
| 次强调（松烟绿） | `--mark` | `#1a6654` | `#78dcc2` | 当前路径指示、方法要点高亮 |
| 今日聚焦纸面 | `--today-surface` | `#fff9e6` | `#252046` | 与 `.riso-card-active` 组合使用 |
| 正向 / 达标 | `--positive` | `#186650` | `#78dcc2` | 正确率达标、提升 |
| 负向 / 超限 | `--negative` | `#b83428` | `#ff9486` | 错题警告、申论超格红线 |
| 警告 / 复盘 | `--warning` | `#7a4f00` | `#ffe082` | 配速偏慢、待诊断提醒 |

### 2.3 禁止使用的硬编码模式

- 禁止业务组件直接写 `bg-black/*`、`bg-ink/35 dark:bg-black/65` 等临时遮罩色 —— 一律用 `bg-scrim`。
- 禁止 `backdrop-blur-*` 与半透明顶栏 `bg-canvas/95` —— 粘性顶栏统一使用实心 `bg-canvas` + `border-b-2 border-line-strong`。
- 禁止任意 Tailwind 阴影（如 `shadow-[6px_6px_0_...]`）—— 使用 `.riso-card`、`.riso-card-sm`、`.riso-card-active`、`.shadow-control`。

---

## 3. 阴影、圆角与 Risograph 组件原语

### 3.1 圆角与硬偏移阴影

| Token | 数值 / 定义 | 用途 |
|---|---|---|
| `--radius-card` / `--radius-panel` | `0.875rem`（14px） | 面板与标本卡 |
| `--radius-control` | `0.625rem`（10px） | 输入框、辅助标签、搜索高亮 `<mark>` |
| `--shadow-card` | `4px 4px 0 #1e1b3a`（暗 `#090716`） | 主容器与弹窗 `.riso-card` |
| `--shadow-card-sm` | `3px 3px 0 #1e1b3a`（暗 `#090716`） | 次级网格卡、预设卡、输入框 `.riso-card-sm` |
| `--shadow-card-hover` | `5px 5px 0 #ff7b6b`（暗 `#ff8676`） | 可交互纸卡悬停态 |
| `--shadow-control` | `2px 2px 0 #1e1b3a`（暗 `#090716`） | 按钮 / `.riso-pill` 胶囊控件 |

### 3.2 内置工具类（`globals.css` `@layer components`）

- `.riso-card`：`var(--surface)` + `2px solid var(--line-strong)` + `var(--radius-card)` + `var(--shadow-card)`
- `.riso-card-sm`：同上 + `var(--shadow-card-sm)`
- `.riso-card-active`：`var(--today-surface)` + `2px solid var(--line-strong)` + `6px 6px 0 var(--riso-coral)`
- `.riso-sheet`：`var(--surface)` + `1.5px solid var(--line-sheet)` + `var(--radius-card)` + `0 2px 0 var(--line)`（阅读区/内容积木统一表面）
- `.riso-tool`：`1.5px solid var(--line-sheet)` + `rounded-full` + `var(--surface)`（高频工具栏图标与次级按钮，去重影）
- `.riso-pill`：`border: 2px solid var(--line-strong)` + `rounded-full` + `var(--shadow-control)`（主 CTA 与强状态徽标）

---

## 4. 字体排版（全本地捆绑，零外部 CDN 请求）

所有字体均通过 `@fontsource/*` 在 `apps/web/src/app/layout.tsx` 本地捆绑引入，离线 / `127.0.0.1` 启动无需外网：

| 角色 | CSS 变量 | 捆绑包与字重 | 中文系统兜底 |
|---|---|---|---|
| Display / 主标题 | `--font-display` | `@fontsource/fraunces`（600, 700） | `Songti SC`, `STSong`, `Noto Serif CJK SC`, `Source Han Serif SC` |
| Sans / 正文 | `--font-sans` | `@fontsource/plus-jakarta-sans`（400, 500, 600, 700） | `PingFang SC`, `Hiragino Sans GB`, `Noto Sans CJK SC` |
| Mono / 数字代码 | `--font-mono` | `@fontsource/jetbrains-mono`（400, 500, 600, 700） | `ui-monospace`, `SFMono-Regular`, `Menlo` |

字号阶梯：`--text-2xs`（`0.6875rem`）、`--text-display`（`clamp(1.75rem, 2.8vw, 2.35rem)`）、`--text-hero`（`clamp(2.5rem, 4.8vw, 3.75rem)`），配合 `.eyebrow` 与 `.catalog-no` 用于栏目眉标和样本量元数据。

---

## 5. 无障碍与交互规范

1. **焦点环（`UI-01` 静态检查门禁）**：全站禁止 `outline-none`。统一通过 `:focus-visible` 规则输出 `outline: 2px solid var(--focus)` + `outline-offset: 2px`。
2. **WCAG 2.5.8 分层触控与沉浸顶栏**：独立按钮在粗指针下保持 ≥ 44px（或通过 `.tap-expand` 伪元素透明扩区保持视觉精致）；行内微角标（`data-inline-trigger`）与复选框本体（由外层 `<label>` 提供 44px 热区）绝不被撑爆；进入课节/申论作答/速算实战路由时，全站顶栏自动收起，合并为单一 52–56px 粘性工作台栏，并同步 `--sticky-chrome-h` 驱动 `scroll-padding-top`。
3. **减弱动画**：卡片位移与进度条过渡均附带 `motion-reduce:transition-none` / `motion-reduce:transform-none`。
4. **多考情预设呈现**：设置页预设选择器为 4 列响应网格（`sm:grid-cols-2 lg:grid-cols-4`），覆盖 **江苏 A / 浙江 A / 广东 / 国考**，选中卡使用 `.riso-card-sm` + `bg-riso-butter/35` + Risograph 胶囊徽标。
