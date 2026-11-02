# 速算 PDF 提取器（M20 SS1）

`extract.py` 用 PyMuPDF 读取四海速算 61/62 期的作业与答案 PDF，按坐标配对后输出：

```text
content/suansuan/raw/raw.json      # 28 套 × 47 题 + 答案 key（含 page/y/x 证据）
content/suansuan/raw/issues.json   # errors / warnings；有 error 时退出码 1
```

## 依赖

- Python 3.9+（本机实测 3.9.6）
- PyMuPDF（`fitz`，本机实测 1.26.5）
- 只用在构建期，**不写进 `package.json`**。

`python3 -I` 会忽略 user-site；脚本内做兜底：

```python
try:
    import fitz
except ImportError:
    import site, sys
    sys.path.append(site.getusersitepackages())
    import fitz
```

安装（本机）：

```bash
python3 -m pip install --user pymupdf
```

## 用法

```bash
cd "/Users/faust/Documents/考公必胜！/dashboard"

python3 -I scripts/lib/suansuan/extract.py \
  --source "content/suansuan/source" \
  --out "content/suansuan/raw"

# 也可以直接指向原始资料目录
python3 -I scripts/lib/suansuan/extract.py \
  --source "/Users/faust/Downloads/考公资料/速算练习" \
  --out "/tmp/suansuan-raw"
```

通常由 `npm run suansuan:build -- --source "…"` 调用，不需要手动跑。

退出码：`0` 成功；`1` 结构/配对错误（仍写 raw/issues）；`2` PyMuPDF 缺失或参数错误。

## 版式与配对规则

源 PDF 的实际版式与任务书文字有几处差异，提取器按 **PDF 实际坐标**实现：

| 分节 | 作业 PDF 实际版式 | 答案 PDF 实际版式 |
|---|---|---|
| 练习一 求和 | 1 行 `题干 求和` + 8 个数，拆 4+4 | 题干 8 个数，下一行 2 个答案 |
| 练习一 减法 | 1 行 4 组 `a － b` | 题干 8 个数，下一行 4 个答案 |
| 练习一 乘法 | 2 行 × 4 组 `a × p%` | 每行题干 8 个值，下一行 4 个答案 |
| 练习二 除法 | **2 列 × 7 行**分式 | 2 列 × 7 行分式，答案在分式右侧的 y 带内 |
| 练习二 比较 | **2 列 × 2 行**，每题“分子行 + 分母行” | 4 个 `<`/`>` 在分子/分母行之间 |
| 练习三 假设分配 | 5 行 × 3 组 `B R` | 每行题干后 1 行 6 个整数 `A1 X1 A2 X2 A3 X3` |

坐标规则：

- `page.get_text("words")`，按 y 聚类（容差 2pt），行内按 x 排序。
- 只保留字号 <13pt 的 word；答案页 13.9pt 是“分配树”注记，16.2pt 是标题。
- 相邻、同高、间隙 ≤0.6pt 的数字 token 合并。例：61 期作业十二第 2 页把 `34303` 拆成 `3430` + `3`，不合并会少一位。
- 全角 `－`、`％`、`．`、`，` 与全角数字统一转半角。
- 分母为 0、比较两边相等、行数/列数不符、答案行歧义 → 写 `issues.errors` 并退出 1，不静默猜。
- 不做 OCR；所有源 PDF 都有文本层。

## raw.json 形状

```jsonc
{
  "schemaVersion": 1,
  "sourceRoot": "/…/content/suansuan/source",
  "sets": [
    {
      "cohort": 61,
      "assignment": 1,
      "workbook": { "path": "61期/题本/…-作业.pdf", "pdfPages": [3, 4] },
      "answer": { "path": "61期/答案/速算练习1.pdf", "pdfPages": [1, 2] },
      "questions": {
        "sum": [{ "operands": [592, 7742, 9200, 5388], "evidence": { "page": 3, "y": 150.1, "x": [...] } }],
        "subtract": [{ "left": 636, "right": 380 }],
        "multiply": [{ "base": 696, "ratePct": 12.8 }],
        "divide": [{ "numerator": 117, "denominator": 881 }],
        "compare": [{ "left": { "numerator": 165, "denominator": 5284 }, "right": { "numerator": 65, "denominator": 2010 } }],
        "assume": [{ "current": 4971, "ratePct": 8.8 }]
      },
      "keys": {
        "sum": [{ "value": 22922, "operands": [...], "evidence": {...} }],
        "divide": [{ "numerator": 117, "denominator": 881, "valuePct": 13.28, "evidence": {...} }],
        "compare": [{ "left": {...}, "right": {...}, "symbol": "<", "evidence": {...} }],
        "assume": [{ "current": 4971, "ratePct": 8.8, "a": 4569, "x": 402, "evidence": {...} }]
      }
    }
  ]
}
```

- 62 期作业十三没有答案 PDF：`answer: null`、`keys: null`，由 TS 构建器标 `missing`/`computed`。
- 每套题量固定：2 / 4 / 8 / 14 / 4 / 15；任何不符都由提取器或 TS 构建器拒绝。
