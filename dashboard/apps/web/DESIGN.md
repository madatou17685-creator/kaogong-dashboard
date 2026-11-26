---
name: 岸标
description: 备考台账与学习工作台：报告口径与单场口径分列的本机学习仪表盘
colors:
  canvas-light: "#FAF9F5"
  surface-light: "#FFFFFF"
  surface-2-light: "#F0EFEA"
  surface-3-light: "#E6E4DC"
  shell-light: "#F4F3EE"
  ink-light: "#141413"
  muted-light: "#5E5D59"
  subtle-light: "#5F5E58"
  accent-light: "#B54825"
  accent-strong-light: "#99391B"
  accent-ink-light: "#FFFFFF"
  mark-light: "#2A5C73"
  mark-strong-light: "#1F485B"
  mark-ink-light: "#FFFFFF"
  today-surface-light: "#F4F3EE"
  today-ink-light: "#141413"
  today-muted-light: "#5E5D59"
  positive-light: "#2D6A4F"
  negative-light: "#B54332"
  warning-light: "#9A6324"
  line-light: "rgb(20 20 19 / 9%)"
  line-strong-light: "rgb(20 20 19 / 17%)"
  focus-light: "#B54825"
  canvas-dark: "#1B1A18"
  surface-dark: "#23221F"
  surface-2-dark: "#2B2A26"
  surface-3-dark: "#36342F"
  shell-dark: "#161513"
  ink-dark: "#F2F0E8"
  muted-dark: "#B5B2A8"
  subtle-dark: "#9D9A90"
  accent-dark: "#DF8867"
  accent-strong-dark: "#EA9F82"
  accent-ink-dark: "#1A120E"
  mark-dark: "#7CB2CC"
  mark-strong-dark: "#9BC7DC"
  mark-ink-dark: "#0F1920"
  today-surface-dark: "#262420"
  today-ink-dark: "#F2F0E8"
  today-muted-dark: "#B5B2A8"
  positive-dark: "#74B996"
  negative-dark: "#E08272"
  warning-dark: "#DFAD60"
  line-dark: "rgb(242 240 232 / 10%)"
  line-strong-dark: "rgb(242 240 232 / 18%)"
  focus-dark: "#DF8867"
typography:
  display:
    fontFamily: "Songti SC, STSong, Noto Serif CJK SC, Source Han Serif SC, Iowan Old Style, Georgia, serif"
    fontSize: "clamp(1.875rem, 3.2vw, 2.75rem)"
    fontWeight: 400
    lineHeight: 1.08
    letterSpacing: "-0.025em"
  hero:
    fontFamily: "Songti SC, STSong, Noto Serif CJK SC, Source Han Serif SC, Iowan Old Style, Georgia, serif"
    fontSize: "clamp(2.75rem, 5.5vw, 4.25rem)"
    fontWeight: 400
    lineHeight: 0.98
    letterSpacing: "-0.045em"
  display-card:
    fontFamily: "Songti SC, STSong, Noto Serif CJK SC, Source Han Serif SC, Iowan Old Style, Georgia, serif"
    fontSize: "1.75rem"
    fontWeight: 400
    lineHeight: 1.15
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Avenir Next, -apple-system, BlinkMacSystemFont, Segoe UI, PingFang SC, Hiragino Sans GB, Microsoft YaHei, Noto Sans CJK SC, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.4
  body:
    fontFamily: "Avenir Next, -apple-system, BlinkMacSystemFont, Segoe UI, PingFang SC, Hiragino Sans GB, Microsoft YaHei, Noto Sans CJK SC, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.6
  caption:
    fontFamily: "Avenir Next, -apple-system, BlinkMacSystemFont, Segoe UI, PingFang SC, Hiragino Sans GB, Microsoft YaHei, Noto Sans CJK SC, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.5
  reading:
    fontFamily: "Avenir Next, -apple-system, BlinkMacSystemFont, Segoe UI, PingFang SC, Hiragino Sans GB, Microsoft YaHei, Noto Sans CJK SC, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.85
  reading-sm:
    fontFamily: "Avenir Next, -apple-system, BlinkMacSystemFont, Segoe UI, PingFang SC, Hiragino Sans GB, Microsoft YaHei, Noto Sans CJK SC, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.7
  metric:
    fontFamily: "Avenir Next, -apple-system, BlinkMacSystemFont, Segoe UI, PingFang SC, Hiragino Sans GB, Microsoft YaHei, Noto Sans CJK SC, sans-serif"
    fontSize: "2.5rem"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.03em"
  label:
    fontFamily: "SF Mono, ui-monospace, Menlo, monospace"
    fontSize: "0.6875rem"
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: "0.12em"
rounded:
  card: "12px"
  control: "8px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.accent-dark}"
    textColor: "{colors.accent-ink-dark}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "40px"
  button-mark:
    backgroundColor: "{colors.mark-dark}"
    textColor: "{colors.mark-ink-dark}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "40px"
  button-secondary:
    backgroundColor: "{colors.surface-dark}"
    textColor: "{colors.ink-dark}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "40px"
  card:
    backgroundColor: "{colors.surface-dark}"
    rounded: "{rounded.card}"
    padding: "20px"
  today-card:
    backgroundColor: "{colors.today-surface-dark}"
    textColor: "{colors.today-ink-dark}"
    rounded: "{rounded.card}"
    padding: "20px"
  reader-toolbar:
    backgroundColor: "{colors.surface-dark}"
    textColor: "{colors.ink-dark}"
    rounded: "{rounded.card}"
    padding: "8px"
