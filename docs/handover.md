# 交接手册

> 最后校准：2026-12-27（以 `main` 真实代码与实测命令为准）
> 目标：新人阅读 `AGENTS.md` + `docs/architecture.md` + `docs/metrics.md` + 本文件 + `dashboard/README.md` / `dashboard/apps/web/PRODUCT.md` / `dashboard/apps/web/DESIGN.md`，即可零歧义接手。
> 若本机仓库路径含中文、空格或全角符号，**所有 shell 路径参数请加双引号**。

## 1. 5 分钟跑起来

在仓库根目录下进入代码根 `dashboard/`：

```bash
cd dashboard

npm install
cp .env.example .env

mkdir -p .secrets
cp /path/to/cookie.txt .secrets/cookie.txt
chmod 600 .secrets/cookie.txt

npm run db:migrate          # 初始化 / 迁移 data/fenbi.db（9 份迁移）
npm run tutorial:ir         # 若 content/.ir 尚未构建，编译 7 门行测 IR
npm run build
npm start
```

打开 <http://127.0.0.1:3108>，或做健康检查：

```bash
curl -fsS http://127.0.0.1:3108/api/health
# {"ok":true,"db":"ok","rows":{"sessions":...}}
```

- 开发：`npm run dev` → `http://127.0.0.1:3107`
- 生产：`npm start` → `http://127.0.0.1:3108`
- 两者默认只监听 loopback（`127.0.0.1`），无登录页；所有写接口（`/api/learning`、`/api/shenlun`、`/api/qbank`、`/api/sync` 与 Settings Server Actions）强制同源 `Host` / `Origin` 校验。
- `data/learning.db`（Schema **v11**）会在 Web 首次写入或运行学习相关脚本时按需自动建表与无损迁移，无需手工执行 SQL。
- 首次取数（`fenbi.db` 空库时按顺序跑一次）：
  `--history` → `--reports` → `--details` → `--errors` → `--report-snapshot`，之后日常跑 `--incremental`。

## 2. 日常运维

### 2.1 macOS 本机（launchd）

```bash
cd dashboard

# 服务状态
launchctl list | grep com.kaogong
launchctl print gui/$(id -u)/com.kaogong.dashboard.web | grep -E "state =|pid ="

# 日志
tail -n 50 logs/web.log logs/web.err.log
tail -n 50 logs/collector.log logs/collector.err.log

# 同步现状 / 手动增量
npm run sync -- --status
npm run sync -- --incremental

# 双库备份（VACUUM INTO 同时快照 fenbi.db 与 learning.db，各保留 14 份）
npm run backup

# 更新代码后（next start 不热更新，构建后必须重启 web）
npm run build
launchctl kickstart -k gui/$(id -u)/com.kaogong.dashboard.web
```

安装 / 卸载本机自启（模板位于 `dashboard/deploy/launchd/`）：

```bash
./deploy/install.sh
./deploy/uninstall.sh
```

恢复备份（**务必先停 web 与 collector，恢复后再拉起**）：

```bash
launchctl bootout gui/$(id -u)/com.kaogong.dashboard.web
launchctl bootout gui/$(id -u)/com.kaogong.dashboard.collector

# 恢复 fenbi.db
npm run restore -- /abs/path/backups/fenbi-YYYYMMDD-HHmmss.db
# 或恢复 learning.db
npm run restore -- /abs/path/backups/learning-YYYYMMDD-HHmmss.db --target learning

launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.kaogong.dashboard.web.plist
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.kaogong.dashboard.collector.plist
```

### 2.2 Linux 云服务器（systemd，可选）

仓库同时提供 Linux systemd 模板与一键发布脚本（位于 `dashboard/deploy/linux/`）：

- 服务端安装 / 卸载：`./deploy/linux/install.sh` / `./deploy/linux/uninstall.sh`（注册 `kaogong-web.service` 与 `kaogong-collector.service`）。
- 开发机一键发布：`./deploy/linux/publish.sh ubuntu@<服务器IP> [--skip-npm-ci]`（保护云端 `data/`、`.secrets/`、`.env`、`backups/`、`logs/`，发布前自动备份并重启服务）。
- 远程访问通过 Tailscale 内网 + `KG_ALLOWED_HOSTS` 白名单，不直接暴露公网端口。

## 3. 排障速查

