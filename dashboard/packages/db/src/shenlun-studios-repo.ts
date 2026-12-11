import type { DatabaseSync } from "node:sqlite";
import { withTransaction } from "./db.ts";
import { makeId } from "./shenlun-common.ts";
import { listShenlunAnnotations } from "./shenlun-queries.ts";
import {
  MICRO_SKILL_SET,
  hasShenlunEssayTables,
  hasShenlunSmallWorkTables,
  mapEssayAssetRow,
  mapEssayWorkRow,
  mapMicroDrillRow,
  mapSmallWorkRow,
  type ShenlunEssayAssetKind,
  type ShenlunEssayAssetRecord,
  type ShenlunEssayStudioSnapshot,
  type ShenlunEssayWorkRecord,
  type ShenlunMicroDrillRecord,
  type ShenlunMicroDrillSkillKind,
  type ShenlunSmallStudioSnapshot,
  type ShenlunSmallWorkRecord,
} from "./shenlun-types.ts";

export function listAllShenlunEssayAssets(
  db: DatabaseSync,
): ShenlunEssayAssetRecord[] {
  if (!hasShenlunEssayTables(db)) return [];
  const assetRows = db
    .prepare(`SELECT * FROM shenlun_essay_assets ORDER BY updated_at DESC`)
    .all() as Record<string, unknown>[];
  return assetRows.map(mapEssayAssetRow);
}

export function getShenlunEssayStudioSnapshot(
  db: DatabaseSync,
): ShenlunEssayStudioSnapshot {
  const starredAnnotations = listShenlunAnnotations(db, { starredOnly: true });
  if (!hasShenlunEssayTables(db)) {
    return {
      workByQuestion: {},
      assets: [],
      starredAnnotations,
    };
  }

  const workRows = db
    .prepare(`SELECT * FROM shenlun_essay_work ORDER BY updated_at DESC`)
    .all() as Record<string, unknown>[];
  const workByQuestion: Record<string, ShenlunEssayWorkRecord> = {};
  for (const row of workRows) {
    const rec = mapEssayWorkRow(row);
    workByQuestion[rec.questionKey] = rec;
  }

  const assetRows = db
    .prepare(`SELECT * FROM shenlun_essay_assets ORDER BY updated_at DESC`)
    .all() as Record<string, unknown>[];
  const assets = assetRows.map(mapEssayAssetRow);

  return {
    workByQuestion,
    assets,
    starredAnnotations,
  };
}

export function saveShenlunEssayWork(
  db: DatabaseSync,
  input: {
    questionKey: string;
    drillJson?: string | null;
    templateId?: string | null;
    genre?: string | null;
    slotsJson?: string | null;
    now?: number;
  },
): ShenlunEssayWorkRecord {
  const now = input.now ?? Date.now();
  return withTransaction(db, () => {
    const existing = db
      .prepare(`SELECT * FROM shenlun_essay_work WHERE question_key = ?`)
      .get(input.questionKey) as Record<string, unknown> | undefined;
    const prev = existing ? mapEssayWorkRow(existing) : null;

    const drillJson =
      input.drillJson !== undefined ? input.drillJson : (prev?.drillJson ?? null);
    const templateId =
      input.templateId !== undefined
        ? input.templateId
        : (prev?.templateId ?? null);
    const genre =
      input.genre !== undefined ? input.genre : (prev?.genre ?? null);
    const slotsJson =
      input.slotsJson !== undefined ? input.slotsJson : (prev?.slotsJson ?? null);

    db.prepare(
      `INSERT INTO shenlun_essay_work (
         question_key, drill_json, template_id, genre, slots_json, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(question_key) DO UPDATE SET
         drill_json = excluded.drill_json,
         template_id = excluded.template_id,
         genre = excluded.genre,
         slots_json = excluded.slots_json,
         updated_at = excluded.updated_at`,
    ).run(input.questionKey, drillJson, templateId, genre, slotsJson, now);

    const row = db
      .prepare(`SELECT * FROM shenlun_essay_work WHERE question_key = ?`)
      .get(input.questionKey) as Record<string, unknown>;
    return mapEssayWorkRow(row);
  });
}

export function upsertShenlunEssayAsset(
  db: DatabaseSync,
  input: {
    id?: string;
    kind: ShenlunEssayAssetKind;
    title: string;
    theme?: string | null;
    payloadJson: string;
    now?: number;
  },
): ShenlunEssayAssetRecord {
  const now = input.now ?? Date.now();
  const id =
    input.id && input.id.trim().length > 0
      ? input.id.trim()
      : makeId(input.kind === "saved_template" ? "sltpl" : "slmat");
  return withTransaction(db, () => {
    db.prepare(
      `INSERT INTO shenlun_essay_assets (
         id, kind, title, theme, payload_json, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         kind = excluded.kind,
         title = excluded.title,
         theme = excluded.theme,
         payload_json = excluded.payload_json,
         updated_at = excluded.updated_at`,
    ).run(
      id,
      input.kind,
      input.title.trim(),
      input.theme ?? null,
      input.payloadJson,
      now,
      now,
    );
    const row = db
      .prepare(`SELECT * FROM shenlun_essay_assets WHERE id = ?`)
      .get(id) as Record<string, unknown>;
    return mapEssayAssetRow(row);
  });
}