---

# Design System: 岸标

> **实现对齐说明（2026-11）：** 当前线上界面以 [`apps/web/src/app/globals.css`](src/app/globals.css) 为唯一视觉令牌真源，在暖白画布与双主色基础上采用 **Paper-and-Ink Risograph** 实体纸感规范：标准 1px/2px 实线边框（`border-2 border-line-strong`）、硬边胶印偏移投影（`shadow-card` / `shadow-card-sm`，无柔边渐变阴影与玻璃拟态）、以及 `--riso-butter` / `--riso-coral` / `--riso-cobalt` / `--riso-mint` 等高明度低刺眼点缀色。下文部分早期章节（如 Manila 配色与 2px 直角卡片旧述）仅作设计演进背景参考。

## Overview

**Creative North Star: "暖白讲义与索引台账 / Warm Alabaster Reading Room"**

这套界面不是通用 SaaS 仪表盘，而是一份可检索的个人备考讲义档案：两个口径是指标卡，续学是索引卡，复习是归还记录，今天要做的事有清晰的主行动聚焦。浅色是温润暖白画布（`#FAF9F5` 画布、`#FFFFFF` 卡片、`#F4F3EE` 侧栏），深色是暖炭黑阅览室（`#1B1A18` 画布、`#23221F` 卡片、`#161513` 侧栏）。

视觉权威来自结构而不是装饰：宋体只承担章节与页眉层级，正文始终是系统无衬线；SF Mono 只做索书号、样本量 n 与时间戳；主强调使用克制的深暖陶土橙（`--accent`，浅色 `#B54825` / 深色 `#DF8867`）负责主行动与链接，次强调使用石板青蓝（`--mark`，浅色 `#2A5C73` / 深色 `#7CB2CC`）负责当前选中、当前路径与高亮区分（确保双色永不撞色且全线对比度 `>= 4.5:1`）。卡片为 `12px`（`rounded-card`），控件为 `8px`（`rounded-control`），分隔线为 1px 暖石细线；没有渐变、重阴影、玻璃拟态或发光。

**Key Characteristics:**

- 深色是夜间阅览室，浅色是同一世界的日间讲义；不是反相皮肤。
- 一个 primary：accent 负责链接与主数据系列；mark 只负责今天 / 选中 / 当前路径。
- 宋体标题、系统无衬线正文、等宽目录编号与 n。
- 2px 卡片、6px 控件、1px 装订线；无渐变、无重阴影、无玻璃拟态。
- 11px 是辅助信息下限；粗指针 ≥44×44px。

**The One Mark Rule.** 黄铜只出现在“今天 / 选中 / 当前路径”；不要给每个链接、边框、徽章和图标都上黄铜。它的稀缺性就是重点。

