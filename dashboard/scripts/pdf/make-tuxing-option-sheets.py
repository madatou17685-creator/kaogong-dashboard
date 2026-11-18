#!/usr/bin/env python3
"""为图形推理 161 题生成「题干 + 四选项」contact sheet，供选项 note 生产。

用法（项目根）：
  python3 -I scripts/pdf/make-tuxing-option-sheets.py

输出：
  content/tuxing/.tmp-option-notes/{blockId}.png
  content/tuxing/.tmp-option-notes/questions.json
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

USER_SITE = Path.home() / "Library/Python/3.9/lib/python/site-packages"
if USER_SITE.exists():
    sys.path.append(str(USER_SITE))

from PIL import Image, ImageDraw, ImageFont  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
CONTENT = ROOT / "content/tuxing"
PAGES = CONTENT / "pages"
OUT = CONTENT / ".tmp-option-notes"

BG = (251, 247, 237)
INK = (28, 26, 22)
LINE = (200, 190, 170)
LABEL_BG = (241, 235, 221)


def rich_text(value: object) -> str:
    if isinstance(value, str):
        return value
    if isinstance(value, list):
        return "".join(rich_text(item) for item in value)
    if isinstance(value, dict):
        text = value.get("text")
        return text if isinstance(text, str) else ""
    return ""


def load_image(src: str) -> Image.Image | None:
    if not src.startswith("assets/"):
        return None
    path = CONTENT / src
    if not path.exists():
        return None
    return Image.open(path).convert("RGB")


def fit(image: Image.Image, max_w: int, max_h: int) -> Image.Image:
    copy = image.copy()
    copy.thumbnail((max_w, max_h), Image.LANCZOS)
    return copy


def draw_label(draw: ImageDraw.ImageDraw, box: tuple[int, int, int, int], text: str, font: ImageFont.ImageFont) -> None:
    draw.rectangle(box, fill=LABEL_BG, outline=LINE)
    draw.text((box[0] + 6, box[1] + 4), text, fill=INK, font=font)


def make_sheet(question: dict, target: Path) -> bool:
    stem_src = question.get("stemMedia") or ""
    stem = load_image(stem_src) if stem_src else None
    options = question.get("options") or []
    option_images: list[tuple[str, Image.Image | None, str]] = []
    for option in options:
        key = option.get("key", "?")
        media = option.get("media") or ""
        image = load_image(media) if media else None
        text = rich_text(option.get("text"))
        option_images.append((key, image, text))

    width = 1200
    margin = 24
    title_h = 44
    stem_max_h = 520
    stem_w = 0
    stem_h = 0
    if stem is not None:
        stem = fit(stem, width - margin * 2, stem_max_h)
        stem_w, stem_h = stem.size
    option_area_h = 260
    height = margin + title_h + stem_h + 24 + option_area_h + margin
    canvas = Image.new("RGB", (width, height), BG)
    draw = ImageDraw.Draw(canvas)
    font = ImageFont.load_default()
    title = f"{question.get('blockId')}  answer={question.get('answer')}  options={len(options)}"
    draw.text((margin, margin), title, fill=INK, font=font)
    y = margin + title_h
    if stem is not None:
        x = (width - stem_w) // 2
        canvas.paste(stem, (x, y))
        draw.rectangle((x, y, x + stem_w, y + stem_h), outline=LINE)
    y += stem_h + 24
    cell_w = (width - margin * 2 - 12 * 3) // 4
    for index, (key, image, text) in enumerate(option_images[:4]):
        x = margin + index * (cell_w + 12)
        draw_label(draw, (x, y, x + cell_w, y + 24), key, font)
        if image is not None:
            thumb = fit(image, cell_w - 12, option_area_h - 40)
            ox = x + (cell_w - thumb.width) // 2
            oy = y + 28 + (option_area_h - 40 - thumb.height) // 2
            canvas.paste(thumb, (ox, oy))
        else:
            # 文字选项：只画占位，具体文字由 questions.json 提供
            draw.rectangle((x + 6, y + 32, x + cell_w - 6, y + option_area_h - 8), outline=LINE)
            preview = text[:20] if text else "(text option)"
            draw.text((x + 10, y + 40), preview, fill=INK, font=font)
    target.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(target, "PNG", optimize=True)
    return True


def main() -> None:
    if not PAGES.exists():
        raise SystemExit(f"缺少 pages 目录：{PAGES}")
    OUT.mkdir(parents=True, exist_ok=True)
    questions: list[dict] = []
    for page_file in sorted(PAGES.glob("*.json")):
        page = json.loads(page_file.read_text())
        for block in page.get("blocks", []):
            if block.get("type") != "example-reveal":
                continue
            question = {
                "blockId": block.get("id"),
                "pageId": page.get("id"),
                "title": block.get("title"),
                "source": block.get("source"),
                "answer": block.get("answer"),
                "stem": rich_text(block.get("stem")),
                "analysis": rich_text(block.get("analysis")),
                "stemMedia": (block.get("stemMedia") or {}).get("src", ""),
                "options": [
                    {
                        "key": option.get("key"),
                        "text": rich_text(option.get("text")),
                        "media": (option.get("media") or {}).get("src", ""),
                    }
                    for option in (block.get("options") or [])
                ],
            }
            questions.append(question)
            make_sheet(question, OUT / f"{question['blockId']}.png")
    (OUT / "questions.json").write_text(
        json.dumps(questions, ensure_ascii=False, indent=1) + "\n"
    )
    print(f"questions={len(questions)} -> {OUT}")


if __name__ == "__main__":
    main()
