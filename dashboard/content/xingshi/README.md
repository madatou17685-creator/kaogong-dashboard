# 形式逻辑（薛睿）· 本地内容

> 来源：`薛睿判断推理 － 形式逻辑合集版.pdf`（BOOX 导出，80 页）。
> 用途：**仅个人本地学习**，不公开、不分发、不商用；版权归原作者 / 机构所有。
> 本目录除 `src/`、`README.md`、`canonical-map.md`、`question-inventory.md` 外全部 gitignored。

## 源文件

- 文件：`薛睿判断推理 － 形式逻辑合集版.pdf`
- 页数：80（三个分册合并；页脚页码各自重排）
- 字节：13888337
- sha256：`ca2264040b3e2c17bd3073e7277c402bbd295476e1a72d694491e40b936086d9`

## 内容范围

- 本册含**第 2–8 章**正文（第 1 章「形式逻辑基础知识」只在目录页出现，原稿未含）。
- 章节与页码事实表见 `canonical-map.md`；题面清点见 `question-inventory.md`。

## 页码规则（重要）

- **一律以 PDF 顺序页 1–80 为准**；页脚数字只在 `sourceLabel` 里标注。
- 印刷页脚重排：pp.1–28 印 1–28；pp.29–43 印 1–15；pp.44–80 印 1–37。
- `pages[].pdfPage` 是 1 基 PDF 页；`source-pages.json` 是唯一映射表。

## 题面计数（M13.5 口径）

- 题面 **185 = 154 互动 + 27 无选项 + 4 有选项但静态/共用材料**。
- 154 道互动选择题 = **150 `highlight+logic` + 4 `logic-only`**。
- 27 道无选项：写作型例题 / 讲解范例（例题 2/3、p7 例题、p19 例题、p30–31 范例、p45–46 范例、p65 位置练习等），用 `accordion` / `prose` 呈现，不做互动。
- 4 道有选项但未做互动：2020 江苏事业单位.修改 1 道（c4-p3 静态说明）、2025 江苏环太湖自行车问 1/问 2 共 2 道（依赖方位图）、p76 重复题 q176 1 道（2023 广东，与 q171 同题；p76 选项随 c8-p1-q01 一起使用，不重复计互动）。
- 章节做题数（canonical-map 口径）：33 / 31 / 20 / 12 / 41 / 33 / 15 = 185。

## 答案口径（硬规则）

- 答案标记是**红色/粉色矢量荧光笔笔迹**压在选项行上（机器定位）＋ 形式逻辑复核。
- 两者一致才写 `answerVerified: true` + `answerSource: "highlight+logic"`。
- 原稿无荧光笔候选、或红笔与逻辑冲突时，写 `answerSource: "logic-only"` 并补 `answerNote` 说明原因；`answerNote` 是作者字段，构建时由 `stripAuthorFields` 剥离，不进产物。
- `XSL-19` 门禁：只允许 `highlight+logic` / `logic-only`；`logic-only` 必须有非空 `answerNote`；id 集合严格等于下面 4 道白名单，防止漂移。

| 题目 | 原稿 | 红笔候选 | 答案 | 来源 | 原因 |
|---|---|---|---:|---|---|
| `xingshi-c3-p2-q07`（范例 2） | pp.20–21 | 空 | D | `logic-only` | A→B、B→非C 串联得 A→非C，逻辑取 D。 |
| `xingshi-c5-p3-q02`（2016 国考） | p42 | 空 | C | `logic-only` | 丙必去→乙不去；甲去→丁去；甲、丙、丁同去与所有条件兼容，逻辑取 C。 |
| `xingshi-c7-p3-q05`（2024 江苏 问1） | p69 | B | C | `logic-only` | B 使研发、生产都是博士，与「学历各不相同」冲突；逻辑取 C。 |
| `xingshi-c8-p3-q01`（2021 北京） | p78 | D | C | `logic-only` | D 与结论无关；补前提「所有舞蹈教师都是女教师」取 C。 |

## 已知限制

