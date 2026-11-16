---
version: 1
slug: "src-app-dashboard-overview-page-tsx"
primary_target: "src/app/(dashboard)/overview/page.tsx"
related_targets: ["src/components/tutorial/tutorial-home.tsx","src/components/shenlun/hub-page.tsx","src/app/(dashboard)/tutorials/reader.css"]
---

# Surface brief · 考公仪表盘视觉重塑

## Scope and mode

Operate。范围：总览、教程学习首页、申论学习首页；阅读器与其余数据页只继承 token，M40.5 再适配。桌面为主、手机为辅，深色为默认，浅色是同一世界的正式版本。

## Audience, job, action, proof

单一江苏 A 考生，每天打开 1–3 次；打开时要知道数据是否新鲜、两个口径的分数、今天最该学什么。成功标准：30 秒内找到下一步，且每个数字旁能追溯来源与样本量 n。证据只来自本机 SQLite 与既有报告/单场口径；空态诚实，不补零、不造假。

## Constraints

本机离线；无认证；不新增依赖、Web Font、CDN 或外部素材；正文 ≥4.5:1，大字/控件边界 ≥3:1；粗指针 ≥44×44px；reduced-motion；阅读器的目录/搜索/更多 Portal、焦点锁、移动底栏、题卡 sticky 行、批注层与禅模式不得改动。报告口径与单场口径永不混算。

## Chosen direction and memorable moment

**讲义与索引卡 / Reading Room Catalogue**。把学习做成一份可检索的讲义档案：分数是指标卡，续学是索引卡，复习是归还记录。记忆点是**索引 tab + 索书号**：tab 是真实跳转/筛选，索书号是卡片身份；今日条目是全页唯一的深色/黄铜重音。

世界只借四件事：字体、色板、密度、一个标志性动作；导航、布局、控件仍是平台标准。深色是夜间阅览室（绿黑地面、骨白文字、黄铜今日标记），浅色是日间讲义（马尼拉纸、墨黑文字、普鲁士蓝链接）。标题宋体，正文系统无衬线，索书号/样本量 SF Mono。

## Direction contract

**THESIS**：把学习做成一份可检索的讲义档案，而不是等权卡片墙；拒绝把每个区块都装进圆角卡片。

**OWN-WORLD**：浅色 = 马尼拉纸 `#F1EBDD` / 卡纸 `#FBF7ED` / 墨 `#1C1A16` / 普鲁士蓝 `#1D4E63` / 黄铜 `#7A5A16`；深色 = 阅览室绿黑 `#101612` / 卡片 `#18201A` / 骨白 `#EDE7D8` / 目录蓝 `#8FB6C6` / 黄铜 `#D6B25E`。宋体标题、系统无衬线正文、SF Mono 索书号与 n；2px 直角卡片、1px 装订线、索引 tab；无渐变、无重阴影、无玻璃拟态。

**STORY**：打开总览先读两个口径的分数与今日条目；打开学习首页先读续学/下一步；所有数字旁保留来源与 n；复习是归还记录，不是另一套成绩。

**FIRST VIEWPORT**：标准侧栏 236px + 顶栏；主区 12 列：两张指标卡（各 4 列）与今日条目（4 列）并排；今日条目是唯一深色/黄铜重音，只放一个主 CTA；指标条在其下；手机先今日条目，再双分。折算构成展开不把左列拉出空白。

**FORM**：方向轮 candidate 3（讲义与索引卡）；seed: 81c0dc040a98166a。

**FINISH**：unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance.

## Unresolved

- M40.2 共享组件的精确 token 映射与“其他页面受共享样式影响”的核对。
- M40.5 阅读器适配、DESIGN.md/design.json 重写、PRODUCT.md/AGENTS.md 视觉基调最小更新。
- 申论/教程首页的课程卡与题型卡是否共用同一个“索引卡”组件，在 M40.4 决定。
