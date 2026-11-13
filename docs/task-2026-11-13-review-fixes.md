# 审阅修复任务书 · 2026-11-13

> 来源：`docs/review-2026-11-13.md`
> 基线：`main @ 8569e44`（2026-11-13）
> 执行方式：新建会话后按本任务书执行；先出方案，确认后再改代码
> 目标：修复审阅发现的全部 12 条问题，不扩大到重设计、不改口径、不新增依赖。

## 0. 一页纸总览

### 0.1 使用方式

新会话开场只做两件事：

1. 读 `AGENTS.md`、`dashboard/apps/web/PRODUCT.md`、`dashboard/apps/web/DESIGN.md`、`docs/review-2026-11-13.md`、本任务书。
2. 按 AGENTS §4 输出第一批实施方案（文件清单 + 每个文件职责 + 验证方式），**等确认后再写代码**。

第一批固定为 **RF-01 ～ RF-04**。AGENTS 规定一次会话最多推进 4 个任务卡；第一批做完即收尾，不顺手开始第二批。

### 0.2 任务卡总表

| ID | 对应审阅 | 优先级 | 批次 | 产出概述 | 预估 |
|---|---|---|---|---:|---:|
| RF-01 | P1-1 | P1 | A | 总览/计划/浙江申论的今日行动链 | 3.5–5h |
| RF-02 | P1-2 | P1 | A | 双分来源、n 与折算构成入口 | 2–3h |
| RF-03 | P1-3、P2-3 | P1/P2 | A | Treemap 可读性、10px 下限、a11y 审计补盲 | 2–3h |
| RF-04 | P1-4、P2-1 | P1/P2 | A | `/speed` 空态真实化、手机新鲜度文字 | 1.5–2h |
| RF-05 | P2-2 | P2 | B | 粗指针 44×44 命中区 | 2–3h |
| RF-06 | P2-4、P2-5 | P2 | B | 设置页过期文案、根级中文 404 | 1h |
| RF-07 | P3-1、P3-2、P3-3 | P3 | B | 计划 `-0.00`、重复 title、重复月份刻度 | 1–1.5h |

- 第一批：约 **9–13h**。
- 第二批：约 **4–5.5h**。
- 建议两个新会话执行，每个会话不超过 4 张任务卡；每张卡单独 commit。

### 0.3 覆盖检查

| 审阅编号 | 任务卡 |
|---|---|
| P1-1 今日下一步 | RF-01 |
| P1-2 两个分数缺 n | RF-02 |
| P1-3 Treemap 对比度 | RF-03 |
| P1-4 `/speed` 空库硬编码 | RF-04 |
| P2-1 手机新鲜度只剩时分 | RF-04 |
| P2-2 触控目标不足 44 | RF-05 |
| P2-3 三处 10px | RF-03 |
| P2-4 设置页 7 周 / M5 文案 | RF-06 |
| P2-5 根级英文 404 | RF-06 |
| P3-1 计划 `-0.00` | RF-07 |
| P3-2 重复 title | RF-07 |
| P3-3 累计曲线重复月份 | RF-07 |

## 1. 执行契约

### 1.1 必须遵守

- 代码根：`/Users/faust/Documents/考公必胜！/dashboard`
- 所有 shell 命令给含中文/全角「！」的路径加双引号。
- 不修改旧 MCP `opencode项目/粉笔mcp/`。
- 不读取、不打印、不提交 `.secrets/` 或 cookie 内容。
- 不新增依赖；不引入 Web Font、CDN、埋点或外部请求。
- 数据库仍由 collector 写；`apps/web` 只读。不得为了测试往 `data/fenbi.db` 写入。
- 不改指标口径；不改 PRODUCT.md / DESIGN.md 的 token 与原则。
- 不改 `scripts/verify.ts` 里既有断言的强度；可以新增断言，不能删除、跳过、放宽或把红项改成“已知通过”。
- 不做审阅范围外的顺手优化；范围外发现写 `docs/backlog.md`，不混入本次 commit。
- 每完成一张任务卡，在 `docs/progress.md` 追加一行：
  `日期 / 任务ID / 实际耗时 / 偏差原因`。

