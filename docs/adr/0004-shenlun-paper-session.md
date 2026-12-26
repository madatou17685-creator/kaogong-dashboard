# 0004 · 申论整卷会话与目标卷

> 日期：2026-11-06 ｜ 状态：**Superseded**（已被申论 5.0 架构与 `learning.db` Schema v10 `shenlun_paper_sessions` 取代；详见 [`docs/architecture.md`](../architecture.md#6-申论工坊架构shenlun)）
> 历史关联：`docs/archive/shenlun-hub.md`、`docs/archive/shenlun-module.md`（原 `kg:shenlun-paper:v1` localStorage 方案已迁移入 `learning.db`）

本文件记录 M24 为什么新增独立整卷会话、为什么不改 attempt schema，以及目标卷的优先级。

---

## D1. 整卷是独立会话，不是“4 题都有 attempt”

**问题**：旧 Hub 把“整卷完成”定义为 4 题都有任意 attempt，导致：
- 用户只做专项题也会被算成整卷完成；
- 无法表达“一次连续练习”的开始、计时、继续与完成；
- 完成数无法与 5 套完整卷对齐。

**决定**：新增 `kg:shenlun-paper:v1`：

```ts
{
  schemaVersion: 1,
  active: Record<paperId, { sessionId, paperId, startedAt, lastQuestionId }>,
  completed: Record<paperId, { sessionId, paperId, startedAt, completedAt }>
}
```

- 只有 `paper.complete === true` 的卷开放整卷会话；部分卷只显示「部分卷，按题练习」，不计入 `整卷完成 x/5`。
- 完成必须由用户点击「完成整卷」；不做自动交卷、自动评分、150 分钟强制。
- 坏 JSON、空 id、坏时间逐条丢弃；损坏不阻塞题库/作答页。

## D2. 覆盖只算当前版本、且发生在会话开始之后

**决定**：

```
本次会话覆盖 = attempts[questionKey] 中存在
  submittedAt >= session.startedAt
  且 questionHash === 当前 questionHash
  且 rubricVersion === 当前 rubricVersion
```

- 旧稿、stale 稿、会话开始前的 attempt 不计入本次会话。
- `kg:shenlun:v1` 的 attempt 字段不增加 `context`，不写会话 id；本会话只做“连续练习 + 完成计数”，不宣称 per-attempt 双轨。
- 题型覆盖（按题聚合）与整卷会话完成（按会话聚合）分开命名、分开上屏。

## D3. 当前整卷固定链

**决定**：

```
active session → 最近 completed session → target paper → 默认 2026
```

- target 只接受完整卷；坏数据/缺省回退 `jiangsu-a-2026`。
- `kg:shenlun-hub:v1:target` 只存 `{ schemaVersion: 1, paperId }`，不改整卷会话 schema。
- 目标卷只影响默认当前卷与计划第 4 周链接；不会覆盖 active/completed 的更高优先级。

## D4. 为什么不做 per-attempt 双轨

真正的“专项/整卷互不混算”需要在每个 attempt 上记录 `context` 并迁移旧数据。
M24 只有 3 个会话窗口，风险高于收益；先通过 UI 文案与独立会话完成指标消灭错误口径。
per-attempt 双轨留 M25，届时必须同时设计旧 attempt 迁移与旧断言更新。

## D5. 为什么 Hub 只保留当前卷 4 题

Hub 是总览，不是目录：
- 28 题全量在 `/shenlun/bank`；
- 10 个年份在 `/shenlun/papers`；
- 17 节在 `/shenlun/method`；
- 20 项计划在 `slm-17`。

当前卷卡只显示 4 个题号状态点 + 会话 CTA；完整列表不塞回 Hub，也不使用隐藏 DOM 骗旧测试。
