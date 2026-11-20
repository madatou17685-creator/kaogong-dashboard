# 图形推理（刘义恒）· 本地内容

> 来源：
> - `2027判断推理-理论实战讲义（下）图推命题思维.pdf`（136 页，本地副本 `source/lecture.pdf`）
> - `（完）27刘义恒图推理论命题思维个人笔记_压缩版.pdf`（171 页，本地副本 `source/notes.pdf`）
> 用途：**仅个人本地学习**，不公开、不分发、不商用；版权归原作者 / 机构所有。
> 本目录除 `src/`、`README.md`、`canonical-map.md`、`answer-key.json`、`question-inventory.json`、`qa-crops.md`、`exceptions.json`、`crop-overrides.json`、`source-pages.json` 外全部 gitignored。

## 源与页码

- 讲义：136 页，无文本层；**印刷页 = PDF 页 − 4**。
- 笔记：171 页，印刷页 = PDF 页 − 3；每页一张整页扫描图，只用于口诀/优先级/易错点转写。
- 正文：印 001–103；答案页：印 104–105；思维导图：印 106–107、131–132。
- `pages[].pdfPage` 是 1 基 PDF 页；`source-pages.json` 覆盖印 1–132。

## 题量口径（161）

- **161 = 160 编号例题 + 1 未编号例题**。
- 160 个编号题：位置 17 / 样式 12 / 标记 6 / 属性 16 / 数量 42 / 图形关系 10 / 空间 57。
- 第 161 题：印 25「黑白运算·提速技巧」面板左侧未编号 `【例题】`；答案 **A**，
  `answerSource: "red-pen+logic"`，`answerNote: "答案页未列，来源印25红笔+黑白运算复算"`。
- 同面板右侧星星题**不计独立题**，作为第 161 题的解析图（`analysis`）。
- 答案唯一权威：讲义印 104–105；只有第 161 题例外，见上。

## 内容来源（M65，2026-11-21）

- 前四讲 1–4（21 页 / 72 题）：直接取上岸啦「图推命题思维（2027）」页面 JSON；正文、块顺序、解析、选项图、补充图逐字/逐块保留。只做四类本地化：页面 id、图片路径、题号标题、来源标签。
- 4.6–4.9（4 页 / 21 题）与第五~七讲（11 页 / 67 题）：上岸啦未发布这些章节，按同一教学结构用本地讲义/笔记重写；答案、题干图、选项图、解析图不变。
- 第 161 题（印 25 未编号例题）保留在 `tuxing-c2-p4` 末尾，作为本地补充题；答案仍为 A（红笔 + 黑白运算复算）。
- 上岸啦仅个人账号本地缓存；本目录已 gitignore，**不公开、不分发、不商用**。
- 快照与映射：`import/shanganla-2027/{pages,mapping.json,summary.json,answer-overrides.json,image-cache.json}`。
- 工具：
  - `node --experimental-strip-types scripts/import-tuxing-shanganla.ts --all`：重新拉取前四讲（先校验答案；图片走本地缓存）。
  - `node --experimental-strip-types scripts/audit-tuxing-shanganla.ts --check`：本地 vs 上岸啦快照，0 差异才算通过。
  - `node --experimental-strip-types scripts/rewrite-tuxing-local.ts --all`：重写 4.6 起与五~七讲（已重写的页会跳过）。

## 深化层（M60，历史）

- `deepening/source-compare.json`、`step-drills.json`、`option-notes.json` 保留为作者数据；**M65 起不再生成/应用增强层**（`content-enhancements/tuxing/manifest.json` 为空）。
- `option-notes.json` 仍被 `rewrite-tuxing-local.ts` 用来生成每题「先看选项 / 排除」；不再上屏选项 note。
- `build-tuxing-enhancements.ts` 保留但不再运行。

### M65 状态（2026-11-21）

