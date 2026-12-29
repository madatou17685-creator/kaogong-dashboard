# 申论工坊（`/shenlun`）归零深度审阅与升级优化方案

> **审阅日期**：2026-12-29 · **锁定基线 Commit**：`b169cbb579fcccbbf7d9409b8e27ffc9d5932992`（工作区干净）  
> **审阅纪律**：零历史信息（未读取 `git log`、任何历史审阅/审计报告及 `docs/backlog.md`）、全程只读不改业务代码与真实数据库。  
> **证据来源标注**：全文严格区分 **`[亲身体验]`**（第一阶段未看源码前的隔离沙盒浏览器实测）、**`[代码/数据扫描]`**（第二阶段现役源码、题库、构建产物与自动化门禁核验）、**`[体验+源码双确认]`**（先踩坑再定位代码根因）。

---

## 0. 审计范围、沙盒隔离与零污染复核

### 0.1 测试隔离与覆盖范围
- **隔离运行环境**：生产构建产物（`BUILD_ID` 新于全部源码）运行于独立端口 `http://127.0.0.1:3199`，隔离环境变量：
  - `KG_LEARNING_DB_PATH` → 临时空白学习库（`<scratch>/blind-learning.db`）
  - `DB_PATH` → `dashboard/data/fenbi.db` 只读副本（`<scratch>/fenbi-copy.db`）
  - `KG_ALLOWED_HOSTS="127.0.0.1:3199,localhost:3199"`
- **第一阶段盲测实操覆盖**（原始日志已做 SHA-256 封存后才进入第二阶段读源码）：
  - 首页 `/shenlun`（空白初始态 + 进度更新态 + 筛选标签）
  - 题型课 `/shenlun/learn/[slug]` 跨全部 6 篇分层抽样 6 讲（`sl-01` / `sl-03` / `sl-05` / `sl-06` / `sl-09` / `sl-12`），完整走读 3 阶段并实测答错/跑题/立刻重做过关门禁
  - 真题考场 `/shenlun/practice` 与 `/shenlun/q/[paperId]/[questionId]`：覆盖 **4 大题型**（`guangdong-shishi-2026/q1` 归纳概括、`q2` 提出对策、`guangdong-xianzhen-2025/q2` & `jiangsu-a-2018/q3` 公文、`guangdong-shishi-2026/q3` 1139 字大作文）故意犯错、25 格作答、纸笔模式、打印、实时体检、10 秒快评、二稿 Diff、外部 AI JSON/残缺/纯文本回填、1050+ 字长文编辑延迟与刷新恢复
  - 整卷限时模考（`jiangsu-a-2025` Q1→Q2→Q3→Q4→Q1 切换与交卷）、10 分钟大作文立意、精修复盘 `/shenlun/review`（错因处方与 `stage=revise` 复训跳转）、素材与速查 `/shenlun/arsenal`（5 档公文格纸、搜索、自建素材、FSRS 闪卡四档评分与刷新持久化）
  - 6 条路由 × 3 视口（`1440×900` / `768×1024` / `390×844`）× 2 主题（Light / Midnight Dark）共 36 组视觉与溢出检查 + 键盘 `Tab` 焦点环 + `@media print` 媒体检查
- **第二阶段源码与门禁扫描覆盖**：全部现役申论前端（31,657 行）、后端/题库包（68,889 行）、61 道真题 JSON、44 份方法模型、17 篇大作文拆题、15 讲课程配置、176 张素材卡、`route-bundle-stats.json`、`npm run lint`、`npm run typecheck`、`npm run verify -- --only=UI,SL2`、267 条申论单元测试及 6 条申论路由有数据态 `a11y:touch`。

### 0.2 零污染复核结果
| 检查项 | 结果 | 说明 |
|---|---|---|
| `dashboard/data/learning.db` / `-shm` / `-wal` SHA-256 | **3/3 OK** | 与启动前基线 100% 一致，零写入 |
| `dashboard/data/fenbi.db` / `-shm` / `-wal` SHA-256 | 外部变更 | 基线时间 20:48 → 21:18（恰好 30 分钟），为本机后台采集守护周期同步；本次 `3199` 沙盒全程指向独立副本 `fenbi-copy.db` 且 Web 仅以 `readonly: true` 打开 |
| 阶段一封存日志 SHA-256 | **OK** | 进入第二阶段后未回改任何字节 |
| `git status --short` | **空（干净）** | 零代码改动（仅新增本审阅报告） |
| 隔离端口 `127.0.0.1:3199` | **已关闭** | 端口已释放 |

---

## 1. 现状总评与 6 维度打分

**总评：`7.55 / 10`（教研底座扎实、视觉克制耐看、闭环设计领先；但关键考场状态机、智能体检深度、暗色/移动端无障碍边界与前端工程体积存在明确短板）**

当前申论工坊已经远超“静态题库 + 刷题页”的初级形态：它具备完整的 6 篇 15 讲范例驱动路线、无剧透三阶段分层、25 格物理占格引擎、44 份句级方法透视模型、诚实多源共识标示、零 API 成本外部 AI 结构化回填、二稿逐字 Diff 与 FSRS-6 间隔重复。全流程 36 组视口/主题走读 **0 控制台报错、0 HTTP 4xx/5xx、`lint`/`typecheck`/267 条申论单测全绿**。

但以高频真实备考考生的视角高强度使用后，仍暴露出 **3 个 P0 级硬伤**（整卷模考切回已存题时编辑器变空引发“丢稿恐慌”、大作文跑题 0 关键词仍通过课节过关与总评绿灯、暗色模式过关按钮对比度 1.76:1 + 有数据态移动端 22 处触控目标失败）以及若干制约“提分效率”和“长期可维护性”的 P1/P2 问题。

