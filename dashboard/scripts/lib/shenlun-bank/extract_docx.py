#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""申论四册 docx 一次性提取器（M22.3，不参与运行时）

用法：
  python3 -I scripts/lib/shenlun-bank/extract_docx.py \
    --source-dir "/Users/faust/Documents/zcode-all/1/江苏A申论真题分类" \
    --out /tmp/sl-bank/raw.json

只做「docx → 结构化 JSON」：
  - 题头 / 六段（作文五段）/ 材料编号归一化；
  - 参考答案的「说明/点评」与正文分离；
  - 小马哥/白鹭的「答案来源」行剥离到 note；
  - 按年份合并材料池，跨册同编号文本冲突直接失败。

不生成题库作者态 JSON，不写 content/；rubric 由人工按参考答案拆条。
"""
from __future__ import annotations

import argparse
import html
import json
import os
import re
import sys
import zipfile
from collections import OrderedDict

CN_DIGITS = "一二三四五六七八九十"
CN_MAP = {c: i + 1 for i, c in enumerate(CN_DIGITS)}
CN_MAP["十"] = 10

HEADER = re.compile(r"^(\d{4})年江苏A · 第([一二三四五六七八九十\d]+)题（(\d+)分，(\d+)字）$")
MATERIAL = re.compile(r"^给定资料\s*([一二三四五六七八九十\d]+)$")
LABELS = [
    "【题目】",
    "【给定资料】",
    "【参考答案】",
    "【参考作答 · 小马哥版】",
    "【参考作答 · 白鹭版】",
    "【两版差异】",
    "【参考范文 · 袁东体系】",
    "【结构说明】",
]
ESSAY_NOTE = re.compile(r"^【[^】]*的优点：")


def cn_to_int(value: str) -> int:
    if value.isdigit():
        return int(value)
    if value == "十":
        return 10
    if len(value) == 1:
        return CN_MAP[value]
    if value.startswith("十"):
        return 10 + CN_MAP.get(value[1], 0)
    if "十" in value:
        left, right = value.split("十", 1)
        return CN_MAP.get(left, 0) * 10 + (CN_MAP.get(right, 1) if right else 1)
    return CN_MAP[value]


def strip_ws(value: str) -> str:
    return re.sub(r"\s+", "", value)


def docx_to_text(path: str) -> str:
    with zipfile.ZipFile(path) as archive:
        xml = archive.read("word/document.xml").decode("utf-8")
    xml = xml.replace("</w:p>", "\n")
    xml = re.sub(r"<w:tab[^>]*/>", "\t", xml)
    xml = re.sub(r"<w:br[^>]*/>", "\n", xml)
    text = html.unescape(re.sub(r"<[^>]+>", "", xml))
    return re.sub(r"\n{3,}", "\n\n", text)


def split_sections(block: list[str]) -> "OrderedDict[str, list[str]]":
    sections: "OrderedDict[str, list[str]]" = OrderedDict()
    current: str | None = None
    buffer: list[str] = []
    for line in block:
        stripped = line.strip()
        matched = next((label for label in LABELS if stripped.startswith(label)), None)
        if matched is not None:
            if current is not None:
                sections[current] = buffer
            current = matched
            remainder = stripped[len(matched):].strip()
            buffer = [remainder] if remainder else []
        elif current is not None:
            buffer.append(line)
    if current is not None:
        sections[current] = buffer
    return sections


def clean_lines(lines: list[str]) -> list[str]:
    return [line.strip() for line in lines if line.strip()]


def split_prompt(lines: list[str]) -> tuple[str, list[str]]:
    cleaned = clean_lines(lines)
    split_at = None
    for index, line in enumerate(cleaned):
        if line.startswith("要求：") or line.startswith("要求:"):
            split_at = index
            break
    if split_at is None:
        return "\n".join(cleaned), []
    prompt = "\n".join(cleaned[:split_at])
    first = cleaned[split_at]
    requirements = [re.sub(r"^要求[：:]\s*", "", first)] + cleaned[split_at + 1:]
    requirements = [item for item in requirements if item]
    return prompt, requirements


def split_materials(lines: list[str]) -> "OrderedDict[int, list[str]]":
    materials: "OrderedDict[int, list[str]]" = OrderedDict()
    current: int | None = None
    buffer: list[str] = []
    for line in lines:
        matched = MATERIAL.match(line.strip())
        if matched is not None:
            if current is not None:
                materials[current] = clean_lines(buffer)
            current = cn_to_int(matched.group(1))
            buffer = []
        elif current is not None:
            buffer.append(line)
    if current is not None:
        materials[current] = clean_lines(buffer)
    return materials


def split_answer(lines: list[str]) -> tuple[str, str]:
    """小题：正文 / 说明（含 参考答案说明 与后续行）"""
    cleaned = clean_lines(lines)
    note_at = None
    for index, line in enumerate(cleaned):
        if line.startswith("参考答案说明：") or line.startswith("说明："):
            note_at = index
            break
    if note_at is None:
        return "\n".join(cleaned), ""
    return "\n".join(cleaned[:note_at]), "\n".join(cleaned[note_at:])


def split_essay(lines: list[str]) -> tuple[str, str]:
    """作文：范文正文 / 点评（文章分析 + 优点）与来源说明"""
    cleaned = clean_lines(lines)
    cut_at = None
    for index, line in enumerate(cleaned):
        if line == "文章分析":
            cut_at = index
            break
        if line.startswith("说明：") or line.startswith("参考答案说明："):
            cut_at = index
            break
    if cut_at is None:
        for index, line in enumerate(cleaned):
            if ESSAY_NOTE.match(line):
                cut_at = index
                break
    if cut_at is None:
        return "\n".join(cleaned), ""
    return "\n".join(cleaned[:cut_at]), "\n".join(cleaned[cut_at:])


def split_provenance(lines: list[str]) -> tuple[str, str]:
    cleaned = clean_lines(lines)
    if cleaned and cleaned[0].startswith("答案来源："):
        return "\n".join(cleaned[1:]), cleaned[0]
    return "\n".join(cleaned), ""


def parse_volume(path: str, volume: str) -> list[dict]:
    lines = docx_to_text(path).splitlines()
    heads = [i for i, line in enumerate(lines) if HEADER.match(line.strip())]
    questions: list[dict] = []
    for order, start in enumerate(heads):
        end = heads[order + 1] if order + 1 < len(heads) else len(lines)
        block = lines[start:end]
        header = HEADER.match(block[0].strip())
        assert header is not None
        year = int(header.group(1))
        ordinal = cn_to_int(header.group(2))
        score = int(header.group(3))
        word_count = int(header.group(4))
        sections = split_sections(block[1:])

        prompt, requirements = split_prompt(sections.get("【题目】", []))
        materials = split_materials(sections.get("【给定资料】", []))
        origin = "public-analysis" if year == 2026 else "fenbi"

        if "【参考范文 · 袁东体系】" in sections:
            answer_text, answer_note = split_essay(sections.get("【参考答案】", []))
            yuantong_text, yuantong_note = split_provenance(
                sections.get("【参考范文 · 袁东体系】", [])
            )
            structure = "\n".join(clean_lines(sections.get("【结构说明】", [])))
            questions.append(
                {
                    "volume": volume,
                    "year": year,
                    "ordinal": ordinal,
                    "questionType": "综合写作",
                    "sourceQuestionType": "大作文",
                    "prompt": prompt,
                    "requirements": requirements,
                    "maxScore": score,
                    "wordCount": word_count,
                    "materialNos": sorted(materials),
                    "materials": materials,
                    "answerText": answer_text,
                    "answerNote": answer_note,
                    "xmgText": "",
                    "xmgNote": "",
                    "bailuText": "",
                    "bailuNote": "",
                    "yuantongText": yuantong_text,
                    "yuantongNote": yuantong_note,
                    "structure": structure,
                    "diff": "",
                    "origin": origin,
                }
            )
            continue

        answer_text, answer_note = split_answer(sections.get("【参考答案】", []))
        xmg_text, xmg_note = split_provenance(
            sections.get("【参考作答 · 小马哥版】", [])
        )
        bailu_text, bailu_note = split_provenance(
            sections.get("【参考作答 · 白鹭版】", [])
        )
        diff = "\n".join(clean_lines(sections.get("【两版差异】", [])))
        question_type = {
            "01": "归纳概括",
            "02": "综合分析",
            "03": "公文写作",
        }.get(volume[:2], "归纳概括")
        source_type = "公文写作" if question_type == "公文写作" else question_type
        if question_type == "公文写作":
            # 原卷题型（简讯 / 倡议书 / 感谢信等）保留在题目里，用通用名做 rubric 映射
            source_type = "公文写作"
        questions.append(
            {
                "volume": volume,
                "year": year,
                "ordinal": ordinal,
                "questionType": question_type,
                "sourceQuestionType": source_type,
                "prompt": prompt,
                "requirements": requirements,
                "maxScore": score,
                "wordCount": word_count,
                "materialNos": sorted(materials),
                "materials": materials,
                "answerText": answer_text,
                "answerNote": answer_note,
                "xmgText": xmg_text,
                "xmgNote": xmg_note,
                "bailuText": bailu_text,
                "bailuNote": bailu_note,
                "yuantongText": "",
                "yuantongNote": "",
                "structure": "",
                "diff": diff,
                "origin": origin,
            }
        )
    return questions


def build_materials(volumes: list[dict]) -> dict[int, list[dict]]:
    """按年份合并材料池；同编号跨册必须逐字一致。"""
    pools: dict[int, dict[int, list[str]]] = {}
    origins: dict[tuple[int, int], list[str]] = {}
    for volume in volumes:
        for question in volume["questions"]:
            year = question["year"]
            pool = pools.setdefault(year, {})
            for material_no, paragraphs in question["materials"].items():
                key = (year, material_no)
                if material_no in pool:
                    if pool[material_no] != paragraphs:
                        raise SystemExit(
                            f"材料冲突：{year} 年给定资料 {material_no} "
                            f"在 {origins[key]} 与 {question['volume']}/第{question['ordinal']}题 不一致"
                        )
                else:
                    pool[material_no] = paragraphs
                    origins[key] = [f"{question['volume']}/第{question['ordinal']}题"]

    result: dict[int, list[dict]] = {}
    for year, pool in pools.items():
        materials = []
        for ordinal in sorted(pool):
            material_id = f"m{ordinal}"
            paragraphs = [
                {"paragraphId": f"{material_id}-p{index + 1}", "text": text}
                for index, text in enumerate(pool[ordinal])
            ]
            materials.append(
                {
                    "materialId": material_id,
                    "ordinal": ordinal,
                    "label": f"给定资料 {ordinal}",
                    "title": None,
                    "paragraphs": paragraphs,
                }
            )
        result[year] = materials
    return result


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--source-dir", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--text-dir", default=None)
    args = parser.parse_args()

    files = sorted(
        name
        for name in os.listdir(args.source_dir)
        if re.match(r"^\d{2}_.+\.docx$", name) and not name.startswith("00_")
    )
    if len(files) != 4:
        raise SystemExit(f"期望 4 个分册 docx，实际 {len(files)}：{files}")

    volumes = []
    for name in files:
        volume = os.path.splitext(name)[0]
        questions = parse_volume(os.path.join(args.source_dir, name), volume)
        volumes.append({"volume": volume, "file": name, "questions": questions})
        print(f"[extract] {volume}: {len(questions)} 题", file=sys.stderr)

    materials = build_materials(volumes)
    all_questions = []
    for volume in volumes:
        for question in volume["questions"]:
            entry = {
                key: value
                for key, value in question.items()
                if key not in {"materials", "materialNos"}
            }
            entry["materialIds"] = [f"m{no}" for no in question["materialNos"]]
            all_questions.append(entry)

    payload = {
        "sourceDir": args.source_dir,
        "volumes": [
            {"volume": volume["volume"], "file": volume["file"], "questionCount": len(volume["questions"])}
            for volume in volumes
        ],
        "materialsByYear": {str(year): items for year, items in sorted(materials.items(), reverse=True)},
        "questions": all_questions,
    }
    os.makedirs(os.path.dirname(args.out) or ".", exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as handle:
        json.dump(payload, handle, ensure_ascii=False, indent=2)
        handle.write("\n")
    print(f"[extract] {len(all_questions)} 题 → {args.out}", file=sys.stderr)


if __name__ == "__main__":
    main()
