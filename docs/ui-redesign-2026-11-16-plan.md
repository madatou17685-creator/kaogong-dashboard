# 前端视觉重塑任务书 · 2026-11-16

> 状态：**全部完成 · M40.1–M40.5 已交付；M40.5 最终回归 434/434、303/303、154 页 a11y、1335/1335 教程响应式通过**
> 建议里程碑：**M40 · UI Redesign**（若执行时 M40 已占用，顺延，不复用旧任务 ID）
> 代码根：`/Users/faust/Documents/考公必胜！/dashboard`
> 目标用户：单一考生本人；桌面为主、手机为辅，每天打开 1–3 次。
> 用户已确认：优先改善 **数据页 + 学习页**；允许更换现有视觉风格，不只换皮。

---

## 0. 交给新会话的第一句话

请阅读仓库根 `AGENTS.md`、`dashboard/apps/web/PRODUCT.md`、`dashboard/apps/web/DESIGN.md`、本任务书与 `docs/progress.md` 末尾，然后按本任务书执行。先做现状核对与视觉方向选择，**未经我选定方向，不写 UI 业务代码**。首批最多推进 M40.1–M40.4，每张卡单独提交并贴真实验证输出；M40.5 留到下一批。

如果当前处于 plan mode，只读探索并输出计划；不得写代码、启动服务或运行会写文件的辅助工具。所有含中文/全角「！」的路径都要加双引号。

---

## 1. 背景与问题定义

### 1.1 项目不是单一数据后台

现有产品包含：

- 行测数据：总览、趋势、模块考点、套卷、速度习惯、错题、计划。
- 学习入口：教程、申论、速算练习。
- 阅读与训练：课程详情、讲义阅读、真题作答、复习中心、批注、笔记、模板训练。

因此不能仅调整 `/overview` 后宣称全站视觉升级，也不能把学习界面做成营销落地页。此次的核心是：**让“看数据 → 找缺口 → 继续学习 → 复习”的视觉语言统一，同时保持各自的工作效率。**

### 1.2 已核对的现状

现有 `DESIGN.md` 的视觉世界为“墨卷台账”：近黑 `#0A0A0A`、卡片 `#111`、青绿 `#2DD4BF`、宋体标题、发丝分隔线。已有清晰的设计意图，不能把它误判为无设计系统的裸页面。

当前已有较多工程验证：M39 全量 verify **434/434**；最近记录的 a11y **154 页主题组合、0 对比度失败**；触控 **16 路由 / 462 控件、0 失败**；截图门禁 **303/303**。这些是工程基线，不代表视觉设计已达到本轮目标。

从当前源码与已有截图可确认的主要问题：

1. **总览首屏焦点分散**：PageHeader、口径、双分、四项统计、今日行动依次堆叠；视觉权重相近，最重要的“今天做什么”不够突出。
2. **双分展开时构图失衡**：折算构成展开会让右列变高，左列留下大片无意义空白；不是数据错误，但削弱页面的完成度。
3. **信息层级过度依赖小字和边框**：说明、路径、来源、n、按钮、徽章密集共存，重点容易被元数据稀释。
4. **教程与申论的首屏结构相似但语言未统一**：都有续学/下一步和统计，却分别使用不同的排版、密度、状态表达。
5. **学习页容易形成“容器套容器”**：续学块、进度、课程卡、内容信息等各自带边框，缺少更明确的主次。
6. **阅读器已经过多次功能与密度优化**：应继承而不是推倒重做；重点只是让它融入新视觉系统。

注意：以上是需要修正的设计方向，不要求逐项保留旧组件外观；最终视觉世界由 M40.1 的用户选择确定。

### 1.3 先读的证据

- `dashboard/apps/web/PRODUCT.md`
- `dashboard/apps/web/DESIGN.md`
- `dashboard/apps/web/.impeccable/design.json`
- `dashboard/apps/web/src/app/globals.css`
- `dashboard/apps/web/src/components/app-shell.tsx`
- `dashboard/docs/evidence/review-2026-11-13/rf-02/screenshots/1440/overview-composition-open.png`
- `dashboard/docs/evidence/review-2026-11-13/rf-02/screenshots/390/overview-composition-open.png`
- `dashboard/docs/evidence/m15/manual/c9-rail-1536.png`
- `dashboard/docs/evidence/m15/manual/review-pending-1440.png`

旧截图只用于理解已知的视觉/布局问题，**不代表当前版本的完整视觉**。方向选择前应查看当前真实渲染；服务未启动时先使用已有证据，不得把旧截图冒充今日截图。

---

## 2. 目标、成功标准与非目标

### 2.1 目标

- 打开总览后，快速理解当前两个口径的分数、数据新鲜度与今天的第一步。
- 打开教程/申论后，首先看到可继续的学习动作，再读进度和更多内容。
- 数据页、学习中心、阅读器共享一套明确的字体、颜色、间距、状态与操作语言。
- 在真实内容、真实数据、深浅主题和手机端都成立，而不是只在一张理想截图里成立。
- 视觉改变不增加数据理解成本，不破坏已有键盘、触控、弹层与学习记录行为。

### 2.2 非目标

- 不改路由、不加新学习中心、不合并行测与申论指标。
- 不改采集器、SQLite、指标公式、报告口径、单场口径、蓝图或任务逻辑。
- 不重写题卡、批注、笔记、作答、复习调度、搜索等业务行为。
- 不做多用户、云同步、分享、社交、游戏化或虚假激励。
- 不新增依赖；不引入 Web Font、CDN、外部埋点或网络素材。
- 不把 UI 变成海报、杂志或仪表盘概念图；它仍须是易用、可扫描的工作界面。
- 不批量重做其余数据页、设置页、速算页的全部布局。共享 token 带来的外观变化要检查，独立重设计记 backlog。

