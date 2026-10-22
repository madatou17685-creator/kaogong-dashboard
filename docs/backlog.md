# 待办与范围外想法

> AGENTS.md §3：任务书范围外的想法记这里，不顺手做。

## T1.5 可以省 26 次请求

`report.answers` 已经包含全部 4109 行的 `questionId / correct / status`：

| status | 含义 | 条数 |
|---|---|---|
| `1` | 答对 | 1985 |
| `-1` | 答错 | 852 |
| `10` | 未作答（判错） | 1272 |

`correctCount` 与 `status=1` 的条数 151/151 完全一致，所以**对错信息无需再拉 detail**。

T1.5 只需为 125 场练习（`sheet_type NOT IN (1,2)`）拉 `/api/xingce/exercises/{id}`
以补 `time / flag`；26 套真题的逐题 `time` 实测恒为 0（D7），直接跳过。
可省 26 次请求。

## 其他

- `report.difficulty` 实测 151/151 已是 1 位小数；`round1` 是防线，不是修正。
  注意 JS `Math.round(v*10)/10` 与 SQLite `ROUND(v,1)` 在 .x5 上不一致
  （`4.05` → JS 4.1 / SQLite 4.0），断言只对当前数据成立，属结构性保证。
- 单场 report 的 932 个唯一 `keypoint_id` 中有 5 个在不同场次挂在不同路径上
  （如 `28357` 既是「政治理论 > 新思想」又是「常识判断 > 政治常识 > 新思想」）。
  这是 `session_keypoints` 的性质，**不适用于报告树**：
  报告树实测 305 节点 / 305 唯一 id / 0 多路径 / 最大深度 3。
  T1.6 写 `keypoint_catalog` 时不要把这 5 个多路径现象套过去。
- `sessions.difficulty` 是**可变字段**，每次重拉 report 都会被覆盖。
  跨时间分析必须用 `report_snapshots`，详见 **ADR D18**。
- `--details`（非增量）**没有** `report_fetched_at IS NOT NULL` 闸门，
  这是设计：用户显式要求补明细时不该被 report 状态挡住。
  闸门只在 `--incremental` 里生效（S5 已验证：阻挡 → 放行）。
- 手工构造测试时**必须清 `*_last_tried_at`**：1 小时退避会静默挡住选择器，
  让测试误判成「判据失效」（S4 / S5 各踩过一次）。
- **采集写库命令的 `--json`**：当前只有 `--status` 支持。若要给 `--history` /
  `--reports` / `--details` / `--incremental` 加 `--json`，需要先把各 sync 函数
  的进度日志统一改走 stderr，再由 CLI 输出单行结果；本轮未做（避免无网络环境下
  无法验证）。
- **`--full` / `--watch`**：任务书 T1.9 提到，但当前用 `--history` + `--reports`
  + `--details` 组合替代；`--watch` 每 5 分钟轮询计划由 T6.2 的 launchd 承担。

## `/sessions/[id]` 的 404 HTTP 状态（T4.5）

`/sessions/[id]` 的 `notFound()` 在 PPR 下返回 HTTP 200（内容为 404 页）。
本地单用户不影响使用；若将来需要真 404，需让该路由退出 PPR
（全局禁用 `cacheComponents` 或加 proxy 预校验），暂不做。

## Turbopack tracing 警告（M3 T3.4）

`lib/db.ts` 的动态 fs 访问（`path.resolve(process.cwd())` /
`path.join(getDashboardRoot(), raw)`）会让 Turbopack 报：

```text
Warning: Dynamic filesystem access causes tracing of the whole project
```

本地 `next start` 无影响。若 M6 采用 `output: 'standalone'` 或 Docker 部署，
再评估 `outputFileTracingExcludes` 或 `/*turbopackIgnore: true*/`。
**现在不要加 ignore**：跳过真实依赖追踪会让将来的 standalone 构建更容易缺文件。

## 是否让模块卡 / 计划页消费 blueprint.target_accuracy（二期）

当前 `blueprint.target_accuracy` 只用于设置页展示与 `getModulePriority` 的
「模块在快照中缺失」兜底；`getLeafPriority` / `getTopRoi` 的 target/gap/ROI 来自
`keypoint_stats.target_ratio`（报告口径），`/modules` 卡片目标也来自报告 target。

