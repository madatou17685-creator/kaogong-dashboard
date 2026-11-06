/**
 * 大作文提纲本机存储（M26）
 *
 * 口径：
 *  - 提纲与正式作答分开：不改 kg:shenlun:v1，不进 attempt，不计字数；
 *  - 同一份提纲在 /shenlun/essay 与 /shenlun/q 的作文题之间共享；
 *  - 只做结构自检，不评分、不定档；
 *  - 坏数据一律回退为空，不阻塞作答。
 */

export const SHENLUN_ESSAY_OUTLINE_STORAGE_KEY =
  "kg:shenlun-essay-outline:v1";
export const SHENLUN_ESSAY_OUTLINE_SCHEMA_VERSION = 1;

export interface ShenlunEssayOutline {
  /** 单主题 / 单主题多维度 / 双主题 AB / 双主题 ABC / 多主题；空串表示未判 */
  themeType: string;
  title: string;
  thesis: string;
  points: [string, string, string];
  updatedAt: number;
}

export interface ShenlunEssayOutlineStore {
  schemaVersion: typeof SHENLUN_ESSAY_OUTLINE_SCHEMA_VERSION;
  outlines: Record<string, ShenlunEssayOutline>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function parsePoints(value: unknown): [string, string, string] {
  if (!Array.isArray(value)) return ["", "", ""];
  return [
    asString(value[0]),
    asString(value[1]),
    asString(value[2]),
  ];
}

export function createEmptyShenlunEssayOutlineStore(): ShenlunEssayOutlineStore {
  return {
    schemaVersion: SHENLUN_ESSAY_OUTLINE_SCHEMA_VERSION,
    outlines: {},
  };
}

export function parseShenlunEssayOutlineStore(
  raw: string | null,
): ShenlunEssayOutlineStore {
  if (!raw) return createEmptyShenlunEssayOutlineStore();
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return createEmptyShenlunEssayOutlineStore();
  }
  if (!isRecord(parsed)) return createEmptyShenlunEssayOutlineStore();
  if (parsed.schemaVersion !== SHENLUN_ESSAY_OUTLINE_SCHEMA_VERSION) {
    return createEmptyShenlunEssayOutlineStore();
  }
  const rawOutlines = parsed.outlines;
  if (!isRecord(rawOutlines)) return createEmptyShenlunEssayOutlineStore();

  const outlines: Record<string, ShenlunEssayOutline> = {};
  for (const [key, value] of Object.entries(rawOutlines)) {
    if (!key || !isRecord(value)) continue;
    outlines[key] = {
      themeType: asString(value.themeType),
      title: asString(value.title),
      thesis: asString(value.thesis),
      points: parsePoints(value.points),
      updatedAt:
        typeof value.updatedAt === "number" && Number.isFinite(value.updatedAt)
          ? value.updatedAt
          : 0,
    };
  }
  return {
    schemaVersion: SHENLUN_ESSAY_OUTLINE_SCHEMA_VERSION,
    outlines,
  };
}

export function serializeShenlunEssayOutlineStore(
  store: ShenlunEssayOutlineStore,
): string {
  return JSON.stringify(store);
}

export function readShenlunEssayOutline(
  store: ShenlunEssayOutlineStore,
  questionKey: string,
): ShenlunEssayOutline | null {
  return store.outlines[questionKey] ?? null;
}

export function updateShenlunEssayOutline(
  store: ShenlunEssayOutlineStore,
  questionKey: string,
  patch: Partial<Omit<ShenlunEssayOutline, "updatedAt">>,
  now = Date.now(),
): ShenlunEssayOutlineStore {
  const current = store.outlines[questionKey];
  const next: ShenlunEssayOutline = {
    themeType: patch.themeType ?? current?.themeType ?? "",
    title: patch.title ?? current?.title ?? "",
    thesis: patch.thesis ?? current?.thesis ?? "",
    points: patch.points ?? current?.points ?? ["", "", ""],
    updatedAt: now,
  };
  return {
    ...store,
    outlines: {
      ...store.outlines,
      [questionKey]: next,
    },
  };
}

export function clearShenlunEssayOutline(
  store: ShenlunEssayOutlineStore,
  questionKey: string,
): ShenlunEssayOutlineStore {
  if (!(questionKey in store.outlines)) return store;
  const outlines = { ...store.outlines };
  delete outlines[questionKey];
  return { ...store, outlines };
}

export function isShenlunEssayOutlineFilled(
  outline: ShenlunEssayOutline | null,
): boolean {
  if (!outline) return false;
  return (
    outline.themeType.trim().length > 0 &&
    outline.title.trim().length > 0 &&
    outline.thesis.trim().length > 0 &&
    outline.points.every((point) => point.trim().length > 0)
  );
}

export function countFilledShenlunEssayOutlines(
  store: ShenlunEssayOutlineStore,
  questionKeys: readonly string[],
): number {
  return questionKeys.filter((key) =>
    isShenlunEssayOutlineFilled(readShenlunEssayOutline(store, key)),
  ).length;
}
