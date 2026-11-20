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

- 目录 220px | 正文 max 860px | 页内导航 180px；`gap: 12px`。
- 三栏在 **≥1536**（`2xl`）出现；1024–1535 为两栏，页内导航收进正文底部的上一页/下一页。1280 就上三栏会把正文压到 616px，已改掉。
- 正文列 `max-w-[860px]` 居中；不再用 `xl:-mx-8` 抵消主区内边距，目录/正文与「教程列表」左边缘对齐。1440 正文实测 **860px**；1536 三栏正文 808px。
- 目录卡 `max-h-[calc(100dvh-5rem)] overflow-y-auto`，29/42 页时目录自身可滚；切页会把当前项滚进可视区。
- 目录按 `outline.json` 的 `toc` 一级节点分组（`第 N 箭` / `第 N 课`），当前组默认展开；同一考点的 badge 在组头只显示一次。单页章节不套组头。
- 390/768 单栏；目录变为移动抽屉（遮罩 / Esc / 锁定 body 滚动）。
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
- **批注**：题卡右上角铅笔；SVG 覆盖；已保存笔画 memo 化 `<path>`，当前笔 rAF 只改 `d`；
  perfect-freehand 压感轮廓（笔压变宽/收笔）；画笔 / 橡皮 / 手形 + 撤销 / 重做 / 清空 / 完成；
  坐标 `x/宽`、`y/宽`（v2）；旧 v1 数据按 `aspect` 迁移；只保存有笔画的题。
- **进度**：`kg:tutorial:v1:ziliaofenxi`；lastPageId / pages / answers / bookmarks / favorites / notes / annotations；
  85% + 1.5s 标记已读；重做本页只清 answers。

## 4.1 阅读器控制

- 字号：toolbar `A- / 100% / A+`，四档 0.9/1.0/1.1/1.2；`--reader-scale` 写在 `<html>`，CSS 规则在 `tutorials/reader.css`；持久化 key `kg:tutorial:v1:ziliaofenxi:ui`。
- 目录折叠：toolbar 「目录」按钮（`ListTree`）/ `o`；`<html data-outline="collapsed">` 让 `.reader-grid` 变单列（≥1536 保留右侧页内导航），目录 aside 隐藏；持久化 key `kg:reader:v1:outline`，跨教程共享。
- 全局侧栏折叠：顶栏左侧按钮 / `[`；≥1024 收成 64px 图标栏，激活竖条与 `title`/`aria-label` 保留；持久化 key `kg:shell:v1:sidebar`。
- 禅模式：`html[data-zen="true"]` 隐藏 `[data-shell-chrome]`（全局侧栏/顶栏）与 `[data-reader-chrome]`（目录/页内导航），`.reader-grid` 变单列；按钮、`z`、`Esc` 退出；不持久化。
- 快捷键：`←`/`→` 翻页、`z` 禅模式、`o` 目录、`[` 全局侧栏、`+`/`-` 字号、`Esc` 退出禅/批注/搜索；input/textarea/contenteditable 内不触发；`Ctrl/Cmd+K` 仍只开搜索。

## 5. 已知限制

- `/tutorials/ziliaofenxi` 已是课程详情页（M35.1）；旧阅读路由 `/tutorials/ziliaofenxi/[pageId]` 保留。
- `hintTerms` 3556 与任务书 3553 的 +3 差异未回改；图片 61 是引用数。
- 1440 正文 860px（1280 732px、1536 808px）；右栏 ≥1536 才出现，正文上限 860px。
- 搜索索引签名同时校验 manifest.fetchedAt / 页数 / 文件数 / mtime；重抓后无需重启 web。纯函数测试见 `apps/web/src/lib/search-signature.test.ts`。
- 目录章节 badge 已铺到 39 个有映射的章节行；c2 等一行显示最弱考点 + `+N`，title 里列全部。
- 批注渲染：SVG 路径 + perfect-freehand 压感轮廓；已保存笔画 memo，当前笔 rAF 只改 `d`，不再按整卡高度分配 canvas 像素。
- 批注数据：仍只存当前浏览器 localStorage（`kg:tutorial:v1:<tutorial>`），**无跨设备同步**；旧 v1 数据按 `aspect` 迁移，首次保存升级 v2。
- 批注交互：笔/手两种模式；**笔模式为会话级，跨题卡生效**；**不做双指缩放书写、OCR/手写识别、按文本块锚定**；原稿扫描件不覆盖手写批注。

## 6. 功能对照表（T9.12，对应任务书 §16.4）

| 原站功能 | 状态 | 本模块实现 / 说明 |
|---|---|---|
| 15 种内容块 | ✅ | `block-renderer` + `blocks/*`；未知块 0 |
| 297 道例题 | ✅ | `question-card`；293 选择题 + 4 无选项直接作答 |
| 58 题干表 / 36 题干图 / 2 图片选项 | ✅ | `DataTable` / `Figure`；c2/c3-p4 已验证合并表头 |
| 12 个解析补充块 | ✅ | `analysis-supplements`；c11-p1 验证 `title/lines/embeddedMedia` |
| 28 公式 / 611 行内分数 | ✅ | 服务端 KaTeX + `adaptLatexForDark`；fraction 自定义 |
| 3,553 hintTerms | ✅ | 实测 **3556**（+3 内容漂移）；悬停/聚焦联动 |
| 材料段落标记 | ✅ | `material-highlight`；c1-p3 4 marker / 4 control |
| 跨页 CTA | ✅ | `cta-panel` + `targetPageId` |
| 章节目录 / 页内导航 / 上下页 | ✅ | `outline` / `page-nav`；39 个章节行带真实 badge |
| 字号 A- / A+ | ✅ | 四档 0.9/1.0/1.1/1.2；`--reader-scale` 作用于正文/标题/表格；UI key `kg:tutorial:v1:ziliaofenxi:ui` |
| 禅模式 | ✅ | 隐藏全局侧栏/顶栏 + 目录/页内导航；正文 1440 全宽；按钮 + Esc + z 退出 |
| 重做本页题目 | ✅ | 只清当前页 answers，不动笔记/书签/批注 |
| 阅读进度 | ✅ | 85% + 1.5s 已读；localStorage |
| 搜索 | ✅ | `/api/tutorials/search`；Ctrl/Cmd+K；「比重」20 条 |
| 书签 | ✅ | 页面星标 + 目录星标 |
| 评论 | ✅（本地化） | 块级纯文本笔记；无社交/服务端 |
| 画板 / 每题批注 | ✅（本地化） | SVG + 压感；笔/手模式；撤销/重做/清空可撤销；坐标 y/宽；不跨设备 |
| 收藏 | ✅（本地化） | 题卡星标 |
| 排除卡 | ✅（本地化） | 每题排除一个错误选项 |
| 错题本回写 | ➖ 不适用 | 原站 `wrongNotebookEligible=false`；不回写粉笔 |
| 规则练习入口 | ➖ 不适用 | 本教程数据无 `rulePractice` |
| 水印 | ➖ 不适用 | 个人本地快照不加水印 |
| 付费墙 | ➖ 不适用 | 只处理当前账号免费内容 |
| 多标签工作台 | ➖ 不适用 | 使用仪表盘现有导航 |
| 阅读背景主题 | ✅ | 跟随仪表盘亮/暗主题 |
| 键盘 A/B/C/D | ✅ | 题卡内按键选择 |
| 键盘 ←/→、z、+/- | ✅ | 翻页 / 禅模式 / 字号；输入框内不触发；Esc 退出禅/批注/搜索 |
| 焦点环 / 对比度 | ✅ | 全局 `:focus-visible` 2px accent；T5.6 审计 0 失败 |
| 390 / 768 / 1440 | ✅ | 15 张截图 + `responsive.json`，15/15 无溢出 |

> 原站功能矩阵中的“未实现”已全部补齐；➖ 项均写明不适用原因，无“未实现且未说明”项。

## 7. 截图与证据

`dashboard/docs/evidence/t9/`：

- `390|768|1440/{tutorials,tutorials-c1-p1,tutorials-c1-p3,tutorials-c17,tutorials-c9}.webp`（15 张）
- `annotation-1440.png` / `annotation-1024.png` / `annotation-390.png`
- `zen-1440.png` / `zen-390.png`（禅模式：header/aside/reader-aside `display:none`，toolbar top 0，1440 正文 1440px）
- `responsive.json`（15/15 `scrollWidth===innerWidth`）

> c17/c9 等超长页面超过 Chrome 16384px 纹理上限，截图脚本自动降低 DPR（≤16000px 像素高），不再产生 0 字节文件；`responsive.json` 的 `fullHeight` 为 CSS 高度。

生成命令：

```bash
npm run screenshots -- --base=http://127.0.0.1:3108 \
  --only=tutorials,tutorials-c1-p1,tutorials-c1-p3,tutorials-c17,tutorials-c9 \
  --out=docs/evidence/t9
```

## 8. 验证入口

```bash
npm run tutorial:verify -- --tutorial all   # 四教程各 17/17
npm run verify            # 193/193（TUT 17 + YAN 17 + XSL 18 + LUN 19；内容缺失时对应组显示 skip）
npm run typecheck
npm test
npm run build
```

---

## 17. 多教程与张弓言语十二箭（T10）

### 17.1 注册表

`packages/tutorial/src/registry.ts` 是唯一写死教程元信息的地方：

| key | 内容目录 | 标题 | 报告模块 | 路由前缀 |
|---|---|---|---|---|
| `ziliaofenxi` | `content/ziliaofenxi` | 资料分析（小P） | 资料分析 | `/tutorials/ziliaofenxi` |
| `yanyu` | `content/yanyu` | 张弓言语十二箭 | 言语理解与表达 | `/tutorials/yanyu` |

读取层：`loadTutorialIndexByKey(key)` / `loadTutorialPageByKey(key, pageId)`；
未知 key 返回 `null`，页面 `notFound()`。旧 `loadTutorialIndex(contentDir)` 保留，测试与抓取器零改动。

### 17.2 路由与兼容

- 新：`/tutorials/[tutorialKey]`、`/tutorials/[tutorialKey]/[pageId]`、`/tutorials/[tutorialKey]/assets/[...path]`
- 旧：`/tutorials/ziliaofenxi`、`/tutorials/ziliaofenxi/[pageId]` 改为薄包装，调用共享
  `components/tutorial/tutorial-reader-page.tsx`；URL、书签、localStorage key 均不变。

### 17.3 进度 / UI / 搜索 key

| 项 | key |
|---|---|
| 资料分析进度 | `kg:tutorial:v1:ziliaofenxi`（历史值，不变） |
| 资料分析 UI | `kg:tutorial:v1:ziliaofenxi:ui` |
| 言语进度 | `kg:tutorial:v1:yanyu` |
| 言语 UI | `kg:tutorial:v1:yanyu:ui` |

搜索：`GET /api/tutorials/search?key=yanyu&q=主题词`；缺省 `key` 仍按 `ziliaofenxi`。
索引缓存按教程分 Map；结构化讲义结果 `source: "note"`，原稿 OCR 结果 `source: "scan"`。

### 17.4 `pdf-page` 块

```ts
interface RawPdfPageBlock {
  type: "pdf-page";
  src: string;            // assets/{sha256}.jpg
  alt: string;
  pageNumber: number;     // 印刷页码
  sourceLabel?: string;
  caption?: string | RawRichParagraph;
  ocrText: string;        // 只用于搜索/无障碍
  width?: number;
  height?: number;
}
```

- 图片 URL 由 `toAssetUrl(src, tutorialKey)` 生成；言语试点**只用 `pdf-page` 承载图片**，
  不使用 rich-text 图片 / `option.media` / `media` 块，避免误指资料分析资源目录。
- 计数：`TutorialCounts.pdfPages`；旧 manifest 缺失该字段按 0 处理，TUT-04 不会误报。
- 查看器：缩略图 + 全屏；适应宽度 / 100% / 150% / 200%；Esc 关闭、←/→ 切原稿、
  Tab 焦点锁、body 锁滚动；有 modal 时 `ReaderToolbar` 不抢全局翻页键。

### 17.5 全 12 箭内容基线（T10.6）

| 项 | 值 |
|---|---:|
| 教程页 | 29（第 1–12 箭，29/29） |
| 大纲计划 | 29 页（12 箭），已导入 29 |
| 内容块 | 367 |
| 互动例题 | 142（142/142 `answerVerified`） |
| 原稿参考 | 2（第 1 箭例 3、第 6 箭例 5；仅 `pdf-page`，不做互动题） |
| 原稿 `pdf-page` | 76（pp.1–66 + s03/s04/s05/s07/s08/s09/s10/s11/s12） |
| 表格 / 公式 | 0 / 0 |
| 章末总结 | canonical 9 / 已导入 9（s03–s12 全部；s05 通过正文 p32 上屏） |
| 未知块 / 缺失资源 | 0 / 0 |

> 144 道内容 = **142 道互动题 + 2 道原稿参考**。第 1 箭例 3、第 6 箭例 5 因原稿扫描缺选项，只保留 `pdf-page`，不猜答案。第 11 箭例 3 已在 102 题阶段收入，未重复；第 12 箭例 6 为 211 分组说明中的独立单空题，计入互动题。

`dashboard/content/yanyu/src/*.json` 为作者稿，已纳入 git 版本管理；PDF、`assets/`、`ocr/`、`pages/` 仍 gitignored，仅本机个人学习，不公开、不分发。

### 17.7 canonical 页码表（T10.4）

`content/yanyu/canonical-map.md` 是唯一页码事实来源：66 个正文页 1–66 各一条、9 个总结页、4 个 supplements；`unmappedPages` 必须为 0。
**PDF 内嵌文字层不可信**：笔记9 p5 的文字层写“第 4 箭 p20”，图片实际是“并列关系总结”。页码/题干/总结判断一律看图。笔记5 p7 = 正文 p32 + 总结 s05；笔记7 p8 = 正文 p46 + 总结 s07。

### 17.6 命令

```bash
npm run tutorial:audit -- --tutorial yanyu        # 复制/审计 PDF，渲染 pp.1–7 + OCR
node --experimental-strip-types scripts/audit-yanyu.ts --check

npm run tutorial:build -- --tutorial yanyu --all  # 作者稿 → pages/outline/manifest
npm run tutorial:verify -- --tutorial yanyu       # YAN 17 条
npm run tutorial:verify                           # 资料分析 17 条（旧行为）
npm run tutorial:verify -- --tutorial all         # 两个教程

npm run verify                                    # 174 = 139 + YAN 17 + XSL 18
```

---

## 18. 形式逻辑（薛睿）· 第三个教程（M11）

### 18.1 注册表与路由

`packages/tutorial/src/registry.ts` 新增：

| 项 | 值 |
|---|---|
| key | `xingshi` |
| 内容目录 | `content/xingshi` |
| 标题 / 副标题 | 形式逻辑（薛睿） / 判断推理 · 第 2–8 章 |
| 报告模块 | `判断推理` |
| 路由 | `/tutorials/xingshi` |
| manifest key | `xingshi/xuerui-formallogic` |
| 进度 / UI key | `kg:tutorial:v1:xingshi` / `kg:tutorial:v1:xingshi:ui` |

`packages/tutorial/src/xingshi-keypoints.ts`：章级 → 考点路径（M13.0）。c2 翻译推理；c3 真假推理；
c4 真假推理 > 两真两假；c5 真假推理 > 真假推理-其他；c6 真假推理 + 只有一真/一假 + 两真两假；
c7 组合排列-单题 / 组合排列-材料；c8 翻译推理 > 集合推理。XSL-18 校验 8 条唯一路径都在
`keypoint_catalog`。页面头 badge 实测 `报告口径 · 判断推理 n=673 · 77.0% · 目标 75% · 活跃错题 255`。

### 18.2 源与页码

- 源：`薛睿判断推理 － 形式逻辑合集版.pdf`，80 页 / 13,888,337 B /
  sha256 `ca2264040b3e2c17bd3073e7277c402bbd295476e1a72d694491e40b936086d9`。
- BOOX 导出：**印刷正文是矢量文字**，手写批注是整页位图 + 一层隐藏 OCR 文字
  （字体 `WeiDLMSYBW` / `Roboto` / `NotoSansCJKJP`）；答案标记是**矢量荧光笔笔迹**。
- 本册是三个分册合并，页脚页码各自重排：pp.1–28 印 1–28、pp.29–43 印 1–15、pp.44–80 印 1–37。
  因此 `pdf-page.pageNumber` 用 **PDF 顺序页 1–80**，页脚号写在 `sourceLabel`。
- 第 1 章「形式逻辑基础知识」只在目录页出现，原稿未含；教程只收录第 2–8 章。

### 18.3 数据基线（manifest 为准）

| 项 | 值 |
|---|---:|
| 已导入页面 | **34 / 34**（第 2–8 章） |
| 内容块 | **348** |
| 互动例题 | **154**（154/154 `answerVerified`） |
| 原稿 `pdf-page` | **80**（pp.1–80，每页一张） |
| 题面清点 | 185（154 互动 + 27 无选项 + 4 有选项但静态/共用材料） |
| 分类互动 | **5**（c2-p2 / c3-p3 / c6-p3 / c7-p1 / c8-p1） |
| 表格 / 公式 / hintTerms | 0 |
| 未知块 / 缺失资源 | 0 / 0 |

第 2–8 章共 185 个题面；做成互动题 **154** 道，其余是 27 道无选项的写作型例题/讲解范例，
以及 4 道有选项但静态或依赖共用材料/图示的题（2020 江苏修改、环太湖问 1/问 2、p76 重复题 q176）。
页面分布：6 / 5 / 4 / 3 / 8 / 5 / 3 = 34 页。

### 18.4 作者管线（与言语的差异）

```bash
npm run tutorial:audit -- --tutorial xingshi      # PyMuPDF：印刷层/手写层/荧光笔 + 250dpi 原稿
node content/xingshi/gen-c2.mjs                   # 作者稿生成（content/ 内，不参与运行时）
npm run tutorial:build -- --tutorial xingshi --all
npm run tutorial:verify -- --tutorial xingshi
```

- 审计用 `scripts/pdf/extract-xingshi.py`（Python 3 + PyMuPDF 1.26.5，**仅作者期**）。
  理由：答案标记是矢量笔迹、印刷/手写分离需要字体名，PDFKit 都读不到。
- 题面切分/荧光笔匹配是纯函数 `scripts/lib/xingshi-inventory.ts`，11 条单测覆盖
  （并排选项、跨页续行、选项后讲解、不同页不串题、页码重排、章节映射）。
- 构建门禁与言语共用 `scripts/lib/tutorial-build.ts`；yanyu 迁移后 pages/outline 哈希不变。
- CLI 分流：`scripts/tutorial-audit.ts` / `scripts/tutorial-build.ts` 按 `--tutorial` 分发。

### 18.5 答案口径（硬规则）

1. 荧光笔笔迹 bbox（零高度 stroke，按线宽上下扩张）压中选项行 → 候选答案；
2. 用形式逻辑复核：翻译条件、顺推/逆否，得到唯一答案；
3. 两者一致才写 `answerVerified: true` + `answerSource: "highlight+logic"`；
4. 原稿无候选、或红笔与逻辑冲突 → `answerSource: "logic-only"` + `answerNote` 说明原因；
   当前 4 道白名单：c3-p2-q07 / c5-p3-q02 / c7-p3-q05 / c8-p3-q01，由 XSL-19 守住；
5. 双答案题（2024 浙江「小苏参加手工剪纸」D/E、2020 省联考「锻炼与发病风险」E）保留官方答案，
   并在解析/选项 note 里写明疑点。

### 18.6 校验

- `XSL-01..17`：复用同一套 17 条内容检查；
- `XSL-18`：`xingshi-keypoints.ts` 的每条路径必须在 `keypoint_catalog`（防 badge 静默消失）；
- `XSL-19`：`answerSource` 只允许 `highlight+logic` / `logic-only`；`logic-only` 必须有非空
  `answerNote`，id 集合严格等于 4 道白名单（防来源标注漂移）；
- `XSL-20`：每条 `example-reveal.source` 必须匹配 `/原稿\s*p{1,2}\.?\d/`（防漏写原稿页）；
- `npm run tutorial:verify -- --tutorial all` → 四个教程各 17/17；
- `npm run verify` → **195/195**（XSL 20/20；M13 后四教程各 17/17）。

### 18.7 已知限制

- 第 1 章缺失；第 2–8 章已全部导入。
- 依赖图示的题（第 7 章环太湖自行车「如图」）暂不互动，保留原稿；要做需先裁图成 `stemMedia`。
- 「2020 江苏事业单位.修改」版按印稿条件②会出现无解，未做成互动，见 backlog。
- 2024 浙江「小苏参加手工剪纸」D/E 双答案、2020 省联考 E 也是正确选项，均保留官方答案并在解析说明。
- c6-p3 分类互动的「同真」定义为 **①真则②真**（如「A 为真」→「A 或 B 为真」），不是
  「可以同真也可以同假」；「不能同假」= 至少一个为真；上反对关系不在三个桶内。