| 评估维度 | 得分 | 核心现状摘要 |
|---|---|---|
| **1. 教研与内容质量** | **8.1 / 10** | 55/61 唯一真题实现讲内与跨讲 0 剧透重叠 `[代码/数据扫描]`；293/293 内容采分点 100% 带材料依据 `[代码/数据扫描]`；但大作文过关门禁失守 `[体验+源码双确认]`、小题带练存在看答案后当场抄过关漏洞 `[体验+源码双确认]`、24/44 小题首版参考稿物理占格超红线 `[体验+源码双确认]`、111/176 素材卡翻面正反重复 `[体验+源码双确认]`。 |
| **2. 智能体检与复盘提分深度** | **7.4 / 10** | 1:2 问题/对策配比（准确检出 69%:31%）、公文双向错档、外部 AI JSON 回填非常实用 `[亲身体验]`；但大作文 0/3 关键词仍出绿色总评 `[体验+源码双确认]`；漏检空帽串台、大段照抄原文、常见对策套话/越权变体与公文第三人称主体抽离 `[体验+源码双确认]`。 |
| **3. 考场与日常刷题交互心流** | **7.2 / 10** | 1050+ 字长文打字流畅（4.5–5.9 ms/字）、刷新零丢稿、划线摘引与要点篮好用 `[亲身体验]`；但整卷模考切回已存题编辑框变空 `[体验+源码双确认]`、交卷无二次确认、纸笔模式隐藏打印格纸 `[体验+源码双确认]`、大作文桌面右栏开提纲即把写作框挤出首屏 `[亲身体验]`、真题目录缺搜索与年份筛选 `[体验+源码双确认]`。 |
| **4. 视觉质感、多端适配与无障碍** | **7.6 / 10** | 严守 `DESIGN.md` Risograph 纸墨规范（0 处禁用 token 违规）`[代码/数据扫描]`、桌面/平板/手机主路径 0 横向溢出、Midnight Dark 配色与高亮极舒适、键盘焦点环完整 `[亲身体验]`；但暗色过关主按钮对比度 1.76:1 `[代码/数据扫描]`、有数据态 `/review` 与 `/arsenal` 触控目标 22 处失败且 `/arsenal` 出现 720px 缩放异常 `[代码/数据扫描]`、全站缺 `@media print` 兜底 `[体验+源码双确认]`。 |
| **5. 工程健康与数据边界** | **7.0 / 10** | SQLite 事务、只读隔离、同源校验与 267 条单测基础稳健 `[代码/数据扫描]`；但 `/shenlun/arsenal` 首屏 JS 达 752 KB 超预算且一次渲染 176 卡/487 控件、`UI-05` 漏守 4 条申论路由、`learn/[slug]` RSC 重复序列化双份材料、7 个客户端组件超 1,100 行、旧版 `shenlun-method` 残留 58/73（79.5%）死积木 `[代码/数据扫描]`。 |
| **6. 体验跃迁潜力** | **8.0 / 10** | 底座数据资产（447 条原文依据 + 44 套句级透视 + 176 张素材卡 + 25 格引擎）极丰厚，只要补齐禅定考场视图、写中实时压字建议、靶向二稿三联对照与语境化 FSRS，体验能拉开明显代差。 |

---

## 2. 问题清单（按 P0 / P1 / P2 排序）

### P0 · 必须优先止血（3 项）

