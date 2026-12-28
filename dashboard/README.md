# kaogong-dashboard

公考备考与粉笔学习仪表盘 · 代码根（npm workspaces），支持 **国考 + 江苏 A / 浙江 A / 广东** 多考情预设。

> 核心文档：[产品说明](apps/web/PRODUCT.md) · [设计系统（Risograph）](apps/web/DESIGN.md) · [Web 工程约束](apps/web/AGENTS.md) · [笔迹内核](docs/ink-engine.md)；
> 历史架构与口径资料位于上级目录 `../docs/`（[架构](../docs/architecture.md) · [指标字典](../docs/metrics.md) · [ADR](../docs/adr/0001-metrics.md)）。

## 1. 依赖

| 依赖 | 要求 | 说明 |
|---|---|---|
| 操作系统 | macOS（launchd）或 Linux（systemd） | 默认 macOS 本机 loopback 闭环；可选 Linux `deploy/linux/` + Tailscale 私有组网，严禁公网暴露 |
| Node.js | **>= 24** | 用内置 `node:sqlite`，不需要 better-sqlite3 |
| npm | 随 Node 安装 | 所有命令在 `dashboard/` 下执行 |
| 粉笔账号 | 有效 cookie | 放在 `.secrets/cookie.txt`，绝不提交、绝不打印 |

```bash
node -v     # v24.x
npm -v
```

## 2. 首次启动（从零到可访问）

