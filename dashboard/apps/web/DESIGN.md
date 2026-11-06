---
name: 考公仪表盘
description: 江苏 A 备考台账：报告口径与单场口径分列的本机学习仪表盘
colors:
  canvas-dark: "#0a0a0a"
  surface-dark: "#111111"
  surface-2-dark: "#171717"
  surface-3-dark: "#1e1e1e"
  ink-dark: "#f2f2f2"
  muted-dark: "#a3a3a3"
  subtle-dark: "#82828b"
  accent-dark: "#2dd4bf"
  canvas-light: "#f6f5f1"
  surface-light: "#ffffff"
  surface-2-light: "#efede7"
  surface-3-light: "#e6e3db"
  ink-light: "#171717"
  muted-light: "#57534e"
  subtle-light: "#6b6b73"
  accent-light: "#0c6b63"
  positive-dark: "#34d399"
  negative-dark: "#f87171"
  warning-dark: "#fbbf24"
  positive-light: "#036b4f"
  negative-light: "#b91c1c"
  warning-light: "#92400e"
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
  reading-sm:
    fontFamily: "Avenir Next, -apple-system, BlinkMacSystemFont, Segoe UI, PingFang SC, Hiragino Sans GB, Microsoft YaHei, Noto Sans CJK SC, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.7
  reading:
    fontFamily: "Avenir Next, -apple-system, BlinkMacSystemFont, Segoe UI, PingFang SC, Hiragino Sans GB, Microsoft YaHei, Noto Sans CJK SC, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.85
  reading-xs:
    fontFamily: "Avenir Next, -apple-system, BlinkMacSystemFont, Segoe UI, PingFang SC, Hiragino Sans GB, Microsoft YaHei, Noto Sans CJK SC, sans-serif"
    fontSize: "0.84375rem"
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
    letterSpacing: "0.18em"
rounded:
  sm: "6px"
  md: "8px"
  card: "12px"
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
    textColor: "{colors.canvas-dark}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "40px"
  button-secondary:
    backgroundColor: "{colors.surface-dark}"
    textColor: "{colors.ink-dark}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "40px"
  card:
    backgroundColor: "{colors.surface-dark}"
    rounded: "{rounded.card}"
    padding: "20px"
---

# Design System: 考公仪表盘

## Overview

**Creative North Star: "墨卷台账 / The Ink Ledger"**

这套界面不是通用 SaaS 仪表盘，而是一本会算账的备考台账：近黑的墨色地面、暖纸色的浅色主题、单一青绿荧光笔，以及像账本一样精确的发丝分隔线。信息密度高，但呼吸感来自结构而不是留白堆叠：先看记分牌，再看数据条，最后才是明细。

视觉权威来自三件事：**宋体标题的编辑感**、**记分牌式的大数字**、**发丝线而不是卡片墙**。圆角卡片只留给真正独立的对象（hero、图表、可交互模块）；其余内容用间距、对齐和 1px 分隔线组织。所有数字使用等宽数字，所有口径都保留来源与样本量 n。

**Key Characteristics:**

- 深色是主场景，浅色是同一套墨色的暖纸版本。
- 单一青绿只做三件事：主操作、选中态、主数据系列。
- 页面标题用宋体，正文用系统无衬线，小标签用等宽。
- 12px 卡片、8px 控件、1px 边框；无渐变、无重阴影、无玻璃拟态。
- 11px 是正文辅助信息的下限；触控目标 ≥ 44px。

## Colors

深色是墨，浅色是纸；两者共用同一套语义角色，切换时只换值，不换含义。

### Primary

- **Highlighter Teal（深色 #2DD4BF / 浅色 #0C6B63）**: 主按钮、选中态、主数据系列、关键链接。它是荧光笔，不是装饰色；一屏只允许少数几处。

### Neutral

- **Ink（深色 #F2F2F2 / 浅色 #171717）**: 主文字、标题、关键数字。
- **Muted（深色 #A3A3A3 / 浅色 #57534E）**: 正文说明、次要标签。
- **Subtle（深色 #82828B / 浅色 #6B6B73）**: 元数据、脚注、路径；必须保持 4.5:1 对比度。
- **Canvas（深色 #0A0A0A / 浅色 #F6F5F1）**: 页面底色。
- **Surface（深色 #111111 / 浅色 #FFFFFF）**: 卡片、面板、输入框。
- **Surface 2 / 3（深色 #171717 / #1E1E1E；浅色 #EFEDE7 / #E6E3DB）**: 内嵌区块、进度条轨道、分段控件。
- **Line（白 8% / 黑 10%）**: 发丝分隔线；**Line Strong（白 16% / 黑 18%）**: hover 与强调边框。

### Semantic

- **Positive（深色 #34D399 / 浅色 #036B4F）**: 达标、正确、正向变化。
- **Negative（深色 #F87171 / 浅色 #B91C1C）**: 缺口、错误、负向变化。
- **Warning（深色 #FBBF24 / 浅色 #92400E）**: 样本不足、回退、待处理。

### Named Rules

