/**
 * 数量关系训练场数据投影（M56.3，server-only）
 *
 * 只把训练需要的字段送到客户端：
 *  blockId / pageId / chapter / 题干纯文本 / 选项纯文本 / 答案 / 来源
 *
 * 不传解析、原稿 OCR、图片；题干与选项在服务端压平成纯文本，
 * 避免把整份教程 JSON 传给浏览器。
 */
import "server-only";

import { isBlockOfType } from "@kg/tutorial";
import { richTextToPlain } from "@kg/tutorial/interactive-blocks";
import { getTutorialIndex, getTutorialPage } from "@/lib/tutorial";
import { buildTutorialOutlineGroups } from "@/lib/tutorial-outline-groups";

export interface ShuliangDrillOption {
  key: string;
  text: string;
}

export interface ShuliangDrillItem {
  blockId: string;
  pageId: string;
  chapter: number;
  chapterTitle: string;
  pageTitle: string;
  stem: string;
  options: ShuliangDrillOption[];
  answer: string;
  source: string;
}

export interface ShuliangDrillChapter {
  chapter: number;
  title: string;
}

export interface ShuliangDrillData {
  items: ShuliangDrillItem[];
  chapters: ShuliangDrillChapter[];
  /** 未能进入训练场的题（缺选项/缺答案/页面无章节），应为 0；由 SL-28 校验 */
  skipped: Array<{ blockId: string; reason: string }>;
}

function chapterOf(pageId: string): number | null {
  const match = /^shuliang-c(\d{1,2})-p\d+$/u.exec(pageId);
  if (!match) return null;
  const chapter = Number(match[1]);
  return Number.isInteger(chapter) && chapter > 0 ? chapter : null;
}

export function buildShuliangDrillData(
  tutorialKey = "shuliang",
): ShuliangDrillData | null {
  const index = getTutorialIndex(tutorialKey);
  if (!index) return null;

  const groups = buildTutorialOutlineGroups(index);
  const chapterByPage = new Map<string, number>();
  const chapterTitleByPage = new Map<string, string>();
  const chapters: ShuliangDrillChapter[] = [];
  for (const group of groups) {
    let chapter: number | null = null;
    for (const page of group.pages) {
      const value = chapterOf(page.id);
      if (value === null) continue;
      chapterByPage.set(page.id, value);
      chapterTitleByPage.set(page.id, group.title);
      if (chapter === null) chapter = value;
    }
    if (chapter !== null) {
      chapters.push({ chapter, title: group.title });
    }
  }
  chapters.sort((a, b) => a.chapter - b.chapter);

  const items: ShuliangDrillItem[] = [];
  const skipped: ShuliangDrillData["skipped"] = [];
  for (const page of index.pages) {
    const raw = getTutorialPage(tutorialKey, page.id);
    if (!raw) continue;
    const chapter = chapterByPage.get(page.id);
    const chapterTitle = chapterTitleByPage.get(page.id);
    for (const block of raw.blocks) {
      if (!isBlockOfType(block, "example-reveal")) continue;
      if (chapter === undefined || chapterTitle === undefined) {
        skipped.push({ blockId: block.id, reason: "页面没有章节归属" });
        continue;
      }
      const stem = richTextToPlain(block.stem).trim();
      if (stem.length === 0) {
        skipped.push({ blockId: block.id, reason: "题干为空" });
        continue;
      }
      const options = (block.options ?? []).flatMap((option) => {
        const text = richTextToPlain(option.text).trim();
        return text.length > 0 ? [{ key: option.key, text }] : [];
      });
      if (options.length < 2) {
        skipped.push({ blockId: block.id, reason: "选项少于 2 个" });
        continue;
      }
      if (!options.some((option) => option.key === block.answer)) {
        skipped.push({ blockId: block.id, reason: "答案不在选项内" });
        continue;
      }
      items.push({
        blockId: block.id,
        pageId: page.id,
        chapter,
        chapterTitle,
        pageTitle: raw.title,
        stem,
        options,
        answer: block.answer,
        source: typeof block.source === "string" ? block.source : "",
      });
    }
  }

  if (items.length === 0) return null;
  return { items, chapters, skipped };
}