- 构建：36 页 / **413 块** / **161 题** / **1097 唯一图** / 0 缺失 / 0 未知块。
- 前四讲：21 页 / 72 题 / 208 块，与上岸啦快照 0 差异；c2-p4 另有第161题 1 块。
- 后三讲 + 4.6–4.9：15 页 / 89 题，每题 7–8 段，每页 1 张脑图 + 1 份清单；c7-p1 为 6 分支 3+3 判定树。
- 答案覆盖 1 处：`tuxing-c3-p2-q12` 本地旧 D → 上岸啦解析 A，记录在 `import/shanganla-2027/answer-overrides.json`。
- 验收：`tutorial:verify` 22/22；`verify --only=TX` 33/33；`e2e:tuxing` 237/237；responsive 108/108；`npm test` 994/994；证据 `dashboard/docs/evidence/m65.1/`。

## 旧口径（M14/M60，仅存档）

- 讲义：136 页，印刷页 = PDF 页 − 4；笔记：171 页，印刷页 = PDF 页 − 3。
- 题量 161 = 160 编号例题 + 1 未编号例题；答案页印 104–105。
- 裁图管线与例外仍见下文；M65 后前四讲图片改用上岸啦原图，后三讲仍用本目录 `assets/` 的讲义裁图。

## 裁图管线（M14.0）

```bash
# 小样本：印 5/23/24/25/27/44/51/71/91（23 为跨页上下文，44/51 为 sanity）
python3 scripts/pdf/extract-tuxing.py --sample

# 正式正文（印 1–103）
python3 scripts/pdf/extract-tuxing.py --body

# 只校验已有产物
python3 scripts/pdf/extract-tuxing.py --check
```

算法要点：

1. 250dpi 渲染整页；Tesseract `chi_sim --psm 6` 定位 `【例N】` 标题。
2. 题目图形是嵌入位图。**选项行有稳定竖线边框**：在选项带内做列投影，
   5 条竖线 = 4 格，6 条 = 5 格；按竖线切格，从嵌入图取像素（不含矢量标签/红笔）。
3. 题干优先取同一复合图的上带；分块题干取选项块上方的块；都没有才回退整页渲染。
4. 解析图只取「◆破解出题者『小心思』」面板内的嵌入图；没有该面板就不生成解析图，
   避免把方法图（如印 24 黑白运算）误裁成解析。
5. 文字选项（分组分类）走 `optionKind: "text"`，例如印 71 例 1。
6. 例外全部写进 `exceptions.json`；人工裁图写进 `crop-overrides.json`（数据驱动，不硬编码）。

## 已知布局与例外

| 类型 | 样本 | 处理 |
|---|---|---|
| 标准复合图 | 印 5 例 1/2、印 23 例 7、印 25 例 9、印 91 例 8 | 竖线切格，自动 |
| 跨页 | 印 23→24 例 8（标题在 23，题干/选项在 24） | 挂起标题，下一页第一个选项带接管 |
| 2×2 选项 | 印 27 例 12（题干+四选项+字母在同一张图） | `crop-overrides.json` 的 `quad` |
| 文字选项 | 印 71 例 1（六个图形分两类） | `text-options`，`optionKind: "text"` |
| 选项在题干上方 | 印 91 例 9（选项行下面是题干大立方体） | `crop-overrides.json` 的 `parts`（视图 + 整块立方体） |
| 左右子题 | 印 25 未编号【例题】 | 取左题为主；右侧星星面板作解析图 |

## 答案口径

`answer-key.json`：

- `sections[].topics[].ranges[]`：160 条编号答案（印 104–105 人工转录）。
- `specialAnswers[]`：第 161 题单独一条（印 25，答案 A，`red-pen+logic`）。
- 校验：每个 range 的 `answers.length === to - from + 1`；总题数 160 + 1 = 161。

`TX-19`（M14.5）白名单：

- 只允许 `answerSource` 为 `answer-key`（160 条）或 **唯一一条** `red-pen+logic`（第 161 题，
  `tuxing-c2-p4` 的未编号题）；其余任何 `red-pen+logic` 都 fail。
- 该条必须有非空 `answerNote`。

