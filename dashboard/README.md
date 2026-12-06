# kaogong-dashboard

粉笔学习仪表盘 · 代码根（npm workspaces）。

> 仓库根还有一份总览 README：[`../README.md`](../README.md)。
> 接手先读：[架构](../docs/architecture.md) · [指标字典](../docs/metrics.md) · [交接手册](../docs/handover.md)；
> 指标口径：[ADR](../docs/adr/0001-metrics.md)；进度与偏差：[`../docs/progress.md`](../docs/progress.md)；
> 任务与验收：[`../学习仪表盘-任务书.md`](../学习仪表盘-任务书.md)。

## 1. 依赖

| 依赖 | 要求 | 说明 |
|---|---|---|
| macOS | 支持 launchd | 本机部署；Linux 可手动跑，但没有 launchd |
| Node.js | **>= 24** | 用内置 `node:sqlite`，不需要 better-sqlite3 |
| npm | 随 Node 安装 | 所有命令在 `dashboard/` 下执行 |
| 粉笔账号 | 有效 cookie | 放在 `.secrets/cookie.txt`，绝不提交、绝不打印 |

```bash
node -v     # v24.x
npm -v
```

## 2. 首次启动（从零到可访问）

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"

npm install
cp .env.example .env

mkdir -p .secrets
cp /path/to/your/cookie.txt .secrets/cookie.txt
chmod 600 .secrets/cookie.txt

npm run db:migrate
npm run build
npm start
```

打开 <http://127.0.0.1:3108>。健康检查：

```bash
curl -fsS http://127.0.0.1:3108/api/health
# {"ok":true,"db":"ok","rows":{"sessions":375}}
```

首次取数（库为空时按顺序跑一次）：

```bash
npm run sync -- --history      # 练习历史（375 条）
npm run sync -- --reports      # 单场报告（151 份）
npm run sync -- --details      # 逐题明细（125 场）
npm run sync -- --errors       # 错题清单与生命周期
npm run sync -- --report-snapshot  # 报告快照（总览预测分/模块掌握度）
npm run sync -- --incremental  # 之后日常增量
```

> cookie 只通过文件路径引用。不要 `cat`、不要贴到聊天、不要提交。
> `.env` 不提交；collector 不自动加载 `.env`，默认值与示例一致，
> 需要覆盖时用 `export DB_PATH=...` 或在 launchd plist 里设置。

## 3. 端口与访问边界

| 环境 | 命令 | 地址 |
|---|---|---|
| 开发 | `npm run dev` | `http://127.0.0.1:3107` |
| 生产 | `npm start` | `http://127.0.0.1:3108` |

- **只监听 `127.0.0.1`**，不是 `0.0.0.0`，局域网其他设备直连会失败。
- 应用本身没有登录页；默认假设「只有本机 / 本人 Tailscale tailnet 设备能访问」。
- 两个 SQLite 库分工明确：
  - `data/fenbi.db`：collector 唯一写库（设置转发给 collector writer）；`apps/web` 以 `readonly: true` 只读打开。
  - `data/learning.db`（Schema v7）：`apps/web` 通过 `/api/learning` 与 `/api/shenlun` 读写，持久化教程进度/刷题记录/笔记/手写批注/3-7-14 天遗忘队列、速算练习记录与跨端配置（`suansuan_runs` / `suansuan_state`），以及申论 2.0 全部作答/自评/批注/整卷/大小题工作坊状态；Mac 与 iPad 共用同一份服务端数据。
- 若构建只读部署包（`npm run site:build`），`KG_READONLY_SITE=1` 会拒绝 `/api/sync` 与设置 Server Action；`KG_ALLOW_LEARNING_WRITES=1` 只放行 `/api/learning` 与 `/api/shenlun`，学习库指向平台 `$DATA_DIR`（实例临时目录，重启/重新部署会清空）。重建前先跑 `npm run site:pull` 把线上学习进度拉回本机 `learning.db`，否则新实例会从旧快照开始。
- 更新线上站点的固定顺序：
  ```bash
  npm run site:pull
  KG_STANDALONE=1 npm run build -w @kg/web
  npm run site:build
  zcode-site deploy .zcode-site/stage
  ```
  `site:pull` 会先 `npm run backup` 再合并线上导出；`site:build` 会把最新 `learning.db` 和新版 `fenbi.db.gz` 打包进 stage，新实例启动时把 `fenbi.db.gz` 解压到 `$DATA_DIR`、把 `learning.db` seed 到同一目录（单文件超过平台 25MB 上限，所以 fenbi.db 必须压缩）。
