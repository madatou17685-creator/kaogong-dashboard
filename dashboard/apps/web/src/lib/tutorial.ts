/**
 * 教程数据访问（server-only）
 *
 * 内容来自 dashboard/content/{contentDirName}/（gitignored 快照）。
 * key 由 registry 决定；未知 key 返回 null，由页面 notFound / 空态。
 */
import "server-only";

import { cache } from "react";
import {
  loadTutorialIndexByKey,
  loadTutorialPageByKey,
} from "@kg/tutorial";
import type { TutorialIndex } from "@kg/tutorial";
import type { RawPage } from "@kg/tutorial";

export type { TutorialIndex, RawPage };

export const getTutorialIndex = cache(
  (tutorialKey: string): TutorialIndex | null =>
    loadTutorialIndexByKey(tutorialKey),
);

export const getTutorialPage = cache(
  (tutorialKey: string, pageId: string): RawPage | null =>
    loadTutorialPageByKey(tutorialKey, pageId),
);

const BLOCK_LABELS: Record<string, string> = {
  prose: "段落",
  "section-heading": "小节标题",
  callout: "提示框",
  tip: "技巧",
  "key-point": "要点",
  table: "表格",
  formula: "公式",
  flow: "流程",
  compare: "对比",
  accordion: "折叠",
  "card-grid": "卡片组",
  media: "图片",
  "cta-panel": "跳转面板",
  "material-highlight": "材料定位",
  "example-reveal": "例题",
  "pdf-page": "原稿页",
};

export function blockLabel(type: string): string {
  return BLOCK_LABELS[type] ?? `未知块（${type}）`;
}

/** ISO → 2026-10-21 18:05（Asia/Shanghai，固定时区，避免服务端本地时区影响渲染） */
export function formatFetchedAt(iso: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const parts = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const pick = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${pick("year")}-${pick("month")}-${pick("day")} ${pick("hour")}:${pick("minute")}`;
}