| 现象 | 原因 | 处理 |
|---|---|---|
| 日志 401 / 453 / `auth_error` | 粉笔 cookie 失效 | 覆盖 `.secrets/cookie.txt`，`chmod 600`，再跑 `--incremental`；collector 每次请求实时读文件，无需重启 |
| `EADDRINUSE` | 3108 / 3107 被占 | `lsof -nP -iTCP:3108 -sTCP:LISTEN`；停掉多余进程，或 `launchctl bootout` 重复 agent |
| `database is locked` | 两个 collector 同时写 `fenbi.db` | 只保留一个 `--watch`；`pgrep -fl "collector/src/index.ts"`；bootout 重复 agent |
| 改了代码但页面仍是旧版 | `next start` 不热更新，`.next` 过期 | `npm run build` 后重启 web（`launchctl kickstart -k ...web` 或 `systemctl restart kaogong-web`） |
| 恢复备份后仍显示旧数据 | Next.js `cacheLife("max")` 进程内缓存 | 重启 web 服务，不是只刷新浏览器 |
| `/api/health` 503 | `fenbi.db` 缺失或未迁移 | 确认 `DB_PATH`；执行 `npm run db:migrate`；查看 `logs/web.err.log` |
| `verify` 的 `RPT` 组失败 | 网络波动 / cookie 失效 / 粉笔接口变动 | 先跑 `curl /api/health` 与 `npm run sync -- --status`，再单独复测 `npm run verify -- --only=RPT` |
| launchd 起不来 | plist 路径 / Node PATH / 权限问题 | `plutil -lint ~/Library/LaunchAgents/com.kaogong.dashboard.*.plist`；`launchctl print`；查 `logs/*.err.log` |
| 顶栏红点但数据不旧 | 顶栏圆点表达 `dataAsOf` 新鲜度，而非单次 run 状态 | 失败详情看总览横幅或设置页「最近 run」；两者语义分离（ADR D27） |
| 测试/盲测污染个人进度 | 未指定沙盒库直接写 `data/learning.db` | 测试与盲测审查必须设置 `KG_LEARNING_DB_PATH=/tmp/.../learning.db` 或走 `--mode=frozen` |

## 4. 已知口径与运行边界

1. **多考情预设与蓝图 `target_accuracy`**：系统内置 **国考地市/执法（130 题）**、**江苏 A（135 题）**、**浙江 A（120 题）**、**广东（90 题）** 四套预设；`packages/db/src/queries/priority.ts` 已优先读取激活蓝图的 `target_accuracy` 计算模块与叶子缺口/ROI，设置页切换预设会同步更新总览折算分与教程核心/拓展分组。
2. **PPR 404 状态码**：`/sessions/<不存在>` 在 Next.js PPR 下返回 **HTTP 200 + 404 页面内容**，属框架已知行为，并非 500。
3. **live 题库漂移**：粉笔每日加题；`RPT` 组对 live 排名百分位等指标使用相对快照的容差校验，不追每日新增。
4. **笔记/收藏不落 `fenbi.db`**：`fenbi.db` 仅持久化错题清单；粉笔端笔记/收藏按需从 live 接口对账读取。
5. **`.env` 不是 collector 的自动配置源**：collector 直接读取 `process.env`，不自动加载 `dashboard/.env`；需要覆盖默认值时请 `export` 或写入 launchd plist / systemd unit。
6. **`sessions` 排名字段**：仅存 `paper_rank_pct`（0–100），无 `score_rank`。
7. **HTTP 453 与同步横幅**：粉笔无效 cookie 实测返回 453，`@kg/fenbi` 已与 401 一并归为 `AuthError`；`apps/web/src/lib/sync-banner.ts` 已将全部 7 类采集失败/载荷异常状态（`failed`、`auth_error`、`cursor_stuck`、`bad_page`、`too_many_pages`、`empty_page`、`duplicate_exercise`）纳入红色横幅（由 `UI-04` 门禁守护）。
8. **双库只读/读写边界**：`fenbi.db` 仅 `apps/collector` 写、`apps/web` 全程 `readonly: true`；`learning.db`（Schema v11）由 `apps/web` 通过同源 API（`/api/learning`、`/api/shenlun`、`/api/qbank`）读写，不再以浏览器 `localStorage` 作为主存。
9. **离线与隐私红线**：零外部 CDN 请求（字体走本地 `@fontsource/*`，图片走本地静态路由）；严禁读取、打印或提交 `dashboard/.secrets/cookie.txt` 与 `dashboard/.env`；严禁修改或删除 Next.js 自动维护的 `dashboard/apps/web/AGENTS.md`。

## 5. 关键文件地图