- c7-p1 只有 1 道选择题，page-level redo 只覆盖 1 题；5 组分类互动的 E2E 共 25 步 / 273 断言。
- M13.3 只补最短 15 条解析：15 条 min 125 / avg 138；全教程平均 110，最短仍是第 16 条（69 字），
  不在本轮范围。
- c8-p1-q01 题干在 p74、选项在 p76；p76 原稿块在下一页 `xingshi-c8-p2`，本页 subtitle/nav
  仍标 pp.74–75，不声称覆盖 p76。
- c7-p5-q03 只能确定乙=农大=江苏、丁=湖北；甲/丙谁浙江谁湖南要结合 q04 的附加条件才能定，
  q03 的 A/B 选项 note 已改为「无法确定 / 不能推出」。
- M13.4 起 Chrome CDP 已恢复，`screenshots.ts` / `a11y.ts` / `e2e:xingshi` 均可直接跑通；
  M11 的 WKWebView 取证说明仅保留为历史。
- 荧光笔候选依赖 PDF 矢量笔迹；若后续换扫描版原稿，候选会归零，只能人工逐题核对。

## 19. 论证逻辑（薛睿）· 第四个教程（M12）

### 19.1 注册表与路由

`packages/tutorial/src/registry.ts`：

| 项 | 值 |
|---|---|
| key | `lunzheng` |
| 内容目录 | `content/lunzheng` |
| 标题 / 副标题 | 论证逻辑（薛睿） / 判断推理 · 论证推理 10 章 |
| 报告模块 | `判断推理` |
| 路由 | `/tutorials/lunzheng` |
| manifest key | `lunzheng/xuerui-argumentation` |
| 进度 / UI key | `kg:tutorial:v1:lunzheng` / `kg:tutorial:v1:lunzheng:ui` |
| 默认页 | `lunzheng-c0-p1` |

`packages/tutorial/src/lunzheng-keypoints.ts`：11 章 → 13 条路径（c0 导学、c1 方法论、
c2 二句式、c3 因果推理、c4 由果推因、c5 秒杀思路、c6 解释、c7 选非、c8 前提、
c9 结论、c10 评价），全部存在于 `keypoint_catalog`，由 LUN-18 校验。

### 19.2 源与页码

- 源：`薛睿判断推理 － 论证逻辑合集.pdf`，213 页 / 47,421,911 B /
  sha256 `47a95484d08310070571b1c3ef7639846883de22247cd6c074599a9e70dad28c`。
- 教程范围：**PDF 顺序页 p1–p200**（导学 + 第 1–10 章）；p201–p213 是残缺形式逻辑，
  已有 `xingshi` 教程，不纳入。
- **页码一律用 PDF 顺序页**；页脚数字只写 `printedPage` / `sourceLabel`，
  构建不用页脚。p38 / p46 页脚未识别，`printedPage: null`。
- p77 / p83 是纯图片页（无文字层），保留原稿并人工转录，不从图片猜题。

### 19.3 数据基线（manifest 为准）

| 项 | 值 |
|---|---:|
| 已导入页面 | **78 / 78** |
| 内容块 | **835** |
| 互动例题 | **356**（356/356 `answerVerified`） |
| 结构拆解 `argument-structure` | **12** |
| 分类互动 `argument-sort` | **12** |
| 原稿 `pdf-page` | **200**（p1–p200 全覆盖） |
| 表格 / 公式 / hintTerms | 0 / 0 / 0 |
| 未知块 / 缺失资源 | 0 / 0 |

章页数：导学 2 / 第 1 章 2 / 第 2 章 7 / 第 3 章 34 / 第 4 章 5 / 第 5 章 10 /
第 6 章 3 / 第 7 章 5 / 第 8 章 3 / 第 9 章 3 / 第 10 章 4。
题数：7 / 0 / 53 / 164 / 20 / 45 / 10 / 22 / 10 / 11 / 14（第 1 章 12 个无选项讲解题用
accordion，不计入 356）。

### 19.4 作者管线

```bash
npm run tutorial:audit -- --tutorial lunzheng          # 复制 + sha256 + 200 页扫描 + 题单
node content/lunzheng/gen-c3.mjs                       # 作者稿生成（content/ 内，不参与运行时）
npm run tutorial:build -- --tutorial lunzheng --all
npm run tutorial:verify -- --tutorial lunzheng
```

```mermaid
flowchart LR
  A[本地 PDF 213 页] --> B[scripts/pdf/extract-lunzheng.py<br/>PyMuPDF：文字层 / 笔迹 / 250dpi JPEG]
  B --> C[scripts/lib/lunzheng-inventory.ts<br/>题面切分 + 红笔候选]
  C --> D[content/lunzheng/<br/>source / assets / ocr / lines / highlights / inventory]
  D --> E[作者稿 src/*.json<br/>answerVerified + analysis]
  E --> F[scripts/build-lunzheng.ts<br/>78 页 PLAN + 门禁]
  F --> G[pages/*.json + outline.json + manifest.json]
  G --> H[apps/web<br/>/tutorials/lunzheng/...]
```

**读写边界**：`content/` 只在本机；`assets/`、`source/`、`ocr/`、`pages/`、
`outline.json`、`manifest.json`、`source.json`、`source-pages.json`、`lines.json`、
`highlights.json`、`question-inventory.json` 全部 gitignored。web 只读内容目录，
不写数据库；作者期才需要 `python3` + `pymupdf`，运行时不需要 Python。

### 19.5 答案规则

1. 答案是**红色系矢量荧光笔 stroke**（不是 annotation）。
   白名单 `#e34040`、`#fe9090`、`#d76e6e`、`#e47f7f`、`#ff7474`、`#d23232`、`#de6c6c`，
   笔宽 ≥ 5。
2. 有效候选：stroke bbox 扩张后**只与一个选项 key** 相交；同一 stroke 压中两个选项
   视为批注。排除 11.6/13.2/13.3pt 红字批注、黄/紫/绿/粉高亮、白橡皮、蓝 1.5pt 边框。
3. 单红笔：以红笔为准；逻辑复核冲突时保留红笔并在解析写明疑点。
4. 多红笔：**不能套用「以红笔为准」**；以逻辑复核为准。逻辑唯一且在候选内 →
   `highlight+logic`；逻辑唯一但不在候选内 → 标冲突、不直接发布；不能唯一 →
   静态 `accordion`，不猜。
5. 无红笔：逐题逻辑复核；能确定 → `answerSource: "logic-only"`；否则静态。
6. 全部 356 题 = **307 单红笔 + 41 多红笔 + 8 无红笔**；`answerSource` =
   **347 `highlight+logic` + 9 `logic-only`**。

例外：

- **q175**：2020 四川「白藜芦醇」审计串成 GMAT「Bevex」，按 p94–p95 原稿恢复为
  GMAT 题（答案 C）。第 3 章 164 = 163 道 20xx + 1 道 GMAT；若要求纯 20xx，
  可降级静态，第 3 章 163、全教程 355。
- **q307**：`【例题】`（斯坦福男女比例 / 新石器时代战争，原稿 p161），按普通选择题
  收录，答案 E。
- **q379 / q381**：原稿只有 A–D 四项，不是缺 E；答案均 C。
- **q155**：p84 红笔标在 A 旁并写「由果推因的削弱」，是批注不是答案；按“除哪项外”
  逻辑取 D（`logic-only`）。
- **1998/1999 标签题 q065/q277/q278**：不纳入 356，静态 `accordion` 呈现。

### 19.6 `argument-structure` schema

```ts
export type ArgumentRole = "background" | "premise" | "conclusion" | "question";

export interface RawArgumentStructureBlock extends RawBlockBase {
  type: "argument-structure";
  title?: string;
  prompt?: string;
  direction?: "cause-to-effect" | "effect-to-cause" | "both";
  segments: Array<{
    id: string;
    text: string | RawRichParagraph;
    role: ArgumentRole;
  }>;
  explanation: RawRichParagraphs;
}
```

- 2–8 段，每段 4 个角色按钮；全部选完才能提交。
- 角色标签：`background` 背景信息 / `premise` 论据 / `conclusion` 结论 / `question` 提问句。
- 提交后逐段显示正确角色、对错边框、用户选择；解析区显示完整结构；支持单块「重做」。
- 进度写入 `answers[block.id]`，`choice` 为 `[[segmentId, role], ...]`，`correct` 为布尔。

### 19.7 `argument-sort` schema

```ts
export interface RawArgumentSortBlock extends RawBlockBase {
  type: "argument-sort";
  title?: string;
  prompt?: string;
  buckets: Array<{
    id: string;
    label: string;
    tone?: "positive" | "negative" | "neutral";
  }>;
  items: Array<{
    id: string;
    text: string | RawRichParagraph;
    bucket: string;
    note?: string | RawRichParagraph;
  }>;
  explanation: RawRichParagraphs;
}
```

- 2–4 桶、2–8 项；全部归类后才能提交。
- 默认桶 `strengthen` 加强 / `weaken` 削弱 / `neither` 无关；各章可按题型替换
  （由因推果/由果推因、补桥/他因、能解释/不能解释、能推出/不能推出、
  评价结构/两人对话/评价论证）。
- 提交后逐项显示正确桶、对错边框、note；解析区显示整体判断；支持单块「重做」。
- 进度写入 `answers[block.id]`，`choice` 为 `[[itemId, bucketId], ...]`。

两种块都通过 `@kg/tutorial/argument-blocks` 子路径导入运行时函数，避免 barrel 把
`node:fs` 带进客户端包。页头「重做本页题目」的 `questionBlockIds` 同时包含
`example-reveal` / `argument-structure` / `argument-sort`，一次清空三种互动；
`TutorialCounts.questions` 仍只统计 `example-reveal`，新块计入 `blocks`，页头另显示
「M 互动」。交互块不显示块笔记（`NOTE_BLOCK_TYPES` 未加入）。

### 19.8 校验与测试

- `LUN-01..17`：复用 TUT 17 条内容检查；
- `LUN-18`：`lunzheng-keypoints.ts` 的 13 条路径都在 `keypoint_catalog`；
- `LUN-19`：读取已导入页，逐块调用 `validateArgumentStructureBlock` /
  `validateArgumentSortBlock`；当前 12 + 12 组全部合法；
- `npm run tutorial:verify -- --tutorial all` → 四教程各 17/17；
- `npm run verify` → **193/193**（RPT 9 / HIS 8 / SES 11 / ANS 12 / SNP 9 / ERR 4 /
  INV 5 / RTY 5 / M2 38 / M4 11 / M5 4 / WEB 6 / TUT 17 / YAN 17 / XSL 18 / LUN 19）；
- **option-spillover gate**：`scripts/lib/tutorial-build.ts` 的 `findOptionSpillover`
  在选项正文再次出现 `A.`–`E.` 标记时 fail（只认 `A.` / `A．`，不认 `A、`）。
  q158/q167 的脏文本是回归样本（`scripts/lib/tutorial-build.test.ts`）。
- `npm run e2e:lunzheng`：CDP 驱动，16 步 / 188 条断言，覆盖结构块全对/错一个、
  分类块全对/错一个、选择题错答→note/解析→单块重做、page-level 重做三组件、
  c10-p1 单块重做边界、原稿全屏 Esc、书签与刷新持久化。

### 19.9 已知限制

- **对话选项截断**：审计按“行首 A–E”切选项，q377 只截到问句、q379/q381 只截到甲；
  作者稿按 p196–p199 原稿补回对方回答。`findOptionSpillover` 抓不到“后续行被截断”，
  这类题仍需人工对扫描页。
- **原稿只有 A–D**：q379/q381 是四选项题，不是缺 E；不要按“少于 5 项”判成截断。
- **同题重复**：q345↔q336、q347↔q263、q308↔q016、q309↔q095 按原稿计题。
- **3 题页**：第 6–10 章有 7 个 3 题页（c6-p1 / c6-p3 / c8-p1 / c8-p3 / c9-p3 /
  c10-p3 / c10-p4），原因是章节题量少且每页保留 1–3 张原稿；未拆散题组凑 4 题。
- **p77 / p83 图片页**：审计曾把前后页题干/选项串在一起（q144/q154/q175），
  已按原稿修复；另有 3 道未编号完整题只做静态补录，不改变 164 题基线。
- **quiz 页题量差异**：第 2 章 53 题 / 7 页（6–9 题/页），未强行压到每页 4–6 题；
  第 3 章 p1 总论 0 题、p4 加更 2 题、p12 3 题 + 6 个 accordion，均按原稿结构保留。
- **原稿块位置**：跨页题的选项页可能落在相邻教程页，`source` 标真实起止页；
  原稿块按题干起始页分配。
- **内容只在本机**：`content/lunzheng/` 除作者稿/README/canonical-map/
  question-inventory 外全部 gitignored；不提交 PDF、assets、ocr、pages。

---

## 20. 图形推理（刘义恒）· 第五个教程（M14）

### 20.1 注册表与路由

`packages/tutorial/src/registry.ts`：

| 项 | 值 |
|---|---|
| key | `tuxing` |
| 内容目录 | `content/tuxing` |
| 标题 / 副标题 | 图形推理 · 命题思维（刘义恒） / 判断推理 · 7 讲 + 3+3 判定树 |
| 报告模块 | `判断推理` |
| 路由 | `/tutorials/tuxing` |
| manifest key | `tuxing/liuyiheng-tuxing` |
| 进度 / UI key | `kg:tutorial:v1:tuxing` / `kg:tutorial:v1:tuxing:ui` |
| 默认页 | `tuxing-c1-p0` |

`packages/tutorial/src/tuxing-keypoints.ts`：36 页 → **26 条唯一路径**，从
`判断推理 > 图形推理` 的父节点到平移/旋转/翻转、样式、属性、数量、特殊规律、
空间类等叶子；全部存在于 `keypoint_catalog`，由 TX-18 校验（不硬造叶子）。
`asset-url.ts` 增加 `tuxing: "/tutorials/tuxing"`；`Figure` / `ZoomableImage` /
`QuestionCard` / `RichText` / `HintHighlight` / `DataTable` 统一接收 `tutorialKey`。

### 20.2 源与页码

| 源 | 页数 | 页码规则 | 用途 |
|---|---:|---|---|
| `2027判断推理-理论实战讲义（下）图推命题思维.pdf` | 136 | **印刷页 = PDF 页 − 4** | 正文、答案页、思维导图 |
| `（完）27刘义恒图推理论命题思维个人笔记_压缩版.pdf` | 171 | **印刷页 = PDF 页 − 3** | 口诀、优先级、易错点转写 |

- 正文印 001–103；答案页印 104–105；思维导图印 106–107、131–132。
- `pages[].printedPage` 是印刷页，`pages[].pdfPage` 是 1 基 PDF 页；
  `source-pages.json` 覆盖印 1–132。
- 讲义无文本层，题干/选项/解析全部是嵌入位图；笔记每页一张整页扫描图，
  只用于转写，不直接当题面。

### 20.3 数据基线（manifest 为准）

| 项 | 值 |
|---|---:|
| 已导入页面 | **36 / 36** |
| 内容块 | **427** |
| 互动例题 | **161** |
| 图片选项 / 文字选项 | **134 / 27** |
| 4 选项 / 5 选项 | **161 / 0** |
| 表格 | **28** |
| 图片引用 / 唯一文件 | **725 / 723** |
| 未知块 / 缺失资源 | **0 / 0** |

章页数 / 题数：第 1 讲 8/17、第 2 讲 5/19、第 3 讲 3/16、第 4 讲 9/42、
第 5 讲 2/10、第 6 讲 7/57、第 7 讲 2/0。161 = 160 编号例题 + 1 未编号例题
（印25 面板左侧 `【例题】`，答案 A，`red-pen+logic`）。
inventory 资产 710 条（160 stem + 536 选项图 + 14 解析图）；教程另用 16 张章末导图，
manifest 725 条引用 / 723 唯一文件（2 处复用）。

### 20.4 作者管线

```bash
# 1) 提取：渲染 + OCR + 切图 + 题库
python3 scripts/pdf/extract-tuxing.py --sample   # 印 5/23/24/25/27/44/51/71/91
python3 scripts/pdf/extract-tuxing.py --body     # 印 1–103 正文
python3 scripts/pdf/extract-tuxing.py --check    # 只校验已有产物

# 2) 审计：题库/资产/OCR 泄漏
node --experimental-strip-types scripts/audit-tuxing.ts --check

# 3) 作者稿 src/*.json → pages/outline/manifest
npm run tutorial:build:tuxing -- --all

# 4) 验收
npm run tutorial:verify -- --tutorial tuxing
```

```mermaid
flowchart LR
  A[讲义 136 页 + 笔记 171 页<br/>本地 PDF，gitignored] --> B[scripts/pdf/extract-tuxing.py<br/>250dpi + Tesseract chi_sim]
  B --> C[content/tuxing/<br/>source / render / ocr / assets<br/>question-inventory.json / exceptions.json]
  C --> D[作者稿 src/*.json<br/>36 页 + 161 题 + 解析]
  D --> E[scripts/build-tuxing.ts<br/>36 页 PLAN + 门禁]
  E --> F[pages/*.json + outline.json + manifest.json]
  F --> G[apps/web<br/>/tutorials/tuxing/...]
  G --> H[localStorage<br/>kg:tutorial:v1:tuxing]
```

**读写边界**：`content/tuxing/` 除 `src/`、`README.md`、`answer-key.json`、
`question-inventory.json`、`qa-crops.md`、`exceptions.json`、`crop-overrides.json`、
`source-pages.json` 外全部 gitignored；`assets/`、`render/`、`ocr/`、`pages/`、
`outline.json`、`manifest.json`、PDF 不入库。运行时不需要 Python / Tesseract。

### 20.5 五图裁切、override 与例外

1. 250dpi 渲染整页；Tesseract `chi_sim --psm 6` 定位 `【例N】` 标题。
2. 题目图形是嵌入位图；选项行有稳定竖线边框：列投影出 5 条竖线 = 4 格、
   6 条 = 5 格，按竖线切格；像素只取嵌入图，不含矢量标签/红笔。
3. 题干优先取同一复合图的上带；分块题干取选项块上方的块；都没有才回退整页渲染。
4. 解析图只取「◆破解出题者『小心思』」面板内的嵌入图；没有该面板就不生成，
   避免把方法图（如印24 黑白运算）误裁成解析。
5. 文字选项（分组分类）走 `optionKind: "text"`，直接使用 inventory 的
   `options[].text`，不硬造选项图（全量 27 题）。
6. 特殊布局写 `crop-overrides.json`（数据驱动，不硬编码）：
   - `quad`：2×2 选项（印27 例12）；
   - `parts`：选项在题干上方（印91 例9）；
   - `text-options`：文字选项；
   - `row`：选项行跨带/细条；
   - 显式 page bbox：`p074-q01`、`p089-q02`、`p099-q01`、`p079-q01/q02`、
     `p093-q01` 等（M14.4 共 6 处）。
7. 例外全部写 `exceptions.json`；当前 **56 条 resolved / 0 open**：
   `layout-row 19 / layout-text-options 27 / cross-page 5 / layout-quad 2 /
   layout-parts 1 / left-right 1 / no-stem 1`。

**no-stem 例外（1 条）**：印84 例13 题干是纯文字，只裁 4 个选项；
inventory `tuxing-p084-q01` = 教程块 `tuxing-c6-p2-q08`，`_noStemAllowed`。

### 20.6 答案口径与白名单

- `answer-key.json`：`sections[].topics[].ranges[]` 共 160 条编号答案（印 104–105
  人工转录），每个 range 校验 `answers.length === to - from + 1`；
  `specialAnswers[]` 单独 1 条：印25 未编号题，答案 **A**，`red-pen+logic`。
- TX-19 白名单严格一条：
  `tuxing-c2-p4-q01`（inventory `tuxing-p025-q01`）= `red-pen+logic`，
  `answerNote` 非空；其余 160 题必须 `answer-key`。
- **网站只作设计参考**：`learn.shanganla.vip` 仅参考页面组织、题目卡与解析格式；
  未读 API、未导出 72 题答案、未绕过 401、未复制网站正文/解析/图片。
  因此不生成 `qa-website-answers.md`。

### 20.7 校验、E2E 与证据

- `TX-01..17`：复用 TUT 17 条内容检查（manifest、块、答案、表格、KaTeX、
  图片、sectionNav、cta、material、未知块、missingAssets）。
- `TX-18`：36 页 / 26 条路径全部在 `keypoint_catalog`（含父节点）；
- `TX-19`：161 题答案来源与唯一 red-pen 白名单；
- `TX-20`：161/161 题 `title` 带「讲义印N」+「笔记PN」；
- `TX-21`：题干/选项/解析补充图完整，0 缺失；
- `TX-22`：36/36 页 `sectionNav + key-point + tip`。
- `npm run verify -- --only=TX` → **22/22**；全量 `npm run verify` → **216/217**，
  唯一失败是 RPT-07 排名百分位基线漂移（未改断言）。
