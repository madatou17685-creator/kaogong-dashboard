# 言语理解精读增强层（M43）

来源：本地 PDF《张弓言语“十二箭”》笔记 1–12，仅个人本地学习，不公开、不分发、不商用。
短摘录上限 80 字，只做“原话锚点”；完整上下文仍看同页 `pdf-page` 原稿扫描。

## 文件约定

- `manifest.json`：页面增强文件名字符串数组；缺省时读取目录下全部 `*.json`。
- `{pageId}.json`：`{ pageId, operations: [...] }`。
- 只允许写“已有页面”的增强；不能新建页面。
- 目标 block 不存在、`replace` 改 id、`update` 改 id/type 都会让构建失败。

## 内容规则

1. 每个增强页至少 1 个 `source-compare` + 1 个 `step-drill`。
2. `source-compare.quotes[].page` 用**印刷页码**（与 `pdf-page.pageNumber` 同口径），且必须在 `source-pages.json` 里。
3. `sourceBlockId` 必须指向本页 `pdf-page`；不伪造链接。
4. 引文逐字对照原稿图；OCR 只用于定位，不把“的/钓、己/已”等错字带进引文。
5. 不改已有题目的 `id` / `answer`；只追加 `analysis`、`hintTerms`、`source` 页码。
6. 新增 `argument-structure` 使用 `roleSet: "passage"`；角色只限 `topic/background/problem/solution/conclusion/example/explanation/parallel`。

## 当前批次

第 1–3 箭 8 页；第 4–12 箭按同一模板在后续批次追加。
