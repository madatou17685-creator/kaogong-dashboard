# 申论模板工坊（M27）

> 状态：2026-11-06 已完成。
> 入口：`/shenlun/template`。
> 数据源：`dashboard/packages/tutorial/src/shenlun-templates.ts` + 句库 + 6 道江苏 A 提纲。

## 1. 目标

把「方法 → 模板 → 真题 → 成文」串成一条可重复的练习链：

```text
方法 11–15
  → 模板工坊：选骨架、填槽位
  → /shenlun/essay：用模板做 6 道提纲
  → /shenlun/q：套模板写全文
  → 5 维自评
  → 回模板工坊改 v2
  → 脱模板：只留 8 问，闭卷写 1 篇
```

模板只保证「不跑题、有话说」；分论点论证才决定档次。

## 2. 4 个骨架 × 3 种文体

| 模板 | 主题类型 | 三条分论点 |
|---|---|---|
| 单主题 · 议论文 | 单主题 | 三个维度：主体 / 层面 / 时间 / 正反 |
| 双主题 AB · 议论文 | 双主题 AB | A→B / B→A / A+B |
| 双主题 ABC · 议论文 | 双主题 ABC | A→C / B→C / A+B→C |
| 多主题 · 议论文 | 多主题 | 按题干关系并列 / 递进 |

每个模板支持三种文体：

- 策论文：三条都写对策
- 政论文：三条都写影响
- 议论文：总+对策+影响（题干不限文体时优先）

槽位固定 7 个：

```text
标题 / 总论点 / 分论点 1 / 分论点 2 / 分论点 3 / 开头（可选）/ 结尾（可选）
```

前 5 个必填；开头结尾可选。每个槽位有公式、提示、示例和句库类别。

## 3. 规则检查（只提示，不评分）

| 检查 | 规则 |
|---|---|
| 必填 | 5 个必填槽位是否填完 |
| 关键词 | 标题 / 总论点是否含题干关键词；`人生 / 未来` 这类按两个词分别查 |
| 分论点重复 | 三条两两比较字符 bigram 相似度，≥0.55 提示可能重复 |
| 包装统一 | 检测「下功夫 / 谋突破 / 见真章 / 做文章 / 动真格 / 求实效」，混用提示 |
| 材料依据 | 每条分论点可填来源段落；空着提示，不阻塞 |
| 使用次数 | 我的模板被套用 3 次后提示「该脱模板了」 |

不做：AI 评分、自动定档、预测分、整篇范文生成。

## 4. 存储

```text
kg:shenlun-template:v1
{
  "schemaVersion": 1,
  "drafts": {
    "single-argument::jiangsu-a-2025/q4": {
      "templateId": "single-argument",
      "questionKey": "jiangsu-a-2025/q4",
      "genre": "议论文",
      "values": { "title": "…", "thesis": "…", "point-1": "…" },
      "bases": ["m7-p2", "m7-p3", "m7-p4"],
      "updatedAt": 1793970000000
    }
  },
  "saved": [
    {
      "id": "user-…",
      "name": "我的单主题模板 v1",
      "templateId": "single-argument",
      "questionKey": "jiangsu-a-2025/q4",
      "genre": "议论文",
      "values": {},
      "bases": [],
      "createdAt": 1793970000000,
      "updatedAt": 1793970000000,
      "useCount": 1
    }
  ]
}
```

- 模板草稿与「我的模板」分开：草稿按 `templateId::questionKey` 自动保存，模板需要手动命名保存。
- 「套到本题提纲」只写 `kg:shenlun-essay-outline:v1`，不写 `kg:shenlun:v1`、不生成 attempt、不计入作答字数。
- 已有提纲时先二次确认，避免覆盖。

## 5. 与现有页面的关系

| 页面 | 关系 |
|---|---|
| `/shenlun/method/slm-11..15` | 方法来源；入口按钮「模板工坊」 |
| `/shenlun/essay` | 每道真题卡加「用模板」；模板页可反向回练 |
| `/shenlun/q/.../q4` | 写作提纲面板加「套模板（可选）」，从我的模板下拉套用 |
| `/shenlun/sentences` | 槽位「换一句」只显示 3–5 条匹配句，不复制整库 |
| `/shenlun` Hub | 大作文条目下加「模板工坊」入口 |
| `/shenlun/essay/train` | M29 方法训练的「填模板」Tab 复用同一套草稿与规则检查；点「打开完整模板工坊」回到本页 |

## 5.1 与 M29 方法训练的关系

- 训练页的「填模板」Tab 默认带出本题推荐骨架与文体，7 槽位、实时检查、套到提纲与完整工坊一致；
- 两边共用 `kg:shenlun-template:v1` 与 `kg:shenlun-essay-outline:v1`，任意一边改完刷新都能看到；
- `shenlunTemplateIdForThemeType()` 统一主题类型 → 骨架映射，避免两处各写一份；
- 训练页只做「按题填模板」，完整工坊仍负责保存 / 管理「我的模板」。
- 详细规则见 [`docs/shenlun-essay-train.md`](shenlun-essay-train.md)。

## 6. 验证

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"

npm test                                      # 611/611
npm run typecheck
npm run build
npm run verify -- --only=SLM,SLE,SLT          # 25 + 6 + 5
npm run verify                                # 322/336（14 条既有 HIS/M2/M4 漂移）
npm run e2e:shenlun-experience -- --base=http://127.0.0.1:3108
npm run a11y -- --base=http://127.0.0.1:3108 --only=shenlun-template
npm run check:tutorial-responsive -- --path=/shenlun/template --viewports 390,768,1440
```

2026-11-06 实测：

- `npm test`：611/611；
- `SLM 25/25 + SLE 6/6 + SLT 5/5`；
- 全量 verify：322/336（14 条既有 HIS/M2/M4 漂移不变）；
- e2e：224/224 断言 · 18 步；
- a11y：light 4.75 / dark 4.86，0 失败；
- responsive：390/768/1440 = 3/3；
- 截图：`dashboard/docs/evidence/m27/shots-final/`。

## 7. 已知限制

- 只有 4 个固定骨架，不支持用户自定义新骨架；
- 没有模板版本历史；更新会覆盖同名模板；
- 「脱模板」只是提示，不强制；
- 模板使用次数按保存的模板计，不按题型统计；
- 不跨设备同步；
- 规则检查是字符级启发式，不能判断论证是否成立。