- `npm run e2e:tuxing`（CDP，不引依赖）：**135/135 断言 / 17/17 步**。覆盖
  `c1-p3` 图片选项答错→提交→解析 5 段+解析图→单题重做→答对反馈、`c2-p5` 文字选项、
  `c3-p2` 12 题整页重做（answers 清空 / aria-pressed 0 / 解析收起）、
  `c2-p4` 第161题（A / red-pen+logic / 解析图）、`c6-p2-q08`（无题干图、4 张选项图）、
  题干图放大 Esc、390/768/1440 无横向溢出、localStorage `kg:tutorial:v1:tuxing`；
  所有图片 `naturalWidth>0`，网络 0 个 4xx/5xx。
- 响应式：36 页 × 390/768/1440 = **108/108**；`screenshots` 全路由
  **174/174**（含 `c1-p3`/`c3-p2`/`c6-p7`）；`a11y` **56 页 / 0 对比度失败 /
  0 图片缺 alt / 0 无名控件**。
- 证据：`dashboard/docs/evidence/m14.5/{e2e,responsive,screenshots,a11y}.json`
  （45MB WebP 不入库，JSON 足够；`t14-tuxing/README.md` 做索引）。

### 20.8 全局响应式与图片选项修复

- **M14.4 `clampMaxWidth`**：`apps/web/src/lib/media.ts` 新增
  `clampMaxWidth(value) => min(value, 100%)`，接入 `Figure` / `ZoomableImage` /
  `QuestionCard` / `RichText` / `HintHighlight` / `DataTable`。修掉 768 下
  52rem/44rem `maxWidth` 造成的横向溢出；作者稿原始值未改，M14.1 版式未改。
- **M14.5 空数组修复**：图片选项的作者稿写法是 `text: []`，`question-card` 原判定
  只认 `undefined` / 空字符串，导致 134 道图片选项全部走单列文字布局、M14.1 的
  2×2/4 列网格未生效。现在 `text: []` 也视为“无文字”，图片选项恢复网格；
  未改作者稿、资产、CSS。

### 20.9 已知限制

- 网站只覆盖前 4 讲，第 5–7 讲无网站对照；网站 401，未做 72 题答案核对。
- 站点式 `mind-map` / `checklist` 未实现，章末导图用 `media`、口诀/优先级用 `key-point`。
- 选项图不做独立放大，避免与选中/提交交互冲突；只有题干图与解析补充图可放大。
- 评论/标注重点未做；`block-note` 只做本地笔记。
- `RPT-07` 实际 `397028/12535106 = 3.1673%`，期望 `3.1569% ±0.01pt`，差 `0.0104pt`；
  只监控，不改断言/指标代码。
- `p084-q01` no-stem、`p025-q01` red-pen+logic 各只有 1 题，无法按“至少 2 题”抽检。
- `layout-row 19`、`cross-page 5` 等 56 条例外已 resolved；新增复合/跨页/文字选项
  布局仍需逐页看原图。

---

## 21. 教程学习体验升级（M15.1–M15.4，2026-10-29）

### 21.1 本地进度 schema v2 → v3（key 不变）

- 存储 key 仍为 `kg:tutorial:v1:{tutorialKey}`；UI key 仍为 `kg:tutorial:v1:{tutorialKey}:ui`。`v1` 只是稳定键名，不因内部 schema 升级而变化。
- 内部新增 `schemaVersion: 2`、`lastVisitedAt`、`attempts`、`drafts`；`answers` 仍是当前已提交状态。重做只清 `answers` / `drafts`，`attempts` 最多保留最近 20 条。
- 旧数据迁移：没有 `schemaVersion`（或不是 2）时按 v1 读取；`answers` 每个 block 补一条 `attempt: 1`，保留原 `choice/correct/at`；已 v2 不重复补。`pages/bookmarks/favorites/notes/annotations` 原样保留；坏 JSON/坏字段逐项回退，不整包清空。
- **M34.1 起 schema v3**：新增 `errorTags`（5 标签，缺省为空）与可选 `durationMs`（只收 `(0,30min]`）；v1/v2 读入后统一返回 v3，其余字段原样。`attempts` 截断改为“第 1 条 + 最近 19 条”，`firstAttemptSamples` 标记首答是否可追溯（旧 v2 已被截断到最近 20 条的块不冒充首答）。
- **M34.2 起调度**：`reviewDueAt`（错→立即；对 streak 1/2/≥3→+3/7/14 天）、`isReviewDue(dueAt ≤ now)`；复习集合拆 `due` / `scheduled`，`pending` 保留兼容。错因不参与正确率与调度。
- 纯函数在 `apps/web/src/lib/tutorial-learning.ts`，单测 `tutorial-learning.test.ts` 覆盖空数据、v1/v2→v3、durationMs、首答保留、调度边界、错因容错、重做保留、损坏 JSON、续学回退、复习 orphan。

### 21.2 教程首页成为学习中心

- `app/(dashboard)/tutorials/page.tsx` 只做 RSC：`buildTutorialLearningCatalog()` 从真实 index + pages 投影轻量目录（页序、章组、block id/type/title/source），不传题干、答案、解析、OCR。
- `TutorialHome` 客户端读取多教程 localStorage：ready 前显示 skeleton，不先显示假 0。首屏顺序为标题说明 → 继续学习主卡 → 教程卡片 → 复习与回看/导出 → 内容信息折叠区。
- 续学：有效 `lastPageId` 直达；失效回退 `defaultPageId` 并提示；无记录时第一套可用教程显示“开始学习”。旧数据没有 `lastVisitedAt` 时用 `pages.readAt` 作为次级依据。
- 指标口径（M34.1）：已读页=`pages` 键数，分母 `importedPages`；已答例题=至少一次 attempt 的唯一 `example-reveal`；首答正确率=首条 attempt 正确 / `firstAttemptSamples`；最近答对率=最近一条 attempt 正确 / 已答；两者都显示 n，n=0 显示 `—`；待复习=dueAt ≤ now 的互动块，已排期=dueAt > now；`accuracy` 仅作最近答对率的兼容别名。argument blocks 不进例题正确率分母。
- 首页（M34.2）：阅读条与练习条分开；`今天待复习 N 题` + 次级 `已排期 M 题`；按钮为“继续上次第 N 页”。复习中心 Tabs：待复习 / 已排期 / 收藏题目 / 我的笔记 / 页面书签；每条显示到期/下次文案与错因，没有错因显示“未记错因”。
- 申论方法论页的“最近答错”用 `latestWrongCount`（旧口径），不跟随 due 调度；只有 6 个行测教程走 due/scheduled。

### 21.3 答题、草稿与复习中心

- 选项排除改为 `excludedKeys` 多项：文字/图片统一，至少保留一个候选；被排除项不能选择，取消排除后恢复；未提交选择/排除写 `drafts`，刷新恢复，提交后清空。
- 图片选项拆成“选择 / 排除 / 放大”三个兄弟按钮，不嵌套 `button`；`image-lightbox.tsx` 提供独立遮罩、Esc 关闭、Tab 焦点锁和关闭后焦点恢复，不改变 choice/exclusions。
- 灯箱按原图宽高比计算显示尺寸：小图最多放大 4 倍（视口不足时按可用空间），大图等比缩到 390/1280 等视口内；不拉伸、不裁切、不横向溢出。实测 1280 下 94×98 缩略图放大到 374×390，390 下到 356×371。
- 每次提交追加 attempt；单题/整页重做只清当前 answers/drafts。整页重做有二次确认，文案明确“历史答题、笔记、收藏和批注都会保留”。
- 本页状态显示当前已答 x/y、待答、最近答错与“下一未答”；无互动题显示“本页无互动题”，不出现假操作。
- `/tutorials/review` 提供待复习/收藏题目/我的笔记/页面书签四视图，支持教程筛选；待复习按每 block 最近 attempt 判定，答对后离开队列；无法定位的旧 page/block 单列“无法定位（保留本地记录）”，不生成死链、不自动删除。

### 21.4 阅读器导航与移动端

- ≥1536 右栏改为真实 `sectionNav`：`section-rail.tsx` 做 scrollspy、当前小节高亮、本页学习状态、下一未答与上下页；<1536 不出现第三栏，顶部横向导航保留。
- 页头只保留标题/副标题/intro；块数、快照、报告来源/n、章节 badge 收进“学习数据与来源”折叠区。
- 移动工具条主操作收为目录、页码/进度、搜索、书签、更多；字号、禅模式、整页重做进入“更多阅读设置”面板。主要触控目标约 44×44px。
- 搜索弹窗、移动目录、更多面板均补齐 Tab 焦点锁、Esc 关闭、关闭后焦点回触发按钮；图片灯箱同样处理。
- `reader.css`：正文 16px、页标题 24px、小节标题 20px，保留四档字号缩放；未改全局 CSS。
- 目录：已读文案统一为“已浏览”，组头显示真实已浏览进度，既有粉笔 badge 未删未混算；维护命令收进“内容信息”折叠区。

### 21.5 验证与证据

```bash
npm test                                   # 185/185
npm run typecheck
npm run build                              # Next 16.4.2，23 个静态/动态路由
npm run tutorial:verify -- --tutorial all  # 五教程各 17/17
npm run verify                             # 222/223，仅 RPT-07 外部漂移
npm run verify -- --only=M15               # 5/5
npm run e2e:tutorial-learning -- --base=http://127.0.0.1:3108 --out=docs/evidence/m15/e2e.json
npm run e2e:tuxing -- --base=http://127.0.0.1:3108 --out=docs/evidence/m15/e2e-tuxing.json
npm run e2e:xingshi -- --base=http://127.0.0.1:3108 --out=docs/evidence/m15/e2e-xingshi.json
npm run e2e:lunzheng -- --base=http://127.0.0.1:3108 --out=docs/evidence/m15/e2e-lunzheng.json
npm run check:tutorial-responsive -- --tutorial ziliaofenxi --pages ziliaofenxi-c9,ziliaofenxi-c17,ziliaofenxi-c1-p1 --viewports 390,768,1024,1280,1440,1536 --out docs/evidence/m15/responsive-ziliaofenxi.json
npm run check:tutorial-responsive -- --tutorial yanyu --pages yanyu-c1-p1 --viewports 390,768,1024,1280,1440,1536 --out docs/evidence/m15/responsive-yanyu.json
npm run check:tutorial-responsive -- --tutorial tuxing --pages tuxing-c3-p2 --viewports 390,768,1024,1280,1440,1536 --out docs/evidence/m15/responsive-tuxing.json
npm run check:tutorial-responsive -- --tutorial lunzheng --pages lunzheng-c2-p6 --viewports 390,768,1024,1280,1440,1536 --out docs/evidence/m15/responsive-lunzheng.json
npm run screenshots -- --base=http://127.0.0.1:3108 --only=tutorials,tutorials-review,tutorials-lunzheng-c2-p6 --viewports=390,768,1440 --out=docs/evidence/m15/final
npm run a11y -- --base=http://127.0.0.1:3108 --out=docs/evidence/m15/a11y.json
```

结果：新 E2E **119/119 断言 / 11/11 步**（含图片灯箱 390/1280 真实尺寸断言）；既有 `e2e:tuxing` **234/234 / 28/28**、`e2e:xingshi` **273/273 / 25/25**、`e2e:lunzheng` **188/188 / 16/16**；`check:tutorial-responsive` 的 yanyu/tuxing/lunzheng 各 **6/6**，资料分析 c17/c1-p1 各 **6/6**，图片页 390/1280 **2/2**；a11y **60 页 / 0 对比度失败 / 0 图片缺 alt / 0 无名控件 / 0 重复 id**（minNormal 4.55）。证据在 `dashboard/docs/evidence/m15/`。

### 21.6 已知限制

- `check-tutorial-responsive` 对 `ziliaofenxi-c9` 的 `errorText` 使用 `/404/` 匹配正文；c9 题目数据含“4041.7 亿元”，会把正常页误判为错误页。实际六档 `scrollWidth===innerWidth`、offenders=0、broken=0；未改该脚本既有判定语义，单列说明。
- 复习中心第一轮只有教程筛选，没有章/组筛选；orphan 只展示不删除；不提供批量清空。
- 不做进度 JSON 导入/恢复、跨设备同步、跨 Tab 合并、localStorage 配额可见提示（留 M15.6）；不做错因标签、信心评分、间隔复习（留 M15.7）；不做全局搜索升级（留 M15.5）。
- 多 Tab 同时写同一 key 仍可能最后写入覆盖；第一轮不声称解决，也不因此清数据。
- M15.1 的手动浏览器验证曾使用 OpenCode 内置浏览器；正式 E2E 全部使用临时 Chrome profile，未读写日常浏览器进度。

---

## 22. 数量关系（小P）· 第六个教程（M17）

### 22.1 注册表与路由

`packages/tutorial/src/registry.ts`：

| 项 | 值 |
|---|---|
| key | `shuliang` |
| 内容目录 | `content/shuliang` |
| 标题 / 副标题 | 数量关系（小P） / 数量关系 · 13 讲 |
| 报告模块 | `数量关系` |
| 路由 | `/tutorials/shuliang` |
| manifest key | `shuliang/xiaop-13` |
| 进度 / UI key | `kg:tutorial:v1:shuliang` / `kg:tutorial:v1:shuliang:ui` |
| 默认页 | `shuliang-c1-p0` |

`packages/tutorial/src/shuliang-keypoints.ts`：13 讲 48 页 → 37 条唯一路径
（`数量关系`、`数量关系 > 数学运算`、不定方程普通/方程组、和差倍比、经济利润、
统筹规划、工程问题/工程问题-其他、行程问题普通/相遇追及/流水行船/火车过桥/
平均速度/行程问题-其他、溶液问题/两溶液混合/多溶液混合/溶液问题-其他、
最值问题最不利构造/构造数列/多集合反向构造/非典型最值、排列组合基础/相邻/
不相邻/同素分堆/环形/错位/其他、概率给情况/给概率/其他、周期余数/其他、
星期日期）。全部路径已核对 `keypoint_catalog`，SL-18 守住。

### 22.2 源、页码与资产

- 源：小P 27 数量关系理论课笔记，**13 份笔记 / 144 页** + 3 份干净讲义（28 页）+
  1 份课后解析（3 页）。17 个文件 sha256 与任务书附录 A 一致。
- `source-pages.json` 只映射 13 份笔记的 144 页；页码为 13 册累计页序 1–144。
  讲义只用于第 1/3/4 讲文字校对（`7070` / `1212` 伪影必须对照原稿图清理）；
  课后解析只有答案+解析、没有题干/选项，只作校对，不做题卡。
- 资产：`assets/{sha256}.jpg` 250dpi/q88；`ocr/pNNN.json` 为 Vision OCR。
  `source/`、`assets/`、`ocr/`、`pages/`、`outline.json`、`manifest.json` 不提交；
  作者稿、README、source/source-pages/audit/question-inventory 用 `git add -f` 跟踪。

### 22.3 数据基线（manifest 为准）

| 项 | 值 |
|---|---:|
| 计划页 | 48（13 讲） |
| 已导入页 | **48 / 48**（13 讲） |
| 内容块 | **747** |
| 互动例题 | **178**（178/178 `answerVerified`） |
| 原稿 `pdf-page` | **144**（pp.1–144 各一次） |
| 公式 / 表格 / 图片 | 60 / 3 / 144 |
| 未知块 / 缺失资源 | 0 / 0 |

页数：c1 5（含导学）、c2 3、c3 3、c4 4、c5 4、c6 4、c7 3、c8 4、c9 4、c10 2、c11 3、c12 5、c13 4。
逐页题数：c1 `0/4/8/4/3`、c2 `7/6/14`、c3 `6/6/5`、c4 `6/3/5/7`、
c5 `3/3/3/2`、c6 `3/3/3/2`、c7 `3/3/2`、c8 `3/3/2/3`、
c9 `3/3/3/3`、c10 `3/3`、c11 `3/3/3`、c12 `3/3/3/3/2`、c13 `3/3/3/3`。
178 道是「已入选题」，不是 pp.1–144 全部例题：`question-inventory.json`
的 `pageAudit` 覆盖 pp.1–144 共 **326 条记录 / 325 个不同例**（178 导入 + 147 保留，其中 2 条 needs-review；另 1 条 p39 重复）。

### 22.4 作者管线

```bash
cp 17 个源文件 → content/shuliang/source/    # 先复制，再算 sha256
npm run tutorial:audit:shuliang -- --check   # 144/144 asset+ocr
node content/shuliang/gen-inventory.mjs      # question-inventory.json
node content/shuliang/gen-c1.mjs             # 作者稿 src/*.json
npm run tutorial:build:shuliang -- --all     # pages/outline/manifest
npm run tutorial:verify -- --tutorial shuliang
```

管线：PDF → 250dpi 渲染 + Vision OCR → `question-inventory.json` →
`gen-cN.mjs` → `src/*.json` → `build-shuliang.ts` → `pages/outline/manifest`。
`gen-lib.mjs` 按 `printedPage` 取 `source-pages.json`，`pdfPage()` 写
`pageNumber=printedPage`；`inventoryQuestion()` 按 `tutorialBlockId` 取题，
避免题干/答案在生成器与题库两处漂移。

### 22.5 答案口径

- 统一 `answerSource: "解析原文+复算"`，`answerVerified: true`；
  SL-19 只允许这一种来源，不允许 `logic-only` / `red-pen+logic`。
- 先读印刷「所以选择 X」，再按题干复算；冲突时标 `needs-review`，不猜、不导入。
- 当前 1 条 `needs-review`：p2 夜光灯。印刷解析写「选择 B」，但 B=31 不是 4 的倍数，
  复算 A=32，手写批注也标 A；按规则未导入。
- 每题 `source` 必须带 `原稿 pN` / `pp.N–M`，SL-20 校验 1–144。

### 22.6 SL 校验

- `SL-01..17`：复用 TUT 17 条内容检查（manifest、块、答案、表格、KaTeX、
  图片、sectionNav、cta、material、未知块、missingAssets）。
- `SL-18`：48 个已导入页 / 37 条路径全部在 `keypoint_catalog`，且已导入页都有精确映射。
- `SL-19`：178/178 题 `answerVerified=true` + `answerSource=解析原文+复算`。
- `SL-20`：178/178 题 `source` 带原稿页码，范围 1–144。
- `SL-21`：48/48 页 `sectionNav + key-point + tip` 齐全。
- `SL-22`：48/48 时要求原稿 1–144 各一次；当前 144 页各一次。
- `npm run verify -- --only=SL` → **22/22**；全量 `npm run verify` → **245/245**
  （223 条既有 + SL 22）。

### 22.7 验收与证据

```bash
npm run tutorial:audit:shuliang -- --check   # PASS 144/144
npm run tutorial:build:shuliang -- --all     # 48/48 页；178 题；144 原稿
npm run tutorial:verify -- --tutorial all    # 六教程各 17/17
npm run verify -- --only=SL                  # 22/22
npm run verify                               # 245/245
npm test                                     # 186/186
npm run typecheck && npm run build
npm run check:tutorial-responsive -- --tutorial shuliang --pages all
# 48 × 390/768/1440 = 144/144
```

- 响应式：48 页 × 390/768/1440 = **144/144**，`scrollWidth===innerWidth`，0 破图。
- E2E：`npm run e2e:shuliang` **65/65 断言 / 14/14 步**；包含 c2-p3 新补录题 q05、c4-p4 原稿灯箱、c13-p4 CTA、三档响应式与 localStorage。
- 截图：`/tutorials` + c1-p0 / c5-p3 / c8-p1 / c11-p2 / c13-p3 × 三档 = **18/18**。
- a11y：**72 页 / 0 对比度失败 / 0 图片缺 alt / 0 无名控件 / 0 重复 id**（minNormal 4.55 / minLarge 5.22）。
- 抽检：最终 20 题（10 道 M17.5a 补录 + 10 道既有题）**20/20**。
- 证据：`dashboard/docs/evidence/m17-full/`（`build.json`、`verify.json`、`e2e.json`、`responsive.json`、`screenshots/`、`a11y.json`、`spot-check.json`、`README.md`）。

### 22.8 已知限制

- M17.5 后 48/48 页、144 原稿各一次、178 题，`tutorial:verify` **无 partial**。
- 题库 `pageAudit` 覆盖 326 条记录 / 325 个不同例，但只导入 178 道；其余 147 条保留原稿页，
  不等于已验收。M17.5a 只补了 pp.1–39 的 35/36 条；p17 例2 原稿无选项，保留 deferred。
- **needs-review 2 条**：p2 夜光灯、p135 实习生分配；都不导入。
- c2-p3 现有 14 题，已加顶部分组 tip + 6 项 sectionNav；仍是全教程最长的一页。
- c2-p3 按 PLAN 覆盖 pp.18–22 共 5 张原稿，超过模板建议的 1–4 张；为保证
  pp.1–39 不重复，暂不拆页。
- 第 9–13 讲按原稿实际内容调整了页码边界（页面 id 不变）：c9 86–89/90–92/93–95/96–98、
  c10 99–102/103–106、c11 107–109/110–112/113–116、c12 117–120/121–124/125–127/128–130/131、
  c13 132–135/136–138/139–141/142–144；pp.1–144 仍各一次。