### 1.2 起始工作树提醒

基线 HEAD 为 `8569e44`。当前可能已有：

- 未提交的 `dashboard/apps/web/tsconfig.json`；
- 未跟踪的 `docs/review-2026-11-13.md`；
- 本任务书。

执行前先 `git status`。不要回滚、重排或顺手提交与任务无关的既有改动；如果这些文件已被用户提交，以实际工作树为准。

### 1.3 数据基线

以下数值用于 2026-11-13 的当前库核对，不是要求写死到 UI：

- `sessions = 378`（历史任务书的 375 是旧基线，不是本次失败）。
- 最新报告快照：`forecast_score = 68.29495193897563`、`answer_count = 3230`、`correct_count = 2305`、`exercise_count = 225`。
- `/overview` 当前显示预测分 **68.29**、江苏 A 折算分 **68.84**；折算构成共 **135 题**。
- 当前库的时效和数据量会随时间变化；除“历史样本值”外，UI 文案必须动态读取，不得把 378 / 125 / 26 / 00:35 等瞬时值写死。

### 1.4 禁止范围

- **不新增 `/papers`、`/wrong`、`/tutorial` 三个别名或重定向。** 它们是审阅指令简写，规范入口是 `/sessions`、`/errors`、`/tutorials`；要修的是未知顶层 URL 的中文 404，不是制造第二套 IA。
- **不把 11px 辅助信息统一放大到 12/13px。** DESIGN 允许 11px Label；只有三处 `text-[10px]` 是明确违规。
- **不拆分 `/plan`、`/suansuan` 的长页，不为五格 ribbon 强行补第六格。** 密度和完整追溯是产品特征；只修行动入口和真实缺陷。
- **不改“报告口径 vs 单场口径”的边界**，不把覆盖率分母改成考试题量。
- **不改 `scripts/verify.ts` 的既有断言基线**。现有全量 verify 的 44 条数据漂移不由本任务修复；相关 UI 修复新增独立断言或 Web 检查。
- 不修既有构建 warning `src/lib/db.ts` 的动态文件系统 tracing，除非本次任务直接触碰该路径并有单独理由。

## 2. 第一批（Session A）

## RF-01 · 今日行动链

- **对应审阅**：P1-1。
- **依赖**：无。
- **目标**：打开总览后，不用读完整图表或六周表，就能知道“今天先做的一件事”；计划页和浙江申论不再把行动块压在统计主体之后。

### 实施范围

- `dashboard/apps/web/src/app/(dashboard)/overview/page.tsx`
- `dashboard/apps/web/src/app/(dashboard)/plan/page.tsx`
- `dashboard/apps/web/src/components/shenlun/hub-page.tsx`
- 可新增一个共享纯函数（建议 `lib/today-action.ts`）与对应 `.test.ts`，或复用现有 plan 判定；**不要新增第二套学习策略**。
- Top5 的每个考点行必须从纯展示变成键盘可达的行动入口；默认目标可以是 `/modules#keypoints`。若实现 `?focus=<keypointId>` 深链，必须保持焦点安全并添加测试，否则不要引入。

### 实施要求

1. 总览在双分和指标带之后、30 天图表之前，新增一个紧凑的“今天先做”块：
   - 只给一个主行动，不新增一排并列 CTA；
   - 行动来源复用现有数据：优先 `latestIncomplete`（继续未完成卷），否则 Top1 ROI；都为空时不渲染假动作；
   - 主行动必须有可读动作名和 destination，不使用“点击这里”这类空标签。
2. 计划页把 `TodayAdvice` 整体移到“6 周冲刺计划”表之前；不要复制一份今日建议。
3. 浙江申论把 `data-shenlun-next` 行动块移到 `ShenlunProvinceGuideCard` 之前；考情卡仍保留，不删除。
4. Top5 行可键盘聚焦、可 Enter 打开；不要嵌套两个互相抢焦点的交互控件。

### 验收

