# 申论大作文方法训练（M29）

> 状态：2026-11-10 已完成；2026-11-12 M32 扩展为双省。
> 入口：`/shenlun/essay/train`（可带 `?province=zhejiang-a&question=zhejiang-a-2026/q3`）。
> 参考机制：法考「理论法 · 方法训练」（只借交互，不搬视觉与代码）。
> 任务书：[`申论大作文方法训练-任务书.md`](../申论大作文方法训练-任务书.md)。

## 1. 目标

把「读方法 → 填提纲 → 写」升级为题目驱动的四段训练：

```text
选当前省一道作文题（江苏 Q4 / 浙江 Q3）
  → 判主题类型
  → 圈题干四要素
  → 选分论点骨架
  → 拆题总结（参考提纲 + 6 段骨架 + 本题句）
  → 填模板（7 槽位 + 实时检查）
  → 上手写（门禁 + 草稿 + 字数/计时）
  → 逐段对照 + 自评
  → 待重写
```

只覆盖 2021–2026 六道江苏 A Q4；跨省例题仍只在 `/shenlun/essay` 阅读。

## 2. 四段结构

### 2.1 真题拆题站

- 年份 pill（2021–2026），角标：`✓` 三步都曾答对、`错` 某步最近一次答错、`草稿` / `已写` / `需重写`。
- 第 1 步「判主题类型」：单主题 / 单主题多维度 / 双主题 AB / 双主题 ABC / 多主题。
- 第 2 步「圈题干」：材料范围 / 主题词 / 限定语 / 写作任务；没有的角色留空；逐块反馈「我的圈选 vs 参考」。
- 第 3 步「定骨架」：三个并列维度 / A→B·B→A·A+B / A→C·B→C·A+B→C / 按题干顺序；答完显示推荐文体与理由。
- 总结卡：40 分 / 1000 字 chips、参考标题、总论点、3 条分论点、6 段骨架、本题相关句、去填模板 / 直接上手写 / 再拆一次。
- 已做过第 3 步的题提供「直接看总结」。
- 进度语义：完成 = 三步都曾答对；错题 = 某步最近一次答错；只升不降。

### 2.2 句库

- 复用 72 句，支持正文/用法/主题搜索、类别 + 主题筛选、复制。
- 「本题相关」按当前题 `phraseIds` 过滤；每句「用在哪几篇」由 6 道题反查。
- 同一篇不超过 3 句。

### 2.3 填模板

- 默认带出推荐骨架（单主题 → `single-argument`，AB → `dual-ab`，ABC → `dual-abc`，多主题 → `multi-argument`）与推荐文体。
- 7 槽位：标题 / 总论点 / 分论点 1–3 / 开头 / 结尾；「换一句」按类别与主题出 3–5 条。
- 实时检查：5 个必填、题干关键词、分论点重复、包装混用、材料依据。
- 「套到本题提纲」写 `kg:shenlun-essay-outline:v1`；已有内容二次确认。
- 与 `/shenlun/template` 共用 `kg:shenlun-template:v1`；草稿刷新不丢。
- 不写 `kg:shenlun:v1`、不生成 attempt、不计字数。

### 2.4 上手写

- 门禁：第 3 步通过 **且** 本题提纲 5 个字段（themeType + title + thesis + 3 points）填完；不满足不显示写作框。
- 写作框：1.5s 防抖自动保存、字数、计时、建议 30 分钟。
- 提交后逐段对照「开头 / 总论点 / 分论点 1–3 / 结尾」：绿色 = 写到，灰色 = 没写到；每段覆盖率与命中数；标题关键词 A/B/C 单独查。
- 建议自评「已掌握 / 部分掌握 / 需复习」，可改；「需复习」进入待重写。
- 最多保留最近 10 次训练提交；每题草稿只保留最新一份。
- 保留「去正式作答页」入口；完整范文与 5 维复盘仍只在作答页出现。

## 3. 数据契约

`packages/tutorial/src/shenlun-essay-drills.ts` 在 M26 字段上新增：

```ts
type ShenlunEssayRoleKey = "material" | "topic" | "limit" | "task";

interface ShenlunEssayChunk {
  text: string;
  role: ShenlunEssayRoleKey | null; // null = 不圈
}

interface ShenlunEssayReferenceSentence {
  text: string;  // 对照用骨架句
  quote: string; // 必须是 q4-r2 范文原句
}

interface ShenlunEssayDrill {
  chunks: readonly ShenlunEssayChunk[];       // join("") === 题库 prompt
  opening: ShenlunEssayReferenceSentence;
  ending: ShenlunEssayReferenceSentence;
  phraseIds: readonly string[];               // 引用 72 句 id
  genre: "议论文" | "策论文" | "政论文";
  genreReason: string;
}
```

