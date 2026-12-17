import type { Metadata } from "next";
import { io } from "next/cache";
import {
  emptyShenlunEssayStudioSnapshot,
  emptyShenlunOverviewSnapshot,
  getShenlunEssayStudioSnapshot,
  getShenlunOverviewSnapshot,
} from "@kg/db";
import type { ArsenalCategory } from "@kg/tutorial/shenlun-arsenal";
import { ShenlunArsenalView } from "@/components/shenlun/arsenal/shenlun-arsenal-view";
import { withLearningReader } from "@/lib/learning-db";

export const metadata: Metadata = {
  title: "武器库 · 申论工坊",
  description:
    "白鹭小题口诀、袁东大作文五位一体句库与润色模板、10 哲学原理与 10 管理效应、闪卡背诵与个人母版库。",
};

export const instant = false;

function readStringArray(raw: unknown): string[] {
  return Array.isArray(raw)
    ? raw.filter((x): x is string => typeof x === "string")
    : [];
}

const VALID_CATS = new Set<string>([
  "all",
  "mine",
  "bailu-mantra",
  "yuandong-essay",
  "theory-effect",
  "case-quote",
  "phrase-convert",
]);

export default async function ShenlunArsenalRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await io();
  const sp = await searchParams;
  const rawCat =
    typeof sp.cat === "string"
      ? sp.cat
      : typeof sp.tab === "string"
        ? sp.tab
        : "all";
  const initialCategory = (
    VALID_CATS.has(rawCat) ? rawCat : "all"
  ) as ArsenalCategory | "all" | "mine";
  const initialMode = sp.mode === "flashcard" ? "flashcard" : "browse";
  const initialFocusId = typeof sp.focus === "string" ? sp.focus : null;

  const { overview, essaySnap } = withLearningReader(
    (db) => ({
      overview: getShenlunOverviewSnapshot(db),
      essaySnap: getShenlunEssayStudioSnapshot(db),
    }),
    {
      overview: emptyShenlunOverviewSnapshot(),
      essaySnap: emptyShenlunEssayStudioSnapshot(),
    },
  );

  const rawSrs = overview.prefs.arsenal_srs;
  const initialSrsMap =
    rawSrs && typeof rawSrs === "object" && !Array.isArray(rawSrs)
      ? (rawSrs as Record<
          string,
          { dueAt: number; intervalDays: number; level: number }
        >)
      : {};

  return (
    <ShenlunArsenalView
      initialStarredIds={readStringArray(overview.prefs.arsenal_stars)}
      initialMasteredIds={readStringArray(overview.prefs.arsenal_mastered)}
      initialSrsMap={initialSrsMap}
      initialPersonalAssets={essaySnap.assets}
      initialCategory={initialCategory}
      initialMode={initialMode}
      initialFocusId={initialFocusId}
    />
  );
}
