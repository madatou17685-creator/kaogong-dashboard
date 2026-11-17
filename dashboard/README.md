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
- 应用本身没有登录页；默认假设「只有本机能访问」。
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
# → backups/fenbi-YYYYMMDD-HHmmss.db（Asia/Shanghai，保留最近 14 份）

npm run restore -- /abs/path/backups/fenbi-YYYYMMDD-HHmmss.db
```

规则与顺序：

1. 备份用 `VACUUM INTO`，只读源库，包含 WAL 中已提交的数据。
2. **恢复前停 web 和 collector**（launchd 用 `bootout`，不要只 `kill`，
   否则 KeepAlive 会拉起）：
   ```bash
   launchctl bootout gui/$(id -u)/com.kaogong.dashboard.web
   launchctl bootout gui/$(id -u)/com.kaogong.dashboard.collector
   ```
3. 执行 `npm run restore -- <file>`。目标有非空 `-wal` 时默认拒绝；
   确认进程已停可加 `--force`。
4. **恢复后必须重启 web**：`cacheLife("max")` 不会自动失效，
   仅刷新浏览器会看到旧数据。
   ```bash
   launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.kaogong.dashboard.web.plist
   launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.kaogong.dashboard.collector.plist
   ```
5. 若备份早于迁移 `0006`，先跑 `npm run db:migrate` 再启动 web。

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
- 应用无登录，安全性完全依赖 tailnet ACL；只把自己的设备加入 tailnet。
- iPad 的答题进度与批注是 **origin 级 localStorage**，只存在 iPad，
  不会同步到 Mac 的 `http://127.0.0.1:3108`（跨设备同步不在当前范围）。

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

## 8.5 申论双省题库（M30–M32）

- 一个题库 + `province` 维度：`jiangsu-a` / `zhejiang-a`；江苏默认，浙江显式 `?province=zhejiang-a`。
- 学习分母只取当前省切片：江苏 28 题 / 10 卷 / 5 完整；浙江 15 题 / 5 卷 / 5 完整；
  全量 43 题仅运维口径，页面不显示 43 分母。
- 构建/导入：

```bash
npm run shenlun:bank:build -- --dry-run
npm run shenlun:bank:build
node --experimental-strip-types scripts/import-zhejiang-bank.ts \
  --source-dir "/Users/faust/Downloads/考公资料/浙江省考申论A类_近五年"   # 默认 dry-run
```

- 关键存储：江苏目标卷 `kg:shenlun-hub:v1:target`；浙江
  `kg:shenlun-hub:v1:target:zhejiang-a`；作答/整卷/错题/批注/提纲/训练/模板均按
  `paperId` / `questionKey` 隔离，不迁移旧数据。
- 大作文：江苏 6 道 Q4（袁东版范文），浙江 5 道 Q3（粉笔参考答案）；
  浙江考情卡只在浙江 Hub 渲染。
- 验证：

```bash
npm run verify -- --only=SBL   # 11/11
npm run verify -- --only=SLX   # 11/11
npm run verify -- --only=SLE   # 7/7
npm run verify -- --only=SET   # 9/9
npm run verify -- --only=SLT   # 6/6
npm run e2e:shenlun-bank
npm run e2e:shenlun-experience
npm run e2e:shenlun-essay-train
npm run e2e:shenlun-annotation
npm run e2e:shenlun-zhejiang
```

- 文档：[题库契约](../docs/shenlun-bank.md) · [模块说明](../docs/shenlun-module.md) ·
  [多省 ADR](../docs/adr/0005-shenlun-multi-province.md) · [浙江任务书](../docs/shenlun-zhejiang-plan.md)。

## 9. 验收

```bash
npm test          # 纯函数单测：910/910
npm run verify    # 数据基线：450/451（仅 RPT-07 排名百分位 live 漂移；0 条教程内容失败；RPT 组需要网络 + 有效 cookie）
npm run typecheck
npm run build
```

分组（本行为内容/学习组子集，不含 FRZ/COL/UI）：`RPT 9 / HIS 8 / SES 11 / ANS 12 / SNP 9 / ERR 4 / INV 5 / RTY 5 / M2 38 / M4 12 / M5 4 / WEB 19 / TUT 22 / YAN 26 / XSL 26 / LUN 25 / TX 27 / SL 33 / SLM 30 / SLN 18 / SLH 5 / SBL 11 / SLX 11 / SLE 7 / SET 9 / SLT 6 / SLA 4 / SLQ 5 / M15 5 / SS 14 = 420`。

教程单独验收（两轨）：

