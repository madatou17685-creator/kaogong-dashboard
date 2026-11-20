# 申论给定资料批注（M28）

> 2026-11-07 · 仅本题可见 · 本机 localStorage · 不写数据库

## 1. 范围

在申论「给定资料」文本上做**字符级文字批注**：

- 选中同一段落内的原文 → 青绿/黄/红三色高亮，或写备注；
- 批注点已有高亮 → 改颜色、改备注、删除；
- 材料栏顶部显示「本题批注 n」，展开列表可定位/编辑；
- 批注按 `paperId/questionId` 隔离：Q1 标的内容不会出现在 Q2；
- 作答页 `/shenlun/q/...` 与方法论「真题带做」页共用同一个 `questionKey`，双向同步；
- 批注不进入 KPI、正确率、掌握度、预测分或整卷会话覆盖。

不支持：跨段落一次标注、题干/参考答案批注、手写画布、跨设备同步、AI 分类或评分。

## 2. 交互

| 场景 | 行为 |
|---|---|
| 桌面 aside（≥1280） | 选中文字 → 浮层锚定在选区附近，自动夹在视口内 |
| 抽屉（<1280 / 专注模式） | 选中文字 → 固定底部条，避开手机原生选区菜单 |
| 点颜色 | 立即创建纯高亮（默认青绿=重点、黄=问题、红=风险） |
| 点「写批注」 | 展开备注输入框，点「保存批注」才创建 |
| 点已有高亮 | 打开编辑卡；备注修改需点「保存」 |
| 删除 | 点「删除」→「确认删除」两步 |
| 列表 | 「本题批注 n」→ 按资料/段/字符位置排序；定位会展开被折叠的材料并闪烁原文 |
| 失效批注 | 原文更新导致 quote 找不到时，行内不渲染，列表标「原文已更新」，仍可编辑备注或删除 |

有备注的高亮末尾显示一个小圆点；圆点用 CSS `::after` 空内容渲染，不插入文字节点，避免破坏选区 offset。

## 3. 存储

key：

```txt
kg:shenlun-annotation:v1
```

结构：

```json
{
  "schemaVersion": 1,
  "questions": {
    "jiangsu-a-2026/q1": [
      {
        "annotationId": "ann-...",
        "questionKey": "jiangsu-a-2026/q1",
        "materialId": "m1",
        "paragraphId": "m1-p1",
        "start": 30,
        "end": 43,
        "quote": "以多元叙事方式讲好品牌故事",
        "color": "accent",
        "note": "可提炼为「文化叙事」做法",
        "createdAt": 1790000000000,
        "updatedAt": 1790000000000
      }
    ]
  }
}
```

字段约定：

- `start`/`end`：段落 `text` 的 UTF-16 字符下标，`end` 不含；
- `quote.length === end - start`；不满足的记录解析时丢弃；
- `color`：`accent` / `warning` / `negative`；
- `note` 上限 1000 字；引用上限 2000 字；每题上限 200 条；
- 坏 JSON、非 v1、坏记录逐条丢弃，不阻塞材料阅读；
- 写入失败（隐私模式/配额）保留内存态，材料栏显示警告，刷新后可能丢失。

### 原文变化时的恢复顺序

1. `text.slice(start, end) === quote` → 原位置；
2. 否则 `quote` 在段内唯一出现 → 用新位置渲染（`repaired`）；
3. 否则视为失效：行内不渲染，列表保留备注。

### 重叠批注

同一段允许多条批注重叠。渲染时按所有 start/end 切成互不重叠的 segment：

- 行内颜色/备注圆点取 `updatedAt` 最新的主批注；
- `data-shenlun-annotation-ids` 保留覆盖该段的全部批注 id；
- 列表仍可访问每一条；
- 纯函数测试保证 `segments.map(s => s.text).join("") === 原文`，不丢字。

## 4. 文件

