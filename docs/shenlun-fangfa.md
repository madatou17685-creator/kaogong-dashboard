# 申论方法论教程（第 8 教程）

> 状态：M18.5d 已完成（2026-11-02）——4 章 / 17 页 / 13 道自测。
> 入口：`http://127.0.0.1:3108/tutorials/shenlun-fangfa`
> 内容源：`dashboard/packages/tutorial/src/shenlun-fangfa/course.ts`
> 生成物：`dashboard/content/shenlun-fangfa/`（gitignored，可随时再生）

本教程讲**方法**，与第七个教程《申论 · 2025 江苏 A 卷》的真题练习卷分开：
方法论负责「怎么读、怎么审、怎么写、怎么复盘」，真题卷负责「在真实题目上练」。
两者共用教程阅读器，但内容、页面 id 与进度存储互不影响。

## 1. 来源与改写口径

来源是本地申论训练方法笔记（小马哥 / 白鹭 / 袁东体系）与 shared references。
只读参考、**全部改写**，不整体复制；不声称官方答案，也不替代真题评分。

| 标记 | 处理方式 | 本教程例子 |
|---|---|---|
| ✅ 已证实 | 写成可执行规则 | 题干四要素、加分制与采分点覆盖、8 类信号词、总分留总 / 并分全留或全丢、归纳概括不写总括句、综合分析必须有总括句、作答 7 条铁律、对策三来源 |
| ⚠️ 待验证 | 标「参考」，不写成硬性判据 | 就近合并、自拟概括词、条件 / 假设关系、公文五把钥匙 |
| ❌ 未复现 / 已证伪 | 只进「常见误区」，明确「不作为规则」 | 3W 十六字方针、按领域归类、字数 85%–95%、第一句必须总括句 |

**自测口径**：13 道全部是 `source: "本教程自测"`、`isRealQuestion: false`、
`wrongNotebookEligible: false`；每题 4 个选项、答案唯一、`answer ∈ options[].key`，
题干不出现「真题 / 官方答案」。自测只用于检查方法记忆，不是真题，也不进错题库。

M18.5d 修正的 4 处口径：

1. `slm-14`「分论点从哪来」第 3 行改为「客观题（目标导向）：作为目标导向的补充，
   不替代题干和材料；不要把『前面小题材料』等同于客观题」。
2. `slm-13` 第 6 种开头保留 5.5「背景 + 成绩 + 问题 + 过渡 + 总论点」，标注
   「来自同文件 5.5 单主题模板，不是讲义 5 行之一」；折叠标题改为
   「6 种开头：讲义 5 式 + 单主题模板」。
3. `slm-13` 双主题开头不再整段照抄，改为结构骨架：古语起手 → 近些年统筹 A 与 B
   的进步 → 三个「事关」排比 → A 与 B 不冲突、相互统一；只保留短句示例。
4. `slm-15`「范文逐段对应」的论证段改标「问题对策型」：
   金句 / 原理 → 现状 / 问题 → 分层对策 → 回扣（以原理句代名言）。

## 2. 页面结构（17 页）

| 章 | 页 | 标题 | 自测 |
|---|---|---|---:|
| 一 通用方法 | `slm-01` | 课程导览：这套教程怎么用 | 0 |
| | `slm-02` | 申论底层：材料至上与采分点 | 1 |
| | `slm-03` | 审题：题干四要素 | 1 |
| | `slm-04` | 阅读：8 类信号词与两种关系 | 0 |
| | `slm-05` | 作答铁律：句子、字数、概括词 | 1 |
| 二 小题方法 | `slm-06` | 归纳概括题 | 1 |
| | `slm-07` | 综合分析题 | 1 |
| | `slm-08` | 对策启示题 | 1 |
| | `slm-09` | 公文写作题 | 1 |
| | `slm-10` | 双视角：小马哥 vs 白鹭 | 1 |
| 三 大作文 | `slm-11` | 袁东总纲：累进四类文 | 1 |
| | `slm-12` | 主题类型：单/双/多与 AB/ABC | 1 |
| | `slm-13` | 标题、总论点与开头 | 0 |
| | `slm-14` | 分论点与论证 | 1 |
| | `slm-15` | 结尾、范文拆解与进阶档 | 1 |
| 四 训练闭环 | `slm-16` | 错题库：记录、归因与复发提醒 | 1 |
| | `slm-17` | 命题预判与 4 周训练计划 | 0 |

- 页面 id 固定为 `slm-01` … `slm-17`，不随标题变化。
- 默认页 `slm-01`，末页 `slm-17`。
- `slm-01` 的 CTA 分别指向 `slm-02` / `slm-06` / `slm-11`；`slm-17` 回到
  `slm-01` / `slm-16`。目标页都在本教程 outline 内。
- 页内导航 `sectionNav` 共 79 项，构建时逐项校验目标块存在。

## 3. 注册与路由

| 项 | 值 |
|---|---|
| key | `shenlun-fangfa` |
| contentDir | `content/shenlun-fangfa` |
| basePath | `/tutorials/shenlun-fangfa` |
| moduleName | `null`（没有行测报告树，不伪造「申论」节点） |
| keypoints | `{}`；`resolveTutorialKeypointPaths` 返回 `[]` |
| 存储 key | 教程学习进度沿用 `kg:tutorial:v1:shenlun-fangfa` |

首页学习中心按 registry 自动出现第 8 张卡；构建命令为
`npm run tutorial:build:shenlun-fangfa`。

## 4. 构建与验收

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"

npm run tutorial:build:shenlun-fangfa
# 17 页 / 4 章 / 111 块 / 13 道自测；未知块 0；缺失资源 0

npm run tutorial:verify -- --tutorial shenlun-fangfa
# 17/17，无 partial

npm run tutorial:verify -- --tutorial all
# 8 教程各 17/17

npm run verify -- --only=SLM
# 18/18：SLM-01～17 内容检查 + SLM-18 结构断言

npm test
npm run typecheck
npm run build

npm run check:tutorial-responsive -- --tutorial shenlun-fangfa \
  --pages all --viewports 390,768,1440
# 17 页 × 3 档 = 51/51

npm run a11y -- --base=http://127.0.0.1:3108 \
  --out=docs/evidence/m18-5/a11y.json
# 88 页 / 0 对比度失败 / 0 缺 alt / 0 缺 caption/scope / 0 重复 id / 0 无名控件
```

`SLM-18` 只校验结构：4 章、17 页、默认页 `slm-01`、末页 `slm-17`、
13 道 `example-reveal`；不校验正文措辞。内容未构建时 SLM 17 条统一 skip，
正式验收不允许 skip。

证据目录：`dashboard/docs/evidence/m18-5/`（README、命令输出、responsive /
a11y JSON、4 路由 × 3 档截图）。

## 5. 已知限制

- 内容来自本地方法笔记，不是官方教材；⚠️ 项只能作参考，不能当硬性判据。
- 13 道自测是教程自测，不是真题；`wrongNotebookEligible=false`，
  目前不落盘错题库、不导出、不跨设备同步。
- 没有行测报告树，也没有考点映射；首页不显示正确率 / 最近答对。
- 不做 AI 批改、不显示建议分、不做多试卷、不做遗忘调度。
- 与《申论 · 2025 江苏 A 卷》的联动是文案引导，不是自动跳题或自动评分。
- 方法笔记可能随考纲更新；改动必须落在 `course.ts` 后重新构建，
  不要手改 `content/` 生成物。