**The Two Ledgers Rule.** 报告口径与单场口径是两本账，永不混算；视觉上也不允许合并成同一个记分牌。

**The Reader Is A Handout Rule.** 阅读器正文保持系统无衬线，只有章节标题、页面标题和内容块标题使用宋体；阅读器的目录、工具栏和底栏是讲义索引，不是第二个仪表盘。

## Colors

深色是墨绿阅览室，浅色是马尼拉纸讲义；两者共用同一套语义角色，切换只换值。

### Primary

- **Catalogue Blue（深色 #8FB6C6 / 浅色 #1D4E63）**: 普通链接、主数据系列、普通主按钮。它承担“可读性”，不承担“今天”。
- **Catalogue Blue Strong（深色 #B3D1DD / 浅色 #163D4E）**: hover 与强调数据点。

### Secondary

- **Reading Lamp Brass（深色 #D6B25E / 浅色 #7A5A16）**: 只用于今天条目、选中态、当前路径、当前页/当前小节、阅读进度。它是阅读灯，不是装饰色。

### Tertiary

- **Today Surface（深色 #0B100D / 浅色 #1D4E63）**: 今日条目的深色底；深色下比 canvas 更深，浅色下是唯一的深色块。
- **Today Ink / Muted（深色 #EDE7D8 / #B7B0A0；浅色 #FBF7ED / #D6E2E6）**: 今日条目的标题与说明。

### Neutral

- **Ink（深色 #EDE7D8 / 浅色 #1C1A16）**: 主文字、标题、关键数字。
- **Muted（深色 #B7B0A0 / 浅色 #5E594E）**: 正文说明、次要标签。
- **Subtle（深色 #9A9384 / 浅色 #665F52）**: 元数据、脚注、路径；保持 4.5:1。
- **Canvas（深色 #101612 / 浅色 #F1EBDD）**: 页面底色。
- **Surface（深色 #18201A / 浅色 #FBF7ED）**: 卡片、面板、阅读器纸面。
- **Surface 2 / 3（深色 #202A22 / #2A352C；浅色 #E9E1D1 / #DED3BE）**: 内嵌区块、轨道、分段控件。
- **Shell（深色 #0B100D / 浅色 #E9E1D1）**: 侧栏与移动抽屉。
- **Line（深色骨白 12% / 浅色墨 14%；Strong 22% / 24%）**: 发丝分隔线；阅读器题卡与工具栏边界用 strong。
- **Focus（深色 #D6B25E / 浅色 #1D4E63）**: 全站 `:focus-visible` 的 2px 外轮廓。

### Semantic

- **Positive（深色 #7FC8A2 / 浅色 #2C6B4F）**: 正确、已读、达标。
- **Negative（深色 #E3917F / 浅色 #A33B2B）**: 缺口、错误、负向变化。
- **Warning（深色 #E0B45C / 浅色 #7A5312）**: 样本不足、待复习、书签、回退。

**The Paper Is Warm Rule.** 浅色主题使用马尼拉纸底（#F1EBDD），卡片才是更亮的纸（#FBF7ED）；不使用纯白页面。

**The Two Accents Rule.** accent 是链接与数据；mark 是今天与当前。二者不能互换，也不能同时铺满一屏。

## Typography

**Display Font:** Songti SC（回退 STSong / Noto Serif CJK SC / Georgia）
**Body Font:** Avenir Next（回退 -apple-system / PingFang SC / Noto Sans CJK SC）
**Label/Mono Font:** SF Mono（回退 ui-monospace / Menlo）

**Character:** 宋体是讲义封面与章节标题，系统无衬线承担正文、表格和控件，等宽只用于索书号、样本量、路径与时间。层级靠字号、间距和留白，不靠把每个标题加粗。

### Hierarchy

