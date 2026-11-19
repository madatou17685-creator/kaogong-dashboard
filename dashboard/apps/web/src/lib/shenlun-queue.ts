import type { ShenlunBankProvince } from "@kg/tutorial";
import { isShenlunProvince } from "./shenlun-province.ts";

export const SHENLUN_QUEUE_KEY = "kg:shenlun-queue:v1";
export const SHENLUN_QUEUE_SCHEMA_VERSION = 1;
export const SHENLUN_QUEUE_MAX_ITEMS = 20;

export interface ShenlunQueueV1 {
  schemaVersion: 1;
  province: ShenlunBankProvince;
  /** questionKey[]，如 jiangsu-a-2025/q1；跨卷、跨题型。 */
  items: string[];
  createdAt: number;
  label: string | null;
}

export function emptyShenlunQueue(): ShenlunQueueV1 | null {
  return null;
}

function normalizeItems(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const items: string[] = [];
  for (const raw of value) {
    if (typeof raw !== "string") continue;
    const key = raw.trim();
    if (!key.includes("/") || key.length > 120) continue;
    if (seen.has(key)) continue;
    seen.add(key);
    items.push(key);
    if (items.length >= SHENLUN_QUEUE_MAX_ITEMS) break;
  }
  return items;
}

export function parseShenlunQueue(raw: string | null): ShenlunQueueV1 | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as {
      schemaVersion?: unknown;
      province?: unknown;
      items?: unknown;
      createdAt?: unknown;
      label?: unknown;
    };
    if (value.schemaVersion !== SHENLUN_QUEUE_SCHEMA_VERSION) return null;
    if (!isShenlunProvince(value.province)) return null;
    const items = normalizeItems(value.items);
    if (items.length === 0) return null;
    const createdAt =
      typeof value.createdAt === "number" && Number.isFinite(value.createdAt)
        ? value.createdAt
        : 0;
    const label =
      typeof value.label === "string" && value.label.trim().length > 0
        ? value.label.trim().slice(0, 80)
        : null;
    return {
      schemaVersion: SHENLUN_QUEUE_SCHEMA_VERSION,
      province: value.province,
      items,
      createdAt,
      label,
    };
  } catch {
    return null;
  }
}

export function createShenlunQueue({
  items,
  province,
  now = Date.now(),
  label = null,
}: {
  items: readonly string[];
  province: ShenlunBankProvince;
  now?: number;
  label?: string | null;
}): ShenlunQueueV1 | null {
  const normalized = normalizeItems(items);
  if (normalized.length === 0) return null;
  return {
    schemaVersion: SHENLUN_QUEUE_SCHEMA_VERSION,
    province,
    items: normalized,
    createdAt: Number.isFinite(now) && now > 0 ? now : Date.now(),
    label:
      typeof label === "string" && label.trim().length > 0
        ? label.trim().slice(0, 80)
        : null,
  };
}

export function queueIndexOf(
  queue: ShenlunQueueV1 | null,
  questionKey: string,
): number {
  if (!queue) return -1;
  return queue.items.indexOf(questionKey);
}

export function queueNextKey(
  queue: ShenlunQueueV1 | null,
  questionKey: string,
): string | null {
  const index = queueIndexOf(queue, questionKey);
  if (!queue || index < 0) return null;
  return queue.items[index + 1] ?? null;
}

export function queuePreviousKey(
  queue: ShenlunQueueV1 | null,
  questionKey: string,
): string | null {
  const index = queueIndexOf(queue, questionKey);
  if (!queue || index < 0) return null;
  return queue.items[index - 1] ?? null;
}
