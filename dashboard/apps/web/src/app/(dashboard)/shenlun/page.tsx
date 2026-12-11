import type { Metadata } from "next";
import { io } from "next/cache";
import {
  emptyShenlunOverviewSnapshot,
  getCourseLearningSnapshot,
  getShenlunOverviewSnapshot,
} from "@kg/db";
import {
  SHENLUN_METHOD_COURSE_KEY,
  SHENLUN_METHOD_LESSONS,
} from "@kg/tutorial/shenlun-method";
import { Panel } from "@/components/panel";
import { EmptyState } from "@/components/states";
import { ShenlunHomeView } from "@/components/shenlun/shenlun-home-view";
import { withLearningReader } from "@/lib/learning-db";
import { SHENLUN_BANK_BUILD_COMMAND } from "@/lib/shenlun-bank-command";
import {
  isActiveBlueprintGuokao,
  resolveDefaultShenlunProvince,
} from "@/lib/shenlun-province-pref";
import { loadShenlunManifest } from "@/lib/shenlun2-projection";
import { buildShenlunExpectedItemCounts } from "@/lib/shenlun2-types";

export const metadata: Metadata = {
  title: "申论工坊",
  description: "江苏 A / 浙江 A / 广东申论真题精练、整卷模考、统一错因诊断与二稿精修。",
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

  const { overview, methodReadCount } = withLearningReader(
    (db) => {
      const ov = getShenlunOverviewSnapshot(db, { expectedItemCounts });
      const methodSnap = getCourseLearningSnapshot(db, SHENLUN_METHOD_COURSE_KEY);
      const readCount = Object.values(methodSnap.lessons).filter(
        (l) => l.status !== "unstarted",
      ).length;
      return { overview: ov, methodReadCount: readCount };
    },
    {
      overview: emptyShenlunOverviewSnapshot(),
      methodReadCount: 0,
    },
  );

  const defaultProvince = resolveDefaultShenlunProvince(
    undefined,
    overview.prefs.province,
  );
  const isGuokaoBlueprint = isActiveBlueprintGuokao();

  return (
    <ShenlunHomeView
      manifest={manifest}
      overview={overview}
      methodReadCount={methodReadCount}
      methodTotalCount={SHENLUN_METHOD_LESSONS.length}
      defaultProvince={defaultProvince}
      isGuokaoBlueprint={isGuokaoBlueprint}
    />
  );
}