- `audit-shuliang.ts` 的 README 模板已同步 1–144 / 48 页 / 178 题。
- 课后解析没有题干/选项，不能据解析反推题干；需要成页时让用户补题目 PDF。
- 仅本机个人学习；不公开、不分发、不商用，assets/source/pages 不提交。

## 23. 申论（2025 江苏 A）· 第七个教程（M18）

### 23.1 注册表与路由

| 项 | 值 |
|---|---|
| key | `shenlun` |
| contentDir | `content/shenlun` |
| basePath | `/tutorials/shenlun` |
| moduleName | `null`（没有行测报告树，不伪造「申论」节点） |
| 页面 | `c0-p0` 导览、`c1-p1…p7` 材料、`c2-p1…p4` 作答、`c3-p0` 全卷复盘 |

阅读页在 `moduleName=null` 时不请求行测上下文、不显示考点 badge；
首页申论卡使用申论专属统计，不出现「最近答对 / 正确率」。

### 23.2 内容与来源

唯一内容源 `packages/tutorial/src/shenlun-bank/source/paper.json`；来源是用户提供的 2025 江苏省考
申论 A 卷（粉笔题库回忆版整理），`sourceKind=recollection`，仅本机个人学习。
M=7 / 段落 46 / Q=4 / R=11 / 内容点 18 / Q4 篇章维度 5 / 证据 33 / P=13，缺口 0。
11 份答案全部 `reviewed=true`，全部粉笔系同源（`referenceGroup=fenbi`），
页面统一标「粉笔系同源 · 同源组 1」，不称官方答案或独立机构共识。

### 23.3 三种块

- `shenlun-material`：材料全文 + 稳定段落锚点；
- `shenlun-practice`：题干、要求、材料快照、全卷 `materialIndex`、参考答案、
  rubric、`questionHash`；
- `shenlun-review`：全卷只读元数据。

`materialIndex` 让跨材料证据（Q4 评分点 4 在资料 6）能跳到准确段落，
不会错改成资料 7。资料 1 的 10 个跨页合并段落锚点由 E2E 逐段核对。

### 23.4 作答、存储与复盘

- key：`kg:shenlun:v1`；草稿 500ms 防抖，页面隐藏/卸载 flush；
- 空答案不能提交；书写态不展示参考答案与复盘；提交后才进入对照自评；
- 内容点 `covered/partial/missed` + 错因 + 备注；大作文 Q4 另有 5 个篇章维度
  `待改进/基本达成/表现较好`；内容点与维度全部有状态才完成复盘；
- 完成复盘后可「针对性改写」或「空白闭卷重做」，新稿记录 mode / 目标条目 /
  基于哪一稿，并独立计时；
- 只有当前 `questionHash + rubricVersion` 的最新 attempt 进入完成统计；
  版本不匹配只保留历史；
- 全卷复盘只取当前版本最新 attempt；未评点与待改进分开，不累计历史；
- orphan（内容更新后旧 questionKey）保留并显式提示；
- localStorage 写失败保留文本、显示错误、提供复制答案；导出 JSON 包含申论草稿/attempt/复盘。

方格引擎只移植 Murphy3569/shenlun-answer-sheet 固定 commit `08c3a63` 的 MIT 纯布局文件，
测试改用 `node:test`；不装 Vitest、不搬 React/PDF/字体。详见 `docs/shenlun-module.md`。

### 23.5 校验与验收

```bash
npm run tutorial:build:shenlun               # 13 页 / 16 块
npm run tutorial:verify -- --tutorial all    # 七教程各 17/17
npm run verify -- --only=SLN                 # 12/12，无 skip
npm run verify                               # 257/257
npm test                                     # 351/351
npm run typecheck && npm run build
npm run e2e:shenlun -- --base=http://127.0.0.1:3108 --out=docs/evidence/m18/e2e.json
# 162/162 断言 / 22/22 步
npm run check:tutorial-responsive -- --tutorial shenlun --pages all \
  --viewports 390,768,1440 --out docs/evidence/m18/responsive.json
# 39/39
npm run a11y -- --base=http://127.0.0.1:3108 --out=docs/evidence/m18/a11y.json
# 82 页 / 0 失败
```

截图：教程首页 + 申论首页 + 导览 + 最长材料 + 代表作答 + 全卷复盘 × 390/768/1440，
共 21/21，证据在 `dashboard/docs/evidence/m18/screenshots/`。

### 23.6 已知限制

- 只有一套卷；不接 AI、不做预测分、不做多试卷题库。
- 参考答案同源，不是独立机构共识；人工复盘没有 Gold/校准。
- 方格不是官方答题纸；不提供 PDF/DOCX 导出或格内直接编辑。
- 只存本机浏览器，无跨设备同步；每题最多 20 次 attempt。
- `SLN-01～11` 在无本机内容时 skip（不是 pass），`SLN-12` 与 Node 测试仍运行。

## 24. 申论方法论（第 8 教程，M18.5）

### 24.1 注册表与路由

| 项 | 值 |
|---|---|
| key | `shenlun-fangfa` |
| contentDir | `content/shenlun-fangfa`（gitignored，可再生） |
| basePath | `/tutorials/shenlun-fangfa` |
| moduleName | `null`（没有行测报告树，不伪造「申论」节点） |
| 页面 | `slm-01` … `slm-17`；默认 `slm-01`，末页 `slm-17` |
| 构建命令 | `npm run tutorial:build:shenlun-fangfa` |

内容源是 `packages/tutorial/src/shenlun-fangfa/course.ts`（唯一事实来源，入库）；
`build.ts` 是纯函数，负责展开 4 章 17 页 outline、生成页序与校验不变量。
`scripts/build-shenlun-fangfa.ts` 只做 IO，写 `content/shenlun-fangfa/`。
与第七教程共用阅读器，但内容、页面 id、进度存储（`kg:tutorial:v1:shenlun-fangfa`）
互不影响。

### 24.2 内容与边界

来源为本地申论训练方法笔记（小马哥 / 白鹭 / 袁东体系），只读参考、全部改写，
不整体复制。✅ 写成规则；⚠️ 标「参考」（就近合并、自拟概括词、条件 / 假设关系、
公文五把钥匙）；❌ 只进「常见误区」并明确不作为规则（3W 十六字方针、按领域归类、
字数 85%–95%、第一句必须总括句）。

16 道自测统一 `source=本教程自测`、`isRealQuestion=false`、
`wrongNotebookEligible=false`；每题 4 选项、答案唯一，不冒充真题。
M19.3 / M19.4 用 Q1–Q4 的题干、参考答案、评分点与 `m1-p4` / `m5-p4` 原文做示范；
`slm-10` 补 Q1 两版同源参考答案对照与 3 道「我该学哪版」自测，
`slm-15` 补 Q4 的 5 个篇章维度映射表。
M18.5d 另修正 4 处口径：客观题只作目标导向补充、6 种开头的第 6 种标注 5.5
补充模板、双主题开头改为结构骨架、范文论证段改标「问题对策型」。

完整说明见 [`docs/shenlun-fangfa.md`](shenlun-fangfa.md)。

### 24.3 数据基线（manifest 为准）

```text
pages 17 / blocks 156 / questions 16 / tables 35
sectionNav 97 / cta-panel 2 / unknownBlocks 0 / missingAssets 0
```

- 4 章：通用方法 5 页、小题方法 5 页、大作文 5 页、训练闭环 2 页。
- 16 道自测分布在 14 页：`slm-10` 有 4 道（自测 8 / 8A / 8B / 8C），
  其余有自测的页各 1 道；`slm-01` / `slm-04` / `slm-13` / `slm-17`
  无自测，以 prose / 表格 / 流程为主。
- `slm-01` CTA → `slm-02` / `slm-06` / `slm-11`；`slm-17` CTA → `slm-01` / `slm-16`。

### 24.4 SLM 校验

`scripts/checks/tutorial.ts` 的 `shenlunFangfaGroup` 复用 `createTutorialGroup`：

- `SLM-01～17`：通用内容检查（outline / manifest / 页加载 / 计数 / id / answer /
  表格 / 公式 / 资源 / sectionNav / CTA / marker / unknown / missing）；
- `SLM-18`：只校验结构——4 章、17 页、默认页 `slm-01`、末页 `slm-17`、
  16 道 `example-reveal`，不校验正文措辞。
- 内容未构建时 SLM 17 条统一 skip，不是 pass；正式验收不允许 skip。

`npm run verify -- --only=SLM` 当前 **18/18**。

### 24.5 验收与证据

```bash
npm run tutorial:build:shenlun-fangfa        # 17 页 / 4 章 / 156 块 / 16 题
npm run tutorial:verify -- --tutorial all     # 8 教程各 17/17
npm run verify -- --only=SLM                  # 18/18
npm test                                      # 362/362
npm run typecheck && npm run build
npm run check:tutorial-responsive -- --tutorial shenlun-fangfa \
  --pages all --viewports 390,768,1440        # 51/51
npm run a11y -- --base=http://127.0.0.1:3108 \
  --out=docs/evidence/m18-5/a11y.json          # 88 页 / 0 失败
```

截图：`/tutorials` + 教程首页 + `slm-01` + `slm-17` × 390/768/1440，共 **12/12**；
证据在 `dashboard/docs/evidence/m18-5/`。`a11y.ts` 增加 3 条路由，
`screenshots.ts` 增加 3 条路由；`check:tutorial-responsive.ts` 的页 id 正则
兼容 `slm-01` 形态。

### 24.6 已知限制

- 自测不是真题，不落盘错题库、不导出、不跨设备同步。
- 没有行测报告树与考点映射；不显示正确率 / 最近答对。
- 不做 AI 批改、建议分、多试卷、遗忘调度。
- 与《申论 · 2025 江苏 A 卷》的联动仅为文案引导，不是自动跳题或自动评分。
- ⚠️ 条目只能作参考，不得在批改或页面文案里升级成硬规则。

---

## 25. 申论学习中心（M19.1–M19.8）

### 25.1 首页与路由

- 首页 `/tutorials` 把 `shenlun` 与 `shenlun-fangfa` 合并成一张大卡「申论 · 方法 + 真题」；
  其余 6 张非申论卡不变，因此首页显示 **7 张卡**。
- 底层 `TUTORIAL_REGISTRY` 仍是 **8 个教程**；hub 不注册、不伪造 `moduleName`，
  `tutorial:verify -- --tutorial all` 继续校验 8 个教程。
- 新路由 `/tutorials/shenlun-hub` 是聚合页：总览、下一步、方法论 17 节、真题 21 页、
  4 周计划、错题本。
- 两个原教程路由 `/tutorials/shenlun` 与 `/tutorials/shenlun-fangfa` 继续可访问。

### 25.2 真题卷 21 页

`/tutorials/shenlun` 页序：

```text
c0-p0
→ c1-p1 … c1-p7
→ [m2-p1 → c2-p1 → r2-p1] ×4
→ c3-p0
```

- `m2-pN`：方法导入，按题型映射 slm-06/07/08/09/11，只读投影 3 个非互动块；
- `c2-pN`：原作答页，`questionHash` / `rubricVersion` 不变；
- `r2-pN`：复盘指引，回本题、回对应方法页、去 slm-16 记录错因；
- 旧 13 页 id 全部保留；`m2/r2` 不计题，作答/复盘分母固定 4。

### 25.3 本机存储

| 用途 | key | schema |
|---|---|---|
| 真题作答/复盘 | `kg:shenlun:v1` | v1（M18 不动） |
| 方法论阅读 | `kg:tutorial:v1:shenlun-fangfa` | v2（M18.5 不动） |
| 错题勾选 | `kg:shenlun-hub:v1:errors` | v1 |
| 4 周计划 | `kg:shenlun-hub:v1:plan` | v1 |

错题勾选 1 次初现 / 2 次复发 / ≥3 次顽固；改归因备注不累加，只有「再次出现 +1」才累加；
H2 已并入 C4，只在 `retiredCodes` 展示。计划 4 周 20 项，跨教程项用 `href`。
详见 `docs/shenlun-hub.md`。

### 25.4 断言与验收

| 组 | 条数 | 说明 |
|---|---:|---|
| SLH | 5 | hub 路由/合并卡/两个存储/下一步动作；始终运行 |
| SLM+ | +5（23） | slm-10 双视角、slm-15 五维、slm-16/17 勾选块、差好对照 ≥4 |
| SLN+ | +6（18） | 21 页页序、新旧页可加载、questionHash、m2/r2 块类型 |

```bash
npm run tutorial:build:shenlun-fangfa   # 17 页 / 157 块 / 16 自测
npm run tutorial:build:shenlun          # 21 页 / 36 块
npm run tutorial:verify -- --tutorial all
npm run verify -- --only=SLH            # 5/5
npm run verify -- --only=SLM            # 23/23
npm run verify -- --only=SLN            # 18/18
npm run verify                          # 291/291
npm test                                # 414/414
npm run typecheck && npm run build
```

### 25.5 响应式、a11y 与截图

- 响应式：真题 21 页 × 390/768/1440 = **63/63**；方法论 17 页 × 3 = **51/51**；
  hub 3/3。`check-tutorial-responsive.ts` 的页 id 正则已覆盖 `m2-p*` / `r2-p*`，
  并新增 `--path` 绝对路由模式跑 hub。
- a11y：50 路由 × 2 主题 = **100 页**，0 对比度失败 / 0 缺 alt /
  0 缺 caption+scope / 0 重复 id / 0 无名控件（minNormal 4.55）。
- 截图：默认输出 `docs/evidence/m19/screenshots/`；全路由 **240/240**
  （80 路由 × 3 档），至少包含 hub、slm-10、slm-16、slm-17、m2-p1、r2-p1。
- E2E：`e2e:shenlun` **162/162 断言 / 22/22 步**，未回归。

### 25.6 已知限制

- 只存本机浏览器；无跨设备同步、无多 Tab 冲突解决、无导入恢复。
- 不计算申论正确率、预测分、AI 分；错题勾选不进入行测错题本。
- 方法导入页的只读投影会进入申论搜索索引，可能与方法论教程重复；
  当前未加搜索排除，见 `docs/backlog.md`。
- 计划跨教程项只做文字链接，不写 `cta-panel.targetPageId`。
- 大作文五维映射是人工自检框架，不是阅卷分值表。

## 26. M22：申论独立入口与题库（2026-11-05）

- `/tutorials` 首页只保留 6 张行测卡；`shenlun` / `shenlun-fangfa` 永久从卡片列表过滤，
  `ShenlunHubCard` / `mergeShenlun` 已移除。
- 侧栏新增一级入口 `{ href: "/shenlun", label: "申论" }`；新路由：
  `/shenlun`、`/shenlun/bank`、`/shenlun/q/[paperId]/[questionId]`、
  `/shenlun/papers(/[paperId])`、`/shenlun/method(/[pageId])`。
- `registry.ts` 的 `shenlun-fangfa.basePath` 改为 `/shenlun/method`，`asset-url.ts`
  同步；`shenlun.basePath` 仍为 `/tutorials/shenlun`（旧 21 页兼容）。
- 方法论阅读进度 key `kg:tutorial:v1:shenlun-fangfa` 不变；错题/计划 key
  `kg:shenlun-hub:v1:errors` / `plan` 不变。
- 题库作者态源在 `packages/tutorial/src/shenlun-bank/source/`；构建产物在
  `content/shenlun/bank/`（gitignored）。`source/paper.json` 是 2025 卷唯一源，
  SLN 夹具、21 页构建与 bank 构建都读这一份，不再保留 `content/` 副本。
- 断言：SLH 5 条（SLH-02 改为首页不再引用 ShenlunHubCard / 只渲染 6 卡；
  SLH-05 改为新 hub 的 KPI 与下一步共用同一份 stats），SBL 8 条（题库产物、
  2025 保真、入口、材料同屏、口径、无占位、旧路由、内容规则），SLN 18 条未动。
- 验收：`e2e:shenlun` 162/162；`e2e:shenlun-bank` 95/95（12 步）；
  响应式 5 路由 × 3 档、a11y 新路由 0 失败、截图 89 路由 × 3 档。
- 已知限制：旧 `/tutorials/shenlun*` 不作显式重定向；计划第 1–4 题/复盘已指向
  `/shenlun/q/jiangsu-a-2025/qN` 与 `/shenlun/papers/jiangsu-a-2025`；`ShenlunHubCard`
  等旧组件待旧 hub 下线后清理。

## 27. M33 内容可信度修复后的计数（2026-11-14）

M33.3/M33.4 只修内容与导航，不改页面 id、路由、存储 key；逐条证据见
`dashboard/docs/evidence/m33/content-qa.md` §8–§9。

| 教程 | 页 | 块 | 题 | 变化 |
|---|---:|---:|---:|---|
| `ziliaofenxi` | 42 | — | 297 | 不变（M33.2 补丁层） |
| `yanyu` | 29 | 370 | **141** | −1：`c1-p2-q05` 原稿断在“可能因为”，降级 prose |
| `xingshi` | 34 | 349 | 154 | +1 覆盖声明 callout；题数不变 |
| `lunzheng` | 78 | 843 | 356 | +8 章末 CTA；7 组重复加 reviewOf；题数不变 |
| `tuxing` | 36 | 427 | 161 | 2 组错图重裁；题数不变 |
| `shuliang` | 48 | 747 | 178 | 余数/周期/行程修正；题数不变 |

- `npm run tutorial:verify -- --tutorial all`：8 教程全部 **22/22**。
- `npm run verify`：**364/408**；44 条失败均为既有 RPT/HIS/SES/ANS/M2/M4 数据漂移。
- 极涡（`yanyu-c4-p2`）、隐私计算（`yanyu-c5-p2`）、数字文化资源（`yanyu-c6-p1`）
  因原稿缺答案/材料/选项，当前为静态说明；block id `yanyu-c4-p2-q04` /
  `yanyu-c5-p2-q04` / `yanyu-c6-p1-q05` 保留，待拿到完整原稿后再补互动。

## 28. 学习闭环 M34.3–M34.4（2026-11-14）

### 28.1 计时

- 题卡首次选择/排除/键盘选择开始计时；提交写
  `durationMs = min(max(1, Δ), 30min)` 到 `attempts`；`answers` 不带时长。
- 提交后显示“用时 42 秒”；旧 attempt 显示“用时 —”；本页状态显示“本页用时”。
- 重做清空 `startedAt`，下次交互重新计时；刷新未提交的计时从头开始。
- 不做建议用时/超时判罚；`parseAttempts` 只收 `(0, 30min]`。

### 28.2 答题卡

- 新组件 `components/tutorial/question-index.tsx`，位于页头标题下。
- 只列 `example-reveal`；argument-structure / argument-sort 只显示
  “另有 M 个互动块”，不混入题目卡。
- 状态按当前 `answers`：未做（重做后也回到未做）/ 正确 / 错误；收藏单独星标。
- 筛选全部/未做/错题；计数与 `summarizePageLearning` 的
  `exampleTotal/exampleAnswered/exampleWrong` 同口径。
- 点击 chip 滚动到 `#tutorial-block-{blockId}` 并聚焦；390 默认折叠。

### 28.3 隐藏提示

- 工具栏桌面端 + 移动“更多”面板各一个开关；持久化 `hideQuestionHints` 到
  `kg:tutorial:v1:{key}:ui`，写回保留 `fontScale` 等字段。
- 默认关闭；开启且未提交时隐藏 `block.title`（所有教程），显示“显示提示”按钮
  （单题临时展开）；提交后恢复。题干/选项/解析不动。
- 纯函数在 `lib/tutorial-ui-preferences.ts`。

### 28.4 考点练习与模块 path

- `moduleKeypointHref(module, path)` → `/modules/{module}?path=...#keypoints`；
  阅读页 badge 旁显示“练这个考点”。
- `lib/module-path-filter.ts`：精确 → `path > ` 前缀 → 无匹配回退全部；
  无匹配页面显示“教程路径未在报告树中找到”。
- `path` 优先于 `branch`；切换 branch/排序/分页/清除时丢掉 `path`。
- 只过滤现有只读 leaves，不新增 DB 查询/迁移；未接触考点区不参与过滤。

### 28.5 全局搜索

- `/api/tutorials/search` 新增 `scope=all`：只搜 `moduleName !== null` 的 6 个
  行测教程；保留 `key` 单教程行为，两者都不传仍默认 `ziliaofenxi`。
- 结果字段加 `tutorialTitle/basePath/blockType/match`；排序
  标题 > 正文 > 解析 > 扫描；同页同 block 去重。
- 弹窗支持范围切换、全部/讲义/题目/原稿筛选、教程→页面→命中分组、
  `<mark>` 高亮、错误与空态分开、最近 5 条按 scope 存。

### 28.6 进度导入

- 新纯函数 `lib/tutorial-progress-import.ts` + 组件
  `import-progress-button.tsx`；首页“导入进度 JSON”与导出并列。
