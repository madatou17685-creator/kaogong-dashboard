# 申论大作文专项（M26）

> 状态：2026-11-06 已完成（M26）；M27 模板工坊同日完成；M29 方法训练 2026-11-10 完成。
> 入口：`/shenlun/essay`（提纲训练）、`/shenlun/essay/train`（方法训练）、`/shenlun/template`（模板工坊）、`/shenlun/sentences`（句库）。
> 数据源：题库 6 篇江苏 A `Q4` + 袁东版范文；不新造题。

## 1. 目标与边界

大作文专项解决四件事：

1. **审题与提纲**：6 道江苏 A 真题，先判主题类型，再写标题、总论点、3 个分论点。
2. **对照**：从题库袁东版范文里提炼参考提纲，逐条标注原文锚点；不冒充官方答案。
3. **模板**：4 个骨架 × 3 种文体，在 `/shenlun/template` 填槽位，再套到本题提纲。
4. **表达**：72 条句库，按类别 / 主题搜索，只查「怎么说」，不替代「写什么」。

明确不做：

- 不做 AI 评分、自动定档、预测分；
- 不把跨省例题混进江苏 A 统计；
- 不用 mock 题目或编造数据；
- 不把整本模板句库搬进页面。

## 2. 6 道江苏 A 提纲训练

| 年份 | 题目 | 主题类型 | 题库袁东版参考 |
|---|---|---|---|
| 2021 | 重实干、忌形式主义 | 单主题 | 戒空谈之弊 兴实干之风 |
| 2022 | 新职业呼唤政府新作为 | 单主题（策论文） | 以政府之为 育新职业之势 |
| 2023 | 从传统文化中汲取青春力量 | 双主题 AB | 汲古润今 让青春在时代征程上绽放 |
| 2024 | 全民阅读引领未来 | 双主题 AB | 以书香涵养人生 以阅读照亮未来 |
| 2025 | 文化创新赋能新质生产力 | 单主题多维度 | 以文化创新创造，激活新质生产力动能 |
| 2026 | 品牌与标准支撑中国式现代化 | 双主题 ABC | 以标准筑基 以品牌扬帆 谱写中国式现代化新篇 |

数据在 `dashboard/packages/tutorial/src/shenlun-essay-drills.ts`：

- `questionKey` / `referenceId`：指向题库真实题目与参考；
- `referenceTitle`：必须等于袁东版范文首行；
- `referencePoints[].quote`：必须能在 `answerText` 中逐字找到；
- `SLE-02` 在 `npm run verify` 中校验上述三条，找不到就失败。

## 3. 3 道跨省例题（非江苏 A）

`SHENLUN_ESSAY_CROSS_EXAMPLES` 收 3 道，分别覆盖单 / 双 / 多主题：

- 2025 云南县乡「种树 / 摘果」——单主题；
- 2025 安徽 C「轻车 / 壮马 → 执法工作」——双主题 ABC；
- 2023 吉林乙「心路·辛路·新路」——多主题。

页面上每张卡都标「非江苏 A」，只做方法示例，不计入江苏 A 题库统计。

## 4. 作答前提纲（`/shenlun/q` 作文题）

作文题写作阶段，在「我的作答」上方新增 `EssayOutlinePanel`：

- 字段：主题类型、标题、总论点、3 个分论点；
- 默认：未填时展开，已填时收起；手动开合后尊重用户选择；
- 「开始写正文」收起面板并聚焦作答框；
- 不阻塞提交：不列提纲也能直接写；
- 不写 `kg:shenlun:v1`、不生成 attempt、不计入作答字数；
- 与 `/shenlun/essay` 共用同一份提纲，先在大作文专项填，再进作答页会自动回填。

存储：

```text
key: kg:shenlun-essay-outline:v1
{
  "schemaVersion": 1,
  "outlines": {
    "jiangsu-a-2025/q4": {
      "themeType": "单主题多维度",
      "title": "…",
      "thesis": "…",
      "points": ["…", "…", "…"],
      "updatedAt": 1793964009349
    }
  }
}
```

坏 JSON / 旧版本 / 字段缺失一律回退空态；不阻塞作答。

## 5. 句库（`/shenlun/sentences`）

`dashboard/packages/tutorial/src/shenlun-sentences.ts`：

