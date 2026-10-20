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
