# M56 · 数量关系（小P）教程深化

状态：**已完成（2026-11-18）**。编号说明：M47/M54 已被并发批次占用，本轮用 M56。

## Context

教程已经完整落地（48/48 页、178 道互动例题、144 页原稿），但「学得更好」还有三处结构性缺口：

- **来源没有对上**：326 条记录 / 325 个不同例，只有 178 道导入；第 1–4 讲 95–100%，第 5–13 讲 28.9–50%。
- **方法辨别不够细**：167 条公式中 94 条没有适用/易错说明；`判定信号` 只出现 1 次。
- **练习只有一种形态**：全是四选一 + 解析；没有识别训练、限时小测、错题回炉。

本计划用 4 张卡解决；不改 48 页结构、不改验收口径、不做派生假题。

## 约束

- 内容只来自 13 册原稿 pp.1–144；OCR 仅检索，题干/答案以扫描图 + 独立复算为准；冲突标 needs-review，不猜。
- 不新增页面；不重编号现有 block id（本地作答按 id 存）。
- 内容改动只改 `gen-*.mjs` / `content-enhancements/shuliang/`，不手改 `src/*.json`。
- 不写 DB、不写粉笔错题库、不改旧 MCP/cookie/其他教程；不自动 commit。

## M56.1 来源校勘与逐题溯源

- `scripts/build-shuliang.ts` 生成 `content/shuliang/coverage.json`：144 页逐页 `{printedPage, chapter, topic, pageId, examples, imported, deferred, items}` + 13 讲汇总 + totals。
- 新增 `packages/tutorial/src/coverage.ts`：类型 + `getTutorialCoverage(key)`，按 mtime 缓存，缺文件返回 null。
- 阅读页「学习数据与来源」：本页原稿共 N 例 / 已导入 M / 未导入 K；未导入逐条给原因 + 「看原稿」。
- 课程详情「内容信息与来源」：覆盖率、13 讲表、2 条 needs-review 冲突。
- 逐题回源：`SourceJump` 复用；点击后展开同页 `pdf-page` 并打开全屏查看器；跨页题显示「本页未附」。
- 13 讲首屏各 1 个 `source-compare`（原稿怎么说 / 本站怎么讲 / 差异）。
- SL-23/24/25。

## M56.2 方法细节补齐

- 94 条裸公式补 note（适用/易错）；SL-26 要求 167/167。
- 13 讲首屏各 1 张「识别信号」表（4 列、≥4 行）；SL-27。
- 4 个方法对照：牛吃草 vs 工程、给情况 vs 给概率、周期余数 vs 星期日期、错位排列 vs 涂色。
- p99 插空公式笔误在来源对照中标注：原稿印 `A_b^a`，同页例子按 `b+1` 个空位算，手写批注也补了 `(b+1)`；本站按 `A_{b+1}^a` 讲解。

## M56.3 训练场

- 路由 `/tutorials/shuliang/drills`（仅 shuliang；`instant=false`）。
- 数据投影只含 `blockId/pageId/chapter/题干/选项/答案/source`，不传解析/OCR。
- 4 个 tab：识别训练（10 题，按讲轮转）、限时小测（10/15/20 题，10/15/20 分钟）、错题回炉（页内最近一次答错，最多 20 道）、训练记录（按讲正确率 + 最近 20 组）。
- 独立存储 `kg:tutorial-drill:v1:shuliang`，不计入页内正确率与答题卡。
- 入口：课程详情页「训练场」；导学页三轮学习法文案同步。
- SL-28 + `e2e:shuliang-drills`。

## M56.4 原稿例题扩容 24 道

- 第 5 讲 8 题（p42×2、p43、p44–45、p47、p48×3）。
- 第 7 讲 8 题（p63×2、p64×2、p65×2、p68×2）。
- 第 10 讲 8 题（p101×2、p102、p104、p105×4）。
- 逐题扫描图核对 + 独立复算；证据 `dashboard/docs/evidence/m56/import-wave.md`。
- 新题使用该页下一个未用编号，不重编号；预期 202 导入 / 121 保留 / 62.2%。

## 验收

```bash
npm run tutorial:build:shuliang -- --all
npm run tutorial:verify -- --tutorial shuliang   # 22/22
npm run verify -- --only=SL                      # 33/33
npm test                                         # 910/910
npm run typecheck                                # 0
npm run build                                    # 通过
npm run e2e:shuliang-drills                      # 18/18
npm run check:tutorial-responsive -- --tutorial shuliang --pages all --viewports 390,768,1024,1440,1536  # 240/240
```

## 不做（backlog）

- 派生变式题（本轮只做原稿真题）。
- 讲义 PDF 渲染对照（仅 ch1/3/4 有讲义，需先扩 assets 与 page mapping）。
- 教程错题写粉笔错题库 / DB。
- 训练记录进现有导出/导入 envelope。
- 全局公式速查页（先靠公式 note + 识别表）。
- 识别训练细化到「页/模型」粒度（当前到「讲」）。

## 最终结果（M56.5–M56.6 追加，2026-11-18）

三项全部完成：

1. **22 个 0 题页面**：19 页补题；仅剩 p39（重复）、p99（原稿方法示例无选项）、p135（needs-review）。
2. **第 8 讲 + 第 13 讲**：第 8 讲 37/38（p82「50 人报名」needs-review）；第 13 讲 30/31（p135 needs-review）。
3. **来源对照**：47 个有原稿的页面各 1 个（原 13 + 新增 34）；导学页无原稿，不硬造。

累计：**271 导入 / 49 保留 / 3 needs-review / 2 重复**；323 个不同例；覆盖 **83.9%**；48 页 / **904 块** / 271 题。

剩余 49 条 catalogued 主要分布在页内已有题目的后续题：第 12 讲 15、第 9 讲 10、第 6 讲 8、第 11 讲 5、第 10 讲 4、第 5/7 讲各 3、第 2 讲 1；不在本轮三项范围内。

验收：`tutorial:verify shuliang` 22/22；`verify --only=SL` 33/33（SL-23 47 页 / SL-24 271·49·3 / SL-25 267/271 / SL-28 271）；`npm test` 915/915；typecheck 0；build 通过；`e2e:shuliang-drills` 18/18；responsive 240/240；新增页面 a11y 0 失败；全量 `npm run verify` 450/451，仅 RPT-07 既有 live 漂移。