```bash
cd dashboard   # 在仓库根下进入代码根（若本机路径含空格或中文，命令参数请加双引号）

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

- **默认只监听本机 loopback（`127.0.0.1`）**，严禁暴露公网端口；如需私有跨设备访问，可选配 Linux `systemd`（`deploy/linux/`）+ Tailscale 私有组网 + `KG_ALLOWED_HOSTS` 白名单。
- 应用无登录页，写接口与 Server Actions 强制同源 `Host` / `Origin` 白名单校验（`127.0.0.1` / `localhost` / `[::1]` + 可选 `KG_ALLOWED_HOSTS`）。
- 两个 SQLite 库分工明确：
  - `data/fenbi.db`：collector 唯一写库（设置页经 `applyPreset` 转发给 collector writer）；`apps/web` 以 `readonly: true` 只读打开。
  - `data/learning.db`（Schema **v11**）：`apps/web` 通过 `/api/learning`、`/api/shenlun` 与 `/api/qbank` 读写，持久化教程进度/刷题记录/笔记/手写批注/FSRS-6 智能间隔复习队列、独立题库整套模考会话（`qbank_sessions`，`qbank:*` 独立命名空间与 7 门教程物理隔离）、速算记录与跨端配置（`suansuan_runs` / `suansuan_state`），以及申论 3.0 全部作答/自评/批注/整卷/大小题工作坊状态。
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
- 连续失败自动进入指数退避（不打爆上游或死循环空转），每轮 `finally` 执行 `sync_runs` 历史保留裁剪与 `PRAGMA wal_checkpoint(TRUNCATE)`；每轮结束才 sleep，不会叠加并发。
- 遇到粉笔 401/认证失效（`AuthError`）立即终止并原样上抛明确错误，不静默吞错继续跑。
- `SIGINT` / `SIGTERM`：睡眠中立即退出；运行中跑完当前轮再退出；第二次信号强制退出。退出前会 `finishRun`，不留 `running` 残留。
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

## 7. 常见故障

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

## 8. 申论工坊 3.0、教程 IR 与考情预设

- **多考情预设**：内置 `jiangsu-a`（江苏 A 135 题）、`zhejiang-a`（浙江 A 120 题）、`guangdong`（广东 90 题）、`guokao`（国考地市/执法 130 题），设置页一键切换后同步更新总览折算分、侧栏导航与教程工作台核心/拓展分组及「今日建议」过滤。
- **申论工坊（`/shenlun`）**：采用通用全题型均衡模式，覆盖 3 省真题（`jiangsu-a` 10 卷 28 题含 2026 回忆参考卷 / `zhejiang-a` 5 卷 15 题 / `guangdong` 6 卷 18 题，共 21 卷 61 题、16 套完整真卷、44/44 小题句级透视与 17 篇大作文拆题），主航道收敛为 `/shenlun`（6 篇 15 讲统一题型课表与错因推荐）、`/shenlun/learn/[slug]`（1·学方法 ↔ 2·例题带练 ↔ 3·真题实战三题全局去重）、`/shenlun/practice`（真题考场：单题预算倒计时与 150/180 分钟整卷模考）、`/shenlun/arsenal`（176 张高 ROI 素材武器卡与个人星标间隔闪卡）、`/shenlun/review`（精修复盘与按小题/大作文分流错因处方）与 `/shenlun/q/[paperId]/[questionId]`（统一双栏实战工作台，含 25 格零 API 成本实时硬伤体检、同屏 10 秒快评、诚实来源/本地示范稿标注、外部 AI 精批回填与红笔二稿 Diff）；所有状态存入 `data/learning.db`（Schema v11），历史遗留重定向路由已全部下线。
- **行测 7 门 IR 教程（193 讲 / 2,269 教学块 / 1,540 盲测题）**：`ziliaofenxi`、`yanyu`、`panduan`、`tuxing`、`shuliang`、`ketui`、`shutui` 统一走 `content/.ir/` + 新版「1·学方法 ↔ 2·盲测练」工作台，配合 100% IR 全文搜索、全局刷题中心 `/tutorials/practice`（含 FSRS-6 智能间隔复习、顽固错题 Leech 预警与错因即时清零）与错题/笔记汇总 `/tutorials/notebook`。
- **独立题库刷题工坊（`/qbank`）**：独立于 7 门教程之外的成套真题实战体系（`packages/qbank` + `content/qbank/` + `learning.db` v11 `qbank_sessions` 与 `qbank:*` 命名空间），当前已全量接入 **2 套题库（65 套 / 1,300 题）**：「花生十三 · 资料分析 600 题（`ziliaofenxi-600`，30 套 / 120 篇 / 600 题 / 178 张图表资产）」与「刘义恒 · 挑战图形推理 700 题（`tuxing-700`，35 套 / 700 题 / 3,003 张图像资产 / 235 道难题与重点题 / 89 张提交后彩色标注解析图）」。支持 `material-sets` 双栏材料与 `standalone-sets` 居中单栏宽画幅双工作台、整套模考（断点续做、逐题耗时入 FSRS-6、按会话隔离草稿、暂停遮罩、资料分析对标花生均分战报 / 图推 15 分钟模考与 52s 配速复盘）、单篇/逐题精练（模考进行中防剧透锁定）以及专项 5 队列（题型分类、低正确率坑题/难题与重点题、到期复习、默认盲测错题本、收藏），并按 `QbankStructureSpec` 预留言语/判断/数量后续扩展。
- 题库构建：

```bash
npm run shenlun:bank:build -- --dry-run
npm run shenlun:bank:build
npm run tutorial:ir
npm run qbank:build:zlx600 -- --skip-pdf
npm run qbank:build:tx700 -- --skip-pdf
npm run qbank:verify
```

- 验证：

```bash
npm run verify -- --only=SL2,WB,PR,IR,PD,QB
```

## 9. 验收

以实时脚本输出为准，可用 `--help` 查看当前全部分组与条数：

```bash
npm run lint                                # ESLint + React 19 Compiler 全量检查
npm test                                    # 纯函数、双库与 HTTP API 集成测试（916 条 / 46 suites）
npm run typecheck                           # TypeScript 全量检查
npm run build                               # Next.js 16 生产构建
npm run qbank:verify                        # 独立题库（/qbank）全量结构、定位与资产校验
npm run verify -- --help                    # 查看当前动态分组列表与总条数（30 组 376 条）
npm run verify -- --mode=frozen             # 13/13 离线合成库公式/口径锁（不碰生产库）
npm run verify -- --only=FRZ,INV,COL,M5,UI,QB,SL2,WB,PR,IR,SS
```

速算练习：

```bash
npm run suansuan:build -- --source "<速算原始资料目录>"
npm run verify -- --only=SS
npm run e2e:suansuan -- --base=http://127.0.0.1:3108 --out=docs/evidence/m20/e2e.json
# 数据页记录写入 learning.db（suansuan_runs / suansuan_state）；草稿板笔迹仅保存在当前题内存，不写 localStorage。
```

## 附录：目录

```text
packages/fenbi    粉笔接口客户端（串行队列、429 Retry-After、超时）
packages/db       双库 Schema（fenbi.db 9 迁移 + learning.db v11）、repo 层、FSRS-6 调度与 4 考情预设纯函数
packages/tutorial 7 门行测 IR 教程 + 申论 3.0 题库 / 方格引擎 / 方法模型
packages/suansuan 速算题库 / 判分 / 会话 / 统计纯逻辑（. 与 ./bank 分入口）
packages/qbank    独立成套题库 schema / 注册表 / 定位高亮匹配 / 多科校验器（. 与 ./client 分入口）
apps/collector    fenbi.db 唯一写进程（--watch 常驻 + 心跳互斥锁）
apps/web          Next.js 16 仪表盘（fenbi.db 只读；learning.db via /api/learning、/api/shenlun & /api/qbank）
deploy/launchd    macOS launchd plist 模板 + install.sh / uninstall.sh
deploy/linux      Linux systemd unit 模板 + install.sh / uninstall.sh / publish.sh（可选 Tailscale 私用）
scripts/verify.ts 数据与工程基线校验（npm run verify -- --help 查看动态分组）
content/          教程正文与 IR 产物（.ir / assets / ocr 等 gitignored）
data/             fenbi.db + learning.db（gitignore）
backups/          双库 VACUUM INTO 备份（gitignore）
logs/             launchd 日志（gitignore）
```
