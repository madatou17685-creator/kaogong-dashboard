# 申论方格布局引擎（移植）

> 上游：<https://github.com/Murphy3569/shenlun-answer-sheet>
> 固定 commit：`08c3a63ebfb0506a22c96b972d84496bf49b855a`
> 上游许可：MIT（见同目录 `LICENSE`，版权归 Murphy 所有）
> 移植日期：2026-11-01（M18.2）

本目录只保留「逻辑文本 → Token → Row/Cell → Page/Panel」所需的纯 TypeScript
文件。它零依赖、零 DOM，可以同时被浏览器组件与 `node:test` 使用。

## 1. 上游文件清单与本地改动

| 上游路径 | 本地文件 | 本地改动 |
|---|---|---|
| `src/layout/types.ts` | `types.ts` | 无 |
| `src/layout/punctuationRules.ts` | `punctuationRules.ts` | 仅相对 import 补 `.ts` 扩展名 |
| `src/layout/numberRules.ts` | `numberRules.ts` | 仅相对 import 补 `.ts` 扩展名 |
| `src/layout/lineBreakRules.ts` | `lineBreakRules.ts` | 仅相对 import 补 `.ts` 扩展名 |
| `src/layout/cellAllocator.ts` | `cellAllocator.ts` | 仅相对 import 补 `.ts` 扩展名 |
| `src/layout/tokenizer.ts` | `tokenizer.ts` | 仅相对 import 补 `.ts` 扩展名 |
| `src/layout/profile.ts` | `profile.ts` | 仅相对 import 补 `.ts` 扩展名 |
| `src/layout/layoutEngine.ts` | `layoutEngine.ts` | 仅相对 import 补 `.ts` 扩展名 |
| `src/layout/index.ts` | `index.ts` | 补 `.ts`；移除 `caret.ts` 的导出 |
| `src/layout/testUtils.ts` | `testUtils.ts` | 仅相对 import 补 `.ts` 扩展名 |
| `src/layout/tokenizer.test.ts` | `tokenizer.test.ts` | vitest → `node:test` + `./expect.ts` |
| `src/layout/layoutEngine.test.ts` | `layout-engine.test.ts` | 同上；只移植排版相关用例，另加分页用例 |
| `src/layout/configSwitches.test.ts` | `config-switches.test.ts` | 同上 |
| `src/layout/regressions.test.ts` | `regressions.test.ts` | 同上；去掉依赖未移植模块的两个 describe |
| `src/layout/invariants.test.ts` | `invariants.test.ts` | 同上 |
| `LICENSE` | `LICENSE` | 原样复制 |

本地适配（不改变行为）：

- 上游未启用 `noUncheckedIndexedAccess`，本仓库启用了。为通过严格类型检查，
  在「循环边界已保证下标有效」的读取处补了非空断言（如 `text[i]!`、`group[i]!`）；
  运行期语义与上游完全一致，没有新增 `any`。

本地新增：

| 文件 | 作用 |
|---|---|
| `expect.ts` | vitest 匹配器 → `node:assert` 的最小适配层，仅测试使用 |

## 2. 明确没有移植的部分

- `src/layout/caret.ts` 与 `caret.test.ts`：本项目用原生 `textarea`，方格只做预览，
  不做 caret → cell 映射，也不做格内直接编辑。
- `src/App.tsx`、`src/components/**`：React 应用、`EditorSurface`、`SheetView`、
  字形测量与测试。
- `src/document/**`：文档模型（段落样式、块增删）。
- `src/export/**`：PDF / DOCX 导出与字体字符集检查。
- `src/assets/NotoSerifSC.subset.ttf`、`LICENSES/OFL-NotoSerifSC.txt`：字体不移植，
  页面使用系统字体。
- `avoidance.test.ts` 的性能断言与真实语料密度测试：本次只保留规则断言，
  语料/性能验收放在本项目自己的 E2E 与人工检查里。
- Vitest、Vite、jsdom 及任何 React 测试依赖：一律不安装。

## 3. MIT 义务

- 本目录保留上游 `LICENSE` 全文与版权声明（Copyright (c) 2026 Murphy）。
- 本目录所有文件都是上游文件的副本或衍生（测试框架适配），未改变排版规则语义。
- 对外文档（`docs/shenlun-module.md`）标注来源、commit 与「仅移植布局逻辑」。

## 4. 规则口径

引擎实现的是「常见方格纸书写约定」，不是任何一年官方答题纸或阅卷计字标准：

- 汉字 1 格；普通标点 1 格；破折号 / 省略号 2 格，行末只剩 1 格时压缩进 1 格。
- 阿拉伯数字两两一格（`2026 → [20][26]`），英文两个字母一格。
- 句末 / 句内点号禁止行首，闭符号禁止行首，开符号禁止行尾；
  行末标点默认与前字挤占同格。
- 复合标点（`：“`、`。”`、`？！”` 等）按上游表占 1–2 格。
- 序号（`1、`、`一、`、`1.`、`（1）`）在行首/句首时收尾符号与序号体共格。

页面常驻说明必须保留：

> 方格用于篇幅练习；规则包含常见书写约定，不代表当年官方答题纸或阅卷计字标准。

## 5. 测试

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"
node --test packages/tutorial/src/shenlun-layout/*.test.ts
```

覆盖：数字分组、标点避头尾与挤占/压缩、换行、容量与溢出、分页、
配置开关、回归用例、固定种子不变量（200 组）。
