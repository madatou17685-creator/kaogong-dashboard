# 交接手册

> 目标：新人只看 `architecture.md` + `metrics.md` + 本文件 + 两份 README，就能接手。
> 路径含中文与全角「！」，**所有命令加双引号**。

## 1. 5 分钟跑起来

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"

npm install
cp .env.example .env

mkdir -p .secrets
cp /path/to/cookie.txt .secrets/cookie.txt
chmod 600 .secrets/cookie.txt

npm run db:migrate
npm run build
npm start
```

打开 <http://127.0.0.1:3108>，或：

```bash
curl -fsS http://127.0.0.1:3108/api/health
# {"ok":true,"db":"ok","rows":{"sessions":375}}
```

- 开发：`npm run dev` → `http://127.0.0.1:3107`
- 生产：`npm start` → `http://127.0.0.1:3108`
- 两者都只监听 loopback；没有登录页。
- 首次取数（空库）：`--history` → `--reports` → `--details` → `--errors` → `--report-snapshot`，
  之后 `--incremental`。

## 2. 日常

```bash
# 服务状态
launchctl list | grep com.kaogong
launchctl print gui/$(id -u)/com.kaogong.dashboard.web | grep -E "state =|pid ="

# 日志
tail -n 50 logs/web.log logs/web.err.log
tail -n 50 logs/collector.log logs/collector.err.log

# 同步现状 / 手动增量
npm run sync -- --status
npm run sync -- --incremental

# 备份（保留 14 份）
npm run backup

# 更新代码后
npm run build
launchctl kickstart -k gui/$(id -u)/com.kaogong.dashboard.web
```

启动/卸载自启：

```bash
./deploy/install.sh
./deploy/uninstall.sh
```

恢复备份（**先停 web/collector**）：

```bash
launchctl bootout gui/$(id -u)/com.kaogong.dashboard.web
launchctl bootout gui/$(id -u)/com.kaogong.dashboard.collector
npm run restore -- /abs/path/backups/fenbi-YYYYMMDD-HHmmss.db
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.kaogong.dashboard.web.plist
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.kaogong.dashboard.collector.plist
```

## 3. 排障

| 现象 | 原因 | 处理 |
|---|---|---|
| 日志 401 / 453 / `auth_error` | cookie 失效 | 覆盖 `.secrets/cookie.txt`，`chmod 600`，再跑 `--incremental`；collector 每次请求都重新读文件，无需重启 |
| `EADDRINUSE` | 3108/3107 被占 | `lsof -nP -iTCP:3108 -sTCP:LISTEN`；停掉手动进程，或 `launchctl bootout` 重复 agent |
| `database is locked` | 两个 collector 同时写 | 只保留一个 `--watch`；`pgrep -fl "collector/src/index.ts"`；bootout 重复 agent |
| 页面还是旧代码 | `next start` 不热更新，`.next` 过期 | `npm run build` 后 `launchctl kickstart -k ...web` |
| 恢复备份后仍显示旧数据 | `cacheLife("max")` 进程内缓存 | 重启 web（bootout + bootstrap 或 kickstart），不是刷新浏览器 |
| `/api/health` 503 | DB 缺失/未迁移 | 确认 `DB_PATH`；`npm run db:migrate`；看 `logs/web.err.log` |
| `verify` 的 RPT 组失败 | 网络/cookie/粉笔改版 | 先 `curl /api/health`、`npm run sync -- --status`，再单独 `npm run verify -- --only=RPT` |
| launchd 起不来 | plist 路径/PATH/权限 | `plutil -lint ~/Library/LaunchAgents/com.kaogong.dashboard.*.plist`；`launchctl print`；看 `*.err.log` |
| 顶栏红点但数据不旧 | 顶栏圆点表示 `dataAsOf` 新鲜度，不是 run 状态 | 失败信息看总览横幅/设置页「最近 run」；两者语义不同（D27） |

## 4. 已知偏差与限制

1. **蓝图 target 未接 ROI**：设置页改 `blueprint_modules.target_accuracy` 只影响设置/计划兜底，
   `getLeafPriority` / `getTopRoi` 的 target 来自报告 `keypoint_stats.target_ratio`；
   改 target 不会改变折算分或 Top3 ROI（T5.4 已记录，见 `docs/backlog.md`）。
2. **PPR 404**：`/sessions/<不存在>` 返回 **HTTP 200 + 内容 404**，这是 Next PPR 的已知行为；
   页面显示「页面不存在」，不是 500。
3. **live 题库漂移**：粉笔每天加题；当前 live 与 DB 快照同为 30,510（江苏A）。
   UI 分母固定 30,510，RPT-09 只验 `>= 30,510`，不追每日新增。
4. **T6.3 Docker 未做**：可选；launchd 已覆盖本机自启。
5. **Tailscale 已启用（2026-10-28）**：`tailscale serve --bg --https=443
   http://127.0.0.1:3108`；不用 Funnel、不开放公网端口、不监听 0.0.0.0。