| 文件 | 职责 |
|---|---|
| `apps/web/src/lib/shenlun-annotation.ts` | schema、parse、增删改、offset 修复、重叠切段、段落索引 |
| `apps/web/src/lib/shenlun-annotation.test.ts` | 纯函数单测 |
| `apps/web/src/components/shenlun/use-shenlun-annotations.ts` | `localStorage` 读写、跨 Tab 同步、错误态 |
| `apps/web/src/components/shenlun/shenlun-annotation-context.tsx` | React context、段落行内渲染 |
| `apps/web/src/components/shenlun/shenlun-annotation-surface.tsx` | 选区读取、浮层/底部条、定位与焦点 |
| `apps/web/src/components/shenlun/shenlun-annotation-popover.tsx` | 颜色、备注、显式保存、两步删除 |
| `apps/web/src/components/shenlun/shenlun-annotation-header.tsx` | 「本题批注 n」与列表 |
| `apps/web/src/components/shenlun/hub-material-panel.tsx` | 作答页材料栏接入 |
| `apps/web/src/components/shenlun/hub-answer-workspace.tsx` | 按 `paperId/questionId` 创建 controller |
| `apps/web/src/components/tutorial/shenlun-guided-practice.tsx` | 方法论带做页材料接入 |
| `scripts/e2e-shenlun-annotation.ts` | 桌面/抽屉/移动/方法页/重叠/失效 E2E |
| `scripts/checks/shenlun-annotation.ts` | SLA-01..04 验证 |

## 5. 验证

```bash
node --test apps/web/src/lib/shenlun-annotation.test.ts
npm test
npm run typecheck
npm run build
npm run verify -- --only=SLA
npm run e2e:shenlun-annotation -- --base=http://127.0.0.1:3108 \
  --out=docs/evidence/m28/e2e.json
```

E2E 覆盖：

- 1440 aside 创建 → 刷新恢复 → 备注显式保存 → 两步删除；
- 仅本题可见：Q1 批注在 Q2 不显示，回 Q1 仍可见；
- 800 抽屉：底部条在视口内、宽度 ≤520；
- 390 移动：底部条贴边、无横向溢出；
- 方法论带做页与作答页按 `questionKey` 双向同步；
- 重叠批注不丢字；失效批注列表标「原文已更新」；
- localStorage 写入失败：内存态可读、材料栏警告可见、刷新后不保留；
- 0 console error / 0 4xx-5xx / 0 非 GET / 0 外部请求。

## 6. 已知限制

- 只存本机浏览器；换设备/换浏览器/清站点数据会丢失；
- 不支持跨段落选择；跨段选择不会创建批注；
- 批注不计入学习指标，也不进入现有「导出进度 JSON」；
- 原文大改且 quote 不再唯一时，批注会失效但备注仍保留；
- 高亮行内点击为鼠标/触摸交互；键盘用户可通过批注列表打开编辑；
- iOS Safari / Android Chrome 的长按选区长按手柄需真机再确认一次，当前 E2E 覆盖 Chromium 390/800/1440。

## 7. 与共享材料阅读器的关系（M63）

批注层现在挂在 `ShenlunMaterialReader` 上，带做页、作答页、方法工作台共用：

- 同一段只渲染一次；批注、焦点高亮、证据高亮共用同一 `<p>`；
- 保留 `data-shenlun-annotation-material` / `data-shenlun-annotation-paragraph`，
  以及旧的 `data-guided-paragraph`、`data-shenlun-evidence`、`data-shenlun-evidence-legend`
  兼容锚点，现有批注 E2E 不需要改选择器；
- 默认全文，本步焦点段落只做 accent 左线 + 浅底高亮，不再把正文裁成 1–2 段；
- 材料正文 14px / 28px，随阅读器 `--reader-scale` 缩放；批注 offset 仍按段落 `text` 的 UTF-16 下标计算，
  与渲染字号无关；
- 窄屏「看材料 / 本步作答」双标签切换时，选区/浮层随材料一起隐藏；切回材料后仍可继续批注。