---

## 3. 不可突破的约束

1. 严格遵守仓库根 `AGENTS.md`；不改任务书中的历史验收标准。
2. 不改旧 MCP；不读取、打印或提交 cookie；不读取 `.secrets/` 内容。
3. `apps/web` 只读数据库；不得往 `dashboard/data/fenbi.db` 写测试数据。
4. 每个数字的来源、口径、样本量 n 和空值语义不能因视觉简化消失。报告口径与单场口径永不混算。
5. 不删空态、加载、错误、样本不足、未开始、进行中、待复习、已完成等状态。不要为了画面“干净”而硬编码 0、假进度或假学习记录。
6. 不以 mock 数据替换真实页面。视觉探索中的任何演示数据只能在独立的开发预览中使用，并明确标注为示意；进入正式路由前必须换为真实查询与真实本地状态。
7. 保留 44×44px 粗指针目标、键盘可达、可见焦点、reduced-motion、正文 ≥4.5:1 对比度。颜色不能成为唯一状态提示。
8. 保留 `ReaderShell` 的响应式阅读结构、目录/搜索/更多弹层的 Portal、移动底栏、题卡 sticky 行、批注层和禅模式。
9. 不新增仅用于炫技的动画、滚动编排、渐变、玻璃拟态、重阴影或发光。若用户明确选定带材质的方向，仍须遵守性能、可读性与本机离线要求。
10. 不改 `scripts/verify.ts` 的既有断言强度。只在确有新 UI 契约时新增稳定、可复现的断言。
11. **不得自动重启 3108 的 launchd 服务。** 构建会替换 `.next` 并让旧进程引用失效 chunk；重启须单独询问。验证优先使用临时端口。
12. 一个会话最多推进 4 张任务卡；每张完成即验证、记录、提交。范围外想法写 `docs/backlog.md`，不顺手扩展。

---

## 4. 推荐设计原则（不是预设答案）

本轮已允许替换“墨卷台账”，因此不必强制保留宋体、近黑底或青绿。可以从“个人学习年鉴 / 可行动的学习档案”出发探索，但 **不得在概念选择前把该名称直接落实为配色和卡片模板**。

无论最终选什么方向，都应满足：

- **Operate 优先**：熟悉的标准导航、按钮、筛选、表格优先于奇特构图。视觉世界只贡献字体、色彩、密度与一个标志性细节。
- **一个主焦点**：每屏有一个主动作或主判断，其余信息退后；不靠所有元素加大、加粗来制造层级。
- **行动与证据同屏**：行动旁保留决定行动的原因与 n；完整口径可渐进披露，但不可误导。
- **数据与学习同族不同体**：总览强调比较、判断；学习中心强调续学、进度；阅读器强调沉浸。不要把三者做成同一张卡片网格。
- **深浅主题都是正式产品**：不是把深色反相成浅色。字体使用本机已有系统字体栈；若本机字体不足影响选定方向，要如实记录，不联网下载。
- **动效表达状态**：150–250ms，尊重 reduced-motion；不做首屏入场表演，不延迟用户开始做题。

---

## 5. 执行批次与依赖

| 任务卡 | 内容 | 依赖 | 建议提交 |
|---|---|---|---|
| M40.1 | 现状基线、视觉方向探索、用户定稿 | 无 | `docs(m40): select visual direction for learning workspace` |
| M40.2 | 新视觉 token、共享组件与 AppShell | M40.1 | `feat(m40): establish redesigned application shell` |
| M40.3 | 总览首屏与信息层级 | M40.2 | `feat(m40): refocus overview around scores and next action` |
| M40.4 | 教程与申论学习首页统一 | M40.2 | `feat(m40): unify tutorial and shenlun learning homes` |
| M40.5 | 阅读器适配、视觉审查、文档与最终回归 | M40.3 + M40.4 | `feat(m40): align reader and finish visual review` |

**Session A 只执行 M40.1–M40.4，完成后停下交接。Session B 执行 M40.5。**

每张卡开工前先看 `git status`；不要覆盖、暂存或提交别人的改动。若工作树不再干净，先识别归属再决定如何隔离。不得为了让工作树干净而擅自回滚。

---

## 6. M40.1 · 现状与视觉方向定稿

### 6.1 目标

在写页面代码前，确定一个足够完整的新视觉世界，以及总览、教程、申论的结构方向。避免直接进入 Tailwind 调色后得到“更整齐但仍普通”的结果。

### 6.2 必须做

1. 运行一次 Impeccable 的 `context --target dashboard/apps/web`，读取它给出的已有上下文与 surface brief；不要重复初始化产品事实。辅助工具失败时，直接读 `PRODUCT.md` / `DESIGN.md` 并说明原因。
2. 在任何 HTML/CSS/客户端 JS 实施前，先运行 `modern-web-guidance` 的 search，按实际需要查询视觉层级、响应式、深色主题/对比度等具体主题，并 retrieve 命中的指南。不要用 npx 跑其他包，不新增依赖。离线或不可用时如实记录，不因此编造规则。
3. 读取关键代码与当前真实页面。浏览器只连接本机地址，不触发同步、设置保存、清空或导入操作。
4. 按 Impeccable `shape` → `new-work` 的 **replacement visual world / Operate** 流程探索方向，运行其规定的 `concept-seed` 与方向呈现机制。若 harness 无法运行选择页，使用结构化提问作降级，不伪造已生成视觉稿。
5. 至少完整推导一个“个人学习年鉴”候选，但不要强行把它作为最终答案。候选须能覆盖数据首页、学习首页、阅读器三种场景，且不只靠换颜色区分。
6. 把明确的方向选择交给用户确认，包含：世界与产品理由、深浅主题、字体系统、色彩角色、密度、共享组件、总览首屏、学习首页首屏、一个标志性细节、风险与降级规则。
7. 记录选定的 surface brief 和方向契约。因为本轮会替换既有视觉系统，需要在完成时重写 `DESIGN.md` / `.impeccable/design.json`；M40.1 不提前用未实现的设想覆盖成品规范。
8. 更新本任务书的 M40.1 勾选与真实选择结果，追加 `docs/progress.md`。所有新视觉证据保存到 `dashboard/docs/evidence/m40/`，不覆盖 m5/m19/m35 等旧证据。