- 信封 `schemaVersion:1`；坏 JSON/坏信封/条目非对象直接失败，不写 localStorage；
  未知 key 忽略并列出；`shenlun` 字段保留但不应用。
- 合并：时间戳较新者胜（相同取本地）、收藏/书签并集、attempts 按 at 去重
  → 保留第 1 条 + 最近 19 条 → 重编号。
- 确认前先下载 `tutorial-progress-backup-YYYYMMDD-HHmmss.json`，再写回并刷新。
- `firstAttemptUntraceable`：可选 v3 字段，parse 检测 `attempts[0].attempt > 1`，
  merge 两侧 union，`firstAttemptSamples` 排除；导入重编号不会把“不可追溯”
  洗成首答。

### 28.7 验证

```bash
npm run tutorial:verify -- --tutorial all   # 8 教程各 22/22
npm run verify -- --only=YAN                # 24/24
npm test                                    # 772/772
npm run typecheck && npm run build
npm run verify                              # 366/410，44 条既有漂移
npm run e2e:tutorial-m34 -- --base=http://127.0.0.1:3109 \
  --out=docs/evidence/m34/e2e-m34.json      # 62/62 · 6/6
npm run e2e:tutorial-learning -- --base=http://127.0.0.1:3109 \
  --out=docs/evidence/m34/e2e-learning-regression.json  # 152/152
```

证据：`dashboard/docs/evidence/m34/{timing-answer-index.md,search-import.md,
migration.md,e2e-m34.json,a11y-m34.json,responsive-*.json,verify-full-m34.txt}`。

---

## 29. 信息架构与视觉升级（M35.1–M35.2）

本节只改「看得懂、扫得快、点得准」，不改教程内容、答案、解析、page/block/question id
与 `TutorialProgress` schema。

### 29.1 首页（`/tutorials`）

- 6 门行测按 `moduleName` 固定分组：资料分析（1）、言语理解与表达（1）、
  判断推理（3：形式/论证/图推）、数量关系（1）；组内 `xl` 两列，以下单列。
- 状态 Badge 优先级：`未导入 > 未开始 > 待复习 > 已学完 > 进行中`。
- 未开始卡只显示 Badge 与课程结构（`N 组 · X 页 · Y 例题 · Z 考点`），
  不显示 `已读 0/0`、`已答 0/0`、构建命令；构建命令只进页面底部唯一
  「内容信息」`<details>`。
- 首页只调用一次 `useTutorialLearning`，读全量 catalog；卡片与 footer 只消费
  6 门行测。footer 的待复习/已排期/收藏/笔记/书签通过 `visibleKeys` 过滤，
  **申论不计入**（`countReviewItemsForKeys` 单测锁定）。
- `estimatedMinutes` 只从 registry 读取；当前 6 门均为 null，UI 不显示、不占位、
  不写「—」，禁止按页数推算。字段保留为未来数据契约。
- 搜索入口复用 `TutorialSearch`，首页默认 `scope=all`，范围选择只显示「全部教程」。

### 29.2 课程详情（`/tutorials/[tutorialKey]`）

- 从 redirect 改为详情页：`PageHeader` + 双进度 + 正确率（n>0 才显示）
  + 章节目录 + 页行 + 来源折叠。
- `N 组` = `index.toc` 顶层且至少含一个已导入页的组数；当前口径：
  资料 14、言语 12、形式 7、论证 11、图推 7、数量 13。UI 统一写「组」，
  不混用「章/讲/箭」。`Z 考点` 取 registry 唯一路径数，不查 DB。
- 页行显示页码、页标题、已读点、书签星标、例题数；上次学习页高亮「上次」。
- `/tutorials/ziliaofenxi` 由动态详情页承接（200、非 redirect）；
  `/tutorials/ziliaofenxi/[pageId]` 仍是阅读页。
- 未知 key 调 `notFound()`；Next 16 PPR 下是 **404 UI**，HTTP 状态可能 200，
  与 `/modules/abc` 一致，不为状态码改渲染模式。

### 29.3 阅读器（M35.2）

- xl+ 工具条主动作只留：目录、搜索、书签、更多。「更多」面板全断点可用，
  包含字号、禅模式、隐藏提示、重做本页、键盘快捷键说明；保留焦点锁、Esc、
  触发点恢复。工具条不再显示 `已浏览 x/y`、`本页 %` 与 compact 学习状态；
  底部 0.5px 阅读进度条保留。
- 本页用时移到答题卡头部（`data-page-duration`），2xl 右栏 `SectionRail`
  继续显示完整学习状态；同一断点不重复出现两份导航。
- 块笔记：`BlockRenderer` 包裹层 `group`；按钮默认透明，
  `group-hover` / `group-focus-within` 显示，`data-saved="true"` 常显；
  `@media (hover:none)` 常显且 44×44。section-heading 与有标题的 prose
  把按钮放进标题行右端，不再压标题文本；存储 key 与笔记结构不变。
- 键盘 `o/z/+/-/←/→/Esc` 保留；移动端不依赖快捷键。

### 29.4 验证（本机真实输出）

```bash
npm run tutorial:verify -- --tutorial all   # 8 教程各 22/22
npm run verify -- --only=YAN                # 24/24
npm test                                    # 784/784
npm run typecheck && npm run build
npm run verify                              # 366/410，仍为 44 条既有数据漂移
npm run e2e:tutorial-learning -- --base=http://127.0.0.1:3109 \
  --out=docs/evidence/m35/e2e-learning.json # 185/185 · 14/14
npm run e2e:tutorial-m34 -- --base=http://127.0.0.1:3109 \
  --out=docs/evidence/m35/e2e-m34.json      # 63/63 · 6/6
npm run a11y -- --base=http://127.0.0.1:3109 \
  --out=docs/evidence/m35/a11y-reader.json  # 148 页 · 0 失败
```

响应式：首页/详情 `12/12`（390/768/1024/1440）；三个阅读页
`15/15`（390/768/1024/1440/1536）。证据：`dashboard/docs/evidence/m35/`。

---

## 30. 题卡密度、视觉 token 与移动端（M35.3–M35.4）

### 30.1 题卡头部与菜单

- 头部保留 **收藏 + 批注 + 更多**；批注是 ⭐ 右侧的铅笔快捷 toggle（`data-question-annotate`，
  `aria-pressed`，方法自测不渲染），笔记、错因、重做、排除选项进 `QuestionActionsMenu`。
  批注编辑层 `z-10`、header `z-20`，批注中仍可从头部点铅笔退出。
- 错因菜单项在「答错或已有错因」时显示（M34 允许答对后修改/清空，不能藏掉）；
  申论（`shenlun`/`shenlun-fangfa`）不显示错因。
- 菜单 `aria-haspopup="menu"` / `aria-expanded`；打开焦点进第一项，Esc 关闭并回触发点，
  Tab 焦点锁；菜单项 44px 命中区。
- 图片选项：图片按钮只开 `ImageLightbox`（`data-option-image`），key 按钮只选中；
  桌面 hover/focus 显示排除图标，移动端走菜单「排除 A / 取消排除 A」，不做长按。
- 提交后操作区只留「回答正确/错误 · 正确答案 X · 用时 xx 秒」+「展开/收起解析」；
  错因面板仍只在答错时自动展开；选项 note、解析正文、判分/attempts/调度未动。
- 隐藏提示在未提交时显示 chip「提示已隐藏 · 显示」，提交后恢复标题。

### 30.2 视觉 token 与公式

- `globals.css` 新增并映射 `@theme`：`--media-paper`、`--table-stripe`、
  `--annotation-ink`、`--formula-positive/base/delta/negative`。
- figure/rich-text/question-card/image-lightbox/hint-highlight 的 `bg-[#F8FAFC]` →
  `bg-media-paper`；PDF `bg-white` → `bg-media-paper`；表格斑马纹 → `odd:bg-table-stripe`；
  教程组件 `rounded-xl`/`rounded-[8px]` → `rounded-card`/`rounded-lg`；
  申论批注 popover 去掉 `shadow-lg`，改用 `border-line-strong` 层级。
- 批注新笔画默认色读取 `--annotation-ink`；旧笔画保存的 hex 不变，`INK_DEFAULT_COLOR` 兜底。
- 公式：KaTeX 不接受 `\textcolor{var(...)}`（实测 ParseError），因此先按原 hex 渲染，
  再把 `mathcolor="#hex"` 与 `color:#hex` 后处理成 `var(--formula-*)`；未知色回退 `var(--ink)`。
  `adaptLatexForDark` 保留为校验兼容的直通函数，HSL 提亮已移除。TUT-10 仍通过。
- 表格：表头 12px/`leading-5`，正文 13.5px；桌面 `py-2`（约 36px），移动端 `py-3`（≥44px）；
  列合并/表头逻辑不变。
- hint 高亮：普通 token 默认无底色；`hintTerms` 默认态只有虚线下划线，hover/focus 命中词才出现
  `<mark bg-accent/25>`；`bg-accent/10` 仅用于 material marker 点选后的激活态。
  `isMarkerActive` 要求 token 真实带 `markerId`，两边同为 undefined 不得激活（M40.7）。

### 30.3 移动底栏与题卡 sticky 行

- 新增 `ReaderMobileBar`（<lg）：固定底部 4 个 48px——目录、答题卡（未答/错计数）、
  上一页、下一页；`env(safe-area-inset-bottom)` 由外层 padding 处理。
- `.reader-mobile-pad` 给正文/PageNav 预留 `4rem + safe-area + 1.5rem`，避免最后一块被遮。
- 题卡操作行 <lg 变 `position: sticky; bottom: calc(4rem + env(safe-area-inset-bottom))`，
  在阅读底栏之上；桌面恢复 static。移动端行内新增「笔记 / 更多」，与头部菜单共用同一组操作。
- 答题卡按钮派发 `kg:open-question-index`，`QuestionIndex` 展开筛选并滚动到答题卡。
- 批注编辑时 `html[data-annotation-active="true"]`，CSS 同时隐藏移动底栏与题卡操作行，
  只留 `AnnotationToolbar`；禅模式隐藏移动底栏。属性名与 editLayer 的
  `data-annotation-editing` 区分，避免 E2E/DOM 选择器串台。

### 30.4 验证

```bash
npm run tutorial:verify -- --tutorial all   # 8 教程各 22/22
npm run verify -- --only=YAN                # 24/24
npm test                                    # 786/786
npm run typecheck && npm run build
npm run e2e:tuxing -- --base=http://127.0.0.1:3109 \
  --out=docs/evidence/m35/e2e-tuxing.json    # 234/234 · 28/28
npm run e2e:tutorial-learning -- --base=http://127.0.0.1:3109 \
  --out=docs/evidence/m35/e2e-learning.json # 185/185 · 14/14
npm run e2e:tutorial-m34 -- --base=http://127.0.0.1:3109 \
  --out=docs/evidence/m35/e2e-m34.json      # 63/63 · 6/6
node --experimental-strip-types scripts/check-tutorial-visual-tokens.ts  # 0 命中
```

本机实测：e2e:tuxing **234/234 · 28/28**、e2e:tutorial-learning **185/185 · 14/14**、
e2e:tutorial-m34 **63/63 · 6/6**；全量响应式 6 教程 **267 页 ×5 档 = 1335/1335**；
详情/review **40/40**、module path **5/5**；screenshots 六档 **606/606**；
a11y **154 页 0 失败**；touch **16 路由 / 462 控件 0 失败**；token gate **0 命中**；
`npm run verify` **366/410**（44 条既有 RPT/HIS/SES/ANS/M2/M4 漂移，失败 ID 与基线一致）；
`npm test` **786/786**；typecheck 0；build 通过。

证据：`dashboard/docs/evidence/m35/{e2e-tuxing.json,e2e-learning.json,e2e-m34.json,
a11y.json,a11y-touch.json,responsive.json,responsive-detail-review.json,
responsive-module-path.json,token-gate.txt,verify-full.txt,screenshots.txt,after-screenshots/}`。
`check-tutorial-responsive --tutorial all` 只指 6 个行测教程；申论走 `/shenlun` 自己的检查。

## 31. 教程精读增强层（M41，2026-11-17）

### 31.1 目标与范围

M41 只做两门薛睿教程的**第 2 章样章**，先把「来源对照 + 分步推演」模板跑通：

| 教程 | 页 | 来源对照 | 分步推演 | 新增细节 |
|---|---:|---:|---:|---|
| 形式逻辑 `xingshi` | 6（c2-p1..p6） | 7 | 8 | 翻译规则表、顺推/逆否对照、补条件表、章末地图/CTA |
| 论证逻辑 `lunzheng` | 7（c2-p1..p7） | 7 | 7 | 一句式/两句式对照、补桥表、必要/充分表、四类不同表、章末地图 |

内容仍然只接薛睿一源；`source-compare.quotes[]` 预留 `sourceName` / `sourceKind`，以后可加程意/老吕/粉笔等 `secondary` 来源，不改 schema。摘录只保留短句（校验上限 80 字，规范建议 ≤60 字），完整上下文看同页 `pdf-page` 扫描。

### 31.2 内容覆盖层（不改生成器）

`src/*.json` 由 `gen-c*.mjs` 生成，直接手改会被覆盖。M41 新增**构建时覆盖层**：

```text
dashboard/content-enhancements/
├── xingshi/manifest.json + xingshi-c2-p1..p6.json
└── lunzheng/manifest.json + lunzheng-c2-p1..p7.json
```

每个文件是「页面 + 操作」，支持：

- `insertAfter` / `insertBefore`：插入新块，id 必须页内唯一；
- `replace`：替换块，必须保持原 block id（sectionNav / 笔记 / 题号锚点不失效）；
- `update`：改顶层字段，不允许改 id/type；
- `remove`：删块；
- `navInsert` / `navRemove`：维护 `sectionNav`；
- `pageUpdate`：改 `intro` / `subtitle` 等页面字段，不允许改 `id` / `blocks`。

`runTutorialBuild` 先读 `src`，再在内存应用覆盖层，再走 `validatePage` 与 `stripAuthorFields`。覆盖层目标不存在直接 fail，不静默跳过。`content-enhancements/` 进 git；PDF/assets/OCR/pages 仍不提交。

### 31.3 两个新块

`source-compare`（RSC）：

```ts
type: "source-compare";
quotes: Array<{
  sourceName: string;
  sourceKind: "primary" | "secondary";
  page: number;                 // PDF 顺序页
  text: string | RawRichParagraph; // ≤80 字
  note?: string | RawRichParagraph;
}>;
ourReading: RawRichParagraphs;
difference?: RawRichParagraphs;
sourceBlockId?: string;         // 必须指向本页 pdf-page
```

`step-drill`（client）：

```ts
type: "step-drill";
steps: Array<{
  id: string;
  prompt: string | RawRichParagraph;
  options: Array<{ key: string; text: string | RawRichParagraph; note?: ... }>;
  answer: string;               // 必须在 options[].key
  explanation: RawRichParagraphs;
}>;
summary?: RawRichParagraphs;
```

交互：逐步单选 → 确认 → 对错/选项 note/解析 → 下一步；最后显示「N 步全对 / 答对 X/N」并可重做。分步草稿写 `drafts[blockId].payload`，完成后写 `answers[blockId]`（choice 为 JSON 数组），进入现有复习排期。计入「互动」，不计入「题数」；页内答题卡仍只列 `example-reveal`。

### 31.4 阅读功能

- **本页原稿侧栏** `SourceRail`：2xl 右栏列本页 `pdf-page` 页码，点击跳原稿块；无原稿页时不渲染。
- **题卡回源** `SourceJump`：从 `source` 解析 `原稿 pN`，跳到本页 `[data-pdf-page-number="N"]`；本页没有该页时显示「本页未附」，不伪造链接。
- **知识速查** `CheatsheetDrawer`：工具栏「速查」打开抽屉，形式逻辑 4 节（翻译/有效推理/矛盾/文氏图），论证逻辑 6 节（结构/二句式/削弱/加强/因果/问法）；Esc / 遮罩 / 关闭按钮退出，关闭后焦点回到触发按钮。

### 31.5 校验与证据

新增：

- `packages/tutorial/src/interactive-blocks.ts` + 单测：`source-compare` / `step-drill` 结构、摘录长度、页码、答案唯一性、编码/判分；
- `scripts/lib/tutorial-enhancements.ts` + 单测：覆盖层读取/应用/失败路径；
- `XSL-23` / `LUN-23`：增强页至少 1 个来源对照 + 1 个分步推演，摘录/页码/sourceBlockId/step-drill 全部合法；
- `npm run e2e:tutorial-enhancement`：阅读功能入口、速查开/关、题卡回源、两页分步推演与刷新恢复。

本机实测（2026-11-17）：

```text
tutorial:verify --tutorial all    8 教程各 22/22
verify --only=XSL,LUN             XSL 26/26 / LUN 25/25
npm test                          900/900
e2e:tutorial-enhancement          37/37 assertions / 9/9 steps
screenshots --only=...            12/12（390/768/1440 × 4 页）
a11y xingshi-c2-p1                0 失败 / minNormal 4.86
a11y lunzheng-c2-p1               0 失败 / minNormal 4.86
```

全量 `npm run verify` **435/436**；剩余一条与本轮无关的 live 漂移：`RPT-07` 排名百分位 22.5794% vs 快照 27.9016%（差 5.3222pt，容差 5pt）。首轮新代码曾命中 `UI-06`（`source-jump.tsx` 直接写 `behavior: smooth`），改走 `lib/motion.ts` 的 `scrollIntoViewSafe` 后通过。未改断言、未伪造数据。

证据：`dashboard/docs/evidence/m41-tutorial-enhancement/{e2e.json,responsive.json,a11y-*.json,390,768,1440}/`。剩余章节按同一模板排入 backlog，不跨轮硬推。

## 32. 教程精读第二批：形式逻辑第 3 章 + 论证逻辑第 3 章（上）（M42，2026-11-17）

### 32.1 范围与计数

| 教程 | 页 | 章节 | 来源对照 | 分步推演 | 构建产物 |
|---|---:|---|---:|---:|---|
| 形式逻辑 | 5 | 第 3 章 判断逻辑真假（c3-p1..p5） | 5 | 5 | 34/34 页；**385 块**；154 题；80 原稿 |
| 论证逻辑 | 8 | 第 3 章 因果推理 p1–p8（c3-p1..p8） | 8 | 8 | 78/78 页；**893 块**；356 题；200 原稿 |

- 形式逻辑第 3 章一次收章：c3-p5 加 `card-grid` 方法地图 + `cta-panel` 到第 4 章。
- 论证逻辑只完成第 3 章的 p1–p8（因果方向、问法、建立联系、多步推理、难题）；p9–p34 留到下一批，p8 加「因果推理（上）方法地图」+ CTA 到 p9，不假装整章完成。
- `xingshi-c3-p4` 原本 prose=0（只有 key-point + 5 题），本次补 5 段「四类必要条件」prose + 方向速查表 + 5 步方向推演。
- 所有新页继续复用 `source-compare` / `step-drill`，短摘录 ≤80 字，标 PDF 页码，`sourceBlockId` 指本页 `pdf-page`；没有改已有题目的答案/题号/解析。

### 32.2 新页覆盖

- 形式逻辑：`xingshi-c3-p1`（第2章 vs 第3章 / 直接对比 vs 代入验证）、`c3-p2`（代入验证 + 矛盾关系表）、`c3-p3`（前真后假 + 四格排除表）、`c3-p4`（必要/充分方向）、`c3-p5`（章末混合自测 + 地图）。
- 论证逻辑：`lunzheng-c3-p1`（因果方向）、`c3-p2`（两种削弱）、`c3-p3`（问法/选项模式）、`c3-p4`（一句式 vs 两句式）、`c3-p5`（建立联系）、`c3-p6`（支持只补桥）、`c3-p7`（多步链）、`c3-p8`（难题三层过滤 + 段末地图）。

### 32.3 校验与证据

新增页面只进 `content-enhancements/{xingshi,lunzheng}/manifest.json`，`XSL-23` / `LUN-23` 自动扩大检查范围：

```text
tutorial:verify --tutorial all    8 教程各 22/22
XSL-23                            11 页增强 / 12 来源对照 / 13 分步推演
LUN-23                            15 页增强 / 15 来源对照 / 15 分步推演
npm test                          900/900
e2e:tutorial-enhancement          89/89 断言 / 21/21 步
screenshots                       12/12（390/768/1440 × 4 页）
a11y xingshi-c3-p2 / lunzheng-c3-p5  0 失败，minNormal 4.86
```

全量 `npm run verify` 仍为 **435/436**，唯一失败 `RPT-07` live 排名漂移（22.5794% vs 快照 27.9016%，差 5.3222pt，容差 5pt）；与本轮内容无关，未改断言。

证据：`dashboard/docs/evidence/m42-tutorial-enhancement/{e2e.json,responsive.json,a11y-*.json,390,768,1440}/`。剩余 82 页（形式逻辑 23、论证逻辑 59）继续按同一模板推进；下一批建议 `lunzheng-c3-p9..p21`。

## 33. 教程精读第三批：论证逻辑第 3 章（中）（M43，2026-11-18）