- **第 1 章原稿缺失**：本册只有目录页列出「第 1 章 形式逻辑基础知识」，没有正文；教程只收录第 2–8 章。
- **2020 江苏事业单位.修改（pp.34–35）**：按印稿条件②「投资生态而不投资人工智能」无解；讲义手写把「生态」改成「教育」才与答案 A 一致。未做互动，c4-p3 保留静态说明。
- **2025 江苏环太湖自行车（p73）**：题干带选手方位图，问 1/问 2 需要先裁图才能做互动；c7-p5 保留原稿对照与静态说明。
- **双答案题**：2024 浙江「小苏参加手工剪纸」D/E 在已知条件下都能推出；2020 省联考「锻炼与发病风险」E 项也成立。均保留官方答案，并在选项 note / 解析里说明。
- **2023 福建「没有一个人不吃早餐」**：II 按字面读是「所有人都吃」，会推出 C 也成立；官方答案取 D，解析已注明表述瑕疵。
- **c7-p5-q03 共用材料**：q03 只能确定乙=农大=江苏、丁=湖北；甲/丙谁浙江谁湖南要结合 q04 的附加条件「医科是湖南人」才能定。q03 的 A/B 选项 note 已改为「无法确定 / 不能推出」。
- **c8-p1-q01 的 pp.74–76**：q01 题干在 p74、选项在 p76；p76 原稿块在下一页 `xingshi-c8-p2`。本页 subtitle 与 sectionNav 仍标 pp.74–75，不声称覆盖 p76。
- **全教程解析长度**：M13.3 只补最短 15 条，15 条 min 125 / avg 138；全教程平均 110，最短仍是第 16 条（69 字），不在本轮范围。

## 逐章进度（manifest 为准）

| 章 | 页面 | 题数 | `highlight+logic` | `logic-only` | 分类互动 |
|---|---:|---:|---:|---:|---:|
| 第 2 章 | 6 | 30 | 30 | 0 | 1（c2-p2） |
| 第 3 章 | 5 | 29 | 28 | 1 | 1（c3-p3） |
| 第 4 章 | 4 | 16 | 16 | 0 | 0 |
| 第 5 章 | 3 | 12 | 11 | 1 | 0 |
| 第 6 章 | 8 | 33 | 33 | 0 | 1（c6-p3） |
| 第 7 章 | 5 | 21 | 20 | 1 | 1（c7-p1） |
| 第 8 章 | 3 | 13 | 12 | 1 | 1（c8-p1） |
| **合计** | **34** | **154** | **150** | **4** | **5** |

- 内容块 **348**；原稿 `pdf-page` **80**（pp.1–80，每页一张）；未知块 / 缺失资源 0 / 0。
- 页面分布：6 / 5 / 4 / 3 / 8 / 5 / 3 = 34 页。

## 互动块（M13.4）

- 5 页各 1 组 `argument-sort`，复用现有组件，不新增块类型：

| 页面 | 标题 | 桶（3 个） | 项数 |
|---|---|---|---:|
| `xingshi-c2-p2` | 顺推、逆否还是推不出 | 顺推 / 逆否 / 推不出 | 5 |
| `xingshi-c3-p3` | 肯前、否后还是推不出 | 肯前 / 否后 / 推不出 | 5 |
| `xingshi-c6-p3` | 矛盾、同真还是不能同假 | 矛盾 / 同真 / 不能同假 | 5 |
| `xingshi-c7-p1` | 确定、不确定还是无关 | 确定 / 不确定 / 无关 | 5 |
| `xingshi-c8-p1` | 必然、可能还是不可能 | 必然 / 可能 / 不可能 | 5 |

- 每项都有 `note` 说明「为什么归这个桶」；`explanation` 写该组总规则。
- `c6-p3` 的「同真」定义为 **①真则②真**（如「A 为真」→「A 或 B 为真」），不是「可以同真也可以同假」；「不能同假」= 至少一个为真；上反对关系不在三个桶内。
- 5 页 `sectionNav` 都有「分类互动」项；页头显示「1 互动」。
- 进度写入 `kg:tutorial:v1:xingshi` 的 `answers`；每块可单块「重做」，页头「重做本页题目」清空本页全部互动与选择题。
- E2E：`npm run e2e:xingshi`，5 页 × 5 步 = 25 步 / 273 断言，覆盖分类全对、错一单块重做、选择题错答→note/解析→单块重做、page-level redo。

