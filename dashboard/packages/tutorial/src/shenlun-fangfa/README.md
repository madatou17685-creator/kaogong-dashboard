# 申论方法论教程（shenlun-fangfa）

第 8 个教程：**方法论教程**，与《申论 · 2025 江苏 A 卷》真题练习卷分开。

- 路由：`/tutorials/shenlun-fangfa`、`/tutorials/shenlun-fangfa/[pageId]`
- 注册：`packages/tutorial/src/registry.ts`（`moduleName: null`，无行测报告树）
- 内容源：本目录 `course.ts`（唯一事实来源，入库）
- 生成物：`dashboard/content/shenlun-fangfa/`（gitignored，可随时再生）
- 页面 id：`slm-01` … `slm-17`，不随标题变化

## 当前进度

M18.5d 已完成；M19.3 / M19.4 内容打磨已完成；M26 大作文升级完成：
**4 章 / 17 页 / 173 块 / 19 道自测**全部落盘，
`tutorial:verify --tutorial shenlun-fangfa` **17/17（无 partial）**。

| 阶段 | 章节 | 页面 | 自测 | 状态 |
|---|---|---|---:|---|
| M18.5a | 一 通用方法 | `slm-01` 导览、`slm-02` 底层、`slm-03` 审题、`slm-04` 阅读、`slm-05` 作答铁律 | 3 | ✅ |
| M18.5b | 二 小题方法 | `slm-06`～`slm-10` | 5 | ✅ |
| M18.5c | 三 大作文 / 四 训练闭环 | `slm-11`～`slm-17` | 5 | ✅ |
| M18.5d | 校验、路由、文档与全量验收 | `SLM-01～18` | — | ✅ SLM 18/18 |
| M19.3 | 打磨 `slm-01`～`slm-09` | 真题题干 / 材料 / 参考答案示范 | 0（新增） | ✅ |
| M19.4 | 打磨 `slm-10`～`slm-15` | 双视角 + Q4 五维映射 | +3 | ✅ SLM 18/18（16 道自测） |
| M26 | 大作文方法升级 | 关键词定位 / 标题三方案 / 找分论点 4 步 / 三句式 / 事例四要素 / 结尾模板 / 7 天计划 | +3 | ✅ 19 道自测 |

## 内容口径（硬规则）

来源：本地申论方法笔记（小马哥 / 白鹭 / 袁东体系）、《27 袁东大作文专项班复盘笔记》与 shared references，只读参考、全部改写，不整体复制。

- **✅ 已证实** → 写成规则：题干四要素、加分制与采分点覆盖法、8 类信号词、总分留总 / 并分全留或全丢、归纳概括不写总括句、综合分析必须有总括句、概括词来自材料、作答 7 条铁律、对策三来源。
- **⚠️ 待验证** → 标「参考」：就近合并、自拟概括词、条件 / 假设关系、公文五把钥匙。不得写成硬性判据。
- **❌ 未复现 / 已证伪** → 只进「常见误区」并明确「不作为规则」：3W 十六字方针、按领域归类、字数 85%–95%、第一句必须总括句。
- **自测**：`source: "本教程自测"`、`isRealQuestion: false`、`wrongNotebookEligible: false`；每题 4 个选项、答案唯一、`answer ∈ options[].key`；题干不出现「真题 / 官方答案」。
- **CTA**：`cta-panel.actions[].targetPageId` 只能指向本教程 outline 内页面；目标页未创建前不提前写。

## 构建与校验

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"

npm run tutorial:build:shenlun-fangfa          # 生成 pages / outline / manifest
npm run tutorial:build:shenlun-fangfa -- --dry-run
npm run tutorial:verify -- --tutorial shenlun-fangfa
npm test                                       # 含 build.test.ts
npm run typecheck
```

17 页 / 4 章 / 19 道自测的完整性由 `SLM-18` 检查；M18.5d 已接入
`npm run verify -- --only=SLM`（25/25），正式验收不再允许 partial 或 skip。
M19.4 把 SLM-18 的自测期望数从 13 改为 16；M26 再改为 19，
其余 SLM-01～17 与断言 id / 顺序不变。

## 文件职责

| 文件 | 职责 |
|---|---|
| `course.ts` | 唯一内容源：章 → 页 → 块 |
| `build.ts` | 纯函数：展开页序、生成 outline、校验不变量 |
| `build.test.ts` | `node:test`：页序、id、自测、CTA、表格、负例 |
| `README.md` | 本文件 |

构建脚本在 `dashboard/scripts/build-shenlun-fangfa.ts`，只负责 IO。