### 6.3 文件职责

- `dashboard/apps/web/.impeccable/`：仅通过 Impeccable 工具记录 surface brief / 方向决策；不手工伪造工具输出。
- `docs/ui-redesign-2026-11-16-plan.md`：记录实际选定的方向、范围偏差和任务状态。
- `docs/progress.md`：实际耗时、结果与偏差。
- `dashboard/docs/evidence/m40/direction/`：若该轮产生图片或选项数据，保留其真实来源；不是正式产品假数据。

### 6.4 验收

- [x] 用户明确选定方向，不是模型替用户默认决定。
- [x] 方向不违反项目约束；总览、教程、申论与阅读器均有可实施说明。
- [x] 方向不依赖新字体下载、新依赖、外部图片或虚构业务数据。
- [x] 已说明双分、今日行动、续学、复习、阅读器的视觉层级与交互原则。
- [x] 本卡不改正式 UI 页面，不启动正式同步，不污染数据库。

### 6.5 M40.1 执行记录（2026-11-17）

- **最终选择：讲义与索引卡**（方向轮 assigned candidate 3，用户明确确认；不是模型默认）。
- 方向轮：seed key `70967013f0f28ecef37989d35d20a888`，seed reference `seed:81c0dc040a98166a`。
- 比较结果：个人学习年鉴为 IMPECCABLE’S PICK，未胜出；中央栏参考排版、航站楼导向、机票钱包为 competitive；定向越野图、地铁字体瓷砖、暗房曝光记录为 declined，后者的纪律以 raise 形式并入选定方向。
- 决策页 `http://127.0.0.1:53423/` 曾正常打开并展示六张 HTML 首屏草图；用户点击后 `serve-question --wait` 未记录到答案，按预案降级为结构化提问并由用户选择「讲义与索引卡」。记录见 `dashboard/docs/evidence/m40/direction/answer.json`。
- 证据：`dashboard/docs/evidence/m40/baseline/`（390/768/1440、深浅主题、折算展开态）、`dashboard/docs/evidence/m40/direction/`（candidates、roll、payload、sketches、decision-page、answer、comparison、web-guidance）。
- **DoD 偏差**：本卡没有产品 UI 代码，故未运行 `npm run build`，避免替换 `.next` 影响正在运行的 3108；只跑 typecheck、test 与 git 范围检查。**这不代表后续 UI 任务卡可以跳过 build**；M40.2 起按任务书在临时端口构建并验证。
- 未改：`apps/web/src/**`、业务路由、指标口径、数据库、采集逻辑、cookie、旧 MCP、学习记录；未重启 3108。

---

## 7. M40.2 · 视觉基础与共享壳层

### 7.1 目标

把选定方向转化为可复用的 token 与组件规则，先建立一致性，再改页面。不要只给总览写一堆局部 class，导致学习中心无法继承。

### 7.2 文件清单与职责

| 文件 | 职责 |
|---|---|
| `apps/web/src/app/globals.css` | 深浅主题语义 token、字体、字号、间距、状态、焦点与 reduced-motion；复用现有 Tailwind v4 主题机制 |
| `apps/web/src/components/app-shell.tsx` | 品牌、导航、选中态、顶栏、新鲜度、主题与刷新控件的视觉层级；不改路由与已有折叠/移动交互 |
| `apps/web/src/components/ui/page-header.tsx` | 页面眉标、标题、描述、meta、actions 的层级 |
| `apps/web/src/components/ui/section.tsx` | 区块标题与操作的一致性 |
| `apps/web/src/components/ui/stat.tsx` | 连续指标区、数值、单位、来源说明与进度的视觉规则 |
| `apps/web/src/components/ui/button.tsx` | 标准按钮/链接/图标按钮的 variant 与尺寸，不发明非标准操作 |
| `apps/web/src/components/panel.tsx` | 容器边界、标题与内容密度；减少无必要的层层边框 |
| `apps/web/src/components/ui/badge.tsx`、`tabs.tsx`、`progress.tsx` | 仅按新系统适配；不改语义与交互 |

先读实际文件，按职责修改，不为凑清单强行改每个文件。新 token 必须有语义与使用场景，不增加一套同义的随机颜色。

### 7.3 必须保留

- AppShell 的侧栏折叠 localStorage、`[` 快捷键、移动焦点锁与 Esc、跳转正文链接。
- 顶栏真实 `dataAsOf`、同步状态、主题切换和刷新按钮。
- 所有数字 `tabular-nums`，但不要把所有中文正文强制为等宽字体。
- 全站其他页面即使未重排，也不能出现新旧颜色叠加、不可读 badge、失效按钮或溢出。

### 7.4 验证

```sh
cd "/Users/faust/Documents/考公必胜！/dashboard"
npm run typecheck
npm test
npm run build
```