T5.4 实测：target 65→66 后 `/plan` 缺口仍 19.9pt、ROI 0.0777；不是缓存问题。
若二期要让蓝图 target 进入模块卡/计划页，需要重定 M4-04（Top5 顺序/ROI）与
M4-08（模块卡 target/gap）基线，并按新口径更新 verify；本轮不做。

## 张弓言语第 2–12 箭批量（T10.5）

第 1 箭试点已跑通 PDF 审计 → 250dpi 渲染 + Vision OCR → 作者稿 JSON → 构建校验 → 阅读页/搜索/进度。
下一步按 12 箭 / 29 页批量，每箭完成后跑 `tutorial:verify -- --tutorial yanyu`；批量前先做 T10.4 复盘，
确认单页制作耗时与手写答案确认成本。

## 言语作者层：Markdown / DSL（批量前评估）

当前作者稿直接写 RawPage JSON，11 道题尚可维护，29 页会迅速膨胀。
批量前评估一层轻量 DSL（题号 / 题干 / 选项 / 答案 / 批注 / 原稿页码）编译到 RawPage，
但不得绕过 `answerVerified` 与构建门禁。

## OCR 文字覆盖层（不做）

本轮 OCR 只进搜索索引，不覆盖原稿图。若后续要在原稿上做可选中文字，
需要行级 bbox 对齐与缩放同步，成本和误差都高，暂不做。

## 原稿手写批注画布（不做）

当前批注画布只作用于题目/块，不覆盖原稿图。原稿图上的手写批注已由扫描件保留；
若要做“在扫描件上再画”，需要坐标随缩放/翻页持久化，留给二期。

## 第 1 箭未收录的两道例题（T10.4）

- **例 3（程序内容与实质民主，标题题，原稿 p.3）**：原稿只拍到 B 选项
  “以程序内容之基筑牢实质民主之实”，A/C/D 选项缺失，无法验证完整答案，
  未计入第 1 箭 11 道互动题。需补拍完整选项或从其他版本补全后再做。
- **p.4 顶部“残破古物”标题题（未编号）**：原稿有完整 A–D，答案是 B，
  但该题无编号、p2 已有 4 道互动题，为保持每页 3–4 题未收入。
  批量时可作为补充题加入，需先给它一个稳定 blockId（不得重编号已有题）。

## 第 2–5 箭未收录例题（按每页 3 题上限）

为保持“6–12 块/页、3–4 题/页”的模板，以下例题本轮未做成互动题，后续可补：

- 第 2 箭：例 7（自动驾驶）、例 10（绘画跨界）、例 11（高精尖产业）。
- 第 3 箭：例 9（知识产权执法）、例 10（基层执法）、例 11（个人信息保护）。
- 第 4 箭：例 4（灵活就业）、例 7（蜜蜂与咖啡因）、例 8（春阳社）、例 10（西风带）、例 11（叙事医学）、例 12（脑衰老）。
- 第 5 箭：例 4（Cas9）、例 8（数字孪生）、例 11（司法建议）。

补录时必须追加新 blockId（`q04` 起），不得重编号已有题目。

## 第 6–9 箭未收录例题

- 第 6 箭：例 5（2022 国家，文旅沉浸式）原稿只拍到 B/D 选项，A/C 缺失，未做成互动题。
- 第 7 箭：例 4（广西规则）以外的例 6（化学自动化）、例 7（乡村旅游）为控制每页 3 题未收入。
- 第 9 箭：例 9（2025 国考，人口基数）选项在 p53 底部被裁切；例 10–12 中选项跨页/被裁切者未收入。
## 第 10–12 箭未收录例题

- 第 10 箭：例 7（2025 国考，无人机空袭）、例 9（2023 山东，新业态）、例 11（2023 国考，政绩考核）、例 12（2024 国考，年轻干部）未收入；例 5/6/8/10 已收入。
- 第 11 箭：例 3（题干在 p59 底部被裁切）、例 6（p61 生命教育）、例 7（p61 关公文化）、例 9（p61–62 中华民族统一）未收入。
- 第 12 箭：例 5（p64 改革开放成就）、例 6（p64 211 分组特殊情况）、例 9（p65 有为政府）、例 10（p65 先秦儒学）、例 13（p66 竹木弓箭）未收入。
- 补录时必须追加新 blockId（`q05` 起），不得重编号已有题目。
