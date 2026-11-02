#!/usr/bin/env python3
"""四海速算 61/62 期 PDF 提取器（M20 SS1）。

只依赖 PyMuPDF（fitz），不做 OCR。读取作业 PDF 与答案 PDF，按坐标配对，
输出 content/suansuan/raw/raw.json 与 issues.json。

用法：
  python3 -I scripts/lib/suansuan/extract.py \
    --source "content/suansuan/source" \
    --out "content/suansuan/raw"

退出码：
  0 成功（issues.errors 为空）
  1 结构/配对错误（仍写 raw.json / issues.json，便于诊断）
  2 PyMuPDF 缺失或参数错误
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
from typing import Any, Callable, Dict, List, Optional, Sequence, Tuple

try:
    import fitz  # type: ignore
except ImportError:  # pragma: no cover - 依赖本机 user-site
    import site

    sys.path.append(site.getusersitepackages())
    try:
        import fitz  # type: ignore
    except ImportError:
        print(
            "缺少 PyMuPDF。请先安装：python3 -m pip install --user pymupdf",
            file=sys.stderr,
        )
        sys.exit(2)

# 源里有部分 PDF 缺少 ExtGState GS12，MuPDF 会打印非致命告警；提取不依赖该资源。
try:
    fitz.TOOLS.mupdf_display_errors(False)
except Exception:  # pragma: no cover - 不同 PyMuPDF 版本 API 差异
    pass

NUM = re.compile(r"^-?\d+(?:\.\d+)?$")
INT = re.compile(r"^-?\d+$")
PCT = re.compile(r"^-?\d+(?:\.\d+)?%$")

CN_NUMBERS = {
    "一": 1,
    "二": 2,
    "三": 3,
    "四": 4,
    "五": 5,
    "六": 6,
    "七": 7,
    "八": 8,
    "九": 9,
    "十": 10,
    "十一": 11,
    "十二": 12,
    "十三": 13,
    "十四": 14,
}

FULLWIDTH = str.maketrans(
    {
        "－": "-",
        "％": "%",
        "．": ".",
        "，": ",",
        "　": " ",
        "０": "0",
        "１": "1",
        "２": "2",
        "３": "3",
        "４": "4",
        "５": "5",
        "６": "6",
        "７": "7",
        "８": "8",
        "９": "9",
    }
)


class ExtractError(Exception):
    def __init__(
        self,
        message: str,
        page: Optional[int] = None,
        row: Optional[int] = None,
        column: Optional[int] = None,
        raw: Optional[Sequence[str]] = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.page = page
        self.row = row
        self.column = column
        self.raw = list(raw) if raw is not None else None


def norm(text: str) -> str:
    return text.translate(FULLWIDTH).strip()


def is_num(text: str) -> bool:
    return bool(NUM.match(text))


def is_int(text: str) -> bool:
    return bool(INT.match(text))


def is_pct(text: str) -> bool:
    return bool(PCT.match(text))


def as_int(text: str) -> int:
    return int(text)


def as_float(text: str) -> float:
    return float(text)


def pct_value(text: str) -> float:
    return float(text[:-1])


def row_words(page: Any) -> List[Dict[str, Any]]:
    """取字号 <13pt 的 words；13.9pt 是答案页的分配树注记，16.2pt 是标题。"""
    result: List[Dict[str, Any]] = []
    for item in page.get_text("words"):
        x0, y0, x1, y1, text, _block, _line, _word = item
        text = norm(text)
        height = float(y1 - y0)
        if height >= 13.0:
            continue
        result.append(
            {
                "x0": float(x0),
                "x1": float(x1),
                "y0": float(y0),
                "y1": float(y1),
                "h": height,
                "t": text,
            }
        )
    return result


def cluster_rows(words: Sequence[Dict[str, Any]], tol: float = 2.0) -> List[Dict[str, Any]]:
    rows: List[Dict[str, Any]] = []
    for word in sorted(words, key=lambda w: (round(w["y0"], 2), w["x0"])):
        for row in rows:
            if abs(row["y"] - word["y0"]) <= tol:
                row["words"].append(word)
                break
        else:
            rows.append({"y": word["y0"], "words": [word]})
    for row in rows:
        row["words"].sort(key=lambda w: w["x0"])
        row["words"] = merge_tokens(row["words"])
    return sorted(rows, key=lambda r: r["y"])


def merge_tokens(words: Sequence[Dict[str, Any]]) -> List[Dict[str, Any]]:
    merged: List[Dict[str, Any]] = []
    for word in words:
        if merged:
            prev = merged[-1]
            gap = word["x0"] - prev["x1"]
            same_height = abs(word["h"] - prev["h"]) <= 0.6
            join = (
                gap <= 0.6
                and same_height
                and (
                    (is_num(prev["t"]) and is_num(word["t"]))
                    or (is_num(prev["t"]) and word["t"] == "%")
                    or (
                        prev["t"] == "-"
                        and (is_num(word["t"]) or is_pct(word["t"]))
                    )
                )
            )
            if join:
                prev["t"] = prev["t"] + word["t"]
                prev["x1"] = word["x1"]
                prev["merged"] = True
                continue
        merged.append(dict(word))
    return merged


def evidence(row: Dict[str, Any], page_no: int) -> Dict[str, Any]:
    return {
        "page": page_no,
        "y": round(row["y"], 1),
        "x": [round(w["x0"], 1) for w in row["words"] if is_num(w["t"]) or is_pct(w["t"])],
    }


def values(row: Dict[str, Any]) -> List[str]:
    return [w["t"] for w in row["words"] if is_num(w["t"]) or is_pct(w["t"])]


def numbers(row: Dict[str, Any]) -> List[Dict[str, Any]]:
    return [w for w in row["words"] if is_num(w["t"])]


def percents(row: Dict[str, Any]) -> List[Dict[str, Any]]:
    return [w for w in row["words"] if is_pct(w["t"])]


def row_has(row: Dict[str, Any], text: str) -> bool:
    return any(w["t"] == text for w in row["words"])


def row_contains(row: Dict[str, Any], text: str) -> bool:
    return any(text in w["t"] for w in row["words"])


def find_row(
    rows: Sequence[Dict[str, Any]],
    predicate: Callable[[Dict[str, Any]], bool],
    label: str,
) -> Dict[str, Any]:
    for row in rows:
        if predicate(row):
            return row
    raise ExtractError(f"未找到 {label}")


def next_numeric_row(
    rows: Sequence[Dict[str, Any]],
    start: int,
    count: int,
    *,
    allow_percent: bool = False,
    stop_at_question: bool = True,
) -> Tuple[Dict[str, Any], int]:
    for index in range(start, len(rows)):
        row = rows[index]
        if stop_at_question and row_has(row, "题干"):
            break
        if row_has(row, "×"):
            continue
        selected = values(row)
        if len(selected) != count:
            continue
        if not allow_percent and any("%" in value for value in selected):
            continue
        return row, index
    raise ExtractError(f"从第 {start} 行起未找到 {count} 个数值的答案行")


def parse_cn_assignment(title: str) -> int:
    match = re.search(r"速算单项作业(.+)$", title)
    if not match:
        raise ExtractError(f"标题不是速算单项作业：{title}")
    suffix = match.group(1).strip()
    if suffix.isdigit():
        value = int(suffix)
    else:
        value = CN_NUMBERS.get(suffix, 0)
    if not 1 <= value <= 14:
        raise ExtractError(f"无法识别作业序号：{title}")
    return value


def parse_workbook_a(
    rows: Sequence[Dict[str, Any]], page_no: int
) -> Tuple[int, Dict[str, List[Dict[str, Any]]]]:
    title_row = find_row(
        rows, lambda row: any(w["t"].startswith("速算单项作业") for w in row["words"]), "作业标题"
    )
    title = next(
        w["t"] for w in title_row["words"] if w["t"].startswith("速算单项作业")
    )
    assignment = parse_cn_assignment(title)

    try:
        sec2 = next(
            i for i, row in enumerate(rows) if row_contains(row, "【练习二】")
        )
        cmp_title = next(
            i for i, row in enumerate(rows) if row_contains(row, "比较分数大小")
        )
    except StopIteration as exc:
        raise ExtractError("缺少【练习二】或比较分数大小标题") from exc

    basic_rows = rows[:sec2]
    sum_row = find_row(basic_rows, lambda row: row_has(row, "求和"), "求和行")
    sum_values = values(sum_row)
    if len(sum_values) != 8:
        raise ExtractError(
            f"求和行应有 8 个数，实际 {len(sum_values)}",
            page=page_no,
            raw=sum_values,
        )
    sums = [
        {
            "operands": [as_int(v) for v in sum_values[i * 4 : (i + 1) * 4]],
            "evidence": {
                "page": page_no,
                "y": round(sum_row["y"], 1),
                "x": [round(w["x0"], 1) for w in numbers(sum_row)],
            },
        }
        for i in range(2)
    ]

    sub_row = find_row(
        basic_rows,
        lambda row: sum(1 for w in row["words"] if w["t"] == "-") >= 4,
        "减法行",
    )
    sub_values = values(sub_row)
    if len(sub_values) != 8:
        raise ExtractError(
            f"减法行应有 8 个数，实际 {len(sub_values)}",
            page=page_no,
            raw=sub_values,
        )
    subtracts = [
        {
            "left": as_int(sub_values[i]),
            "right": as_int(sub_values[i + 1]),
            "evidence": {
                "page": page_no,
                "y": round(sub_row["y"], 1),
                "x": [round(w["x0"], 1) for w in numbers(sub_row)],
            },
        }
        for i in range(0, 8, 2)
    ]

    mul_rows = [row for row in basic_rows if sum(1 for w in row["words"] if w["t"] == "×") >= 4]
    if len(mul_rows) != 2:
        raise ExtractError(f"乘法行应为 2 行，实际 {len(mul_rows)}", page=page_no)
    multiplies: List[Dict[str, Any]] = []
    for mul_row in mul_rows:
        mul_values = values(mul_row)
        if len(mul_values) != 8:
            raise ExtractError(
                f"乘法行应有 8 个值，实际 {len(mul_values)}",
                page=page_no,
                raw=mul_values,
            )
        for i in range(0, 8, 2):
            multiplies.append(
                {
                    "base": as_int(mul_values[i]),
                    "ratePct": pct_value(mul_values[i + 1]),
                    "evidence": {
                        "page": page_no,
                        "y": round(mul_row["y"], 1),
                        "x": [round(w["x0"], 1) for w in numbers(mul_row)],
                    },
                }
            )

    division_rows = rows[sec2 + 1 : cmp_title]
    fraction_rows = [
        row
        for row in division_rows
        if len(numbers(row)) == 2 and len(percents(row)) == 0
    ]
    if len(fraction_rows) != 14:
        raise ExtractError(
            f"除法应有 14 行分式，实际 {len(fraction_rows)}", page=page_no
        )
    divides: List[Dict[str, Any]] = []
    for i in range(0, len(fraction_rows), 2):
        num_row = fraction_rows[i]
        den_row = fraction_rows[i + 1]
        if not 10 <= den_row["y"] - num_row["y"] <= 18:
            raise ExtractError(
                f"除法分子/分母行距异常：{num_row['y']} → {den_row['y']}",
                page=page_no,
            )
        num_values = [as_int(w["t"]) for w in numbers(num_row)]
        den_values = [as_int(w["t"]) for w in numbers(den_row)]
        for column in range(2):
            divides.append(
                {
                    "numerator": num_values[column],
                    "denominator": den_values[column],
                    "evidence": {
                        "page": page_no,
                        "y": round(num_row["y"], 1),
                        "x": [
                            round(num_row["words"][column]["x0"], 1),
                            round(den_row["words"][column]["x0"], 1),
                        ],
                    },
                }
            )

    compare_rows = [
        row
        for row in rows[cmp_title + 1 :]
        if len(numbers(row)) == 4
    ]
    if len(compare_rows) != 4:
        raise ExtractError(
            f"比较题应有 4 行数字，实际 {len(compare_rows)}", page=page_no
        )
    compares: List[Dict[str, Any]] = []
    for i in range(0, len(compare_rows), 2):
        num_row = compare_rows[i]
        den_row = compare_rows[i + 1]
        if not 10 <= den_row["y"] - num_row["y"] <= 20:
            raise ExtractError(
                f"比较题分子/分母行距异常：{num_row['y']} → {den_row['y']}",
                page=page_no,
            )
        num_values = [as_int(w["t"]) for w in numbers(num_row)]
        den_values = [as_int(w["t"]) for w in numbers(den_row)]
        compares.append(
            {
                "left": {"numerator": num_values[0], "denominator": den_values[0]},
                "right": {"numerator": num_values[1], "denominator": den_values[1]},
                "evidence": {"page": page_no, "y": round(num_row["y"], 1)},
            }
        )
        compares.append(
            {
                "left": {"numerator": num_values[2], "denominator": den_values[2]},
                "right": {"numerator": num_values[3], "denominator": den_values[3]},
                "evidence": {"page": page_no, "y": round(num_row["y"], 1)},
            }
        )

    if len(divides) != 14 or len(compares) != 4:
        raise ExtractError(
            f"分题型计数不符：divide={len(divides)} compare={len(compares)}",
            page=page_no,
        )
    return assignment, {
        "sum": sums,
        "subtract": subtracts,
        "multiply": multiplies,
        "divide": divides,
        "compare": compares,
    }


def parse_workbook_b(
    rows: Sequence[Dict[str, Any]], page_no: int
) -> Dict[str, List[Dict[str, Any]]]:
    question_rows = [row for row in rows if row_has(row, "题干")]
    if len(question_rows) != 5:
        raise ExtractError(
            f"练习三应有 5 行题干，实际 {len(question_rows)}", page=page_no
        )
    assumes: List[Dict[str, Any]] = []
    for row in question_rows:
        selected = values(row)
        if len(selected) != 6:
            raise ExtractError(
                f"练习三题干应有 3 组 B/R，实际 {len(selected)} 个值",
                page=page_no,
                raw=selected,
            )
        for i in range(0, 6, 2):
            current = as_int(selected[i])
            rate = pct_value(selected[i + 1])
            if current <= 0:
                raise ExtractError(f"假设分配 B 必须 >0：{current}", page=page_no)
            if rate <= -100:
                raise ExtractError(f"假设分配 R 必须 >-100：{rate}", page=page_no)
            assumes.append(
                {
                    "current": current,
                    "ratePct": rate,
                    "evidence": {
                        "page": page_no,
                        "y": round(row["y"], 1),
                        "x": [round(w["x0"], 1) for w in numbers(row)],
                    },
                }
            )
    if len(assumes) != 15:
        raise ExtractError(f"练习三应有 15 题，实际 {len(assumes)}", page=page_no)
    return {"assume": assumes}


def parse_answer_a(
    rows: Sequence[Dict[str, Any]], page_no: int
) -> Dict[str, List[Dict[str, Any]]]:
    try:
        sum_index = next(
            i for i, row in enumerate(rows) if row_has(row, "求和")
        )
        sec2 = next(
            i for i, row in enumerate(rows) if row_contains(row, "练习二")
        )
        cmp_title = next(
            i for i, row in enumerate(rows) if row_contains(row, "比较分数大小")
        )
    except StopIteration as exc:
        raise ExtractError("答案第 1 页缺少求和/练习二/比较标题") from exc

    sum_question = rows[sum_index]
    sum_operands = values(sum_question)
    if len(sum_operands) != 8:
        raise ExtractError(
            f"答案求和题干应为 8 个数，实际 {len(sum_operands)}",
            page=page_no,
            raw=sum_operands,
        )
    sum_answer_row, _ = next_numeric_row(rows, sum_index + 1, 2)
    sum_answers = values(sum_answer_row)
    sum_keys = [
        {
            "value": as_int(sum_answers[i]),
            "operands": [as_int(v) for v in sum_operands[i * 4 : (i + 1) * 4]],
            "evidence": evidence(sum_answer_row, page_no),
        }
        for i in range(2)
    ]

    try:
        sub_index = next(
            i
            for i, row in enumerate(rows)
            if sum(1 for w in row["words"] if w["t"] == "-") >= 4
        )
    except StopIteration as exc:
        raise ExtractError("答案第 1 页缺少减法题干") from exc
    sub_operands = values(rows[sub_index])
    if len(sub_operands) != 8:
        raise ExtractError(
            f"答案减法题干应为 8 个数，实际 {len(sub_operands)}",
            page=page_no,
            raw=sub_operands,
        )
    sub_answer_row, _ = next_numeric_row(rows, sub_index + 1, 4)
    sub_answers = values(sub_answer_row)
    subtract_keys = [
        {
            "value": as_int(sub_answers[i // 2]),
            "operands": [
                as_int(sub_operands[i]),
                as_int(sub_operands[i + 1]),
            ],
            "evidence": evidence(sub_answer_row, page_no),
        }
        for i in range(0, 8, 2)
    ]

    mul_indices = [
        i
        for i, row in enumerate(rows)
        if sum(1 for w in row["words"] if w["t"] == "×") >= 4
    ]
    if len(mul_indices) != 2:
        raise ExtractError(
            f"答案乘法题干应为 2 行，实际 {len(mul_indices)}", page=page_no
        )
    multiply_keys: List[Dict[str, Any]] = []
    for mul_index in mul_indices:
        mul_operands = values(rows[mul_index])
        if len(mul_operands) != 8:
            raise ExtractError(
                f"答案乘法题干应为 8 个值，实际 {len(mul_operands)}",
                page=page_no,
                raw=mul_operands,
            )
        mul_answer_row, _ = next_numeric_row(rows, mul_index + 1, 4)
        mul_answers = values(mul_answer_row)
        for i in range(0, 8, 2):
            multiply_keys.append(
                {
                    "value": as_float(mul_answers[i // 2]),
                    "operands": [
                        as_int(mul_operands[i]),
                        pct_value(mul_operands[i + 1]),
                    ],
                    "evidence": evidence(mul_answer_row, page_no),
                }
            )

    division_rows = rows[sec2 + 1 : cmp_title]
    fraction_rows = [
        row
        for row in division_rows
        if len(numbers(row)) == 2 and len(percents(row)) == 0
    ]
    answer_rows = [
        row
        for row in division_rows
        if len(percents(row)) == 2 and len(numbers(row)) == 0
    ]
    if len(fraction_rows) != 14 or len(answer_rows) != 7:
        raise ExtractError(
            f"答案除法分式 {len(fraction_rows)} 行、答案 {len(answer_rows)} 行，期望 14/7",
            page=page_no,
        )
    divide_keys: List[Dict[str, Any]] = []
    for i in range(0, len(fraction_rows), 2):
        num_row = fraction_rows[i]
        den_row = fraction_rows[i + 1]
        if not 10 <= den_row["y"] - num_row["y"] <= 18:
            raise ExtractError(
                f"答案除法行距异常：{num_row['y']} → {den_row['y']}",
                page=page_no,
            )
        candidates = [
            row
            for row in answer_rows
            if num_row["y"] - 4 <= row["y"] <= den_row["y"] + 4
        ]
        if len(candidates) != 1:
            raise ExtractError(
                f"答案除法在 y={num_row['y']} 附近找到 {len(candidates)} 行答案",
                page=page_no,
            )
        answer_row = candidates[0]
        num_values = [as_int(w["t"]) for w in numbers(num_row)]
        den_values = [as_int(w["t"]) for w in numbers(den_row)]
        answer_values = [pct_value(w["t"]) for w in percents(answer_row)]
        for column in range(2):
            divide_keys.append(
                {
                    "numerator": num_values[column],
                    "denominator": den_values[column],
                    "valuePct": answer_values[column],
                    "evidence": evidence(answer_row, page_no),
                }
            )

    compare_rows = [
        row for row in rows[cmp_title + 1 :] if len(numbers(row)) == 4
    ]
    if len(compare_rows) != 4:
        raise ExtractError(
            f"答案比较题应为 4 行数字，实际 {len(compare_rows)}", page=page_no
        )
    symbols = [
        w["t"]
        for row in rows[cmp_title + 1 :]
        for w in row["words"]
        if w["t"] in ("<", ">")
    ]
    if len(symbols) != 4:
        raise ExtractError(
            f"答案比较符号应为 4 个，实际 {len(symbols)}", page=page_no
        )
    compare_keys: List[Dict[str, Any]] = []
    for i in range(0, len(compare_rows), 2):
        num_row = compare_rows[i]
        den_row = compare_rows[i + 1]
        if not 10 <= den_row["y"] - num_row["y"] <= 20:
            raise ExtractError(
                f"答案比较行距异常：{num_row['y']} → {den_row['y']}",
                page=page_no,
            )
        num_values = [as_int(w["t"]) for w in numbers(num_row)]
        den_values = [as_int(w["t"]) for w in numbers(den_row)]
        for column in range(2):
            compare_keys.append(
                {
                    "left": {
                        "numerator": num_values[column * 2],
                        "denominator": den_values[column * 2],
                    },
                    "right": {
                        "numerator": num_values[column * 2 + 1],
                        "denominator": den_values[column * 2 + 1],
                    },
                    "symbol": symbols[len(compare_keys)],
                    "evidence": {"page": page_no, "y": round(num_row["y"], 1)},
                }
            )

    if len(divide_keys) != 14 or len(compare_keys) != 4:
        raise ExtractError(
            f"答案计数不符：divide={len(divide_keys)} compare={len(compare_keys)}",
            page=page_no,
        )
    return {
        "sum": sum_keys,
        "subtract": subtract_keys,
        "multiply": multiply_keys,
        "divide": divide_keys,
        "compare": compare_keys,
    }


def parse_answer_b(
    rows: Sequence[Dict[str, Any]], page_no: int
) -> Dict[str, List[Dict[str, Any]]]:
    question_rows = [row for row in rows if row_has(row, "题干")]
    if len(question_rows) != 5:
        raise ExtractError(
            f"答案练习三应有 5 行题干，实际 {len(question_rows)}", page=page_no
        )
    assume_keys: List[Dict[str, Any]] = []
    for row in question_rows:
        index = rows.index(row)
        operands = values(row)
        if len(operands) != 6:
            raise ExtractError(
                f"答案练习三题干应有 6 个值，实际 {len(operands)}",
                page=page_no,
                raw=operands,
            )
        answer_row: Optional[Dict[str, Any]] = None
        for candidate in rows[index + 1 :]:
            if row_has(candidate, "题干"):
                break
            selected = [w["t"] for w in candidate["words"] if is_int(w["t"])]
            if len(selected) == 6:
                answer_row = candidate
                break
        if answer_row is None:
            raise ExtractError(
                f"答案练习三 y={row['y']} 后未找到 6 个整数答案", page=page_no
            )
        answer_values = [as_int(w["t"]) for w in answer_row["words"] if is_int(w["t"])]
        for i in range(0, 6, 2):
            assume_keys.append(
                {
                    "current": as_int(operands[i]),
                    "ratePct": pct_value(operands[i + 1]),
                    "a": answer_values[i],
                    "x": answer_values[i + 1],
                    "evidence": evidence(answer_row, page_no),
                }
            )
    if len(assume_keys) != 15:
        raise ExtractError(
            f"答案练习三应有 15 题，实际 {len(assume_keys)}", page=page_no
        )
    return {"assume": assume_keys}


def find_pdfs(root: str) -> List[str]:
    result: List[str] = []
    for directory, _dirs, files in os.walk(root):
        for name in files:
            if name.lower().endswith(".pdf") and not name.startswith("._"):
                result.append(os.path.join(directory, name))
    return sorted(result)


def relpath(root: str, path: str) -> str:
    return os.path.relpath(path, root).replace(os.sep, "/")


def answer_map(root: str, cohort_dir: str) -> Dict[int, str]:
    answers: Dict[int, str] = {}
    for path in find_pdfs(cohort_dir):
        directory = os.path.basename(os.path.dirname(path))
        if directory != "答案":
            continue
        name = os.path.basename(path)
        match = re.search(r"(\d+)", name)
        if not match:
            raise ExtractError(f"答案文件名没有数字：{relpath(root, path)}")
        number = int(match.group(1))
        if number in answers:
            raise ExtractError(
                f"答案编号重复：{number}（{relpath(root, answers[number])} 与 {relpath(root, path)}）"
            )
        answers[number] = path
    return answers


def find_workbook(root: str, cohort_dir: str) -> str:
    candidates = [
        path
        for path in find_pdfs(cohort_dir)
        if "作业" in os.path.basename(path)
        and os.path.basename(os.path.dirname(path)) != "答案"
    ]
    if len(candidates) != 1:
        raise ExtractError(
            f"{relpath(root, cohort_dir)} 下作业 PDF 应为 1 份，实际 {len(candidates)}"
        )
    return candidates[0]


def extract_set(
    root: str,
    cohort: int,
    assignment: int,
    workbook_path: str,
    answer_path: Optional[str],
) -> Dict[str, Any]:
    workbook_rel = relpath(root, workbook_path)
    workbook = fitz.open(workbook_path)
    if workbook.page_count != 30:
        raise ExtractError(
            f"作业 PDF 页数应为 30，实际 {workbook.page_count}",
            page=0,
            raw=[workbook_rel],
        )
    page_a = 2 * assignment + 1
    page_b = 2 * assignment + 2
    rows_a = cluster_rows(row_words(workbook[page_a - 1]))
    rows_b = cluster_rows(row_words(workbook[page_b - 1]))
    parsed_assignment, questions_a = parse_workbook_a(rows_a, page_a)
    if parsed_assignment != assignment:
        raise ExtractError(
            f"作业标题序号 {parsed_assignment} 与文件名映射 {assignment} 不一致",
            page=page_a,
            raw=[workbook_rel],
        )
    questions = dict(questions_a)
    questions.update(parse_workbook_b(rows_b, page_b))

    keys: Optional[Dict[str, List[Dict[str, Any]]]] = None
    answer_rel: Optional[str] = None
    answer_pages: Optional[List[int]] = None
    if answer_path is not None:
        answer_rel = relpath(root, answer_path)
        answer = fitz.open(answer_path)
        if answer.page_count != 2:
            raise ExtractError(
                f"答案 PDF 页数应为 2，实际 {answer.page_count}",
                page=0,
                raw=[answer_rel],
            )
        keys_a = parse_answer_a(cluster_rows(row_words(answer[0])), 1)
        keys_b = parse_answer_b(cluster_rows(row_words(answer[1])), 2)
        keys = dict(keys_a)
        keys.update(keys_b)
        answer_pages = [1, 2]

    return {
        "cohort": cohort,
        "assignment": assignment,
        "workbook": {
            "path": workbook_rel,
            "pdfPages": [page_a, page_b],
        },
        "answer": (
            {"path": answer_rel, "pdfPages": answer_pages}
            if answer_rel is not None
            else None
        ),
        "questions": questions,
        "keys": keys,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="四海速算 61/62 期 PDF 提取器")
    parser.add_argument(
        "--source",
        default="content/suansuan/source",
        help="源目录（含 61期/、62期/）",
    )
    parser.add_argument(
        "--out",
        default="content/suansuan/raw",
        help="输出目录（raw.json / issues.json）",
    )
    args = parser.parse_args()

    source_root = os.path.abspath(args.source)
    out_dir = os.path.abspath(args.out)
    if not os.path.isdir(source_root):
        print(f"源目录不存在：{source_root}", file=sys.stderr)
        return 2

    errors: List[Dict[str, Any]] = []
    warnings: List[Dict[str, Any]] = []
    sets: List[Dict[str, Any]] = []

    for cohort in (61, 62):
        cohort_dir = os.path.join(source_root, f"{cohort}期")
        if not os.path.isdir(cohort_dir):
            errors.append(
                {
                    "file": relpath(source_root, cohort_dir),
                    "page": None,
                    "row": None,
                    "column": None,
                    "message": f"缺少 {cohort}期 目录",
                    "raw": None,
                }
            )
            continue
        try:
            workbook_path = find_workbook(source_root, cohort_dir)
            answers = answer_map(source_root, cohort_dir)
        except ExtractError as exc:
            errors.append(
                {
                    "file": relpath(source_root, cohort_dir),
                    "page": exc.page,
                    "row": exc.row,
                    "column": exc.column,
                    "message": exc.message,
                    "raw": exc.raw,
                }
            )
            continue

        expected = set(range(1, 15)) if cohort == 61 else set(range(1, 15)) - {13}
        actual = set(answers)
        if actual != expected:
            errors.append(
                {
                    "file": relpath(source_root, cohort_dir),
                    "page": None,
                    "row": None,
                    "column": None,
                    "message": f"{cohort}期答案编号不符：缺 {sorted(expected - actual)}，多 {sorted(actual - expected)}",
                    "raw": None,
                }
            )
            continue

        for assignment in range(1, 15):
            answer_path = answers.get(assignment)
            try:
                result = extract_set(
                    source_root,
                    cohort,
                    assignment,
                    workbook_path,
                    answer_path,
                )
                sets.append(result)
            except ExtractError as exc:
                errors.append(
                    {
                        "file": relpath(
                            source_root,
                            workbook_path if answer_path is None else answer_path,
                        ),
                        "page": exc.page,
                        "row": exc.row,
                        "column": exc.column,
                        "message": exc.message,
                        "raw": exc.raw,
                    }
                )

    os.makedirs(out_dir, exist_ok=True)
    raw = {
        "schemaVersion": 1,
        "sourceRoot": source_root,
        "sets": sets,
    }
    issues = {
        "schemaVersion": 1,
        "errors": errors,
        "warnings": warnings,
    }
    with open(os.path.join(out_dir, "raw.json"), "w", encoding="utf-8") as handle:
        json.dump(raw, handle, ensure_ascii=False, indent=2)
        handle.write("\n")
    with open(os.path.join(out_dir, "issues.json"), "w", encoding="utf-8") as handle:
        json.dump(issues, handle, ensure_ascii=False, indent=2)
        handle.write("\n")

    question_count = sum(
        len(items)
        for item in sets
        for items in item["questions"].values()
    )
    key_count = sum(
        len(items)
        for item in sets
        for items in (item["keys"] or {}).values()
    )
    print(
        f"extract: sets={len(sets)} questions={question_count} keys={key_count} "
        f"errors={len(errors)} warnings={len(warnings)}"
    )
    if errors:
        for error in errors[:20]:
            print(f"  ✗ {error['file']} p{error['page']}: {error['message']}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