## 全量状态（2026-10-25）

- 已跑印 1–103 正文，**161 题全部收录**：160 条 `answer-key` + 1 条 `red-pen+logic`（第 161 题）。
- 选项：图片选项 **134** 题（536 张选项图）、文字选项 **27** 题；**161/161 为 4 选项，5 选项 0 题**。
- 资产：inventory **710 条引用**（160 stem + 536 选项图 + 14 解析图）；教程额外使用
  16 张章末导图，manifest 合计 **725 条引用 / 723 唯一文件**；内容寻址去重；0 缺失。
- 无 stem 例外：**1 条**（印84 例13 纯文字题干，`_noStemAllowed`，`tuxing-p084-q01`），其余 160 题都有 stem。
- `exceptions.json`：**56 条全部 resolved / 0 open**；kind 汇总：
  `cross-page 5 / layout-row 19 / layout-quad 2 / layout-text-options 27 / layout-parts 1 / left-right 1 / no-stem 1`。
- 泄漏：题干/选项 OCR **全量 696 张**（160 stem + 536 选项图；471 有文字 / 225 纯图形为空 / 0 OCR 失败），
  **0** 处「解密/解析/答案」，**0** 处下一题「例N+1」。
- 覆盖：`source-pages.json` 覆盖印 1–132；`question-inventory.json` `scope: "full"`。
- 20 题非随机抽检见 `qa-crops.md` 末尾；答案 20/20 与答案页一致。
- 特殊布局实数：`parts` 仅印91 例9 一题；左右子题仅印25 未编号例题一题，无法各凑 2 题。

```bash
# 终检（TS，含 OCR 泄漏检查）
node --experimental-strip-types scripts/audit-tuxing.ts --check
```

## 教程骨架状态（M14.2）

- registry 已注册 `tuxing`（`/tutorials/tuxing`）；`build-tuxing.ts` 写全 **36 页 PLAN**；
  `tuxing-keypoints.ts` 覆盖 36 页，路径全部存在于 `keypoint_catalog`。
- 已导入 **13/36 页 / 36 题**：第一讲 `c1-p0`～`c1-p7`（8 页 / 17 题），
  第二讲 `c2-p1`～`c2-p5`（5 页 / 19 题）。第三～七讲仍为未导入，`tutorial:verify`
  保留 **13/36 partial warning**（允许）。
- 结构：**133 块 / 36 例题 / 9 表格 / 0 未知块 / 0 缺失资源**；
  图片引用 **185 处**（36 stem + 33×4 选项图 + 13 张解析图 + 4 张章末导图），
  去重后 **172 个唯一文件**。
- 选项口径：**33 道图片选项 + 3 道文字选项**（`tuxing-p029-q02`、`p031-q01`、`p031-q02`）；
  文字选项直接使用 inventory `options[].text`，没有硬造选项图。
- 答案口径：**35 条 `answer-key` + 1 条 `red-pen+logic`**；唯一例外是
  `tuxing-c2-p4-q01`（第161题，印25 未编号例题，答案 A），其余 35 题均来自印104–105。
- 章末导图：`c1-p7` 用讲义印17（相邻比较）；`c2-p1` 用印32（有一样的图案·宏观）；
  `c2-p4` 用印24，但它是**黑白运算方法图**（加减同异+黑白运算），不是章末思维导图；
  `c2-p5` 用印32（标记）。样式章真正的 3+3 导图以笔记 P120–121 为准。
- `c1-p3` 已从最小页升级为正式页（4 题），未改 M14.0 资产、未改 M14.1 UI。
- 验收：13 页全部 **200**、172 张图全部 **200**；`tutorial:verify --tutorial tuxing`
  **17/17**（partial warning 保留）；`tutorial:verify --tutorial all` 前 4 教程仍 **17/17**；
  `npm test` 162/162；`typecheck` / `build` 通过；`npm run verify` **194/195**，仅 RPT-07
  一条基线漂移（未改断言）。抽 11 题对照答案页（含第161题）全部一致。

