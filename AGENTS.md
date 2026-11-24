# 项目规则（AGENTS.md）

> 本文件由 OpenCode 每轮自动读取。**冲突时以本文件为准**，任务书负责「做什么」，本文件负责「怎么做与不许怎么做」。

## 0. 路径

```
仓库根   /Users/faust/Documents/考公必胜！
代码根   /Users/faust/Documents/考公必胜！/dashboard
旧 MCP   /Users/faust/Documents/opencode项目/粉笔mcp   （只读参考）
```

路径含中文与全角「！」，**所有 shell 命令必须加双引号**。

## 1. 必读

- `学习仪表盘-任务书.md` —— 任务卡、验收标准、数据基线（**只读，不改验收标准**）
- `docs/adr/0001-metrics.md` —— 指标口径决策
- `docs/progress.md` —— 已完成的任务与偏差记录

## 2. 硬性约束

1. **绝不修改旧 MCP**：`opencode项目/粉笔mcp/` 下的 `src/`、`dist/`、`package.json`、`cookie.txt` 一行不动。只允许读取源码作参考。
2. **绝不读取、打印、提交 cookie 内容**：只通过 `FENBI_COOKIE_FILE` 路径引用。任何命令不得 `cat .secrets/cookie.txt`。
3. **数据库读写分离**：`apps/web` 只读（`readonly: true` 打开），只有 `apps/collector` 能写。
4. **口径必须上屏**：每个数字旁必须能追溯「来源 + 样本量 n」。报告口径（国考行政执法）与单场口径（智能练习）**永不混算**。
5. **禁止 mock 数据进页面**：库为空就显示空态与引导，不许造假数字。
6. **请求限速**：复用 `packages/fenbi` 的 150ms 串行队列，**禁止并发请求粉笔**（风控风险）。
7. **不改验收标准**：数字对不上时，先诊断（接口变了？解析错了？），不许改 `scripts/verify.ts` 的断言。

## 3. 完成定义（DoD）

一个任务算完成，必须**同时**满足：

- [ ] 代码已落盘，`npm run build` 通过，无新增 `any`
- [ ] 有可复现的验证命令 + **贴出真实输出**（不是"应该没问题"）
- [ ] 相关断言已写进 `scripts/verify.ts`
- [ ] 在 `docs/progress.md` 追加一行：`日期 / 任务ID / 实际耗时 / 偏差原因`
- [ ] 未引入任务书范围外的改动（范围外想法记进 `docs/backlog.md`）

## 4. 工作方式

- **两段式**：先出方案（文件清单 + 每个文件职责 + 验证方式），确认后再写代码。
- **小步提交**：每完成一个任务卡提交一次，message 形如 `feat(m1): sync history and session reports`。
- **不跨任务**：一次会话最多推进 4 个任务卡，超出就停下收尾。
- **遇到不确定**：先问，不要猜接口字段；猜错的代价远大于多问一句。

## 5. 禁用

- 不用 `npm init -y`（中文文件夹名会报 `Invalid name`）
- 不用 `create-next-app .`（同上；必须在 `dashboard/` 下写 `apps/web`）
- 不新增依赖不说明理由
- 不做任务书范围外的"顺手优化"
- 不把 `data/`、`.secrets/`、`*.db`、`node_modules/` 提交进 git

## 6. 技术栈（已定，不讨论）

| 层 | 选型 |
|---|---|
| 运行时 | Node 24 + TypeScript（`--experimental-strip-types` 直接跑 .ts） |
| Web | Next.js 16 App Router + React 19 |
| 样式 | Tailwind v4 + shadcn/ui |
| 图表 | Recharts 3 / react-activity-calendar / @number-flow/react |
| 数据 | SQLite（`node:sqlite` 内置，避免 better-sqlite3 编译） |
| 认证 | 无认证；仅监听 127.0.0.1 |
| 部署 | 本机 `npm start` + launchd 自启 |

## 7. 视觉基调

- 浅色暖白画布 `#FAF9F5` / 侧栏暖石 `#F4F3EE` / 卡片 `#FFFFFF` / 暖石层级 `#F0EFEA`·`#E6E4DC` / 边框 `#141413` 9–17%；深色暖炭黑 `#1B1A18` / 卡片 `#23221F` / 侧栏 `#161513` / 边框 `#F2F0E8` 10–18%
- accent 陶土橙 `#D97757`（深色 `#DF8867`）用于链接、主行动与主数据；today 表面采用温润暖石/暖炭底 + 陶土标线；正负向只用低饱和大地绿/红
- 大标题使用轻字重衬线体（人文编辑感），正文无衬线、KPI 与表格数字统一 `tabular-nums`；卡片圆角 12px、控件圆角 8px，**无渐变、无重阴影、无玻璃拟态**
- 图标统一使用极细线性图标（`stroke-width: 1.5`），多用留白与 1px 细线建立层级
