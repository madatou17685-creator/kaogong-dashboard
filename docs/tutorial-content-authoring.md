# 教程内容增强生产手册（现行：资料分析花生十三 IR 体系 + 通用 `RawPage` 规范）

> **状态更新（2026-12）**：资料分析已由旧版「小P 42 页 / 297 题快照」全面重构为 TypeScript 源码直出体系 **「资料分析（花生十三）」8 章 30 讲 / 252 道盲测题 + 45 道独立母题精讲 / 7 套一拖五（含 5 套国考/联考真题）**；`calc-input`（65 道独立估算微练）已并入统一盲测题池与 `≥80%` 过关口径，母题精讲与盲测练在 IR 编译层严格零交集去重。
> - 现行源码位置：`dashboard/packages/tutorial/src/ziliaofenxi/`
> - 现行构建与审计命令：`npm run tutorial:build:ziliaofenxi && npm run tutorial:ir && npm run tutorial:audit:ziliaofenxi`
> - 下文 §1–§5 的四层内容拆分、区间诊断法与互动块选型原则仍适用于全站行测教程；§6–§8 保留为通用 `RawPage` 增强流程参考。

## 1. 内容分四层

| 层 | 写什么 | 放在哪 | 硬规则 |
|---|---|---|---|
| 原稿事实 | 讲义原句、公式、页码/定位 | `source-compare.quotes` | 逐字引用，≤80 字；**必须能在增强前页面文本中找到** |
| 本站推导 | 为什么成立、考场怎么做、适用边界 | `source-compare.ourReading` / `difference` | 只写能从原稿或算术推出来的内容，不冒充第二家机构 |
| 练习诊断 | 识别信号、每一步、选项错法 | `step-drill` / `options[].note` | 答案必须能在选项中找到；错法要能复算 |
| 来源说明 | 真题/讲义/待考的分层与使用边界 | 页面 `callout` + registry `sourceNote` | 不伪造年份、考区、题号 |

## 2. 每页五件套

1. **intro**：本节解决什么、先修、学完能做到什么、预计用时。
2. **source-compare**：2–3 条原稿短摘录 + 本站拆解 + 差异/补充。
3. **method boundary table**：情形 / 首选方法 / 理由 / 误差或风险。
4. **step-drill**：把一道代表题拆成 5–6 步，每步单选 + 即时反馈。
5. **选项诊断**：每页 2–3 道代表题，逐项写 A/B/C/D 的对错原因。
6. **calc-input**（资料分析专用）：每页 2 道数值估算，按绝对容差判分。
7. **navInsert**：把新增块挂进本页导航，label 用学习者语言（来源对照、方法怎么选、跟做、估算填空）。

## 3. 来源引用的写法

- `sourceName` 写「小P 讲义」这类真实来源；`sourceKind` 用 `primary`。
- 快照教程没有 PDF 页码，用 `locator`，例如「本页 · 本节重点第 1 条」；不要编 `page`。
- 引用必须逐字复制原句（标点、数字、空格都保持），`ZLX-03` 会把空格去掉后做子串校验。
- 引用只从**没有被 `replace`/`update` 改写的块**里取；否则校验会找不到。
- 不写「小马哥版/白鹭版」等第二机构对照，除非真的有可核对的材料；没有就写「本站拆解」。

## 4. 区间诊断法（资料分析选项 note）

对「求增量/基期」且 r 接近常用分数的题：

1. 找 r 两侧最近的 `1/n`；
2. 算两个基准：`现期/(n+1)` 与 `现期/(n)`（或对应基期公式）；
3. 真实值落在两基准之间；
4. 只有落进区间的选项才可能是答案；
5. 干扰项写「低于下限 / 高于上限 / 把 r 当成 10% 直接乘」这类可复算的错法。

例（4.3 q1）：12.3% 在 1/9=11.1% 与 1/8=12.5% 之间，增量区间约 1761–1956，只有 1928 落在区间；1766 是「现期×10%」的典型错法。

## 5. 互动块怎么选

| 场景 | 用哪个 | 理由 |
|---|---|---|
| 方法链条、多步判断 | `step-drill` | 每步一个决策点，能看出错在哪一步 |
| 真实计算、估数 | `calc-input` | 输入数值 + 容差，贴近考场 |
| 只读对照 | `source-compare` | 左原文右拆解，不强制作答 |
| 方法选择 | `table` / `compare` | 一眼看到边界，不占答题卡 |

`calc-input` 约定：
- `answerValue` 用精确值，`tolerance` 用绝对容差（如 ±30 亿元、±1 微克）；
- `unit` 只做展示，输入框只收数值；
- `hint` 只给方向，不给答案（不剧透具体方法名或首步抓数）；
- 在现行 IR 工作台（`ziliaofenxi`）中，去重后的独立 `calc-input` 已并入统一盲测题池、参与 `≥80%` 过关与错题复习队列（并自带漏除 `1+R` / 符号反号 / `r²` 漏补自动错因诊断）。

## 6. 生产流程

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"

# 1) 审计现状：42 页 / 297 题 / 选项 note 覆盖 / 来源分层
node --experimental-strip-types scripts/audit-ziliaofenxi-content.ts

# 2) 写增强文件：content-enhancements/ziliaofenxi/{pageId}.json
#    只写 insertAfter / update / navInsert；快照教程禁止 remove

# 3) 校验并应用（幂等；import 后会自动重放）
npm run tutorial:enhance -- --tutorial ziliaofenxi --check
npm run tutorial:enhance -- --tutorial ziliaofenxi

# 4) 内容校验
npm run tutorial:verify -- --tutorial ziliaofenxi   # 22/22
npm run verify -- --only=ZLX                        # 7/7

# 5) 构建与视觉
npm run typecheck
npm run build
node --experimental-strip-types scripts/check-tutorial-visual-tokens.ts
npm run check:tutorial-responsive
```

## 7. 每页验收清单

- [ ] `source-compare` ≥1，引用逐字可查，≤80 字
- [ ] `step-drill` ≥1，2–12 步，答案都在选项内，每步有解析
- [ ] `calc-input` ≥2，`tolerance > 0`，解析能复算
- [ ] ≥2 道题的所有选项都有 note（正/负/中性）
- [ ] 本页所有题解析 ≥80 字
- [ ] 新增 nav 目标全部存在
- [ ] 没有 `TODO` / `FIXME` / `占位` / `待补充`
- [ ] manifest counts / hashes 与磁盘一致

## 8. 常见坑

- **直接改 `content/ziliaofenxi/pages/*.json`**：下次 import 会被覆盖；必须写增强文件。
- **增强应用两次**：`insertAfter` 会先移除上次声明的 id 再插入；不要用 `remove`。
- **把 `calc-input` 算进 297 题**：会污染正确率口径；它只进互动/复习。
- **引用带 `style` 等字段**：`richTextToPlain` 会把样式名也拼进去；引用只复制 `text` 本身。
- **跳过 `ZLX-03`**：引用校验是防止「看起来像原稿、其实是自己编的」的最后一道门。
