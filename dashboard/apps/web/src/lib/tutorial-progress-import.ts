/**
 * 教程进度 JSON 导入（M34.4；M61.3 扩 drills）
 *
 * 纯函数层：解析信封、生成 preview、合并。不碰 localStorage / DOM。
 *
 * 安全约定（任务书 §4.5）：
 *   - 只处理 tutorials 与 drills；shenlun 字段保留但不应用；
 *   - 坏 JSON / 坏信封 / tutorials 或 drills 条目不是对象 → 直接失败，调用方不得写盘；
 *   - 未知 tutorialKey / 未知 drill key 忽略并列出；
 *   - 只 merge，不 replace；合并前由 UI 先下载备份。
 *
 * attempts 合并：
 *   - 按 at 去重合并 → 按 at 升序 → 保留第 1 条 + 最近 19 条 → 重编号 1..n；
 *   - 任一侧首答已被截断（firstAttemptUntraceable / attempts[0].attempt > 1）
 *     就保留标记，buildTutorialStats 不会把重编号后的“窗口最早一条”当首答。
 *
 * drills 合并（M61.3，envelope schemaVersion 2）：
 *   - 仅处理 DRILL_TUTORIAL_KEYS（tuxing / shuliang）；v1 旧文件无 drills → 空处理；
 *   - attempts 按 (itemId, kind, at) 去重并集 → 按 at 升序 → 保尾 500；
 *   - runs 按 id 去重并集 → 按 at 升序 → 保尾 50。
 */
import {
  emptyDrillProgress,
  mergeDrillProgress,
  parseDrillProgress,
  DRILL_TUTORIAL_KEYS,
  type DrillProgress,
} from "./tutorial-drill.ts";
import {
  emptyProgress,
  parseProgress,
  trimTutorialAttempts,
  type TutorialAttempt,
  type TutorialProgress,
} from "./tutorial-learning.ts";

export interface TutorialImportEnvelope {
  schemaVersion: 1 | 2;
  exportedAt: string | null;
  tutorials: Record<string, unknown>;
  /** envelope v2 才有；v1 旧文件缺省按空处理 */
  drills?: Record<string, unknown>;
}

export type ParseImportEnvelopeResult =
  | { ok: true; envelope: TutorialImportEnvelope }
  | { ok: false; error: string };

export interface TutorialImportPreview {
  tutorialKey: string;
  tutorialTitle: string;
  localPages: number;
  importedPages: number;
  localAnswers: number;
  importedAnswers: number;
  /** attempts 总条数（不是 block 数） */
  localAttempts: number;
  importedAttempts: number;
  localNotes: number;
  importedNotes: number;
  /** 导入时间戳更新的记录数 */
  importedNewer: number;
  /** 本地时间戳更新或相同（相同取本地）的记录数 */
  localNewer: number;
  localOnly: number;
  importedOnly: number;
}

export interface TutorialImportPlan {
  previews: TutorialImportPreview[];
  unknownKeys: string[];
  /** 训练场（drills）预览；v1 文件或无 drills 时为空 */
  drillPreviews: TutorialDrillImportPreview[];
  unknownDrillKeys: string[];
  /** 只含已知教程；确认后才写回 localStorage */
  merged: Record<string, TutorialProgress>;
  /** 只含 DRILL_TUTORIAL_KEYS；确认后写回 kg:tutorial-drill:v1:{key} */
  mergedDrills: Record<string, DrillProgress>;
}

export interface TutorialDrillImportPreview {
  tutorialKey: string;
  tutorialTitle: string;
  localAttempts: number;
  importedAttempts: number;
  localRuns: number;
  importedRuns: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 信封必须显式 schemaVersion 1 或 2；unknown / 缺字段直接失败 */
export function parseTutorialProgressEnvelope(
  raw: string,
): ParseImportEnvelopeResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: "文件不是合法 JSON" };
  }
  if (!isRecord(parsed)) {
    return { ok: false, error: "导入信封不是对象" };
  }
  if (parsed.schemaVersion !== 1 && parsed.schemaVersion !== 2) {
    return { ok: false, error: "导入信封 schemaVersion 不是 1/2" };
  }
  if (!isRecord(parsed.tutorials)) {
    return { ok: false, error: "导入信封缺少 tutorials 对象" };
  }
  for (const [key, value] of Object.entries(parsed.tutorials)) {
    if (!isRecord(value)) {
      return { ok: false, error: `tutorials.${key} 不是对象` };
    }
  }
  const drills =
    parsed.schemaVersion === 2 && isRecord(parsed.drills) ? parsed.drills : {};
  for (const [key, value] of Object.entries(drills)) {
    if (!isRecord(value)) {
      return { ok: false, error: `drills.${key} 不是对象` };
    }
  }
  return {
    ok: true,
    envelope: {
      schemaVersion: parsed.schemaVersion,
      exportedAt:
        typeof parsed.exportedAt === "string" ? parsed.exportedAt : null,
      tutorials: parsed.tutorials,
      ...(parsed.schemaVersion === 2 ? { drills } : {}),
    },
  };
}