- `390×844` 与 `1440×900` 截图：
  - 总览：今日行动块在 30 天图之前；
  - 计划：今日建议在六周表之前；
  - 浙江：下一步在考情卡之前；
  - 三项均无页面横向溢出。
- 总览今日主行动点击后到达：
  - 存在未完成场次 → `/sessions/<id>`；或
  - 无未完成场次 → Top1 的考点入口。
- 键盘 Tab 能到达 Top5 行并打开；焦点不丢。
- 共享选择函数的单测覆盖：有未完成、只有 Top1、两者都为空。
- 1440 下不出现重复的“今日建议”面板或两套互相矛盾的推荐。

### 预估

3.5–5h。若做 `?focus=` 深链并处理焦点恢复，取上限。

---

## RF-02 · 双分来源、样本量与折算构成

- **对应审阅**：P1-2。
- **依赖**：无。
- **目标**：68.29 和 68.84 都能追溯来源与样本；不再让 `n=16` 被误读成折算分的总样本。

### 实施范围

- `dashboard/apps/web/src/lib/queries/overview.ts`
- `dashboard/apps/web/src/app/(dashboard)/overview/page.tsx`
- 如抽组件：`components/score-provenance.tsx`（新文件）
- 相关展示的纯格式化函数/测试（如有）

### 实施要求

1. 从 `getLatestSnapshot` 暴露 `answerCount`、`correctCount`、`exerciseCount`；预测分旁显示：
   - 报告口径与快照日期；
   - `225 场 / 3,230 题 / 2,305 对`（以查询结果动态渲染）。
2. 折算分旁不得伪造单一总 n。增加“查看构成”入口，列出 `projection.lines` 的 7 行：
   - 模块 / 题量 / 报告 n / 正确率 / 来源；
   - 数字推理明确标注“子项 n”，不要写在总分旁边造成歧义。
3. 如果报告 n 缺失，显示“报告未提供 n”，不要补 0、不要省略成空白。
4. 保持 `tabular-nums`、11px 辅助信息下限、无横向溢出；不要挤坏 390 的双 hero 卡。

### 验收

- 当前库 `/overview` 实际渲染：
  - 预测分 `68.29`；
  - 可见 `225 场`、`3,230 题`、`2,305 对`；
  - 折算分 `68.84`；
  - 构成共 7 行、合计 135 题；
  - 数字推理旁写“子项 n=16”，不再单独悬空。
- 390/1440 截图；390 不溢出；展开“查看构成”后不遮挡页面主操作。
- 键盘可打开/关闭构成面板；读屏可读出每行模块与样本量。
- 新增一条数据/格式测试，证明缺失 n 时显示“未提供”，而不是 0。
- 不在页面写死 3230/2305/225；刷新/换快照后数字跟着变。

### 预估

2–3h。

---

## RF-03 · 可读性与 a11y 审计补盲

- **对应审阅**：P1-3、P2-3。
- **依赖**：无。
- **目标**：模块 Treemap 的辅助文字达到 4.5:1；移除三处 10px；审计脚本不再漏掉图表内文字。

### 实施范围

- `dashboard/apps/web/src/components/charts/module-treemap.tsx`
- `dashboard/apps/web/src/components/shenlun/essay-train-drill-panel.tsx`
- `dashboard/apps/web/src/components/shenlun/essay-train-question-picker.tsx`
- `dashboard/scripts/a11y.ts`（仅增加审计能力，不改变既有失败判定）

### 实施要求

1. Treemap 的覆盖/缺口两行根据 tile 背景亮度选前景色，或给文字加实色 surface 标签；达到 4.5:1。
2. 不改变“红 = 缺口”的语义，不引入新色相，不使用渐变、发光或重阴影。
3. 三处 `text-[10px]` 改为 `text-2xs`（11px）；空间不足时减少 padding/文案，不缩小字体。
4. 扩展 `a11y.ts`：
   - 统计 `role="img"` 内部可见文本的对比度；
   - 忽略带 `[hidden]` 的空 `<table>`，避免把运行时隐藏表算成缺 caption；
   - 不改已有对比度算法对普通正文的语义。