6. **T6.2 已真实重启验证**：`kern.boottime` 2026-10-20 23:56:42；launchd 于 23:57:30
   启动（web PID 812 / collector PID 808）；health 200；collector 23:57:36 首轮正常。
7. **笔记/收藏不落库**：只有错题清单入库；笔记 3 / 收藏 5 来自 live
   `getCollectNoteErrorCounts`，对账时现场读取。
8. **`.env` 不是 collector 的配置源**：collector 直接读 `process.env`，不会自动加载
   `dashboard/.env`；默认值与示例一致，要覆盖请 `export` 或在 launchd plist 设置。
9. **`sessions` 没有 `score_rank`**：只有 `paper_rank_pct`（0–100）；"第 1 名"用 100 表示。
10. **HTTP 453**：粉笔无效 cookie 实测返回 453（不是 401）。M7 已把 453 归为 `AuthError`，
    并让 incremental 的 history 阶段也落 `auth_error`。

## 5. 二期建议

1. **题目全文/解析**：`universal/auth/questions` 对部分真题返回「无权查看」，
   可缓存已授权的题目与解析，做错题重做/背题。
2. **申论**：当前 `tiku_prefix=shenlun` 返回 `data: null`；二期单独接申论题库与评分。
3. **多考试切换**：报告永远绑定账号当前考试（当前江苏A，D31）；可同时保存多份蓝图/快照，
   做国考 vs 江苏省考 A 类的双口径对照。
4. **target 接线**：让蓝图 target 进入 ROI/缺口计算（需重定 M4-04/M4-08 并更新 ADR）。
5. **Docker / Tailscale**：需要跨机器部署时再做；Tailscale 只在启用时跑
   `tailscale serve --bg http://127.0.0.1:3108`，不用 Funnel。
6. **笔记/收藏落库**：增加 `notes` / `collects` 表，避免对账依赖 live 接口。
7. **自动备份**：launchd 每日 `npm run backup`（当前手动）。

## 6. 关键文件地图

| 位置 | 内容 |
|---|---|
| `docs/architecture.md` | 数据流、workspaces、读写边界、部署 |
| `docs/metrics.md` | 指标字典（公式/来源/n/坑/ADR） |
| `docs/adr/0001-metrics.md` | D1–D30 口径决策（已加 `#d1`…`#d30` 锚点） |
| `docs/progress.md` | 每轮实际耗时、偏差、证据 |
| `docs/backlog.md` | 范围外想法与待办 |
| `dashboard/packages/fenbi/src/http.ts` | 150ms 串行队列、重试、AuthError（401/453） |
| `dashboard/packages/fenbi/src/api.ts` | 粉笔接口封装 |
| `dashboard/packages/db/src/queries/` | coverage / priority / projection / speed / habits / errors / sessions |
| `dashboard/apps/collector/src/index.ts` | CLI：history/report/detail/errors/snapshot/incremental/watch/status |
| `dashboard/apps/collector/src/syncIncremental.ts` | 增量编排、互斥、状态汇总 |
| `dashboard/apps/web/src/app/(dashboard)/` | 9 个页面 |
| `dashboard/apps/web/src/lib/queries/` | 页面 loader 与 `dataAsOf` |
| `dashboard/scripts/verify.ts` | 193 条数据断言（TUT 17 / YAN 17 / XSL 18 / LUN 19） |
| `dashboard/scripts/screenshots.ts` | CDP 截图（支持 `--out/--viewports/--only`） |
| `dashboard/deploy/` | launchd plist 模板、install/uninstall |

## 7. 验收

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"

npm test          # 186/186
npm run verify    # 245/245（RPT 需要网络 + 有效 cookie；教程内容缺失时 skip）
npm run typecheck
npm run build
```

分组预期：`RPT 9 / HIS 8 / SES 11 / ANS 12 / SNP 9 / ERR 4 / INV 5 / RTY 5 / M2 38 / M4 11 / M5 4 / WEB 7 / TUT 17 / YAN 17 / XSL 20 / LUN 19 / TX 22 / SL 22 / M15 5 = 245`。

数据基线、12 项对账与四场景回归见 `docs/evidence/m7/`。

教程验收：`npm run tutorial:verify -- --tutorial all` 六教程各 17/17（资料分析 42 页 / 297 题、
言语 29 页 / 142 题、形式逻辑 34 页 / 154 题、论证逻辑 78 页 / 356 题 / 200 原稿 / 12+12 互动、
图形推理 36 页 / 161 题 / 725 图、数量关系 48/48 页 / 178 题 / 144 原稿）；
论证逻辑证据见 `dashboard/docs/evidence/t13-lunzheng/`（15 张截图 + responsive / a11y / e2e）；
图形推理证据见 `dashboard/docs/evidence/m14.5/`（E2E 135/135、responsive 108/108、
screenshots 174/174、a11y 56 页 0 失败）；数量关系证据见
`dashboard/docs/evidence/m17-full/`（E2E 65/65、responsive 144/144、screenshots 18/18、
a11y 72 页 0 失败）。