function mergeTimestamped<T>(
  local: Record<string, T>,
  imported: Record<string, T>,
  stamp: (value: T) => number,
): Record<string, T> {
  const merged: Record<string, T> = { ...local };
  for (const [id, value] of Object.entries(imported)) {
    const existing = merged[id];
    // 相同时间戳取本地
    if (existing === undefined || stamp(value) > stamp(existing)) {
      merged[id] = value;
    }
  }
  return merged;
}

function unionIds(local: readonly string[], imported: readonly string[]): string[] {
  const seen = new Set(local);
  const next = [...local];
  for (const id of imported) {
    if (seen.has(id)) continue;
    seen.add(id);
    next.push(id);
  }
  return next;
}

function lastAttemptAt(attempts: TutorialAttempt[] | undefined): number {
  if (!attempts || attempts.length === 0) return 0;
  return attempts[attempts.length - 1]?.at ?? 0;
}

function mergeAttempts(
  local: readonly TutorialAttempt[],
  imported: readonly TutorialAttempt[],
): TutorialAttempt[] {
  // 按 at 去重；同一时间戳保留本地（先遍历 local）。
  const byAt = new Map<number, TutorialAttempt>();
  for (const attempt of [...local, ...imported]) {
    if (!byAt.has(attempt.at)) byAt.set(attempt.at, attempt);
  }
  const sorted = [...byAt.values()].sort(
    (left, right) => left.at - right.at || left.attempt - right.attempt,
  );
  return trimTutorialAttempts(sorted).map((attempt, index) => ({
    ...attempt,
    attempt: index + 1,
  }));
}

function mergeAttemptMaps(
  local: TutorialProgress["attempts"],
  imported: TutorialProgress["attempts"],
): TutorialProgress["attempts"] {
  const ids = new Set([...Object.keys(local), ...Object.keys(imported)]);
  const merged: TutorialProgress["attempts"] = {};
  for (const id of ids) {
    const attempts = mergeAttempts(local[id] ?? [], imported[id] ?? []);
    if (attempts.length > 0) merged[id] = attempts;
  }
  return merged;
}

function mergeUntraceableMarks(
  local: TutorialProgress,
  imported: TutorialProgress,
  attempts: TutorialProgress["attempts"],
): Record<string, true> {
  const marks: Record<string, true> = {};
  for (const source of [local.firstAttemptUntraceable, imported.firstAttemptUntraceable]) {
    if (!source) continue;
    for (const [blockId, flag] of Object.entries(source)) {
      if (flag === true) marks[blockId] = true;
    }
  }
  // 合并前 attempt 序号 > 1 说明首答在某一侧已丢失；重编号后仍需保留标记。
  for (const blockId of Object.keys(attempts)) {
    if ((local.attempts[blockId]?.[0]?.attempt ?? 1) > 1) {
      marks[blockId] = true;
    }
    if ((imported.attempts[blockId]?.[0]?.attempt ?? 1) > 1) {
      marks[blockId] = true;
    }
  }
  return marks;
}

/** 合并单个教程；时间戳较新者胜，相同取本地；集合字段并集 */
export function mergeTutorialProgress(
  local: TutorialProgress,
  imported: TutorialProgress,
): TutorialProgress {
  const attempts = mergeAttemptMaps(local.attempts, imported.attempts);
  const takeImportedLastPage =
    (imported.lastVisitedAt ?? Number.NEGATIVE_INFINITY) >
    (local.lastVisitedAt ?? Number.NEGATIVE_INFINITY);

  const merged: TutorialProgress = {
    schemaVersion: 3,
    lastPageId: takeImportedLastPage
      ? imported.lastPageId
      : local.lastPageId,
    lastVisitedAt: takeImportedLastPage
      ? imported.lastVisitedAt
      : local.lastVisitedAt,
    pages: mergeTimestamped(local.pages, imported.pages, (page) => page.readAt),
    answers: mergeTimestamped(local.answers, imported.answers, (answer) => answer.at),
    attempts,
    drafts: mergeTimestamped(local.drafts, imported.drafts, (draft) => draft.updatedAt),
    bookmarks: unionIds(local.bookmarks, imported.bookmarks),
    favorites: unionIds(local.favorites, imported.favorites),
    notes: mergeTimestamped(local.notes, imported.notes, (note) => note.updatedAt),
    annotations: mergeTimestamped(
      local.annotations,
      imported.annotations,
      (annotation) => annotation.updatedAt ?? 0,
    ),
    errorTags: mergeTimestamped(
      local.errorTags,
      imported.errorTags,
      (entry) => entry.updatedAt,
    ),
    firstAttemptUntraceable: mergeUntraceableMarks(local, imported, attempts),
  };

  // 统一走 parseProgress：坏字段逐项回退，不把未校验对象写盘。
  return parseProgress(JSON.stringify(merged));
}

interface DiffCounts {
  importedNewer: number;
  localNewer: number;
  localOnly: number;
  importedOnly: number;
}