### 验收

- 修复前用扩展后的审计能复现 Treemap 失败；修复后：

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"
npm run a11y -- --base=http://127.0.0.1:3107 \
  --out=docs/evidence/review-2026-11-13/rf-03/a11y.json
```

  - `contrastFailures = 0`；
  - `minNormal >= 4.5`；
  - `/modules` 两个主题下 Treemap 内文字逐项通过；
  - `tablesMissingCaption` 不再把隐藏空 table 计入。

- Detector CLI 不再报三处 10px：

```bash
/Users/faust/.config/opencode/skills/impeccable/scripts/impeccable detect --json \
  "/Users/faust/Documents/考公必胜！/dashboard/apps/web/src"
```

- 390/1440、深浅主题截图；无横向溢出。
- 新增一个可复现的静态/单元检查，防止再次出现 `text-[10px]` 或 Treemap 文字回到低对比度。

### 预估

2–3h，主要时间在让 a11y 审计正确测量图表内文本。

---

## RF-04 · 数据状态真实：`/speed` 空态与手机新鲜度

- **对应审阅**：P1-4、P2-1。
- **依赖**：无。
- **目标**：空库不出现不存在的 125/26；390 顶栏不用 hover 也能判断日期与新鲜度。

### 实施范围

- `dashboard/apps/web/src/app/(dashboard)/speed/page.tsx`
- `dashboard/apps/web/src/lib/queries/speed.ts`（如需要返回实际套数）
- `dashboard/apps/web/src/components/topbar-meta.tsx`
- 如抽新鲜度格式化纯函数：`lib/freshness.ts` + `.test.ts`

### 实施要求

1. `/speed`：
   - 删除硬编码「全部 125 套」与「26 场真题/模考」；
   - 窗口标签改成不依赖瞬时常量的文案，或从查询返回实际套数；
   - `timedTotal = 0` 时不展示真题排除数量；
   - 正常库仍能说明 last60/all 的口径。
2. 顶栏：
   - 390 下显示日期/相对时间，如 `11-13 00:35`、`昨天 19:32`、`过期 4 天`；
   - 异常状态必须有文字，不仅靠黄/红点；
   - 保持 `dataAsOf` 的 D27 语义：最后一次成功数据写入，不含 rollup；
   - `aria-label` / `title` 保留完整说明，不能靠 hover 才能理解。

### 验收

- 临时空库（`sessions=0`），`/speed` 1440/390：
  - 不再出现 `125` 或 `26 场` 这类不存在的历史计数；
  - 仍显示真实空态与采集引导。
- 当前真实库 `/speed`：口径说明仍正确，页面显示的实际计数与查询一致。
- 新鲜态 390：顶栏可见 `MM-DD HH:mm` 或等价相对日期；
- 过期态副本（时间前移 4 天）390：顶栏含“过期”或“超过 24 小时”文字；
- 两种状态都无横向溢出，读屏标签完整。
- 新鲜度格式化单测至少覆盖：`<6h`、`6–24h`、`>24h`、`null`。
- 不在生产库上执行 `UPDATE sync_runs`；空库/过期库只用临时副本。

### 预估

1.5–2h。

### Session A 收尾

完成 RF-01～RF-04 后：

- 逐卡 commit；建议 message：
  - `feat(review): surface today action across overview and plan`
  - `feat(review): expose score provenance and sample size`
  - `fix(a11y): make treemap labels readable`
  - `fix(review): derive speed counts and mobile freshness from data`
- 跑 §3 全量验收；
- 在 `docs/progress.md` 写 4 行；
- 停止，不进入第二批。

## 3. 第二批（Session B）

## RF-05 · 粗指针触控目标

- **对应审阅**：P2-2。
- **依赖**：RF-01～RF-04 已完成（页面结构已稳定）。
- **目标**：390 触屏下所有独立可交互控件达到 44×44 命中区；桌面密度不变。

### 实施范围

先做 inventory，不预设只改几处。已知至少涉及：

- `components/theme-toggle.tsx`
- `components/refresh-button.tsx`
- `components/ui/tabs.tsx`
- `components/data-table.tsx`
- `components/scenario-simulator.tsx`
- `components/blueprint-form.tsx`
- `app/(dashboard)/plan/page.tsx` 内联链接
- 其他表格行 action / 分页 / 下拉控件

可新增：

- `dashboard/scripts/check-touch-targets.ts`（Node 24 + CDP，不引依赖）
- `package.json` 增加 `"a11y:touch"` alias（仅脚本，无依赖）

### 实施要求

- 用 `@media (pointer: coarse)` 或等价方式扩大命中区，不无条件放大桌面控件。
- 输入框、分页、分段控件、主按钮、行操作都要覆盖；内联文字链接可用 `::after`/透明 padding 扩展，不要求改变字号。
- 不能用 `hidden` 或缩小可见内容来“通过测量”；不能破坏表格内部滚动和键盘焦点。
- 跳过纯装饰、禁用控件、`sr-only` skip link（键盘可用）不计入失败。

### 验收

- 新检查脚本在 390 粗指针模拟下报告 **0 个可见交互控件小于 44×44**；允许的例外只限 `sr-only` skip link 和明确 disabled 控件。
- 输出记录每个失败元素的选择器、文本、宽高，便于回归。
- `npm run screenshots` 三档全部通过，页面级 `scrollWidth === innerWidth`。
- `npm run a11y` 键盘顺序、焦点、对比度不回归。
- 390/1440 截图各至少 6 个代表页；390 不因 44px 规则出现明显断裂或横向滚动。

### 预估

2–3h，含盘点与检查脚本。

---

## RF-06 · 设置文案与根级 404

- **对应审阅**：P2-4、P2-5。
- **依赖**：无。
- **目标**：设置页不再出现“7 周/等 M5”的过期事实；未知顶层 URL 有中文、可返回的错误页。

### 实施范围

- `dashboard/apps/web/src/components/exam-date-form.tsx`
- `dashboard/apps/web/src/app/(dashboard)/settings/page.tsx`
- `dashboard/apps/web/src/app/not-found.tsx`（新增根级）
- 可复用 `(dashboard)/not-found.tsx` 的视觉/文案，但不要复制两份不一致的文案。

### 实施要求

- “不会自动移动 7 周计划” → “不会自动移动 6 周静态计划”。
- 删除“或等 M5”；改成稳定的功能边界描述，不把已完成里程碑写进用户界面。
- 根级 404 使用中文，提供返回总览/套卷的链接；不要为 `/papers`、`/wrong`、`/tutorial` 增加别名。
- 404 不要求改变 Next 的 HTTP 语义；只保证内容、语言和恢复路径。

### 验收

- `/settings` 390/1440：不存在字符串「7 周」「等 M5」；显示 6 周。
- `/papers`、`/wrong`、`/tutorial` 或任意未知顶层路径：404 内容为中文，含返回总览/套卷链接；不再出现默认 `This page could not be found.`。
- 390 无横向溢出；键盘可达两个返回链接。
- 新增一条 Web/静态检查，确认根级 404 存在且文案不含默认英文。

### 预估

1h。

---

## RF-07 · P3 收尾一致性

- **对应审阅**：P3-1、P3-2、P3-3。
- **依赖**：无。
- **目标**：消除计划页的虚假负向、重复页面标题和累计曲线的重复月份刻度。

### 实施范围

- `dashboard/apps/web/src/components/scenario-simulator.tsx` 及对应测试
- 所有带 `title: "... · 考公仪表盘"` 的页面 metadata（审阅时为 17 个文件）
- `dashboard/apps/web/src/components/charts/cumulative-chart.tsx` 及纯函数测试

### 实施要求

1. `Math.abs(delta) < 0.005` 时显示中性的 `0.00`，不进入红色/绿色分支；滑杆真实改变时仍显示正负。
2. 子页面 metadata 只保留页面级标题，依赖根 layout 的 `%s · 考公仪表盘`；不删除根模板。
3. 累计曲线先按格式化后的 `YY-MM` 去重，再生成刻度；保留首月和窗口末尾，不出现相邻重复标签。
4. 不重排整页、不改图表数据、不改 title 之外的 metadata。

### 验收

- `/plan` 初始差值显示 `0.00`，不是 `-0.00`，也不使用负向色；拖动滑杆后差值变化正常。
- `/tutorials`、`/shenlun`、`/suansuan` 等页面浏览器 title 只出现一次“考公仪表盘”。
- `/trend` 累计曲线不再出现两个相邻 `26-03`；每月标签唯一。
- `npm test` 新增/更新用例通过；`npm run screenshots` 282/282；无横向溢出。
- 390/1440 截图与 title 检查输出留档。

### 预估

1–1.5h。

## 4. 全量验收与证据

### 4.1 每张任务卡都要跑

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"
npm run typecheck
npm test
npm run build
```