- **Display**（400，clamp 30–44px，1.08）：页面标题；每页只有一个，使用宋体。
- **Display Card**（400，28px，1.15）：索引卡/今日卡标题；宋体，比页面标题低一级。
- **Hero**（400，clamp 44–68px，0.98）：总览的两个指标分数；只用于真正的头条数字。
- **Title**（600，16px，1.4）：区块标题、卡片标题；正文 UI 使用无衬线。阅读器章节标题例外，使用宋体。
- **Body**（400，14px，1.6）：正文与列表；最大行宽约 72ch。
- **Caption**（400，12px，1.5）：紧凑说明、表格辅助信息。
- **Reading**（400，15px，1.85）：教程阅读器正文；13px / 13.5px 用于阅读器内的次级信息。**阅读器正文永远是无衬线。**
- **Metric**（600，40px，1，tabular-nums）：指标卡主数字、KPI。
- **Label / Catalogue**（400，11px，1.4，字距 0.12em）：索书号、n、路径、时间戳；使用 SF Mono。
- **Reading Headings**（宋体，16–24px，1.3）：页面标题、section heading、prose/table/callout 的块标题；不把正文改成宋体。

**The Serif Is Structural Rule.** 宋体只标记“这是一份讲义的哪一页/哪一节”；正文、表格、按钮、状态和阅读器段落保持系统无衬线。

## Layout

- 内容最大宽度 **1360px**；桌面主区左右留白 40px；侧栏 236px（收起 64px）。侧栏分组之间 1px 装订线；桌面行高 40px，粗指针 ≥44px；收起/展开控件在侧栏底部 colophon，不在顶栏。
- 总览：12 列评分行 = 报告卡 4 + 折算卡 4 + 今日条目 4；折算构成在评分行下方全宽展开，不拉伸评分卡。手机先今日条目，再双分。
- 教程：续学索引卡 + 4 个模块分组；`sm:grid-cols-2`，单课与奇数分组最后一张跨两列并在内部两栏排布。
- 申论：一级导航固定 6 页（首页 / 方法 / 题库 / 整卷 / 大作文 / 复盘），窄屏 3×2；首页 = 页头省份切换 → 今日两件事 → 真实进度 → 学习路径 → 考情卡（浙江）→ 方法论（下方接「小题方法工作台 x/6」入口）→ 题型目录（一个面板四格）→ 大作文 → 当前整卷 → 复盘入口 → 本机数据与来源。复盘页单独承载待改进 / 待自评 / 错题本 / 计划；大作文四页共用二级标签（方法训练 / 提纲 / 模板 / 句库）；工作台是方法页下的练习工具，不占一级标签。
- 阅读器：≥1536 目录 260px / 正文 max 860px / 页内导航 180px；1280–1535 目录 260px + 正文；1024–1279 目录 220px + 正文；<1024 单栏 + 移动底栏。260px 让 16 字级 CJK 标题在目录里保持单行；正文行宽不随宽屏无限拉长。
- 间距采用 4px 基数：区块 24–32px，卡片内 20px，列表行 12–16px。
- 移动端：侧栏收进抽屉；页面标题 30px；主操作可全宽；不横向溢出。

## Elevation & Depth

**扁平 + 色调分层。** 全站不使用投影、渐变、玻璃拟态或发光。层级通过 canvas → shell → surface → surface-2 → surface-3 的明度差和 1px 发丝线表达；阅读器工具栏、移动底栏和更多面板都用实色背景 + 1px 边框，不使用 `backdrop-blur`。

**The Flat-By-Default Rule.** 表面在静止状态是平的；焦点用 2px `--focus` 外轮廓表达，不用阴影或发光。

## Shapes

- 卡片 2px（`rounded-card`），按钮/输入框 6px（`rounded-control`），徽章 2px，胶囊 999px。
- 边框统一 1px；左侧装订线 1px accent；今日/索引卡左侧标记 1px mark，不用 2px 粗色条。
- 进度条 4px 高，轨道 surface-3，填充 accent 或 mark；阅读器顶部滚动进度 2px。
- 图标 16px；触控按钮 40px，移动端主操作 44px。
- 目录 tab、索书号与编号只在真实导航或真实识别处出现；不可点击的装饰不画成按钮。

## Components

### PageHeader
- 位置行是无衬线的 `nav[aria-label="当前位置"]`（11px subtle），不是 tracked mono kicker；标题用宋体 Display；描述 14px muted；底部 1px 分隔线。每页只有一个。
- 可选 `catalog` 行用 mono 展示卷/期、快照编号、样本量、截止时间。