| 位置 | 内容 |
|---|---|
| `AGENTS.md` | 仓库常驻项目守则（数据边界、UI 门禁、教研不变量、技能索引） |
| `docs/architecture.md` | 双库架构、7 门行测 IR、申论工坊、FSRS-6、速算与部署拓扑 |
| `docs/metrics.md` | 粉笔指标字典（公式 / 来源 / 样本口径 / ADR 链接） |
| `docs/adr/0001-metrics.md` | D1–D31 口径决策（含 `#d1`…`#d31` 锚点）与其余 ADR（`0002`–`0008`，其中 `0004`–`0007` 已标 `Superseded`） |
| `docs/backlog.md` | 当前仍真实存在的 P0–P2 待办（历史已完结项归档于 `docs/archive/backlog-history.md`） |
| `dashboard/apps/web/PRODUCT.md` | 五大核心业务域与产品定位 |
| `dashboard/apps/web/DESIGN.md` | Paper-and-Ink Risograph 唯一视觉事实源 |
| `dashboard/docs/ink-engine.md` | 原生手写笔迹内核设计（批注与速算草稿共用） |
| `dashboard/packages/fenbi/src/` | 粉笔 HTTP 客户端（150ms 串行队列、重试、AuthError 401/453） |
| `dashboard/packages/db/src/` | 双库 Schema（`fenbi.db` 9 迁移 + `learning-schema.ts` v11）、repo（含 `qbank-repo.ts`）、查询、`fsrs.ts`（FSRS-6）、4 考情预设 |
| `dashboard/packages/tutorial/src/` | 7 门行测教程源与 IR 编译器（`ir/`）、申论题库/15 讲课表/176 张素材卡/44 份方法模型/Murphy 方格引擎 |
| `dashboard/packages/suansuan/src/` | 速算 61/62 期题库、判分容差与统计纯函数 |
| `dashboard/packages/qbank/src/` | 独立成套题库 schema / 注册表 / 定位高亮匹配 / 多科结构驱动校验器 |
| `dashboard/apps/collector/src/` | 采集 CLI（`history`/`reports`/`details`/`errors`/`snapshot`/`incremental`/`watch`/`status`/`settings`）与载荷闸门 |
| `dashboard/apps/web/src/` | Next.js 16 仪表盘、行测 7 门 IR 工作台、独立题库（`/qbank`）、申论工坊、速算训练与同源 API |
| `dashboard/scripts/verify.ts` | 动态基线与工程不变量校验器（30 组 / 375 条） |
| `dashboard/deploy/` | macOS `launchd/` 与 Linux `linux/` 部署模板与安装/发布脚本 |

## 6. 标准验收基线

以下命令均在 `dashboard/` 下执行：

```bash
cd dashboard

npm run lint                                    # ESLint + React 19 Compiler（要求 0 error / 0 warning）
npm run typecheck                               # TypeScript 全量检查（0 error）
npm test                                        # 910/910 通过（46 suites，node --test，含 HTTP API 集成测试）
npm run build                                   # Next.js 16 生产构建
npm run qbank:verify                            # 独立题库（/qbank）结构、定位高亮、分类与资产校验
npm run verify -- --mode=frozen                 # 13/13 离线合成库公式/口径锁（不碰生产库）
npm run verify -- --only=FRZ,INV,COL,M5,UI,QB,SL2,WB,PR,IR,SS
npm run verify                                  # 30 组 / 375 条（RPT 需网络与有效 cookie）
```

实时分组以 `npm run verify -- --help` 为准，当前基线（**30 组 / 375 条**）：

```text
FRZ 13 / RPT 9 / HIS 8 / SES 11 / ANS 12 / SNP 9 / ERR 4 / INV 5 / COL 12 / RTY 5
/ M2 38 / M4 12 / M5 4 / WEB 19 / UI 7 / QB 3 / TUT 22 / YAN 26 / PD 5 / TX 33 / SL 27
/ KT 6 / ST 6 / IR 20 / WB 7 / PR 6 / SL2 20 / M15 5 / SS 14 / ZLX 7 = 375
```

教程、申论与 UI 专项验收命令：

```bash
npm run tutorial:ir                             # 重编译 7 门行测 IR（193 讲 / 2,269 教学块 / 1,540 盲测题）
npm run tutorial:verify -- --tutorial all       # 校验行测教程内容基线
npm run shenlun:bank:build -- --dry-run         # 申论 3 省题库（21 卷 / 61 题 / 447 采分依据）校验
npm run shenlun:method:audit                    # 44 份小题方法模型审计（0 hard / 0 soft）
npm run check:visual-tokens                     # 教程视觉令牌门禁
npm run check:tutorial-responsive               # 390/768/1440 横向溢出检查
npm run a11y:touch                              # 粗指针触控目标检查
```