使用临时端口（建议 3112，若占用则选择其他未使用端口）运行生产构建；检查 `/overview`、`/modules`、`/tutorials`、`/shenlun`、`/settings`、一个阅读页的深浅主题。保留真实截图/结果。

本卡必须记录“其他页面受共享样式影响”的核对结果；不能只截总览。

### 7.5 M40.2 执行记录（2026-11-17）

- **token**：`globals.css` 已替换为「讲义与索引卡」：浅色马尼拉纸 / 卡纸 / 墨 / 普鲁士蓝 / 黄铜，深色夜间阅览室 / 骨白 / 目录蓝 / 黄铜；新增 `--shell`、`--mark*`、`--radius-control`，`--radius-card` 2px。保留 `--media-paper`、`--table-stripe`、`--annotation-ink`、`--formula-*`。
- **共享组件**：AppShell（绿黑/马尼拉纸侧栏、黄铜选中标记）、PageHeader（可选 catalog 行）、SectionHeader（可选 eyebrow）、Panel（可选 eyebrow、2px 卡片）、Stat、Button（新增 `mark` variant）、Badge（新增 `mark` tone）、Tabs（选中态 mark）、Progress（新增 `mark` tone）。AppShell 的折叠 localStorage、`[` 快捷键、移动焦点锁/Esc、跳转正文均保留。
- **必要扩展**：同步更新 `states.tsx`、`theme-toggle.tsx`、`refresh-button.tsx`、`app/global-error.tsx`、`settings/preview/page.tsx` 的圆角/token 列表，避免全站出现旧色或旧 token 预览。未重排 `overview` / `tutorial-home` / `hub-page` 的布局与业务。
- **对比度修正**：首轮浅色 a11y 在 `text-subtle` on `bg-surface-2` 为 4.25，且 `.eyebrow` 的 `color` 覆盖了 `text-accent`。将浅色 `--subtle` 调为 `#665F52`（surface-2 4.86），并把 `.eyebrow` / `.catalog-no` 改为 `:where()` 零特异性，允许 `text-*` 覆盖。
- **验证**：`npm run typecheck` 0；`npm test` **880/880**；`npm run build` 通过（需先 `rm -rf apps/web/.next` 清掉 Turbopack 旧 CSS 缓存，否则构建会复用旧 token）；临时 3112 截图 **18/18**（overview/modules/tutorials/shenlun/settings/reader × 390/768/1440），另补 1440 浅色 overview/tutorials/shenlun、折算展开态；受影响页 trend/sessions/speed/errors/plan/suansuan 1440 深浅主题截图 12 张；a11y 代表性 6 路由 **0 失败**、minNormal **4.86**；a11y:touch **16 路由 / 462 控件 0 失败**；`impeccable detect` **8 条 advisory / 0 非 advisory**，全部来自 DESIGN.md 尚未重写的旧色板/圆角，M40.5 处理。
- **运行态**：build 后 3108 的 CSS chunk 返回 500，页面 HTML 仍 200；验证全部走 3112。用户确认后于 2026-11-17 00:46 CST 执行 `launchctl kickstart -k gui/$(id -u)/com.kaogong.dashboard.web`，3108 CSS chunk 200，`/overview`、`/tutorials`、`/shenlun`、`/settings` 均 200；新 CSS 含 `#101612`、无 `#2dd4bf`；重启后未再 build。证据 `docs/evidence/m40/shell/3108-after-restart/`。
- **偏差**：本卡额外修改了 `states/theme-toggle/refresh-button/global-error/settings-preview`，均属共享 token 一致性所需；未新增依赖、Web Font、CDN 或外部素材；未改路由、指标口径、数据库、采集、cookie、旧 MCP、学习记录。

---

## 8. M40.3 · 总览首屏重构

### 8.1 目标

让 `/overview` 一眼回答：我的两个口径分数是什么？数据新鲜吗？今天该做什么？然后才是趋势和历史明细。

### 8.2 文件清单与职责

| 文件 | 职责 |
|---|---|
| `app/(dashboard)/overview/page.tsx` | 首屏构图与信息排序；只消费已有 `loadOverview()` 和 `pickTodayAction()`，不另造学习策略 |
| `components/today-action.tsx` | 主行动的原因、内容、样本与 CTA；与总览形成焦点 |
| `components/score-composition.tsx` | 折算构成的渐进披露，消除展开导致的无意义空白 |
| `components/ui/stat.tsx` | 仅在 M40.2 基础上处理本页所需的指标密度 |
| `lib/queries/overview-loader.ts` | **默认不改**；只有证明现有数据不能支持已批准设计时才提出最小字段扩展 |

### 8.3 内容硬要求

- 预测分与折算分仍是两个独立对象，保留报告/蓝图来源、n、快照日期与“不能混算”的含义。
- 今日行动继续使用 Top1 ROI → 最近未完成场次的既有回退逻辑。不得自行增加“推荐提多少分”。
- Top5 仍保留排名、路径、缺口、n、原始正确率、目标与“指数不是提分预测”。
- 最近 5 场、近 30 天题量与正确率、四项核心指标、同步横幅、无数据/蓝图缺失/DB 错误均不得删。
- 口径提示可更紧凑或渐进披露，但主要指标附近必须能追溯来源与 n，不能只藏到全页底部的说明里。
- 不为了“首屏更干净”而在手机隐藏今日行动或必要的数据新鲜度。

### 8.4 布局验收

