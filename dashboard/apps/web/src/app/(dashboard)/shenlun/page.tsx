import type { Metadata } from "next";
import { io } from "next/cache";
import {
  emptyShenlunOverviewSnapshot,
  getCourseLearningSnapshot,
  getShenlunOverviewSnapshot,
  loadActiveBlueprint,
  resolveExamPresetByName,
} from "@kg/db";
import { withReader } from "@/lib/db";
import {
  SHENLUN_METHOD_COURSE_KEY,
  SHENLUN_METHOD_LESSONS,
} from "@kg/tutorial/shenlun-method";
import { Panel } from "@/components/panel";
import { EmptyState } from "@/components/states";
import { ShenlunHomeView } from "@/components/shenlun/shenlun-home-view";
import { withLearningReader } from "@/lib/learning-db";
import { SHENLUN_BANK_BUILD_COMMAND } from "@/lib/shenlun-bank-command";
import { loadShenlunManifest } from "@/lib/shenlun2-projection";
import type { ShenlunProvinceFilter } from "@/lib/shenlun2-types";

export const metadata: Metadata = {
  title: "申论精练台",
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

  const expectedItemCounts: Record<string, number> = {};
  for (const q of manifest.questions) {
    expectedItemCounts[q.questionKey] =
      q.questionType === "综合写作"
        ? Math.max(5, q.criterionIds.length)
        : q.pointIds.length;
  }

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

  let defaultProvince: ShenlunProvinceFilter = "all";
  try {
    const bp = withReader(loadActiveBlueprint);
    const preset = resolveExamPresetByName(bp.name);
    if (preset.id === "zhejiang-a") defaultProvince = "zhejiang-a";
    else if (preset.id === "jiangsu-a") defaultProvince = "jiangsu-a";
    else if (preset.id === "guangdong") defaultProvince = "guangdong";
  } catch {
    defaultProvince = "all";
  }

  return (
    <ShenlunHomeView
      manifest={manifest}
      overview={overview}
      methodReadCount={methodReadCount}
      methodTotalCount={SHENLUN_METHOD_LESSONS.length}
      defaultProvince={defaultProvince}
    />
  );
}
