# 进展记录

> 格式：`日期 / 任务ID / 实际耗时 / 偏差原因`
> 每完成一个任务卡追加一行。**不要事后补记**。

| 日期 | 任务 | 耗时 | 备注 |
|---|---|---|---|
| 2026-10-18 | 环境初始化（T0.1 部分） | 0.5h | 建仓库、workspaces、`@kg/fenbi`、`@kg/web`、`@kg/db`；`verify.ts` 9/9 通过 |
| — | — | — | — |

## 当前状态

- [x] 仓库根 `git init`（分支 main）
- [x] `dashboard/package.json`（`kaogong-dashboard`，workspaces）
- [x] `packages/fenbi`：config / http / api 已库化，新增 `getExerciseReport` / `getExerciseDetail` / `getQuizzes`
- [x] `.secrets/cookie.txt`（600，已 gitignore）
- [x] `apps/web`：Next.js 16.4.2 脚手架，`npm run build` 通过
- [x] `scripts/verify.ts`：报告口径 9 项断言全过
- [x] `AGENTS.md`、`docs/adr/0001-metrics.md`
- [ ] T0.3 `.env` 实际写入（目前只有 `.env.example`）
- [ ] T0.4 迁移脚本与建表（属 M1，T1.1）

## 待记录

- 首次 `npm install` 出现 `5 high severity vulnerabilities`（Next.js 依赖树），暂不处理，等 M5 性能阶段统一评估。
- `create-next-app` 在 `dashboard/` 下用 `apps/web` 目标成功；用 `apps/web` 且父目录不存在时会报 "path is not writable"，需先 `mkdir -p apps`。