```bash
npm run tutorial:verify -- --tutorial all   # 8 教程 × 22 条内容检查（M33.1 起；各 22/22）
npm run verify -- --only=YAN                 # YAN 26/26（22 内容 + YAN-23/24/25/26 项目检查）
# M34/M35 学习闭环与信息架构 E2E（用临时 3109；3108 不自动重启）
npm run e2e:tutorial-m34 -- --base=http://127.0.0.1:3109 --out=docs/evidence/m35/e2e-m34.json
npm run e2e:tutorial-learning -- --base=http://127.0.0.1:3109 --out=docs/evidence/m35/e2e-learning.json
npm run check:tutorial-responsive -- --base=http://127.0.0.1:3109 --path /tutorials,/tutorials/yanyu,/tutorials/xingshi --viewports 390,768,1024,1440
npm run check:tutorial-responsive -- --base=http://127.0.0.1:3109 --path /tutorials/yanyu/yanyu-c1-p1,/tutorials/xingshi/xingshi-c3-p3,/tutorials/ziliaofenxi/ziliaofenxi-c1-p3 --viewports 390,768,1024,1440,1536
npm run a11y -- --base=http://127.0.0.1:3109 --out=docs/evidence/m35/a11y-reader.json
npm run screenshots -- --base=http://127.0.0.1:3109 --only=tutorials,tutorials-ziliaofenxi-detail,tutorials-yanyu-detail,tutorials-xingshi-detail,tutorials-c1-p3 --viewports=390,768,1024,1440 --out=docs/evidence/m35/screenshots
# 当前全绿：ziliaofenxi / yanyu / xingshi / lunzheng / tuxing / shuliang / shenlun / shenlun-fangfa
# M33.3/M33.4 已关闭：LUN-20 / TX-20 / TX-21 归零
# M34.3/M34.4：计时/答题卡/隐藏提示/考点练习；全局搜索/进度导入（e2e:tutorial-m34 63/63）
# M35.1/M35.2：详情页/分组课程卡/工具栏/块笔记（e2e:tutorial-learning 185/185）
# M35.3/M35.4：题卡菜单/图片选项/解析图/视觉 token/移动底栏/题卡 sticky 行
npm run e2e:tuxing -- --base=http://127.0.0.1:3109 --out=docs/evidence/m35/e2e-tuxing.json   # 234/234
npm run e2e:shuliang-drills -- --base=http://127.0.0.1:3109 --out=docs/evidence/m56/e2e-shuliang-drills.json   # 18/18
npm run check:tutorial-responsive -- --base=http://127.0.0.1:3109 --tutorial all --pages all --viewports 390,768,1024,1440,1536  # 1335/1335
npm run a11y -- --base=http://127.0.0.1:3109 --out=docs/evidence/m35/a11y.json               # 154 页 0 失败
npm run a11y:touch -- --base=http://127.0.0.1:3109 --out=docs/evidence/m35/a11y-touch.json    # 16 路由 / 462 控件 0 失败
npm run screenshots -- --base=http://127.0.0.1:3109 --viewports=390,768,1024,1280,1440,1536 --out=docs/evidence/m35/after-screenshots  # 606/606
node --experimental-strip-types scripts/check-tutorial-visual-tokens.ts                        # token gate 0 命中
# 资料分析 42 页 / 297 题；言语 29 页 / 141 题 / 556 块（第 1–12 箭 29 页全部精读增强，141 题选项 note 100%，见 M44 / M52 / M55 / M59 证据；c1-p2-q05 断题降级）；形式逻辑 34 页 / 154 题
# 论证逻辑 78/78 页 / 356 题 / 200 原稿 / 12+12 互动
# 图形推理 36/36 页 / 161 题 / 725 图（723 唯一）
# 数量关系 48/48 页 / 271 题 / 144 原稿 / 904 块（M56 深化：来源覆盖 83.9%，47 页来源对照，训练场 e2e:shuliang-drills 18/18）

# 论证逻辑证据（3108 已启动时）
npm run screenshots -- --base=http://127.0.0.1:3108 \
  --only=tutorials,tutorials-lunzheng-c0-p1,tutorials-lunzheng-c2-p1,tutorials-lunzheng-c3-p1,tutorials-lunzheng-c10-p1 \
  --out=docs/evidence/t13-lunzheng
npm run a11y -- --base=http://127.0.0.1:3108 --out=docs/evidence/t13-lunzheng/a11y.json
npm run e2e:lunzheng -- --base=http://127.0.0.1:3108 --out=docs/evidence/t13-lunzheng/e2e.json
```

```bash
npm run verify -- --only=RPT
npm run verify -- --only=RPT-03
npm run verify -- --only='!RTY'
```

速算练习（M20）：

```bash
# 题库：从源 PDF 复现（生成物在 content/suansuan/，gitignored）
npm run suansuan:build -- --source "/Users/faust/Downloads/考公资料/速算练习"

# 断言与 E2E（3108 已启动时）
npm run verify -- --only=SS      # 14/14
npm run verify                   # 311/355（44 条既有 RPT/HIS/SES/ANS/M2/M4 漂移）
npm run e2e:suansuan -- --base=http://127.0.0.1:3108 --out=docs/evidence/m20/e2e.json

# 答题区「草稿」：题干卡片上直接手写演算（触控笔/鼠标/手指）；换题清空，只在本组内存（M20.6）
# 首页 /suansuan；练习 /suansuan/drill?mode=type&type=sum&count=3&practice=practice&seed=…
# 题库 1,316 题 / 1,736 作答；1,269 有答案 PDF（matched 1,267 + excluded 2）；
# 62期作业十三 47 题缺答案 PDF，由公式计算；记录只写 kg:suansuan:v1。
```

## 附录：目录

```
packages/fenbi   粉笔接口客户端（150ms 串行队列、重试、超时）
packages/db      Schema、迁移、repo 层（读写分离）
packages/suansuan 速算题库/判分/会话/存储/统计纯逻辑（. 与 ./bank 分入口）
apps/collector   采集进程（唯一可写库；--watch 常驻）
apps/web         Next.js 仪表盘（只读）
deploy/launchd   launchd plist 模板
deploy/install.sh / uninstall.sh
scripts/verify.ts 数据基线校验
scripts/import-zhejiang-bank.ts 浙江题库 raw 导入器（默认 dry-run）
scripts/e2e-suansuan.ts 速算练习 CDP E2E
scripts/e2e-shenlun-zhejiang.ts 申论双省 CDP E2E
content/         教程内容（资料分析 / 言语 / 形式逻辑 / 论证逻辑 / 图形推理 / 数量关系）；速算题库生成物（均 gitignore）
data/fenbi.db    SQLite（gitignore）
backups/         备份（gitignore）
logs/            launchd 日志（gitignore）
```