### 33.1 范围与计数

| 教程 | 页 | 章节 | 来源对照 | 分步推演 | 构建产物 |
|---|---:|---|---:|---:|---|
| 论证逻辑 | 13 | 第 3 章 p9–p21（建立联系综合 → 直接引入他因 → 说利弊 → 两者相比 → 利弊相权 → 做了也白做 → 量变质变 → 剂量题） | 13 | 13 | 78/78 页；**934 块**；356 题；200 原稿 |

- 新增 7 个 `table`、5 个 `compare`、1 个 `tip`；p20（2.3.2.6 结尾）加段末 `card-grid` 方法地图 + `cta-panel` 到 p21；p21 是 2.3.2.7 入口，不做整章地图。
- p9/p11/p16/p19/p21 补了 prose；p19 是最压缩页（12.3 字/题），p16 绝对 prose 最低（69 字）。
- p16/p17 的题干页（p84–85 / p87–88）不在本页 pdf 块内，`source-compare` 未硬挂 `sourceBlockId`，只标 `quotes[].page`。

### 33.2 校验与证据

```text
tutorial:verify --tutorial all    8 教程各 22/22
LUN-23                            28 页增强 / 28 来源对照 / 28 分步推演
npm run verify -- --only=XSL,LUN,UI  58/58
e2e:tutorial-enhancement          141/141 断言 / 33/33 步
screenshots                       12/12（390/768/1440 × 4 页）
a11y lunzheng-c3-p19 / c3-p21     0 失败，minNormal 4.86
npm run typecheck                 0
npm run build                     通过
```

本卡运行 `npm test` 为 **902/902**、全量 `npm run verify` 为 **436/437**；其中 2 条测试与 1 条 YAN 检查来自工作区另一会话未提交的 yanyu 改动，**未纳入 M43 提交**。本卡提交树对应基线为 900/900、435/436；唯一失败仍是 `RPT-07` live 排名漂移（22.5794% vs 快照 27.9016%，差 5.3222pt，容差 5pt），未改断言。

证据：`dashboard/docs/evidence/m43-tutorial-enhancement/{e2e.json,responsive.json,a11y-*.json,390,768,1440}/`。剩余 69 页（形式逻辑 23、论证逻辑 46）继续按同一模板推进；下一批建议 `xingshi-c4 (4) + lunzheng-c3-p22..p30 (9)`，或 `lunzheng-c3-p22..p34 (13)` 直接收掉第 3 章。

## 34. 言语精读增强（M44，2026-11-18）

> 编号说明：开工时 M43 已被论证逻辑第 3 章占用，言语增强改用 M44；证据目录为
> `dashboard/docs/evidence/m44-yanyu-enhancement/`。

### 34.1 范围与计数

本轮只做第 1–3 箭 8 页，先把“原稿对照 + 句间拆解 + 分步推演 + 选项诊断”的模板跑通：

| 箭 | 页 | 来源对照 | 分步推演 | 句间拆解 | 选项归类 | 方法卡 |
|---|---|---:|---:|---:|---:|---|
| 第 1 箭 中心理解（一） | 3 | 3 | 3 | 3 | 1 | 2 table |
| 第 2 箭 中心理解（二） | 3 | 3 | 3 | 3 | 0 | 1 compare + 2 table |
| 第 3 箭 对策类文段 | 2 | 2 | 2 | 2 | 1 | 1 flow + 2 table |

构建产物：29/29 页、**423 块**、141 题、76 原稿、6 个 table、1 个 compare、1 个 flow、3 个 `card-grid`。
新增 8 段“再深一层”prose、8 个“只记一句话”callout；141 题答案、题目 ID、页面 ID 均未改。

### 34.2 单页模板

每页按同一顺序插入：

1. `pageUpdate.intro`：本节目标 + 先修 + 学完能做到什么。
2. `source-compare`：原稿短摘录（≤80 字，标印刷页码）→ 本站解读 → 差异/补充 → 同页 `pdf-page` 锚点。
3. `prose`“再深一层”：原理、适用边界、常见反例。
4. `table` / `compare` / `flow`：方法卡（关联词、行文脉络、选项排除、首句、分述句、对策模式等）。
5. `argument-structure`（`roleSet: "passage"`）：给代表文段逐句标角色，提交后逐句判对错。
6. `step-drill`：3–4 步走完“找中心句 → 提主题词 → 同义替换 → 排干扰项”。
7. 部分页加 `argument-sort`：把选项归入“正确答案 / 一定不能选 / 基本不能选 / 可次选”或“好对策 / 形式对策 / 问题项 / 例子背景”。
8. 章末 `card-grid` + 原有 `cta-panel`；页末 `callout`“只记一句话”。

题目层只做三件事：`source` 追加 `· 原稿 p.N`（启用现有 `SourceJump`）、代表题加 `hintTerms`、代表题 `analysis` 追加“考场路径”。不改答案与选项批注。题卡展示时会把 `· 原稿 p.N` 后缀去掉，页码只由回源按钮显示，避免与按钮重复。

### 34.3 速查与角色集

- `apps/web/src/lib/tutorial-cheatsheet.ts` 新增言语 7 节：3 步走 / 找重点信号 / 行文脉络 / 主题词 / 选项排除 / 语句表达 / 逻辑填空。`CheatsheetDrawer` 自动对 `yanyu` 生效。
- `RawArgumentStructureBlock` 新增 `roleSet?: "argument" | "passage"`；`passage` 角色集为 `topic/background/problem/solution/conclusion/example/explanation/parallel`。缺省仍是 `argument`，形式逻辑/论证逻辑 12 个既有块零回归；新增 2 条单测覆盖混用拦截。
- `checkEnhancementLayer` 的页码口径改为自动检测：`source-pages.json` 有 `pdfPage` 用 PDF 顺序页，否则用印刷页。言语此前没有 `pdfPage` 字段，直接复用 `pdfPageSet` 会把所有来源页码误报为非法。

### 34.4 校验与证据

```text
tutorial:build --tutorial yanyu --all     应用内容增强 8 页；29 页 / 423 块 / 141 题 / 76 原稿
tutorial:verify --tutorial yanyu          22/22
verify --only=YAN                         25/25
YAN-25                                    8 页增强 / 8 来源对照 / 8 分步推演 / 8 句间拆解 / 2 归类互动
npm test                                  902/902
npm run typecheck                         0
npm run build                             通过
e2e:tutorial-enhancement                  179/179 断言 / 42/42 步
screenshots（3 页 × 3 视口）               9/9
a11y yanyu-c1-p1                          0 失败 / minNormal 4.86
check:tutorial-responsive（29 页 × 5 视口） 145/145
```

全量 `npm run verify` 仍为 **436/437**，唯一失败是 `RPT-07` live 排名漂移（22.5794% vs 快照 27.9016%，差 5.3222pt，容差 5pt）；与本轮无关，未改断言。

证据：`dashboard/docs/evidence/m44-yanyu-enhancement/{e2e.json,responsive.json,responsive-all.json,a11y-yanyu-c1-p1.json,390,768,1440}/`。

### 34.5 后续

- 第 4–7 箭 11 页：转折因果、细节判断、语句填空/接语、语句排序。
- 第 8–12 箭 10 页：逻辑填空、并列、多空、总复习。
- 每批只追加 `content-enhancements/yanyu/manifest.json`，`YAN-25` 自动扩大范围；全部完成后可加 `YAN-26`“29 页均有来源对照 + 分步推演”。
- 真正的第二来源（其他老师/粉笔官方解析）需要用户另行提供材料；本轮只接张弓原稿，不伪造 `secondary`。

## 35. 教程精读第四批：形式逻辑第 4 章 + 论证逻辑第 3 章（下）（M45，2026-11-18）

> 编号说明：开工时 M43 已被论证逻辑第 3 章（中）占用，M44 已被并发言语增强占用，
> 本批改用 M45；证据目录为 `dashboard/docs/evidence/m45-tutorial-enhancement/`。

### 35.1 范围与计数

| 教程 | 页 | 章节 | 来源对照 | 分步推演 | 构建产物 |
|---|---:|---|---:|---:|---|
| 形式逻辑 | 4 | 第 4 章 p1–p4（推矛盾原理 → 殊途同归 → 入选名额 → 综合练习） | 4 | 4 | 34/34 页；**399 块**；154 题；80 原稿 |
| 论证逻辑 | 9 | 第 3 章 p22–p30（历史/科技他因 → 其他角度他因 → 前真后假 → 前假后真/假 → 直接举例子） | 9 | 9 | 78/78 页；**961 块**；356 题；200 原稿 |

- 新增 6 个 `table`、3 个 `compare`；`xingshi-c4-p4` 加「第 4 章方法地图」+ 第 5 章 CTA。
- `xingshi-c4-p1` 把推矛盾拆成「假设—推出—对照」三步；`c4-p3` 把名额约束纳入矛盾检查。
- `lunzheng-c3-p22` 历史/科技题各拆「主体—制度/模型—效果」；p25 四种组合表；p27 前假后真/假对照；p28 三种强支持。
- 短摘录 ≤80 字，标 PDF 页码；`sourceBlockId` 只指向本页实际存在的 `pdf-page`。

### 35.2 校验与证据

```text
tutorial:build --tutorial xingshi --all      应用内容增强 15 页；34/34 页 / 399 块 / 154 题
tutorial:build --tutorial lunzheng --all     应用内容增强 37 页；78/78 页 / 961 块 / 356 题
tutorial:verify --tutorial all               8 教程各 22/22
XSL-23                                       15 页增强 / 16 来源对照 / 17 分步推演
LUN-23                                       37 页增强 / 37 来源对照 / 37 分步推演
verify --only=XSL,LUN,UI                     58/58
e2e:tutorial-enhancement                     231/231 断言 / 54/54 步
screenshots（4 页 × 3 视口）                  12/12
a11y lunzheng-c3-p25 / xingshi-c4-p1         0 失败 / minNormal 4.86
npm run typecheck                            0
npm run build                                通过
```

本卡运行 `npm test` 为 **902/902**、全量 `npm run verify` 为 **436/437**；其中 2 条测试与 1 条 YAN 检查来自工作区另一会话未提交的 yanyu 改动，**未纳入 M45 提交**；唯一失败仍是 `RPT-07` live 排名漂移（22.5794% vs 快照 27.9016%，差 5.3222pt，容差 5pt），未改断言。

证据：`dashboard/docs/evidence/m45-tutorial-enhancement/{e2e.json,responsive.json,a11y-*.json,390,768,1440}/`。

### 35.3 后续

- 论证逻辑第 3 章还剩 p31–p34（4 页）；第 4–10 章 33 页未做。
- 形式逻辑还剩第 5–8 章 19 页未做。
- 剩余合计 **56 页**（形式逻辑 19、论证逻辑 37）；下一批建议 `lunzheng-c3-p31..p34 (4) + lunzheng-c4 (5) = 9` 先收第 3 章并进入第 4 章，或 `xingshi-c5..c6 (9)` 先推形式逻辑。
- 每批只追加对应 `content-enhancements/{xingshi,lunzheng}/manifest.json`，`XSL-23` / `LUN-23` 自动扩大范围。

## 36. 教程精读第五批：论证逻辑第 3 章收章 + 第 4 章（M46，2026-11-18）

### 36.1 范围与计数

| 教程 | 页 | 章节 | 来源对照 | 分步推演 | 构建产物 |
|---|---:|---|---:|---:|---|
| 论证逻辑 | 4 | 第 3 章 p31–p34（直接举例子三 → 直接反驳结论 → 直接反驳论据一/二） | 4 | 4 | 78/78 页；**991 块**；356 题；200 原稿 |
| 论证逻辑 | 5 | 第 4 章 p1–p5（由果推因总论 → 提问方式 → 典型题一/二 → 综合练习） | 5 | 5 | 同上 |

- 新增 9 个 `table`、2 个章末 `card-grid`、1 个新 `cta-panel`；第 3 章 p34 加「第 3 章因果削弱方法地图」+ 第 4 章 CTA；第 4 章 p5 加「第 4 章由果推因方法地图」。
- 第 3 章收章：建立联系、引入他因、前真后假、直接举例、反驳结论、反驳论据六种方法收束到一张地图。
- 第 4 章收章：由果推因的“另一个真实发生的原因”、对比实验查起点、相关→因果、选非题、数据比较基数、概率结论、反向因果。
- 短摘录 ≤80 字，标 PDF 页码；`sourceBlockId` 只指向本页实际存在的 `pdf-page`。

### 36.2 校验与证据

```text
tutorial:build --tutorial lunzheng --all     应用内容增强 46 页；78/78 页 / 991 块 / 356 题
tutorial:verify --tutorial all               8 教程各 22/22
LUN-23                                       46 页增强 / 46 来源对照 / 46 分步推演 / 6 归类互动
verify --only=XSL,LUN,UI                     58/58
e2e:tutorial-enhancement                     283/283 断言 / 66/66 步
screenshots（4 页 × 3 视口）                  12/12
a11y lunzheng-c4-p1 / c4-p5                  0 失败 / minNormal 4.86
npm run typecheck                            0
npm run build                                通过
```

本卡运行 `npm test` 为 **902/902**、全量 `npm run verify` 为 **436/437**；其中 2 条测试与 1 条 YAN 检查来自工作区另一会话未提交的 yanyu 改动，**未纳入 M46 提交**；唯一失败仍是 `RPT-07` live 排名漂移（22.5794% vs 快照 27.9016%，差 5.3222pt，容差 5pt），未改断言。

证据：`dashboard/docs/evidence/m46-tutorial-enhancement/{e2e.json,responsive.json,a11y-*.json,390,768,1440}/`。

### 36.3 后续

- 论证逻辑第 3 章、第 4 章均已收章；还剩第 5–10 章 28 页。
- 形式逻辑还剩第 5–8 章 19 页未做。
- 剩余合计 **47 页**（形式逻辑 19、论证逻辑 28）；下一批建议 `lunzheng-c5 (10)` 一次收掉第 5 章，或 `xingshi-c5 (4) + lunzheng-c5-p1..p5 (5) = 9` 两门课并行推进。
- 每批只追加对应 `content-enhancements/{xingshi,lunzheng}/manifest.json`，`XSL-23` / `LUN-23` 自动扩大范围。

## 37. 教程精读第六批：论证逻辑第 5 章（M47，2026-11-18）

### 37.1 范围与计数

| 教程 | 页 | 章节 | 来源对照 | 分步推演 | 构建产物 |
|---|---:|---|---:|---:|---|
| 论证逻辑 | 10 | 第 5 章 p1–p10（五个秒杀模型总论 → 第三者 → 起点相同 → 反事实 → 因果倒置 → 幸存者偏差 → 综合） | 10 | 10 | 78/78 页；**1022 块**；356 题；200 原稿 |

- 新增 10 个 `table`、1 个章末 `card-grid`；p10 加「第 5 章秒杀思路地图」，本章收章。
- 五个模型：第三者建立联系（A→C→B）、比较前起点相同、反事实「如果没有」、因果倒置、幸存者偏差。
- 力度排序：倒置 > 共同原因 > 普通他因；支持：机制 > 相关 > 类比。
- 短摘录 ≤80 字，标 PDF 页码；`sourceBlockId` 只指向本页实际存在的 `pdf-page`。

### 37.2 校验与证据

```text
tutorial:build --tutorial lunzheng --all     应用内容增强 56 页；78/78 页 / 1022 块 / 356 题
tutorial:verify --tutorial all               8 教程各 22/22
LUN-23                                       56 页增强 / 56 来源对照 / 56 分步推演 / 7 归类互动
verify --only=XSL,LUN,UI                     58/58
e2e:tutorial-enhancement                     335/335 断言 / 78/78 步
screenshots（4 页 × 3 视口）                  12/12
a11y lunzheng-c5-p1 / c5-p10                 0 失败 / minNormal 4.86
npm run typecheck                            0
npm test                                     910/910（含并发 yanyu 新增 8 条）
```

**并发工作区说明**：收尾时另一会话正在扩展 yanyu 的 `calc-input` 块，一度使 `block-renderer.tsx(179,24)` 类型检查失败；对方在 01:13 修复后，本卡重跑 `npm run build` 已通过。全量 `npm run verify` 为 **441/444**：`RPT-07` 为既有 live 排名漂移；`UI-01`（并发新增 `calc-input.tsx` 的 `outline-none`）与 `UI-06`（并发修改 `pdf-page.tsx` 的 `behavior: "smooth"`）均来自未提交的 yanyu 改动，未纳入本卡提交。本卡 `verify --only=XSL,LUN,UI` 为 **58/58**。

证据：`dashboard/docs/evidence/m47-tutorial-enhancement/{e2e.json,responsive.json,a11y-*.json,390,768,1440}/`。

### 37.3 后续

- 论证逻辑第 3–5 章均已收章；还剩第 6–10 章 18 页。
- 形式逻辑还剩第 5–8 章 19 页未做。
- 剩余合计 **37 页**（形式逻辑 19、论证逻辑 18）；下一批建议 `lunzheng-c6 (3) + lunzheng-c7 (5) = 8` 连收两章，或 `xingshi-c5 (4) + lunzheng-c6 (3) = 7` 两门课并行推进。
- 每批只追加对应 `content-enhancements/{xingshi,lunzheng}/manifest.json`，`XSL-23` / `LUN-23` 自动扩大范围。

## 38. 资料分析精读增强（M51-ZLX）

### 38.1 首批内容

- 4.1 化除为乘 / 4.2 多位数凑整 / 4.3 份数思想 / 4.4 凑百化分：各 1 个 `source-compare`、1 组 `step-drill`、1 张方法边界表、2 道 `calc-input`、2–3 题完整选项 note。
- 第 1 页新增来源分层 `callout`：20 真题 / 13 分数比较 / 9 具体练习 / 255 待考；课程详情页同步 `sourceNote`。
- 12 条引用全部逐字取自增强前页面；`ZLX-03` 做归一化子串校验，防止「看起来像原稿、其实是自己编的」。

### 38.2 机制

- `content-enhancements/ziliaofenxi/` 是唯一可跟踪内容源；`apply-tutorial-enhancements.ts` 在 import 后自动重放，insert 前先移除上次声明的 id，保证幂等，并更新 manifest counts/hashes。
- 快照教程禁止 `remove`；`update`/`replace` 必须保留原 block id，避免笔记/进度锚点失效。
- `calc-input` 新增为第 29 种已知块：数值输入 + 绝对容差；进互动/复习，不进 297 题正确率；搜索索引排除 `answerValue`/`explanation`。

### 38.3 校验与证据

```text
tutorial:enhance --tutorial ziliaofenxi        5 文件 / 21 插入块 / 17 nav
tutorial:verify --tutorial ziliaofenxi         22/22（blocks 582 / questions 297）
verify --only=ZLX                              7/7
npm test（interactive-blocks）                 20/20
npm run typecheck                              0
npm run build                                  通过
check-tutorial-visual-tokens                   0 命中（80 文件）
check-tutorial-responsive                      108/108
```

证据：`dashboard/docs/evidence/m51-ziliaofenxi-enhancement/`（audit md/csv、verify 文本、3 张浏览器截图）。

### 38.4 后续

- 按 `docs/tutorial-content-authoring.md` 的「每页五件套」推广到 2.x/3.x/5.x/6.x 方法页。
- 选项 note 目前 44/1160；下一批优先把方法页代表题补齐。
- 14 道 <80 字解析在 c6/c19 等页，随对应章节批次处理。

## 39. 教程精读第八批：论证逻辑第 6–7 章（M50，2026-11-18）

> 编号说明：M48/M49 已被并发的资料分析精读占用，本批改用 M50；证据目录为
> `dashboard/docs/evidence/m50-tutorial-enhancement/`。

### 39.1 范围与计数

| 教程 | 页 | 章节 | 来源对照 | 分步推演 | 构建产物 |
|---|---:|---|---:|---:|---|
| 论证逻辑 | 3 | 第 6 章 p1–p3（解释题型总论 → 典型题 → 综合） | 3 | 3 | 78/78 页；**1048 块**；356 题；200 原稿 |
| 论证逻辑 | 5 | 第 7 章 p1–p5（选非总论 → 最不能支持一/二 → 最不能削弱 → 综合） | 5 | 5 | 同上 |

- 新增 8 个 `table`、2 个章末 `card-grid`；第 6 章 p3、第 7 章 p5 各加一张方法地图，两章均收章。
- 解释题：标矛盾双方、覆盖变化、按供需/行为/统计/历史选解释方向。
- 选非题：先圈问法，再标支持/削弱/无关，最后比力度；不能支持=削弱/无关，不能削弱=支持/无关。
- 短摘录 ≤80 字，标 PDF 页码；`sourceBlockId` 只指向本页实际存在的 `pdf-page`。

### 39.2 校验与证据