```bash
npm run tutorial:build:tuxing -- --all
npm run tutorial:verify -- --tutorial tuxing
```

## 教程内容状态（M14.3）

- 已导入 **25/36 页 / 94 题**：第一讲 8 页/17 题、第二讲 5 页/19 题、
  第三讲 `c3-p1`～`c3-p3` 3 页/16 题、第四讲 `c4-p1`～`c4-p9` 9 页/42 题。
  第五～七讲仍为未导入，`tutorial:verify` 保留 **25/36 partial warning**（允许）。
- 结构：**284 块 / 94 例题 / 21 表格 / 0 未知块 / 0 缺失资源**；
  图片引用 **413 处**（412 个唯一文件）。
- 选项口径：本卡 58 题中 **42 道图片选项 + 16 道文字选项**；文字选项直接用
  inventory `options[].text`，没有硬造选项图。
- 答案口径：58 题全部 `answer-key`（印104–105）；无新增题目、无改答案；
  第161题仍只在 `c2-p4`，本卡未重复收录。
- 章末导图：`c3-p3` 用讲义印42（属性规律导图）；`c4-p9` 用笔记P121（数量规律 3+3 导图）。
  `c2-p4` 的印24 已改名为**黑白运算方法图**（fix commit），不再冒充章末思维导图。
- 验收：`tutorial:build:tuxing --all` **25/36 页 / 94 题**；
  `tutorial:verify --tutorial tuxing` **17/17**（partial warning）；
  12 页全部 **200**、227 张引用图全部 **200**；`c3-p2`/`c4-p3` 在 390/768/1440
  均无横向溢出；`npm test` 162/162；`typecheck`/`build` 通过；
  `npm run verify` **194/195**，仅 RPT-07 基线漂移；抽 12 题对照答案页全部一致。
- 偏差：① 印47 例5、印65 例8/9 三题裁图先放大核对，stem/文字选项完整，未改
  `crop-overrides.json`；② 本卡相关的 5 道 layout-row 例外
  （p045-q03、p049-q01/q03、p059-q01、p065-q03）逐题看原页，未发现坏图；
  文字选项按 inventory `options[].text` 直接使用；③ 长页图片在 390 宽度下因
  `max-width:44rem` 溢出，作者稿改为 `min(44rem, 100%)` / `min(8.5rem, 100%)`，
  仅影响本卡新页，未改 M14.1 UI。

```bash
npm run tutorial:build:tuxing -- --all
npm run tutorial:verify -- --tutorial tuxing
```

## 教程内容状态（M14.4）

- 已导入 **36/36 页 / 161 题**：第五讲 `c5-p1`～`c5-p2` 2 页/10 题、
  第六讲 `c6-p1`～`c6-p7` 7 页/57 题、第七讲 `c7-p1`～`c7-p2` 2 页/0 题。
  `tutorial:verify --tutorial tuxing` **36/36，17/17，无 partial warning**。
- 结构：**427 块 / 161 例题 / 28 表格 / 0 未知块 / 0 缺失资源**；
  图片引用 **725 处**（723 个唯一文件）。
- 选项口径：本卡 67 题中 **59 道图片选项 + 8 道文字选项**；
  文字选项直接用 inventory `options[].text`，没有硬造选项图。
- 答案口径：67 题全部 `answer-key`（印104–105）；无新增题目、无改答案；
  第161题仍只在 `c2-p4`，本卡未重复收录。
- 章末导图：`c5-p2` 用讲义印76（图形关系）；`c6-p7` 用讲义印131/132（空间类总图）；
  `c7-p1` 用讲义印106/107 + 笔记P117/P129（3+3 判定树）；`c7-p2` 用笔记P30/P108/P114
  （属性优先级、数量混淆点、元素细化）。方法图不标成思维导图。