## 精读样章（M41，2026-11-17）

第 2 章 6 页（`xingshi-c2-p1..p6`）已加「来源对照 + 分步推演」：

- 覆盖层：`dashboard/content-enhancements/xingshi/`（manifest + 6 个页面文件），构建时在内存应用，不改 `gen-c*.mjs`。
- 新增块：`source-compare` 7 个、`step-drill` 8 组；`table` 从 1 增至 3（翻译规则、补条件三步），章末加 `card-grid` 方法地图与 `cta-panel`。
- 交互：例题 2 六问、例题 3 十问、顺推/逆推方向、补条件、章末混合自测都改成逐步小问；分步草稿存 `drafts[blockId].payload`，完成后进入复习排期。
- 校验：`npm run tutorial:build -- --tutorial xingshi --all` → 34/34 页 / **368 块** / 154 题 / 80 原稿；`XSL-23` → **6 页增强 / 7 来源对照 / 8 分步推演**；`tutorial:verify` 22/22。
- 阅读功能：2xl 右栏「本页原稿」页码、题卡「原稿 p.N」回源、工具栏「速查」抽屉（翻译/有效推理/矛盾/文氏图）。
- 证据：`dashboard/docs/evidence/m41-tutorial-enhancement/`（E2E 37/37、响应式 12/12、a11y 0 失败）。

全量 `npm run verify` **435/436**；仅 `RPT-07` 排名百分位 live 漂移 5.3222pt（容差 5pt）与本轮内容无关，未改断言。

## 第二批精读（M42，2026-11-17）

第 3 章 5 页（`xingshi-c3-p1..p5`）已完成：

- 新增 `source-compare` 5 个、`step-drill` 5 组；第 3 章一次收章，`c3-p5` 加章末方法地图 + 第 4 章 CTA。
- `c3-p4` 原本 prose=0，补「充分/必要/除非/必须」四类翻译的 5 段 prose + 方向速查表 + 5 步方向推演。
- 构建：34/34 页 / **385 块** / 154 题 / 80 原稿；`XSL-23` **11 页 / 12 来源对照 / 13 分步推演**；`tutorial:verify` 22/22。
- E2E 89/89 · 21/21 步（含 c3-p2/c3-p4）；截图 12/12；a11y 0 失败。
- 剩余形式逻辑 23 页（第 4–8 章）继续按同一模板推进。

全量 `npm run verify` **435/436**；仅 `RPT-07` live 排名漂移与本轮无关。

## 目录

- `source/` 源 PDF 只读副本（不提交）
- `source.json` / `source-pages.json` 文件清单与逐页元信息（不提交）
- `canonical-map.md` 章节 / 页码 / 题数对照（进 git）
- `question-inventory.json|md` 题面切分与荧光笔候选；`.md` 进 git
- `lines.json` / `highlights.json` 印刷行、手写行、荧光笔笔迹（不提交）
- `ocr/pNNN.json` 逐页文字（只用于搜索/无障碍，不提交）
- `assets/{sha256}.jpg` 250dpi 原稿页（不提交）
- `src/` 作者稿（进 git）；`pages/`、`outline.json`、`manifest.json` 构建产物（不提交）

## 重跑

```bash
npm run tutorial:audit -- --tutorial xingshi            # 提取 + 渲染 + 题单
npm run tutorial:audit:xingshi -- --check               # 只校验是否漂移
node content/xingshi/gen-c2.mjs                         # 重新生成第 2 章作者稿
npm run tutorial:build -- --tutorial xingshi --all      # 作者稿 → pages/outline/manifest
npm run tutorial:verify -- --tutorial xingshi           # 17/17
npm run e2e:xingshi -- --base=http://127.0.0.1:3108 \
  --out=docs/evidence/t12-xingshi/e2e.json
```

作者工具需要 `python3` + `pymupdf`（仅作者期，运行时不需要）：

```bash
python3 -m pip install pymupdf
```
