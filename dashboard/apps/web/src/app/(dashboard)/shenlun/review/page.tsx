import type { Metadata } from "next";
import { io } from "next/cache";
import {
  ShenlunReviewPage,
  type ShenlunReviewTab,
} from "@/components/shenlun/review-page";
import { getShenlunBankManifest } from "@/lib/shenlun-bank";
import {
  buildShenlunProvinceSwitchOptions,
  readShenlunProvince,
  sliceManifestForProvince,
} from "@/lib/shenlun-province";
import { buildTutorialLearningCatalog } from "@/lib/tutorial-learning-catalog";

export const metadata: Metadata = {
  title: "复盘 · 申论",
  description: "申论待改进、待自评、错题本与 4 周计划汇总。",
};

export const instant = false;

const REVIEW_TABS: readonly ShenlunReviewTab[] = [
  "weak",
  "pending",
  "errors",
  "plan",
];

function readTab(value: string | string[] | undefined): ShenlunReviewTab {
  return typeof value === "string" &&
    (REVIEW_TABS as readonly string[]).includes(value)
    ? (value as ShenlunReviewTab)
    : "weak";
}

export default async function ShenlunReviewRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await io();
  const [params, result, catalog] = await Promise.all([
    searchParams,
    getShenlunBankManifest(),
    buildTutorialLearningCatalog(["shenlun-fangfa"]),
  ]);
  const province = readShenlunProvince(params.province);
  const fullManifest = result.data;
  const manifest = fullManifest
    ? sliceManifestForProvince(fullManifest, province)
    : null;
  const provinceOptions = fullManifest
    ? buildShenlunProvinceSwitchOptions(
        fullManifest,
        province,
        "/shenlun/review",
      )
    : [];
  const methodTutorial = catalog.tutorials.find(
    (tutorial) => tutorial.tutorialKey === "shenlun-fangfa",
  );
  return (
    <ShenlunReviewPage
      manifest={manifest}
      error={result.error}
      province={province}
      provinceOptions={provinceOptions}
      methodAvailable={methodTutorial?.available === true}
      initialTab={readTab(params.tab)}
    />
  );
}
