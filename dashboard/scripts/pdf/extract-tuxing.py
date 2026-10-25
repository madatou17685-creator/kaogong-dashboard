#!/usr/bin/env python3
"""
图形推理（刘义恒）· 讲义题目资产提取（作者工具，不参与运行时）

用法：
  python3 scripts/pdf/extract-tuxing.py --sample          # 6 页小样本 + 2 页 sanity
  python3 scripts/pdf/extract-tuxing.py --body            # 印 1–103 全部正文
  python3 scripts/pdf/extract-tuxing.py --pages 5,24,25   # 指定页
  python3 scripts/pdf/extract-tuxing.py --check           # 只校验已有产物

核心事实（M14.0 实测）：
  - 讲义 136 页，无文本层；印刷页 = PDF 页 − 4。
  - 题目图形是嵌入位图。多数题是「复合图」：题干上带 + 四个选项下带在同一张 PNG。
  - 选项格有**稳定的竖线边框**：在选项带内做列投影，5 条竖线 = 4 格，6 条 = 5 格。
    这比 OCR A–D 标签可靠得多（标签是矢量轮廓，整页 OCR 会漏/误读）。
  - 例外：
      * 印27 例12：题干 + 2×2 选项 + 字母在同一张图里 → crop-overrides.json 的 quad；
      * 印71 例1：选项是文字（分组分类）→ text-options override；
      * 印91 例9：选项行下面还有题干大立方体 → parts override；
      * 印25 【例题】：左右两个子题 → 取左题为主，右图作解析图；
      * 印23→24 例8：标题在印23、题干/选项在印24 → cross-page 挂起标题。

输出（content/tuxing/，除 README/src 外全部 gitignored）：
  source/lecture.pdf, source/notes.pdf
  render/printed-pNNN.png       250dpi 整页渲染
  ocr/printed-pNNN.json         逐页 OCR 行
  assets/{sha256}.png           stem / option-A..E / analysis
  source.json                   PDF 元信息
  source-pages.json             印 1–132 的 pdfPage/尺寸/图片数
  question-inventory.json       题目 → 节/考点/题号/印页/资产/裁法/异常
  exceptions.json               需要人工确认的题
  crop-overrides.json           人工裁图覆盖（数据驱动）
  qa-crops.md                   QA 记录
  qa/sample-pNNN.png            整页标注图
  qa/q-pNNN-XX.png              单题 contact sheet
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import os
import re
import subprocess
import sys
import traceback
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

try:
    import fitz  # PyMuPDF
except ImportError:  # pragma: no cover
    sys.stderr.write("error: 缺少 PyMuPDF。安装：python3 -m pip install pymupdf\n")
    sys.exit(2)

try:
    from PIL import Image, ImageDraw, ImageFont, ImageOps
except ImportError:  # pragma: no cover
    sys.stderr.write("error: 缺少 Pillow。安装：python3 -m pip install pillow\n")
    sys.exit(2)

try:
    import numpy as np
except ImportError:  # pragma: no cover
    sys.stderr.write("error: 缺少 numpy。安装：python3 -m pip install numpy\n")
    sys.exit(2)


DASHBOARD_ROOT = Path(__file__).resolve().parents[2]
CONTENT_DIR = DASHBOARD_ROOT / "content" / "tuxing"
DEFAULT_PDF = Path(
    "/Users/faust/Downloads/考公资料/2027判断推理-理论实战讲义（下）图推命题思维.pdf"
)
DEFAULT_NOTES_PDF = Path(
    "/Users/faust/Downloads/考公资料/（完）27刘义恒图推理论命题思维个人笔记_压缩版.pdf"
)

PRINTED_OFFSET = 4
BODY_PRINTED_PAGES = range(1, 104)
ALL_PRINTED_PAGES = range(1, 133)
SAMPLE_PAGES = [5, 23, 24, 25, 27, 71, 91, 44, 51]
CONTEXT_ONLY = {23, 44, 51}

DPI = 250
SCALE = DPI / 72.0
INK_THRESHOLD = 160
WHITE_TRIM = 245

TITLE_RE = re.compile(r"[【\[]\s*例\s*([0-9O]{1,3})\s*[】\]]")
TITLE_FALLBACK_RE = re.compile(r"(?<!例)例\s*([0-9O]{1,3})(?=\s|$)")
TEXT_OPTION_RE = re.compile(r"^\s*([A-E])\s*[.．、]\s*(.+)$")

# 讲义节/考点 → 印页范围 + 题号范围（任务书 §1.2/§4.1/§12）
TOPIC_RANGES: List[Dict[str, Any]] = [    {"section": "第一节 位置规律与相邻比较", "topic": "平移", "pages": (4, 12), "numbers": (1, 12)},
    {"section": "第一节 位置规律与相邻比较", "topic": "旋转/翻转", "pages": (13, 15), "numbers": (13, 15)},
    {"section": "第一节 位置规律与相邻比较", "topic": "相邻比较", "pages": (15, 17), "numbers": (16, 17)},
    {"section": "第二节 样式规律", "topic": "加减同异", "pages": (18, 23), "numbers": (1, 8)},
    {"section": "第二节 样式规律", "topic": "黑白运算", "pages": (24, 27), "numbers": (9, 12)},
    {"section": "第三节 标记", "topic": "标记", "pages": (28, 32), "numbers": (1, 6)},
    {"section": "第四节 属性规律", "topic": "对称", "pages": (33, 39), "numbers": (1, 12)},
    {"section": "第四节 属性规律", "topic": "曲直/开闭", "pages": (39, 41), "numbers": (13, 16)},
    {"section": "第五节 数量规律", "topic": "面", "pages": (44, 50), "numbers": (1, 12)},
    {"section": "第五节 数量规律", "topic": "笔画", "pages": (51, 55), "numbers": (1, 4)},
    {"section": "第五节 数量规律", "topic": "点", "pages": (56, 58), "numbers": (1, 5)},
    {"section": "第五节 数量规律", "topic": "线", "pages": (58, 61), "numbers": (1, 5)},
    {"section": "第五节 数量规律", "topic": "元素", "pages": (61, 67), "numbers": (1, 13)},
    {"section": "第五节 数量规律", "topic": "直角", "pages": (68, 70), "numbers": (1, 3)},
    {"section": "第六节 图形关系", "topic": "图形关系", "pages": (71, 76), "numbers": (1, 10)},
    {"section": "第七节 空间类", "topic": "六面体", "pages": (77, 84), "numbers": (1, 15)},
    {"section": "第七节 空间类", "topic": "四面体", "pages": (84, 86), "numbers": (1, 3)},
    {"section": "第七节 空间类", "topic": "多面体", "pages": (86, 87), "numbers": (1, 2)},
    {"section": "第七节 空间类", "topic": "三视图", "pages": (87, 92), "numbers": (1, 10)},
    {"section": "第七节 空间类", "topic": "截面图", "pages": (92, 96), "numbers": (1, 10)},
    {"section": "第七节 空间类", "topic": "立体拼合", "pages": (96, 99), "numbers": (1, 6)},
    {"section": "第七节 空间类", "topic": "平面拼合", "pages": (98, 103), "numbers": (1, 11)},
]

# 跨节页：p92 例10 属三视图，p98 例1 / p99 例3-4 属平面拼合（页面范围重叠时人工定）
TOPIC_FIXES: Dict[Tuple[str, int], Tuple[str, str]] = {
    ("p092", 10): ("第七节 空间类", "三视图"),
    ("p098", 1): ("第七节 空间类", "平面拼合"),
    ("p099", 3): ("第七节 空间类", "平面拼合"),
    ("p099", 4): ("第七节 空间类", "平面拼合"),
}


# ---------------------------------------------------------------------------
# 基础
# ---------------------------------------------------------------------------


def sha256_bytes(value: bytes) -> str:
    return hashlib.sha256(value).hexdigest()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def ensure_dirs() -> None:
    for name in ("source", "render", "ocr", "assets", "qa"):
        (CONTENT_DIR / name).mkdir(parents=True, exist_ok=True)


def write_json(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def read_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def px_to_pt(value: float) -> float:
    return value / SCALE


def pt_to_px(value: float) -> float:
    return value * SCALE


def round_pt(bbox: Sequence[float]) -> List[float]:
    return [round(float(v), 2) for v in bbox]


# ---------------------------------------------------------------------------
# OCR（stdin，避免沙盒下临时文件 0600 权限问题）
# ---------------------------------------------------------------------------


def tesseract_tsv(
    image: Image.Image, lang: str, psm: int, whitelist: Optional[str] = None
) -> List[Dict[str, Any]]:
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    cmd = ["tesseract", "stdin", "stdout", "-l", lang, "--psm", str(psm)]
    if whitelist:
        cmd += ["-c", f"tessedit_char_whitelist={whitelist}"]
    cmd.append("tsv")
    proc = subprocess.run(cmd, input=buffer.getvalue(), capture_output=True)
    if proc.returncode != 0:
        stderr = proc.stderr.decode("utf-8", "replace")
        raise RuntimeError(f"tesseract failed ({lang}/psm{psm}): {stderr[:300]}")
    text = proc.stdout.decode("utf-8", "replace")
    rows: List[Dict[str, Any]] = []
    for raw in text.splitlines():
        parts = raw.split("\t")
        if len(parts) < 12 or parts[0] == "level":
            continue
        try:
            rows.append(
                {
                    "level": int(parts[0]),
                    "block": int(parts[2]),
                    "par": int(parts[3]),
                    "line": int(parts[4]),
                    "left": float(parts[6]),
                    "top": float(parts[7]),
                    "width": float(parts[8]),
                    "height": float(parts[9]),
                    "conf": float(parts[10]),
                    "text": "\t".join(parts[11:]).strip(),
                }
            )
        except ValueError:
            continue
    return rows


@dataclass
class OcrLine:
    text: str
    bbox: List[float]  # pixels
    conf: float


def group_ocr_lines(rows: Sequence[Dict[str, Any]]) -> List[OcrLine]:
    buckets: Dict[Tuple[int, int, int], List[Dict[str, Any]]] = {}
    for row in rows:
        if row["level"] < 5 or not row["text"]:
            continue
        buckets.setdefault((row["block"], row["par"], row["line"]), []).append(row)
    lines: List[OcrLine] = []
    for _, items in sorted(buckets.items()):
        items = sorted(items, key=lambda item: item["left"])
        left = min(item["left"] for item in items)
        top = min(item["top"] for item in items)
        right = max(item["left"] + item["width"] for item in items)
        bottom = max(item["top"] + item["height"] for item in items)
        lines.append(
            OcrLine(
                text=" ".join(item["text"] for item in items),
                bbox=[left, top, right, bottom],
                conf=min(item["conf"] for item in items),
            )
        )
    lines.sort(key=lambda line: (line.bbox[1], line.bbox[0]))
    return lines


def normalize_text(text: str) -> str:
    return re.sub(r"\s+", "", text)


def text_options_look_valid(options: Sequence[Dict[str, str]]) -> bool:
    """区分真文字选项（①–⑥ 分组）和图片误识别的垃圾文本（DGBOO）。"""
    text = "".join(str(item.get("text", "")) for item in options)
    if not text:
        return False
    latin = sum(1 for char in text if char.isascii() and char.isalpha())
    circled = sum(1 for char in text if char in "①②③④⑤⑥⑦⑧⑨")
    if circled >= 3:
        return True
    if latin > 0.3 * len(text):
        return False
    return True


# ---------------------------------------------------------------------------
# 页面 / 图片块
# ---------------------------------------------------------------------------


@dataclass
class ImageBlock:
    index: int
    bbox: List[float]  # points
    image: Image.Image

    @property
    def width(self) -> int:
        return self.image.width

    @property
    def height(self) -> int:
        return self.image.height


@dataclass
class CellBand:
    block: ImageBlock
    top_px: int
    bottom_px: int
    line_centers_px: List[float]
    cell_centers_px: List[float]
    cells_px: Optional[List[Tuple[float, float]]] = None
    stem_cluster_px: Optional[Tuple[float, float]] = None

    @property
    def cell_count(self) -> int:
        if self.cells_px is not None:
            return len(self.cells_px)
        return len(self.line_centers_px) - 1


def load_image_blocks(page: "fitz.Page") -> List[ImageBlock]:
    blocks: List[ImageBlock] = []
    for block in page.get_text("dict").get("blocks", []):
        if block.get("type") != 1 or not block.get("image"):
            continue
        try:
            image = Image.open(io.BytesIO(block["image"]))
            image.load()
        except Exception:
            continue
        if image.width < 8 or image.height < 8:
            continue
        blocks.append(
            ImageBlock(
                index=len(blocks),
                bbox=[float(v) for v in block["bbox"]],
                image=image,
            )
        )
    blocks.sort(key=lambda item: (item.bbox[1], item.bbox[0]))
    for index, block in enumerate(blocks):
        block.index = index
    return blocks


def render_page(page: "fitz.Page", dpi: int) -> Image.Image:
    pix = page.get_pixmap(dpi=dpi)
    return Image.frombytes("RGB", (pix.width, pix.height), pix.samples)


def find_titles(lines: Sequence[OcrLine], printed_page: int) -> List[Dict[str, Any]]:
    titles: List[Dict[str, Any]] = []
    seen: set[Tuple[int, int]] = set()
    for line in lines:
        text = normalize_text(line.text)
        match = TITLE_RE.search(text) or TITLE_FALLBACK_RE.search(text)
        if not match:
            continue
        try:
            number = int(match.group(1).replace("O", "0"))
        except ValueError:
            continue
        key = (number, int(line.bbox[1] // 12))
        if key in seen:
            continue
        seen.add(key)
        titles.append(
            {
                "number": number,
                "printedPage": printed_page,
                "text": line.text.strip(),
                "bbox": line.bbox,
                "special": False,
            }
        )
    titles.sort(key=lambda item: item["bbox"][1])
    return titles


def find_special_title(lines: Sequence[OcrLine], printed_page: int) -> Optional[Dict[str, Any]]:
    """未编号【例题】（只在印25 黑白运算提速面板出现）。"""
    if printed_page != 25:
        return None
    for line in lines:
        text = normalize_text(line.text)
        if "例题" in text and not TITLE_RE.search(text):
            return {
                "number": None,
                "printedPage": printed_page,
                "text": line.text.strip(),
                "bbox": line.bbox,
                "special": True,
            }
    return None


# ---------------------------------------------------------------------------
# 选项格检测：行带 + 竖线
# ---------------------------------------------------------------------------


def row_bands(gray: np.ndarray, min_ink: int = 2, gap: int = 6) -> List[Tuple[int, int]]:
    ink = (gray < INK_THRESHOLD).sum(axis=1)
    bands: List[Tuple[int, int]] = []
    start: Optional[int] = None
    for index, value in enumerate(ink):
        if value > min_ink and start is None:
            start = index
        elif value <= min_ink and start is not None:
            bands.append((start, index - 1))
            start = None
    if start is not None:
        bands.append((start, len(ink) - 1))
    merged: List[Tuple[int, int]] = []
    for band in bands:
        if merged and band[0] - merged[-1][1] < gap:
            merged[-1] = (merged[-1][0], band[1])
        else:
            merged.append(band)
    return merged


def vertical_lines(sub: np.ndarray, ratio: float = 0.8) -> List[float]:
    """子图里的竖线中心（像素）；竖线 = 该列墨迹覆盖 >= ratio 高度。"""
    height = sub.shape[0]
    if height < 8:
        return []
    cols = (sub < INK_THRESHOLD).sum(axis=0)
    threshold = height * ratio
    runs: List[Tuple[int, int]] = []
    start: Optional[int] = None
    for index, value in enumerate(cols):
        if value >= threshold and start is None:
            start = index
        elif value < threshold and start is not None:
            runs.append((start, index - 1))
            start = None
    if start is not None:
        runs.append((start, len(cols) - 1))
    return [(a + b) / 2.0 for a, b in runs]


def find_cell_bands(blocks: Sequence[ImageBlock]) -> List[CellBand]:
    bands: List[CellBand] = []
    for block in blocks:
        gray = np.array(block.image.convert("L"))
        for top, bottom in row_bands(gray):
            if bottom - top + 1 < 12:
                continue
            sub = gray[top : bottom + 1, :]
            lines = vertical_lines(sub)
            if len(lines) not in (5, 6):
                continue
            spans = [lines[i + 1] - lines[i] for i in range(len(lines) - 1)]
            if not spans or min(spans) < 20:
                continue
            mean = sum(spans) / len(spans)
            if max(abs(span - mean) for span in spans) > mean * 0.08:
                continue
            centers = [(lines[i] + lines[i + 1]) / 2.0 for i in range(len(lines) - 1)]
            bands.append(
                CellBand(
                    block=block,
                    top_px=top,
                    bottom_px=bottom,
                    line_centers_px=lines,
                    cell_centers_px=centers,
                )
            )
    return bands


# ---------------------------------------------------------------------------
# 通用回退：无边框的四/五图横排
# ---------------------------------------------------------------------------


def detect_panel_lines(page: "fitz.Page") -> List[float]:
    """解析/方法面板的灰色横向虚线（PyMuPDF 里是一组细灰矩形）。"""
    lines: List[float] = []
    for drawing in page.get_drawings():
        rect = drawing.get("rect")
        if rect is None or rect.height >= 3 or rect.width < 250:
            continue
        fill = drawing.get("fill")
        color = drawing.get("color")
        tone = fill if fill is not None else color
        if tone is None:
            continue
        if max(tone) - min(tone) < 0.08 and 0.3 < tone[0] < 0.9:
            lines.append(round(float(rect.y0), 1))
    return sorted(set(lines))


def content_boundaries(
    title: Dict[str, Any],
    titles: Sequence[Dict[str, Any]],
    panel_lines: Sequence[float],
    lines: Sequence[OcrLine],
    page_height_pt: float,
) -> List[float]:
    """题干/选项内容区的结束边界：下一题标题、灰色面板顶线、红色方法标题。"""
    title_top = px_to_pt(title["bbox"][1])
    bounds: List[float] = []
    for other in titles:
        if other is title:
            continue
        y = px_to_pt(other["bbox"][1])
        if y > title_top + 2:
            bounds.append(y)
    for y in panel_lines:
        if y > title_top + 2:
            bounds.append(y)
    for line in lines:
        y = px_to_pt(line.bbox[1])
        if y <= title_top + 10:
            continue
        text = normalize_text(line.text)
        if text.startswith(">") or text.startswith("➤") or any(
            key in text
            for key in ("方法", "考点", "思路", "案例分析", "真实测评", "答题思路")
        ):
            bounds.append(y)
    return sorted(set(round(v, 1) for v in bounds if v < page_height_pt - 8))


def find_generic_option_row(
    page_image: Image.Image,
    region_top_pt: float,
    region_bottom_pt: float,
) -> Optional[Dict[str, Any]]:
    """
    在题目内容区里找「4/5 个等距图形簇」的横排。

    用于没有竖线边框的选项行（六面体、三视图、截面、平面拼合等）。
    标签行（A B C D）高度/宽度太小，会被 height/width 门槛排除。
    """
    left = int(pt_to_px(70))
    right = int(pt_to_px(470))
    top = max(0, int(pt_to_px(region_top_pt)))
    bottom = min(page_image.height, int(pt_to_px(region_bottom_pt)))
    if right - left < 100 or bottom - top < 40:
        return None
    gray = np.array(page_image.convert("L").crop((left, top, right, bottom)))
    candidates: List[Dict[str, Any]] = []
    for band_top, band_bottom in row_bands(gray, min_ink=3, gap=5):
        height = band_bottom - band_top + 1
        if height < 30 or height > 320:
            continue
        sub = gray[band_top : band_bottom + 1, :]
        cols = (sub < INK_THRESHOLD).sum(axis=0)
        runs: List[Tuple[int, int]] = []
        start: Optional[int] = None
        for index, value in enumerate(cols):
            if value > 1 and start is None:
                start = index
            elif value <= 1 and start is not None:
                runs.append((start, index - 1))
                start = None
        if start is not None:
            runs.append((start, len(cols) - 1))
        merged: List[Tuple[int, int]] = []
        for run in runs:
            if merged and run[0] - merged[-1][1] < 10:
                merged[-1] = (merged[-1][0], run[1])
            else:
                merged.append(run)
        clusters = [
            (left + a, left + b)
            for a, b in merged
            if 18 <= (b - a + 1) <= 360
        ]
        if len(clusters) not in (4, 5):
            continue
        widths = [b - a + 1 for a, b in clusters]
        centers = [(a + b) / 2.0 for a, b in clusters]
        gaps = [centers[i + 1] - centers[i] for i in range(len(centers) - 1)]
        if not gaps or min(gaps) < 20:
            continue
        mean_gap = sum(gaps) / len(gaps)
        spread = max(abs(gap - mean_gap) for gap in gaps) / mean_gap
        if spread > 0.38:
            continue
        if max(widths) > min(widths) * 3.2:
            continue
        if max(widths) < 28:
            continue
        candidates.append(
            {
                "topPx": top + band_top,
                "bottomPx": top + band_bottom,
                "clusters": clusters,
                "count": len(clusters),
                "spread": spread,
            }
        )
    if not candidates:
        return None
    # 最下面的候选就是选项行（题干在上方）
    candidates.sort(key=lambda item: (item["bottomPx"], -item["count"]))
    return candidates[-1]


def crop_block_region(
    block: ImageBlock,
    x0_pt: float,
    x1_pt: float,
    y0_pt: float,
    y1_pt: float,
    margin_pt: float = 1.5,
) -> Optional[Image.Image]:
    bx0, by0, bx1, by1 = block.bbox
    if bx1 <= bx0 or by1 <= by0:
        return None
    sx = block.width / (bx1 - bx0)
    sy = block.height / (by1 - by0)
    px0 = (max(x0_pt, bx0) - bx0) * sx - margin_pt * sx
    px1 = (min(x1_pt, bx1) - bx0) * sx + margin_pt * sx
    py0 = (max(y0_pt, by0) - by0) * sy - margin_pt * sy
    py1 = (min(y1_pt, by1) - by0) * sy + margin_pt * sy
    return crop_block_pixels(block, [px0, py0, px1, py1])


def crop_block_intersecting(
    block: ImageBlock,
    x0_pt: float,
    x1_pt: float,
    y0_pt: float,
    y1_pt: float,
) -> Optional[Image.Image]:
    return crop_block_region(block, x0_pt, x1_pt, y0_pt, y1_pt, margin_pt=1.5)


def crop_page_cluster(
    page_image: Image.Image,
    x0_px: float,
    x1_px: float,
    y0_px: float,
    y1_px: float,
) -> Optional[Image.Image]:
    left = max(0, int(round(x0_px)) - 3)
    right = min(page_image.width, int(round(x1_px)) + 3)
    top = max(0, int(round(y0_px)) - 3)
    bottom = min(page_image.height, int(round(y1_px)) + 3)
    if right - left < 6 or bottom - top < 6:
        return None
    return page_image.crop((left, top, right, bottom))


def strip_column_centers(strip: Image.Image) -> List[float]:
    """标签条内的字母 x 中心（条内坐标）。"""
    gray = np.array(strip.convert("L"))
    cols = (gray < INK_THRESHOLD).sum(axis=0)
    runs: List[Tuple[int, int]] = []
    start: Optional[int] = None
    for index, value in enumerate(cols):
        if value > 0 and start is None:
            start = index
        elif value == 0 and start is not None:
            runs.append((start, index - 1))
            start = None
    if start is not None:
        runs.append((start, len(cols) - 1))
    merged: List[Tuple[int, int]] = []
    for run in runs:
        if merged and run[0] - merged[-1][1] < 8:
            merged[-1] = (merged[-1][0], run[1])
        else:
            merged.append(run)
    clusters = [(a, b) for a, b in merged if 6 <= (b - a + 1) <= 60]
    return [(a + b) / 2.0 for a, b in clusters]


def find_labeled_block_rows(
    page_image: Image.Image,
    blocks: Sequence[ImageBlock],
    region_top_pt: float,
    region_bottom_pt: float,
) -> List[Dict[str, Any]]:
    """
    用选项字母 A–D 反向定位选项行：在每条图形带下方 OCR 一条 13pt 标签条。
    这对「无边框/连续边框/题干在左」的选项行都有效，比竖线更通用。
    """
    candidates: List[Dict[str, Any]] = []
    for block in blocks:
        gray = np.array(block.image.convert("L"))
        for top, bottom in row_bands(gray, min_ink=1, gap=3):
            height = bottom - top + 1
            if height < 25 or height > 340:
                continue
            bottom_pt = band_bottom_pt_of(block, bottom)
            top_pt = band_top_pt_of(block, top)
            if bottom_pt < region_top_pt - 1 or top_pt > region_bottom_pt - 1:
                continue
            left_px = int(pt_to_px(block.bbox[0]))
            right_px = int(pt_to_px(block.bbox[2]))
            for offset in (-8, -4, 0, 1, 2, 3):
                strip_top_px = int(pt_to_px(bottom_pt + offset))
                strip_bottom_px = strip_top_px + int(pt_to_px(13))
                if strip_top_px < 0 or strip_bottom_px > page_image.height:
                    continue
                strip = page_image.crop(
                    (left_px, strip_top_px, right_px, strip_bottom_px)
                )
                if strip.width < 40 or strip.height < 8:
                    continue
                try:
                    rows = tesseract_tsv(strip, "eng", 7, "ABCDE")
                except RuntimeError:
                    continue
                text = normalize_text(" ".join(row["text"] for row in rows))
                letters = [char for char in text if char in "ABCDE"]
                if len(letters) < 3:
                    continue
                # 必须是 A..E 的子序列且无重复
                expected = [char for char in "ABCDE" if char in set(letters)]
                if letters != expected:
                    continue
                centers_local = strip_column_centers(strip)
                if not 4 <= len(centers_local) <= 5:
                    # 标签条里可能混入图线；不足 4/5 个簇时换一个 offset 再试
                    continue
                centers_abs = [left_px + value for value in centers_local]
                candidates.append(
                    {
                        "block": block,
                        "topPx": top,
                        "bottomPx": bottom,
                        "topPt": top_pt,
                        "bottomPt": bottom_pt,
                        "letters": letters,
                        "centersPx": centers_abs,
                    }
                )
                break
    # 同一 block/band 只保留一个
    deduped: List[Dict[str, Any]] = []
    for candidate in candidates:
        duplicate = False
        for existing in deduped:
            if (
                candidate["block"].index == existing["block"].index
                and abs(candidate["topPx"] - existing["topPx"]) < 6
            ):
                duplicate = True
                break
        if not duplicate:
            deduped.append(candidate)
    return deduped


def build_question_from_labeled_row(
    *,
    title: Dict[str, Any],
    row: Dict[str, Any],
    blocks: Sequence[ImageBlock],
    page_image: Image.Image,
    region_end_pt: float,
    analysis_end_pt: Optional[float],
    question_id: str,
    answer_key: Dict[str, Dict[str, Any]],
    ocr_lines: Sequence[OcrLine],
) -> Dict[str, Any]:
    block = row["block"]
    row_top_pt = row["topPt"]
    row_bottom_pt = row["bottomPt"]
    centers_pt = [px_to_pt(value) for value in row["centersPx"]]
    count = min(5, len(centers_pt))
    centers_pt = centers_pt[:count]
    letters = ["A", "B", "C", "D", "E"][:count]
    spacing = (
        (centers_pt[-1] - centers_pt[0]) / (count - 1) if count > 1 else 30.0
    )
    warnings: List[str] = []
    crop_method = "label-row"

    options: Dict[str, Dict[str, Any]] = {}
    for index, letter in enumerate(letters):
        cell_left = centers_pt[index] - spacing / 2.0
        cell_right = centers_pt[index] + spacing / 2.0
        part = crop_block_region(
            block, cell_left, cell_right, row_top_pt, row_bottom_pt, margin_pt=1.5
        )
        if part is None:
            part = crop_page_region(
                page_image,
                [cell_left, row_top_pt, cell_right, row_bottom_pt],
            )
            if part is not None:
                warnings.append(f"option-{letter}-from-page-render")
        if part is not None:
            rel, width, height = save_asset(trim_white(part), grayscale=True)
            options[letter] = {"src": rel, "width": width, "height": height}

    # 题干：同一块上方（题干在上）或选项格左侧（题干在左）；按墨迹择优
    stem_image: Optional[Image.Image] = None
    stem_source = "same-block-above"
    above_image: Optional[Image.Image] = None
    left_image: Optional[Image.Image] = None
    above_px = int(
        (row_top_pt - block.bbox[1])
        / max(1e-6, block.bbox[3] - block.bbox[1])
        * block.height
    )
    if above_px > 8:
        part = crop_block_pixels(block, [0, 0, block.width, above_px - 2])
        if part is not None:
            above_image = trim_white(part)
    first_cell_left = centers_pt[0] - spacing / 2.0
    if first_cell_left > block.bbox[0] + 10:
        part = crop_block_region(
            block,
            block.bbox[0],
            first_cell_left,
            row_top_pt,
            row_bottom_pt,
            margin_pt=1.0,
        )
        if part is not None:
            left_image = trim_white(part)
    if above_image is not None and left_image is not None:
        above_ink = ink_pixels(above_image)
        left_ink = ink_pixels(left_image)
        if above_ink >= max(100, left_ink * 0.5):
            stem_image = above_image
        else:
            stem_image = left_image
            stem_source = "left-of-options"
    elif above_image is not None:
        stem_image = above_image
    elif left_image is not None:
        stem_image = left_image
        stem_source = "left-of-options"
    if stem_image is None:
        above = [
            item
            for item in blocks
            if item.index != block.index
            and item.bbox[1] >= px_to_pt(title["bbox"][1]) - 1
            and item.bbox[3] <= row_top_pt + 2
        ]
        if above:
            stem_image = compose_blocks_by_row(above, page_image)
            stem_source = "above-blocks"
    if stem_image is None:
        fallback = crop_page_region(
            page_image,
            [70, px_to_pt(title["bbox"][3]) + 2, 470, row_top_pt - 2],
        )
        if fallback is not None:
            stem_image = trim_white(fallback)
            stem_source = "page-render"
            crop_method = "label-row+page"
            warnings.append("stem-from-page-render")
    if stem_image is None:
        warnings.append("missing-stem")

    analyses_end = analysis_end_pt if analysis_end_pt is not None else region_end_pt
    analysis_blocks: List[ImageBlock] = []
    if has_analysis_header(ocr_lines, row_bottom_pt, analyses_end):
        analysis_blocks = [
            item
            for item in blocks
            if item.bbox[1] >= row_bottom_pt - 2 and item.bbox[1] < analyses_end - 1
        ]
    analysis_image = compose_blocks_by_row(analysis_blocks, page_image)

    assets: Dict[str, Any] = {}
    if stem_image is not None:
        rel, width, height = save_asset(stem_image, grayscale=True)
        assets["stem"] = {"src": rel, "width": width, "height": height}
    if options:
        assets["options"] = options
    if analysis_image is not None:
        rel, width, height = save_asset(analysis_image, grayscale=False)
        assets["analysis"] = {"src": rel, "width": width, "height": height}

    topic = classify_topic(int(title.get("printedPage") or 0), title.get("number"), False)
    answer = lookup_answer(
        answer_key,
        topic["section"],
        topic["topic"],
        title.get("number"),
        False,
        int(title.get("printedPage") or 0),
    )
    return {
        "id": question_id,
        "printedPage": int(title.get("printedPage") or 0),
        "titlePage": int(title.get("printedPage") or 0),
        "pdfPage": int(title.get("printedPage") or 0) + PRINTED_OFFSET,
        "title": title.get("text"),
        "titleOcr": title.get("text"),
        "number": title.get("number"),
        "special": False,
        "section": topic["section"],
        "topic": topic["topic"],
        "answer": answer.get("answer") if answer else None,
        "answerSource": answer.get("answerSource") if answer else None,
        "answerNote": answer.get("answerNote") if answer else None,
        "labels": letters,
        "optionKind": "image",
        "bbox": {
            "title": round_pt([px_to_pt(v) for v in title["bbox"]]),
            "optionsBand": [round(row_top_pt, 2), round(row_bottom_pt, 2)],
            "stem": round_pt([70, px_to_pt(title["bbox"][3]), 470, row_top_pt]),
        },
        "assets": assets,
        "cropMethod": crop_method,
        "stemSource": stem_source,
        "cellCount": count,
        "analysisBlockCount": len(analysis_blocks),
        "warnings": warnings,
    }


def build_question_from_generic_row(
    *,
    title: Dict[str, Any],
    row: Dict[str, Any],
    blocks: Sequence[ImageBlock],
    page_image: Image.Image,
    region_end_pt: float,
    analysis_end_pt: Optional[float],
    question_id: str,
    answer_key: Dict[str, Dict[str, Any]],
    ocr_lines: Sequence[OcrLine],
) -> Dict[str, Any]:
    row_top_pt = px_to_pt(row["topPx"])
    row_bottom_pt = px_to_pt(row["bottomPx"])
    analyses_end = analysis_end_pt if analysis_end_pt is not None else region_end_pt
    warnings: List[str] = []
    crop_method = "generic-row"

    clusters = row["clusters"]
    letters = ["A", "B", "C", "D", "E"][: len(clusters)]
    options: Dict[str, Dict[str, Any]] = {}
    for idx, letter in enumerate(letters):
        x0_px, x1_px = clusters[idx]
        x0_pt, x1_pt = px_to_px_inv(x0_px), px_to_px_inv(x1_px)
        part = None
        # 优先从与选项簇重叠最多的嵌入图取像素
        best_block = None
        best_overlap = 0.0
        for block in blocks:
            bx0, by0, bx1, by1 = block.bbox
            if by1 < row_top_pt - 2 or by0 > row_bottom_pt + 2:
                continue
            overlap = min(x1_pt, bx1) - max(x0_pt, bx0)
            if overlap > best_overlap:
                best_overlap = overlap
                best_block = block
        if best_block is not None and best_overlap > 2:
            part = crop_block_intersecting(
                best_block, x0_pt, x1_pt, row_top_pt, row_bottom_pt
            )
        if part is None:
            part = crop_page_cluster(
                page_image, x0_px, x1_px, row["topPx"], row["bottomPx"]
            )
            crop_method = "generic-row+page"
            warnings.append(f"option-{letter}-from-page-render")
        if part is not None:
            rel, width, height = save_asset(trim_white(part), grayscale=True)
            options[letter] = {"src": rel, "width": width, "height": height}

    # 题干：先看选项行是否在同一块复合图里；否则取上方块
    stem_image: Optional[Image.Image] = None
    stem_source = "above-blocks"
    containing = [
        block
        for block in blocks
        if block.bbox[1] <= row_top_pt + 2 and block.bbox[3] >= row_bottom_pt - 2
    ]
    if containing:
        block = max(containing, key=lambda item: item.bbox[2] - item.bbox[0])
        bx0, by0, bx1, by1 = block.bbox
        y1 = min(by1, row_top_pt)
        if y1 > by0 + 4:
            part = crop_block_pixels(
                block,
                [
                    0,
                    0,
                    block.width,
                    int((y1 - by0) / (by1 - by0) * block.height),
                ],
            )
            if part is not None:
                stem_image = trim_white(part)
                stem_source = "same-block"
    if stem_image is None:
        above = [
            block
            for block in blocks
            if block.bbox[1] >= px_to_pt(title["bbox"][1]) - 1
            and block.bbox[3] <= row_top_pt + 2
        ]
        above = [
            block
            for block in above
            if block.bbox[2] - block.bbox[0] > 10
        ]
        if above:
            stem_image = compose_blocks_by_row(above, page_image)
    if stem_image is None:
        fallback = crop_page_region(
            page_image,
            [70, px_to_pt(title["bbox"][3]) + 2, 470, row_top_pt - 2],
        )
        if fallback is not None:
            stem_image = trim_white(fallback)
            stem_source = "page-render"
            crop_method = "generic-row+page"
            warnings.append("stem-from-page-render")
    if stem_image is None:
        warnings.append("missing-stem")

    # 解析：只取灰色面板内的嵌入图
    analysis_blocks: List[ImageBlock] = []
    if has_analysis_header(ocr_lines, row_bottom_pt, analyses_end):
        analysis_blocks = [
            block
            for block in blocks
            if block.bbox[1] >= row_bottom_pt - 2
            and block.bbox[1] < analyses_end - 1
        ]
    analysis_image = compose_blocks_by_row(analysis_blocks, page_image)

    assets: Dict[str, Any] = {}
    if stem_image is not None:
        rel, width, height = save_asset(stem_image, grayscale=True)
        assets["stem"] = {"src": rel, "width": width, "height": height}
    if options:
        assets["options"] = options
    if analysis_image is not None:
        rel, width, height = save_asset(analysis_image, grayscale=False)
        assets["analysis"] = {"src": rel, "width": width, "height": height}

    topic = classify_topic(int(title.get("printedPage") or 0), title.get("number"), False)
    answer = lookup_answer(
        answer_key,
        topic["section"],
        topic["topic"],
        title.get("number"),
        False,
        int(title.get("printedPage") or 0),
    )
    return {
        "id": question_id,
        "printedPage": int(title.get("printedPage") or 0),
        "titlePage": int(title.get("printedPage") or 0),
        "pdfPage": int(title.get("printedPage") or 0) + PRINTED_OFFSET,
        "title": title.get("text"),
        "titleOcr": title.get("text"),
        "number": title.get("number"),
        "special": False,
        "section": topic["section"],
        "topic": topic["topic"],
        "answer": answer.get("answer") if answer else None,
        "answerSource": answer.get("answerSource") if answer else None,
        "answerNote": answer.get("answerNote") if answer else None,
        "labels": letters,
        "optionKind": "image",
        "bbox": {
            "title": round_pt([px_to_pt(v) for v in title["bbox"]]),
            "optionsBand": [round(row_top_pt, 2), round(row_bottom_pt, 2)],
            "stem": round_pt([70, px_to_pt(title["bbox"][3]), 470, row_top_pt]),
        },
        "assets": assets,
        "cropMethod": crop_method,
        "stemSource": stem_source,
        "cellCount": len(clusters),
        "analysisBlockCount": len(analysis_blocks),
        "warnings": warnings,
    }


def px_to_px_inv(value: float) -> float:
    """通用回退里簇坐标是页面像素；这个函数只是显式命名，便于阅读。"""
    return px_to_pt(value)


def find_side_by_side_rows(blocks: Sequence[ImageBlock]) -> List[CellBand]:
    """
    题干在左、四个选项在右的同一行布局（印78 例1 的展开图 + 四个立方体；
    印94 例4/5 的立体图 + 四个选项）。用右起 5 条等距竖线切出 4 个选项格，
    左侧（第一条线之前）作为题干。
    """
    rows: List[CellBand] = []
    for block in blocks:
        gray = np.array(block.image.convert("L"))
        for top, bottom in row_bands(gray, min_ink=1, gap=3):
            height = bottom - top + 1
            if height < 30 or height > 420:
                continue
            sub = gray[top : bottom + 1, :]
            lines = vertical_lines(sub, ratio=0.55)
            if len(lines) < 5:
                continue
            best: Optional[Tuple[List[float], List[float]]] = None
            for index in range(len(lines) - 4):
                group = lines[index : index + 5]
                spans = [group[i + 1] - group[i] for i in range(4)]
                mean = sum(spans) / 4.0
                if mean < 25:
                    continue
                if max(abs(span - mean) for span in spans) > mean * 0.16:
                    continue
                if group[0] < 20:
                    continue
                if best is None or group[0] > best[0][0]:
                    best = (group, spans)
            if best is None:
                continue
            group, _ = best
            cells = [(group[i], group[i + 1]) for i in range(4)]
            rows.append(
                CellBand(
                    block=block,
                    top_px=top,
                    bottom_px=bottom,
                    line_centers_px=[],
                    cell_centers_px=[(a + b) / 2.0 for a, b in cells],
                    cells_px=cells,
                    stem_cluster_px=(0, max(1.0, group[0] - 3.0)),
                )
            )
    return rows


def find_block_rows(blocks: Sequence[ImageBlock]) -> List[CellBand]:
    """
    在嵌入图内部找「4/5 个等距图形簇」的横排（不要求竖线边框）。

    典型：六面体/三视图/截面的选项行。若一行是「一个宽题干 + 4 个等距选项」
    （如印78 例1 的展开图 + 四个立方体），把宽块记为 stem_cluster，后 4 个作选项。
    """
    rows: List[CellBand] = []
    for block in blocks:
        gray = np.array(block.image.convert("L"))
        for top, bottom in row_bands(gray, min_ink=1, gap=3):
            height = bottom - top + 1
            if height < 18 or height > 380:
                continue
            inner_top = top + 4
            inner_bottom = bottom - 4
            if inner_bottom - inner_top < 10:
                continue
            sub = gray[inner_top : inner_bottom + 1, :]
            cols = (sub < INK_THRESHOLD).sum(axis=0)
            runs: List[Tuple[int, int]] = []
            start: Optional[int] = None
            for index, value in enumerate(cols):
                if value > 0 and start is None:
                    start = index
                elif value == 0 and start is not None:
                    runs.append((start, index - 1))
                    start = None
            if start is not None:
                runs.append((start, len(cols) - 1))
            merged: List[Tuple[int, int]] = []
            for run in runs:
                if merged and run[0] - merged[-1][1] < 8:
                    merged[-1] = (merged[-1][0], run[1])
                else:
                    merged.append(run)
            clusters = [
                (a, b) for a, b in merged if 12 <= (b - a + 1) <= 360
            ]
            if not clusters:
                continue
            stem_cluster: Optional[Tuple[int, int]] = None
            cells = clusters
            if len(clusters) == 5:
                widths = [b - a + 1 for a, b in clusters]
                heights = []
                for a, b in clusters:
                    column = gray[inner_top : inner_bottom + 1, a : b + 1]
                    ink_rows = np.where((column < INK_THRESHOLD).any(axis=1))[0]
                    heights.append(
                        int(ink_rows[-1] - ink_rows[0] + 1) if len(ink_rows) else 0
                    )
                rest_width_mean = sum(widths[1:]) / 4.0
                rest_height_mean = sum(heights[1:]) / 4.0
                if (
                    widths[0] > rest_width_mean * 1.4
                    or heights[0] > rest_height_mean * 1.08
                ):
                    stem_cluster = clusters[0]
                    cells = clusters[1:]
            if len(cells) not in (4, 5):
                continue
            widths = [b - a + 1 for a, b in cells]
            centers = [(a + b) / 2.0 for a, b in cells]
            gaps = [centers[i + 1] - centers[i] for i in range(len(centers) - 1)]
            if not gaps or min(gaps) < 18:
                continue
            mean_gap = sum(gaps) / len(gaps)
            spread = max(abs(gap - mean_gap) for gap in gaps) / mean_gap
            if spread > 0.35:
                continue
            if max(widths) > min(widths) * 3.0 or max(widths) < 18:
                continue
            rows.append(
                CellBand(
                    block=block,
                    top_px=top,
                    bottom_px=bottom,
                    line_centers_px=[],
                    cell_centers_px=centers,
                    cells_px=cells,
                    stem_cluster_px=stem_cluster,
                )
            )
    return rows


def band_top_pt_of(block: ImageBlock, top_px: int) -> float:
    bx0, by0, bx1, by1 = block.bbox
    return by0 + top_px / block.height * (by1 - by0)


def band_bottom_pt_of(block: ImageBlock, bottom_px: int) -> float:
    bx0, by0, bx1, by1 = block.bbox
    return by0 + bottom_px / block.height * (by1 - by0)


def crop_block_pixels(block: ImageBlock, bbox_px: Sequence[float]) -> Optional[Image.Image]:
    x0, y0, x1, y1 = [int(round(v)) for v in bbox_px]
    x0 = max(0, x0)
    y0 = max(0, y0)
    x1 = min(block.width, x1)
    y1 = min(block.height, y1)
    if x1 - x0 < 4 or y1 - y0 < 4:
        return None
    return block.image.crop((x0, y0, x1, y1))


def crop_page_region(
    page_image: Image.Image,
    bbox_pt: Sequence[float],
    margin_pt: float = 1.5,
) -> Optional[Image.Image]:
    x0, y0, x1, y1 = [float(v) for v in bbox_pt]
    left = max(0, int(round(pt_to_px(x0 - margin_pt))))
    right = min(page_image.width, int(round(pt_to_px(x1 + margin_pt))))
    top = max(0, int(round(pt_to_px(y0 - margin_pt))))
    bottom = min(page_image.height, int(round(pt_to_px(y1 + margin_pt))))
    if right - left < 6 or bottom - top < 6:
        return None
    return page_image.crop((left, top, right, bottom))


def trim_white(image: Image.Image, pad: int = 4) -> Image.Image:
    arr = np.array(image.convert("L"))
    mask = arr < WHITE_TRIM
    if not mask.any():
        return image
    rows = np.where(mask.any(axis=1))[0]
    cols = np.where(mask.any(axis=0))[0]
    top = max(0, int(rows[0]) - pad)
    bottom = min(arr.shape[0], int(rows[-1]) + 1 + pad)
    left = max(0, int(cols[0]) - pad)
    right = min(arr.shape[1], int(cols[-1]) + 1 + pad)
    return image.crop((left, top, right, bottom))


def ink_pixels(image: Image.Image) -> int:
    return int((np.array(image.convert("L")) < INK_THRESHOLD).sum())


def compose_vertical(images: Sequence[Image.Image], gap: int = 10) -> Optional[Image.Image]:
    cleaned = [image.convert("RGB") for image in images if image is not None]
    if not cleaned:
        return None
    if len(cleaned) == 1:
        return cleaned[0]
    width = max(image.width for image in cleaned)
    height = sum(image.height for image in cleaned) + gap * (len(cleaned) - 1)
    canvas = Image.new("RGB", (width, height), "white")
    y = 0
    for image in cleaned:
        canvas.paste(image, ((width - image.width) // 2, y))
        y += image.height + gap
    return canvas


def compose_horizontal(images: Sequence[Image.Image], gap: int = 10) -> Optional[Image.Image]:
    cleaned = [image.convert("RGB") for image in images if image is not None]
    if not cleaned:
        return None
    if len(cleaned) == 1:
        return cleaned[0]
    height = max(image.height for image in cleaned)
    width = sum(image.width for image in cleaned) + gap * (len(cleaned) - 1)
    canvas = Image.new("RGB", (width, height), "white")
    x = 0
    for image in cleaned:
        canvas.paste(image, (x, (height - image.height) // 2))
        x += image.width + gap
    return canvas


def compose_blocks_by_row(
    blocks: Sequence[ImageBlock],
    page_image: Image.Image,
    crop_whole: bool = True,
) -> Optional[Image.Image]:
    """按 y 重叠把块分组成行；行内横排，行间纵排。"""
    if not blocks:
        return None
    sorted_blocks = sorted(blocks, key=lambda item: (item.bbox[1], item.bbox[0]))
    rows: List[List[ImageBlock]] = []
    for block in sorted_blocks:
        placed = False
        for row in rows:
            row_top = min(item.bbox[1] for item in row)
            row_bottom = max(item.bbox[3] for item in row)
            overlap = min(row_bottom, block.bbox[3]) - max(row_top, block.bbox[1])
            if overlap > 0.4 * min(row_bottom - row_top, block.bbox[3] - block.bbox[1]):
                row.append(block)
                placed = True
                break
        if not placed:
            rows.append([block])
    row_images: List[Image.Image] = []
    for row in rows:
        parts = []
        for block in row:
            if crop_whole:
                part = crop_block_pixels(block, [0, 0, block.width, block.height])
            else:
                part = crop_page_region(page_image, block.bbox)
            if part is not None:
                parts.append(trim_white(part))
        composed = compose_horizontal(parts, gap=10)
        if composed is not None:
            row_images.append(composed)
    return compose_vertical(row_images, gap=10) if row_images else None


# ---------------------------------------------------------------------------
# 题号 / 节考点 / 答案
# ---------------------------------------------------------------------------


def classify_topic(printed_page: int, number: Optional[int], special: bool) -> Dict[str, Optional[str]]:
    if special:
        return {"section": "第二节 样式规律", "topic": "黑白运算"}
    if number is None:
        return {"section": None, "topic": None}
    matches = [
        item
        for item in TOPIC_RANGES
        if item["pages"][0] <= printed_page <= item["pages"][1]
        and item["numbers"][0] <= number <= item["numbers"][1]
    ]
    if not matches:
        return {"section": None, "topic": None}
    matches.sort(key=lambda item: (item["pages"][1] - item["pages"][0], item["pages"][0]))
    return {"section": matches[0]["section"], "topic": matches[0]["topic"]}


def heading_topic(text: str) -> Optional[Tuple[str, str]]:
    """从「考点N：xxx」「第N节 xxx」行识别当前节/考点。"""
    if "截面图" in text and "考点" in text:
        return ("第七节 空间类", "截面图")
    if "立体拼合" in text and "考点" in text:
        return ("第七节 空间类", "立体拼合")
    if "平面拼合" in text and "考点" in text:
        return ("第七节 空间类", "平面拼合")
    if "三视图" in text and "考点" in text:
        return ("第七节 空间类", "三视图")
    if "多面体" in text and "考点" in text:
        return ("第七节 空间类", "多面体")
    if "六面体" in text and "考点" in text:
        return ("第七节 空间类", "六面体")
    if "图形关系" in text and ("考点" in text or "节" in text):
        return ("第六节 图形关系", "图形关系")
    if "直角" in text and "考点" in text:
        return ("第五节 数量规律", "直角")
    if "元素" in text and "考点" in text:
        return ("第五节 数量规律", "元素")
    if "笔画" in text and "考点" in text:
        return ("第五节 数量规律", "笔画")
    if "考点三" in text and "点" in text:
        return ("第五节 数量规律", "点")
    if "考点四" in text and "线" in text:
        return ("第五节 数量规律", "线")
    if "考点一" in text and "面" in text:
        return ("第五节 数量规律", "面")
    if "对称" in text and ("考点" in text or "第四节" in text):
        return ("第四节 属性规律", "对称")
    if ("曲直" in text or "开闭" in text) and "考点" in text:
        return ("第四节 属性规律", "曲直/开闭")
    if "标记" in text and ("考点" in text or "第三节" in text):
        return ("第三节 标记", "标记")
    if "黑白运算" in text and "考点" in text:
        return ("第二节 样式规律", "黑白运算")
    if "加减同异" in text and "考点" in text:
        return ("第二节 样式规律", "加减同异")
    if "平移" in text and "考点" in text:
        return ("第一节 位置规律与相邻比较", "平移")
    if ("旋转" in text or "翻转" in text) and "考点" in text:
        return ("第一节 位置规律与相邻比较", "旋转/翻转")
    if "相邻比较" in text and "考点" in text:
        return ("第一节 位置规律与相邻比较", "相邻比较")
    return None


def build_topic_timeline(ocr_dir: Path, pages: Sequence[int]) -> List[Tuple[int, float, str, str]]:
    timeline: List[Tuple[int, float, str, str]] = []
    for printed in sorted(set(pages)):
        path = ocr_dir / f"printed-p{printed:03d}.json"
        if not path.exists():
            continue
        payload = read_json(path)
        for line in payload.get("lines", []):
            text = normalize_text(str(line.get("text", "")))
            topic = heading_topic(text)
            if topic is None:
                continue
            timeline.append((printed, float(line["bbox"][1]), topic[0], topic[1]))
    timeline.sort(key=lambda item: (item[0], item[1]))
    return timeline


def reclassify_questions(
    questions: Sequence[Dict[str, Any]],
    timeline: Sequence[Tuple[int, float, str, str]],
    answer_key: Dict[str, Dict[str, Any]],
) -> None:
    """按「考点/节」标题重排节/考点，再重查答案；解决 92/98 等跨节页。"""
    for question in questions:
        if question.get("special"):
            continue
        title_page = int(question.get("titlePage") or question.get("printedPage") or 0)
        title_bbox = question.get("bbox", {}).get("title") or [0, 0, 0, 0]
        title_y = float(title_bbox[1])
        before = [
            item
            for item in timeline
            if item[0] < title_page
            or (item[0] == title_page and item[1] <= title_y)
        ]
        if before:
            section, topic = before[-1][2], before[-1][3]
        else:
            fallback = classify_topic(
                int(question.get("printedPage") or 0),
                question.get("number"),
                False,
            )
            section, topic = fallback["section"], fallback["topic"]
        question["section"] = section
        question["topic"] = topic
        answer = lookup_answer(
            answer_key,
            section,
            topic,
            question.get("number"),
            False,
            int(question.get("printedPage") or 0),
        )
        if answer:
            question["answer"] = answer.get("answer")
            question["answerSource"] = answer.get("answerSource")
            question["answerNote"] = answer.get("answerNote")


def load_answer_key() -> Dict[str, Dict[str, Any]]:
    path = CONTENT_DIR / "answer-key.json"
    if not path.exists():
        return {}
    try:
        payload = read_json(path)
    except Exception:
        return {}
    index: Dict[str, Dict[str, Any]] = {}
    for section in payload.get("sections", []):
        section_name = section.get("section")
        for topic in section.get("topics", []):
            topic_name = topic.get("topic")
            for entry in topic.get("ranges", []):
                answers = entry.get("answers", "")
                start = int(entry.get("from", 1))
                for offset, letter in enumerate(answers):
                    index[f"{section_name}|{topic_name}|{start + offset}"] = {
                        "answer": letter,
                        "answerSource": "answer-key",
                        "range": f"{entry.get('from')}-{entry.get('to')}",
                        "answers": answers,
                    }
    for entry in payload.get("specialAnswers", []):
        index[f"special|{entry.get('printedPage')}|{entry.get('answer')}"] = entry
    return index


def lookup_answer(
    answer_key: Dict[str, Dict[str, Any]],
    section: Optional[str],
    topic: Optional[str],
    number: Optional[int],
    special: bool,
    printed_page: int,
) -> Optional[Dict[str, Any]]:
    if special:
        for key, value in answer_key.items():
            if key.startswith(f"special|{printed_page}|"):
                return value
        return None
    if section is None or topic is None or number is None:
        return None
    return answer_key.get(f"{section}|{topic}|{number}")


# ---------------------------------------------------------------------------
# 单题构建
# ---------------------------------------------------------------------------


def save_asset(image: Image.Image, grayscale: bool = False) -> Tuple[str, int, int]:
    if grayscale:
        image = image.convert("L")
    else:
        image = image.convert("RGB")
    buffer = io.BytesIO()
    image.save(buffer, format="PNG", optimize=True)
    payload = buffer.getvalue()
    digest = sha256_bytes(payload)
    target = CONTENT_DIR / "assets" / f"{digest}.png"
    target.parent.mkdir(parents=True, exist_ok=True)
    if not target.exists():
        target.write_bytes(payload)
    return f"assets/{digest}.png", image.width, image.height


def has_analysis_header(lines: Sequence[OcrLine], y_start_pt: float, y_end_pt: float) -> bool:
    """解析面板的红色标题「◆破解出题者“小心思”」；OCR 常把「破」认成「下」。"""
    for line in lines:
        y = px_to_pt(line.bbox[1])
        if y < y_start_pt - 2 or y > y_end_pt + 2:
            continue
        text = normalize_text(line.text)
        if "破解" in text or ("出题者" in text and "小心" in text):
            return True
    return False


def build_question_from_cell_band(
    *,
    title: Dict[str, Any],
    cell_band: CellBand,
    blocks: Sequence[ImageBlock],
    region_end_pt: float,
    page_image: Image.Image,
    question_id: str,
    answer_key: Dict[str, Dict[str, Any]],
    ocr_lines: Sequence[OcrLine],
    analysis_end_pt: Optional[float] = None,
    special: bool = False,
    analysis_block: Optional[ImageBlock] = None,
) -> Dict[str, Any]:
    block = cell_band.block
    bx0, by0, bx1, by1 = block.bbox
    band_top_pt_value = band_top_pt_of(block, cell_band.top_px)
    band_bottom_pt_value = band_bottom_pt_of(block, cell_band.bottom_px)
    warnings: List[str] = []
    crop_method = "cell-band"

    # 选项：按竖线切格，从嵌入图取像素
    options: Dict[str, Dict[str, Any]] = {}
    letters = ["A", "B", "C", "D", "E"][: cell_band.cell_count]
    for idx, letter in enumerate(letters):
        if cell_band.cells_px is not None:
            x0, x1 = cell_band.cells_px[idx]
        else:
            x0 = cell_band.line_centers_px[idx]
            x1 = cell_band.line_centers_px[idx + 1]
        part = crop_block_pixels(
            block,
            [
                x0 + 1,
                cell_band.top_px + 1,
                x1 - 1,
                cell_band.bottom_px - 1,
            ],
        )
        if part is not None:
            rel, width, height = save_asset(trim_white(part), grayscale=True)
            options[letter] = {"src": rel, "width": width, "height": height}

    # 题干：优先取同一 block 的选项带上方；否则取区域内选项块上方的其它块
    stem_image: Optional[Image.Image] = None
    stem_source = "same-block"
    if cell_band.top_px > 12:
        part = crop_block_pixels(block, [0, 0, block.width, cell_band.top_px - 2])
        if part is not None:
            stem_image = trim_white(part)
    if stem_image is None and cell_band.stem_cluster_px is not None:
        sx0, sx1 = cell_band.stem_cluster_px
        part = crop_block_pixels(
            block,
            [sx0, cell_band.top_px + 1, sx1, cell_band.bottom_px - 1],
        )
        if part is not None:
            stem_image = trim_white(part)
            stem_source = "same-row-stem"
    if stem_image is None:
        above = [
            item
            for item in blocks
            if item.index != block.index
            and item.bbox[1] >= px_to_pt(title["bbox"][1]) - 1
            and item.bbox[3] <= band_top_pt_value + 2
        ]
        above = [
            item
            for item in above
            if item.bbox[0] < bx1 and item.bbox[2] > bx0
        ]
        if above:
            stem_image = compose_blocks_by_row(above, page_image)
            stem_source = "above-blocks"
    if stem_image is None:
        # 整页回退：标题下沿到选项带上沿
        fallback = crop_page_region(
            page_image,
            [bx0, px_to_pt(title["bbox"][3]) + 2, bx1, band_top_pt_value - 2],
        )
        if fallback is not None:
            stem_image = trim_white(fallback)
            stem_source = "page-render"
            crop_method = "page-render"
            warnings.append("stem-from-page-render")
    if stem_image is None:
        warnings.append("missing-stem")

    # 解析图：选项带下方到下一题标题之间的嵌入图
    analysis_blocks = [
        item
        for item in blocks
        if item.index != block.index
        and item.bbox[1] >= band_bottom_pt_value - 2
        and item.bbox[1] < (analysis_end_pt if analysis_end_pt is not None else region_end_pt) - 1
        and item.bbox[0] < bx1 + 40
        and item.bbox[2] > bx0 - 40
    ]
    if special and analysis_block is not None:
        analysis_blocks = [analysis_block]
    elif not has_analysis_header(
        ocr_lines,
        band_bottom_pt_value,
        analysis_end_pt if analysis_end_pt is not None else region_end_pt,
    ):
        # 没有「◆破解出题者」面板时，选项下方的图多半是方法图（如印24 黑白运算），
        # 不能当成解析图。
        analysis_blocks = []
    analysis_image = compose_blocks_by_row(analysis_blocks, page_image)
    if special and analysis_block is None and analysis_image is None:
        warnings.append("special-missing-analysis")

    assets: Dict[str, Any] = {}
    if stem_image is not None:
        rel, width, height = save_asset(stem_image, grayscale=True)
        assets["stem"] = {"src": rel, "width": width, "height": height}
    if options:
        assets["options"] = options
    if analysis_image is not None:
        rel, width, height = save_asset(analysis_image, grayscale=False)
        assets["analysis"] = {"src": rel, "width": width, "height": height}

    topic = classify_topic(
        int(title.get("printedPage") or 0),
        title.get("number"),
        special,
    )
    answer = lookup_answer(
        answer_key,
        topic["section"],
        topic["topic"],
        title.get("number"),
        special,
        int(title.get("printedPage") or 0),
    )

    return {
        "id": question_id,
        "printedPage": int(title.get("printedPage") or 0),
        "titlePage": int(title.get("printedPage") or 0),
        "pdfPage": int(title.get("printedPage") or 0) + PRINTED_OFFSET,
        "title": "【例题】黑白运算提速技巧（左）" if special else title.get("text"),
        "titleOcr": title.get("text"),
        "number": title.get("number"),
        "special": special,
        "section": topic["section"],
        "topic": topic["topic"],
        "answer": answer.get("answer") if answer else None,
        "answerSource": answer.get("answerSource") if answer else None,
        "answerNote": answer.get("answerNote") if answer else None,
        "labels": letters,
        "optionKind": "image",
        "bbox": {
            "title": round_pt([px_to_pt(v) for v in title["bbox"]]),
            "optionsBand": [round(band_top_pt_value, 2), round(band_bottom_pt_value, 2)],
            "stem": round_pt(
                [
                    bx0,
                    by0,
                    bx1,
                    band_top_pt_value,
                ]
            ),
        },
        "assets": assets,
        "cropMethod": crop_method,
        "stemSource": stem_source,
        "cellCount": cell_band.cell_count,
        "analysisBlockCount": len(analysis_blocks),
        "warnings": warnings,
    }


def build_text_question(
    *,
    title: Dict[str, Any],
    options: List[Dict[str, str]],
    blocks: Sequence[ImageBlock],
    page_image: Image.Image,
    question_id: str,
    answer_key: Dict[str, Dict[str, Any]],
    option_top_pt: Optional[float] = None,
) -> Dict[str, Any]:
    """分组分类等文字选项题：题干取标题下方、文字选项上方的图片块。"""
    title_bottom = px_to_pt(title["bbox"][3])
    limit = option_top_pt if option_top_pt is not None else 1e9
    below = [
        item
        for item in blocks
        if item.bbox[1] >= title_bottom - 1 and item.bbox[3] <= limit + 2
    ]
    below.sort(key=lambda item: (item.bbox[1], item.bbox[0]))
    stem_image: Optional[Image.Image] = None
    if below:
        # 取最靠近文字选项上方的块：通常是最后一个宽块
        candidate = max(
            below,
            key=lambda item: (item.bbox[3], item.bbox[2] - item.bbox[0]),
        )
        part = crop_block_pixels(candidate, [0, 0, candidate.width, candidate.height])
        if part is not None:
            stem_image = trim_white(part)
    topic = classify_topic(
        int(title.get("printedPage") or 0), title.get("number"), False
    )
    answer = lookup_answer(
        answer_key,
        topic["section"],
        topic["topic"],
        title.get("number"),
        False,
        int(title.get("printedPage") or 0),
    )
    assets: Dict[str, Any] = {}
    if stem_image is not None:
        rel, width, height = save_asset(stem_image, grayscale=True)
        assets["stem"] = {"src": rel, "width": width, "height": height}
    return {
        "id": question_id,
        "printedPage": int(title.get("printedPage") or 0),
        "titlePage": int(title.get("printedPage") or 0),
        "pdfPage": int(title.get("printedPage") or 0) + PRINTED_OFFSET,
        "title": title.get("text"),
        "number": title.get("number"),
        "special": False,
        "section": topic["section"],
        "topic": topic["topic"],
        "answer": answer.get("answer") if answer else None,
        "answerSource": answer.get("answerSource") if answer else None,
        "answerNote": answer.get("answerNote") if answer else None,
        "labels": [item["key"] for item in options],
        "optionKind": "text",
        "options": options,
        "bbox": {
            "title": round_pt([px_to_pt(v) for v in title["bbox"]]),
        },
        "assets": assets,
        "cropMethod": "text-options",
        "warnings": ["text-options"],
    }


# ---------------------------------------------------------------------------
# 人工覆盖
# ---------------------------------------------------------------------------


def find_override(overrides: Dict[str, Any], printed_page: int, title: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    entries = overrides.get(f"p{printed_page:03d}") or []
    title_text = normalize_text(title.get("text") or "")
    for entry in entries:
        needle = normalize_text(entry.get("titleContains") or "")
        if needle and needle in title_text:
            return entry
        if entry.get("titleNumber") is not None and entry["titleNumber"] == title.get("number"):
            return entry
    return None


def find_pending_override(
    overrides: Dict[str, Any], printed_page: int, title: Dict[str, Any]
) -> Optional[Dict[str, Any]]:
    for entry in overrides.get(f"p{printed_page:03d}") or []:
        if entry.get("pending") and entry.get("titleNumber") == title.get("number"):
            return entry
    return None


def build_override_question(
    *,
    override: Dict[str, Any],
    title: Dict[str, Any],
    blocks: Sequence[ImageBlock],
    page_image: Image.Image,
    question_id: str,
    answer_key: Dict[str, Dict[str, Any]],
    special: bool = False,
) -> Dict[str, Any]:
    layout = override.get("layout")
    pixel_space = override.get("pixelSpace", "block")
    assets: Dict[str, Any] = {}
    warnings: List[str] = []

    def crop_spec(spec: Dict[str, Any]) -> Optional[Image.Image]:
        block_index = spec.get("blockIndex", override.get("blockIndex"))
        bbox = spec.get("pixelBbox") or spec.get("bbox")
        space = spec.get("space", pixel_space)
        if bbox is None:
            return None
        if space == "block" and block_index is not None and block_index < len(blocks):
            return crop_block_pixels(blocks[block_index], bbox)
        return crop_page_region(page_image, bbox)

    stem_image: Optional[Image.Image] = None
    if layout == "quad":
        stem_spec = override.get("stem")
        if stem_spec:
            stem_image = crop_spec({"pixelBbox": stem_spec, "blockIndex": override.get("blockIndex")})
    elif layout == "parts":
        parts = []
        for spec in override.get("stemParts", []):
            part = crop_spec(spec)
            if part is not None:
                parts.append(trim_white(part))
        if len(parts) >= 3:
            # 印91 例9：左/主视图 + 大立方体的上下两半；立方体两半要无缝拼接
            head = parts[0]
            tail = compose_vertical(parts[1:], gap=0)
            stem_image = compose_vertical([head, tail], gap=10) if tail else head
        else:
            stem_image = compose_vertical(parts, gap=10) if parts else None
    elif layout == "row":
        stem_spec = override.get("stem")
        if stem_spec:
            stem_image = crop_spec(stem_spec)
    elif layout == "text-options":
        block_index = override.get("stemBlockIndex")
        if block_index is not None and block_index < len(blocks):
            block = blocks[block_index]
            stem_image = crop_block_pixels(block, [0, 0, block.width, block.height])
        elif override.get("stemBbox"):
            stem_image = crop_spec({"space": "page", "bbox": override["stemBbox"]})
        else:
            title_bottom = px_to_pt(title["bbox"][3])
            below = [item for item in blocks if item.bbox[1] >= title_bottom - 1]
            if below:
                candidate = max(
                    below,
                    key=lambda item: (item.bbox[2] - item.bbox[0])
                    * (item.bbox[3] - item.bbox[1]),
                )
                stem_image = crop_block_pixels(
                    candidate, [0, 0, candidate.width, candidate.height]
                )
    if stem_image is not None:
        stem_image = trim_white(stem_image)
        rel, width, height = save_asset(stem_image, grayscale=True)
        assets["stem"] = {"src": rel, "width": width, "height": height}

    options: Dict[str, Dict[str, Any]] = {}
    for letter, spec in (override.get("options") or {}).items():
        if isinstance(spec, dict):
            part = crop_spec(spec)
        else:
            part = crop_spec({"pixelBbox": spec, "blockIndex": override.get("blockIndex")})
        if part is not None:
            rel, width, height = save_asset(trim_white(part), grayscale=True)
            options[letter] = {"src": rel, "width": width, "height": height}
    if layout == "row" and not options and override.get("optionsRow"):
        row_spec = override["optionsRow"]
        bbox = row_spec.get("bbox") or row_spec.get("pixelBbox")
        count = int(row_spec.get("count", 4))
        space = row_spec.get("space", "page")
        if bbox is not None and len(bbox) == 4:
            x0, y0, x1, y1 = [float(v) for v in bbox]
            cell_width = (x1 - x0) / max(1, count)
            for index, letter in enumerate(["A", "B", "C", "D", "E"][:count]):
                spec: Dict[str, Any] = {
                    "space": space,
                    "bbox": [
                        x0 + index * cell_width,
                        y0,
                        x0 + (index + 1) * cell_width,
                        y1,
                    ],
                }
                if space == "block":
                    spec["blockIndex"] = row_spec.get(
                        "blockIndex", override.get("blockIndex")
                    )
                    spec["pixelBbox"] = spec.pop("bbox")
                part = crop_spec(spec)
                if part is not None:
                    rel, width_px, height_px = save_asset(
                        trim_white(part), grayscale=True
                    )
                    options[letter] = {
                        "src": rel,
                        "width": width_px,
                        "height": height_px,
                    }
    if options:
        assets["options"] = options

    analysis_image: Optional[Image.Image] = None
    if override.get("analysis"):
        analysis_image = crop_spec({"pixelBbox": override["analysis"], "blockIndex": override.get("blockIndex")})
        if analysis_image is not None:
            analysis_image = trim_white(analysis_image)
            rel, width, height = save_asset(analysis_image, grayscale=False)
            assets["analysis"] = {"src": rel, "width": width, "height": height}

    number = override.get("numberOverride", title.get("number"))
    topic = override.get("topicOverride") or classify_topic(
        int(title.get("printedPage") or 0), number, special
    )
    answer = lookup_answer(
        answer_key,
        topic["section"],
        topic["topic"],
        number,
        special,
        int(title.get("printedPage") or 0),
    )
    text_options_raw = override.get("optionsText")
    text_options: Optional[List[Dict[str, str]]] = None
    if isinstance(text_options_raw, dict):
        text_options = [
            {"key": key, "text": str(value)}
            for key, value in text_options_raw.items()
        ]
    option_kind = "text" if text_options else "image"
    return {
        "id": question_id,
        "printedPage": int(title.get("printedPage") or 0),
        "titlePage": int(title.get("printedPage") or 0),
        "pdfPage": int(title.get("printedPage") or 0) + PRINTED_OFFSET,
        "title": override.get("titleOverride") or title.get("text"),
        "number": number,
        "special": special,
        "section": topic["section"],
        "topic": topic["topic"],
        "answer": answer.get("answer") if answer else None,
        "answerSource": answer.get("answerSource") if answer else None,
        "answerNote": answer.get("answerNote") if answer else None,
        "labels": [item["key"] for item in text_options] if text_options else list(options.keys()),
        "optionKind": option_kind,
        "options": text_options if text_options else None,
        "bbox": {
            "title": round_pt([px_to_pt(v) for v in title["bbox"]]),
        },
        "assets": assets,
        "cropMethod": f"override:{layout}",
        "warnings": warnings + ["manual-override"],
    }


# ---------------------------------------------------------------------------
# 页面处理
# ---------------------------------------------------------------------------


def find_region_end(title: Dict[str, Any], titles: Sequence[Dict[str, Any]], page_height_pt: float) -> float:
    title_top = px_to_pt(title["bbox"][1])
    candidates = [
        px_to_pt(other["bbox"][1])
        for other in titles
        if other is not title and px_to_pt(other["bbox"][1]) > title_top + 2
    ]
    return min(candidates) if candidates else page_height_pt


def draw_page_annotations(
    page_image: Image.Image,
    questions: Sequence[Dict[str, Any]],
    out_path: Path,
) -> None:
    canvas = page_image.convert("RGB").copy()
    draw = ImageDraw.Draw(canvas)
    try:
        font = ImageFont.truetype("/System/Library/Fonts/STHeiti Medium.ttc", 22)
        font_small = ImageFont.truetype("/System/Library/Fonts/STHeiti Medium.ttc", 18)
    except Exception:
        font = ImageFont.load_default()
        font_small = font

    def rect(bbox_pt: Sequence[float], color: str, label: str) -> None:
        if len(bbox_pt) != 4:
            return
        x0, y0, x1, y1 = [pt_to_px(float(v)) for v in bbox_pt]
        draw.rectangle([x0, y0, x1, y1], outline=color, width=4)
        draw.text((x0 + 4, max(0, y0 - 24)), label, fill=color, font=font_small)

    for question in questions:
        qid = question["id"]
        bbox = question.get("bbox", {})
        rect(bbox.get("title", []), "#6b7280", f"{qid} title")
        rect(bbox.get("stem", []), "#2563eb", f"{qid} stem")
        options_band = bbox.get("optionsBand", [])
        if len(options_band) == 2 and options_band[1] > options_band[0]:
            rect(
                [bbox.get("stem", [0, 0, 0, 0])[0], options_band[0], bbox.get("stem", [0, 0, 0, 0])[2], options_band[1]],
                "#059669",
                f"{qid} options",
            )
    draw.text((20, 20), out_path.stem, fill="#111827", font=font)
    canvas.save(out_path)


def make_question_sheet(question: Dict[str, Any], out_path: Path) -> None:
    images: List[Tuple[str, Image.Image]] = []
    stem = question["assets"].get("stem")
    if stem:
        images.append(("stem", Image.open(CONTENT_DIR / stem["src"]).convert("RGB")))
    if question.get("optionKind") == "image":
        for letter in question.get("labels", []):
            asset = question["assets"].get("options", {}).get(letter)
            if asset:
                images.append((letter, Image.open(CONTENT_DIR / asset["src"]).convert("RGB")))
    analysis = question["assets"].get("analysis")
    if analysis:
        images.append(("analysis", Image.open(CONTENT_DIR / analysis["src"]).convert("RGB")))

    try:
        font = ImageFont.truetype("/System/Library/Fonts/STHeiti Medium.ttc", 20)
        font_title = ImageFont.truetype("/System/Library/Fonts/STHeiti Medium.ttc", 26)
    except Exception:
        font = ImageFont.load_default()
        font_title = font

    header_h = 70
    padding = 16
    gap = 18
    widths = [image.width for _, image in images]
    total_w = max(sum(widths) + gap * max(0, len(widths) - 1) + padding * 2, 1200)
    max_h = max([image.height for _, image in images] + [200])
    canvas = Image.new("RGB", (int(total_w), header_h + max_h + padding * 2 + 120), "white")
    draw = ImageDraw.Draw(canvas)
    title = (
        f"{question['id']} · 印{question['printedPage']} · "
        f"{question.get('section') or '?'} / {question.get('topic') or '?'} · {question.get('title') or ''}"
    )
    draw.text((padding, 10), title, fill="#111827", font=font_title)
    subtitle = (
        f"kind={question.get('optionKind')} labels={question.get('labels')} "
        f"crop={question.get('cropMethod')} warnings={','.join(question.get('warnings') or [])}"
    )
    draw.text((padding, 42), subtitle, fill="#6b7280", font=font)
    x = padding
    for label, image in images:
        if image.height > max_h:
            ratio = max_h / image.height
            image = image.resize((int(image.width * ratio), max_h))
        y = header_h + (max_h - image.height) // 2
        canvas.paste(image, (x, y))
        draw.text((x, header_h - 4), label, fill="#2563eb", font=font)
        draw.rectangle([x - 1, y - 1, x + image.width, y + image.height], outline="#d1d5db", width=2)
        x += image.width + gap
    if question.get("optionKind") == "text":
        text_y = header_h + max_h + 12
        for item in question.get("options") or []:
            draw.text(
                (padding, text_y),
                f"{item['key']}. {item.get('text')}",
                fill="#111827",
                font=font,
            )
            text_y += 28
    canvas.save(out_path)


def process_page(
    doc: "fitz.Document",
    printed_page: int,
    *,
    dpi: int,
    overrides: Dict[str, Any],
    answer_key: Dict[str, Dict[str, Any]],
    pending_titles: List[Dict[str, Any]],
    save_render: bool,
    make_sheets: bool,
    index_offset: int = 0,
) -> Dict[str, Any]:
    pdf_page = printed_page + PRINTED_OFFSET
    page = doc[pdf_page - 1]
    page_image = render_page(page, dpi)
    if save_render:
        render_path = CONTENT_DIR / "render" / f"printed-p{printed_page:03d}.png"
        render_path.parent.mkdir(parents=True, exist_ok=True)
        page_image.save(render_path, format="PNG", optimize=True)

    rows = tesseract_tsv(page_image, "chi_sim", 6)
    lines = group_ocr_lines(rows)
    ocr_path = CONTENT_DIR / "ocr" / f"printed-p{printed_page:03d}.json"
    ocr_path.parent.mkdir(parents=True, exist_ok=True)
    ocr_path.write_text(
        json.dumps(
            {
                "printedPage": printed_page,
                "pdfPage": pdf_page,
                "dpi": dpi,
                "lines": [
                    {
                        "text": line.text,
                        "bbox": [round(px_to_pt(v), 2) for v in line.bbox],
                        "conf": line.conf,
                    }
                    for line in lines
                ],
            },
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )

    titles = find_titles(lines, printed_page)
    special_title = find_special_title(lines, printed_page)
    all_titles = sorted(
        titles + ([special_title] if special_title else []),
        key=lambda item: item["bbox"][1],
    )
    # 人工补充的跨页标题（如印54 顶部属于印53 例2 的题干/选项）
    for item in overrides.get("_synthetic", {}).get(f"p{printed_page:03d}", []):
        y_px = float(item.get("yPt", 150)) * SCALE
        all_titles.append(
            {
                "number": item.get("number"),
                "printedPage": printed_page,
                "text": item.get("text", "【例】"),
                "bbox": [70 * SCALE, y_px, 470 * SCALE, y_px + 14 * SCALE],
                "conf": 100.0,
                "special": False,
                "synthetic": True,
            }
        )
    all_titles.sort(key=lambda item: item["bbox"][1])
    blocks = load_image_blocks(page)
    cell_bands = find_cell_bands(blocks)
    side_rows = find_side_by_side_rows(blocks)
    block_rows = find_block_rows(blocks)
    panel_lines = detect_panel_lines(page)
    page_height_pt = page.rect.height

    questions: List[Dict[str, Any]] = []
    sub_questions: List[Dict[str, Any]] = []
    used_bands: set[Tuple[int, int]] = set()
    expired_pending: List[Dict[str, Any]] = []

    # 跨页挂起只在紧邻的下一页有效，避免标题漂移到很远的页面
    if pending_titles:
        kept: List[Dict[str, Any]] = []
        for item in pending_titles:
            spill = item.get("spillPage")
            if spill is not None and spill != printed_page:
                expired_pending.append(item)
                continue
            kept.append(item)
        pending_titles[:] = kept
    skip_pending = overrides.get("_skipPending", {}).get(
        f"p{printed_page:03d}", []
    )
    while pending_titles and pending_titles[0].get("number") in skip_pending:
        pending_titles.pop(0)

    # 跨页：上一页挂起的标题 + 本页第一个选项带
    if not all_titles and (cell_bands or side_rows or block_rows) and pending_titles:
        pending = pending_titles.pop(0)
        question_id = f"tuxing-p{printed_page:03d}-q{len(questions) + 1:02d}"
        pending_override = find_pending_override(overrides, printed_page, pending)
        adapted = dict(pending)
        adapted["bbox"] = [70 * SCALE, 70 * SCALE, 470 * SCALE, 82 * SCALE]
        if pending_override is not None:
            question = build_override_question(
                override=pending_override,
                title=adapted,
                blocks=blocks,
                page_image=page_image,
                question_id=question_id,
                answer_key=answer_key,
            )
            question["printedPage"] = printed_page
            question["pdfPage"] = pdf_page
            question["titlePage"] = int(pending.get("printedPage") or 0)
            question["crossPage"] = True
            questions.append(question)
        else:
            bands = cell_bands or side_rows or block_rows
            four_cell = [item for item in bands if item.cell_count == 4]
            if four_cell:
                band = max(
                    four_cell,
                    key=lambda item: band_bottom_pt_of(item.block, item.bottom_px),
                )
            else:
                band = sorted(bands, key=lambda item: band_top_pt_of(item.block, item.top_px))[0]
            question = build_question_from_cell_band(
                title=pending,
                cell_band=band,
                blocks=blocks,
                region_end_pt=page_height_pt,
                page_image=page_image,
                question_id=question_id,
                answer_key=answer_key,
                ocr_lines=lines,
            )
            question["printedPage"] = printed_page
            question["pdfPage"] = pdf_page
            question["titlePage"] = int(pending.get("printedPage") or 0)
            question["crossPage"] = True
            questions.append(question)
            used_bands.add((band.block.index, band.top_px))

    # 跨页：标题在上一页，题干/选项在本页顶部，但本页还有别的标题
    pending_override_consumed = False
    if pending_titles and all_titles:
        pending = dict(pending_titles[0])
        pending_override = find_pending_override(overrides, printed_page, pending)
        if pending_override is not None:
            adapted = dict(pending)
            adapted["bbox"] = [70 * SCALE, 70 * SCALE, 470 * SCALE, 82 * SCALE]
            question_id = f"tuxing-p{printed_page:03d}-q{len(questions) + 1:02d}"
            question = build_override_question(
                override=pending_override,
                title=adapted,
                blocks=blocks,
                page_image=page_image,
                question_id=question_id,
                answer_key=answer_key,
            )
            question["printedPage"] = printed_page
            question["pdfPage"] = pdf_page
            question["titlePage"] = int(pending.get("printedPage") or 0)
            question["crossPage"] = True
            questions.append(question)
            pending_titles.pop(0)
            pending_override_consumed = True

    if pending_titles and all_titles and not pending_override_consumed:
        first_top = px_to_pt(all_titles[0]["bbox"][1])
        pending = dict(pending_titles[0])
        adapted = dict(pending)
        adapted["bbox"] = [70 * SCALE, 70 * SCALE, 470 * SCALE, 82 * SCALE]
        question_id = f"tuxing-p{printed_page:03d}-q{len(questions) + 1:02d}"
        question: Optional[Dict[str, Any]] = None
        text_opts: List[Dict[str, str]] = []
        option_tops: List[float] = []
        for line in lines:
            y = px_to_pt(line.bbox[1])
            if y <= 70 or y >= first_top:
                continue
            text = line.text
            matches = list(re.finditer(r"([A-D])\s*[.．、]\s*", text))
            for index, match in enumerate(matches):
                key = match.group(1)
                if key in [item["key"] for item in text_opts]:
                    continue
                start = match.end()
                end = matches[index + 1].start() if index + 1 < len(matches) else len(text)
                value = text[start:end].strip()
                if not value:
                    continue
                text_opts.append({"key": key, "text": value})
                option_tops.append(y)
        text_opts.sort(key=lambda item: item["key"])
        if len(text_opts) >= 4:
            question = build_text_question(
                title=adapted,
                options=text_opts[:5],
                blocks=blocks,
                page_image=page_image,
                question_id=question_id,
                answer_key=answer_key,
                option_top_pt=min(option_tops) if option_tops else first_top,
            )
        if question is None:
            labeled = find_labeled_block_rows(page_image, blocks, 70, first_top)
            if labeled:
                row = max(labeled, key=lambda item: item["bottomPt"])
                question = build_question_from_labeled_row(
                    title=adapted,
                    row=row,
                    blocks=blocks,
                    page_image=page_image,
                    region_end_pt=first_top,
                    analysis_end_pt=first_top,
                    question_id=question_id,
                    answer_key=answer_key,
                    ocr_lines=lines,
                )
        if question is None:
            bands = [
                band
                for band in (cell_bands + side_rows + block_rows)
                if band_top_pt_of(band.block, band.top_px) >= 70
                and band_top_pt_of(band.block, band.top_px) < first_top - 1
            ]
            if bands:
                band = max(
                    bands,
                    key=lambda item: band_bottom_pt_of(item.block, item.bottom_px),
                )
                question = build_question_from_cell_band(
                    title=adapted,
                    cell_band=band,
                    blocks=blocks,
                    region_end_pt=first_top,
                    page_image=page_image,
                    question_id=question_id,
                    answer_key=answer_key,
                    ocr_lines=lines,
                    analysis_end_pt=first_top,
                )
        if question is not None:
            question["printedPage"] = printed_page
            question["pdfPage"] = pdf_page
            question["titlePage"] = int(pending.get("printedPage") or 0)
            question["crossPage"] = True
            questions.append(question)
            pending_titles.pop(0)

    for title in all_titles:
        if title.get("number") in overrides.get("_skip", {}).get(
            f"p{printed_page:03d}", []
        ):
            continue
        title_top_pt = px_to_pt(title["bbox"][1])
        question_id = f"tuxing-p{printed_page:03d}-q{len(questions) + 1:02d}"
        override = find_override(overrides, printed_page, title)
        no_text = title.get("number") in overrides.get("_noText", {}).get(
            f"p{printed_page:03d}", []
        )
        boundaries = content_boundaries(
            title, all_titles, panel_lines, lines, page_height_pt
        )
        region_end_pt = boundaries[0] if boundaries else page_height_pt
        analysis_end_pt = region_end_pt
        if any(abs(region_end_pt - y) < 1 for y in panel_lines):
            next_panels = [y for y in panel_lines if y > region_end_pt + 1]
            analysis_end_pt = min(next_panels) if next_panels else page_height_pt
        # 人工覆盖永远优先
        if override is not None:
            question = build_override_question(
                override=override,
                title=title,
                blocks=blocks,
                page_image=page_image,
                question_id=question_id,
                answer_key=answer_key,
                special=bool(title.get("special")),
            )
            questions.append(question)
            continue
        # 文字选项（分组分类）优先于图片选项检测：一行可能有两个 A./B. 标记
        text_options: List[Dict[str, str]] = []
        option_tops: List[float] = []
        for line in lines:
            if no_text:
                break
            line_top = px_to_pt(line.bbox[1])
            if line_top <= title_top_pt or line_top >= region_end_pt:
                continue
            text = line.text
            matches = list(re.finditer(r"([A-D])\s*[.．、]\s*", text))
            for index, match in enumerate(matches):
                key = match.group(1)
                if key in [item["key"] for item in text_options]:
                    continue
                start = match.end()
                end = matches[index + 1].start() if index + 1 < len(matches) else len(text)
                value = text[start:end].strip()
                if not value:
                    continue
                text_options.append({"key": key, "text": value})
                option_tops.append(line_top)
        text_options.sort(key=lambda item: item["key"])
        if len(text_options) >= 4 and text_options_look_valid(text_options):
            question = build_text_question(
                title=title,
                options=text_options[:5],
                blocks=blocks,
                page_image=page_image,
                question_id=question_id,
                answer_key=answer_key,
                option_top_pt=min(option_tops) if option_tops else region_end_pt,
            )
            questions.append(question)
            continue
        candidates = [
            band
            for band in cell_bands
            if band_top_pt_of(band.block, band.top_px) >= title_top_pt - 1
            and band_top_pt_of(band.block, band.top_px) < region_end_pt - 1
        ]
        if not candidates:
            # 字母反查优先于无边框/竖线启发式：A–D 是选项行最可靠的信号
            if find_override(overrides, printed_page, title) is None:
                labeled = find_labeled_block_rows(
                    page_image, blocks, title_top_pt, region_end_pt
                )
                if labeled:
                    row = max(labeled, key=lambda item: item["bottomPt"])
                    question = build_question_from_labeled_row(
                        title=title,
                        row=row,
                        blocks=blocks,
                        page_image=page_image,
                        region_end_pt=region_end_pt,
                        analysis_end_pt=analysis_end_pt,
                        question_id=question_id,
                        answer_key=answer_key,
                        ocr_lines=lines,
                    )
                    questions.append(question)
                    continue
        if not candidates:
            candidates = [
                band
                for band in side_rows
                if band_top_pt_of(band.block, band.top_px) >= title_top_pt - 1
                and band_top_pt_of(band.block, band.top_px) < region_end_pt - 1
            ]
        if not candidates:
            candidates = [
                band
                for band in block_rows
                if band_top_pt_of(band.block, band.top_px) >= title_top_pt - 1
                and band_top_pt_of(band.block, band.top_px) < region_end_pt - 1
            ]
        candidates = [band for band in candidates if (band.block.index, band.top_px) not in used_bands]
        candidates.sort(key=lambda band: (band_top_pt_of(band.block, band.top_px), band.block.bbox[0]))

        if title.get("special"):
            # 印25 面板：左右两个子题；取左（x 最小）为主，右作解析图
            if len(candidates) >= 1:
                main = min(candidates, key=lambda band: band.block.bbox[0])
                others = [band for band in candidates if band is not main]
                analysis_block = others[0].block if others else None
                question = build_question_from_cell_band(
                    title=title,
                    cell_band=main,
                    blocks=blocks,
                    region_end_pt=region_end_pt,
                    page_image=page_image,
                    question_id=question_id,
                    answer_key=answer_key,
                    ocr_lines=lines,
                    analysis_end_pt=analysis_end_pt,
                    special=True,
                    analysis_block=analysis_block,
                )
                used_bands.add((main.block.index, main.top_px))
                for band in others:
                    used_bands.add((band.block.index, band.top_px))
                questions.append(question)
            else:
                title["spillPage"] = printed_page + 1
                pending_titles.append(title)
            continue

        if candidates:
            # 标准题：取最下面的 4/5 格选项带
            band = max(candidates, key=lambda item: band_bottom_pt_of(item.block, item.bottom_px))
            question = build_question_from_cell_band(
                title=title,
                cell_band=band,
                blocks=blocks,
                region_end_pt=region_end_pt,
                page_image=page_image,
                question_id=question_id,
                answer_key=answer_key,
                ocr_lines=lines,
                analysis_end_pt=analysis_end_pt,
            )
            used_bands.add((band.block.index, band.top_px))
            questions.append(question)
            continue

        # 字母反查：在图形带下方 OCR A–D，定位无边框/题干在左的选项行
        labeled = find_labeled_block_rows(
            page_image, blocks, title_top_pt, region_end_pt
        )
        if labeled:
            row = max(labeled, key=lambda item: item["bottomPt"])
            question = build_question_from_labeled_row(
                title=title,
                row=row,
                blocks=blocks,
                page_image=page_image,
                region_end_pt=region_end_pt,
                analysis_end_pt=analysis_end_pt,
                question_id=question_id,
                answer_key=answer_key,
                ocr_lines=lines,
            )
            questions.append(question)
            continue

        # 文字选项：标题下方 OCR 行里出现 A./B./C./D.
        text_options: List[Dict[str, str]] = []
        option_tops: List[float] = []
        for line in lines:
            if no_text:
                break
            line_top = px_to_pt(line.bbox[1])
            if line_top <= title_top_pt or line_top >= region_end_pt:
                continue
            text = line.text
            matches = list(re.finditer(r"([A-D])\s*[.．、]\s*", text))
            for index, match in enumerate(matches):
                key = match.group(1)
                if key in [item["key"] for item in text_options]:
                    continue
                start = match.end()
                end = matches[index + 1].start() if index + 1 < len(matches) else len(text)
                value = text[start:end].strip()
                if not value:
                    continue
                text_options.append({"key": key, "text": value})
                option_tops.append(line_top)
        text_options.sort(key=lambda item: item["key"])
        if len(text_options) >= 4 and text_options_look_valid(text_options):
            question = build_text_question(
                title=title,
                options=text_options[:5],
                blocks=blocks,
                page_image=page_image,
                question_id=question_id,
                answer_key=answer_key,
                option_top_pt=min(option_tops) if option_tops else region_end_pt,
            )
            questions.append(question)
            continue

        # 无边框的 4/5 图横排：六面体、三视图、截面、平面拼合等
        row = find_generic_option_row(page_image, title_top_pt, region_end_pt)
        if row is not None:
            question = build_question_from_generic_row(
                title=title,
                row=row,
                blocks=blocks,
                page_image=page_image,
                region_end_pt=region_end_pt,
                analysis_end_pt=analysis_end_pt,
                question_id=question_id,
                answer_key=answer_key,
                ocr_lines=lines,
            )
            questions.append(question)
            continue

        # 无法自动切：挂起（可能是跨页），并记录
        title["spillPage"] = printed_page + 1
        pending_titles.append(title)

    result = {
        "printedPage": printed_page,
        "pdfPage": pdf_page,
        "render": f"render/printed-p{printed_page:03d}.png" if save_render else None,
        "ocr": f"ocr/printed-p{printed_page:03d}.json",
        "titles": [
            {
                "number": title.get("number"),
                "special": bool(title.get("special")),
                "text": title.get("text"),
                "bbox": round_pt([px_to_pt(v) for v in title["bbox"]]),
            }
            for title in all_titles
        ],
        "cellBands": [
            {
                "blockIndex": band.block.index,
                "topPt": round(band_top_pt_of(band.block, band.top_px), 2),
                "bottomPt": round(band_bottom_pt_of(band.block, band.bottom_px), 2),
                "cells": band.cell_count,
                "xcentersPt": [
                    round(band.block.bbox[0] + center / band.block.width * (band.block.bbox[2] - band.block.bbox[0]), 2)
                    for center in band.cell_centers_px
                ],
            }
            for band in cell_bands
        ],
        "questions": questions,
        "subQuestions": sub_questions,
        "imageBlocks": [
            {
                "index": block.index,
                "bbox": round_pt(block.bbox),
                "width": block.width,
                "height": block.height,
            }
            for block in blocks
        ],
        "pendingTitles": [title.get("text") for title in pending_titles],
        "expiredPending": [
            {
                "text": title.get("text"),
                "number": title.get("number"),
                "titlePage": title.get("printedPage"),
            }
            for title in expired_pending
        ],
    }

    if make_sheets:
        qa_dir = CONTENT_DIR / "qa"
        qa_dir.mkdir(parents=True, exist_ok=True)
        draw_page_annotations(page_image, questions, qa_dir / f"sample-p{printed_page:03d}.png")
        for question in questions:
            suffix = question["id"].split("-q")[-1]
            make_question_sheet(question, qa_dir / f"q-p{printed_page:03d}-{suffix}.png")

    return result


# ---------------------------------------------------------------------------
# check
# ---------------------------------------------------------------------------


def check_artifacts() -> int:
    inventory_path = CONTENT_DIR / "question-inventory.json"
    if not inventory_path.exists():
        print(json.dumps({"ok": False, "error": "缺少 question-inventory.json"}))
        return 1
    inventory = read_json(inventory_path)
    questions = inventory.get("questions", [])
    problems: List[str] = []
    stems = 0
    option_images = 0
    text_options = 0
    for question in questions:
        assets = question.get("assets", {})
        if assets.get("stem"):
            stems += 1
        else:
            problems.append(f"{question['id']}: 缺 stem")
        if question.get("optionKind") == "text":
            text_options += 1
            if len(question.get("options") or []) < 4:
                problems.append(f"{question['id']}: 文字选项少于 4")
        else:
            opts = assets.get("options", {})
            if len(opts) < 4:
                problems.append(f"{question['id']}: 图片选项少于 4（{len(opts)}）")
            option_images += len(opts)
        if question.get("warnings"):
            problems.append(f"{question['id']}: warnings={question['warnings']}")
    exceptions_path = CONTENT_DIR / "exceptions.json"
    exceptions = read_json(exceptions_path).get("exceptions", []) if exceptions_path.exists() else []
    open_exceptions = [item for item in exceptions if item.get("status") != "resolved"]
    result = {
        "ok": not problems and not open_exceptions,
        "scope": inventory.get("scope"),
        "questions": len(questions),
        "stems": stems,
        "optionImages": option_images,
        "textOptionQuestions": text_options,
        "special": sum(1 for item in questions if item.get("special")),
        "openExceptions": len(open_exceptions),
        "problems": problems[:30],
    }
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0 if result["ok"] else 1


# ---------------------------------------------------------------------------
# main
# ---------------------------------------------------------------------------


def parse_args(argv: Sequence[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="图形推理讲义题目资产提取（作者工具）")
    parser.add_argument("--pdf", default=str(DEFAULT_PDF))
    parser.add_argument("--notes-pdf", default=str(DEFAULT_NOTES_PDF))
    parser.add_argument("--content-dir", default=str(CONTENT_DIR))
    parser.add_argument("--sample", action="store_true")
    parser.add_argument("--body", action="store_true")
    parser.add_argument("--pages", default=None)
    parser.add_argument("--dpi", type=int, default=DPI)
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--no-render", action="store_true")
    parser.add_argument("--no-sheets", action="store_true")
    parser.add_argument("--force", action="store_true")
    return parser.parse_args(argv)


def main(argv: Sequence[str]) -> int:
    global CONTENT_DIR, DPI, SCALE
    args = parse_args(argv)
    CONTENT_DIR = Path(args.content_dir).resolve()
    DPI = args.dpi
    SCALE = DPI / 72.0

    if args.check:
        return check_artifacts()

    ensure_dirs()
    pdf_path = Path(args.pdf)
    notes_path = Path(args.notes_pdf)
    if not pdf_path.exists():
        sys.stderr.write(f"error: 找不到讲义 PDF：{pdf_path}\n")
        return 2
    if not notes_path.exists():
        sys.stderr.write(f"error: 找不到笔记 PDF：{notes_path}\n")
        return 2

    source_dir = CONTENT_DIR / "source"
    lecture_copy = source_dir / "lecture.pdf"
    notes_copy = source_dir / "notes.pdf"
    if not lecture_copy.exists() or args.force:
        source_dir.mkdir(parents=True, exist_ok=True)
        lecture_copy.write_bytes(pdf_path.read_bytes())
    if not notes_copy.exists() or args.force:
        source_dir.mkdir(parents=True, exist_ok=True)
        notes_copy.write_bytes(notes_path.read_bytes())

    doc = fitz.open(str(lecture_copy))
    notes_doc = fitz.open(str(notes_copy))
    write_json(
        CONTENT_DIR / "source.json",
        {
            "pdf": str(pdf_path),
            "copy": "source/lecture.pdf",
            "sha256": sha256_file(lecture_copy),
            "bytes": lecture_copy.stat().st_size,
            "pageCount": doc.page_count,
            "printedOffset": PRINTED_OFFSET,
            "dpi": DPI,
            "notes": {
                "pdf": str(notes_path),
                "copy": "source/notes.pdf",
                "sha256": sha256_file(notes_copy),
                "bytes": notes_copy.stat().st_size,
                "pageCount": notes_doc.page_count,
                "printedOffset": 3,
            },
            "generatedAt": datetime.now(timezone.utc).isoformat(),
        },
    )

    if args.pages:
        pages = [int(part) for part in args.pages.split(",") if part.strip()]
    elif args.sample:
        pages = SAMPLE_PAGES
    elif args.body:
        pages = list(BODY_PRINTED_PAGES)
    else:
        pages = SAMPLE_PAGES
    pages = sorted(dict.fromkeys(pages))

    overrides_path = CONTENT_DIR / "crop-overrides.json"
    overrides = read_json(overrides_path).get("overrides", {}) if overrides_path.exists() else {}
    answer_key = load_answer_key()

    source_pages: List[Dict[str, Any]] = []
    for printed in ALL_PRINTED_PAGES:
        page = doc[printed + PRINTED_OFFSET - 1]
        source_pages.append(
            {
                "printedPage": printed,
                "pdfPage": printed + PRINTED_OFFSET,
                "widthPt": round(page.rect.width, 2),
                "heightPt": round(page.rect.height, 2),
                "hasText": bool(page.get_text().strip()),
                "imageCount": len(load_image_blocks(page)),
                "render": f"render/printed-p{printed:03d}.png" if printed in pages else None,
                "ocr": f"ocr/printed-p{printed:03d}.json" if printed in pages else None,
            }
        )
    write_json(
        CONTENT_DIR / "source-pages.json",
        {"pages": source_pages, "summaries": [], "sampledPages": pages},
    )

    pending_titles: List[Dict[str, Any]] = []
    page_results: List[Dict[str, Any]] = []
    for printed in pages:
        sys.stderr.write(f"[extract] 印{printed:03d} (PDF p{printed + PRINTED_OFFSET})...\n")
        try:
            result = process_page(
                doc,
                printed,
                dpi=DPI,
                overrides=overrides,
                answer_key=answer_key,
                pending_titles=pending_titles,
                save_render=not args.no_render,
                make_sheets=not args.no_sheets,
            )
        except Exception as error:
            sys.stderr.write(f"[error] 印{printed:03d}: {error}\n")
            traceback.print_exc()
            result = {
                "printedPage": printed,
                "pdfPage": printed + PRINTED_OFFSET,
                "error": str(error),
                "questions": [],
                "subQuestions": [],
            }
        page_results.append(result)

    questions = [question for page in page_results for question in page.get("questions", [])]
    sub_questions = [question for page in page_results for question in page.get("subQuestions", [])]
    for question in questions:
        fix = TOPIC_FIXES.get(
            (f"p{question['printedPage']:03d}", question.get("number"))
        )
        if not fix:
            continue
        question["section"], question["topic"] = fix
        answer = lookup_answer(
            answer_key,
            fix[0],
            fix[1],
            question.get("number"),
            False,
            int(question.get("printedPage") or 0),
        )
        if answer:
            question["answer"] = answer.get("answer")
            question["answerSource"] = answer.get("answerSource")
            question["answerNote"] = answer.get("answerNote")
    write_json(
        CONTENT_DIR / "question-inventory.json",
        {
            "generatedAt": datetime.now(timezone.utc).isoformat(),
            "scope": "sample" if (args.sample or args.pages) else "full",
            "pages": page_results,
            "questions": questions,
            "subQuestions": sub_questions,
            "pendingTitles": [title.get("text") for title in pending_titles],
            "totals": {
                "pages": len(page_results),
                "questions": len(questions),
                "subQuestions": len(sub_questions),
                "numbered": sum(1 for item in questions if item.get("number") is not None),
                "special": sum(1 for item in questions if item.get("special")),
                "textOptions": sum(1 for item in questions if item.get("optionKind") == "text"),
            },
        },
    )

    exceptions: List[Dict[str, Any]] = []
    for question in questions:
        if question.get("warnings"):
            warning_kind = "crop-warning"
            if "manual-override" in question["warnings"] and question.get(
                "cropMethod", ""
            ).startswith("override:"):
                warning_kind = "layout-" + question["cropMethod"].split(":", 1)[1]
            exceptions.append(
                {
                    "id": question["id"],
                    "printedPage": question["printedPage"],
                    "kind": warning_kind,
                    "warnings": question["warnings"],
                    "status": "resolved" if "manual-override" in question["warnings"] else "open",
                    "resolution": "crop-overrides.json" if "manual-override" in question["warnings"] else None,
                }
            )
        if question.get("special"):
            exceptions.append(                {
                    "id": question["id"],
                    "printedPage": question["printedPage"],
                    "kind": "left-right",
                    "status": "resolved",
                    "resolution": "收录左侧黑白运算题；右侧星星面板作为解析图；答案 A（印25红笔+规则复算）。",
                }
            )
        if not question["assets"].get("stem") and question.get("optionKind") != "text":
            allowed = overrides.get("_noStemAllowed", {}).get(
                f"p{question['printedPage']:03d}", []
            )
            if question.get("number") in allowed:
                exceptions.append(
                    {
                        "id": question["id"],
                        "printedPage": question["printedPage"],
                        "kind": "no-stem",
                        "status": "resolved",
                        "resolution": "题干为纯文字，仅裁四张选项图。",
                    }
                )
        if question.get("crossPage"):
            exceptions.append(
                {
                    "id": question["id"],
                    "printedPage": question["printedPage"],
                    "kind": "cross-page",
                    "status": "resolved",
                    "resolution": f"标题在印{question['titlePage']}，题干/选项在印{question['printedPage']}。",
                }
            )
    for title in pending_titles:
        exceptions.append(
            {
                "id": f"pending-p{title.get('printedPage')}-{title.get('number')}",
                "printedPage": title.get("printedPage"),
                "kind": "pending-title",
                "status": "open",
                "resolution": None,
                "text": title.get("text"),
            }
        )
    for page in page_results:
        for title in page.get("expiredPending", []):
            exceptions.append(
                {
                    "id": f"expired-p{title.get('titlePage')}-{title.get('number')}",
                    "printedPage": title.get("titlePage"),
                    "kind": "expired-pending",
                    "status": "open",
                    "resolution": None,
                    "text": title.get("text"),
                }
            )
    write_json(
        CONTENT_DIR / "exceptions.json",
        {"generatedAt": datetime.now(timezone.utc).isoformat(), "exceptions": exceptions},
    )

    lines_md = [
        "# 图推裁图 QA",
        "",
        f"> 生成时间：{datetime.now(timezone.utc).isoformat()}",
        f"> 范围：{'样本页 ' + ','.join(str(p) for p in pages) if (args.sample or args.pages) else '正文印1–103'}",
        "",
        "| 题 id | 印页 | 题号 | 节/考点 | 选项类型 | stem | 选项 | 解析图 | 裁法 | warnings |",
        "|---|---:|---:|---|---|---|---|---|---|---|",
    ]
    for question in questions:
        stem = "✓" if question["assets"].get("stem") else "✗"
        if question.get("optionKind") == "text":
            options = f"文字 {len(question.get('options') or [])}"
        else:
            options = ",".join(question["assets"].get("options", {}).keys()) or "✗"
        analysis = "✓" if question["assets"].get("analysis") else "—"
        lines_md.append(
            f"| {question['id']} | {question['printedPage']} | {question.get('number') or '未编号'} | "
            f"{question.get('section') or '?'} / {question.get('topic') or '?'} | {question.get('optionKind')} | "
            f"{stem} | {options} | {analysis} | {question.get('cropMethod')} | "
            f"{','.join(question.get('warnings') or []) or '—'} |"
        )
    lines_md += [
        "",
        "## 样本页",
        "",
        "| 印页 | 标题数 | 选项带 | 题目数 | contact sheet |",
        "|---:|---:|---:|---:|---|",
    ]
    for page in page_results:
        lines_md.append(
            f"| {page['printedPage']} | {len(page.get('titles', []))} | {len(page.get('cellBands', []))} | "
            f"{len(page.get('questions', []))} | qa/sample-p{page['printedPage']:03d}.png |"
        )
    (CONTENT_DIR / "qa-crops.md").write_text("\n".join(lines_md) + "\n", encoding="utf-8")

    print(
        json.dumps(
            {
                "scope": "sample" if (args.sample or args.pages) else "full",
                "pages": pages,
                "questions": len(questions),
                "textOptions": sum(1 for item in questions if item.get("optionKind") == "text"),
                "exceptions": len(exceptions),
                "pendingTitles": [title.get("text") for title in pending_titles],
            },
            ensure_ascii=False,
            indent=2,
        )
    )
    doc.close()
    notes_doc.close()
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