- 验收：`tutorial:build:tuxing --all` **36/36 页 / 161 题**；
  `tutorial:verify --tutorial tuxing` **17/17（36/36，无 partial）**；
  `tutorial:verify --tutorial all` 五教程各 **17/17**；
  全量 **36 页 × 390/768/1440 = 108/108** 无横向溢出、0 坏图；
  `npm test` 162/162；`typecheck`/`build` 通过；`npm run verify` **194/195**，
  仅 RPT-07 基线漂移。抽 15 题（六面体 3、四面体/多面体 2、三视图 2、截面 2、
  立体拼合 2、平面拼合 2、图形关系 2，含 p091-q02/p084-q01/p095-q09）逐题核对。
- 裁图修订：`p074-q01` 的 A/D 选项原为 29/26px 细条，改为显式 page bbox（120/121px）；
  `p075-q02` 原被 `_noText` 误当图片选项（只裁到分隔线），补 `text-options` 覆盖，
  全量文字选项 26→27、图片选项 135→134；`p089-q02` 的 2×2 选项被按 4 列切开，
  改为显式 page bbox，并把 stem 限定为立体图；`p099-q01` stem 含选项、选项只裁到局部，
  已重设 stem/选项 bbox；`p079-q01/q02`、`p093-q01` stem 右侧混入相邻选项细条，
  已收紧 bbox。修订后 `audit-tuxing --check` **161/161、0 open、0 缺失、0 泄漏**。
- 全局响应式修复：25 页巡检发现 `c2-p1/p4/p5` 在 768 因 52rem `maxWidth` 溢出，
  在 `Figure`/`ZoomableImage`/`QuestionCard`/`RichText`/`HintHighlight`/`DataTable`
  统一 clamp 为 `min(值, 100%)`；未改作者稿里的原始值，也未改 M14.1 版式。
- 偏差：任务书预计本范围 60 图片 + 7 文字，实际 inventory 为 **59 图片 + 8 文字**
  （`p075-q02` 是文字分组题，原裁图错误已修）；`p076` 只有思维导图、无例题。

```bash
npm run tutorial:build:tuxing -- --all
npm run tutorial:verify -- --tutorial tuxing
npm run check:tutorial-responsive -- --tutorial tuxing --pages all
```

## 最终口径（M14.6）

> 以下数字以 `question-inventory.json` + 教程 `manifest.json` 为准；M14.5 已逐项复核。

### 内容与资产

| 项 | 值 |
|---|---:|
| 教程页 | **36 / 36** |
| 互动例题 | **161**（160 编号 + 1 未编号） |
| 答案口径 | **160 `answer-key` + 1 `red-pen+logic`** |
| 图片选项 / 文字选项 | **134 / 27** |
| 4 选项 / 5 选项 | **161 / 0** |
| 内容块 | **427** |
| 表格 | **28** |
| 图片引用 / 唯一文件 | **725 / 723** |
| 未知块 / 缺失资源 | **0 / 0** |

章页数 / 题数：第 1 讲 8 页 / 17 题、第 2 讲 5 页 / 19 题、第 3 讲 3 页 / 16 题、
第 4 讲 9 页 / 42 题、第 5 讲 2 页 / 10 题、第 6 讲 7 页 / 57 题、第 7 讲 2 页 / 0 题。

inventory 资产共 **710 条引用**（160 stem + 536 选项图 + 14 解析图）；教程额外使用
16 张章末导图，manifest 合计 **725 条引用 / 723 个唯一文件**（2 处复用）。

### 例外清单

- **无题干图（1 条）**：印84 例13 纯文字题干；inventory `tuxing-p084-q01` =
  教程块 `tuxing-c6-p2-q08`；4 张选项图正常，页面不渲染题干图。
- **红笔答案（1 条）**：印25 未编号 `【例题】`；inventory `tuxing-p025-q01` =
  教程块 `tuxing-c2-p4-q01`；答案 **A**，`answerSource: "red-pen+logic"`，
  `answerNote: "答案页未列，来源印25红笔+黑白运算复算"`。答案页只认印 104–105，
  这题是唯一例外。
