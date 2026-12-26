# 0005 · 申论多省题库与视图隔离

> 日期：2026-11-12 ｜ 状态：**Superseded**（已扩展为江/浙/粤三省 21 卷 61 题通用题型工作台与 `learning.db` v10；旧路由 `/shenlun/{bank,papers,essay,template}` 已于 2026-12-26 下线，详见 [`docs/architecture.md`](../architecture.md#6-申论工坊架构shenlun)）
> 历史关联：`docs/archive/shenlun-zhejiang-plan.md`、`docs/archive/shenlun-bank.md`、`docs/archive/shenlun-module.md`、`docs/adr/0004-shenlun-paper-session.md`

本文件记录 M30–M32 为什么把江苏单省题库扩成「一个题库 + province 维度」，以及哪些东西**没有**跟着扩。

---

## D1. 背景：原实现把江苏写死在五个地方

M22–M29 的题库只服务江苏 A，写死点集中在：

- schema 没有 `province`；`complete` 用固定 4 题（q1–q4）判定；
- 目标卷白名单是 5 个 `jiangsu-a-*` 常量；
- Hub/bank/整卷/作文 drills 默认只读 `jiangsua-*` 和 6 道江苏 Q4；
- 错题本、4 周计划、方法论带做默认江苏；
- 统计没有「当前省」概念，任何地方拿全量就是唯一口径。

直接再加一套浙江页面会复制路由、统计和进度，导致两省数据互串、文案写死、断言双份维护。

## D2. 决策：单一题库 + `province` 维度 + 按省切片

- `ShenlunBankProvince = "jiangsu-a" | "zhejiang-a"`；source / paper / question / manifest 全链路带 `province`。
- 每省有 `SHENLUN_BANK_PROVINCE_META`：`examType`、`paperCategory`、`expectedQuestionIds`、默认卷。
- `complete` 与 `missingQuestionIds` 按该省期望题号判定：
  - 江苏 q1–q4；浙江 q1–q3。
  - 解析器技术上允许 q1–q9，但不改变「complete 按省」的语义。
- `counts` 顶层保留两省合计，同时新增 `counts.byProvince`；
  `sliceShenlunBankManifest(manifest, province)` 返回当前省切片，顶层 `counts` 是该省，
  `byProvince` 保留切片前快照。
- 所有学习页统计必须先切片再 `buildShenlunBankStats`；禁止拿全量 43 题做学习分母。

**为什么不做两套题库**：题目 ID 已经按 `paperId/questionId` 天然唯一；两套 manifest 会让
构建、校验、E2E 和未来第三省重复三份。单库 + 切片把差异收敛到一个维度。

## D3. 两省统计永不混算，43 题只允许运维口径

- 江苏学习分母 28、浙江 15；全量 43 只用于构建、结构校验和证据统计。
- 页面 KPI、题型卡、待改进 Top 3、当前整卷、下一步、作文分母全部取当前省切片。
- 整卷会话复用同一存储，但按 `paperId` 过滤，浙江会话不计入江苏 `x/5`。
- 错题记录按 `paperId` 精确过滤；江苏 2025 与浙江 2026 不互相展示。

## D4. URL：江苏默认、浙江显式

- 不带 `province` = 江苏，保持 M30 之前所有旧 URL、旧链接、旧文案、旧进度不变。
- 浙江显式 `?province=zhejiang-a`。
- 非法、重复、数组参数统一回退江苏；不猜顺序。
- 切省链接清除目标省不存在的 `type` / `year`，并清除旧 `question`。
- 详情页不依赖 query：`paper.province` / `question.province` 是唯一依据。

**为什么不强制两省都带参数**：会把所有历史书签、E2E、旧教程链接全部改写，
收益只是 URL 对称，代价是兼容性。江苏作为默认省更符合既有用户习惯。

## D5. localStorage：按 paperId / questionKey 隔离，目标卷单独 key

- 作答、整卷、错题、批注、提纲、训练、模板继续复用原 key；
  它们本来就按 `paperId` / `questionKey` 分组，不迁移、不清空。
- 目标卷是唯一需要新 key 的：
  - 江苏继续 `kg:shenlun-hub:v1:target` + 旧 payload；
  - 浙江新增 `kg:shenlun-hub:v1:target:zhejiang-a`。
- 目标卷选择链 active → 最近 completed → target → 当前省默认卷；
  active/completed/target 任一层遇到他省、部分卷、未知 id 都跳过，不写入/删除原数据。
- hook 用 key 标记状态：切省后新 key 读到前返回 `ready:false`，不会短暂沿用另一省 target。

**为什么不迁移旧 key**：迁移会引入一次性写盘/回滚风险；旧 key 语义仍只属于江苏，
新增浙江 key 即可隔离。坏数据只影响本省回退，不清空另一省。

## D6. 方法论共用，错题与计划暂不扩

- 方法论 17 节两省共用：阅读、自测、带做使用原存储；浙江视图明确「带做示例为江苏卷」。
- 不复制教程、不新增第二套阅读进度。
- 浙江错题录入仍缺：slm-16 绑定江苏 2025 A–H，浙江 Hub 错题本只读并标注待补。
- 浙江 4 周计划暂不渲染，只显示「待补」；不把江苏第 4 周链接映射到浙江不存在的 q4。
- 这些都是首期边界，不是「已实现」。

## D7. 数据真实性与证据 100%

- 浙江 5 卷 15 题全部来自真实粉笔导出；题干、要求、字数、材料、参考答案逐题对照 raw。
- 参考答案下限按省：江苏 ≥2、浙江 ≥1；浙江不复制、不伪造第二份答案。
- 材料证据 quote 必须连续命中；SBL-10/11 锁定浙江 139/139、全量 291/291。
- 2022 浙江缺卷不补造；2024 无规范词如实为空。
- 浙江参考统一称「粉笔参考答案」，不改称袁东范文；演示解析/规范词未上屏就不冒充已上屏。

## D8. 代价与后续

**代价**：

- 多了一层切片与省份参数；每个学习页都必须显式传当前省，漏传就会退回江苏默认。
- 作文 drills 从 6 道变 11 道，SLE/SET/SLT 需要按省拆分夹具；两省同年题不能只按 year 查。
- 全量 counts 与学习 counts 并存，文档必须反复强调「43 只作运维」。
- 浙江错题/计划/独立方法论暂时是半成品，页面必须诚实标注，而不是假装完整。

**后续扩展**：

- 第三省：新增 `SHENLUN_BANK_PROVINCES` 项、meta、source、切片即可；页面 URL 仍默认江苏。
- 浙江错题录入：先定义浙江错因编码，不能把江苏 A–H 直接套过去。
- 浙江 4 周计划：单独设计，不复用江苏计划文案映射。
- 浙江独立方法论/带做：新增浙江 guide 与阅读 key，不能复用江苏页冒充。
- 若未来存储需要跨设备：先设计服务端合并，不把当前 localStorage 直接上传。
