# content-patches · 内容补丁层

> 用途：资料分析（`ziliaofenxi`）是远程导入链路，`npm run tutorial:import -- --all`
> 会重写 `content/ziliaofenxi/pages/`。本目录保存“导入后需要重放的内容修复”，
> 让修复可审计、可回退，且不会被下一次导入冲掉。

**本地个人学习用途**：补丁内容仅用于本机学习，不公开、不分发、不商用。
来源与修改原因见 `docs/evidence/m33/content-qa.md` 与同目录审计 CSV。

## 目录

```text
content-patches/
├── README.md
└── ziliaofenxi/
    ├── manifest.json          # 页面补丁文件名数组，按顺序应用
    └── <pageId>.json          # 一页一个补丁文件
```

## 补丁文件格式

```json
{
  "pageId": "ziliaofenxi-c19-p1",
  "patches": [
    {
      "blockId": "c19-p1-basic-different-side",
      "set": {
        "options": [
          { "key": "A", "text": [{ "text": "左边更大" }] },
          { "key": "B", "text": [{ "text": "右边更大" }] }
        ],
        "answer": "A",
        "source": "讲义练习·分数比较",
        "isRealQuestion": false
      }
    }
  ]
}
```

规则：

- `set` 按**顶层字段整体替换**，不做深层 merge：
  - `options` 整个数组替换；
  - `analysis` / `items` / `rows` 整个数组替换；
  - 只想删字段用 `unset`。
- `unset` 是字段名数组，例如 `"unset": ["reviewOf"]`。
- 目标 block 不存在 → 直接失败，不静默跳过。
- 先校验全部页面/补丁，再一次性写盘；失败不会留下半套补丁。
- 重复应用结果一致（幂等）。
- `manifest.json` 里的文件名顺序就是应用顺序；一页一个文件。

## 命令

```bash
npm run tutorial:patch -- --tutorial ziliaofenxi --check    # 只校验目标/格式
npm run tutorial:patch -- --tutorial ziliaofenxi --dry-run  # 打印将改字段
npm run tutorial:patch -- --tutorial ziliaofenxi            # 写盘
```

## 导入集成

`scripts/import-ziliaofenxi.ts` 在写完所有页面后、写 `manifest.json` 前调用补丁层：

```text
tutorial:import --all
  → 抓取并写 pages/
  → applyContentPatches("ziliaofenxi")
  → 复算 counts / hashes 并写 manifest.json
```

- 补丁失败 → 导入非零退出，不带着未打补丁的页面继续写 manifest。
- `--no-patch` 仅用于调试，正常 `--all` 必须自动应用。
- `tutorial:verify` 的 TUT-18/19/20/21/22 是最终安全网：忘了 patch 会失败。

## 回退

回退某条内容修复：删除对应 patch 条目 → 重新 `tutorial:patch`；
或回退 patch 文件与 manifest 条目后重新导入。不要直接改 `pages/`。