```text
tutorial:build --tutorial lunzheng --all     应用内容增强 64 页；78/78 页 / 1048 块 / 356 题
tutorial:verify --tutorial all               8 教程各 22/22
LUN-23                                       64 页增强 / 64 来源对照 / 64 分步推演 / 9 归类互动
verify --only=XSL,LUN,UI                     56/58（LUN 25/25；仅 UI-01/UI-06 来自并发 yanyu 文件）
e2e:tutorial-enhancement                     439/439 断言 / 102/102 步
screenshots（4 页 × 3 视口）                  12/12
a11y lunzheng-c6-p1 / c7-p5                  0 失败 / minNormal 4.86
npm run typecheck                            0
npm run build                                通过
```

**并发工作区说明**：全量 `npm run verify` 为 **446/449**：`RPT-07` 为既有 live 排名漂移；`UI-01`（并发新增 `calc-input.tsx` 的 `outline-none`）与 `UI-06`（并发修改 `pdf-page.tsx` 的 `behavior: "smooth"`）均来自未提交的 yanyu 改动，未纳入本卡提交。本卡 `LUN` 分组 **25/25** 通过。

证据：`dashboard/docs/evidence/m50-tutorial-enhancement/{e2e.json,responsive.json,a11y-*.json,390,768,1440}/`。

### 39.3 后续

- 论证逻辑第 3–7 章均已收章；还剩第 8–10 章 10 页。
- 形式逻辑还剩第 5–8 章 19 页未做。
- 剩余合计 **29 页**（形式逻辑 19、论证逻辑 10）；下一批建议 `lunzheng-c8 (3) + lunzheng-c9 (3) = 6` 连收两章，或 `xingshi-c5 (4) + lunzheng-c8 (3) = 7` 两门课并行推进。
- 每批只追加对应 `content-enhancements/{xingshi,lunzheng}/manifest.json`，`XSL-23` / `LUN-23` 自动扩大范围。

## 40. 言语精读增强第二批（M52，2026-11-18）

> 编号说明：M44 已完成第 1–3 箭 8 页；M45–M51 已被并发批次占用，本批用 M52。
> 证据目录：`dashboard/docs/evidence/m52-yanyu-enhancement/`。

### 40.1 范围与计数

| 箭 | 页 | 来源对照 | 分步推演 | 句间拆解 | 选项归类 | 方法卡 |
|---|---|---:|---:|---:|---:|---|
| 第 4 箭 转折与因果 | 2 | 2 | 2 | 2 | 0 | 2 table + 1 章末地图 |
| 第 5 箭 晦涩与细节 | 3 | 3 | 3 | 1 | 1 | 3 table + 1 信息链 + 1 章末地图 |
| 第 6 箭 语句填空/接语 | 3 | 3 | 3 | 2 | 0 | 3 table + 1 章末地图 |
| 第 7 箭 语句排序 | 3 | 3 | 3 | 0 | 1 | 3 table + 1 章末地图 |

累计言语增强 **19/29 页**；构建 **491 块 / 141 题 / 76 原稿 / 17 个 table**。第 4–7 箭新增 11 段“再深一层”prose、11 个“只记一句话”callout；141 题答案、题目 ID、页面 ID 均未改。

### 40.2 本批模板

- 第 4 箭：转折后三种内容（观点/例子/问题）+ 因果两种情况（全篇/部分）+ 章末地图。
- 第 5 箭：晦涩文段两个抓手（高频词/首句话题）+ 细节题四类错项 + 细节优先验证 + 信息链拆解。
- 第 6 箭：横线三种位置 + 文言填空的衔接 + 接语“核心话题 + 未论述的新内容”+ 接语三类干扰。
- 第 7 箭：排序两大原则 + 两类线索 + 选项差异三步法 + 非首句特征。
- 题目层仍只追加 `source` 页码、代表题 `hintTerms`、代表题“考场路径”；不改答案与选项批注。

### 40.3 共享修复

- 并发新增的 `calc-input` 块未接 `block-renderer`，补最小 `CalcInputBlock` 分支，保证 `next build` 通过。
- `pdf-page.tsx` 的直接 `scrollIntoView({ behavior: "smooth" })` 改走 `lib/motion.ts` 的 `scrollIntoViewSafe`（UI-06）。
- `calc-input.tsx` 输入框移除 `outline-none`，保留外层 `focus-within:border-accent/60`（UI-01）。
- `screenshots.ts` 在测量前等待 step-drill 的“正在读取本机进度…”消失，避免把水合骨架误判成横向溢出。

### 40.4 校验与证据

```text
tutorial:build --tutorial yanyu --all     应用内容增强 19 页；29 页 / 491 块 / 141 题 / 76 原稿
tutorial:verify --tutorial yanyu          22/22
tutorial:verify --tutorial all            8 教程各 22/22
verify --only=YAN                         25/25
YAN-25                                    19 页增强 / 19 来源对照 / 19 分步推演 / 15 句间拆解 / 4 归类互动
verify --only=UI                          7/7
npm test                                  910/910
npm run typecheck                         0
npm run build                             通过
e2e:tutorial-enhancement                  439/439 断言 / 102/102 步
screenshots（3 页 × 3 视口）               9/9
a11y yanyu-c4-p2 / c5-p2                  0 失败 / minNormal 4.86
check:tutorial-responsive（29 页 × 5 视口） 145/145
```

全量 `npm run verify` 为 **448/449**，唯一失败仍是 `RPT-07` live 排名漂移（22.5794% vs 快照 27.9016%，差 5.3222pt，容差 5pt）；未改断言。

### 40.5 后续

- 剩余第 8–12 箭 10 页：逻辑填空基础、并列关系、中心理解化/空与空、词语相对性/多空、选项设置/总复习。
- 每批只追加 `content-enhancements/yanyu/manifest.json`，`YAN-25` 自动扩大范围；全部完成后可加 `YAN-26`“29 页均有来源对照 + 分步推演”。
- 真正的第二来源仍需用户另行提供材料；本轮只接张弓原稿。

## 41. 教程精读第九批：论证逻辑第 8–9 章（M53，2026-11-18）

> 编号说明：M51/M52 已被并发的资料分析/言语精读占用，本批改用 M53；证据目录为
> `dashboard/docs/evidence/m53-tutorial-enhancement/`。

### 41.1 范围与计数

| 教程 | 页 | 章节 | 来源对照 | 分步推演 | 构建产物 |
|---|---:|---|---:|---:|---|
| 论证逻辑 | 3 | 第 8 章 p1–p3（引入前提总论 → 必要条件和搭桥 → 综合） | 3 | 3 | 78/78 页；**1068 块**；356 题；200 原稿 |
| 论证逻辑 | 3 | 第 9 章 p1–p3（结论推出总论 → 典型题 → 综合） | 3 | 3 | 同上 |

- 新增 6 个 `table`、2 个章末 `card-grid`；第 8 章 p3、第 9 章 p3 各加一张方法地图，两章均收章。
- 引入前提：前提=必要条件，取反代入验证；可行性、必要性、搭桥三型；价格/技术/历史三类缺口。
- 结论推出：严格收敛、不脑补；扩大范围、强化语气、无中生有、偷换概念四类错误。
- 短摘录 ≤80 字，标 PDF 页码；`sourceBlockId` 只指向本页实际存在的 `pdf-page`。

### 41.2 校验与证据

```text
tutorial:build --tutorial lunzheng --all     应用内容增强 70 页；78/78 页 / 1068 块 / 356 题
tutorial:verify --tutorial all               8 教程各 22/22
LUN-23                                       70 页增强 / 70 来源对照 / 70 分步推演 / 11 归类互动
verify --only=LUN                            25/25
e2e:tutorial-enhancement                     491/491 断言 / 114/114 步
screenshots（4 页 × 3 视口）                  12/12
a11y lunzheng-c8-p1 / c9-p3                  0 失败 / minNormal 4.86
npm run typecheck                            0
npm run build                                通过
```

全量 `npm run verify` 为 **448/450**：`RPT-07` 为既有 live 排名漂移；`WEB-13` 来自并发的 `tutorials/[tutorialKey]/drills/page.tsx` metadata 重复产品名，该文件未纳入本卡提交。本卡 `LUN` 分组 **25/25** 通过。

证据：`dashboard/docs/evidence/m53-tutorial-enhancement/{e2e.json,responsive.json,a11y-*.json,390,768,1440}/`。

### 41.3 后续

- 论证逻辑第 3–9 章均已收章；只剩第 10 章 4 页。
- 形式逻辑还剩第 5–8 章 19 页未做。
- 剩余合计 **23 页**（形式逻辑 19、论证逻辑 4）；下一批建议 `lunzheng-c10 (4) + xingshi-c5 (4) = 8` 收掉论证逻辑并推进形式逻辑，或 `xingshi-c5..c8 (19)` 一次收掉形式逻辑。
- 每批只追加对应 `content-enhancements/{xingshi,lunzheng}/manifest.json`，`XSL-23` / `LUN-23` 自动扩大范围。

## 42. 教程精读第十批：论证逻辑收章 + 形式逻辑第 5 章（M54，2026-11-18）

### 42.1 范围与计数

| 教程 | 页 | 章节 | 来源对照 | 分步推演 | 构建产物 |
|---|---:|---|---:|---:|---|
| 论证逻辑 | 4 | 第 10 章 p1–p4（评价题型总论 → 评价结构 → 两人对话 → 评价论证） | 4 | 4 | 78/78 页；**1081 块**；356 题；200 原稿 |
| 形式逻辑 | 3 | 第 5 章 p1–p3（题干与否定 → 问可能真 → 综合） | 3 | 3 | 34/34 页；**410 块**；154 题；80 原稿 |

- 新增 7 个 `table`、2 个章末 `card-grid`、1 个新 `cta-panel`。
- 论证第 10 章收章：评价结构看形式，两人对话看模式，评价论证找偷换概念/转移话题/忽略他因。
- 形式第 5 章收章：箭头为假=前真后假；问可能真=排除冲突项；复合条件逐项拆。
- 形式逻辑第 5 章实际只有 3 页，本批按实际页数执行（非计划中的 4 页）。
- 短摘录 ≤80 字，标 PDF 页码；`sourceBlockId` 只指向本页实际存在的 `pdf-page`。

### 42.2 校验与证据

```text
tutorial:build --tutorial lunzheng --all     应用内容增强 74 页；78/78 页 / 1081 块 / 356 题
tutorial:build --tutorial xingshi --all      应用内容增强 18 页；34/34 页 / 410 块 / 154 题
tutorial:verify --tutorial all               8 教程各 22/22
LUN-23                                       74 页增强 / 74 来源对照 / 74 分步推演 / 12 归类互动
XSL-23                                       18 页增强 / 19 来源对照 / 20 分步推演 / 2 归类互动
verify --only=LUN,XSL                        51/51
e2e:tutorial-enhancement                     543/543 断言 / 126/126 步
screenshots（4 页 × 3 视口）                  12/12
a11y lunzheng-c10-p1 / xingshi-c5-p3         0 失败 / minNormal 4.86
npm run typecheck                            0
npm run build                                通过
```

全量 `npm run verify` 为 **449/450**，唯一失败是既有 `RPT-07` live 排名漂移（22.5794% vs 快照 27.9016%，差 5.3222pt，容差 5pt）；未改断言。

证据：`dashboard/docs/evidence/m54-tutorial-enhancement/{e2e.json,responsive.json,a11y-*.json,390,768,1440}/`。

### 42.3 后续

- **论证逻辑 78/78 页已全部完成**（第 1–10 章收束）。
- 形式逻辑还剩第 6–8 章 16 页未做。
- 剩余合计 **16 页**（全部为形式逻辑）；下一批建议 `xingshi-c6 (8)` 整章推进，或 `xingshi-c6-p1..p4 + xingshi-c7-p1..p4 = 8` 跨章推进。
- 每批只追加对应 `content-enhancements/{xingshi,lunzheng}/manifest.json`，`XSL-23` / `LUN-23` 自动扩大范围。

## 43. 言语精读增强收尾（M55，2026-11-18）

> 编号说明：M52 已完成第 1–7 箭；M53/M54 已被并发批次占用，本批用 M55。
> 证据目录：`dashboard/docs/evidence/m55-yanyu-enhancement/`。

### 43.1 范围与计数

| 箭 | 页 | 来源对照 | 分步推演 | 句间拆解 | 章末地图 |
|---|---|---:|---:|---:|---:|
| 第 8 箭 逻辑填空基础 | 2 | 2 | 2 | 2 | 1 |
| 第 9 箭 并列关系 | 2 | 2 | 2 | 2 | 1 |
| 第 10 箭 中心理解化/空与空 | 2 | 2 | 2 | 2 | 1 |
| 第 11 箭 相对性/多空 | 2 | 2 | 2 | 2 | 1 |
| 第 12 箭 选项设置/总复习 | 2 | 2 | 2 | 2 | 1 个“十二箭总复习地图” |

累计言语增强 **29/29 页**；构建 **556 块 / 141 题 / 76 原稿 / 27 个 table**。本批新增 10 段“再深一层”prose、10 个“只记一句话”callout；141 题答案、题目 ID、页面 ID 均未改。

### 43.2 本批模板

- 第 8 箭：逻辑填空两条线（语境分析/词语辨析）+ 意思是灵魂 + 句内呼应三种提示 + 章末地图。
- 第 9 箭：并列三种考法（近义/反义/相同句式）+ 局部结合整体 + 章末地图。
- 第 10 箭：逻辑填空中心理解化（首句/主题词）+ 空与空三种关系（相近/相反/祈使句）+ 章末地图。
- 第 11 箭：词语区别相对性 + 多空题三条建议 + 多空入手顺序 + 章末地图。
- 第 12 箭：干扰项设置（文段对应/选项共性）+ 13/211/22/1111 分组 + 纠结时三条辅助 + 十二箭总复习地图。
- 题目层仍只追加 `source` 页码、代表题 `hintTerms`、代表题“考场路径”；不改答案与选项批注。

### 43.3 新增 `YAN-26`

`YAN-26` 断言 `content-enhancements/yanyu` 覆盖 `outline.json` 的全部 29 页：
缺增强文件直接失败；增强文件多于/少于页面数会被 `YAN-25` + `YAN-26` 组合暴露；内容质量仍由 `YAN-25` 校验。

### 43.4 校验与证据

```text
tutorial:build --tutorial yanyu --all     应用内容增强 29 页；29 页 / 556 块 / 141 题 / 76 原稿 / 27 table
tutorial:verify --tutorial yanyu          22/22
tutorial:verify --tutorial all            8 教程各 22/22
verify --only=YAN                         26/26
YAN-25                                    29 页增强 / 29 来源对照 / 29 分步推演 / 25 句间拆解 / 4 归类互动
YAN-26                                    29/29 页均有增强文件
verify --only=UI                          7/7
npm test                                  910/910
npm run typecheck                         0
npm run build                             通过
e2e:tutorial-enhancement                  595/595 断言 / 138/138 步
screenshots（3 页 × 3 视口）               9/9
a11y yanyu-c10-p2 / c12-p2                0 失败 / minNormal 4.86
check:tutorial-responsive（29 页 × 5 视口） 145/145
全量 npm run verify                        450/451（仅 RPT-07 live 排名漂移）
```

### 43.5 收尾状态

- 言语十二箭 **29/29 页全部完成精读增强**；`YAN-25` / `YAN-26` 作为常驻门禁。
- 后续可选：真正的第二来源对照（需用户提供其他老师/教材 PDF）、`hintTerms` 统计口径修复、章节级混合自测会话。
- 形式逻辑/论证逻辑的剩余页按各自 §42.3 的 backlog 继续，不与本轮言语收尾混算。

## 44. 数量关系教程深化（M56，2026-11-18）

> 编号说明：M47/M54 已被并发批次占用，本轮用 **M56**。
> 证据目录：`dashboard/docs/evidence/m56/`。

### 44.1 范围与结果

| 卡 | 内容 | 结果 |
|---|---|---|
| M56.1 来源校勘 | `coverage.json`（144 页逐页）+ 阅读页面板 + 课程页覆盖率 + 逐题回源 + 13 讲 `source-compare` | 导入率 54.8% → **62.2%** |
| M56.2 方法细节 | 167 条公式全部有 note；13 讲各 1 张识别信号表；4 个方法对照 | SL-26 / SL-27 通过 |
| M56.3 训练场 | `/tutorials/shuliang/drills`：识别 / 限时 / 回炉 / 记录；独立存储 | E2E 18/18 |
| M56.4 内容扩容 | 第 5/7/10 讲补 24 道原稿例题，逐题复算 | 202 导入 / 121 保留 / 2 待复核 / 1 重复 |

构建：48/48 页 / **801 块** / **202 题** / 16 表 / 60 公式 / 144 原稿；`question-inventory.json` 326 条记录 / 325 个不同例。

### 44.2 来源校勘

- 新增 `packages/tutorial/src/coverage.ts`：读 `content/shuliang/coverage.json`，按 mtime 缓存；缺文件返回 null，旧教程零影响。
- `build-shuliang.ts` 在 `--all` 构建末尾生成 coverage：以 `source-pages.json` 的 1–144 印刷页为准，`pageId` 由已构建页面的 `pdf-page.pageNumber` 反查；每页只能归属一个教程页。
- 阅读页「学习数据与来源」新增：本页原稿 pp.x–y 共 N 例 / 已导入 M / 未导入 K；未导入逐条给原因与「看原稿」按钮。
- 课程详情页「内容信息与来源」新增：覆盖率、13 讲逐讲表、2 条 needs-review 的具体冲突。
- 逐题回源：复用 `SourceJump`；点击后滚动到同页 `pdf-page` 并派发 `kg:open-pdf-page`，`pdf-page.tsx` 监听后展开 `<details>` 并打开全屏查看器。原稿页在上一教程页的 4 题如实显示「本页未附」。
- 13 讲首屏各 1 个 `source-compare`（原稿怎么说 / 本站怎么讲 / 差异），走 `content-enhancements/shuliang/` 覆盖层，不改生成器。
- p99 的原稿笔误（`A_b^a` 应为 `A_{b+1}^a`）在来源对照里明确写出「原稿笔误 + 同页例子按 b+1 算 + 手写批注」，不静默改公式。

### 44.3 方法细节

- 94 条裸公式全部补 note（适用/易错），总计 167/167；note 只写原稿同页有依据或公式定义必然成立的条件。
- 13 讲首屏各 1 张「识别信号」表（题干信号 / 对应模型 / 第一步 / 本讲入口），4 列、≥4 行；`sectionNav` 增加「识别信号」锚点。
- 4 个方法对照：牛吃草 vs 工程、给情况求概率 vs 给概率求概率、周期余数 vs 星期日期、错位排列 vs 涂色。
- 新块 id 使用 `-sc01` / `-recognize` / `-compare01`，不重编号既有 block id；localStorage 作答与笔记不受影响。

### 44.4 训练场

- 路由：`/tutorials/[tutorialKey]/drills`，仅 shuliang；`instant = false`。
- 数据：`apps/web/src/lib/shuliang-drills.ts` 只投影 `blockId/pageId/chapter/题干/选项/答案/source`，不传解析与 OCR；富文本压平成纯文本。
- 4 个 tab：
  - 识别训练：只给题干，四选一「哪一讲」；即时反馈讲次、对应页、识别信号；默认 10 题，按讲轮转抽样。
  - 限时小测：选讲/题量 10·15·20/时限；倒计时到点自动交卷；结果给分数、总用时、逐题回看。
  - 错题回炉：只读 `kg:tutorial:v1:shuliang` 的 attempts/answers，取最近一次为错的题，最多 20 道。
  - 训练记录：按讲正确率、最近 20 组、清空（只清训练记录）。
- 独立存储 `kg:tutorial-drill:v1:shuliang`（schema v1，attempts≤500、runs≤50）；页面明确写「不计入页内正确率与答题卡」。
- 入口：课程详情页右上角「训练场」；导学页三轮学习法文案改为「第二轮→识别训练、第三轮→限时小测」。

### 44.5 内容扩容

- 第 5 讲：p42×2、p43、p44–45、p47、p48×3；第 7 讲：p63×2、p64×2、p65×2、p68×2；第 10 讲：p101×2、p102、p104、p105×4。
- 每题：扫描图核对题干/选项/答案 → 独立复算 → 写入 `gen-inventory.mjs` 的 `q()` → 从 `deferred` 删除同题 → 在 `gen-c5/7/10.mjs` 追加 `inventoryQuestion()`。
- 逐题核对表：`docs/evidence/m56/import-wave.md`（24 行，含原稿页、印刷答案、复算、一致）。
- 未重编号既有 block id；新题使用该页下一个未用编号（q04–q09），旧作答记录不失效。

### 44.6 新增断言

| 断言 | 内容 | 结果 |
|---|---|---|
| SL-23 | 13 讲 source-compare（复用 `checkEnhancementLayer`，`pageNumberMode: printed`，不要求 step-drill） | 13 页 / 13 来源对照 |
| SL-24 | coverage 与 inventory/manifest 双向一致；144 页各一次；blockId 全部命中 | 202 / 121 / 2 / 1 |
| SL-25 | 逐题原稿同页可回源；4 条跨页白名单，失效会失败 | 198/202 可回源 |
| SL-26 | 公式项全部有 note | 167/167 |
| SL-27 | 13 讲识别表齐全 | 13/13 |
| SL-28 | 训练场数据完整（题干/选项/答案/章节/来源） | 202 道 |

