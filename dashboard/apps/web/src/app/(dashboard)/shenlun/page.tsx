import type { Metadata } from "next";
import { io } from "next/cache";
import {
  emptyCourseLearningSnapshot,
  emptyShenlunOverviewSnapshot,
  getCourseLearningSnapshot,
  getShenlunOverviewSnapshot,
} from "@kg/db";
import { SHENLUN_COURSE_KEY } from "@kg/tutorial/shenlun-course";
import { Panel } from "@/components/panel";
import { EmptyState } from "@/components/states";
import { ShenlunHomeView } from "@/components/shenlun/shenlun-home-view";
import { withLearningReader } from "@/lib/learning-db";
import { SHENLUN_BANK_BUILD_COMMAND } from "@/lib/shenlun-bank-command";
import { isActiveBlueprintGuokao } from "@/lib/shenlun-province-pref";
import { loadShenlunManifest } from "@/lib/shenlun2-projection";
import { buildShenlunExpectedItemCounts } from "@/lib/shenlun2-types";

export const metadata: Metadata = {
  title: "申论工坊 · 路线与课表",
  description:
    "白鹭小题体系 × 袁东大作文体系：4 大阶段 12 节通关路线、双栏真题工作台、武器库闪卡背诵与红笔二稿精修。",
};

export const instant = false;

export default async function ShenlunHomeRoute() {
  await io();
  const { manifest, error } = await loadShenlunManifest();

  if (!manifest) {
    return (
      <Panel title="申论题库未就绪">
        <EmptyState
          title="还没有可练习的申论题"
          description={
            <span>
              {error ?? "题库未构建。"}
              <br />
              运行{" "}
              <code className="rounded bg-surface-2 px-1 py-0.5 text-xs text-ink">
                {SHENLUN_BANK_BUILD_COMMAND}
              </code>
              ，然后刷新本页。
            </span>
          }
        />
      </Panel>
    );
  }

  const expectedItemCounts = buildShenlunExpectedItemCounts(manifest);

  const { overview, courseSnapshot } = withLearningReader(
    (db) => {
      const ov = getShenlunOverviewSnapshot(db, { expectedItemCounts });
      const snap = getCourseLearningSnapshot(db, SHENLUN_COURSE_KEY);
      return { overview: ov, courseSnapshot: snap };
    },
    {
      overview: emptyShenlunOverviewSnapshot(),
      courseSnapshot: emptyCourseLearningSnapshot(SHENLUN_COURSE_KEY),
    },
  );

  const isGuokaoBlueprint = isActiveBlueprintGuokao();

  return (
    <ShenlunHomeView
      manifest={manifest}
      overview={overview}
      courseSnapshot={courseSnapshot}
      isGuokaoBlueprint={isGuokaoBlueprint}
    />
  );
}
