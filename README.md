# 考公必胜！

粉笔（fenbi.com）行测学习仪表盘：把练习历史、单场报告、逐题明细与错题本采集到本机 SQLite，按报告口径与单场口径分别计算指标，在本机 Web 上查看趋势、模块、套卷、速度、错题与计划。

## 目录索引

| 路径 | 说明 |
|---|---|
| [`dashboard/`](dashboard/) | 代码根（npm workspaces）；**运维手册见 [`dashboard/README.md`](dashboard/README.md)** |
| [`学习仪表盘-任务书.md`](学习仪表盘-任务书.md) | 实施任务书：任务卡、数据基线、验收标准 |
| [`张弓言语十二箭教程-任务书.md`](张弓言语十二箭教程-任务书.md) | 第二个教程「张弓言语十二箭」：第 1 箭试点任务卡、双轨内容模型、PDF 流水线 |
| [`论证逻辑教程-任务书.md`](论证逻辑教程-任务书.md) | 第四个教程「论证逻辑（薛睿）」：M12.0–M12.5、两种新互动块、全量验收 |
| [`图形推理教程-任务书.md`](图形推理教程-任务书.md) | 第五个教程「图形推理（刘义恒）」：M14.0–M14.6、复合位图裁切、161 题、36 页 |
| [`申论学习模块-任务书.md`](申论学习模块-任务书.md) | 第七个教程「申论 2025 江苏 A」：M18.0–M18.4、独立初稿、方格预览、多答案对照、人工逐项复盘、改写与闭卷重做 |
| [`申论方法论教程-任务书.md`](申论方法论教程-任务书.md) | 第八个教程「申论方法论」：M18.5a–M18.5d、4 章 17 页、16 道教程自测、SLM 校验与全量验收 |
| [`申论学习中心-任务书.md`](申论学习中心-任务书.md) | M19：首页合并卡、`/tutorials/shenlun-hub`、真题卷 21 页、方法论 157 块 / 16 自测、SLH/SLM+/SLN+ 断言 |
| 教程（首页 6 张行测卡 / 底层 8 个教程） | `http://127.0.0.1:3108/tutorials`：资料分析 42 页 / 297 题；言语 29 页 / 142 题；形式逻辑 34 页 / 154 题；论证逻辑 **78/78 页 · 356 题 · 200 原稿 · 12+12 互动**；图形推理 **36/36 页 · 161 题 · 725 图（723 唯一）**；数量关系 **48/48 页 · 178 题 · 144 原稿**。申论已独立为一级入口，不再显示两张申论卡。实现说明见 [`docs/tutorial-module.md`](docs/tutorial-module.md) §16–§25。 |
| **申论 · 双省题库与方法（M22 / M24 / M26 / M29 / M30–M32）** | [`/shenlun`](http://127.0.0.1:3108/shenlun)：默认江苏 28 题 / 10 卷 / 5 套完整；浙江显式 `?province=zhejiang-a` 15 题 / 5 卷 / 5 套完整（无 2022）。`/shenlun/bank` 题型覆盖、`/shenlun/q/[paperId]/[questionId]` 一站式作答（材料同屏、自动保存、逐点自评、作文写作前提纲）、`/shenlun/papers` 整卷会话、`/shenlun/method` 方法 17 节 / 19 道自测（两省共用）、`/shenlun/essay` 江苏 6 道 Q4 + 浙江 5 道 Q3、`/shenlun/essay/train` 四段方法训练、`/shenlun/template` 4 个模板骨架 × 3 种文体、`/shenlun/sentences` 72 条句库；浙江 Hub 有考情卡。旧 `/tutorials/shenlun*` 与 `/tutorials/shenlun-hub` 仍可访问。文档：[`docs/shenlun-bank.md`](docs/shenlun-bank.md)、[`docs/shenlun-module.md`](docs/shenlun-module.md)、[`docs/shenlun-zhejiang-plan.md`](docs/shenlun-zhejiang-plan.md)、[`docs/adr/0005-shenlun-multi-province.md`](docs/adr/0005-shenlun-multi-province.md)。 |
| **速算练习（M20）** | [`/suansuan`](http://127.0.0.1:3108/suansuan) + `/suansuan/drill`：四海速算提升训练营 **61/62 期**，**1,316 题 / 1,736 作答**；**1,269 题有答案 PDF**（matched 1,267 + excluded 2）、**47 题公式计算**（62期作业十三缺答案 PDF）。源为 **31 份 PDF + 1 份 HTML**（2 份讲义 + 2 份作业 + 27 份答案 PDF + 方法笔记 HTML）；练习记录只写本机 localStorage（`kg:suansuan:v1`），答题区可在题干卡片上直接手写演算（触控笔/鼠标/手指；换题清空、仅本组内存），个人学习 · 非官方，源与题库生成物只在本机 `content/`（gitignored）。实现说明见 [`docs/suansuan-module.md`](docs/suansuan-module.md) |
| 论证逻辑验收证据 | [`dashboard/docs/evidence/t13-lunzheng/`](dashboard/docs/evidence/t13-lunzheng/)：390/768/1440 共 15 张截图、15/15 responsive、a11y、e2e |
| 图形推理验收证据 | [`dashboard/docs/evidence/m14.5/`](dashboard/docs/evidence/m14.5/)：36 页 108/108 responsive、全路由 174/174、a11y 56 页 0 失败、E2E 135/135 |
| 申论验收证据 | [`dashboard/docs/evidence/m18/`](dashboard/docs/evidence/m18/)：13 页 39/39 responsive、E2E 162/162、截图 21/21、a11y 82 页 0 失败、SLN 12/12 |
| 申论方法论验收证据 | [`dashboard/docs/evidence/m18-5/`](dashboard/docs/evidence/m18-5/)：17 页 51/51 responsive、教程自测 17/17、SLM 18/18、截图 12/12、a11y 88 页 0 失败 |
| 申论学习中心验收证据 | [`dashboard/docs/evidence/m19/`](dashboard/docs/evidence/m19/)：21 页 63/63 + 方法论 51/51 + hub 3/3 responsive、a11y 100 页 0 失败、SLH 5/5 + SLM 23/23 + SLN 18/18、verify 291/291、截图 240/240 |
| 申论 M24 验收证据 | [`dashboard/docs/evidence/m24/`](dashboard/docs/evidence/m24/)：SLX 10/10、e2e 172/172 · 16 步、旧 e2e 163/102/162、responsive 60/60、a11y 122 页 0 失败、截图 267/267、verify 310/324（同 14 条既有漂移）、28 题 hash 0 差异 |
| 申论 M26 大作文验收证据 | [`dashboard/docs/evidence/m26/`](dashboard/docs/evidence/m26/)：SLE 6/6、e2e 203/203 · 17 步、`npm test` 598/598、verify 317/331（同 14 条既有漂移）、a11y 两路由 0 失败、responsive 6/6、截图 6/6 |
| 申论 M27 模板工坊验收证据 | [`dashboard/docs/evidence/m27/`](dashboard/docs/evidence/m27/)：SLT 5/5、e2e 224/224 · 18 步、`npm test` 611/611、verify 322/336（同 14 条既有漂移）、a11y 0 失败、responsive 3/3、截图 3/3 |
| 申论 M30–M32 双省验收证据 | [`dashboard/docs/evidence/m32/`](dashboard/docs/evidence/m32/)：SBL 11/11、SLX 11/11、SLE 7/7、SET 9/9、SLT 6/6；五组 E2E bank 102 / experience 224 / essay-train 74 / annotation 102 / zhejiang 252；verify 311/355（既有 RPT/HIS/SES/ANS/M2/M4 漂移）；responsive 12/12；a11y 142 页主题 0 失败。 |
| 申论 M29 方法训练验收证据 | [`dashboard/docs/evidence/m29/`](dashboard/docs/evidence/m29/)：SET 8/8、e2e 74/74 · 9 步、`npm test` 650/650、verify 305/348（数据漂移集中在 RPT/HIS/SES/ANS/M2/M4）、a11y light 4.51 / dark 4.71 0 失败、responsive 3/3、截图 3/3 |
| 速算练习验收证据（M20） | [`dashboard/docs/evidence/m20/`](dashboard/docs/evidence/m20/)：E2E **202/202**、SS **12/12**、全量 verify **303/303**、a11y 首页/drill 0 失败、响应式 3/3 + 3/3、截图 6/6 |
| 速算手写草稿证据（M20.5） | [`dashboard/docs/evidence/m20-5/`](dashboard/docs/evidence/m20-5/)：草稿步骤 **44/44**、E2E **246/246**、SS **13/13**、全量 verify **304/304**、a11y 0 失败、响应式 3/3、截图 1/1 |
| 速算题上书写证据（M20.6） | [`dashboard/docs/evidence/m20-6/`](dashboard/docs/evidence/m20-6/)：草稿步骤 **46/46**、E2E **248/248**、SS **13/13**、全量 verify **304/304**、a11y 0 失败、响应式 3/3、截图 1/1 |
| [`docs/architecture.md`](docs/architecture.md) | 架构与数据流（Mermaid）、读写边界、部署 |
| [`docs/metrics.md`](docs/metrics.md) | 指标字典：公式 / 来源表 / 样本量 / 口径坑 |
| [`docs/handover.md`](docs/handover.md) | 交接手册：启动、日常、排障、已知偏差、二期建议 |
| [`docs/adr/0001-metrics.md`](docs/adr/0001-metrics.md) | 指标口径决策（为什么这样算） |
| [`docs/progress.md`](docs/progress.md) | 每轮进展、实测输出与偏差记录 |
| [`docs/backlog.md`](docs/backlog.md) | 范围外想法与待办 |
| [`dashboard/docs/evidence/`](dashboard/docs/evidence/) | 验收证据（截图、审计 JSON） |
| [`AGENTS.md`](AGENTS.md) | 项目规则（AI 每轮自动读取） |

## 快速开始

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"

npm install
cp .env.example .env
mkdir -p .secrets && cp /path/to/cookie.txt .secrets/cookie.txt && chmod 600 .secrets/cookie.txt
npm run db:migrate
npm run build
npm start                 # http://127.0.0.1:3108
```

开发模式用 `npm run dev`（`http://127.0.0.1:3107`）。两个端口都只监听 `127.0.0.1`。

完整步骤、首次取数、备份恢复、launchd 与故障排查：[`dashboard/README.md`](dashboard/README.md)。

## 部署（本机）

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"
./deploy/install.sh       # web + collector 两个 launchd agent，开机自启
./deploy/uninstall.sh     # 卸载 agent，保留 data/backups/logs
```

- 生产端口 **3108**，开发端口 **3107**；不要改成 `0.0.0.0`。
- collector 每 5 分钟增量同步一轮（`--watch`，`SYNC_INTERVAL_MS=300000`）。
- 日志在 `dashboard/logs/`（已 gitignore）。
- 远程访问已启用，见 `dashboard/README.md` §7（Tailscale serve 反代 loopback，不用 Funnel）。

## 数据与隐私

- 数据库：`dashboard/data/fenbi.db`（SQLite，gitignore）。只有 `apps/collector` 能写，web 只读。
- cookie：`dashboard/.secrets/cookie.txt`（gitignore，`chmod 600`）。**不提交、不打印、不跨项目引用**。
- 应用无登录页，只监听 loopback；需要远程访问时靠 Tailscale tailnet ACL，不开放公网。
- 数据来源：粉笔网个人账号，经其 Web 接口采集，仅用于个人学习。
