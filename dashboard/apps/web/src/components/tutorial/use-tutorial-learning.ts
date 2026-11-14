"use client";

import { useEffect, useMemo, useState } from "react";
import { readStoredProgress } from "@/components/tutorial/use-tutorial-progress";
import {
  buildReviewCollection,
  buildTutorialStats,
  emptyProgress,
  selectContinueTarget,
  type ContinueTarget,
  type TutorialLearningCatalog,
  type TutorialLearningStats,
  type TutorialProgress,
  type TutorialReviewCollection,
} from "@/lib/tutorial-learning";

export interface TutorialLearningState {
  ready: boolean;
  progressByKey: Record<string, TutorialProgress>;
  statsByKey: Record<string, TutorialLearningStats>;
  continueTarget: ContinueTarget | null;
  review: TutorialReviewCollection;
}

/**
 * 多教程本地进度读取（M15.1 / M24.3）
 *
 * ready 之前不计算统计，页面显示 skeleton，避免闪出“已答 0 / 待复习 0”。
 * 只读 localStorage；不写 DB、不上传。
 * focus / 跨标签 storage 变化时自动重读；refreshKey 仅作兼容触发。
 */
export function useTutorialLearning(
  catalog: TutorialLearningCatalog,
  refreshKey = 0,
): TutorialLearningState {
  const [ready, setReady] = useState(false);
  const [progressByKey, setProgressByKey] = useState<
    Record<string, TutorialProgress>
  >({});
  const [localVersion, setLocalVersion] = useState(0);
  const keySignature = catalog.tutorials
    .map((tutorial) => tutorial.tutorialKey)
    .join("|");

  useEffect(() => {
    const bump = (): void => setLocalVersion((value) => value + 1);
    const onStorage = (event: StorageEvent): void => {
      if (event.key === null || event.key.startsWith("kg:")) bump();
    };
    window.addEventListener("focus", bump);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("focus", bump);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  useEffect(() => {
    const next: Record<string, TutorialProgress> = {};
    for (const tutorial of catalog.tutorials) {
      next[tutorial.tutorialKey] = readStoredProgress(tutorial.tutorialKey);
    }
    setProgressByKey(next);
    setReady(true);
  }, [catalog, keySignature, localVersion, refreshKey]);

  const statsByKey = useMemo(() => {
    const stats: Record<string, TutorialLearningStats> = {};
    if (!ready) return stats;
    for (const tutorial of catalog.tutorials) {
      stats[tutorial.tutorialKey] = buildTutorialStats(
        tutorial,
        progressByKey[tutorial.tutorialKey] ?? emptyProgress(),
      );
    }
    return stats;
  }, [catalog, progressByKey, ready]);

  const continueTarget = useMemo(() => {
    if (!ready) return null;
    return selectContinueTarget(catalog, progressByKey);
  }, [catalog, progressByKey, ready]);

  const review = useMemo(() => {
    if (!ready) {
      return {
        due: [],
        scheduled: [],
        pending: [],
        favorites: [],
        notes: [],
        bookmarks: [],
        orphan: [],
        totalDue: 0,
        totalScheduled: 0,
        totalPending: 0,
      };
    }
    return buildReviewCollection(catalog, progressByKey);
  }, [catalog, progressByKey, ready]);

  return { ready, progressByKey, statsByKey, continueTarget, review };
}