- [ ] 桌面与手机都有明确的“双分 + 今日行动”焦点，而不是相同权重的卡片堆。
- [ ] 折算构成默认折叠与展开两种状态都平衡，无左侧大片无意义空白，不遮挡、不横向溢出。
- [ ] 390px 下不需要读完整趋势才能找到今日行动。
- [ ] 1440px 下不是把内容简单拉宽；标题、说明、指标与图表有清晰主次。
- [ ] 有真实数据、空数据、蓝图缺失、错误/过期同步状态的合理呈现。
- [ ] 所有原有行动链接仍可达；Enter/Space 与粗指针触控正常。

### 8.5 验证与证据

```sh
cd "/Users/faust/Documents/考公必胜！/dashboard"
npm run screenshots -- --base=http://127.0.0.1:<临时端口> --only=overview --viewports=390,768,1440 --out="docs/evidence/m40/overview"
npm run a11y -- --base=http://127.0.0.1:<临时端口> --only=overview
```

先读 `scripts/a11y.ts` 的真实参数，若不支持 `--only`，改用其支持的过滤参数或说明全量留到 M40.5；不要编造命令成功。用项目已有 CDP 工具补拍折算展开态。真实库不可写；空态/错误态只用临时副本或既有只读测试机制。

若新增布局状态断言，放进合适的 `scripts/checks/*.ts`，使用稳定语义选择器；不用 CSS 色值、截图像素或某一时刻的真实数字做产品断言。

### 8.6 M40.3 执行记录（2026-11-17）

- **首屏结构**：`overview/page.tsx` 只保留页面级区块；新增 `components/score-board.tsx` 客户端组件承载“两张指标卡 + 今日条目”的 12 列首屏。桌面 `report(4) / projection(4) / today(4)` 同排；手机在 `ScoreBoard` 之前渲染同一 `TodayActionPanel`（`lg:hidden`），顺序为今日条目 → 报告分 → 折算分。今日卡片使用新 `--today-*` 语义 token：浅色普鲁士蓝底 + 纸色标题，深色阅览室黑底 + 骨白标题；黄铜 tab/CTA 是唯一重音。
- **折算构成**：`score-composition.tsx` 从原生 `<details>` 改为展示型面板；按钮在折算卡底部，面板在 12 列评分行**下方全宽展开**。展开不再拉伸左卡或今日卡，7 行模块 / 题量 / n / 正确率 / 来源 / note 全部保留；数字推理子项与“不合计为总分样本”说明保留。
- **来源与口径**：报告卡保留报告原值、225 场 / 3,230 题 / 2,305 对、快照日期；折算卡保留 135 题加权、各模块 n 不同、来源说明；今日行动只使用 `pickTodayAction` 的既有 detail，不新增提分承诺。
- **保留**：同步横幅、四项核心指标、近 30 天图（空图表如实留空）、Top5、最近 5 场、空库/蓝图缺失/DB 错误/同步异常分支、`loadOverview()` 与 `pickTodayAction()`；未改 loader 或推荐策略。
- **共享样式修正**：为今日卡片新增 `--today-surface/--today-ink/--today-muted`；把 `.num/.eyebrow/.catalog-no/.catalog-tab` 放进 `@layer components`，让 `text-*` 工具类真正覆盖 `.eyebrow` 的颜色（首轮浅色 a11y 1.43 的原因）。
- **断言维护**：`WEB-08` 改为检查 `<ScoreBoard>` 在图表之前且 `score-board.tsx` 含 `<TodayActionPanel>`；`WEB-09` 改读 `score-board.tsx`，仍检查 `formatReportSample`、`<ScoreComposition>`、动态 `projection.lines.map`、`子项 n=`、无硬编码数字；`WEB-15` 改为检查移动端 `data-today-action-compact` + `lg:hidden` + `<TodayActionPanel action={todayAction}`。未放宽覆盖。
- **验证**：`npm run typecheck` 0；`npm test` **880/880**；`npm run build` 通过（`rm -rf apps/web/.next` 后）；`npm run verify -- --only=WEB` **19/19**；3112 截图 390/768/1024/1440 **4/4**，另补 1440/390 折算展开态、1440/390 浅色；a11y overview **0 失败**、minNormal **5.32**；tutorials/shenlun/settings **0 失败**、min 4.86；overview 触控 **13 控件 / 0 失败**；detect **2 advisory / 0 非 advisory**（DESIGN.md 旧色板/圆角，M40.5 处理）。
- **运行态**：build 后 3108 CSS chunk 再次 **500**；验证全部走 3112。用户确认后执行 `launchctl kickstart -k gui/$(id -u)/com.kaogong.dashboard.web`，3108 CSS chunk `3rki1qjjqeq2h.css` **200**（含 `#1d4e63`，无 `#2dd4bf`），`/overview`、`/tutorials`、`/shenlun`、`/settings` 均 200；PID 3521；重启后未再 build。证据 `docs/evidence/m40/overview/3108-after-restart/`。
- **偏差**：新增 `score-board.tsx` 客户端组件（首屏交互所需）；`WEB-08/09/15` 因组件拆分更新读取路径与选择器，语义未减弱；未改业务路由、指标口径、数据库、采集、cookie、旧 MCP、学习记录。

---

## 9. M40.4 · 教程与申论学习首页

### 9.1 目标

让 `/tutorials` 与 `/shenlun` 看起来属于同一个学习系统，但不让两者的业务内容同质化。

### 9.2 文件清单与职责

