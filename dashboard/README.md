# kaogong-dashboard

粉笔学习仪表盘 · 代码根（npm workspaces）。

> 仓库根还有一份总览 README，见 `../README.md`。

## 命令

| 命令 | 作用 | 是否写库 |
|---|---|---|
| `npm run dev` | 开发（127.0.0.1:3000） | 否 |
| `npm run build` | 构建 | 否 |
| `npm run start` | 生产启动（127.0.0.1:3000） | 否 |
| `npm run sync -- --incremental` | 增量采集 | 是 |
| `npm run sync -- --status` | 运维面板 | 否 |
| `npm run sync -- --rollup` | 重算日汇总 | 是 |
| `npm run settings` | 设置 writer（stdin JSON；web Server Action 调用） | 是 |
| `npm run verify` | 数据断言 | 否 |
| `npm test` | 纯函数单测 | 否 |
| `npm run backup` | VACUUM INTO 备份（保留 14 份） | 否（只读源库） |
| `npm run restore -- <file>` | 原子恢复；先停 web | 是（替换库文件） |
| `npm run a11y` | CDP 无障碍审计（9 页 × 深浅） | 否 |

- `--json` 仅用于 `--status` 与 `verify`；采集命令不支持。
- `--reports` 只补 `report_fetched_at IS NULL`，不刷新过期；日常用 `--incremental`。
- 数据库默认 `data/fenbi.db`；可用 `DB_PATH` 覆盖（web 需重启）。

### 完整命令

```bash
npm run db:migrate                       # 应用迁移（幂等，checksum 防篡改）
npm run sync -- --history                # 回填练习历史（13 页 / 375 条）
npm run sync -- --reports                # 拉 151 份单场 report
npm run sync -- --details                # 补 125 场练习的逐题明细
npm run sync -- --report-snapshot        # 写一条报告快照（append-only）
npm run sync -- --errors                 # 同步错题清单与生命周期
npm run sync -- --incremental            # 日常增量（推荐，5 分钟一次）
npm run sync -- --incremental --json     # 单行 JSON 结果（进度日志走 stderr）
npm run sync -- --rollup                 # 全量重算 daily_rollup（手动修复入口）
npm run sync -- --status                 # 查看同步现状
npm run settings                         # 设置 writer（从 stdin 读 JSON）
npm run backup                           # 备份到 backups/（VACUUM INTO，保留 14 份）
npm run restore -- /abs/path/fenbi-YYYYMMDD-HHmmss.db   # 恢复（先停 web；重启后生效）
npm run a11y -- --out=docs/evidence/m5/t56/a11y-after.json   # CDP 无障碍审计
npm run typecheck                        # 只查 packages/* + collector + scripts
npm run verify                           # 数据基线校验（122 条）
npm run verify -- --only=RPT             # 只跑报告组
npm run verify -- --only=RPT-03          # 只跑单条
npm run verify -- --only='!RTY'          # 排除重试组（117 条）
node --experimental-strip-types scripts/verify.ts --json   # 机器可读（stdout 仅一行 JSON）
npm run build                            # 构建 web
```

设置写入只允许走 collector writer（web 本身只读）：

```bash
echo '{"action":"updateExamDate","examDate":"2026-12-06"}' | npm run settings
```

> ⚠️ `--json` 仅用于 `--status` 与 `verify`；采集命令不支持。
> 且必须**直接用 `node` 调用**（或 `npm run --silent verify -- --json`）。
> 普通 `npm run` 会往 stdout 打印两行 banner（`> kaogong-dashboard@...` 和
> `> node ...`），污染 JSON。这是 npm 自身行为，脚本无法拦截。

## 命令语义对照（重要）

| 命令 | 选择范围 | 何时用 |
|---|---|---|
| `--reports` | 只补 `report_fetched_at IS NULL` | 首次回填、补漏 |
| `--reports --force` | 全部 151 场 | 怀疑数据过期、接口改版后重拉 |
| `--reports --ids X` | 指定场次（覆盖一切筛选） | 单场修复 |
| `--incremental` | 未拉 + 过期（`updated_time > fetched_at`）+ 时钟异常 | **日常轮询（推荐）** |
| `--details` | 只补 `detail_fetched_at IS NULL`，**无闸门** | 首次补明细 |
| `--incremental` 内的 detail | 额外要求 `report_fetched_at IS NOT NULL` | 保证骨架先就绪 |
| `--report-snapshot` | 每次运行新增一条快照（append-only） | 需要记录当前状态时 |
| `--errors` | 全量对比，按自然日判定清除 | 每轮同步 |
| `--rollup` | 全量重算 `daily_rollup` | 手动修复 / 怀疑日汇总过期时 |

> `--history` / `--reports` / `--details` / `--incremental` **成功后会自动重算**
> `daily_rollup`；`--rollup` 保留为手动修复入口。重算在采集写事务提交之后执行，
> 失败只记 `sync_runs(mode='rollup', status='failed')`，不会回滚已写入的采集数据。