**The One Highlighter Rule.** 青绿只出现在主操作、选中态和主数据系列；不要给每个边框、徽章和图标都上色。它的稀缺性就是重点。

**The Paper Is Warm Rule.** 浅色主题使用暖纸底（#F6F5F1），不使用纯白页面；白只留给卡片和输入框。

## Typography

**Display Font:** Songti SC（回退 STSong / Noto Serif CJK SC / Georgia）
**Body Font:** Avenir Next（回退 -apple-system / PingFang SC / Noto Sans CJK SC）
**Label/Mono Font:** SF Mono（回退 ui-monospace / Menlo）

**Character:** 宋体标题像书页和账本封面，系统无衬线承担高密度阅读，等宽只用于样本量、路径和指数。三者分工明确，不靠字重堆叠制造层级。

### Hierarchy

- **Display**（400，clamp 30–44px，1.08）：页面标题；每页只有一个。
- **Hero**（400，clamp 44–68px，0.98）：总览的两个记分牌数字；只用于真正的头条数字。
- **Title**（600，16px，1.4）：区块标题、卡片标题。
- **Body**（400，14px，1.6）：正文与列表；最大行宽约 72ch。
- **Caption**（400，12px，1.5）：紧凑说明、表格辅助信息。
- **Reading**（400，15px，1.85）：教程阅读器正文；13px / 13.5px 用于阅读器内的次级信息。
- **Metric**（600，40px，1，tabular-nums）：模块卡主数字、KPI 大数。
- **Label**（400，11px，1.4，字距 0.18em）：eyebrow、路径、n=、时间戳。
- **Numeric**（600，30–40px，tabular-nums）：KPI、模块正确率、覆盖率。

## Layout

- 内容最大宽度 **1360px**，桌面主区左右留白 40px；侧栏 236px（收起 64px）。
- 页面结构固定为：PageHeader → 口径提示 → 记分牌/数据条 → 图表/列表 → 页脚元数据。
- 间距采用 4px 基数：区块 24–32px，卡片内 20px，列表行 12–16px。
- 数据条使用 `gap-px` + 背景色形成发丝分隔线；移动端 4/5 项指标排成 2 列。
- 移动端：侧栏收进抽屉；页面标题 30px；主操作按钮可全宽；表格允许横向滚动但不允许页面横向溢出。

## Elevation & Depth

**扁平 + 色调分层。** 全站不使用投影、渐变、玻璃拟态或发光边缘。层级通过 canvas → surface → surface-2 → surface-3 的明度差和 1px 发丝线表达。弹层（搜索、抽屉、原稿查看器）只用边框和背景色，不使用阴影。

## Shapes

- 卡片 12px（`rounded-card`），按钮/输入框 8px（`rounded-lg`），小徽章 6px（`rounded-md`）。
- 边框统一 1px；强调用左侧 1px 青绿规则线，不用 2px 粗侧条。
- 进度条 4px 高，轨道 surface-3，填充 accent。
- 图标 16px；触控按钮 40px，移动端主操作 44px。

## Components

- **PageHeader**：eyebrow + 宋体标题 + 14px 描述 + 右侧操作；底部 1px 分隔线。每页只有一个。
- **StatRibbon / Stat**：一个连续面板，`gap-px` 形成分隔线；标签 12px muted，数字 30px semibold tabular，备注 11px subtle。
- **Button**：primary（实心青绿 + accent-ink 文字）、secondary（surface + line）、ghost、danger；高度 32/40/44。
- **Badge**：neutral / accent / positive / negative / warning；11px，1px 边框，不使用大面积填充。
- **Tabs**：分段控件；选中项用 `bg-ink text-canvas` 反色，而不是浅色块。
- **Panel**：12px 卡片；header 16px 标题 + 12px 描述；body 20px；仅在图表和独立模块使用。
- **DataTable**：11px 表头、14px 行、44px 行高、hover surface-2/50；分页用 32px 按钮。
- **ModuleCard**：模块名 + 40px 正确率 + 目标缺口条 + 3 个内联指标 + 单场脚注。
- **ReaderToolbar**：sticky 工具条；字号/禅模式/目录/搜索/书签；触控按钮 44px。

## Do's and Don'ts

**Do**

- 先给结论，再给口径：大数字在前，来源与 n 在后。
- 用发丝线和间距分组；只有真正独立的对象才用卡片。
- 保持两个口径分列；任何视觉简化都不能让它们看起来像同一个数。
- 使用 tabular-nums；数字必须能纵向对齐。
- 保持 4.5:1 对比度；11px 是辅助信息的下限。
- 在粗指针设备上给足 44px 触控目标。

**Don't**

- 不要使用渐变、重阴影、玻璃拟态、发光边缘。
- 不要给每个卡片加圆角边框，形成“卡片汤”。
- 不要用 10px 或更小的正文/控件文字。
- 不要把青绿同时用作链接、边框、徽章和按钮；主操作必须唯一。
- 不要用假数据、假进度或未经证实的提分承诺。
- 不要把报告口径和单场口径混算，也不要把覆盖率分母写成考试题量。
