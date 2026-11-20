import type { Metadata } from "next";
import { io } from "next/cache";
import { readShenlunMethodModelManifest } from "@kg/tutorial/shenlun-method-model-io";
import { ShenlunHubPage } from "@/components/shenlun/hub-page";
import { getShenlunBankManifest } from "@/lib/shenlun-bank";
import {
  buildShenlunProvinceSwitchOptions,
  readShenlunProvince,
  sliceManifestForProvince,
} from "@/lib/shenlun-province";
import { buildTutorialLearningCatalog } from "@/lib/tutorial-learning-catalog";

export const metadata: Metadata = {
  title: "申论",
  description: "江苏 / 浙江 A 类申论真题题库：题型专项、整卷、一站式作答。",
};

// 题库与个人进度都在本机，按请求读取，不做静态预渲染。
export const instant = false;

export default async function ShenlunRoute({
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
        "/shenlun",
      )
    : [];
  const methodCatalog = {
    tutorials: catalog.tutorials.filter(
      (tutorial) => tutorial.tutorialKey === "shenlun-fangfa",
    ),
  };
  const workbenchManifest = readShenlunMethodModelManifest();
  const workbenchModels =
    workbenchManifest.data?.models.map((entry) => ({
      questionKey: entry.questionKey,
      paperId: entry.paperId,
      methodVersion: entry.methodVersion,
    })) ?? [];
  return (
    <ShenlunHubPage
      manifest={manifest}
      error={result.error}
      province={province}
      provinceOptions={provinceOptions}
      methodCatalog={methodCatalog}
      workbenchModels={workbenchModels}
    />
  );
}