以及与本卡相关的浏览器检查。禁止用“代码看起来正确”代替真实输出。

### 4.2 第一批与第二批收尾各跑一次

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"
npm run screenshots -- --base=http://127.0.0.1:3107 \
  --out=docs/evidence/review-2026-11-13/gates/screenshots
npm run a11y -- --base=http://127.0.0.1:3107 \
  --out=docs/evidence/review-2026-11-13/gates/a11y.json
```

生产性能：

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard/apps/web"
../../node_modules/.bin/next start -H 127.0.0.1 -p 3109
```

另开终端：

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"
npm run perf -- --base=http://127.0.0.1:3109 \
  --label=review-2026-11-13-after-rf-04
```

- 当前验收底线：TTFB < 400ms，LCP < 1.8s；不要求跑分比审阅时更低。
- 不要停止用户已有的 3108 进程；验证完成关闭自己启动的 3109/3110/3111。
- `perf.json` 是证据文件，可保留本次 label；不要为了“保持干净”删掉历史 label。

### 4.3 空库 / 过期态复验

只在临时目录建库，不碰 `dashboard/data/fenbi.db`：

- 空库：`DB_PATH="<TMP>/empty.db" npm run db:migrate`，用 3110 启动，检查 `/speed`、总览、套卷列表。
- 过期态：`VACUUM INTO` 复制当前库到临时文件，把 `sync_runs` 时间统一前移 4 天，用 3111 启动，检查顶栏与总览横幅。
- 任务结束后删除临时库与临时 profile；生产库、`.secrets`、cookie 不进入任何证据文件。

### 4.4 证据目录

```
dashboard/docs/evidence/review-2026-11-13/
  rf-01/
  rf-02/
  ...
  gates/
