"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { readStoredProgress } from "@/components/tutorial/use-tutorial-progress";
import { readStoredShenlunProgress } from "@/components/tutorial/use-shenlun-progress";
import { readStoredDrillProgress } from "@/components/tutorial/drill-storage";
import { DRILL_TUTORIAL_KEYS } from "@/lib/tutorial-drill";
import { buildTutorialProgressExport } from "@/lib/tutorial-progress-export";

/** 教程列表页：导出进度 JSON（T9.8 / T10.1 支持多教程，M18 纳入申论作答，M61.3 纳入训练场记录） */
export function ExportProgressButton({
  tutorialKeys = ["ziliaofenxi"],
}: {
  tutorialKeys?: string[];
}) {
  const [done, setDone] = useState(false);

  const exportJson = () => {
    const includesShenlun = tutorialKeys.includes("shenlun");
    const tutorials = Object.fromEntries(
      tutorialKeys
        .filter((key) => key !== "shenlun")
        .map((key) => [key, readStoredProgress(key)]),
    );
    const drills = Object.fromEntries(
      DRILL_TUTORIAL_KEYS.filter((key) => tutorialKeys.includes(key)).map(
        (key) => [key, readStoredDrillProgress(key)],
      ),
    );
    const shenlun = includesShenlun
      ? readStoredShenlunProgress()
      : null;
    const payload = buildTutorialProgressExport({
      tutorials,
      drills,
      shenlun: shenlun
        ? {
            storageKey: "kg:shenlun:v1",
            progress: shenlun.progress,
            error: shenlun.error,
          }
        : null,
      exportedAt: new Date().toISOString(),
    });
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "tutorial-progress.json";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setDone(true);
    setTimeout(() => setDone(false), 2500);
  };

  return (
    <button
      type="button"
      onClick={exportJson}
      className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-muted hover:bg-surface-2 hover:text-ink"
    >
      <Download className="size-3" aria-hidden />
      {done ? "已导出" : "导出进度 JSON"}
    </button>
  );
}
