#!/usr/bin/env python3
"""
薛睿判断推理 · 形式逻辑合集版 · 源 PDF 提取（作者工具，不参与运行时）

用法：
  python3 scripts/pdf/extract-xingshi.py \
      --pdf "/Users/faust/Downloads/考公资料/薛睿判断推理 － 形式逻辑合集版.pdf" \
      --out content/xingshi/.tmp/extract.json \
      [--render-dir content/xingshi/.tmp/pages] [--dpi 250] [--quality 60]
      [--only 1,2,3]

为什么用 PyMuPDF（而不是 PDFKit）：
  - 答案标记是**矢量荧光笔笔迹**（stroke drawing），PDFKit 不暴露 drawing；
  - 印刷层 / 手写 OCR 层的分离需要**字体名**（WeiDLMSYBW / Roboto / NotoSansCJKJP），
    PDFKit 的 attributedString 只返回 Helvetica。
  - 只读源 PDF，不写回；输出 JSON + 可选 JPEG，供 scripts/audit-xingshi.ts 消费。

输出结构（节选）：
  {
    "pdf": "…", "pageCount": 80, "sha256": "…", "bytes": 13888337,
    "pages": [{
      "pdfPage": 1, "widthPt": 595.28, "heightPt": 841.89,
      "printedPage": 1,                      // 页脚纯数字，没有则 null
      "printedPageRaw": "1",
      "text": "…",                           // 整页文字（印刷 + 手写 OCR，仅搜索用）
      "lines": [{ "kind": "printed"|"hand", "text": "…", "bbox": [x0,y0,x1,y1],
                  "size": 12.0, "font": "SimSun", "color": "#000000" }],
      "highlights": [{ "bbox": [...], "color": "#e34040", "width": 17.41 }]
    }]
  }
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys

try:
    import fitz  # PyMuPDF
except ImportError:  # pragma: no cover - 只在缺依赖时触发
    sys.stderr.write(
        "error: 缺少 PyMuPDF。作者工具依赖它读取矢量荧光笔与字体名。\n"
        "       安装：python3 -m pip install pymupdf\n"
    )
    sys.exit(2)

# 手写 OCR 层使用的字体（印刷层是 SimSun / TimesNewRoman / MicrosoftYaHei-Bold / Wingdings）
HAND_FONTS = {"WeiDLMSYBW", "Roboto", "NotoSansCJKJP"}
FOOTER_RE = re.compile(r"^\s*(\d{1,3})\s*$")
# 荧光笔笔迹：宽笔触 stroke；排除左侧/右侧的蓝色笔记本底纹（fill）
HIGHLIGHT_MIN_WIDTH = 8.0

# Wingdings 箭头（私有区码位）→ 统一写成 →
GLYPHS = {"\uf0e7": "→", "\uf0e8": "→"}


def normalize_text(text: str) -> str:
    for source, target in GLYPHS.items():
        text = text.replace(source, target)
    return text


def hex_color(color_int: int | None) -> str | None:
    if color_int is None:
        return None
    return f"#{color_int:06x}"


def classify(span: dict) -> str:
    return "hand" if span["font"] in HAND_FONTS else "printed"


def line_entries(line: dict) -> list[dict]:
    """一行可能同时有印刷文字与手写批注，按类型拆成两条。"""
    spans = sorted(line["spans"], key=lambda s: s["bbox"][0])
    groups: dict[str, list[dict]] = {"printed": [], "hand": []}
    for span in spans:
        span["text"] = normalize_text(span["text"])
        if not span["text"].strip():
            continue
        groups[classify(span)].append(span)

    entries: list[dict] = []
    for kind, items in groups.items():
        if not items:
            continue
        text = "".join(item["text"] for item in items).strip()
        if not text:
            continue
        x0 = min(item["bbox"][0] for item in items)
        y0 = min(item["bbox"][1] for item in items)
        x1 = max(item["bbox"][2] for item in items)
        y1 = max(item["bbox"][3] for item in items)
        first = items[0]
        entries.append(
            {
                "kind": kind,
                "text": text,
                "bbox": [round(x0, 2), round(y0, 2), round(x1, 2), round(y1, 2)],
                "size": round(float(first["size"]), 2),
                "font": first["font"],
                "color": hex_color(int(first["color"])),
            }
        )
    return entries


def page_highlights(page: "fitz.Page") -> list[dict]:
    out: list[dict] = []
    for drawing in page.get_drawings():
        if drawing.get("type") != "s":
            continue
        width = drawing.get("width")
        color = drawing.get("color")
        if not width or width < HIGHLIGHT_MIN_WIDTH or not color:
            continue
        rect = drawing["rect"]
        # 排除几乎为零面积的笔迹
        if rect.width + rect.height < 2:
            continue
        out.append(
            {
                "bbox": [
                    round(rect.x0, 2),
                    round(rect.y0, 2),
                    round(rect.x1, 2),
                    round(rect.y1, 2),
                ],
                "color": "#%02x%02x%02x"
                % (
                    round(color[0] * 255),
                    round(color[1] * 255),
                    round(color[2] * 255),
                ),
                "width": round(float(width), 2),
            }
        )
    return out


def extract_page(page: "fitz.Page", pdf_page: int) -> dict:
    data = page.get_text("dict")
    lines: list[dict] = []
    for block in data["blocks"]:
        for line in block.get("lines", []):
            lines.extend(line_entries(line))

    height = page.rect.height
    printed_page = None
    printed_raw = None
    for entry in sorted(lines, key=lambda e: e["bbox"][3], reverse=True):
        if entry["kind"] != "printed":
            continue
        if entry["bbox"][1] < height * 0.86:
            continue
        match = FOOTER_RE.match(entry["text"])
        if match:
            printed_page = int(match.group(1))
            printed_raw = entry["text"]
            break

    return {
        "pdfPage": pdf_page,
        "widthPt": round(page.rect.width, 2),
        "heightPt": round(height, 2),
        "printedPage": printed_page,
        "printedPageRaw": printed_raw,
        "text": normalize_text(page.get_text("text")),
        "lines": lines,
        "highlights": page_highlights(page),
    }


def sha256_file(path: str) -> str:
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def main() -> int:
    parser = argparse.ArgumentParser(description="形式逻辑源 PDF 提取（只读）")
    parser.add_argument("--pdf", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--render-dir")
    parser.add_argument("--dpi", type=float, default=250)
    parser.add_argument("--quality", type=int, default=60)
    parser.add_argument("--only", help="只处理这些页（1 基，逗号分隔）")
    args = parser.parse_args()

    src = os.path.abspath(args.pdf)
    if not os.path.exists(src):
        sys.stderr.write(f"error: 源 PDF 不存在：{src}\n")
        return 2

    document = fitz.open(src)
    wanted: set[int] | None = None
    if args.only:
        wanted = {int(part) for part in args.only.split(",") if part.strip()}

    if args.render_dir:
        os.makedirs(args.render_dir, exist_ok=True)

    pages: list[dict] = []
    for index in range(document.page_count):
        pdf_page = index + 1
        if wanted is not None and pdf_page not in wanted:
            continue
        page = document[index]
        pages.append(extract_page(page, pdf_page))
        if args.render_dir:
            pixmap = page.get_pixmap(dpi=int(round(args.dpi)), alpha=False)
            target = os.path.join(args.render_dir, f"p{pdf_page:03d}.jpg")
            with open(target, "wb") as handle:
                handle.write(pixmap.tobytes("jpeg", jpg_quality=args.quality))

    payload = {
        "pdf": os.path.basename(src),
        "pageCount": document.page_count,
        "sha256": sha256_file(src),
        "bytes": os.path.getsize(src),
        "dpi": args.dpi,
        "quality": args.quality,
        "pages": pages,
    }

    out_path = os.path.abspath(args.out)
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as handle:
        json.dump(payload, handle, ensure_ascii=False, indent=1)
        handle.write("\n")

    hand = sum(
        1 for page in pages for line in page["lines"] if line["kind"] == "hand"
    )
    printed = sum(
        1 for page in pages for line in page["lines"] if line["kind"] == "printed"
    )
    marks = sum(len(page["highlights"]) for page in pages)
    print(
        f"[extract] {len(pages)}/{document.page_count} 页；印刷行 {printed}；手写行 {hand}；荧光笔 {marks}"
        + (f"；JPEG 已写入 {args.render_dir}" if args.render_dir else "")
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
