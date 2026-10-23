# 论证逻辑（薛睿）· 本地内容

> 来源：`薛睿判断推理 － 论证逻辑合集.pdf`（BOOX 导出，213 页）。
> 用途：**仅个人本地学习**，不公开、不分发、不商用；版权归原作者 / 机构所有。
> 本目录除 `src/`、`README.md`、`canonical-map.md`、`question-inventory.md` 外全部 gitignored。

## 源文件

- 文件：`薛睿判断推理 － 论证逻辑合集.pdf`
- 页数：213
- 字节：47421911
- sha256：`47a95484d08310070571b1c3ef7639846883de22247cd6c074599a9e70dad28c`

## 内容范围

- 教程范围：**PDF 顺序页 p1–p200**，导学 + 第 1–10 章。
- p201–p213 是残缺的形式逻辑（仅 1.1–1.7），已有 `xingshi` 教程，本教程不纳入。
- p77 / p83 是整页图片（`hasText: false`），保留 `pdf-page` 与人工转录说明，不从中猜题。

## 页码规则（重要）

- **一律以 PDF 顺序页 1–200 为准**；页脚数字只写进 `sourceLabel` / `printedPage`。
- `pages[].pdfPage` 是 1 基 PDF 页；`source-pages.json` 是唯一映射表。

## 题面计数（M12.0 实测）

- 题首 383：完整题 **378**（20xx/例题 375 + 1998/1999 3）；带选项 359；无选项 19；p5 答案汇总 5。
- 正文 20xx（第 2–10 章）：带选项 **349**，红笔候选 **342**，无红笔 **7**。
- 导学 20xx：完整 **7**（有红笔 6，无红笔 1）。任务书 §1.4 的「4–6」是估计值，**实际 7**。
- 选项异常 1 道；双标签 2 道；多红笔候选 43 道（正文 20xx 42 道）。

## 答案口径（硬规则）

- PDF 没有 annotation；答案是**红色系矢量荧光笔 stroke**。
- 白名单：`#e34040`、`#fe9090`、`#d76e6e`、`#e47f7f`、`#ff7474`、`#d23232`、`#de6c6c`，笔宽 ≥ 5。
- 有效候选：stroke 的 bbox 扩张后**只与一个选项 key** 相交；同一 stroke 压中两个选项时视为批注，不计入答案。
- 排除：11.6/13.2/13.3pt 红字批注（`#d13333` 等）、黄 `#e3d123`、紫 `#d1b9fc`/`#be9aff`、绿 `#94e462`/`#3db828`、粉 `#fdc4e8`、白 `#ffffff` 橡皮、蓝 `#4472c4` 1.5pt 边框。
- 单红笔：以红笔为准；若与逻辑复核冲突，保留红笔答案并在解析写明疑点。
- 多红笔：**不能套用「以红笔为准」**；以逻辑复核为准。
  - 逻辑唯一且答案在红笔候选内 → `answerVerified: true`，`answerSource: "highlight+logic"`；
  - 逻辑唯一但答案不在红笔候选内 → 标记冲突，不直接发布，交人工判断或降级静态；
  - 逻辑不能唯一确定 → 静态 `accordion`，记 backlog，**不猜**。

## 已知限制（M12.0 实测）

- **正文 7 道无红笔**：p19、p49、p51、p98、p114、p117、p153。逐题逻辑复核；能确定才互动，否则静态。
- **导学 p3 「2021.新疆」无红笔**：先逻辑复核，能确定才互动，否则静态。
- **p63–p64 「2024.管综联考」选项异常**：原稿写作 `A 新能源…`（无点号），机器只识别到 B–C–D–E。先尝试补 A；补不出就静态，不猜。
- **双标签题 2 道**：p55 `2016.省联考 / 2016.浙江`、p85 `2019.管综联考 / 2023.管综联考`，按一题计数，`source` 保留两个标签。
- **1998/1999 标签题 3 道**（p32 `1999.10.17`、p147–148 `1998.管综联考`、p148 `1999.管综联考`）：任务书题首规则只覆盖 `20\d\d` / `【例题】`，这 3 道**不纳入 349/342/7 互动基线**；保留原稿，用静态 `accordion`/`prose` 呈现，原因记入 `docs/backlog.md`。不要为了凑 349 删除原稿。
- **p5 答案汇总 5 条**：`【标签】+ 单个正确选项` 是老师对前面题目的答案汇总，不是完整题；标记 `answerSummary`，不计入题目，作为静态参考块。
- **42 道正文多红笔候选题**：逐题逻辑复核；复核不了降级静态。互动题数允许少于 349，**不许用猜测答案凑数**。
- **p77 / p83 纯图片页**：保留原稿；关键文字人工转录到 `pdf-page.ocrText`。

## 目录

- `source/` 源 PDF 只读副本（不提交）
- `source.json` / `source-pages.json` 文件清单与逐页元信息（不提交）
- `lines.json` / `highlights.json` 印刷行、手写行、矢量笔迹（不提交）
- `ocr/pNNN.json` 逐页文字（只用于搜索/无障碍，不提交）
- `assets/{sha256}.jpg` 250dpi 原稿页（不提交）
- `question-inventory.json|md` 题面切分与红笔候选；`.md` 进 git
- `canonical-map.md` 章节 / 页码 / 题数对照；进 git
- `src/` 作者稿（进 git）；`pages/`、`outline.json`、`manifest.json` 构建产物（不提交）

## 重跑

```bash
npm run tutorial:audit -- --tutorial lunzheng            # 提取 + 渲染 + 题单
npm run tutorial:audit:lunzheng -- --check               # 只校验是否漂移
npm run tutorial:build -- --tutorial lunzheng --all      # 作者稿 → pages/outline/manifest
npm run tutorial:verify -- --tutorial lunzheng
```

作者工具需要 `python3` + `pymupdf`（仅作者期，运行时不需要）：

```bash
python3 -m pip install pymupdf
```
