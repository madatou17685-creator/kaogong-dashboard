"use client";

import { useEffect, useRef } from "react";

const LEGACY_SHENLUN_KEYS = [
  "kg:shenlun:v1",
  "kg:shenlun-paper:v1",
  "kg:shenlun-hub:v1:errors",
  "kg:shenlun-hub:v1:plan",
  "kg:shenlun-hub:v1:target",
  "kg:shenlun-annotation:v1",
  "kg:shenlun-essay-outline:v1",
  "kg:shenlun-template:v1",
  "kg:shenlun-essay-train:v1",
  "kg:shenlun-method-workbench:v1",
  "kg:shenlun-method-guide:v1",
  "kg:shenlun-queue:v1",
  "kg:shenlun-material-view:v1",
  "kg:shenlun-draft-handoff:v1",
  "kg:tutorial:v1:shenlun-fangfa",
] as const;

/**
 * 申论 2.0 静默一次性无损迁移器
 *
 * 将旧版 15 个 localStorage key 幂等迁入 data/learning.db；
 * 服务端通过 migration_log 去重，本组件不清空原 localStorage，零数据丢失风险。
 */
export function ShenlunLegacyMigrator({
  migratedKeys,
  onMigrated,
}: {
  migratedKeys: readonly string[];
  onMigrated?: () => void;
}) {
  const ranRef = useRef(false);

  useEffect(() => {
    if (ranRef.current) return;
    ranRef.current = true;

    const already = new Set(migratedKeys);
    const pending: Record<string, string> = {};
    try {
      for (const key of LEGACY_SHENLUN_KEYS) {
        if (already.has(key)) continue;
        const raw = window.localStorage.getItem(key);
        if (raw && raw.length > 0) {
          pending[key] = raw;
        }
      }
    } catch {
      return;
    }

    if (Object.keys(pending).length === 0) return;

    void fetch("/api/shenlun", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "migrateLegacy", stores: pending }),
    })
      .then((res) => {
        if (res.ok) onMigrated?.();
      })
      .catch(() => {
        // 下次进入自动重试
      });
  }, [migratedKeys, onMigrated]);

  return null;
}
