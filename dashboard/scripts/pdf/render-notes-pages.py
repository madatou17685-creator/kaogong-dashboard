#!/usr/bin/env python3
"""按印刷页渲染刘义恒笔记页，供 source-compare 引文核对。

用法（项目根）：
  python3 -I scripts/pdf/render-notes-pages.py --pages 1-21,58-91,108-129

约定：笔记印刷页 = PDF 顺序页 - 3（与 content/tuxing/README.md 一致）。
输出：content/tuxing/.tmp-note-ocr/pNNN.png（已存在默认跳过，--force 覆盖）。
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

USER_SITE = Path.home() / "Library/Python/3.9/lib/python/site-packages"
if USER_SITE.exists():
    sys.path.append(str(USER_SITE))

import fitz  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
PDF = ROOT / "content/tuxing/source/notes.pdf"
OUT = ROOT / "content/tuxing/.tmp-note-ocr"
PRINTED_OFFSET = 3


def parse_pages(value: str) -> list[int]:
    pages: list[int] = []
    for part in value.split(","):
        part = part.strip()
        if not part:
            continue
        if "-" in part:
            start, end = part.split("-", 1)
            pages.extend(range(int(start), int(end) + 1))
        else:
            pages.append(int(part))
    return sorted(set(pages))


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--pages", required=True, help="印刷页码，如 1-21,58-91")
    parser.add_argument("--dpi", type=int, default=150)
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()

    if not PDF.exists():
        raise SystemExit(f"找不到笔记 PDF：{PDF}")

    OUT.mkdir(parents=True, exist_ok=True)
    doc = fitz.open(str(PDF))
    try:
        for printed in parse_pages(args.pages):
            pdf_page = printed + PRINTED_OFFSET
            if pdf_page < 1 or pdf_page > doc.page_count:
                print(f"skip p{printed}: PDF 页 {pdf_page} 越界")
                continue
            target = OUT / f"p{printed:03d}.png"
            if target.exists() and not args.force:
                print(f"skip p{printed}: 已存在")
                continue
            page = doc[pdf_page - 1]
            pix = page.get_pixmap(dpi=args.dpi)
            pix.save(str(target))
            print(f"p{printed} -> PDF {pdf_page} -> {target.name} ({pix.width}x{pix.height})")
    finally:
        doc.close()


if __name__ == "__main__":
    main()
