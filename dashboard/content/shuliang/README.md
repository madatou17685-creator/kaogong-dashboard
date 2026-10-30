# 数量关系（小P）· 本地内容（M17.0）

> 来源：小P 27 数量关系理论课笔记（13 册 + 3 份讲义 + 1 份课后解析）。
> 用途：**仅个人本地学习**，不公开、不分发、不商用、不部署公网。
> 版权归原作者 / 机构所有；授权或条款变化时删除整个 `content/shuliang/` 目录。

## 页码与参考文件

- `source-pages.json` 只覆盖 **13 份笔记的 144 页**，页码为 13 册累计页序 1–144。
- 3 份讲义是干净讲义，只用于第 1/3/4 讲文字校对；有 `7070` / `1212` 这类文字层伪影，不能直接粘贴。
- 课后作业解析只有答案+解析，没有题干/选项，只作校对，不做题卡。
- 页脚 OCR 只做抽样；`footerMismatches` 均带 reason，成页一律以累计页序为准。

## 17 个源文件 sha256

| 文件 | 角色 | 页数 | 字节 | sha256 |
|---|---|---:|---:|---|
| 数量关系1.pdf | notes | 11 | 6780667 | `17b675027b4b6fcd19ac8c7824faeb22aecead9ec7af308ee51945cb236efeb8` |
| 数量关系2.pdf | notes | 11 | 6603541 | `32a377b46b7ebc28afa90e65f9119ab4a08d2d17e8110166618209f274ac5c25` |
| 数量关系3.pdf | notes | 7 | 1430677 | `42298ba514033a2965edf9432ef197851cfe95d64ece6eb5447cbea00c9e7612` |
| 数量关系4.pdf | notes | 10 | 5500541 | `c53666b19e8334d92bd4c3233f5b8e3cad0916e10dc82f51fc80a776e8eedab8` |
| 数量关系5.pdf | notes | 10 | 5488731 | `ca784cce0bc9cb8d86a5933c542c98245e6d01750fb7e5771cafeba555cfa4d4` |
| 数量关系6.pdf | notes | 12 | 6384238 | `0b2cf4f43b56f4af4a5410f91586e92614fbdcb43676a42c122474fb250ddf3b` |
| 数量关系7.pdf | notes | 10 | 5463468 | `96dc749a51e641cce2f08885760c58783160f89b10c225502d39c84f056561bd` |
| 数量关系8.pdf | notes | 14 | 9974132 | `1009985cc6ef930bbdc2d19f1dd65002bd31492af99e874ce9d890b313bb3f44` |
| 数量关系9.pdf | notes | 13 | 6895504 | `b2ad48df63da0ac8de276f502a76f51032903e22b57ae23b6b126d02e748b4a6` |
| 数量关系10.pdf | notes | 8 | 4751861 | `6ea6b3c9b79774c402fdb025c8789c8d8282721f155b71b13b57cab7f8b83e56` |
| 数量关系11.pdf | notes | 10 | 4394836 | `179679123d69d7e58edeaf545bd813b175db29898d056b7d9350435bded06e0c` |
| 数量关系12.pdf | notes | 15 | 6842911 | `c036f5256050e523933b181dbe51011130b66a03bbea4121539910b3bdab7580` |
| 数量关系13.pdf | notes | 13 | 6841315 | `b34a16f40e6d0814b2f47ce013b46992a54e600278f7616261c042bf7829b01f` |
| 讲义/第一课-方程思想.pdf | lecture | 11 | 1258412 | `56dbe48a909cbc82a0717a539ef9cb147312a84d7b4673ac96454ddba09cce4b` |
| 讲义/第三课-经济利润.pdf | lecture | 7 | 958772 | `5587582514d53dda70caa9cb5cd3c181ba24c472e299576bbaae70c1757625bc` |
| 讲义/第四课-工程效率.pdf | lecture | 10 | 992721 | `693603a32f2a8e89550dac7ec0876eafc36b2dfd9ad3142c2586272069e003ee` |
| 课后作业解析/方程问题课后作业参考答案与解析.pdf | homework-analysis | 3 | 1077977 | `0428647ee8a61f3511e717e8c6d77563dceb472d541a8515c7ac2dd22dd4aa99` |

合计 17 个文件：笔记 144 页 + 参考 31 页。

## 144 页 → 13 讲

| 讲 | 主题 | 原稿页 | 页数 |
|---:|---|---:|---:|
| 1 | 方程思维 | 1–11 | 11 |
| 2 | 和差倍比 | 12–22 | 11 |
| 3 | 经济利润 | 23–29 | 7 |
| 4 | 工程问题 | 30–39 | 10 |
| 5 | 行程问题（一） | 40–49 | 10 |
| 6 | 行程问题（二） | 50–61 | 12 |
| 7 | 溶液问题 | 62–71 | 10 |
| 8 | 最值问题 | 72–85 | 14 |
| 9 | 排列组合（一） | 86–98 | 13 |
| 10 | 排列组合（二） | 99–106 | 8 |
| 11 | 排列组合（三） | 107–116 | 10 |
| 12 | 概率问题 | 117–131 | 15 |
| 13 | 周期问题 | 132–144 | 13 |

## 目录

- `source/`：17 个源 PDF 只读副本（不提交）
- `source.json`：sha256 / 字节 / 页数 / 角色
- `source-pages.json`：144 页映射（不提交）
- `audit.json`：缺失、OCR 失败、页脚核对（不提交）
- `assets/{sha256}.jpg`：250dpi 原稿页（不提交）
- `ocr/pNNN.json`：Vision OCR（不提交）
- `question-inventory.json`：pp.1–39 题目总表
- `src/`：作者稿（`git add -f`）
- `pages/`、`outline.json`、`manifest.json`：构建产物（不提交）

## 重跑

```bash
npm run tutorial:audit:shuliang -- --check
npm run tutorial:audit:shuliang              # 渲染缺失页
npm run tutorial:audit:shuliang -- --from 1 --to 39
```

当前：144 页 / 0 缺失 / 0 OCR 空页。

## M17.2 试点结果

- 已导入 **15 / 48 页**（第 1–4 讲；c1-p0～p4、c2-p1～p3、c3-p1～p3、c4-p1～p4）。
- 内容块 **202** / 互动例题 **49** / 原稿 `pdf-page` **39**（pp.1–39 各一次）/ 公式 14 / 表 1 / 图 39。
- `question-inventory.json`：pp.1–39 共 **87 条记录 / 86 个不同例**（49 导入 + 37 保留，其中 1 条 needs-review；另 1 条 p39 重复）。
- **needs-review 1 条**：p2 夜光灯。印刷解析写「选择 B」，但 B=31 不是 4 的倍数，复算 A=32，手写批注也标 A；按规则未导入、未猜。
- 验收：`tutorial:verify` 17/17（partial 15/48）；`verify --only=SL` 22/22；全量 `verify` 245/245；响应式 45/45；抽检 20/20。