- 72 条，7 类（标题 / 开头 / 过渡 / 分论点 / 论证 / 结尾 / 影响）；
- 8 个主题（通用 / 民生 / 经济 / 文化 / 生态 / 治理 / 法治 / 青年）；
- 每条带 `usage` 与来源，来源统一为「袁东专项班笔记整理」；
- 页面支持正文 / 用法 / 主题搜索，类别 + 主题交集筛选；
- 只作表达参考；页面提示「同一篇不超过 3 句」。

## 6. 口径

- 提纲 x/6：本机提纲，五个字段全填才算「已填」，不代表正确；
- 成文 y/6：题库 `attempts > 0`，与提纲分开；
- 复盘 z/6：5 个篇章维度全部评完；
- 三个数字不合成「能力分」，不做 AI 评分；
- 跨省例题不进入江苏 A 统计；
- 参考提纲不唯一，以题干和材料为准。

## 6.1 与模板工坊的关系

- 每张真题卡加「用模板」，跳到 `/shenlun/template?question=...`；
- 模板工坊按题型推荐骨架（单 / AB / ABC / 多），填完可「套到本题提纲」；
- 作答页提纲面板也支持从「我的模板」套用，已有内容先确认再替换；
- 模板只写 `kg:shenlun-essay-outline:v1`，不写 `kg:shenlun:v1`、不生成 attempt；
- 模板被套用 3 次后提示「该脱模板了」，但不强制。

详细规则见 [`docs/shenlun-template.md`](shenlun-template.md)。

## 6.2 与 M29 方法训练的关系

- 新增 `/shenlun/essay/train`：题目驱动的四段训练（拆题站 / 句库 / 填模板 / 上手写）；
- 大作文专项的路径条与每张真题卡都加「方法训练」入口，可带 `?question=` 直达；
- 训练页复用同一份 6 道题、4 个骨架、72 句、提纲存储与模板存储；
- 训练写作只写 `kg:shenlun-essay-train:v1`，不生成正式 attempt；完整范文与 5 维复盘仍在作答页；
- 详细规则见 [`docs/shenlun-essay-train.md`](shenlun-essay-train.md)。

## 7. 验证

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"

npm run tutorial:build:shenlun-fangfa   # 17 页 / 4 章 / 173 块 / 19 道自测
npm test                                # 611/611
npm run typecheck
npm run build
npm run verify -- --only=SLM,SLE,SLT    # 25 + 6 + 5
npm run e2e:shenlun-experience -- --base=http://127.0.0.1:3108
npm run a11y -- --base=http://127.0.0.1:3108 --only=shenlun-essay
npm run a11y -- --base=http://127.0.0.1:3108 --only=shenlun-sentences
npm run a11y -- --base=http://127.0.0.1:3108 --only=shenlun-template
npm run check:tutorial-responsive -- --path=/shenlun/essay,/shenlun/sentences --viewports 390,768,1440
```

2026-11-06 实测：

- `tutorial:build:shenlun-fangfa`：17 页 / 4 章 / 173 块 / 19 道自测；
- `npm test`：611/611；
- `verify --only=SLM,SLE,SLT`：25 + 6 + 5；全量 322/336（14 条既有 HIS/M2/M4 漂移不变）；
- `e2e:shenlun-experience`：224/224 断言 · 18 步；
- a11y：`/shenlun/essay` min 4.75 / 4.86，`/shenlun/sentences` min 4.75 / 4.96，
  `/shenlun/template` min 4.75 / 4.86，2025 Q4 提纲 light 4.81 / dark 4.60，均 0 失败；
- responsive：essay + sentences 两路由 × 390/768/1440 = 6/6，template 3/3；
- 截图：`dashboard/docs/evidence/m26/shots/`。

## 8. 已知限制

- 提纲只存本机，不跨设备同步；
- 句库 72 条，未做收藏 / 分组 / 分页；
- 作答页提纲只在写作阶段显示，复盘阶段不显示；
- 参考提纲是人工提炼，不保证覆盖所有写法；
- 跨省例题只做方法示例，不提供完整范文全文；
- 模板只有 4 个固定骨架，不支持自定义新骨架；没有模板版本历史；
- 「脱模板」只提示、不强制；模板使用次数按保存的模板计，不按题型统计。