#### P0-1：整卷模考切题回「已存」题时，编辑框变空且丢失模考 URL 参数 `[体验+源码双确认]`
- **精确位置**：
  - [split-workspace.tsx](file:///Users/faust/Documents/考公必胜！/dashboard/apps/web/src/components/shenlun/workspace/split-workspace.tsx#L354-L361)（`answerText` 初始态仅读 `ws.draft` 或 `initialStage === "revise"`）
  - [split-workspace.tsx](file:///Users/faust/Documents/考公必胜！/dashboard/apps/web/src/components/shenlun/workspace/split-workspace.tsx#L1149-L1190)（答题卡切题 `<Link>` 未保留 `?mode=exam&session=...`）
  - [page.tsx](file:///Users/faust/Documents/考公必胜！/dashboard/apps/web/src/app/(dashboard)/shenlun/q/[paperId]/[questionId]/page.tsx#L161-L174)（`<SplitWorkspace>` 缺少显式 `key={question.questionKey}`）
- **体验影响**：考生在 150/180 分钟整卷模考中先写完并点「保存本题答卷」提交 Q1（`submitShenlunAttempt` 清空 `draft` 行并写入 `attempts`），切去 Q2→Q3→Q4 后再点回 Q1 检查修改时，看到顶部答题卡明明写着 `Q1 · 已存`，编辑框却一片空白（`0 字`），造成极强“答卷被清空”的考场恐慌；若考生误操作再点保存还可能覆盖或写入重复空/残稿。
- **改法**：
  1. 在 `SplitWorkspace` 初始化 `answerText`、`inputMedium`、`scaffold` 时，若 `inExamMode && !ws.draft`，优先回填当前 `activePaperSession.id` 对应的最新一次已存答卷（`ws.attempts.find(a => a.paperSessionId === ws.activePaperSession.id)`）；并记录当前编辑对应 `sessionAttemptId`，考场内二次修改保存时更新或替换该场答卷（避免同场重复多条记录）。
  2. 给 `<SplitWorkspace key={question.questionKey} ... />` 补齐显式 `key`；答题卡与「上一题/下一题」链接在 `inExamMode` 下统一透传 `mode=exam&session=<id>`。
- **验收标准**：整卷模考中 Q1 写 80 字保存 → 切 Q2/Q3/Q4 → 点回 Q1，URL 仍含 `mode=exam&session=...`，编辑框 100% 原样回显 Q1 的 80 字；修改后二次保存，最终交卷成绩单每题仅计 1 份最新答卷且字数无损。

#### P0-2：大作文过关门禁完全漏检跑题 + 整篇 0 关键词跑题作文仍给绿色总评 `[体验+源码双确认]`
- **精确位置**：
  - [shenlun-guided-pass.ts](file:///Users/faust/Documents/考公必胜！/dashboard/apps/web/src/lib/shenlun-guided-pass.ts#L110-L137)（`meetsPointCoverage` 仅在 `input.kind === "small"` 时执行，大作文直接硬编码 `true`）
  - [shenlun-yuandong-engine.ts](file:///Users/faust/Documents/考公必胜！/dashboard/apps/web/src/lib/shenlun-yuandong-engine.ts#L182-L209) & [L366-L380](file:///Users/faust/Documents/考公必胜！/dashboard/apps/web/src/lib/shenlun-yuandong-engine.ts#L366-L380)（标题漏核心词仅标 `warn`，从未对“全文四维关键词全灭”生成 `danger` 硬伤）
- **体验影响**：
  - 在第 12 讲带练写 143 字完全无关的农村垃圾分类文（核心词「生产性服务业」「新质生产力」0 命中），尽管页面弹出红框警告，勾选 3/5 自查框后「确认自查无误 · 标记本讲过关」依然解锁并允许标记 `已过关`。
  - 在真题考场 `guangdong-shishi-2026/q3` 写 1,139 字彻底跑题且超 225 格、含 2 处套壳的作文，四维矩阵全红 `标题✗ 开头✗ 主体×0 结尾✗`，总评横幅却仍给出绿色文案「形式框架基本齐备（建议先处理黄色提醒…）」，严重误导考生。
- **改法**：
  1. 在 `analyzeEssayDraftYuanDong` 中增加 `id: "topic-drift"` 校验：当 `uniqueKws.length > 0` 且全文（标题+开头+主体+结尾）核心词命中率为 0，或双/多主题完全丢失其中一端时，一律输出 `level: "danger"`，使 `estimatedTierHint` 明确降级为红色硬伤警告（「疑似严重跑题/漏双主题一端，存在落入三/四类文风险」）；超大作文物理格上限超过 +100 格亦升级为 `danger`。
  2. 扩展 `evaluateGuidedPassGate`：当 `input.kind === "essay"` 且 `inputMedium === "keyboard"` 且存在 `keywords` 时，要求全文至少命中题干核心词（含同义词根覆盖），否则 `meetsPointCoverage = false` 并阻止点亮「已过关」。
- **验收标准**：`shenlun-guided-pass.test.ts` 与 `shenlun-yuandong-engine.test.ts` 新增单测覆盖 0 关键词跑题大作文（单主题/双主题漏一端），断言 `dangerCount >= 1`、总评不再出现「基本齐备」、第 12–15 讲带练 `canPass === false`。

#### P0-3：暗色模式主过关按钮对比度仅 1.76:1（WCAG 严重不达标）+ 有数据态移动端触控门禁 22 处失败及 `/arsenal` 720px 缩放异常 `[代码/数据扫描]`
- **精确位置**：
  - [shenlun-guided-walkthrough.tsx](file:///Users/faust/Documents/考公必胜！/dashboard/apps/web/src/components/shenlun/learn/shenlun-guided-walkthrough.tsx#L2127)（`bg-positive ... text-white`；Midnight Dark 下 `--positive` 为 `#78dcc2` 浅薄荷绿，白字对比度仅 1.76:1）
  - [review-center-view.tsx](file:///Users/faust/Documents/考公必胜！/dashboard/apps/web/src/components/shenlun/review-center-view.tsx#L340-L355) 及列表项操作链接（`10 秒快评对照`、`红笔二稿`、`继续完成草稿`、`复训第 X 讲`、`去规范词主动默写` 均缺少 `tap-control` / `min-h-11`，实测高度仅 `15.9px–31.9px`，`a11y:touch` 报 **21/43 失败**）
  - [shenlun-arsenal-view.tsx](file:///Users/faust/Documents/考公必胜！/dashboard/apps/web/src/components/shenlun/arsenal/shenlun-arsenal-view.tsx#L1173)（个人漏点卡「回原题」`47×15.9px` 失败）及 [L1357](file:///Users/faust/Documents/考公必胜！/dashboard/apps/web/src/components/shenlun/arsenal/shenlun-arsenal-view.tsx#L1357)（卡片 `<article>` 与 flex 尾部缺 `min-w-0`，在粗指针 390×844 下引发 `scrollWidth=720 / innerWidth=720` 整页缩放）
- **体验影响**：暗色模式下考生几乎看不清「确认自查无误 · 标记本讲过关」按钮文字；手机端在有真实做题记录后进入 `/shenlun/review` 与 `/shenlun/arsenal` 频繁误触且 `/arsenal` 被迫缩小全页字号。
- **改法**：
  1. 将 `bg-positive text-white` 统一替换为符合 `DESIGN.md` 专色规范的 `bg-riso-mint text-riso-ink`（浅/暗双主题对比度均 > 9:1）。
  2. 为 `/shenlun/review` 错因处方链接、待快评/红笔二稿 CTA 及 `/shenlun/arsenal`「回原题」补齐 `.tap-control`（粗指针下 `min-h-[44px]`）或 `.tap-expand`。
  3. 给 `/shenlun/arsenal` 卡片 `<article>` 及内部 flex 行统一补 `min-w-0 overflow-hidden`，消除 390px 移动端 viewport 自动放大至 720px 问题。
- **验收标准**：使用**预填有作答/错因/星标记录的沙盒库**运行 `a11y:touch` 覆盖全部 6 条 `/shenlun*` 路由，断言 `failures === 0` 且 `scrollWidth === 390 && innerWidth === 390`；暗色模式截图核查过关按钮文字清晰度（对比度 ≥ 4.5:1）。

---

### P1 · 显著影响提分效率、交互心流与工程边界（10 项）

#### P1-1：`打印格纸` 在「纸笔手写」模式下消失 + 弹窗拦截静默失败 + 缺 `@media print` 兜底 `[体验+源码双确认]`
- **精确位置**：[writing-editor.tsx](file:///Users/faust/Documents/考公必胜！/dashboard/apps/web/src/components/shenlun/workspace/writing-editor.tsx#L222-L280), [L309-L350](file:///Users/faust/Documents/考公必胜！/dashboard/apps/web/src/components/shenlun/workspace/writing-editor.tsx#L309-L350)；[globals.css](file:///Users/faust/Documents/考公必胜！/dashboard/apps/web/src/app/globals.css)
- **体验影响**：切到「纸笔手写」模式（考生最需要打印空白 25 格答题纸的场景）时，`打印格纸` 按钮反而藏没了；打印通过 `window.open` 弹出，若浏览器拦截弹窗则静默无任何提示；打印出的格纸未写明试卷/题号与红线格位置（连打 3 题纸张易混淆）；用户直接按 `Cmd+P` 打印页面时因无 `@media print` 规则会连带侧栏与暗色底一起打出。
- **改法**：将 `打印格纸` 按钮提升至「电脑/纸笔」媒介切换条外部（纸笔模式下默认提供「打印空白格纸」）；打印模板补齐试卷题号抬头、`limit` 格红色虚线标示及超格底色；若 `window.open` 返回 `null` 则改用隐藏 `<iframe>` 打印或给出明确 toast 提示；并在 `globals.css` 增补基础 `@media print`（强制浅色纸底、隐藏侧栏与交互按钮）。
- **验收标准**：在「纸笔手写」和「电脑作答」两种模式下均可见并可成功打印带题号与红线的 A4 25 格纸；`Cmd+P` 预览无侧栏残留、无深色背景浪费碳粉。

#### P1-2：整卷模考「交卷并解锁全部复盘」无二次确认 + 缺少暂停/恢复机制 `[体验+源码双确认]`
- **精确位置**：[split-workspace.tsx](file:///Users/faust/Documents/考公必胜！/dashboard/apps/web/src/components/shenlun/workspace/split-workspace.tsx#L1079-L1086) & [L224-L327](file:///Users/faust/Documents/考公必胜！/dashboard/apps/web/src/components/shenlun/workspace/split-workspace.tsx#L224-L327)
- **体验影响**：150/180 分钟整卷模考中，「放弃模考」做了二次确认，但危害同样不可逆的「交卷并解锁全部复盘」却一点即交卷并永久揭晓全卷答案，极易误触；此外在家自测 2.5 小时难免被临时打断，目前无法暂停计时（若增加暂停，可标记“中途暂停过”以保持真实模拟诚实度）。
- **改法**：点击「交卷并解锁全部复盘」弹出确认卡，明确列出「已存题数 / 未存题数（如：Q1 已存、Q2 草稿将自动提交、Q3 未写）」，确认后再终结会话；可选增加「临时暂停」遮罩（暂停时隐藏题干与材料防白嫖思考时间，并在成绩单标注暂停次数与累计时长）。
- **验收标准**：点击交卷先弹清单确认，点取消继续模考、点确认正常出成绩单；暂停期间遮罩覆盖材料与编辑器，恢复后倒计时精确接续。

#### P1-3：小题带练存在「先交垃圾稿看答案 → 当场照抄立即过关」门禁漏洞 `[体验+源码双确认]`
- **精确位置**：[shenlun-guided-walkthrough.tsx](file:///Users/faust/Documents/考公必胜！/dashboard/apps/web/src/components/shenlun/learn/shenlun-guided-walkthrough.tsx#L793-L815)
- **体验影响**：实测在第 01 讲带练先交 105 字乱写文本，系统立即展开了全部 3 版参考答案与采分点，随后当场改写/抄袭参考答案并勾 3 项自查即可立刻标为 `已过关`，违背「首答未过不得靠当场看答案重做伪造过关」原则。
- **改法**：提交瞬间若 `passGate` 未达标（如 `meetsPointCoverage === false` 或 `notRepetitiveSpam === false`），先仅提示“未命中核心要点/疑似水字，请先回看左侧材料独立补写”，**不解锁参考答案**；若用户主动选择「放弃本次盲测，直接看示范复盘」，则记录 `firstAttemptFailed = true`，本讲状态仅推进至 `methods_read`（标为「对照学习完成 · 建议 24h 后或做 1 道同型实战题再过关」），不直接发放虚假 `已过关`。
- **验收标准**：提交跑题/垃圾稿时参考答案保持折叠锁定；查看答案后改稿不再直接触发 `mastered`（或要求完成 Tab 3 任意 1 道独立真题方能补过关）。

#### P1-4：写中实时体检规则盲区（空帽、照抄原文、对策套话/越权缺口、公文第三人称抽离）与套壳正则 3 处重复 `[体验+源码双确认]`
- **精确位置**：
  - [shenlun-small-checks.ts](file:///Users/faust/Documents/考公必胜！/dashboard/apps/web/src/lib/shenlun-small-checks.ts#L206-L241), [L1166-L1173](file:///Users/faust/Documents/考公必胜！/dashboard/apps/web/src/lib/shenlun-small-checks.ts#L1166-L1173)
  - [shenlun-yuandong-engine.ts](file:///Users/faust/Documents/考公必胜！/dashboard/apps/web/src/lib/shenlun-yuandong-engine.ts#L352-L360)
  - [essay-outline-trainer.tsx](file:///Users/faust/Documents/考公必胜！/dashboard/apps/web/src/components/shenlun/essay-outline-trainer.tsx#L40-L41)
- **体验影响**：
  - 归纳概括写空泛总括小帽（`一、加强建设。二、推进发展。`）及大段整句照抄材料原文，实时体检完全沉默。
  - 提出对策题漏检常见空话变体（`完善制度体系`、`建立健全长效机制`）及高频越权动作（`免除企业增值税`、`直接撤职处分`、`没收财产`）。
  - 公文题仅抓「记者了解到」，漏检非第一人称主体抽离（如受委派以部门身份发言却写「该局应当…」「广大群众对此表示满意」）。
  - 大作文套壳正则在 3 个文件中各自复制了一份，后续维护必漂移。
- **改法**：
  1. 抽取单一事实源 `shenlun-cliche-rules.ts` 统一大作文套壳、对策空话（改用词干/模式正则覆盖 `完善.{0,4}制度/体系`、`建立健全.{0,4}机制` 等）与越权规则（增补税收减免越权、跨级任免撤职、基层司法/没收越权）。
  2. 为 `runShenlunSmallChecks` 传入当前题关联的 `materialCorpus`（可选），新增**原文连续照抄度预警**（连续 ≥ 28 字与材料完全重合且照抄占比 > 45% 时提示压缩提炼）与**空洞小帽识别**（检测 `一、加强建设/推进发展/优化管理/制度方面` 等无实质对象的 2–6 字空帽）。
  3. 公文口吻校验新增**身份视角抽离提示**（题干含「假如你是某单位/工作人员」但正文高频出现「该单位/该部门/政府应当」且 0 处第一人称「我/本」时给出温和提示）。
- **验收标准**：扩充 `shenlun-small-checks.test.ts` 与 `shenlun-yuandong-engine.test.ts` 覆盖上述全部故意犯错用例，检出率 100% 且正常高分范文 0 误报；套壳规则全仓仅存 1 份事实源。

#### P1-5：大作文考场在 `1440×900` 空间挤压 + 段落配重卡错乱折行 `[体验+源码双确认]`
- **精确位置**：
  - [split-workspace.tsx](file:///Users/faust/Documents/考公必胜！/dashboard/apps/web/src/components/shenlun/workspace/split-workspace.tsx)（进入 `/shenlun/q/...` 时全局左侧栏仍默认展开 ~220px）
  - [yuandong-essay-panel.tsx](file:///Users/faust/Documents/考公必胜！/dashboard/apps/web/src/components/shenlun/workspace/yuandong-essay-panel.tsx#L419-L424), [L644](file:///Users/faust/Documents/考公必胜！/dashboard/apps/web/src/components/shenlun/workspace/yuandong-essay-panel.tsx#L644)
  - [diagnosis-panel.tsx](file:///Users/faust/Documents/考公必胜！/dashboard/apps/web/src/components/shenlun/workspace/diagnosis-panel.tsx#L535-L553)
- **体验影响**：`1440×900` 桌面端进入大作文考场后，左导航栏占去 ~220px，右栏仅剩 ~580px；一旦点开「提纲脚手架」，整个写作文本框被完全挤到首屏以下；`分论点骨架` 4 列网格（`110px + 110px + 1fr + 150px`）把最核心的「分论点完整段首句」挤成 ~120px 窄框；段落配重卡用 `lg:grid-cols-5` 塞在半屏内，渲染出错乱折行 `分论点段 253 1 字`。
- **改法**：
  1. 进入 `/shenlun/q/[paperId]/[questionId]` 时默认折叠全局导航侧栏（仅保留左上角汉堡/展开键，类似沉浸阅读模式），立即为双栏释放 +220px 黄金宽度。
  2. 将 `分论点骨架` 改为双行/自适应结构（上行整宽输入「分论点完整段首句」，下行紧凑横向排布「抓手词 + 价值词 + 哲理机理」），并支持将「提纲脚手架」切换为浮层/侧抽屉或一键折叠，保证写作框常驻可视区。
  3. 将 `yuandong-essay-panel.tsx` 与 `diagnosis-panel.tsx` 的段落配重网格改为 `@container` 响应或 `grid-cols-2 sm:grid-cols-3` + `whitespace-nowrap`，彻底消灭 `分论点段 253 1 字`。
- **验收标准**：`1440×900` 打开大作文页面及提纲时，写作框顶部保持可见，分论点输入框宽度 ≥ 360px，5 张段落配重卡单行清晰无文字交叉折行。

#### P1-6：`/shenlun/arsenal` 首屏 JS 达 752 KB 超预算、一次挂载 176 卡（487 控件），且 `UI-05` 漏守 4 条申论路由 `[代码/数据扫描]`
- **精确位置**：
  - [shenlun-arsenal-view.tsx](file:///Users/faust/Documents/考公必胜！/dashboard/apps/web/src/components/shenlun/arsenal/shenlun-arsenal-view.tsx#L24-L28), [L1230-L1375](file:///Users/faust/Documents/考公必胜！/dashboard/apps/web/src/components/shenlun/arsenal/shenlun-arsenal-view.tsx#L1230-L1375)
  - [ui.ts](file:///Users/faust/Documents/考公必胜！/dashboard/scripts/checks/ui.ts#L137-L147)
- **体验影响**：`/shenlun/arsenal` 直接在客户端静态打包全部 176 张卡片与 5 档公文格纸图鉴，首屏未压缩 JS 达 **752 KB**（高于考场/看板 750 KB 预算线），且无分页/懒加载一次性渲染 176 张卡 / 487 个交互控件，低端设备或移动端滚动、筛选掉帧；同时 `/shenlun`（707 KB）、`/shenlun/review`（715 KB）、`/shenlun/practice`（654 KB）、`/shenlun/arsenal`（752 KB）全未纳入 `UI-05` 门禁。
- **改法**：
  1. `GongwenGridSpecimenCard` 改为 `next/dynamic({ ssr: false })` 按需加载（仅切到「公文 5 档格纸」模式拉取）。
  2. 176 张静态卡片改为由 Server Component 传入（或按分类分段加载 / 默认首屏渲染 24 张 +「加载更多」/虚拟列表），将首屏 DOM 控件数从 487 降到 < 90。
  3. 将 4 条申论主路由全部纳入 `UI-05` 门禁（统一 ≤ 750 KB，`/shenlun/learn/[slug]` 保持 ≤ 900 KB）。
- **验收标准**：`/shenlun/arsenal` 首屏 JS 降至 ≤ 650 KB，首屏可见 DOM 控件 < 100；`npm run verify -- --only=UI` 覆盖全部 6 条 `/shenlun*` 路由并全绿。

#### P1-7：`10 分钟大作文立意` 题干下直接剧透主题型与推荐文体，且空稿可直接解锁参考立意 `[体验+源码双确认]`
- **精确位置**：[essay-outline-trainer.tsx](file:///Users/faust/Documents/考公必胜！/dashboard/apps/web/src/components/shenlun/essay-outline-trainer.tsx#L412-L415) 及底部「核对参考立意」按钮逻辑
- **体验影响**：与考场工作台严格执行 `hidePreSubmitHints` 不同，「10 分钟大作文立意」刚一进题就在题干正下方直接印出 `参考主题型：双主题 AB · 推荐文体：议论文`，提前把审题最核心的“判主题类型 + 选文体”泄密了；同时用户一个字不写就能点「核对参考立意与多角度方案」偷看答案。
- **改法**：将 `参考主题型` 与 `推荐文体` 移至揭晓后的对照反馈区（作答前改为让考生自己点选「我判主题型 / 我选文体」）；「核对参考立意」按钮默认要求至少填写标题/总论点（或主动点击次级文字链「跳过自拟，直接看参考思路」并标记为“纯浏览未盲练”）。
- **验收标准**：未作答前页面 DOM 不出现 `activeEssay.themeType` / `activeEssay.genre` 剧透字样；独立填写或主动选择跳过后方显示参考多角度方案。

#### P1-8：`24 / 44`（54.5%）小题首版参考答案在 25 格物理布局下超字数红线 `[体验+源码双确认]`
- **精确位置**：`dashboard/content/shenlun/bank/questions/**`（24 道小题，典型如 `guangdong-xianzhen-2026/q2` 限 300 字但 Ref[0] 占 417 格、`guangdong-shishi-2026/q1` 限 200 字但 Ref[0] 占 239 格、`jiangsu-a-2024/q3` 限 350 字左右但 Ref[0] 占 443 格）
- **体验影响**：工坊反复向考生灌输“25 格物理占格绝不能超红线”，结果一半以上小题打开「粉笔参考」自己都超格（`DiagnosisReferenceViewer` 虽然诚实弹出了“原卷参考稿提醒：实测超格”，但很多题目缺乏一版真正贴合 25 格红线的“考场压字示范版”），导致考生在「该分段还是连写」「为什么 188 字会占 239 格」上产生困惑。
- **改法**：
  1. 在 `WritingEditor` 占格超限时增加**一行智能归因提示**（区分“净字数本身超了” vs “净字 182 ≤ 200，但因 5 次换行+缩进额外吃掉 59 个空尾格”，并提供「合并为紧凑段/去掉多余空行」一键预览建议）。
  2. 为高超格的 24 道小题（优先覆盖 15 讲带练与示范例题涉及的题目）补充或精修一版严格 ≤ 物理格上限的「考场控格示范稿」，并在 `DiagnosisReferenceViewer` 默认高亮“已控格”徽章。
- **验收标准**：超格提示能准确区分净字超限与换行吃格；15 讲涉及的所有小题示范与带练均至少有 1 份实测物理占格 ≤ 红线的参考版本。

#### P1-9：`111 / 176`（63%）素材武器卡翻面后「核心答案」与「考场直接落地示范」高度重复 `[体验+源码双确认]`
- **精确位置**：[shenlun-arsenal-view.tsx](file:///Users/faust/Documents/考公必胜！/dashboard/apps/web/src/components/shenlun/arsenal/shenlun-arsenal-view.tsx#L897-L908)；`packages/tutorial/src/shenlun-arsenal/*`（80/80 规范词卡 + 31/68 案例金句卡）
- **体验影响**：FSRS 默写翻面后，上下两张卡片展示几乎一字不差的同一句话（仅差末尾的 `（适用：…）`），白白浪费屏幕高度，既没有给出「在真题完整采分句中的用法语境」，又降低高频刷卡的爽感。
- **改法**：
  1. 渲染层先做智能去重：当 `flashcardBack` 去掉适用范围后与 `insertText` 相似度 > 85% 时，合并为一张干净卡片（主表达 + 适用场景标签 + 一键复制按钮），不再堆叠两遍。
  2. 内容层分批为高频 56 组规范词补一条「真题短句嵌入示范」（展示规范词前置领起 + 紧凑动作的真实考场 1 句话），让“核心规范词”与“考场嵌入例句”真正拉开层次。
- **验收标准**：176 张卡片翻面后 0 处重复渲染完全相同的句子；高频 56 组规范词卡均展示差异化的「核心规范词 + 适用场景 / 考场句示范」。

#### P1-10：`/shenlun/learn/[slug]` RSC 双份序列化全套材料 + `arsenal_srs` 整包覆盖写风险 + API 边界校验缺口 `[代码/数据扫描]`
- **精确位置**：
  - [learn/[slug]/page.tsx](file:///Users/faust/Documents/考公必胜！/dashboard/apps/web/src/app/(dashboard)/shenlun/learn/[slug]/page.tsx#L221-L244)（同时向客户端传入 `guidedData` 和 `guidedUnifiedQuestion`，把整卷给定资料、参考答案与方法模型原样序列化两遍）
  - [shenlun-arsenal-view.tsx](file:///Users/faust/Documents/考公必胜！/dashboard/apps/web/src/components/shenlun/arsenal/shenlun-arsenal-view.tsx#L428)（每次评分都 `savePref("arsenal_srs", fullMap)` 整包覆盖写）
  - [actions.ts](file:///Users/faust/Documents/考公必胜！/dashboard/apps/web/src/app/api/shenlun/actions.ts#L90-L92), [L370](file:///Users/faust/Documents/考公必胜！/dashboard/apps/web/src/app/api/shenlun/actions.ts#L370), [L402](file:///Users/faust/Documents/考公必胜！/dashboard/apps/web/src/app/api/shenlun/actions.ts#L402)（`scaffoldJson` 未校验合法 JSON、`endOffset < startOffset` 未拦、`durationLimitSec` 无上限校验）
- **体验影响**：单讲课程页 HTML/RSC 载荷虚高 ~30–50%；多标签页同时背闪卡或连续快速按键评分可能出现旧响应覆盖新进度；异常请求体可直接写入非法 JSON 字符串到 `scaffold_json`。
- **改法**：
  1. `GuidedExternalAiLoop` 直接复用 `guidedData` 拼装 Prompt，或仅在点击「外部 AI 精批」时按需请求 `/api/shenlun?mode=small-item|essay-item`，彻底删除 `guidedUnifiedQuestion` 重复 prop。
  2. 在 `/api/shenlun` 新增原子单卡更新 action（如 `upsertArsenalSrsCard` / `upsertEssayOutline`），在 SQLite 事务内读-合并-写单条 key，消除整包并发覆盖。
  3. 补严 `actions.ts` 校验：`scaffoldJson` 走 `isValidJsonString`、`0 <= startOffset <= endOffset`、`durationLimitSec` 限定 `[600, 18000]`。
- **验收标准**：`/shenlun/learn/[slug]` RSC payload 显著下降且 AI 精批正常；新增 API 集成单测覆盖非法 `scaffoldJson`、逆序 offset、超限时长返回 400 及单卡并发合并无丢失。

---

### P2 · 细节打磨、架构瘦身与门禁补盲（10 项）

| 编号 | 问题与精确位置 | 体验/工程影响 | 改法与验收标准 |
|---|---|---|---|
| **P2-1** | **4 处文案/角标瑕疵** `[体验+源码双确认]`：`shenlun-home-view.tsx:732`（`已收藏课节 (0)` 显示「已全部清零，干得漂亮！」）、`shenlun-guided-walkthrough.tsx:2039`（写「3 项全绿」实为 4 项）、`shenlun-worked-theater.tsx:394`（`min===max` 渲染 `建议 4–4 句`，涉及 3 份模型）、`shenlun-arsenal-view.tsx:647,761`（灰框漏提 `8 组段落极限压字` 且闪卡模式分类仍显示 `全部 (176)`） | 细节失真，让细心考生觉得产品粗糙 | 按 `viewMode` 区分空态文案；改为「4 项全绿即可标记过关」；`min===max` 渲染为 `建议 4 句`；闪卡模式对齐高 ROI 计数并补全 8 组压字说明。验收：4 处逐一回归无误。 |
| **P2-2** | **`/shenlun/practice` 缺搜索/年份筛选/题型题量，且 `激活考情：云南`/国考与仅含江浙粤 3 省题库缺少解释衔接** `[体验+源码双确认]`（`practice-directory.tsx:480-520`, `shenlun/page.tsx:89-99`） | 61 题靠肉眼翻找特定主题或年份吃力；云南/国考考生看到顶部 `激活考情：云南` 进考场却 0 云南卷会疑惑 | 新增轻量关键词搜索框 + 年份筛选胶囊 + 题型胶囊显示当前筛选下实时题量；当全局考情非江浙粤时在首页与考场给出一行温和提示（如「当前激活云南/国考：本库以江浙粤 61 道高质真题作全题型通用训练，按 150/180 分钟通用配速执行」）。 |
| **P2-3** | **FSRS `挖空自测` 劫持 `Space` 翻面 + 公文 5 档图鉴在 `/arsenal` 缺打印入口** `[体验+源码双确认]`（`shenlun-arsenal-view.tsx:454-465`, `gongwen-grid-specimen-card.tsx`） | 勾选「挖空自测」后按空格反复开关复选框而非翻卡；看 5 档公文空白格纸想打印练手却无按钮 | `onKeyDown` 仅对文本输入类型（`text/search/textarea`）放行或复选框 `onChange` 后主动 `blur()`；在 `GongwenGridSpecimenCard` 增加「打印本档空白 25 格模板」按钮复用打印引擎。 |
| **P2-4** | **移动端 `给定资料 (0)` 批注计数滞后 & 跨断点 resize 重置 25 格预览** `[亲身体验]`（`split-workspace.tsx:1214`, `writing-editor.tsx:161`） | 已有批注在窄屏初屏显示 `(0)`，切到 `examMode` 时仍展示未过滤的历史总数；旋转屏幕/缩放窗口后需重新点「25格答题纸」 | 窄屏材料标签统一使用 `visibleAnnotations.length`；检查路由刷新与状态提升，避免断点切换丢失 `viewMode`。 |
| **P2-5** | **2 讲配套真题轻微错位 & 提出对策题库量偏少** `[体验+源码双确认]`（第 01 讲基础找点配 `zhejiang-a-2025/q1` 公文约稿；第 07 讲综合分析评析配 `jiangsu-a-2024/q3` 公文评委点评；全库 `提出对策` 仅 4 题/6.6%） | 初学者刚学完第 01 讲找点就被丢进公文写作题略突兀；对策专项刷题量紧张 | 调整第 01 讲 Stage 3 优先挂纯归纳概括真题（或界面明确标明「借用公文题干练找点定界」）；第 07 讲注明“以评委点评公文形态练评析逻辑”；在 `/shenlun/practice` 筛选「提出对策」时可加一栏“关联对策型公文（如广东局部汇报/建议类）”提示扩充练手池。 |
| **P2-6** | **7 个巨型客户端组件可维护性治理** `[代码/数据扫描]`（`shenlun-guided-walkthrough.tsx` 2,177 行、`split-workspace.tsx` 1,966 行、`shenlun-worked-theater.tsx` 1,856 行、`material-annotator.tsx` 1,470 行、`shenlun-arsenal-view.tsx` 1,421 行、`shenlun-guided-material-pane.tsx` 1,178 行、`diagnosis-panel.tsx` 1,104 行） | 单文件动辄 1,500–2,100 行，状态交织、排错与增量改版极易牵一发动全身（如本次 P0-1 埋在近 2,000 行文件中） | 按职责拆分子模块与自定义 Hook（如 `split-workspace` 拆出 `exam-session-bar.tsx` / `exam-modals.tsx` / `use-exam-session.ts`；`shenlun-guided-walkthrough` 拆出 `guided-step-audit/highlight/draft` + `guided-pass-gate-card.tsx`；`shenlun-arsenal-view` 拆出 `arsenal-flashcard-deck.tsx` / `arsenal-browse-grid.tsx`），目标单文件 ≤ 500–600 行。 |
| **P2-7** | **清理旧版 `shenlun-method` 58/73（79.5%）废弃积木与陈旧 `SL2` 门禁** `[代码/数据扫描]`（`packages/tutorial/src/shenlun-method/*`, `scripts/checks/shenlun2.ts:SL2-03, SL2-19`） | 旧版 4 篇 15 节中 58 个积木（含 23 题旧选择题、7 篇长文）早已不在页面渲染，却仍在维护与校验，掩盖现役 6 篇 15 讲的真实质量问题 | 将仍在被 `shenlun-curriculum` 复用的 15 个 `referenceBlocks` / `draft-diff` 与 `SHENLUN_CHEATSHEET_TABS` 迁入 `shenlun-curriculum/`，下线废弃旧章节文件，并将 `SL2-03` / `SL2-19` 升级为校验现役 6 篇 15 讲结构、零重叠不变量与过关门禁。 |
| **P2-8** | **自动化门禁补盲（有数据态触控 + 整卷模考/过关 E2E 回归）** `[代码/数据扫描]`（`scripts/check-touch-targets.ts`, `scripts/checks/ui.ts`, `scripts/checks/shenlun2.ts`） | 现有 267 条单测 + `UI`/`SL2` + 空白库 `a11y:touch` 全绿，却放过了本次全部 3 个 P0 与 22 处移动端触控失败 | 在 `a11y:touch` 新增“预置申论草稿/错因/漏点数据”的只读沙盒模式；新增 1 条轻量无头浏览器或状态机测试覆盖「整卷模考 Q1 保存→切 Q2→回 Q1 回显」「纸笔模式可见打印按钮」「第 12 讲 0 关键词不可过关」。 |
| **P2-9** | **16/61 题仅单机构源 & 3/17 大作文仅 1 篇参考范文** `[代码/数据扫描]` | 单源题虽已诚实标注「单源参考」，但对比广度略逊于多源题 | 优先级靠后：逐步为仅单源的 16 题（尤其 3 篇单范文大作文）补充第 2 份高质量机构/实证范文，进一步增强多视角比对价值。 |
| **P2-10** | **外部 AI 精批「二稿对比精批」模式缺位** `[代码/数据扫描]`（`shenlun2-prompt.ts`） | 当前仅支持单稿 `standard` / `upgrade` 精批，二稿提交后外部 AI 看不到“一稿 vs 二稿改了什么” | 新增 `revision-audit` Prompt 样式：当存在上一稿时自动打包一稿、二稿及漏点目标，让外部 AI 专评“是否真正补齐了上一稿短板、是否把字压在了刀刃上”。 |

---

## 3. 体验升级与完善清单（按 ROI 排序）

跳出“修 Bug”视角，围绕**高频备考申论考生的真实提分瓶颈**（写不完、压不进格、总抄材料大白话、改二稿没方向、背了素材考场用不上），提出 **7 个最能拉开体验档次的跃迁升级点**：

| 排序 | 升级项 | 为什么值得做（提分 & 体验跃迁点） | 核心方案 | 预估投入 |
|---|---|---|---|---|
| **1 (最高 ROI)** | **真·考场「禅定双栏」+ 25 格双向定位** | 申论写作极吃屏幕宽度与注意力。当前桌面端默认占着 220px 全局侧栏，且 25 格纸只能只读预览、改错字要回文本框满篇找位置。 | 进 `/shenlun/q/...` 自动折叠侧栏；大作文提纲改为抽屉/紧凑双行；在 25 格纸中**点击任意超红线格子或标红句，一键切回文本框并精准把光标选中到对应字符区间**。 | **低–中**（1–1.5 天） |
| **2** | **写中「四刀压字教练」（实时去水与照抄压缩建议）** | 考生知道“超了 35 格”，却常不知砍哪句。工坊已有 80 组大白话→规范词和原文语料，却只在静态页面躺着，没在写稿当下发挥威力。 | 在写中实时体检中，不仅提示「含 3 处水词 / 原文照抄过长」，点击标签即可在侧边轻弹窗高亮原句中的水词、长流程描写及可替换规范词（如把“银行给小公司专门设计贷款”提示为“创新科技金融产品”），并实时预告**预计可省 X 格**。 | **中**（2 天） |
| **3** | **红笔二稿「靶向三联精修工作台」** | 申论提分核心在“改透一稿”，但目前二稿只在顶栏放一串文字目标，改稿时还要反复在写作/复盘之间切换看一稿错因和 AI 修改指令。 | 二稿模式下提供轻量折叠条/侧签，同时钉住「① 一稿漏点与一键跳原文依据 ② 外部 AI Top 3 修改动作 ③ 与一稿实时字数差（如 `-27 字 · 已回红线内`）」，提交后直接呈现**一稿→二稿采分点命中率与压字双维进化卡**。 | **中**（1.5–2 天） |
| **4** | **整卷模考「配速复盘驾驶舱 + 全卷 A4 格纸打包打印」** | 纸笔刷整卷是申论考前最高频刚需。现在只能逐题打印且每张没题号，交卷后也缺各题实际用时 vs 建议预算的偏差可视化。 | 在 `/shenlun/practice` 整卷卡增加「一键打印本卷 3/4 题 A4 考场答题纸包」（每题自动分页、带题号与 200/300/1000 格红线）；整卷成绩单新增**逐题配速条形对照**（一眼看出是不是 Q1/Q2 超时挤压了大作文）与整卷一键导出外部 AI 复盘包。 | **中**（1.5–2 天） |
| **5** | **大作文「按题自动推荐素材 + 分论点反交叉自检」** | 写大作文卡壳时去 176 张素材库里翻很耗心流；写完 3 个分论点后考生最难自察“分论点 1 和 2 其实在车轱辘说同一件事”。 | `ArsenalSideDrawer` 打开时基于当前题干与材料关键词做本地 TF-IDF/词根匹配，**自动置顶 Top 8 最贴题的案例/金句/治理机理**；提纲区新增「分论点交叉度提示」（计算 3 条分论点去停用词二字重叠率，>40% 时提醒合并维度）。 | **中**（1.5 天） |
| **6** | **FSRS 闪卡升级「每日 10 分钟考场微默写 + 真题语境填空」** | 100 张待背卡容易产生畏难感，且纯背孤立规范词在考场难迁移。 | 在 `/shenlun` 首页增加轻量化「今日 10 张高 ROI 规范词/漏点默写」微卡片（3–5 分钟可清零）；规范词卡翻面去掉重复堆叠，改为展示「标准规范词 + 真实病句压缩前后对比」，并支持从 `/review` 一键把二稿中自己写得最漂亮的一句话存入个人闪卡。 | **中**（2 天） |
| **7** | **跨省考情「通用能力映射卡」（惠及云南/国考/联考考生）** | 系统支持云南/国考等蓝图，但申论库聚焦江浙粤 61 题，非江浙粤考生容易产生“这工具是不是没法给我用”的割裂感。 | 当激活考情为非江浙粤省时，提供清晰的「考情迁移导航卡」：例如云南/联考（150 分、4 题含应用文+大作文）推荐对标江苏 A 卷节奏 + 广东对策题；国考（180 分、5 题）默认开启 180 分钟模考档并提示前 4 题 110 分钟硬红线。 | **低**（0.5–1 天） |

---

## 4. 做得好、升级时必须保留的亮点清单

以下设计经真实盲测与代码核查确认**体验极佳或教研价值极高**，后续重构拆分时必须作为硬不变量完整保留：

1. **三阶段 100% 零剧透真题隔离**：15 讲课节覆盖 55/61 道唯一真题，学方法示范、例题带练、真题实战无论讲内还是跨讲均 **0 重叠**，彻底杜绝行测/申论教程常见的“例题即测试题”作弊感。
2. **293/293 内容采分点 100% 原文依据 + 44 份句级方法透视**：点击「定位原文」直接滚到对应段落并高亮，复盘颗粒度远超传统纸质解析。
3. **诚实多源共识机制**：显式区分外部机构参考稿与本地方法示范稿，不把 1 份原卷 + 2 份本地示范伪造成“共识 3/3”；原卷参考稿超格或含套壳标题也会如实提醒。
4. **第 05 讲「问题 ↔ 对策连连看核销板」与第 09 讲「公文 5 档盲判门禁」**：前者能实时拦截「修改刑法」越权并按 1:2 拼入稿纸，后者先盲判再解锁 25 格占格骨架——属于教科书级的主动回忆交互设计。
5. **1050+ 字长文流畅编辑与无感自动保存**：通过 `WorkspaceTimer` 独立隔离每秒状态 + `useDeferredValue` 延后重正则体检，1,100 字大作文打字延迟仅 4.5–5.9 ms/字，且未提交草稿、材料批注、大作文提纲在页面刷新后 100% 无损恢复。
6. **零 API 成本外部 AI 精批闭环**：Prompt 打包完整给定资料（带 12,000 字安全截断）、题型定制阅卷口径与 `shenlun-grading-json` Schema；解析器对残缺 JSON、纯文本、标准 JSON 三态均有优雅降级，并支持一键回填全部自评与错因标签。
7. **二稿逐字 Diff 与 `stage=revise` 精修回流**：从 `/shenlun/review` 点「红笔二稿」可直达原题并自动预填上一稿、置顶未达标漏点，交稿后直接展开逐字增删 Diff。
8. **材料双栏「四色划词 + 信号词雷达 + 要点篮一键插句」**：读材—摘引—拟纲—成稿链路在同一视野闭环，无页面跳转打断。
9. **FSRS-6 间隔调度 + 考前 30 天冲刺收紧**：算法扎实且单测充分，个人真题漏点、星标材料好句与自建素材自动汇聚进高 ROI 记忆池。
10. **纯正 Paper-and-Ink Risograph 纸墨视觉与深色可读性**：全申论模块 0 处 `backdrop-blur` / 裸 `bg-white` / 任意阴影违规，Midnight Dark 下的玫瑰色材料高亮与暗红/暗绿 Diff 观感极佳，全站键盘 `:focus-visible` 焦点环清晰。

---

## 5. 分批迭代计划（Batch 1 → Batch 4）

### Batch 1：P0 止血与高危体验修复（预计 1.5–2 天，立即可上线）
- 修复 **P0-1**：整卷模考回显当前会话已存答卷 + 保留 `mode=exam&session=` + `<SplitWorkspace key>`。
- 修复 **P0-2**：大作文 0 关键词/漏双主题硬伤降级 `danger` + 接入第 12–15 讲带练过关门禁。
- 修复 **P0-3**：过关按钮暗色对比度改为 `bg-riso-mint text-riso-ink`；补齐 `/review` 与 `/arsenal` 有数据态 22 处触控目标与 390px 卡片 `min-w-0`。
- 顺带收口 **P1-1 / P1-2 / P2-1**：纸笔模式开放「打印格纸」+ `@media print` 兜底；整卷交卷增加二次确认清单；顺手修掉 4 处文案/角标瑕疵（收藏空态、`4 项全绿`、`4–4 句`、SRS 计数说明）。

### Batch 2：教研防剧透加固与智能体检升维（预计 2–3 天）
- 落地 **P1-3 / P1-7**：带练首答垃圾稿不解锁参考答案（或标为对照学习不发虚假 `mastered`）；`10 分钟大作文立意` 隐藏审题前主题型/文体剧透。
- 落地 **P1-4**：抽取 `shenlun-cliche-rules.ts` 单一事实源；扩充对策套话/越权词典、空帽串台、公文第一人称视角抽离及**原文连续照抄度预警**；超格提示区分“净字超限 vs 换行吃格”。
- 落地 **P1-5 / P2-2 / P2-3**：考场页默认折叠全局导航侧栏释放宽度；重构大作文提纲 4 列布局与段落配重卡折行；`/practice` 加关键词搜索、年份筛选、题型题量与非江浙粤考情映射卡；修复 FSRS `Space` 快捷键冲突与公文 5 档图鉴打印。

### Batch 3：工程瘦身、数据原子化与门禁升级（预计 2.5–3 天）
- 落地 **P1-6 / P1-10**：`/shenlun/arsenal` 懒加载公文格纸 + 卡片分页/按需渲染（首屏 JS 压回 ≤ 650 KB，控件 < 100）；移除 `learn/[slug]` 的 `guidedUnifiedQuestion` 双份 RSC 序列化；新增单卡原子更新 API 与严参数校验。
- 落地 **P2-6 / P2-7 / P2-8**：拆分 3 个 1,800+ 行巨型客户端组件；迁出 15 个复用积木并清理旧版 `shenlun-method` 58 个废弃积木；`UI-05` 覆盖全部 6 条申论路由、`SL2` 转向校验现役 6 篇 15 讲、`a11y:touch` 增加有数据态沙盒回归。

### Batch 4：内容打磨与高 ROI 体验跃迁（按需滚动推进，3–5 天）
- 落地 **P1-8 / P1-9**：消除 111 张素材卡翻面重复并为高频 56 组规范词配真题嵌入句；为 15 讲关联超格真题补齐 25 格合规压缩示范。
- 落地 **体验跃迁 #1–#6**：25 格双向光标定位、写中四刀压字替换教练、红笔二稿三联靶向精修、整卷 A4 格纸打包打印与配速对比图、大作文侧栏智能匹配 Top 8 素材 + 分论点反交叉提示、首页每日 10 卡微默写入口。

---

## 6. 需要你拍板的 4 个取舍问题

在开始改代码前，以下 4 个产品与教研口径的取舍需要你确认方向：

1. **带练过关门禁的严格度（针对 P1-3「看答案后当场改稿过关」漏洞）**：
   - **方案 A（推荐 · 平衡型）**：首答未命中核心要点或疑似水字时，不解锁参考答案并提示先回看材料补写；若用户主动点「放弃盲测，直接看解析」，则本讲记为「已学方法（对照复盘）」，需**完成本讲 Tab 3 任意 1 道独立真题**或**隔日再写**才标 `已过关`。
   - **方案 B（轻量型）**：仍允许对照修改后标过关，但过关徽章区分为「独立一次过关」与「对照精修过关」，不硬锁进度条。
   - **方案 C（严格型）**：凡首答失败解锁过参考答案，本题永久不可触发过关，强制转 Tab 3 独立真题闭卷验收。

2. **整卷限时模考是否开放「临时暂停」按钮（针对 P1-2）**：
   - **方案 A（推荐 · 诚实护航）**：提供「临时暂停」按钮，暂停时**用遮罩隐藏全部材料与编辑框**（防白嫖审题时间），并在交卷成绩单上明确记录「中途暂停 X 次 · 共 Y 分钟」。
   - **方案 B（纯硬核考场）**：坚决不提供暂停，仅给「交卷并解锁全部复盘」增加二次确认弹窗，保持 100% 真实考场压迫感。

3. **旧版 `packages/tutorial/src/shenlun-method/`（58/73 废弃积木）是否趁 Batch 3 一并彻底清理（针对 P2-7）**：
   - **方案 A（推荐 · 彻底减债）**：把现役 6 篇 15 讲引用的 15 个表格/Diff 积木和口诀表迁入 `shenlun-curriculum/`，删除废弃的旧 4 篇 15 节文件，并同步更新 `SL2-03` / `SL2-19` 校验现役课表。
   - **方案 B（暂缓保留）**：仅修复前端和门禁，不动 `packages/tutorial/src/shenlun-method/`，避免一次改动面过大。

4. **本次升级的执行节奏偏好**：
   - **选项 1（推荐）**：先执行 **Batch 1 + Batch 2**（快速修完所有 P0/P1 真实体验与体检痛点并验收），再视体感决定是否继续做 Batch 3（架构瘦身）与 Batch 4（跃迁新功能）。
   - **选项 2**：只做 **Batch 1**（最小改动止血 3 个 P0 + 打印/交卷确认/文案瑕疵）。
   - **选项 3**：直接立项 **Batch 1 → Batch 3** 全量工程与体验打磨，Batch 4 的跃迁点挑 2–3 个最想要的顺手做掉。