- 不要把端口改成 `0.0.0.0`，也不要做公网端口映射。
- 确认监听地址：

```bash
lsof -nP -iTCP:3108 -sTCP:LISTEN
# node ... TCP 127.0.0.1:3108 (LISTEN)
```

## 4. 同步（collector）

collector 是唯一能写库的进程；web 只读。

```bash
npm run sync -- --status            # 只读运维面板
npm run sync -- --status --verbose  # 状态分布 + 最近 5 次同步
npm run sync -- --incremental       # 日常增量（推荐）
npm run sync -- --incremental --json  # 单行 JSON（日志走 stderr）
npm run sync -- --history           # 全量回填练习历史
npm run sync -- --reports           # 只补从没拉过的 report
npm run sync -- --details           # 只补从没拉过的逐题明细
npm run sync -- --report-snapshot   # 写一条报告快照（append-only）
npm run sync -- --errors            # 同步错题清单与生命周期
npm run sync -- --rollup            # 全量重算 daily_rollup
```

### 常驻轮询 `--watch`

```bash
npm run sync -- --watch
npm run sync -- --watch --interval-ms 5000
```

- `--watch` **隐含 `--incremental`**，不能与 `--history` / `--reports` /
  `--details` / `--report-snapshot` / `--errors` / `--status` / `--rollup` 混用。
- 间隔优先级：`--interval-ms` > `SYNC_INTERVAL_MS` > `300000`；最小 **1000ms**。
- 每轮结束才 sleep，上一轮没结束不会叠加。
- 每轮日志：`requests / inserted / updated / remaining` + 下次轮询时间。
- `SIGINT` / `SIGTERM`：睡眠中立即退出；运行中跑完当前轮再退出；
  第二次信号强制退出。退出前会 `finishRun`，不留 `running` 残留。
- **不支持 `--json`**；`--json` 只给单次 `--status` 与 `--incremental`。

> `--incremental` / `--watch` 只覆盖 history → reports → details；
> 错题与报告快照仍需单独跑 `--errors` / `--report-snapshot`。

日常手动检查：

```bash
npm run sync -- --status
tail -n 50 logs/collector.log
```

## 5. 备份与恢复

```bash
npm run backup
# 同时快照 data/fenbi.db 与 data/learning.db → backups/（Asia/Shanghai，保留最近 14 份）

npm run restore -- /abs/path/backups/fenbi-YYYYMMDD-HHmmss.db
# 或恢复学习库：
npm run restore -- /abs/path/backups/learning-YYYYMMDD-HHmmss.db --target learning
```

规则与顺序：

1. 备份用 `VACUUM INTO`，只读源库，包含 WAL 中已提交的数据（`fenbi.db` 与 `learning.db` 会配对导出，同时提供 `learning.db` JSON 全量导出检查/恢复接口）。
2. **恢复前停 web 和 collector**（launchd 用 `bootout`，不要只 `kill`，
   否则 KeepAlive 会拉起）：
   ```bash
   launchctl bootout gui/$(id -u)/com.kaogong.dashboard.web
   launchctl bootout gui/$(id -u)/com.kaogong.dashboard.collector
   ```
3. 执行 `npm run restore -- <file>`。目标有非空 `-wal` 时默认拒绝；
   确认进程已停可加 `--force`。
4. **恢复后必须重启 web**：Next.js 运行时缓存不会因覆盖磁盘库文件自动刷新。
   ```bash
   launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.kaogong.dashboard.web.plist
   launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.kaogong.dashboard.collector.plist
   ```
5. 若备份早于迁移，先跑 `npm run db:migrate` 再启动 web。

## 6. launchd 开机自启

```bash
./deploy/install.sh          # 渲染 plist + plutil -lint + bootstrap + kickstart
./deploy/uninstall.sh        # bootout + 删除两个 plist（保留 data/backups/logs）
```

`install.sh` 会：

- 确认 macOS、Node >= 24、npm、`apps/web/.next`、`data/fenbi.db`；
- 把 `deploy/launchd/*.plist` 的 `__DASHBOARD_ROOT__` / `__NPM__` 替换成真实路径；
- 写到 `~/Library/LaunchAgents/`，逐份 `plutil -lint`；
- `bootout` 旧 agent → `bootstrap` → `kickstart -k`；
- 轮询 `/api/health` 最多 30 次；**不加 sudo、不重启 Mac**。

