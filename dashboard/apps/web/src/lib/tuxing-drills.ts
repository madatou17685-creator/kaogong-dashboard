/**
 * 图形推理训练场数据投影（M60 / TX-D4）
 *
 * 6 类规律做识别训练；限时/回炉显示原题图与选项图。
 */
import "server-only";

import {
  buildTutorialDrillData,
  type TutorialDrillData,
} from "@/lib/tutorial-drill-data";

const CHAPTERS = [
  { chapter: 1, title: "位置规律" },
  { chapter: 2, title: "样式规律" },
  { chapter: 3, title: "属性规律" },
  { chapter: 4, title: "数量规律" },
  { chapter: 5, title: "特殊规律" },
  { chapter: 6, title: "空间类" },
];

function chapterOf(pageId: string): number | null {
  const match = /^tuxing-c(\d)-p\d+$/u.exec(pageId);
  if (!match) return null;
  const chapter = Number(match[1]);
  return chapter >= 1 && chapter <= 6 ? chapter : null;
}

export function buildTuxingDrillData(
  tutorialKey = "tuxing",
): TutorialDrillData | null {
  return buildTutorialDrillData({
    tutorialKey,
    chapterOfPage: chapterOf,
    chapterTitleOf: (_pageId, chapter) =>
      CHAPTERS.find((entry) => entry.chapter === chapter)?.title ?? null,
    chapters: CHAPTERS,
    includeMedia: true,
  });
}
