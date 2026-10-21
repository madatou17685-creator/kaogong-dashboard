# 资料分析（小P）教程模块 · 实现说明

> 日期：2026-10-21 ｜ 内容源：`https://learn.shanganla.vip`
> 快照：`dashboard/content/ziliaofenxi/`（gitignored，仅个人本地学习）

## 1. 当前数据基线（以 manifest 为准）

| 项 | 值 |
|---|---:|
| 页面 | 42 |
| 内容块 | 561 |
| 例题 | 297（293 道选择题 + 4 道无选项直接作答） |
| 表格块 / 题干表 | 50 / 58 |
| 公式块 / 行内分数 | 28 / 611 |
| `hintTerms` | **3556**（任务书 2026-10-21 基线 3553，站方内容漂移 +3；未回改计数） |
| 图片 | **61 处引用 / 60 个唯一文件**（c6 两题共用一张图；按 sha256 去重，未复制文件凑 61） |
| `material-highlight` | 1 |
| 未知块 | 0 |
| 缺失资源 | 0 |

## 2. 布局

- 目录 220px | 正文 | 页内导航 180px；`gap: 12px`。
- xl 用 `-mx-8` 抵消仪表盘主区 32px 内边距，**1440 正文实测 776px**（接受值，未隐藏目录）。
- 390 单栏；目录变为移动抽屉（遮罩 / Esc / 锁定 body 滚动）。
- 阅读区全深色；只有图片 `Figure` 卡片是 `#F8FAFC` 浅色内容介质。

## 3. sectionNav 旧 block id 映射（15 条）

站方 `sectionNav.targetBlockId` 与 `blocks[].id` 不同步。`packages/tutorial/src/section-nav-overrides.ts` 只做 id 映射，不新增/删除 block；`loader` 应用映射后再交给渲染器与校验器。`TUT-13` 现在严格 **302/302 通过**，不再用 warning 兜底。

| 页面 | 旧 target | 映射到 | 依据 |
|---|---|---|---|
| c16-p3 | `c16-p3-import-export-detail` | `c16-p3-xj` | 进出口题完整逻辑 |
| c16-p4 | `c16-p4-complete-quarter-table` | `c16-p4-electricity-quarter-example` | 季度示例 |
| c16-p4 | `c16-p4-culture-rank-detail` | `c16-p4-culture-rank-example` | 文化排名例题 |
| c16-p4 | `c16-p4-material-culture-candidates` | `c16-p4-rank` | 文化材料/排名表 |
| c6 | `c6-method-20-median` | `c6-q20-income-mean-vs-median` | 第 20 题补充方法 |
| c7-p1 | `ziliaofenxi-c7-p1-formula` | `ziliaofenxi-c7-p1-derive` | 公式推导 |
| c7-p1 | `ziliaofenxi-c7-p1-rule` | `ziliaofenxi-c7-p1-error` | 误差方向表 |
| c7-p1 | `ziliaofenxi-c7-p1-tip` | `ziliaofenxi-c7-p1-method-summary` | 无 tip 块，退到方法总结 |
| c7-p2 | `ziliaofenxi-c7-p2-adjust-table` | `ziliaofenxi-c7-p2-table` | 修正表 |
| c7-p2 | `ziliaofenxi-c7-p2-drill` | `ziliaofenxi-c7-p2-practice-1` | 练习回收 |
| c7-p2 | `ziliaofenxi-c7-p2-tip` | `ziliaofenxi-c7-p2-method-summary` | 无 tip 块，退到方法总结 |
| c7-p3 | `ziliaofenxi-c7-p3-table` | `ziliaofenxi-c7-p3-fraction-table` | 常用 1/n 表 |
| c7-p4 | `ziliaofenxi-c7-p4-flow` | `ziliaofenxi-c7-p4-formula` | 操作顺序在公式段 |
| c7-p4 | `ziliaofenxi-c7-p4-tip` | `ziliaofenxi-c7-p4-summary` | 本页总结卡 |
| c9 | `ziliaofenxi-c9-questions` | `ziliaofenxi-c9-questions-title` | 题目解析 section-heading |

## 4. T9.9–T9.11 功能

- **考点 badge**：`getTutorialContext()` 读最新 `report_snapshots` + `keypoint_stats`；头部显示
  `报告口径 · 资料分析 n=244 · 80.7% · 目标 88% · 活跃错题 94`；章节 badge 用 `ziliaofenxi-keypoints.ts`
  的真实路径（如 c2 的基期/增长率/增长量/比重）。
- **搜索**：`GET /api/tutorials/search?q=` 扫描 42 页标题 + 正文；Ctrl/Cmd+K 打开；结果带
  `tutorial-block-{blockId}` 锚点；最近 5 条查询存 localStorage。
- **块级笔记**：prose / callout / table / key-point 等普通块右上角按钮；纯文本；有笔记显示圆点。
- **批注**：题卡右上角铅笔；canvas 绝对覆盖；画笔 / 橡皮 / 撤销 / 清空 / 退出；坐标 0–1 归一化，
  ResizeObserver 重绘；只保存有笔画的题。
- **进度**：`kg:tutorial:v1:ziliaofenxi`；lastPageId / pages / answers / bookmarks / favorites / notes / annotations；
  85% + 1.5s 标记已读；重做本页只清 answers。

## 5. 已知限制

- `/tutorials/ziliaofenxi` 仍是 PPR 下 200 + 客户端跳转（用户确认不改 307）。
- `hintTerms` 3556 与任务书 3553 的 +3 差异未回改；图片 61 是引用数。
- 1440 正文 776px，未达到任务书旧值 860px（全局侧栏约束，已接受）。
- 搜索索引按 content 目录 mtime 缓存；抓取器重写页面后需等 mtime 变化或重启 web。