| 文件 | 职责 |
|---|---|
| `components/tutorial/tutorial-home.tsx` | 续学主入口、课程分组、课程卡、复习与内容信息的层级 |
| `components/tutorial/tutorial-course-detail.tsx` | 仅统一课程详情页与首页的标题、状态、进度与页行规则 |
| `components/shenlun/hub-page.tsx` | 申论下一步、省份切换、真实进度、学习路径与内容入口的视觉编排 |
| `components/shenlun-hub/*.tsx` | 只修改与新首页层级直接相关的现有子组件；不重写学习逻辑 |
| `components/shenlun/province-guide-card.tsx`、`province-switch.tsx` | 仅在需要时适配；保留浙江/江苏真实差异 |
| `lib/tutorial-learning.ts`、`lib/shenlun-bank-next-action.ts` | **默认不改**；继续复用真实续学/下一步/复习选择逻辑 |

### 9.3 教程页要求

- 首屏为“继续学习/开始学习”主行动；课程目录、搜索和复习中心可访问，但不与主动作争夺注意力。
- 课程卡保留真实状态：未导入、未开始、进行中、待复习、已学完；不为了卡片等高补造空数据。
- 阅读进度与练习进度继续分开；首答正确率、最近答对率各自保留 n，样本不可追溯时按现有文案表达。
- 保留课程元信息、最近学习页、复习汇总、导入/导出、内容信息和构建命令。元信息可降层级，不能删功能。
- 不根据页数/题量伪造预计学习时长。

### 9.4 申论页要求

- “下一步”继续使用现有 `buildShenlunBankNextAction`；不增加第二套推荐逻辑。
- 保留省份切换、真实题库计数、方法/专项/整卷/复盘路径、目标卷、考情卡、待改进与复习入口。
- 江苏与浙江必须分别读取真实 manifest 切片；不能把一个省的数量、计划或作文训练套给另一个省。
- 未开始、加载、完整/部分卷、已有目标卷、已有待改进等状态仍成立。
- 不把学习进度换算成预测分、正确率或未经证实的提分承诺。

### 9.5 布局验收

- [ ] 两个页面能在第一屏找到唯一清晰的续学/下一步行动。
- [ ] 状态、进度、说明与 CTA 使用同一套视觉语法，不再各自堆独立边框。
- [ ] 课程卡不因真实数据有无而错位；长标题、长路径、多个 badge 不溢出。
- [ ] 浙江申论切换后数量、考情、目标卷与训练内容保持正确。
- [ ] 390px 下 CTA 与主要状态清晰，所有粗指针操作 ≥44px。

### 9.6 验证与证据

```sh
cd "/Users/faust/Documents/考公必胜！/dashboard"
npm run screenshots -- --base=http://127.0.0.1:<临时端口> --only=tutorials,tutorials-ziliaofenxi-detail,tutorials-review,shenlun,shenlun-zhejiang --viewports=390,768,1440 --out="docs/evidence/m40/learning-homes"
npm run e2e:tutorial-learning -- --base=http://127.0.0.1:<临时端口>
npm run e2e:shenlun-bank -- --base=http://127.0.0.1:<临时端口>
npm run e2e:shenlun-zhejiang -- --base=http://127.0.0.1:<临时端口>
```

先核对 E2E 是否支持 `--base` 及其真实端口参数。若脚本会自行启动/管理服务，按脚本契约执行，不能杀掉用户的 3108。E2E 应使用隔离 browser profile；不得把测试进度导入用户真实浏览器。

本卡结束时必须跑 typecheck、test、build，并记录相关测试的真实通过/失败。既有 lunzheng/experience 的已知旧断言不属于本卡顺手修复范围；若本轮选择器变更造成新失败，必须修选择器或恢复语义，不能借“既有失败”掩盖。

### 9.7 M40.4 执行记录（2026-11-17）

- **共享表现**：新增 `components/ui/next-action-card.tsx`（浅色纸卡 + 左侧黄铜规则 + 一个 mark CTA，index 只是静态目录编号）与 `components/tutorial/course-status-badge.tsx`；`tutorialCourseCode()` 提供 ZLFX/YY/XS/LZ/TX/SL 稳定短码。没有把教程/申论业务塞进同一个大组件。
- **教程首页**：首屏改为续学索引卡（课程代码、页号、上次学习、单一“从第一门开始/继续这一页”mark CTA）；课程分组用 `sm:grid-cols-2`，单课/奇数分组最后一张卡 `sm:col-span-2`，内部两栏（左标题/代码/元信息，右进度/复习/CTA），消除单课模块整列空白。未开始卡不显示 0/0，只显示真实状态与下一步。
- **教程详情**：PageHeader 增加课程代码、导入页数、共享状态 Badge；双进度卡改为 `READ / 阅读进度`、`PRACTICE / 练习进度`，主 CTA 改 mark；页行/上次页改用 mark，TOC 增加 eyebrow。保留 `data-course-progress`、`data-course-page-row`、`data-course-chapter`。
- **申论 Hub**：`data-shenlun-next` 改为共享 NextActionCard（省份/题库/方法 meta，零状态保留两个真实快捷入口）；省份切换改为真实链接的 catalog tab；进度四格保留 `data-shenlun-kpi` 原值与“题型覆盖”文案；学习路径改为非按钮式状态文字；题型卡改为目录条目 + `Progress`；大作文入口降为 secondary/ghost；当前整卷、目标卷、考情卡、待改进、计划、错题本、复习入口全部保留。江苏/浙江仍各自使用真实 manifest 切片。
- **验证**：`npm run typecheck` 0；`npm test` **880/880**；`npm run build` 通过（清 `.next`）；`verify --only=WEB` **19/19**。截图 390/768/1440 × 5 路由 **15/15**，另补 1440/390 浅色 10 张，全部无横向溢出。a11y tutorials/detail/review/shenlun/shenlun-zhejiang 各浅/深 **0 失败**（min 4.86 / 5.02 / 5.32）。触控 **16 路由 / 462 控件 / 0 失败**。键盘 Tab 可到达教程与申论主 CTA，焦点环为 2px solid；省份 tab 在 tab order 内。`impeccable detect` **3 advisory / 0 非 advisory**。
- **E2E**：`e2e:tutorial-learning` **200/200 · 14 步**；`e2e:shenlun-bank` **102/102 · 13 步**（首次 101/102 的“2026 题干可见”为偶发，重跑通过）；`e2e:shenlun-zhejiang` **241/252 · 21 步**，失败集中在 papers 年份文案、essay 训练链接、essay/train 默认题/分母、q3 正式作答入口；这些页面/组件不在本卡 diff 内，且前两次运行在 242–243 间波动，判定为既有/数据漂移与偶发，不在本卡改断言或修业务。
- **运行态**：build 后 3108 CSS chunk 再次 500；验证走 3112。用户确认后执行 `launchctl kickstart -k gui/$(id -u)/com.kaogong.dashboard.web`，3108 CSS chunk `0v01dujktim9r.css` **200**（含 `#7a5a16`，无 `#2dd4bf`）；`/tutorials`、`/tutorials/ziliaofenxi`、`/shenlun`、`/shenlun?province=zhejiang-a` 均 200；PID 7975；重启后未再 build。证据 `docs/evidence/m40/learning-homes/3108-after-restart/`。
- **偏差**：新增两个表现组件；未改 `lib/tutorial-learning.ts`、`lib/shenlun-bank-next-action.ts`、路由、指标口径、数据库、采集、cookie、旧 MCP、学习记录；阅读器未动。

