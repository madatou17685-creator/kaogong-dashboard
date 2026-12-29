import type { ShenlunQuestionWorkspaceData } from "@kg/db";
import type { SavedEssayOutlineDraft } from "@/components/shenlun/essay-outline-trainer";
import { parseScaffold } from "@/components/shenlun/workspace/use-shenlun-workspace";
import type { ShenlunScaffoldData } from "@/lib/shenlun2-types";

export interface ExamPauseState {
  pauseCount: number;
  pausedTotalSec: number;
  pausedAt: number | null;
}

export function formatClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function formatPauseMinutes(sec: number): string {
  const safe = Math.max(0, Math.round(sec));
  if (safe === 0) return "0 分钟";
  if (safe < 60) {
    return `${Math.max(0.1, Math.round((safe / 60) * 10) / 10)} 分钟（${safe} 秒）`;
  }
  const mins = Math.round((safe / 60) * 10) / 10;
  return `${String(mins).replace(/\.0$/, "")} 分钟`;
}

export function hydrateInitialScaffold(
  draftScaffoldJson: string | null,
  initialData: ShenlunQuestionWorkspaceData,
  importedOutline?: SavedEssayOutlineDraft | null,
): ShenlunScaffoldData {
  const base = parseScaffold(draftScaffoldJson);
  if (
    importedOutline &&
    (!base.essayOutline ||
      (!base.essayOutline.title.trim() && !base.essayOutline.thesis.trim()))
  ) {
    base.essayOutline = {
      themeType: importedOutline.pickedTheme || "",
      title: importedOutline.title,
      thesis: importedOutline.thesis,
      points: [
        importedOutline.pts[0] ?? "",
        importedOutline.pts[1] ?? "",
        importedOutline.pts[2] ?? "",
      ],
      materialBasis: "",
    };
  }
  if (!base.audit && initialData.smallWork?.auditJson) {
    try {
      const parsed = JSON.parse(initialData.smallWork.auditJson) as {
        general?: {
          verb?: string;
          object?: string;
          scope?: string;
          form?: string;
        };
      };
      if (parsed.general) {
        base.audit = {
          scope: parsed.general.scope ?? "",
          object: parsed.general.object ?? "",
          questionType: parsed.general.verb ?? "",
          form: parsed.general.form ?? "",
        };
      }
    } catch {
      // ignore invalid studio json
    }
  }
  if (
    (!base.smallGroups || base.smallGroups.length === 0) &&
    initialData.smallWork?.bucketsJson
  ) {
    try {
      const parsed = JSON.parse(initialData.smallWork.bucketsJson) as {
        groups?: ShenlunScaffoldData["smallGroups"];
      };
      if (Array.isArray(parsed.groups) && parsed.groups.length > 0) {
        base.smallGroups = parsed.groups;
      }
    } catch {
      // ignore
    }
  }
  if (!base.essayOutline && initialData.essayWork?.slotsJson) {
    try {
      const parsed = JSON.parse(initialData.essayWork.slotsJson) as {
        title?: string;
        thesis?: string;
        point1?: string;
        point2?: string;
        point3?: string;
        point4?: string;
        pointCount?: number;
      };
      const pts: string[] = [
        parsed.point1 ?? "",
        parsed.point2 ?? "",
        parsed.point3 ?? "",
      ];
      if (parsed.pointCount === 4 || parsed.point4) {
        pts.push(parsed.point4 ?? "");
      }
      if (parsed.title || parsed.thesis || pts.some(Boolean)) {
        base.essayOutline = {
          themeType: "",
          title: parsed.title ?? "",
          thesis: parsed.thesis ?? "",
          points:
            pts.length >= 4
              ? [pts[0] ?? "", pts[1] ?? "", pts[2] ?? "", pts[3] ?? ""]
              : [pts[0] ?? "", pts[1] ?? "", pts[2] ?? ""],
          materialBasis: "",
        };
      }
    } catch {
      // ignore
    }
  }
  return base;
}
