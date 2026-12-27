#!/usr/bin/env python3
"""
可断点续跑的题库 PDF 拆页、OCR 草稿与 300 DPI 高清图表裁切脚本。

示例：
  python3 scripts/qbank-pdf-extract.py \
    --question-pdf "/path/to/题目.pdf" \
    --answer-pdf "/path/to/解析.pdf" \
    --out-dir content/qbank/ziliaofenxi-600 \
    --crop-specs content/qbank/ziliaofenxi-600/crop-specs.json \
    --sets 1-2 --dpi 300 --resume
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path
from typing import Any

import fitz  # PyMuPDF
from PIL import Image, ImageChops


def parse_sets(spec: str) -> set[int]:
    result: set[int] = set()
    for part in spec.split(","):
        token = part.strip()
        if not token:
            continue
        if "-" in token:
            lo_s, hi_s = token.split("-", 1)
            lo, hi = int(lo_s), int(hi_s)
            for n in range(min(lo, hi), max(lo, hi) + 1):
                result.add(n)
        else:
            result.add(int(token))
    return result


def load_json(path: Path, default: Any) -> Any:
    if not path.exists():
        return default
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


def save_json(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    with tmp.open("w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    tmp.replace(path)


def trim_white_border(img: Image.Image, padding: int = 12, threshold: int = 248) -> Image.Image:
    gray = img.convert("L")
    mask = gray.point(lambda p: 255 if p < threshold else 0)
    bbox = mask.getbbox()
    if not bbox:
        return img
    x0 = max(0, bbox[0] - padding)
    y0 = max(0, bbox[1] - padding)
    x1 = min(img.width, bbox[2] + padding)
    y1 = min(img.height, bbox[3] + padding)
    return img.crop((x0, y0, x1, y1))


def render_page_if_needed(
    doc: fitz.Document,
    page_no: int,
    out_path: Path,
    dpi: int,
    force: bool,
) -> Path:
    if out_path.exists() and not force:
        return out_path
    out_path.parent.mkdir(parents=True, exist_ok=True)
    pix = doc[page_no - 1].get_pixmap(dpi=dpi, colorspace=fitz.csGRAY)
    pix.save(str(out_path))
    return out_path


def run_ocr_if_needed(img_path: Path, out_txt: Path, force: bool) -> None:
    if out_txt.exists() and not force:
        return
    out_txt.parent.mkdir(parents=True, exist_ok=True)
    proc = subprocess.run(
        ["tesseract", str(img_path), "stdout", "-l", "chi_sim+eng", "--psm", "6"],
        capture_output=True,
        text=True,
        check=False,
    )
    out_txt.write_text(proc.stdout or "", encoding="utf-8")


def crop_spec_hash(spec: dict[str, Any], dpi: int) -> str:
    payload = json.dumps({"spec": spec, "dpi": dpi}, sort_keys=True, ensure_ascii=False)
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def main() -> int:
    parser = argparse.ArgumentParser(description="Qbank PDF page extractor & chart cropper")
    parser.add_argument("--question-pdf", required=True)
    parser.add_argument("--answer-pdf", required=True)
    parser.add_argument("--out-dir", required=True)
    parser.add_argument("--crop-specs", required=True)
    parser.add_argument("--sets", default="1-2")
    parser.add_argument("--dpi", type=int, default=300)
    parser.add_argument("--resume", action="store_true")
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--ocr-draft", action="store_true")
    parser.add_argument("--q-pages", default="", help="Optional question PDF page range for OCR draft, e.g. 1-10")
    parser.add_argument("--a-pages", default="", help="Optional answer PDF page range for OCR draft, e.g. 3-26")
    args = parser.parse_args()

    out_dir = Path(args.out_dir)
    cache_dir = out_dir / ".cache"
    pages_dir = cache_dir / "pages"
    ocr_dir = cache_dir / "ocr"
    assets_dir = out_dir / "assets"
    checkpoint_path = cache_dir / "checkpoint.json"
    assets_manifest_path = cache_dir / "assets-manifest.json"

    for d in (pages_dir, assets_dir):
        d.mkdir(parents=True, exist_ok=True)

    target_sets = parse_sets(args.sets)
    checkpoint: dict[str, Any] = load_json(checkpoint_path, {"crops": {}, "pages": {}})
    assets_manifest: dict[str, Any] = load_json(assets_manifest_path, {})
    specs: list[dict[str, Any]] = load_json(Path(args.crop_specs), [])

    q_doc = fitz.open(args.question_pdf)
    a_doc = fitz.open(args.answer_pdf)

    # 1. 可选：为新套卷生成可断点续跑的 OCR 草稿
    if args.ocr_draft:
        for label, doc, range_str in (
            ("q", q_doc, args.q_pages),
            ("a", a_doc, args.a_pages),
        ):
            if not range_str:
                continue
            for page_no in sorted(parse_sets(range_str)):
                if page_no < 1 or page_no > len(doc):
                    continue
                img_path = pages_dir / f"{label}_p{page_no:03d}.png"
                render_page_if_needed(doc, page_no, img_path, dpi=args.dpi, force=args.force)
                txt_path = ocr_dir / f"{label}_p{page_no:03d}.txt"
                run_ocr_if_needed(img_path, txt_path, force=args.force)
                checkpoint["pages"][f"{label}_p{page_no:03d}"] = {"ocr": True}
        save_json(checkpoint_path, checkpoint)

    # 2. 按声明式 crop-specs.json 高清裁切并写入内容寻址 assets/{sha256}.{ext}
    cropped_count = 0
    skipped_count = 0
    for spec in specs:
        set_no = int(spec["setNo"])
        if set_no not in target_sets:
            continue

        crop_id = str(spec["id"])
        pdf_kind = str(spec["pdf"])
        page_no = int(spec["page"])
        box = spec["box"]
        fmt = str(spec.get("format", "png")).lower()
        if fmt not in ("png", "webp"):
            raise ValueError(f"Unsupported format for {crop_id}: {fmt}")
        trim_padding = int(spec.get("trimPaddingPx", 12))

        spec_sig = crop_spec_hash(spec, args.dpi)
        prev = checkpoint.get("crops", {}).get(crop_id)
        if (
            args.resume
            and not args.force
            and prev
            and prev.get("sig") == spec_sig
            and (out_dir / prev.get("src", "")).exists()
        ):
            skipped_count += 1
            continue

        doc = q_doc if pdf_kind == "question" else a_doc
        prefix = "q" if pdf_kind == "question" else "a"
        page_png = pages_dir / f"{prefix}_p{page_no:03d}.png"
        render_page_if_needed(doc, page_no, page_png, dpi=args.dpi, force=args.force)

        with Image.open(page_png) as full_img:
            w, h = full_img.size
            x0 = max(0, min(w, int(round(float(box[0]) * w))))
            y0 = max(0, min(h, int(round(float(box[1]) * h))))
            x1 = max(0, min(w, int(round(float(box[2]) * w))))
            y1 = max(0, min(h, int(round(float(box[3]) * h))))
            if x1 <= x0 or y1 <= y0:
                raise ValueError(f"Invalid crop box for {crop_id}: {box}")
            cropped = full_img.crop((x0, y0, x1, y1))
            if spec.get("trim", True):
                cropped = trim_white_border(cropped, padding=trim_padding)

            tmp_out = cache_dir / f"{crop_id}.{fmt}"
            if fmt == "webp":
                cropped.save(tmp_out, format="WEBP", quality=92, method=6)
            else:
                gray_img = cropped.convert("L")
                gray_img.save(tmp_out, format="PNG", optimize=True, compress_level=9)
                if tmp_out.stat().st_size > 200 * 1024:
                    pal_img = gray_img.convert("RGB").quantize(
                        colors=64,
                        method=Image.Quantize.FASTOCTREE,
                        dither=Image.Dither.NONE,
                    )
                    pal_img.save(tmp_out, format="PNG", optimize=True, compress_level=9)

            raw_bytes = tmp_out.read_bytes()
            sha = hashlib.sha256(raw_bytes).hexdigest()
            rel_src = f"assets/{sha}.{fmt}"
            final_path = out_dir / rel_src
            if not final_path.exists():
                final_path.write_bytes(raw_bytes)
            cw, ch = cropped.size

        entry = {
            "id": crop_id,
            "setNo": set_no,
            "src": rel_src,
            "sha256": sha,
            "width": cw,
            "height": ch,
            "mediaType": "image/webp" if fmt == "webp" else "image/png",
            "pdf": pdf_kind,
            "page": page_no,
        }
        assets_manifest[crop_id] = entry
        checkpoint.setdefault("crops", {})[crop_id] = {"sig": spec_sig, "src": rel_src}
        cropped_count += 1
        print(f"CROPPED {crop_id} -> {rel_src} ({cw}x{ch}, {len(raw_bytes)}B)")

    save_json(assets_manifest_path, assets_manifest)
    save_json(checkpoint_path, checkpoint)
    print(f"DONE: cropped={cropped_count}, skipped={skipped_count}, sets={sorted(target_sets)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