验证与操作：

```bash
launchctl print gui/$(id -u)/com.kaogong.dashboard.web | grep -E "state =|pid ="
launchctl list | grep com.kaogong

# 改了 .next 或环境变量后重启 web
launchctl kickstart -k gui/$(id -u)/com.kaogong.dashboard.web

# 日志
tail -n 50 logs/web.log logs/web.err.log
tail -n 50 logs/collector.log logs/collector.err.log
```

两个 agent：

| Label | 作用 | 日志 |
|---|---|---|
| `com.kaogong.dashboard.web` | `npm start`（3108） | `logs/web.log` / `logs/web.err.log` |
| `com.kaogong.dashboard.collector` | `npm run sync -- --watch` | `logs/collector.log` / `logs/collector.err.log` |

> 真实重启验证：`kern.boottime` 2026-10-20 23:56:42，launchd 于 23:57:30 启动
> （web PID 812 / collector PID 808），`/api/health` 200；此前 bootstrap/kickstart
> 与 kill 后 1s 自愈也已验证。
> `logs/` 已 gitignore。

## 7. 远程访问（Tailscale，已启用）

应用只监听 `127.0.0.1:3108`，本身**没有登录页**。远程访问靠 Tailscale
把本机端口反代进 tailnet，再由 tailnet ACL 决定谁能访问。当前已启用：

```bash
tailscale serve --bg --https=443 http://127.0.0.1:3108
tailscale serve status                 # 查看实际地址
tailscale serve --https=443 off        # 关闭反代
tailscale serve reset                  # 清空全部 Serve 配置
```

访问地址形如 `https://<node>.<tailnet>.ts.net/`，实际主机名用
`tailscale serve status` 查看；本文档不记录完整 tailnet 主机名。

前提与状态：

- Tailscale 已安装并登录同一 tailnet；iPad 上也要装 Tailscale 并保持连接。
- tailnet 已启用 HTTPS Certificates，证书由 Let's Encrypt 自动签发并续期。
  节点名会出现在公开的 Certificate Transparency 日志里，不要用敏感主机名。
- `serve` 配置由 tailscaled 持久化，重启后仍在；用 `tailscale serve status` 确认。
- Mac 睡眠或关机时不可达；使用时保持 Mac 唤醒并联网。
- 应用无登录，安全性完全依赖 tailnet ACL + 服务端写路由同源校验（Origin/Host）；只把自己的设备加入 tailnet。
- 教程进度/笔记/批注、申论 2.0 全部状态与速算训练记录均持久化在 `data/learning.db`（由 `/api/learning`、`/api/shenlun` 同步），Mac 本机与 iPad 访问时自动共享同一份学习账本。

约束：

- **不用 Funnel**（`tailscale funnel` 会把服务暴露到公网）。
- **不开放公网端口**，不在路由器上做端口映射。
- **不把应用改成 `0.0.0.0`**，也不绑定 Tailscale IP；只反代 loopback。
- 启用/关闭由用户决定；不要让脚本或定时任务自动打开。

验证边界：

```bash
curl -sS -o /dev/null -w '%{http_code}\n' https://<node>.<tailnet>.ts.net/api/health  # 200
curl -sS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3108/api/health             # 200
curl -sS -o /dev/null -w '%{http_code}\n' http://192.168.x.x:3108/api/health           # 连接失败
lsof -nP -iTCP:3108 -sTCP:LISTEN                                                       # 127.0.0.1:3108
```

## 8. 常见故障