```

每个任务至少保留：

- 390 与 1440 截图；
- 相关 JSON / 命令输出；
- 空态/过期态（RF-04 必需）；
- 失败/修复前后对比。

### 4.5 完成定义

一张任务卡算完成，必须同时满足：

- 代码已落盘，`npm run build` 通过，无新增 `any`；
- 有可复现命令和真实输出，证据已归档；
- 相关纯函数/静态 UI 断言已加入现有测试或 `scripts/checks/web.ts`（**只增不减**）；
- `docs/progress.md` 已追加一行；
- 没有把 `/papers`、`/wrong`、`/tutorial` 误做成别名；
- 没有改口径、没有改既有 `verify.ts` 断言、没有新依赖；
- 工作树没有把 `tsconfig.json` 等无关既有改动混进 commit。

## 5. 停止条件

出现以下任一情况，停止当前卡并回报，不猜接口、不扩大范围：

- 需要新增数据库 schema、采集字段或修改指标公式；
- 需要修改既有 verify 基线才能“通过”；
- 需要引入依赖或外部服务；
- 发现当前数据与审阅基线相差巨大，导致验收数字无法复算；
- 需要重设计页面的整体结构，而不是任务书描述的局部修复；
- 需要在 3108 生产进程上执行写操作。

> 本任务书只定义修复范围与验收，不替代实施前的两段式方案确认。
