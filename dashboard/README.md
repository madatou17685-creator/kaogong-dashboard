# kaogong-dashboard

粉笔学习仪表盘 · 代码根（npm workspaces）。

> 仓库根还有一份总览 README，见 `../README.md`。

## 命令

```bash
npm run db:migrate                       # 应用迁移（幂等，checksum 防篡改）
npm run sync -- --history                # 回填练习历史（13 页 / 375 条）
npm run sync -- --reports                # 拉 151 份单场 report
npm run sync -- --status                 # 查看同步现状
npm run typecheck                        # 只查 packages/* + collector + scripts
npm run verify                           # 数据基线校验
npm run build                            # 构建 web
```

## 迁移 checksum 冲突

**现象**

```
✗ migrate failed: 迁移 0001_init 内容已变更（checksum de500a529225f64b → 638dc973fa7e6359）。
  已应用的迁移不允许修改；请新增一个迁移文件。
```

**原因**

`0001_init.sql` 曾被就地修改过（仅注释）。`migrate.ts` 用 sha256 前 16 位校验
已应用迁移的内容，文件变了就与库里的 `schema_migrations.checksum` 不一致。

这不是 bug，是设计：防止有人在已应用的迁移里偷偷改 DDL，导致不同机器上的
schema 分叉。

**处理**（本地单用户，数据可重灌）

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"
rm -f data/fenbi.db data/fenbi.db-wal data/fenbi.db-shm
npm run db:migrate
npm run sync -- --history
npm run sync -- --reports
npm run verify
```

**说明**

这是最后一次允许就地改 `0001_init.sql`（2026-10-19）。此后任何 schema 或
注释变更一律新建 `000N_*.sql`，规则见 `../docs/adr/0001-metrics.md` 的 D12。

## 目录

```
packages/fenbi   粉笔接口客户端（150ms 串行队列、重试、超时）
packages/db      Schema、迁移、repo 层（读写分离）
apps/collector   采集进程（唯一可写库）
apps/web         Next.js 仪表盘（只读）
scripts/verify.ts 数据基线校验
data/fenbi.db    SQLite（gitignore）
```