| 现象 | 原因 | 处理 |
|---|---|---|
| 日志出现 401 / 登录已失效 / `auth_error` | cookie 过期 | 重新导出 cookie 覆盖 `.secrets/cookie.txt`，`chmod 600`，再跑 `npm run sync -- --incremental` |
| 页面一直空 / 顶栏「从未成功同步」 | 空库或首轮未跑 | 按 §2 的顺序跑 `--history` → `--reports` → `--details` |
| `EADDRINUSE` / 端口被占 | 手动服务与 launchd 同时跑 | `lsof -nP -iTCP:3108 -sTCP:LISTEN`；停掉多余进程或 `launchctl bootout` 对应 agent |
| `database is locked` | 两个 collector 同时写 | 只保留一个 `--watch`；`pgrep -fl "collector/src/index.ts"` 排查，bootout 重复 agent；不要并发跑采集命令 |
| 改了代码但页面没变 | `next start` 不会热更新，`.next` 过期 | `npm run build`，再 `launchctl kickstart -k ...web` |
| 恢复备份后还是旧数据 | `cacheLife("max")` 进程内缓存 | 重启 web（bootout + bootstrap 或 `kickstart -k`），不是只刷新浏览器 |
| `/api/health` 503 | 数据库缺失 / 未迁移 | 确认 `DB_PATH`；`npm run db:migrate`；看 `logs/web.err.log` |
| launchd 起不来 | plist 路径 / Node PATH / 权限 | `plutil -lint ~/Library/LaunchAgents/com.kaogong.dashboard.*.plist`；`launchctl print`；看 `logs/*.err.log` |
| 迁移 checksum 冲突 | 已应用的迁移被改过 | 不要改历史迁移；新增 `000N_*.sql`。本地可重建库后重灌 |
| `npm run verify` 的 RPT 组失败 | 网络 / cookie | 先 `curl /api/health` 与 `npm run sync -- --status`，再按报错重跑 |

## 8.5 申论 2.0 与教程 IR 工作台

- **申论 2.0（`/shenlun`）**：按省份切片（`jiangsu-a` / `zhejiang-a`），包含 `/shenlun/method`（方法图谱与母题精讲）、`/shenlun/xiaoti`（小题工作台与微练）、`/shenlun/essay`（大作文训练工坊）、`/shenlun/papers`（整卷模式）与 `/shenlun/errors`（归因错题与复盘），所有作答/草稿/自评/材料批注/工作坊数据全部存入 `data/learning.db`（兼容旧 `localStorage` 一次性无损迁移）；旧 `/tutorials/shenlun*` 路由永久重定向到 `/shenlun*`。
- **行测 8 门 IR 教程**：`ziliaofenxi`、`yanyu`、`xingshi`、`lunzheng`、`tuxing`、`shuliang`、`dingyi`、`yituowu` 统一走 `content/.ir/` + 新版「1·学方法 ↔ 2·盲测练」工作台，配合全局刷题中心 `/tutorials/practice`（含 3/7/14 天到期复习）与错题/笔记汇总 `/tutorials/notebook`。
- 题库构建：

```bash
npm run shenlun:bank:build -- --dry-run
npm run shenlun:bank:build
npm run tutorial:ir
```

- 验证：

```bash
npm run verify -- --only=SL2,WB,PR,IR,DY,YTW
npm run e2e:shenlun-bank
npm run e2e:shenlun-workbench
npm run e2e:yituowu
```

## 9. 验收

以实时脚本输出为准，可用 `--help` 查看当前全部分组与条数：

```bash
npm test                                    # 纯函数与数据库单测
npm run typecheck                           # TypeScript 全量检查
npm run build                               # Next.js 16 生产构建
npm run verify -- --help                    # 查看当前动态分组列表与总条数
npm run verify -- --only=M5,COL,SS,SL2,PR,WB,IR
```

速算练习：

```bash
npm run suansuan:build -- --source "/Users/faust/Downloads/考公资料/速算练习"
npm run verify -- --only=SS
npm run e2e:suansuan -- --base=http://127.0.0.1:3108 --out=docs/evidence/m20/e2e.json
# 数据页记录写入 learning.db（suansuan_runs / suansuan_state）；草稿板笔迹仅保存在当前题内存，不写 localStorage。
```

## 附录：目录

```text
packages/fenbi    粉笔接口客户端（150ms 串行队列、重试、超时）
packages/db       双库 Schema（fenbi.db + learning.db v7）、迁移、repo 层、查询与指标纯函数
packages/tutorial 8 门行测 IR 教程 + 申论 2.0 题库 / 方格引擎 / 方法模型
packages/suansuan 速算题库 / 判分 / 会话 / 统计纯逻辑（. 与 ./bank 分入口）
apps/collector    fenbi.db 唯一写进程（--watch 常驻 + 心跳互斥锁）
apps/web          Next.js 16 仪表盘（fenbi.db 只读；learning.db via /api/learning & /api/shenlun）
deploy/launchd    launchd plist 模板 + install.sh / uninstall.sh
scripts/verify.ts 数据与工程基线校验（npm run verify -- --help 查看动态分组）
content/          教程正文与 IR 产物（.ir / assets / ocr 等 gitignored）
data/             fenbi.db + learning.db（gitignore）
backups/          双库 VACUUM INTO 备份（gitignore）
logs/             launchd 日志（gitignore）
```