### 44.7 校验与证据

```text
tutorial:build --tutorial shuliang --all   48 页 / 801 块 / 202 题；coverage 62.2%
tutorial:verify --tutorial shuliang         22/22
verify --only=SL                            33/33
npm test                                    910/910
npm run typecheck                           0
npm run build                               通过
e2e:shuliang-drills                         18/18
e2e:tutorial-learning                       200/201（唯一失败为既有「速查」按钮使工具条 5 个，预期 4）
responsive shuliang（5 视口 × 48 页）        240/240
a11y drills / c7-p1 / c10-p2                0 失败（minNormal 5.32 / 4.86 / 4.86）
全量 npm run verify                         443/445：RPT-07 既有 live 漂移；YAN-25 来自并发 yanyu JSON 语法错误
```

### 44.8 收尾状态

- 数量关系 48 页 / 202 题全部可训练；来源覆盖、公式 note、识别表、训练场四件套已闭环。
- 未做：派生变式题、讲义 PDF 渲染对照、教程错题写错题库、训练记录进导出 envelope、全局公式速查页；均记入 `docs/backlog.md`。
- 后续只做质量优化，不新增页面；新增内容前先跑 `tutorial:build:shuliang -- --all`、`verify --only=SL`、`e2e:shuliang-drills`。

### 44.9 第二批扩容与全页来源对照（M56.5–M56.6）

- 22 个 0 题页面：19 页补题（本批 69 题）；p39 重复、p99 方法示例无选项、p135 needs-review 保留。
- 累计 **271 导入 / 49 保留 / 3 needs-review / 2 重复**；不同例 323；覆盖 **83.9%**；48 页 / **904 块** / 271 题。
- 来源对照从 13 页扩到 **47 页**（导学页无原稿，不硬造对照）；每页引用首道原稿例题的题干节选，右侧写本站拆解方式。
- 校勘修正：p136/p137「4 月星期」归属错误（题库误记 p136，p137 又留重复 deferred）；p92「4 名实习生」与 `c9-p2-q03` 同题，标 duplicate；p82「50 人报名」印刷解析 B=12 与复算 13=C 冲突，标 needs-review。
- 验收：`verify --only=SL` **33/33**（SL-23 47 页 / SL-24 271·49·3 / SL-25 267/271 / SL-28 271）；`tutorial:verify shuliang` 22/22；`npm test` 915/915；typecheck 0；build 通过；`e2e:shuliang-drills` 18/18；responsive **240/240**；新增页面 a11y 0 失败；全量 `npm run verify` **450/451**，仅 RPT-07 既有 live 漂移。
- 剩余 49 条 catalogued 主要在页内已有题目的后续题目（第 12 讲 15、第 9 讲 10、第 6 讲 8、第 11 讲 5、第 10 讲 4、第 5/7 讲各 3、第 2 讲 1），不在本轮三项范围内。

## 45. 教程精读第十一批：形式逻辑第 6–8 章收尾（M57，2026-11-18）

> 编号说明：M55/M56 已被并发的言语/数量批次占用，本批改用 M57；证据目录为
> `dashboard/docs/evidence/m57-tutorial-enhancement/`。

### 45.1 范围与计数

| 教程 | 页 | 章节 | 来源对照 | 分步推演 | 构建产物 |
|---|---:|---|---:|---:|---|
| 形式逻辑 | 8 | 第 6 章 p1–p8（真话假话） | 8 | 8 | 34/34 页；**462 块**；154 题；80 原稿 |
| 形式逻辑 | 5 | 第 7 章 p1–p5（一一对应） | 5 | 5 | 同上 |
| 形式逻辑 | 3 | 第 8 章 p1–p3（文氏图） | 3 | 3 | 同上 |

- 新增 16 个 `table`、3 个章末 `card-grid`、1 个新 `cta-panel`。
- 第 6 章：矛盾、同真、不能同假、代入验证、名次职业猜测、AEIO 六种与综合。
- 第 7 章：一一对应三考点、推理型条件、直言型条件、综合。
- 第 8 章：文氏图规则、集合推理陷阱、补前提/互斥/数量比较；p3 加全册完成 CTA。
- **形式逻辑 34/34 页、论证逻辑 78/78 页全部完成**；两门课精读增强收束。
- 短摘录 ≤80 字，标 PDF 页码；`sourceBlockId` 只指向本页实际存在的 `pdf-page`。

### 45.2 校验与证据

```text
tutorial:build --tutorial xingshi --all      应用内容增强 34 页；34/34 页 / 462 块 / 154 题
tutorial:verify --tutorial all               8 教程各 22/22
XSL-23                                       34 页增强 / 35 来源对照 / 36 分步推演 / 5 归类互动
LUN-23                                       74 页增强 / 74 来源对照 / 74 分步推演 / 12 归类互动
verify --only=XSL                            26/26
e2e:tutorial-enhancement                     647/647 断言 / 150/150 步
screenshots（4 页 × 3 视口）                  12/12
a11y xingshi-c6-p2 / c8-p3                   0 失败 / minNormal 4.86
npm run typecheck                            0
npm run build                                通过
```

全量 `npm run verify` 为 **450/451**，唯一失败是既有 `RPT-07` live 排名漂移（22.5794% vs 快照 27.9016%，差 5.3222pt，容差 5pt）；未改断言。

证据：`dashboard/docs/evidence/m57-tutorial-enhancement/{e2e.json,responsive.json,a11y-*.json,390,768,1440}/`。

### 45.3 后续

- 两门课按页精读已全部完成，不再按页排批。
- 后续转入 backlog：独立章末自测模式、多源对照（需用户提供其他来源）、笔记/批注搜索、来源对照全文评估。
- 新增内容前先跑 `tutorial:build`、`tutorial:verify --tutorial all`、`verify --only=XSL,LUN`、`e2e:tutorial-enhancement`。

## 46. 教程精读补口：导论 4 页 + 高价值题（M58，2026-11-18）

### 46.1 范围与计数

- 补齐论证逻辑导论 4 页：`lunzheng-c0-p1`（4 题）、`c0-p2`（3 题）、`c1-p1`（方法页）、`c1-p2`（方法页）。
- 给 13 个基础页各加 3 道“高价值题补练”：`xingshi-c2-p1..p6`（18 题）+ `lunzheng-c2-p1..p7`（21 题）。
- `lunzheng` manifest 74→78；`LUN-23` **78 页 / 78 来源对照 / 85 分步推演 / 14 归类互动**；`XSL-23` **34 页 / 35 来源对照 / 42 分步推演 / 5 归类互动**。
- 构建：xingshi 34/34 页 / **468 块**；lunzheng 78/78 页 / **1100 块**；原题 510/510 全部保留。

### 46.2 覆盖率

| 教程 | 原题 | 补前直接覆盖 | 补后直接覆盖 | 覆盖率 |
|---|---:|---:|---:|---:|
| 形式逻辑 | 154 | 87 | 106 | **68.8%** |
| 论证逻辑 | 356 | 250 | 278 | **78.1%** |
| **合计** | **510** | **337** | **384** | **75.3%** |

- “直接覆盖”指该题在 `step-drill` 中有对应步骤，不是“原题是否存在”。
- 未覆盖的约 126 题保留原题卡、答案、解析和选项批注；不再逐题拆步骤。
- 选择标准：基础页前 3 题（新方法代表题），不是人工逐题难度评级。

### 46.3 校验与证据

```text
tutorial:build --tutorial lunzheng --all     78 页增强；78/78 页 / 1100 块 / 356 题
tutorial:build --tutorial xingshi --all      34 页增强；34/34 页 / 468 块 / 154 题
tutorial:verify --tutorial all               8 教程各 22/22
LUN-23                                       78 页增强 / 78 来源对照 / 85 分步推演 / 14 归类互动
XSL-23                                       34 页增强 / 35 来源对照 / 42 分步推演 / 5 归类互动
verify --only=LUN,XSL                        51/51
e2e:tutorial-enhancement                     673/673 断言 / 156/156 步
screenshots（3 页 × 3 视口）                  9/9
a11y lunzheng-c0-p1                          0 失败 / minNormal 4.86
npm run typecheck                            0
npm run build                                通过
```

全量 `npm run verify` 为 **450/451**，唯一失败是既有 `RPT-07` live 排名漂移；未改断言。

证据：`dashboard/docs/evidence/m58-tutorial-gapfill/{e2e.json,responsive.json,a11y-*.json,390,768,1440}/`。

### 46.4 后续

- 不再追求 100% 逐题分步；剩余题保留原题卡。
- 下一步优先做“独立章末自测 / 错题重练入口”，让未拆步骤的题也能被随机练到。
- 多源对照仍需用户提供其他老师/教材材料。

## 资料分析全量精读（M56-ZLX）

- 42/42 页均已接入 `content-enhancements/ziliaofenxi/`：每页 1 个 `source-compare`、1 张方法边界表、1 组 `step-drill`、1–2 道 `calc-input`、2–3 道代表题完整选项 note、4 个 navInsert。
- 总量：42 来源对照（118 条逐字引用）、42 分步推演、81 道估算填空（41 页）、128 题完整选项诊断、498/1160 条选项 note（43%）、0 道短解析；块 582→769，题仍 297。
- `ZLX-06` 已从硬编码 4 页改为全页覆盖：每页 ≥1 来源对照、≥1 分步推演；题量允许时 ≥2 题完整选项 note；calc-input 总量 ≥70 道、覆盖 ≥35 页。
- 质量修复：c16-p4 估算题干补 1—2 月累计数据；c1-p5 短 note 扩写；165 个步骤选项轮转，0 组分步全选 A；c19/c6 共 14 道短解析扩写。
- 验证：`tutorial:verify ziliaofenxi` 22/22；`verify --only=ZLX` 7/7；`tutorial:verify --tutorial all` 8 教程各 22/22；`npm test` 915/915；typecheck 0；build 通过；UI 7/7；token gate 0；responsive 108/108。
- 证据：`dashboard/docs/evidence/m56-zlx-full/`。

## 47. 言语 141 题轻量统一 + 39 题深挖（M59，2026-11-18）

### 47.1 优先级怎么排

用最新报告快照 `report_snapshots.id=2` 的 `keypoint_stats` 与 141 题的解析长度、选项 note 缺口、`hintTerms`/“考场路径”缺失做加权排序。最弱考点：

| 考点 | 正确率 | n |
|---|---:|---:|
| 逻辑填空 > 语境分析 > 关联关系-并列关系 | 60.5% | 38 |
| 逻辑填空 > 混搭填空 | 72.7% | 110 |
| 片段阅读 > 中心理解题 > 关联词-因果 | 77.3% | 22 |
| 逻辑填空 > 语境分析 > 对应关系-前后呼应 | 72.2% | 212 |
| 语句表达 > 语句排序题 | 69.2% | 26 |

### 47.2 轻量统一层（141/141）

- 每题解析末尾追加一行 `考点：<页面考点叶子>`，由 `yanyu-keypoints.ts` 页面映射生成，不新增事实。
- 每题每个选项都有 note：**558/558（100%）**；24+15 道题为新写，其余沿用原 note。
- 141 题解析现在均 ≥3 段；解析 <80 字从 75 降到 **31**。

### 47.3 深挖层（39 题）

- 前 24 题：按优先级表补“考场路径 + 干扰项诊断 + 4 个选项错因”。
- 后续 15 题：补齐剩余 60 个空 note，并补同样两层解析。
- 最终题级覆盖：考点行 141/141、选项 note 558/558、考场路径 88/141、解析 ≥3 段 141/141、hintTerms 59/141。

### 47.4 校验与证据

```text
tutorial:build --tutorial yanyu --all   29 页 / 556 块 / 141 题 / 76 原稿
tutorial:verify --tutorial yanyu        22/22
verify --only=YAN                       26/26
npm test                                915/915
npm run typecheck                       0
npm run build                           通过
check:tutorial-responsive（29 页 × 5 视口） 145/145
screenshots（c10-p2 × 3 视口）           3/3
a11y c10-p2                             0 失败 / minNormal 4.86
全量 npm run verify                      450/451（仅 RPT-07 live 排名漂移）
```

证据：`dashboard/docs/evidence/m59-yanyu-question-pass/`。

### 47.5 仍未做

- 31 道题解析仍不足 80 字；多为简单题或选项 note 已足够解释，未强行注水。
- `hintTerms` 仍为 59/141；剩余题需逐题判断高亮词，不适合脚本批量生成。
- 4 道原稿残缺题保持静态：`c1-p2-q05`、`c4-p2-note-jixuan`、`c5-p2-note-privacy`、`c6-p1-note-digital-culture`。

## 48. 图形推理深化：来源对照 + 分步推演 + 题级诊断 + 训练场（M60，2026-11-18）

### 48.1 目标与边界

`tuxing` 已有 36 页 / 161 题 / 725 图，但缺三样：来源对照、分步推演、选项级诊断；也没有图推速查与训练场。本轮用 4 张卡补齐，不改答案、题号、URL、`kg:tutorial:v1:tuxing`、36 页结构。

### 48.2 TX-D1 来源对照层

- 新增作者数据 `content/tuxing/deepening/source-compare.json`：36 页 × 1 条讲义短引 + 1 条笔记短引 + `ourReading` 2 段 + `difference` 1 段；引文 ≤60 字（上限 80）。
- 新增 `scripts/build-tuxing-enhancements.ts`：作者数据 → `content-enhancements/tuxing/*.json`；`build-tuxing.ts` 增加 `enhancementsDir`，构建时应用。
- 新增 `deepening/source-quotes.md`：72 条引文的页码、原文与图像核对记录；OCR 只检索，最终以 `render/printed-pNNN.png` 与 notes 页图为准。
- `registry.ts` 增加 `sourceNote`；第 161 题 `isRealQuestion: false` + 页内 `callout` 说明「印25 未编号、答案页未列」。
- 新增 `TX-23`：36/36 页，primary + secondary 各 ≥1，quote ≤80，无 `sourceBlockId`。

### 48.3 TX-D2 分步推演

- 新增 `deepening/step-drills.json`：**26 页 / 99 步**；位置 4、样式 3、属性 2、数量 8、关系 2、空间 6、复盘 1；c7-p1 为 6 步 3+3 判定树。
- 空间 6 页在推演前插首题题干图作参考图；所有步骤选项 3–5 个、answer ∈ options、解析非空、答案轮转。
- `navInsert` 顺序固定为「来源对照 → 跟做推演」；新增 `TX-24`。

### 48.4 TX-D3 题级诊断

- 共享增强层新增 `updateOption`：只允许 `note` / `noteTone`，禁止 `answer` / `key` / `media` / `text`；`tutorial-enhancements.test.ts` 7/7。
- `deepening/option-notes.json`：161 题 × 4 项 = **644/644** note；每题 1 个 positive 且等于答案；27 道文字选项 108/108；note ≤60 字。
- 新增 `TX-25`（644/644）、`TX-27`（161/161 与 `question-inventory.json` 对账）。
- 生产中发现 6 个高优先级图/解析疑似错位、10 个中优先级计数/方向不符；记录到 `deepening/content-issues.md` 与 `docs/backlog.md`，未改答案；修正 `tuxing-c2-p3-q03` 讲义页 22→23。

### 48.5 TX-D4 学习工具

- 速查：`tutorial-cheatsheet.ts` 新增 TUXING 7 节（3+3、位置、样式、属性、数量、关系空间、易错）；`tutorial-cheatsheet.test.ts` 2/2；工具条自动出现「速查」。
- 训练场：抽出 `tutorial-drill-data.ts` 通用投影；`shuliang-drills.ts` 保留兼容导出；新增 `tuxing-drills.ts`（6 类：位置/样式/属性/数量/特殊/空间，`includeMedia: true`）。
- `DrillCenter` 扩展可选 `stemMedia` / 选项图，`pageHref` 按 `tutorialKey`；识别/限时/回炉/记录 4 tab。
- `drills/page.tsx` 允许 shuliang / tuxing；课程页训练场入口对 tuxing 开放；`e2e:tuxing-drills` 复用 `e2e-shuliang-drills.ts --tutorial=tuxing`。
- 新增 `TX-26`：161 题 / 6 类、题干与选项图存在、answer ∈ options。

### 48.6 验收

```text
tutorial:build:tuxing --all       36 页 / 496 块 / 161 题 / 731 图
tutorial:verify --tutorial tuxing 22/22；选项 note 644/644（100%）
verify --only=TX                  32/32（TX-18～TX-27）
npm test                          919/919
typecheck                         0
build                             通过
e2e:tuxing                        248/248 断言 / 33/33 步
e2e:tuxing-drills                 20/20 断言
responsive（36 页 × 4 视口）       144/144
touch c1-p3 / c3-p2 / drills      0 失败（99 / 203 / 10 控件）
全量 npm run verify               456/457（仅 RPT-07 既有 live 漂移）
```

证据：`dashboard/docs/evidence/m60/`。

### 48.7 未做 / 后续

- 6 个高优先级图/解析疑似错位 + 10 个中优先级计数/方向不符：只记录，不改答案；见 `docs/backlog.md`。
- 来源年份未统一（2 位/4 位混写）；coverage.json 未生成；识别训练只到 6 类，未到页/模型。
- 训练记录仍只存本机，不在导出/导入 envelope 内。

## 49. M65 图形推理：前四讲对齐上岸啦 + 后三讲重写

### 49.1 内容来源

- 前四讲 21 页 / 72 题：直接取上岸啦「图推命题思维（2027）」页面 JSON（个人账号，本地缓存），正文、块顺序、解析、选项图、补充图逐字/逐块保留；只做页面 id、图片路径、题号标题、来源标签四类本地化。
- 4.6–4.9（4 页 / 21 题）与第五~七讲（11 页 / 67 题）：上岸啦未发布这些章节，按同一教学结构用本地 2027 讲义/笔记重写；答案、题干图、选项图、解析图不变。
- 第161题（印25未编号例题）保留在 `tuxing-c2-p4` 末尾，作为本地补充题。
- 仅个人本机学习，`dashboard/content/` 已 gitignore；不公开、不分发。

### 49.2 数据与工具

- `scripts/import-tuxing-shanganla.ts`：21 页导入；先逐题校验答案/标题/来源，任何不可解析的差异不写文件；图片 sha256 去重；`image-cache.json` 让重复运行不再请求图片。
- `scripts/audit-tuxing-shanganla.ts --check`：本地前四讲 vs 上岸啦快照，正文/块顺序/解析/选项/补充图 0 差异。
- `scripts/rewrite-tuxing-local.ts`：4.6–4.9 与五~七讲的结构化重写；每题 7–8 段，选项诊断来自 `deepening/option-notes.json`，原解析段落 0 丢失；每页加 1 张脑图 + 1 份清单。
- 快照与映射：`content/tuxing/import/shanganla-2027/{pages,mapping.json,summary.json,answer-overrides.json,image-cache.json}`。
- 增强层：`content-enhancements/tuxing/manifest.json` 置空，source-compare / step-drill / 选项 note 不再应用。

### 49.3 渲染新增

- `raw-types.ts`：`checklist`、`mind-map`、`key-point.points[].label`、`key-point.sections[].embeddedTable`、`accordion.items[].sections`、`table.imageMaxWidth`。
- 组件：`blocks/checklist.tsx`、`blocks/mind-map.tsx`（root → branches → children，compact/full 切换，footerFlow，390 纵向堆叠）；`key-point` / `accordion` 支持内嵌表与图；富文本补 `highlight-blue/cyan/orange/rose`、`concept-indigo/fuchsia/slate`、`underline*`、`text-orange/rose`，并把 token 内文本换行渲染为 `<br>`。
- token 内嵌图改为相对 `assets/`（阅读页 URL 天然对应 `/tutorials/{key}/assets/`），CTA 图补 `tutorialKey`，避免落到 ziliaofenxi 资源路由。

### 49.4 验收

```text
tutorial:build:tuxing --all       36 页 / 413 块 / 161 题 / 1097 唯一图 / 0 缺失 / 0 未知块
tutorial:verify --tutorial tuxing 22/22
verify --only=TX                  33/33
audit-tuxing-shanganla --check    21 页 / 208 块 / 72 题，0 差异
e2e:tuxing                        237/237 断言 / 28/28 步
responsive（36 页 × 3 视口）       108/108
npm test                          994/994
typecheck / build                 0 / 通过
```

### 49.5 与旧版差异

- 块数从 496 降到 401：去掉 36 页 source-compare、26 页 step-drill 与选项 note 后，正文更接近上岸啦。
- TX-23/24/25 重写：TX-23 查上岸啦快照 hash；TX-24 查脑图/清单覆盖；TX-25 查 161 题解析段式与答案位置。数量断言仍是 36 / 161 / 25。
- 答案覆盖 1 处：`tuxing-c3-p2-q12` 旧答案 D → 上岸啦解析 A；`tuxing-c2-p4-q01` 第161题仍为 red-pen+logic A。