- **M14.4 裁图修正（6 处）**：`p074-q01` A/D 细条改显式 bbox；`p075-q02` 补
  `text-options`（图片 135→134、文字 26→27）；`p089-q02` 2×2 选项改显式 bbox；
  `p099-q01` 重设 stem/选项 bbox；`p079-q01/q02`、`p093-q01` 收紧 stem bbox。
- `exceptions.json` **56 条全部 resolved / 0 open**：
  `layout-row 19 / layout-text-options 27 / cross-page 5 / layout-quad 2 /
  layout-parts 1 / left-right 1 / no-stem 1`。

### 白名单 block id 映射

| inventory | 教程块 | 说明 |
|---|---|---|
| `tuxing-p025-q01` | `tuxing-c2-p4-q01` | 第161题，印25 未编号，`red-pen+logic` |
| `tuxing-p084-q01` | `tuxing-c6-p2-q08` | 印84 例13，纯文字题干，唯一 no-stem |

### 重跑命令

```bash
node --experimental-strip-types scripts/audit-tuxing.ts --check   # 161/161、0 open、0 缺失
npm run tutorial:build:tuxing -- --all                            # src → pages/outline/manifest
npm run tutorial:verify -- --tutorial tuxing                      # 17/17（36/36）
npm run tutorial:verify -- --tutorial all                         # 五教程各 17/17
npm run verify -- --only=TX                                       # 22/22
npm run e2e:tuxing                                                # 135/135 断言
npm run check:tutorial-responsive -- --tutorial tuxing --pages all # 108/108
npm run screenshots -- --base=http://127.0.0.1:3108               # 全路由 174/174
npm run a11y -- --base=http://127.0.0.1:3108                      # 56 页 / 0 失败
```

### 已知限制

- **网站只作设计参考**：`learn.shanganla.vip` 仅参考页面组织、题目卡与解析格式；
  未读 API、未导出 72 题答案、未生成 `qa-website-answers.md`。答案只认讲义印 104–105
  （第161题按红笔+复算）。网站只覆盖前 4 讲，第 5–7 讲无网站对照。
- **mind-map / checklist 未做**：章末导图用 `media`，口诀/优先级用 `key-point`，
  不新增块类型。
- **选项图不独立放大**：只有题干图与解析补充图可点开放大；选项图保持静态，
  避免与选中/提交交互冲突。
- **评论/标注重点未做**：站点式“评论、标注重点”未实现；现有 `block-note` 只做
  本地笔记。
- **RPT-07 基线漂移**：排名百分位实际 `397028/12535106 = 3.1673%`，期望
  `3.1569% ±0.01pt`，差 `0.0104pt`；只监控，不改断言/指标代码。
- **两条单项例外**：`p084-q01` no-stem、`p025-q01` red-pen+logic 各只有 1 题，
  无法按“至少 2 题”做同类抽检。
- **裁图例外仍需人工**：`layout-row 19`、`cross-page 5` 等 56 条已 resolved，
  但新增页面若出现新的复合/跨页/文字选项布局，仍需逐页看原图。
- **内容只在本机**：`source/`、`render/`、`ocr/`、`assets/`、`pages/`、
  `outline.json`、`manifest.json` 全部 gitignored；运行时不需 Python / Tesseract。

## 教程验收状态（M14.5）

- 计数口径复核（以 `question-inventory.json` 为准）：**134 图片选项 + 27 文字选项 = 161 题**；
  4 选项 **161** / 5 选项 **0**；教程 manifest **725 图（723 唯一）/ 427 块 / 28 表 / 161 题**。
  README 与 progress 中原先的 135/26 均已在 M14.4 修正为 134/27，本次复核无残留。
- TX 组（`scripts/checks/tutorial.ts`）：17 条通用 + **TX-18～TX-22**，`npm run verify -- --only=TX`
  **22/22**。TX-18 校验 36 页 / 26 条考点路径全部存在于 `keypoint_catalog`（含父节点）；
  TX-19 唯一 `red-pen+logic` 白名单 = `tuxing-c2-p4-q01`（inventory `tuxing-p025-q01`），
  `answerNote` 非空，其余 160 题 `answer-key`；TX-20 161/161 题 title 同时带讲义页与笔记页；
  TX-21 校验题干/选项/解析补充图，0 缺失；TX-22 36/36 页 `sectionNav + key-point + tip`。