### NextActionCard
- 浅色纸卡，2px 直角，左侧 1px 黄铜装订线；目录编号（如 `01`）+ 状态 Badge（继续学习/开始学习/下一步/从这里开始）；宋体标题；一句真实 detail；可选 mono meta；唯一 mark CTA。
- 教程与申论共用，但不合并业务分支；状态、数据、副操作由各自页面提供。

### TodayActionCard
- 深色 today-surface 纸卡（浅色为普鲁士蓝，深色为阅览室黑）；右上“今日”章；宋体标题；一句事实 detail；唯一 mark CTA。它是一屏唯一的深色/黄铜重音。
- 不写提分承诺；原因只用 `pickTodayAction` 的既有缺口/n/正确率。

### Score / Stat
- 指标卡：catalog-no（RPT-01 / PRJ-02）、label、大数字（tabular-nums）、来源与 n、快照日期；各卡等高但不靠空白撑高。
- StatRibbon 用 `gap-px` 形成 1px 分隔；标签 12px muted，数字 30px semibold tabular，备注 11px subtle。

### Buttons
- **Primary:** accent 实色 + accent-ink，6px，40px。
- **Mark:** 黄铜实色 + mark-ink，仅今日/当前 CTA。
- **Secondary:** surface + line；Ghost 透明；Danger negative-soft。
- Focus：2px `--focus` 外轮廓；粗指针 `.tap-control` 保证 44px。

### Badge / Tabs / Progress
- Badge：2px 直角，1px 语义边框，soft 填充；neutral / accent / mark / positive / negative / warning。
- Tabs：6px 容器，2px 选项；选中用 mark（当前选择），不用反色大块。
- Progress：4px 轨道；accent 普通数据，mark 当前路径，positive/warning 语义状态。

### Reader
- `ReaderShell`：目录卡 2px、正文 max 860px、右栏 180px；目录/正文/页内导航的断点与交互不变（目录列宽见 Layout）。
- `ReaderToolbar`：左侧 mono folio（移动端短码，sm+ 全名），右侧目录/搜索/书签/更多；active 用 mark，书签 warning；更多面板 2px、实色、Portal、焦点锁、Esc、焦点回归。
- `Outline` / `SectionRail`：目录表头 sticky，显示已读 x/y + 4px 进度条；章节行宋体 14px、页行无衬线 12.5px；箭头与全局页码共用 20px 标记列；折叠章只显示标题 + 已读，展开章才显示最弱考点（含 n）；当前页用 mark-soft + 1px mark 书脊，已读 positive，书签 warning；滚动定位（扣 sticky 表头）、scrollspy、抑制逻辑不变。
- `ReaderMobileBar`：实色 surface，4×48px，safe-area；目录/答题卡/上一页/下一页；批注编辑与禅模式隐藏规则不变。
- 阅读正文：无衬线 15px/1.85，字号缩放 `--reader-scale`；页面标题、SectionHeading、BlockHeading 使用宋体；阅读器内联导航仍是普通 accent 链接。

## Do's and Don'ts

### Do:

- **Do** 先给结论，再给口径：大数字在前，来源与 n 在后。
- **Do** 保持两个口径分列；任何视觉简化都不能让它们看起来像同一个数。
- **Do** 用 1px 装订线和间距分组；只有真正独立的对象才用 2px 卡片。
- **Do** 使用 tabular-nums；数字必须能纵向对齐。
- **Do** 保持 4.5:1 对比度；11px 是辅助信息下限。
- **Do** 在粗指针设备上给足 44px 触控目标。
- **Do** 让阅读器正文保持无衬线；宋体只做章节/页面层级。

### Don't:

- **Don't** 使用渐变、重阴影、玻璃拟态、发光边缘或 `backdrop-blur`。
- **Don't** 给每个卡片加圆角边框，形成“卡片汤”。
- **Don't** 使用 10px 或更小的正文/控件文字。
- **Don't** 把 accent 与 mark 同时铺满一屏；黄铜只做今天/选中/当前。
- **Don't** 用假数据、假进度或未经证实的提分承诺。
- **Don't** 把报告口径和单场口径混算，也不要把覆盖率分母写成考试题量。
- **Don't** 把目录 tab、索书号或编号画成不可点击的假控件。