export function deleteShenlunEssayAsset(
  db: DatabaseSync,
  id: string,
): boolean {
  return withTransaction(db, () => {
    const res = db
      .prepare(`DELETE FROM shenlun_essay_assets WHERE id = ?`)
      .run(id);
    return Number(res.changes ?? 0) > 0;
  });
}

export function getShenlunSmallStudioSnapshot(
  db: DatabaseSync,
): ShenlunSmallStudioSnapshot {
  const starredAnnotations = listShenlunAnnotations(db, { starredOnly: true });
  if (!hasShenlunSmallWorkTables(db)) {
    return {
      workByQuestion: {},
      microDrills: [],
      starredAnnotations,
    };
  }

  const workRows = db
    .prepare(`SELECT * FROM shenlun_small_work ORDER BY updated_at DESC`)
    .all() as Record<string, unknown>[];
  const workByQuestion: Record<string, ShenlunSmallWorkRecord> = {};
  for (const row of workRows) {
    const rec = mapSmallWorkRow(row);
    workByQuestion[rec.questionKey] = rec;
  }

  const drillRows = db
    .prepare(
      `SELECT * FROM shenlun_micro_drills ORDER BY created_at DESC LIMIT 60`,
    )
    .all() as Record<string, unknown>[];
  const microDrills = drillRows.map(mapMicroDrillRow);

  return {
    workByQuestion,
    microDrills,
    starredAnnotations,
  };
}

export function saveShenlunSmallWork(
  db: DatabaseSync,
  input: {
    questionKey: string;
    auditJson?: string | null;
    findJson?: string | null;
    bucketsJson?: string | null;
    now?: number;
  },
): ShenlunSmallWorkRecord {
  const now = input.now ?? Date.now();
  return withTransaction(db, () => {
    const existing = db
      .prepare(`SELECT * FROM shenlun_small_work WHERE question_key = ?`)
      .get(input.questionKey) as Record<string, unknown> | undefined;
    const prev = existing ? mapSmallWorkRow(existing) : null;

    const auditJson =
      input.auditJson !== undefined ? input.auditJson : (prev?.auditJson ?? null);
    const findJson =
      input.findJson !== undefined ? input.findJson : (prev?.findJson ?? null);
    const bucketsJson =
      input.bucketsJson !== undefined
        ? input.bucketsJson
        : (prev?.bucketsJson ?? null);

    db.prepare(
      `INSERT INTO shenlun_small_work (
         question_key, audit_json, find_json, buckets_json, updated_at
       ) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(question_key) DO UPDATE SET
         audit_json = excluded.audit_json,
         find_json = excluded.find_json,
         buckets_json = excluded.buckets_json,
         updated_at = excluded.updated_at`,
    ).run(input.questionKey, auditJson, findJson, bucketsJson, now);

    const row = db
      .prepare(`SELECT * FROM shenlun_small_work WHERE question_key = ?`)
      .get(input.questionKey) as Record<string, unknown>;
    return mapSmallWorkRow(row);
  });
}

export function recordShenlunMicroDrill(
  db: DatabaseSync,
  input: {
    skillKind: ShenlunMicroDrillSkillKind;
    totalCount: number;
    correctCount: number;
    payloadJson?: string | null;
    now?: number;
  },
): ShenlunMicroDrillRecord {
  const now = input.now ?? Date.now();
  const id = makeId("slmd");
  if (!MICRO_SKILL_SET.has(input.skillKind)) {
    throw new Error(`无效的微练技能类型：${String(input.skillKind)}`);
  }
  const skillKind: ShenlunMicroDrillSkillKind = input.skillKind;
  return withTransaction(db, () => {
    db.prepare(
      `INSERT INTO shenlun_micro_drills (
         id, skill_kind, total_count, correct_count, payload_json, created_at
       ) VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      skillKind,
      Math.max(0, Math.round(input.totalCount)),
      Math.max(0, Math.round(input.correctCount)),
      input.payloadJson ?? null,
      now,
    );
    const row = db
      .prepare(`SELECT * FROM shenlun_micro_drills WHERE id = ?`)
      .get(id) as Record<string, unknown>;
    return mapMicroDrillRow(row);
  });
}