- 全量 `npm run verify`：**216/217**，唯一失败仍是 RPT-07 排名百分位基线漂移（未改断言）。
- E2E（`scripts/e2e-tuxing.ts`，`npm run e2e:tuxing`）：**135/135 断言 / 17 步全绿**。
  覆盖 `c1-p3` 图片选项答错→提交→解析 5 段+解析图→单题重做→答对反馈、`c2-p5` 文字选项、
  `c3-p2` 12 题整页重做（answers 清空 / aria-pressed 0 / 解析收起）、`c2-p4` 第161题（答案 A、
  red-pen+logic 解析图）、`c6-p2-q08`（inventory `tuxing-p084-q01`，无题干图、4 张选项图）、
  题干图放大 Esc、390/768/1440 无横向溢出、localStorage `kg:tutorial:v1:tuxing`；
  所有图片 `naturalWidth>0`，网络 **0 个 4xx/5xx**。证据 `docs/evidence/m14.5/e2e.json`。
- 响应式/截图/a11y：36 页 × 390/768/1440 = **108/108**；`screenshots` 全路由
  **174/174**（含 `c1-p3`/`c3-p2`/`c6-p7`）；`a11y` **56 页 / 0 对比度失败 /
  0 图片缺 alt / 0 无名控件**。证据 `docs/evidence/m14.5/{responsive,screenshots,a11y}.json`。
- 修复：图片选项数据写成 `text: []`，`question-card` 原判定只认 `undefined`/空字符串，
  导致 134 道图片选项全部走单列文字布局、M14.1 的 2×2/4 列网格未生效。M14.5 将空数组也视为
  「无文字」，图片选项恢复网格；未改作者稿、未改 M14.1 CSS。修复后重跑上述全部检查。
- 验收：`tutorial:verify --tutorial tuxing` **17/17（36/36）**；`--tutorial all` 五教程各
  **17/17**；`npm test` **162/162**；`typecheck` / `build` 通过。

```bash
npm run verify -- --only=TX
npm run e2e:tuxing
npm run check:tutorial-responsive -- --tutorial tuxing --pages all
```

## 小样本状态（2026-10-25，已归档）

- 已跑：印 5（2 题）、23（1 题，上下文）、24（1 题，跨页）、25（2 题，含第 161 题）、
  27（1 题，2×2）、44/51（0 题，sanity）、71（1 题，文字选项）、91（2 题）。
- 合计 **10 题**：9 题在用户指定的 6 页（5/24/25/27/71/91），另 1 题为印 23 例 7（跨页上下文）。
- 全部有 stem；图片选项 4/4；第 161 题有解析图；文字选项 1 题。
- contact sheet：`qa/sample-pNNN.png`（整页标注）与 `qa/q-pNNN-XX.png`（单题切图）。
- 全量结果以上一节为准。

## 目录

- `source/` 源 PDF 只读副本（不提交）
- `render/` 250dpi 整页渲染（不提交）
- `ocr/` 逐页 OCR（不提交）
- `assets/{sha256}.png` 题干/选项/解析图（不提交）
- `src/` 作者稿（进 git，`git add -f`）
- `pages/`、`outline.json`、`manifest.json` 构建产物（不提交）
- `answer-key.json`、`question-inventory.json`、`qa-crops.md`、`exceptions.json`、
  `crop-overrides.json`、`source-pages.json` 作者期文本（进 git，`git add -f`）

## 依赖

作者期需要 `python3` + `pymupdf` + `pillow` + `numpy` + `tesseract`（含 `chi_sim` / `eng`）；
运行时不需要 Python。

```bash
python3 -m pip install pymupdf pillow numpy
brew install tesseract tesseract-lang
```