> ⚠️ **日常不要用 `--reports`，用 `--incremental`**。
> `--reports` 只补「从没拉过」的场次，**不会刷新过期数据**；
> 用户重做卷子后 `updated_time` 变了，只有 `--incremental` 才会重拉。

## 运维面板

```bash
npm run sync -- --status            # 一屏：库大小 / 行数 / 待处理 / 新鲜度
npm run sync -- --status --verbose  # 加状态分布 + 最近 5 次同步（含 duration）
npm run sync -- --status --json     # 单行 JSON（stdout 无符号、无日志）
```

新鲜度三档：`< 6h ✓ 正常` / `6–24h ⚠ 超过 6 小时` / `> 24h ⚠⚠ 检查定时任务`。
`--status` 使用只读连接；`--json` 里的新鲜度是 `level: ok|warn|stale|never`，不含符号。

## 备份与恢复

```bash
npm run backup
# → backups/fenbi-YYYYMMDD-HHmmss.db（Asia/Shanghai，保留 14 份）

npm run restore -- /abs/path/backups/fenbi-YYYYMMDD-HHmmss.db
```

- 备份用 `VACUUM INTO`，会带上 WAL 中已提交的数据；只读源库，不写业务表。
- 同一秒重复备份会报错退出，不覆盖已有文件。
- **恢复前先停 web/collector**；恢复后重启 web（`cacheLife("max")` 不会自动失效）。
- 目标存在非空 `-wal` 时默认拒绝；确认已停进程可加 `--force`。
- 若备份早于迁移 `0006`，恢复后先跑 `npm run db:migrate`。
- 备份目录 `backups/` 已 gitignore。

## verify 分组

| 前缀 | 组 | 条数 |
|---|---|---|
| `RPT` | 报告口径（网络） | 9 |
| `HIS` | 练习历史（sessions） | 8 |
| `SES` | 单场 report（章节 / 考点） | 11 |
| `ANS` | 逐题明细（answers） | 12 |
| `SNP` | 报告快照（snapshots） | 9 |
| `ERR` | 错题清单（wrong_questions） | 4 |
| `INV` | 增量收敛不变量 | 5 |
| `RTY` | 重试策略（本地 mock） | 5 |
| `M2` | 指标层（日汇总 / 覆盖 / ROI / 折算分 / 速度 / 习惯 / 错题负债 / 套卷） | 38 |
| `M4` | M4 页面数据契约（总览 / 趋势 / 模块 / 错题 / 计划 / 设置） | 11 |
| `M5` | M5 打磨（同步状态 / 防抖 / 备份 / 无障碍） | 4 |
| `WEB` | Web 本地访问边界（静态） | 6 |
| | **合计** | **122** |

`--only` 规则：**排除优先于包含**；支持组前缀（`RPT`）与精确 id（`RPT-03`）两级匹配。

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

## 远程访问（可选，Tailscale）

> 本轮**只写文档，未启用**：本机未安装 tailscale，也没有执行 `tailscale serve`。
> 默认部署不需要这一步；只有想在手机/平板上看仪表盘时才做。

应用只监听 `127.0.0.1:3108`，本身**没有登录页**。远程访问靠 Tailscale
把本机端口反代进 tailnet，再由 tailnet ACL 决定谁能访问：

```bash
# 在 Mac 上（需先安装 Tailscale 并登录同一 tailnet）
tailscale serve --bg http://127.0.0.1:3108
tailscale serve status
tailscale serve reset        # 关闭反代
```

约束：

- **不用 Funnel**（`tailscale funnel` 会把服务暴露到公网）。
- **不开放公网端口**，不在路由器上做端口映射。
- **不把应用改成 `0.0.0.0`**，也不绑定 Tailscale IP；只反代 loopback。
- 应用无登录，安全性完全依赖 tailnet ACL；只把自己的设备加入 tailnet。
- 验证边界：本机 LAN IP 直连应失败（例如 `http://192.168.x.x:3108` 拒绝连接），
  只有 tailnet 内的设备通过 `tailscale serve` 地址能打开。
- 不要替用户自动执行 `tailscale serve`；是否启用由用户自己决定。

## 目录

> **M2 指标层已完成**：覆盖率 / ROI / 折算分 / 速度 / 习惯 / 错题负债 / 套卷。  
> M3 Web 骨架进行中；T3.5 本地访问边界本轮落地。

```
packages/fenbi   粉笔接口客户端（150ms 串行队列、重试、超时）
packages/db      Schema、迁移、repo 层（读写分离）
apps/collector   采集进程（唯一可写库）
apps/web         Next.js 仪表盘（只读）
scripts/verify.ts 数据基线校验
data/fenbi.db    SQLite（gitignore）
```