导出：

- `SHENLUN_ESSAY_ROLE_KEYS` / `SHENLUN_ESSAY_ROLE_LABELS`
- `SHENLUN_ESSAY_SKELETON_OPTIONS`
- `shenlunEssayThemeIndex()` / `shenlunEssaySkeletonIndex()`
- `checkShenlunEssayStep1/2/3()`
- `shenlunEssayModelRows()`（6 段）

`packages/tutorial/src/shenlun-templates.ts` 新增 `shenlunTemplateIdForThemeType()`；模板工坊与训练页共用，不再各写一份映射。

## 4. 本地文字比对

`apps/web/src/lib/shenlun-essay-compare.ts`：

- 归一化：NFKC + 小写 + 去空白/标点；
- 断句 → 按逗号/顿号切片段；引号/书名号/数字/百分比独立成段；
- 片段与作答最长连续匹配 ≥ 60% 记命中；
- 覆盖率 = 命中片段字符数 / 总片段字符数；
- 建议自评：空或 < 35% 需复习；≥ 80% 已掌握；其余部分掌握；
- 纯确定性，不调用 AI；返回逐段 `segments`、`coverage`、`hitCount`、`total`、关键词与 disclaimer。

## 5. 存储

```text
key: kg:shenlun-essay-train:v1
{
  "schemaVersion": 1,
  "entries": {
    "jiangsu-a-2025/q4": {
      "step1": { "choice": 1, "passed": true, "at": 1794242414564 },
      "step2": { "roles": { "material": [0], "topic": [1, 2], "task": [3] }, "passed": true, "at": … },
      "step3": { "choice": 0, "passed": true, "at": … },
      "draft": "…",
      "draftUpdatedAt": …,
      "attempts": [
        { "id": "train-…", "text": "…", "wordCount": 1000, "evaluation": "wrong", "createdAt": … }
      ]
    }
  }
}
```

- 坏数据回退空态；`schemaVersion` 不匹配回退；
- 草稿 <= 20000 字符；每题最多 10 次提交；
- `passed` 只升不降；错题按最近一次 payload 计算；
- 不写 `kg:shenlun:v1`，不生成 attempt，不进正确率 / 预测分。

## 6. 与现有页面的关系

| 页面 | 关系 |
|---|---|
| `/shenlun` Hub | 大作文条目加「方法训练」主入口 |
| `/shenlun/essay` | 路径条加「方法训练」；每张真题卡加带题号的「方法训练」 |
| `/shenlun/template` | 路径条加「方法训练」；训练页「打开完整模板工坊」回链 |
| `/shenlun/sentences` | 训练页句库 Tab 的「完整句库」回链 |
| `/shenlun/q/...` | 训练页「去正式作答页」；完整范文与 5 维复盘仍在这里 |

## 7. 验证

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"

npm test
npm run typecheck
npm run build
npm run verify -- --only=SET
npm run verify -- --only=SLE,SLT,SET
npm run e2e:shenlun-essay-train -- --base=http://127.0.0.1:3108
npm run a11y -- --base=http://127.0.0.1:3108 --only=shenlun-essay-train
npm run check:tutorial-responsive -- --path=/shenlun/essay/train --viewports 390,768,1440
```

2026-11-10 实测：

- `npm test`：650/650（M29 新增 39 条）；
- M32 后：`verify --only=SET`：9/9；`SLE 7/7`、`SLT 6/6`、`SLM 25/25`、`SLN 18/18`、`SBL 11/11`、`SLX 11/11`、`SLA 4/4`、`M15 5/5`；
- 全量 verify（M32 后）：311/355；失败集中在 RPT/HIS/SES/ANS/M2/M4 的既有数据漂移，与本轮无关；
- `e2e:shenlun-essay-train`：74/74 断言 · 9 步；
- a11y：light min 4.51 / dark min 4.71，0 失败；
- responsive：390/768/1440 3/3；截图 `docs/evidence/m29/screenshots/`。

## 8. 已知限制

- 江苏 6 道 Q4 + 浙江 5 道 Q3；江苏跨省例题不进入任何一省训练统计；
- 参考提纲与开头/结尾骨架是人工提炼，不唯一；
- 文字比对按标点切片段，不做语义判断；用自己的话复述覆盖率会偏低；
- 自评是主观结果，不能包装成评分或预测分；
- 浙江 2025 q3-r2 四维范文在训练中只取前三维，第四维供成文替换（见任务书 M32）；
- 训练写作不生成正式 attempt，也不与题库 5 维复盘混算；
- 只存本机，不跨设备同步；无模板版本历史；
- 不做 AI 评分、自动定档、整篇范文生成。