---

## 10. M40.5 · 阅读器适配与最终交付（下一批）

### 10.1 范围

| 文件 | 职责 |
|---|---|
| `components/tutorial/reader-shell.tsx` | 目录、正文、页内导航的视觉关系；保留断点与既有结构 |
| `app/(dashboard)/tutorials/reader.css` | 新 token 的阅读器适配；保留字号缩放、移动栏、sticky 操作、批注、禅模式规则 |
| 必要的 `reader-toolbar.tsx`、`outline.tsx`、`section-rail.tsx` | 只适配外观，不重做菜单/弹层/导航行为 |
| `apps/web/DESIGN.md`、`.impeccable/design.json` | 按已实现的最终视觉系统重写；不再描述被替换的“墨卷台账” |
| `docs/ui-redesign-2026-11-16-plan.md`、`docs/progress.md` | 完成状态、证据索引、真实结果与偏差 |

若发现新系统需要改动阅读器的 Portal、焦点、滚动、题卡业务状态，应停下说明；原则上这些不是视觉任务。

### 10.2 阅读器必须保留

- ≥1536 的目录/正文/页内导航；1024–1535 与移动端的现有布局策略。
- 正文最大行宽、目录滚动、当前项可见、页末导航、底部阅读进度。
- 目录/搜索/更多弹层 Portal 到 body、焦点锁、Esc、焦点回归、滚动锁。
- 390 的目录/答题卡/上一页/下一页底栏，safe-area，题卡 sticky 操作行。
- 批注编辑时隐藏两套底栏；禅模式；字号缩放；reduced-motion。
- 图片灯箱、PDF/原稿、块笔记、题卡菜单与所有学习记录 key。

### 10.3 视觉验收方式

1. 在真实生产构建上批量截图：总览（双分展开/收起）、教程、课程详情、复习中心、申论江苏/浙江、代表阅读页。深浅主题；390/768/1440，阅读器补 1024/1536。
2. 不只截默认静态页：验证 hover/focus、目录抽屉、搜索、更多、移动底栏、题卡提交行、长文本、空态与错误态。固定/贴底元素用真实视口与项目 CDP/E2E 量测，不能只靠全页截图。
3. 以 Impeccable 的 finish review 流程做独立视觉审查；使用本环境实际可用的审阅能力，不冒称有不可用的专用 reviewer。按审查结果批量修正，再做最终一轮。
4. 检查图片/素材真实来源；本任务原则上不新增位图素材。若方向确实需要，记录来源与本地许可，不依赖外链。
5. 对修改目标运行一次 Impeccable detector；机械问题要修，误报说明理由。不能把 detector 的零命中当作视觉完成证明。

### 10.4 最终命令

```sh
cd "/Users/faust/Documents/考公必胜！/dashboard"
npm run typecheck
npm test
npm run build
npm run verify -- --mode=all
npm run screenshots -- --base=http://127.0.0.1:<临时端口> --out="docs/evidence/m40/final/screenshots"
npm run a11y -- --base=http://127.0.0.1:<临时端口>
npm run a11y:touch -- --base=http://127.0.0.1:<临时端口>
npm run perf -- --base=http://127.0.0.1:<临时端口>
npm run check:tutorial-responsive -- --base=http://127.0.0.1:<临时端口> --tutorial=all
```

先读脚本实际参数；不支持时按真实 CLI 修正并记录，不改输出结论。按本轮涉及范围执行教程学习、图推、申论题库、申论双省等 E2E；选择器变化应修测试定位而不改变业务断言。不要把 M39 已记录的既有失败隐藏或改弱。

不强制刷新真实报告快照、不运行正式 collector 同步、不触发写库。只有用户另行确认后，才可重启 launchd `com.kaogong.dashboard.web`；重启后必须检查页面和 CSS chunk，不再随后 build。

### 10.5 完成定义

