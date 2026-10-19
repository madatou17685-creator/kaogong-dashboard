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
