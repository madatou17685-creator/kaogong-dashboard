#!/usr/bin/env python3
"""
薛睿判断推理 · 论证逻辑合集 · 源 PDF 提取（作者工具，不参与运行时）

用法：
  python3 scripts/pdf/extract-lunzheng.py \
      --pdf "content/lunzheng/source/薛睿判断推理 － 论证逻辑合集.pdf" \
      --out content/lunzheng/.tmp/extract.json \
      [--render-dir content/lunzheng/.tmp/pages] [--dpi 250] [--quality 60]
      [--pages 1-200]

只读源 PDF，不写回。输出 JSON + 可选 JPEG，供 scripts/audit-lunzheng.ts 消费。

与形式逻辑 extractor 的差异：
  - 本册正文 p1–p200；p201–p213 是残缺的形式逻辑，不提取；
  - 手写层字体除 WeiDLMSYBW / Roboto 外还有 XSMNWQZA；
  - p77 / p83 是整页图片，hasText=false、imageOnly=true；
  - 同时保留所有 stroke，供审计阶段按颜色白名单筛选（不在这里判答案）。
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

# 手写 OCR 层字体（印刷层是 SimSun / TimesNewRoman* / MicrosoftYaHei-Bold / CIDFont+F*）
HAND_FONTS = {"WeiDLMSYBW", "XSMNWQZA", "Roboto"}
FOOTER_RE = re.compile(r"^\s*(\d{1,3})\s*$")
# 保留所有宽笔触 stroke；答案白名单与几何判定在 lunzheng-inventory.ts 里做
STROKE_MIN_WIDTH = 1.0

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


def page_strokes(page: "fitz.Page") -> list[dict]:
    out: list[dict] = []
    for drawing in page.get_drawings():
        if drawing.get("type") != "s":
            continue
        width = drawing.get("width")
        color = drawing.get("color")
        if not width or float(width) < STROKE_MIN_WIDTH or not color:
            continue
        rect = drawing["rect"]
        if rect.width + rect.height < 0.5:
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

    text = normalize_text(page.get_text("text"))
    has_text = bool(text.strip())
    image_count = len(page.get_images(full=True))

    return {
        "pdfPage": pdf_page,
        "widthPt": round(page.rect.width, 2),
        "heightPt": round(height, 2),
        "printedPage": printed_page,
        "printedPageRaw": printed_raw,
        "text": text,
        "hasText": has_text,
        "imageOnly": (not has_text) and image_count > 0,
        "imageCount": image_count,
        "lines": lines,
        "strokes": page_strokes(page),
    }


def sha256_file(path: str) -> str:
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def parse_pages(value: str, page_count: int) -> list[int]:
    """1 基页码；支持 `1-200` / `1,2,3`。"""
    pages: set[int] = set()
    for part in value.split(","):
        part = part.strip()
        if not part:
            continue
        if "-" in part:
            start, end = part.split("-", 1)
            for number in range(int(start), int(end) + 1):
                if 1 <= number <= page_count:
                    pages.add(number)
        else:
            number = int(part)
            if 1 <= number <= page_count:
                pages.add(number)
    return sorted(pages)


def main() -> int:
    parser = argparse.ArgumentParser(description="论证逻辑源 PDF 提取（只读）")
    parser.add_argument("--pdf", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--render-dir")
    parser.add_argument("--dpi", type=float, default=250)
    parser.add_argument("--quality", type=int, default=60)
    parser.add_argument("--pages", default="1-200")
    args = parser.parse_args()

    src = os.path.abspath(args.pdf)
    if not os.path.exists(src):
        sys.stderr.write(f"error: 源 PDF 不存在：{src}\n")
        return 2

    document = fitz.open(src)
    wanted = set(parse_pages(args.pages, document.page_count))
    if not wanted:
        sys.stderr.write(f"error: --pages={args.pages} 没有命中任何页\n")
        return 2

    if args.render_dir:
        os.makedirs(args.render_dir, exist_ok=True)

    pages: list[dict] = []
    for index in range(document.page_count):
        pdf_page = index + 1
        if pdf_page not in wanted:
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
        "range": args.pages,
        "pages": pages,
    }

    out_path = os.path.abspath(args.out)
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as handle:
        json.dump(payload, handle, ensure_ascii=False, indent=1)
        handle.write("\n")

    printed = sum(
        1 for page in pages for line in page["lines"] if line["kind"] == "printed"
    )
    hand = sum(
        1 for page in pages for line in page["lines"] if line["kind"] == "hand"
    )
    strokes = sum(len(page["strokes"]) for page in pages)
    image_only = [page["pdfPage"] for page in pages if page["imageOnly"]]
    print(
        f"[extract] {len(pages)}/{document.page_count} 页；印刷行 {printed}；手写行 {hand}；"
        f"stroke {strokes}；图片页 {image_only}"
        + (f"；JPEG 已写入 {args.render_dir}" if args.render_dir else "")
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
