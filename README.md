# 考公必胜！

行测学习数据仪表盘 + 备考计划。

## 目录

| 路径 | 说明 |
|---|---|
| `学习仪表盘-任务书.md` | 实施任务书（52 个任务卡、数据基线、验收标准） |
| `AGENTS.md` | 项目规则，AI 每轮自动读取 |
| `docs/adr/0001-metrics.md` | 指标口径决策（为什么这样算） |
| `docs/progress.md` | 每轮进展记录 |
| `dashboard/` | 代码根（npm workspaces） |

## 快速开始

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"

npm install          # 首次
npm run build        # 构建 web
npm run dev          # 开发（http://localhost:3000）
npm run verify       # 数据基线校验
```

## 约束

- 路径含中文与全角「！」，**所有命令加双引号**
- cookie 在 `dashboard/.secrets/cookie.txt`，**不入库、不打印**
- 数据库 `dashboard/data/fenbi.db`，只有 collector 能写

## 数据来源

粉笔网（fenbi.com）个人账号数据，通过 `packages/fenbi` 调用其 Web 接口采集。
仅用于个人学习用途。