function countDiffs<T>(
  local: Record<string, T>,
  imported: Record<string, T>,
  stamp: (value: T) => number,
): DiffCounts {
  const counts: DiffCounts = {
    importedNewer: 0,
    localNewer: 0,
    localOnly: 0,
    importedOnly: 0,
  };
  for (const [id, importedValue] of Object.entries(imported)) {
    const localValue = local[id];
    if (localValue === undefined) {
      counts.importedOnly += 1;
      continue;
    }
    if (stamp(importedValue) > stamp(localValue)) counts.importedNewer += 1;
    else counts.localNewer += 1;
  }
  for (const id of Object.keys(local)) {
    if (imported[id] === undefined) counts.localOnly += 1;
  }
  return counts;
}

function sumDiffs(target: DiffCounts, source: DiffCounts): void {
  target.importedNewer += source.importedNewer;
  target.localNewer += source.localNewer;
  target.localOnly += source.localOnly;
  target.importedOnly += source.importedOnly;
}

function countAttemptEntries(map: TutorialProgress["attempts"]): number {
  return Object.values(map).reduce((sum, list) => sum + list.length, 0);
}

/**
 * 生成 preview + 合并结果；不写任何存储。
 * 未知 key 不进入 merged，只在 unknownKeys 中列出。
 * drills（v2）：只处理 DRILL_TUTORIAL_KEYS，未知 drill key 列入 unknownDrillKeys。
 */
export function buildTutorialImportPlan({
  currentByKey,
  currentDrillByKey = {},
  envelope,
  tutorials,
}: {
  currentByKey: Record<string, TutorialProgress>;
  currentDrillByKey?: Record<string, DrillProgress>;
  envelope: TutorialImportEnvelope;
  tutorials: readonly { key: string; title: string }[];
}): TutorialImportPlan {
  const known = new Map(tutorials.map((tutorial) => [tutorial.key, tutorial]));
  const unknownKeys = Object.keys(envelope.tutorials).filter(
    (key) => !known.has(key),
  );
  const previews: TutorialImportPreview[] = [];
  const merged: Record<string, TutorialProgress> = {};

  for (const tutorial of tutorials) {
    const raw = envelope.tutorials[tutorial.key];
    if (raw === undefined) continue;
    if (!isRecord(raw)) continue; // 信封校验已拦截；这里防御性跳过
    const imported = parseProgress(JSON.stringify(raw));
    const local = currentByKey[tutorial.key] ?? emptyProgress();

    const diffs: DiffCounts = {
      importedNewer: 0,
      localNewer: 0,
      localOnly: 0,
      importedOnly: 0,
    };
    sumDiffs(
      diffs,
      countDiffs(local.pages, imported.pages, (page) => page.readAt),
    );
    sumDiffs(
      diffs,
      countDiffs(local.answers, imported.answers, (answer) => answer.at),
    );
    sumDiffs(
      diffs,
      countDiffs(local.attempts, imported.attempts, lastAttemptAt),
    );
    sumDiffs(
      diffs,
      countDiffs(local.drafts, imported.drafts, (draft) => draft.updatedAt),
    );
    sumDiffs(
      diffs,
      countDiffs(local.notes, imported.notes, (note) => note.updatedAt),
    );
    sumDiffs(
      diffs,
      countDiffs(
        local.annotations,
        imported.annotations,
        (annotation) => annotation.updatedAt ?? 0,
      ),
    );
    sumDiffs(
      diffs,
      countDiffs(
        local.errorTags,
        imported.errorTags,
        (entry) => entry.updatedAt,
      ),
    );

    previews.push({
      tutorialKey: tutorial.key,
      tutorialTitle: tutorial.title,
      localPages: Object.keys(local.pages).length,
      importedPages: Object.keys(imported.pages).length,
      localAnswers: Object.keys(local.answers).length,
      importedAnswers: Object.keys(imported.answers).length,
      localAttempts: countAttemptEntries(local.attempts),
      importedAttempts: countAttemptEntries(imported.attempts),
      localNotes: Object.keys(local.notes).length,
      importedNotes: Object.keys(imported.notes).length,
      ...diffs,
    });
    merged[tutorial.key] = mergeTutorialProgress(local, imported);
  }

  const drills = envelope.drills ?? {};
  const drillKnown = new Set<string>(DRILL_TUTORIAL_KEYS);
  const unknownDrillKeys = Object.keys(drills).filter(
    (key) => !drillKnown.has(key),
  );
  const drillPreviews: TutorialDrillImportPreview[] = [];
  const mergedDrills: Record<string, DrillProgress> = {};
  for (const key of DRILL_TUTORIAL_KEYS) {
    const raw = drills[key];
    if (raw === undefined) continue;
    if (!isRecord(raw)) continue; // 信封校验已拦截；这里防御性跳过
    const imported = parseDrillProgress(JSON.stringify(raw));
    const local = currentDrillByKey[key] ?? emptyDrillProgress();
    drillPreviews.push({
      tutorialKey: key,
      tutorialTitle: known.get(key)?.title ?? key,
      localAttempts: local.attempts.length,
      importedAttempts: imported.attempts.length,
      localRuns: local.runs.length,
      importedRuns: imported.runs.length,
    });
    mergedDrills[key] = mergeDrillProgress(local, imported);
  }

  return { previews, unknownKeys, drillPreviews, unknownDrillKeys, merged, mergedDrills };
}
