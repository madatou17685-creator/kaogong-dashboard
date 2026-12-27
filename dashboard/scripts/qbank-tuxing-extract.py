#!/usr/bin/env python3
"""
刘义恒《挑战图形推理 700 题》可断点续跑提取流水线

核心原则：
  - 所有提交前可见的题干图与选项图（stemMedia / options[A..D].media）**只能**提取自
    干净无水印的《图形推理700题讲义（无损压缩）.pdf》，严禁使用 357 页笔记 PDF。
  - 357 页笔记 PDF 仅用于渲染 `.cache/notes-pages/` 供视觉精读，以及按 `crop-specs.json`
    裁切仅提交后可见的彩色标注解析图（`diagramMedia`）。
  - 支持 7 种版式自动检测 + `crop-overrides.json` 数据驱动精确覆盖：
      1. 上干下 1x4 有框（5 竖线）
      2. 上干下 1x4 无框（4 等距图形簇 + 标签）
      3. 左干右 1x4
      4. 左干右 2x2
      5. 无干纯 1x4
      6. 上干下 2x2（必须区分行优先 A B / C D 与列优先 A C / B D，严禁 B/C 互换）
      7. 分组分类（6 图 + 文字选项）与数字/文字选项题（仅保留 stemMedia）
  - 单张资产图优化至 <= 200KB（优先 8-bit 灰度/调色板 PNG，超限自动转高质量 WebP），
    统一按 SHA-256 命名写入 `assets/{sha256}.{ext}`。

用法示例：
  python3 scripts/qbank-tuxing-extract.py \
    --handout-pdf "/path/to/图形推理700题讲义（无损压缩）.pdf" \
    --notes-pdf "/path/to/挑战图推700题（完）357页（无损压缩）.pdf" \
    --sets 1-2 --resume --contact-sheets
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import re
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

try:
    import fitz  # PyMuPDF
except ImportError:
    sys.stderr.write("error: 缺少 PyMuPDF (pip install pymupdf)\n")
    sys.exit(2)

try:
    import numpy as np
except ImportError:
    sys.stderr.write("error: 缺少 numpy (pip install numpy)\n")
    sys.exit(2)

try:
    from PIL import Image, ImageDraw, ImageFont, ImageOps
except ImportError:
    sys.stderr.write("error: 缺少 Pillow (pip install pillow)\n")
    sys.exit(2)

DASHBOARD_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_OUT_DIR = DASHBOARD_ROOT / "content" / "qbank" / "tuxing-700"
ANSWER_PDF_PAGES = [269, 270, 271]
MAX_ASSET_BYTES = 200 * 1024
INK_THRESHOLD = 185
TRIM_WHITE = 248

# 35 套笔记 PDF 页码范围（按实测增量维护；未列出的套卷可用 notes-pages-map.json 扩展）
KNOWN_NOTES_RANGES: Dict[int, Tuple[int, int]] = {
    1: (1, 9),
    2: (10, 21),
    3: (22, 31),
    4: (32, 39),
    5: (40, 50),
    6: (51, 58),
    7: (59, 69),
    8: (70, 80),
    9: (81, 88),
    10: (89, 99),
    11: (100, 111),
    12: (112, 121),
    13: (122, 131),
    14: (132, 140),
    15: (141, 149),
    16: (150, 159),
    17: (160, 169),
    18: (170, 181),
    19: (182, 192),
    20: (193, 203),
    21: (204, 213),
    22: (214, 224),
    23: (225, 235),
    24: (236, 246),
    25: (247, 257),
    26: (258, 269),
    27: (270, 280),
    28: (281, 289),
    29: (290, 299),
    30: (300, 308),
    31: (309, 317),
    32: (318, 326),
    33: (327, 336),
    34: (337, 348),
    35: (349, 357),
}

QUESTION_TITLE_RE = re.compile(r"^\s*([1-9]|1[0-9]|20)\s*[.．、]")


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def read_json(path: Path, default: Any = None) -> Any:
    if not path.exists():
        return default
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def parse_sets_arg(raw: str, max_set: int = 35) -> List[int]:
    if raw.strip().lower() == "all":
        return list(range(1, max_set + 1))
    result: List[int] = []
    for part in raw.split(","):
        p = part.strip()
        if not p:
            continue
        if "-" in p:
            a_s, b_s = p.split("-", 1)
            for n in range(int(a_s), int(b_s) + 1):
                if 1 <= n <= max_set and n not in result:
                    result.append(n)
        else:
            n = int(p)
            if 1 <= n <= max_set and n not in result:
                result.append(n)
    return sorted(result)


def trim_and_pad(img: Image.Image, pad: int = 6, threshold: int = TRIM_WHITE) -> Image.Image:
    rgb = img.convert("RGB")
    arr = np.array(rgb)
    mask = np.any(arr < threshold, axis=2)
    coords = np.argwhere(mask)
    if coords.size == 0:
        return rgb
    y0, x0 = coords.min(axis=0)
    y1, x1 = coords.max(axis=0) + 1
    cropped = rgb.crop((int(x0), int(y0), int(x1), int(y1)))
    canvas = Image.new("RGB", (cropped.width + pad * 2, cropped.height + pad * 2), (255, 255, 255))
    canvas.paste(cropped, (pad, pad))
    return canvas


def save_optimized_asset(
    img: Image.Image,
    assets_dir: Path,
    grayscale: bool = True,
    max_bytes: int = MAX_ASSET_BYTES,
) -> Dict[str, Any]:
    assets_dir.mkdir(parents=True, exist_ok=True)
    work = trim_and_pad(img, pad=6)

    if grayscale:
        out_img = work.convert("L")
        buf = io.BytesIO()
        out_img.save(buf, format="PNG", optimize=True)
        data = buf.getvalue()
        ext = "png"
        media_type = "image/png"
    else:
        # 彩色标注图优先 8-bit 自适应调色板 PNG
        quant = work.convert("P", palette=Image.Palette.ADAPTIVE, colors=128)
        buf = io.BytesIO()
        quant.save(buf, format="PNG", optimize=True)
        data = buf.getvalue()
        ext = "png"
        media_type = "image/png"
        if len(data) > max_bytes:
            buf_r = io.BytesIO()
            work.save(buf_r, format="WEBP", quality=82, method=6)
            data = buf_r.getvalue()
            ext = "webp"
            media_type = "image/webp"

    # 极端大图缩放兜底（确保严格 <= max_bytes）
    if len(data) > max_bytes:
        for quality in (82, 72, 62):
            buf_w = io.BytesIO()
            work_target = work.convert("L") if grayscale else work
            work_target.save(buf_w, format="WEBP", quality=quality, method=6)
            if len(buf_w.getvalue()) <= max_bytes:
                data = buf_w.getvalue()
                ext = "webp"
                media_type = "image/webp"
                break
        if len(data) > max_bytes:
            scale = 0.85
            while len(data) > max_bytes and scale >= 0.4:
                nw = max(64, int(work.width * scale))
                nh = max(64, int(work.height * scale))
                resized = work.resize((nw, nh), Image.Resampling.LANCZOS)
                buf_w = io.BytesIO()
                (resized.convert("L") if grayscale else resized).save(
                    buf_w, format="WEBP", quality=75, method=6
                )
                data = buf_w.getvalue()
                ext = "webp"
                media_type = "image/webp"
                scale -= 0.1

    digest = sha256_bytes(data)
    rel = f"assets/{digest}.{ext}"
    out_path = assets_dir / f"{digest}.{ext}"
    if not out_path.exists():
        out_path.write_bytes(data)
    return {
        "src": rel,
        "sha256": digest,
        "width": work.width,
        "height": work.height,
        "bytes": len(data),
        "mediaType": media_type,
    }


def load_image_blocks(page: "fitz.Page") -> List[Dict[str, Any]]:
    blocks: List[Dict[str, Any]] = []
    for blk in page.get_text("dict").get("blocks", []):
        if blk.get("type") != 1 or not blk.get("image"):
            continue
        try:
            im = Image.open(io.BytesIO(blk["image"]))
            im.load()
            im = im.convert("RGB")
        except Exception:
            continue
        if im.width < 16 or im.height < 16:
            continue
        blocks.append(
            {
                "bbox": [float(v) for v in blk["bbox"]],
                "image": im,
                "width": im.width,
                "height": im.height,
            }
        )
    blocks.sort(key=lambda b: (round(b["bbox"][1], 1), round(b["bbox"][0], 1)))
    for i, b in enumerate(blocks):
        b["index"] = i
    return blocks


def compute_handout_set_ranges(doc: "fitz.Document") -> List[Dict[str, Any]]:
    """通过 0 图复盘页自动划分全部 35 套讲义页码范围。"""
    review_pages = [
        pno
        for pno in range(7, min(len(doc), 268) + 1)
        if not any(b.get("type") == 1 for b in doc[pno - 1].get_text("dict").get("blocks", []))
    ]
    ranges: List[Dict[str, Any]] = []
    prev = 7
    for idx, rp in enumerate(review_pages, 1):
        ranges.append(
            {
                "setNo": idx,
                "startPdf": prev,
                "questionEndPdf": rp - 1,
                "reviewPdf": rp,
                "printedStart": prev - 6,
                "printedEnd": rp - 6,
            }
        )
        prev = rp + 1
    return ranges


def rect_to_px(
    rect: Sequence[float],
    unit: str,
    width: int,
    height: int,
    page_bbox: Optional[Sequence[float]] = None,
) -> Tuple[int, int, int, int]:
    x0, y0, x1, y1 = [float(v) for v in rect]
    if unit == "norm":
        return (
            max(0, int(round(x0 * width))),
            max(0, int(round(y0 * height))),
            min(width, int(round(x1 * width))),
            min(height, int(round(y1 * height))),
        )
    if unit == "pt" and page_bbox is not None:
        bx0, by0, bx1, by1 = page_bbox
        sx = width / max(1e-6, bx1 - bx0)
        sy = height / max(1e-6, by1 - by0)
        return (
            max(0, int(round((x0 - bx0) * sx))),
            max(0, int(round((y0 - by0) * sy))),
            min(width, int(round((x1 - bx0) * sx))),
            min(height, int(round((y1 - by0) * sy))),
        )
    return (
        max(0, int(round(x0))),
        max(0, int(round(y0))),
        min(width, int(round(x1))),
        min(height, int(round(y1))),
    )


def crop_by_rect(
    img: Image.Image,
    spec: Dict[str, Any],
    page_bbox: Optional[Sequence[float]] = None,
) -> Image.Image:
    unit = spec.get("unit", "norm")
    box = rect_to_px(spec["rect"], unit, img.width, img.height, page_bbox)
    if box[2] <= box[0] or box[3] <= box[1]:
        raise ValueError(f"非法裁切框: {spec} -> {box} (size={img.width}x{img.height})")
    return img.crop(box)


def detect_row_bands(gray: np.ndarray, min_ink: int = 3, gap: int = 6) -> List[Tuple[int, int]]:
    ink = (gray < INK_THRESHOLD).sum(axis=1)
    bands: List[Tuple[int, int]] = []
    start: Optional[int] = None
    for i, val in enumerate(ink):
        if val > min_ink and start is None:
            start = i
        elif val <= min_ink and start is not None:
            bands.append((start, i - 1))
            start = None
    if start is not None:
        bands.append((start, len(ink) - 1))
    merged: List[Tuple[int, int]] = []
    for b in bands:
        if merged and b[0] - merged[-1][1] <= gap:
            merged[-1] = (merged[-1][0], b[1])
        else:
            merged.append(b)
    return merged


def detect_vertical_lines(sub: np.ndarray, ratio: float = 0.72) -> List[float]:
    h = sub.shape[0]
    if h < 10:
        return []
    cols = (sub < INK_THRESHOLD).sum(axis=0)
    thr = h * ratio
    runs: List[Tuple[int, int]] = []
    start: Optional[int] = None
    for i, v in enumerate(cols):
        if v >= thr and start is None:
            start = i
        elif v < thr and start is not None:
            runs.append((start, i - 1))
            start = None
    if start is not None:
        runs.append((start, len(cols) - 1))
    return [(a + b) / 2.0 for a, b in runs]


def pick_five_evenly_spaced(lines: Sequence[float]) -> Optional[List[float]]:
    if len(lines) == 5:
        spans = [lines[i + 1] - lines[i] for i in range(4)]
        mean_s = sum(spans) / 4.0
        if min(spans) >= 24 and max(abs(s - mean_s) for s in spans) <= mean_s * 0.14:
            return list(lines)
        return None
    if len(lines) < 5:
        return None
    # 从首尾候选里挑出 5 条最接近等距的边框竖线（兼容内部竖线/黑块干扰）
    x0, x4 = lines[0], lines[-1]
    step = (x4 - x0) / 4.0
    if step < 24:
        return None
    picked: List[float] = [x0]
    for i in range(1, 4):
        target = x0 + i * step
        nearest = min(lines, key=lambda v: abs(v - target))
        if abs(nearest - target) > step * 0.12:
            return None
        picked.append(nearest)
    picked.append(x4)
    return picked


def auto_split_above_1x4(img: Image.Image) -> Optional[Dict[str, Any]]:
    """自动拆分「上干下 1x4 有框」版式（忽略底部 A/B/C/D 标签带，精确匹配 5 条等距竖线）。"""
    gray = np.array(img.convert("L"))
    # 过滤掉底部 A/B/C/D 字母标签行（通常 height < 42px）
    bands = [b for b in detect_row_bands(gray, min_ink=3, gap=6) if b[1] - b[0] >= 42]
    if len(bands) < 2:
        return None
    opt_top, opt_bot = bands[-1]
    opt_sub = gray[opt_top : opt_bot + 1, :]
    chosen: Optional[List[float]] = None
    for ratio in (0.94, 0.88, 0.80, 0.72):
        vlines = detect_vertical_lines(opt_sub, ratio=ratio)
        cand = pick_five_evenly_spaced(vlines)
        if cand is not None:
            chosen = cand
            break
    if chosen is None:
        return None
    stem_bot = bands[-2][1] + 2
    stem_crop = img.crop((0, 0, img.width, min(img.height, stem_bot)))
    opts: Dict[str, Image.Image] = {}
    for idx, key in enumerate(("A", "B", "C", "D")):
        x0 = max(0, int(round(chosen[idx])))
        x1 = min(img.width, int(round(chosen[idx + 1])))
        opts[key] = img.crop((x0, max(0, opt_top - 2), x1, min(img.height, opt_bot + 3)))
    return {"layout": "above-1x4-box", "stem": stem_crop, "options": opts}


def render_page_png(page: "fitz.Page", out_path: Path, dpi: int) -> None:
    if out_path.exists():
        return
    out_path.parent.mkdir(parents=True, exist_ok=True)
    pix = page.get_pixmap(dpi=dpi)
    pix.save(str(out_path))


def fit_thumb(img: Image.Image, max_w: int, max_h: int) -> Image.Image:
    copy = img.copy()
    copy.thumbnail((max_w, max_h), Image.Resampling.LANCZOS)
    return copy


def make_single_qa_tile(
    qid: str,
    layout: str,
    stem_img: Optional[Image.Image],
    opt_imgs: Dict[str, Optional[Image.Image]],
    text_opts: bool = False,
) -> Image.Image:
    w, h = 920, 320
    bg = (250, 244, 232)
    ink = (30, 27, 58)
    line = (160, 152, 140)
    card = (255, 253, 247)
    canvas = Image.new("RGB", (w, h), bg)
    draw = ImageDraw.Draw(canvas)
    font = ImageFont.load_default()
    draw.rectangle((0, 0, w - 1, h - 1), outline=line, width=2)
    draw.text((12, 8), f"{qid}  [{layout}]", fill=ink, font=font)

    # Stem left box
    sx0, sy0, sx1, sy1 = 12, 30, 360, h - 12
    draw.rectangle((sx0, sy0, sx1, sy1), fill=card, outline=line)
    if stem_img is not None:
        th = fit_thumb(stem_img, sx1 - sx0 - 12, sy1 - sy0 - 12)
        canvas.paste(th, (sx0 + (sx1 - sx0 - th.width) // 2, sy0 + (sy1 - sy0 - th.height) // 2))
    else:
        draw.text((sx0 + 16, sy0 + 16), "(no stem image)", fill=ink, font=font)

    # 2x2 or 1x4 options right area
    ox_start = 374
    cell_w = (w - ox_start - 12 - 10) // 2
    cell_h = (h - 30 - 12 - 10) // 2
    if text_opts:
        draw.rectangle((ox_start, 30, w - 12, h - 12), fill=card, outline=line)
        draw.text((ox_start + 16, 130), "TEXT OPTIONS (A/B/C/D)", fill=ink, font=font)
        return canvas

    positions = [
        ("A", ox_start, 30),
        ("B", ox_start + cell_w + 10, 30),
        ("C", ox_start, 30 + cell_h + 10),
        ("D", ox_start + cell_w + 10, 30 + cell_h + 10),
    ]
    for key, cx, cy in positions:
        draw.rectangle((cx, cy, cx + cell_w, cy + cell_h), fill=card, outline=line)
        draw.text((cx + 6, cy + 4), key, fill=(189, 60, 47), font=font)
        im = opt_imgs.get(key)
        if im is not None:
            th = fit_thumb(im, cell_w - 24, cell_h - 24)
            canvas.paste(th, (cx + (cell_w - th.width) // 2, cy + 16 + (cell_h - 20 - th.height) // 2))
        else:
            draw.text((cx + 26, cy + cell_h // 2), "(none)", fill=line, font=font)
    return canvas


def extract_override_question(
    qid: str,
    spec: Dict[str, Any],
    handout_doc: "fitz.Document",
    handout_pages_dir: Path,
    assets_dir: Path,
    dpi: int,
) -> Tuple[Dict[str, Any], Optional[Image.Image], Dict[str, Optional[Image.Image]]]:
    source_kind = spec.get("source", "block")
    layout = spec.get("layout", "custom")
    page_no = int(spec["page"])
    page = handout_doc[page_no - 1]
    blocks = load_image_blocks(page)

    def get_source_image(blk_idx: Optional[int] = None, src_override: Optional[str] = None) -> Tuple[Image.Image, Sequence[float]]:
        sk = src_override or source_kind
        if sk == "page":
            png_path = handout_pages_dir / f"p{page_no:03d}.png"
            render_page_png(page, png_path, dpi)
            im = Image.open(png_path).convert("RGB")
            return im, [0.0, 0.0, float(page.rect.width), float(page.rect.height)]
        idx = int(blk_idx if blk_idx is not None else spec.get("blockIndex", 0))
        blk = blocks[idx]
        return blk["image"], blk["bbox"]

    stem_img: Optional[Image.Image] = None
    opt_imgs: Dict[str, Optional[Image.Image]] = {}

    if layout == "auto":
        src_img, _ = get_source_image()
        auto = auto_split_above_1x4(src_img)
        if not auto:
            raise RuntimeError(f"{qid}: auto 切图失败，请改用显式 override")
        stem_img = auto["stem"]
        opt_imgs = auto["options"]
        layout = auto["layout"]
    elif layout == "stem-only":
        if "stem" in spec:
            st = spec["stem"]
            src_img, bbox = get_source_image(st.get("blockIndex"), st.get("source"))
            stem_img = crop_by_rect(src_img, st, bbox)
        else:
            src_img, _ = get_source_image()
            stem_img = src_img
    elif layout == "stacked-stem-only":
        # 多块竖向拼合（如 2 块图组成 6 图）
        parts: List[Image.Image] = []
        for idx in spec["blockIndices"]:
            parts.append(blocks[int(idx)]["image"])
        max_w = max(p.width for p in parts)
        gap = 12
        total_h = sum(p.height for p in parts) + gap * (len(parts) - 1)
        merged = Image.new("RGB", (max_w, total_h), (255, 255, 255))
        yy = 0
        for p in parts:
            merged.paste(p, ((max_w - p.width) // 2, yy))
            yy += p.height + gap
        stem_img = merged
    else:
        if spec.get("stem"):
            st = spec["stem"]
            src_img, bbox = get_source_image(st.get("blockIndex"), st.get("source"))
            stem_img = crop_by_rect(src_img, st, bbox)
        for key in ("A", "B", "C", "D"):
            ospec = (spec.get("options") or {}).get(key)
            if ospec:
                src_img, bbox = get_source_image(ospec.get("blockIndex"), ospec.get("source"))
                opt_imgs[key] = crop_by_rect(src_img, ospec, bbox)

    entry: Dict[str, Any] = {
        "id": qid,
        "layout": layout,
        "page": page_no,
        "source": source_kind,
    }
    if stem_img is not None:
        entry["stemMedia"] = save_optimized_asset(stem_img, assets_dir, grayscale=True)
    if opt_imgs:
        entry["optionsMedia"] = {}
        for key in ("A", "B", "C", "D"):
            im = opt_imgs.get(key)
            if im is not None:
                entry["optionsMedia"][key] = save_optimized_asset(im, assets_dir, grayscale=True)
    return entry, stem_img, opt_imgs


def main() -> None:
    parser = argparse.ArgumentParser(description="提取《挑战图形推理 700 题》图像与缓存")
    parser.add_argument("--handout-pdf", required=True, help="干净无水印讲义 PDF 路径")
    parser.add_argument("--notes-pdf", help="357 页笔记 PDF 路径（仅用于渲染与解析图裁切）")
    parser.add_argument("--out-dir", default=str(DEFAULT_OUT_DIR))
    parser.add_argument("--sets", default="1-2")
    parser.add_argument("--overrides", help="crop-overrides.json 路径")
    parser.add_argument("--crop-specs", help="crop-specs.json 路径（解析标注图裁切）")
    parser.add_argument("--dpi", type=int, default=250)
    parser.add_argument("--notes-dpi", type=int, default=200)
    parser.add_argument("--resume", action="store_true")
    parser.add_argument("--render-only", action="store_true")
    parser.add_argument("--contact-sheets", action="store_true")
    args = parser.parse_args()

    out_dir = Path(args.out_dir)
    cache_dir = out_dir / ".cache"
    handout_pages_dir = cache_dir / "handout-pages"
    notes_pages_dir = cache_dir / "notes-pages"
    qa_dir = cache_dir / "qa"
    assets_dir = out_dir / "assets"
    for d in (cache_dir, handout_pages_dir, notes_pages_dir, qa_dir, assets_dir):
        d.mkdir(parents=True, exist_ok=True)

    target_sets = parse_sets_arg(args.sets)
    handout_doc = fitz.open(args.handout_pdf)
    set_ranges = compute_handout_set_ranges(handout_doc)
    write_json(cache_dir / "handout-sets.json", set_ranges)
    range_by_set = {r["setNo"]: r for r in set_ranges}

    # 始终渲染标准答案页 p.269-271
    for pno in ANSWER_PDF_PAGES:
        if 1 <= pno <= len(handout_doc):
            render_page_png(handout_doc[pno - 1], handout_pages_dir / f"p{pno:03d}.png", 180)

    # 渲染目标套的干净讲义页 + 导出内嵌图元信息
    blocks_meta: Dict[str, Any] = read_json(cache_dir / "handout-blocks.json", {})
    for sno in target_sets:
        info = range_by_set.get(sno)
        if not info:
            sys.stderr.write(f"warn: 未找到第 {sno} 套页码范围\n")
            continue
        for pno in range(info["startPdf"], info["reviewPdf"] + 1):
            page = handout_doc[pno - 1]
            render_page_png(page, handout_pages_dir / f"p{pno:03d}.png", args.dpi)
            blks = load_image_blocks(page)
            blocks_meta[str(pno)] = {
                "pageWidth": round(float(page.rect.width), 2),
                "pageHeight": round(float(page.rect.height), 2),
                "blocks": [
                    {
                        "index": b["index"],
                        "bbox": [round(v, 2) for v in b["bbox"]],
                        "width": b["width"],
                        "height": b["height"],
                    }
                    for b in blks
                ],
            }
    write_json(cache_dir / "handout-blocks.json", blocks_meta)

    # 可选渲染笔记 PDF 目标套页面
    notes_doc: Optional["fitz.Document"] = None
    if args.notes_pdf:
        notes_doc = fitz.open(args.notes_pdf)
        custom_map = read_json(cache_dir / "notes-pages-map.json", {})
        for sno in target_sets:
            nr = custom_map.get(str(sno)) or KNOWN_NOTES_RANGES.get(sno)
            if not nr:
                sys.stderr.write(f"warn: 第 {sno} 套未配置笔记页范围，跳过笔记渲染\n")
                continue
            for pno in range(int(nr[0]), int(nr[1]) + 1):
                if 1 <= pno <= len(notes_doc):
                    render_page_png(notes_doc[pno - 1], notes_pages_dir / f"p{pno:03d}.png", args.notes_dpi)

    if args.render_only:
        print(f"✓ render-only 完成: sets={target_sets}, handout_pages={handout_pages_dir}, notes_pages={notes_pages_dir}")
        return

    overrides_path = Path(args.overrides) if args.overrides else (out_dir / "crop-overrides.json")
    overrides: Dict[str, Any] = read_json(overrides_path, {})
    q_overrides: Dict[str, Dict[str, Any]] = overrides.get("questions", {})

    assets_manifest_path = cache_dir / "assets-manifest.json"
    assets_manifest: Dict[str, Any] = read_json(assets_manifest_path, {}) if args.resume else {}

    # 提取目标套题目资产并生成 contact sheets
    for sno in target_sets:
        set_prefix = f"s{sno:02d}-"
        q_keys = sorted(k for k in q_overrides.keys() if k.startswith(set_prefix))
        tiles: List[Image.Image] = []
        for qid in q_keys:
            spec = q_overrides[qid]
            entry, stem_img, opt_imgs = extract_override_question(
                qid, spec, handout_doc, handout_pages_dir, assets_dir, args.dpi
            )
            assets_manifest[qid] = entry
            if args.contact_sheets:
                tile = make_single_qa_tile(
                    qid,
                    entry["layout"],
                    stem_img,
                    opt_imgs,
                    text_opts=(entry["layout"] in ("stem-only", "stacked-stem-only")),
                )
                tile.save(qa_dir / f"{qid}.png", optimize=True)
                tiles.append(tile)
        if args.contact_sheets and tiles:
            # 每 4 题拼成一张 grid 图方便高效 100% 逐题视觉核查
            for gi in range(0, len(tiles), 4):
                chunk = tiles[gi : gi + 4]
                grid_h = sum(t.height for t in chunk) + 12 * (len(chunk) - 1)
                grid = Image.new("RGB", (chunk[0].width, grid_h), (250, 244, 232))
                yy = 0
                for t in chunk:
                    grid.paste(t, (0, yy))
                    yy += t.height + 12
                grid_no = gi // 4 + 1
                grid.save(qa_dir / f"s{sno:02d}-grid-{grid_no}.png", optimize=True)
        print(f"✓ Set {sno:02d}: 提取 {len(q_keys)} 题资产")

    # 按 crop-specs.json 裁切提交后可见的彩色解析标注图（仅来自笔记 PDF）
    crop_specs_path = Path(args.crop_specs) if args.crop_specs else (out_dir / "crop-specs.json")
    crop_specs: Dict[str, Any] = read_json(crop_specs_path, {})
    notes_crops: List[Dict[str, Any]] = crop_specs.get("notesCrops", [])
    if notes_crops and notes_doc is not None:
        cropped_count = 0
        for item in notes_crops:
            cid = item["id"]
            pno = int(item["notesPage"])
            set_no = int(item.get("setNo", 0))
            if set_no and set_no not in target_sets:
                continue
            png_path = notes_pages_dir / f"p{pno:03d}.png"
            render_page_png(notes_doc[pno - 1], png_path, args.notes_dpi)
            im = Image.open(png_path).convert("RGB")
            part = crop_by_rect(
                im,
                {"rect": item["rect"], "unit": item.get("unit", "norm")},
                [0.0, 0.0, float(notes_doc[pno - 1].rect.width), float(notes_doc[pno - 1].rect.height)],
            )
            meta = save_optimized_asset(part, assets_dir, grayscale=False)
            assets_manifest[cid] = {
                "id": cid,
                "notesPage": pno,
                "source": "notes",
                **meta,
            }
            cropped_count += 1
        print(f"✓ 裁切笔记标注解析图 {cropped_count} 张")

    write_json(assets_manifest_path, assets_manifest)
    write_json(
        cache_dir / "checkpoint.json",
        {
            "sets": target_sets,
            "updatedAt": datetime.now(timezone.utc).isoformat(),
            "assetEntries": len(assets_manifest),
        },
    )


if __name__ == "__main__":
    main()
