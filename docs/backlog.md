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

## 张弓言语未收录例题（T10.6 后）

T10.6 已把言语互动题从 102 道补到 **142 道**；144 道内容 = **142 道互动 + 2 道原稿参考**，未收互动 **0**。

已补录：

- 第 1 箭：p4 未编号“残破古物”。
- 第 2 箭：例 7/10/11。
- 第 3 箭：例 9/10/11。
- 第 4 箭：例 4/7/8/10/11/12。
- 第 5 箭：例 4/8/11。
- 第 7 箭：例 6/7。
- 第 8 箭：例 5/6/7/10/12。
- 第 9 箭：例 9/10/11/12。
- 第 10 箭：例 7/9/11/12。
- 第 11 箭：例 5/6/7/9（例 3 在 102 题阶段已收入，未重复）。
- 第 12 箭：例 5/6/9/10/13（例 6 为 211 分组说明中的独立单空题，计入互动）。

仅剩 2 道原稿参考，不猜答案、不伪造选项：

- **第 1 箭例 3（程序内容与实质民主，标题题，原稿 p.3）**：原稿只拍到 B 选项，A/C/D 缺失，保留 `pdf-page`。
- **第 6 箭例 5（2022 国家，文旅沉浸式，原稿 p.35）**：原稿只拍到 B/D 选项，A/C 缺失，保留 `pdf-page`。

若后续拿到完整扫描，按“追加新 blockId（`q05` 起）、不重编号已有题”的规则补；补录后需同步更新 `coverage.md`、`final-acceptance.md`、本文件，并重跑 `tutorial:build` / `tutorial:verify` / `verify` / `test` / `typecheck` / `build`。

## 形式逻辑（薛睿）后续

- **第 1 章原稿缺失**：本册只有目录页列出「第 1 章 形式逻辑基础知识」，没有正文。
  若拿到原稿，按 `content/xingshi/README.md` 的页码规则补一条 chapter + 页面计划即可。
- **第 3–8 章未导入**：教程卡当前 6/34；后续按章补录，先跑
  `npm run tutorial:audit -- --tutorial xingshi --check` 确认源未变。
- **2024 浙江「小苏参加手工剪纸」有双答案**：D（非手工→非版画）与 E（手工 或 非版画）
  在已知版画为真时都能推出结论；原稿老师批注也写「E 项也是正确选项」。
  当前保留原题、官方答案 D，解析里说明 E。若以后加「多选题/多答案」题型，这题可改成双选。
- **2023 管综「孔某与孟某」荧光笔压中 B、C**：按逻辑取 B；C（孟某自学会计）没有依据。
  后续全量复核时把这类「多标记题」列进 review 清单。
- **第 7、8 章图形/表格题**：一一对应、文氏图有依赖图示的题，需要先从原稿裁图
  （`assets/{sha}.png` → `stemMedia`），否则只能保留 `pdf-page` 原稿参考、不做互动。
- **证据工具受本机沙箱限制**：Chrome 无法完成 `Page.loadEventFired`，`screenshots.ts` /
  `a11y.ts` 在本机跑不通；已用临时 WKWebView 工具取等价证据（`docs/evidence/t12-xingshi/`），
  未把该工具提交进仓库。若以后 CI/本机 Chrome 正常，直接跑两个脚本即可。

## 形式逻辑全量补录时跳过的题

- **2020 江苏事业单位.修改（原稿 p.34–35）**：按印稿条件②「投资生态而不投资人工智能」无解；
  讲义手写把「生态」改成「教育」才与答案 A 一致。未做互动，等清晰原稿。
- ~~2024 江苏「学历各不相同」问 1（原稿 p.69）~~：复核 p.69 老师推导后已补录
  （研发不可能是博士、财务不可能是本科，答案 C）；原误判为「条件冲突」。
- **2025 江苏「环太湖自行车」（原稿 p.73）**：题干带示意图（选手方位），需先裁图才能做互动；
  目前只保留原稿 `pdf-page`。
- **2020 省联考「锻炼与发病风险」E 项**、**2024 浙江「手工剪纸」E 项**：与正确选项逻辑等价，
  老师批注也认为「也是正确选项」；保留官方答案并在解析说明，不改单选用法。
- **2023 福建「没有一个人不吃早餐」**：II 按字面是「所有人都吃」，会推出 C 也成立；
  官方答案取 D（有人吃），解析已注明这一表述瑕疵。
