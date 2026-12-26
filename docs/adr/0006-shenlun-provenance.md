# 0006 · 申论来源上屏（展示层 provenance）

> 日期：2026-11-19 ｜ 状态：**Superseded**（展示层 provenance 机制保留并已融入申论 5.0 架构，旧 `/shenlun/papers*` 与 `/shenlun/method` 路由已于 2026-12-26 下线；详见 [`docs/architecture.md`](../architecture.md#6-申论工坊架构shenlun)）
> 历史关联：[`docs/archive/shenlun-content-review.md`](../archive/shenlun-content-review.md)、[`docs/adr/0005-shenlun-multi-province.md`](0005-shenlun-multi-province.md)（原 M62.1 独立任务书已完结归档）

## 背景

申论题库的源数据是真实的第三方转录：江苏 28 题来自本地 4 册 docx，浙江 15 题来自粉笔导出 JSON，2025 江苏 A 是粉笔回忆版，2026 江苏四题答案是网络公开解析。`source/sources.json` 已经记录了册名、年份、版权与缺卷说明，但构建器只校验不输出，页面只显示内部册名（如「01_归纳概括题 · 第一题」），用户无法判断来源与可信度。

## 决策

### D1. provenance 只做展示层，不改题目与参考答案

- `sources.json` 升级为 `schemaVersion: 2`，新增 `provenance`：
  - 省级：`sourceKind / displayName / rightsNote / notes / missingYears / files[]`
  - 卷级例外：`paperOverrides[paperId]`，支持 `sourceKind / answerSourceKind / displayName / notes / files[]`
- `ShenlunBankManifest` 新增**可选** `provenance`；旧产物没有该字段时，页面退回原文案。
- 不修改 `references`、`organization`、`rubric`、`questionHash`；已有 attempt、整卷会话与统计全部不失效。

### D2. 外部原文件只做本机 sha256 存证

- 江苏 4 册 docx、浙江 5 份 raw JSON 在仓库外；只在 `sources.json` 记录文件名、字节数、sha256、核对日期。
- 2025 卷 4 个源文件的 sha256 从 `content/shenlun/source.json` 复制进提交版，避免只存在于 gitignore 的 `content/`。
- 文件缺失时写 `status: "missing"`，**不编造 hash**；`verified` 必须同时有 bytes/sha256/checkedAt。
- manifest 只写文件名与短 hash，不写本机绝对路径；SBL-12 会拦 `/Users/` 泄漏。

### D3. 页面必须能看懂「这题从哪来」

- 徽标四类：`本地转录 / 粉笔导出 / 回忆版 / 公开解析`。
- 作答页来源行改为：`2025 年江苏省考申论 A 卷 · 第一题（粉笔回忆版整理，非官方原卷）`。
- `/shenlun` 与 `/shenlun/papers` 显示「内容口径」：2025 回忆版、2026 公开解析、浙江 2022 缺卷。
- 方法页注明：带做与 `slm-16` 错题基线为 2025 江苏 A 粉笔回忆版。

## 为什么不改数据层

1. **改 references 会改 questionHash**：所有旧 attempt、整卷会话覆盖与自评都会失效。M24.10 已确立「只做 UI 映射，不改 references」的先例。
2. **复制原始 docx/raw 进仓库**：版权与体积都不合适；当前约定是仅个人本地学习、不公开分发。
3. **把 provenance 塞进每张卷**：15 卷会重复同一段版权说明；集中在 `sources.json` + manifest 一处，改一次全站生效。

## 后果

- `sourceHash` 会变化（`sources.json` 是源文件之一），但 `questionHash` 不变；SBL-02/SBL-11 的 2025 基线与证据 291/291 必须继续通过。
- 旧 manifest 缺 `provenance` 时，页面不渲染徽标与面板，不影响可用性。
- 外部文件换机/移动后，`files[]` 的 hash 仍可对照；但无法在另一台机器上重算，除非原文件仍在同一路径。
