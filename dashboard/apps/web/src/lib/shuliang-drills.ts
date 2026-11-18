/**
 * 数量关系训练场数据投影（M56.3；M60 泛化到 tutorial-drill-data）
 *
 * 保留原有导出名，避免训练场组件/校验脚本大改。
 */
import "server-only";

import { getTutorialIndex } from "@/lib/tutorial";
import { buildTutorialOutlineGroups } from "@/lib/tutorial-outline-groups";
import {
  buildTutorialDrillData,
  type TutorialDrillChapter,
  type TutorialDrillData,
  type TutorialDrillItem,
  type TutorialDrillOption,
} from "@/lib/tutorial-drill-data";

export type ShuliangDrillOption = TutorialDrillOption;
export type ShuliangDrillItem = TutorialDrillItem;
export type ShuliangDrillChapter = TutorialDrillChapter;
export type ShuliangDrillData = TutorialDrillData;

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

  const chapterByPage = new Map<string, number>();
  const chapterTitleByPage = new Map<string, string>();
  const chapters: ShuliangDrillChapter[] = [];
  for (const group of buildTutorialOutlineGroups(index)) {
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

  return buildTutorialDrillData({
    tutorialKey,
    chapterOfPage: (pageId) => chapterByPage.get(pageId) ?? null,
    chapterTitleOf: (pageId) => chapterTitleByPage.get(pageId) ?? null,
    chapters,
    includeMedia: false,
  });
}