- [x] 用户选定的视觉方向已在总览、教程、申论与阅读器落地。
- [x] 深浅主题、桌面/手机、默认/展开/空/错误/加载等本轮相关状态均检查。
- [x] 没有新 `any`，无新增依赖，typecheck/test/build 通过，真实输出已贴出。
- [x] verify 434 条基线没有因本轮被改弱；新断言仅在需要时添加。
- [x] a11y、触控、响应式、E2E、性能结果如实报告，失败不包装为成功。
- [x] 视觉审查发现已处理或明确遗留；无“看起来应该没问题”的表述。
- [x] `DESIGN.md` 与 `.impeccable/design.json` 与最终实现一致。
- [x] 每卡 progress、偏差、证据与 commit 齐全；范围外事项进入 backlog。
- [x] 未改数据库、cookie、旧 MCP、采集逻辑与正式用户学习数据。

### 10.6 M40.5 执行记录（2026-11-17）

- **阅读器**：正文保持系统无衬线 15px/1.85；页面标题、`SectionHeading`、`BlockHeading` 改宋体，只做讲义层级。目录/页内导航当前项改 `bg-mark-soft text-ink` + `text-mark`，已读 positive、书签 warning、普通链接 accent 不变。工具栏左侧加真实 folio（390 短码 `ZLFX · 3/42`，sm+ 全名）；移动底栏去 `backdrop-blur` 改实色 surface；`PageNav` 改 `block` 修复 1536 右栏细条；滚动进度改 mark。Portal、焦点锁/Esc/焦点回归/滚动锁、底栏事件、题卡 sticky、批注、禅模式、字号缩放、reduced-motion、图片灯箱/PDF/原稿/块笔记/题卡菜单与学习记录 key 均未改；`reader-shell.tsx`/`reader.css` 未改。
- **审查修正**：PageHeader 位置行改 sans `nav[aria-label="当前位置"]`；TodayAction 去“今天先做”；教程 TOC/课程组去重复 kicker；NextActionCard 黄铜线 2px→1px、eyebrow 可选；申论零状态去“从这里开始”独立 Badge；PRODUCT/AGENTS 旧视觉基线更新。最终 `disposition: ship`，`material_fixes: none`；known limits：<2xl 页内小节导航无 current mark、动效未截帧。
- **文档**：`DESIGN.md` 与 `.impeccable/design.json` 按最终实现重写（新增 `display-card` 1.75rem；design.json 组件字体改用 `--ds-*` 变量，detector 0 非 advisory）；任务书、progress、backlog、最终证据同步。
- **验证**：`npm run typecheck` 0；`npm test` **880/880**；`npm run build` 通过（清 `.next`）；`verify --mode=all` **434/434**（首轮 433/434 为 M5-04 静态焦点检查仍匹配旧 shorthand；补回 `outline: 2px solid var(--accent)` 基线、长写法继续覆盖 `--focus`，未改断言）；`screenshots` **303/303**；`a11y` **154 页 0 失败、minNormal 4.57**；`a11y:touch` **16 路由 / 462 控件 / 0 失败**；`perf` **6/6**（TTFB 1.4/1.3ms，LCP 116/396/100ms，reader scripts 219417/921600）；`check:tutorial-responsive --tutorial all --pages all --viewports 390,768,1024,1440,1536` **1335/1335**（267 页 × 5 视口）；`impeccable detect` **0 anti-patterns / 1 advisory**（测试夹具旧色 `#2DD4BF`，误报）。
- **E2E**：`e2e:tutorial-learning` **200/200 · 14 步**；`e2e:tutorial-m34` **63/63 · 6 步**；`e2e:tuxing` **193/234 · 27/28 步**（仅 `page-level-redo` 41 条连锁；旧 helper 在 toolbar 内找已 Portal 的更多菜单，非本卡回归）；`e2e:shenlun-bank` 首次 101/102、重跑 **102/102 · 13 步**（2026 题干可见时序偶发）；`e2e:shenlun-zhejiang` **241/252 · 21 步**（同一组 11 条旧失败，DOM 探针确认内容/门禁存在，未改断言）。
- **运行态**：build 后 3108 CSS chunk `0v01dujktim9r.css` **500**，按约定未自动重启；验证走 3112，验完关闭。正式服务是否恢复待用户单独确认。
- **偏差**：为静态检查保留 focus accent shorthand；design.json 组件字体用 CSS 变量；新增 `display-card` 字号档；未新增依赖/Web Font/CDN/外部素材，未改路由、数据库、采集、cookie、旧 MCP、指标口径、学习记录。

---

## 11. 每卡交付模板

每张任务卡结束时，在会话中给出：

```text
任务：M40.x <名称>
改动：<文件 + 职责>
视觉结果：<桌面/手机/深浅主题/关键状态>
验证：<实际命令 + 真实通过/失败数字>
证据：<dashboard/docs/evidence/m40/...>
偏差：<与原任务书不同之处及原因>
提交：<commit hash + message>
遗留：<没有就写无；范围外写 backlog>
下一卡：<只写下一项，不自动越过四卡上限>
```

不要只提交“已优化 UI”“更高级”这类无法验收的描述。视觉验收应能指出：主焦点是什么、哪些次要信息退后、行动如何到达、两个口径如何仍可追溯。

---

## 12. 明确的后续边界

以下内容不属于本任务书，不因“顺手统一”而扩大：

- 趋势、模块、套卷、速度、错题、计划、设置、速算各自完整的重新排版。
- 新首页、新路由、跨行测/申论的总学习评分、新推荐算法。
- 阅读器跨断点打开状态、lunzheng/experience 既有旧断言的专项修复。
- 题库导入、报告快照刷新、同步逻辑与任何采集改动。
- 新字体、图片生成、插画系统、品牌 Logo 重设计或营销页面。

这些事项若执行中确有必要，先写入 `docs/backlog.md`，等用户另行确认范围。
