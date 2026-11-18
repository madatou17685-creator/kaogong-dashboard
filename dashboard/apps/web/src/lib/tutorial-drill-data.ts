/**
 * 教程训练场数据投影（M60 从 shuliang-drills 泛化）
 *
 * 只把训练需要的字段送到客户端：
 *  blockId / pageId / chapter / 题干纯文本 / 选项纯文本或图片 / 答案 / 来源
 *
 * 不传解析、原稿 OCR、整页 JSON；图片只传 assets 相对路径，客户端用
 * `toAssetUrl(src, tutorialKey)` 映射到教程资源路由。
 */
import "server-only";

import { isBlockOfType } from "@kg/tutorial";
import { richTextToPlain } from "@kg/tutorial/interactive-blocks";
import { getTutorialIndex, getTutorialPage } from "@/lib/tutorial";

export interface TutorialDrillMedia {
  src: string;
  alt: string;
}

export interface TutorialDrillOption {
  key: string;
  text: string;
  media?: TutorialDrillMedia;
}

export interface TutorialDrillItem {
  blockId: string;
  pageId: string;
  chapter: number;
  chapterTitle: string;
  pageTitle: string;
  stem: string;
  stemMedia?: TutorialDrillMedia;
  options: TutorialDrillOption[];
  answer: string;
  source: string;
}

export interface TutorialDrillChapter {
  chapter: number;
  title: string;
}

export interface TutorialDrillData {
  items: TutorialDrillItem[];
  chapters: TutorialDrillChapter[];
  /** 未能进入训练场的题（缺选项/缺答案/页面无章节），应为 0；由校验脚本断言 */
  skipped: Array<{ blockId: string; reason: string }>;
}

export interface TutorialDrillBuildOptions {
  tutorialKey: string;
  /** 页面 → 章节号；返回 null 表示该页不进训练场（如复盘页） */
  chapterOfPage: (pageId: string) => number | null;
  /** 页面 → 章节标题；返回 null 时用 chapter 编号兜底 */
  chapterTitleOf?: (pageId: string, chapter: number) => string | null;
  /** 训练场筛选器显示的章节清单 */
  chapters: TutorialDrillChapter[];
  /** 是否投影题干/选项图片（图推需要，数量关系不需要） */
  includeMedia?: boolean;
}

function mediaOf(
  media: { src?: unknown; alt?: unknown } | null | undefined,
): TutorialDrillMedia | undefined {
  if (
    media &&
    typeof media.src === "string" &&
    media.src.length > 0 &&
    typeof media.alt === "string" &&
    media.alt.length > 0
  ) {
    return { src: media.src, alt: media.alt };
  }
  return undefined;
}

export function buildTutorialDrillData(
  options: TutorialDrillBuildOptions,
): TutorialDrillData | null {
  const index = getTutorialIndex(options.tutorialKey);
  if (!index) return null;

  const items: TutorialDrillItem[] = [];
  const skipped: TutorialDrillData["skipped"] = [];

  for (const page of index.pages) {
    const raw = getTutorialPage(options.tutorialKey, page.id);
    if (!raw) continue;
    const chapter = options.chapterOfPage(page.id);
    if (chapter === null) continue;
    const chapterTitle =
      options.chapterTitleOf?.(page.id, chapter) ??
      options.chapters.find((entry) => entry.chapter === chapter)?.title ??
      `第 ${chapter} 组`;

    for (const block of raw.blocks) {
      if (!isBlockOfType(block, "example-reveal")) continue;
      const stem = richTextToPlain(block.stem).trim();
      const stemMedia = options.includeMedia
        ? mediaOf(block.stemMedia)
        : undefined;
      if (stem.length === 0 && !stemMedia) {
        skipped.push({ blockId: block.id, reason: "题干为空" });
        continue;
      }
      const drillOptions: TutorialDrillOption[] = [];
      for (const option of block.options ?? []) {
        const text = richTextToPlain(option.text).trim();
        const media = options.includeMedia
          ? mediaOf(option.media)
          : undefined;
        if (text.length === 0 && !media) continue;
        drillOptions.push({
          key: option.key,
          text,
          ...(media ? { media } : {}),
        });
      }
      if (drillOptions.length < 2) {
        skipped.push({ blockId: block.id, reason: "选项少于 2 个" });
        continue;
      }
      if (!drillOptions.some((option) => option.key === block.answer)) {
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
        ...(stemMedia ? { stemMedia } : {}),
        options: drillOptions,
        answer: block.answer,
        source: typeof block.source === "string" ? block.source : "",
      });
    }
  }

  if (items.length === 0) return null;
  return {
    items,
    chapters: [...options.chapters].sort((a, b) => a.chapter - b.chapter),
    skipped,
  };
}
