import type { Metadata } from "next";
import { io } from "next/cache";
import {
  emptyCourseLearningSnapshot,
  emptyShenlunOverviewSnapshot,
  getCourseLearningSnapshot,
  getShenlunOverviewSnapshot,
} from "@kg/db";
import { SHENLUN_METHOD_COURSE_KEY } from "@kg/tutorial/shenlun-method";
import { readShenlunBankManifest } from "@kg/tutorial/shenlun-bank-io";
import {
  isActiveBlueprintGuokao,
  resolveDefaultShenlunProvince,
} from "@/lib/shenlun-province-pref";
import { buildShenlunExpectedItemCounts } from "@/lib/shenlun2-types";
import { withLearningReader } from "@/lib/learning-db";
import { ShenlunMethodHomeView } from "@/components/shenlun/method/method-home-view";

export const metadata: Metadata = {
  title: "方法手册 · 申论工坊",
  description:
    "江浙粤申论实战方法手册：4 篇 15 节 + 5 栏考场速查卡，覆盖材料解剖、红笔压字 Diff、公文版式与大作文五维透视。",
};

export const instant = false;

function emptyLearningSnapshot() {
  return emptyCourseLearningSnapshot(SHENLUN_METHOD_COURSE_KEY);
}

export default async function ShenlunMethodRoute() {
  await io();
  const manifest = readShenlunBankManifest().data;
  const expectedItemCounts = manifest
    ? buildShenlunExpectedItemCounts(manifest)
    : undefined;

  const { learningSnapshot, shenlunOverview } = withLearningReader(
    (db) => ({
      learningSnapshot: getCourseLearningSnapshot(db, SHENLUN_METHOD_COURSE_KEY),
      shenlunOverview: getShenlunOverviewSnapshot(db, { expectedItemCounts }),
    }),
    {
      learningSnapshot: emptyLearningSnapshot(),
      shenlunOverview: emptyShenlunOverviewSnapshot(),
    },
  );

  const initialProvince = resolveDefaultShenlunProvince(
    undefined,
    shenlunOverview.prefs.province,
  );
  const isGuokaoBlueprint = isActiveBlueprintGuokao();

  return (
    <ShenlunMethodHomeView
      learningSnapshot={learningSnapshot}
      shenlunOverview={shenlunOverview}
      initialProvince={initialProvince}
      isGuokaoBlueprint={isGuokaoBlueprint}
    />
  );
}
