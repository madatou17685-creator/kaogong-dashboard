"use client";

import { useEffect } from "react";

const LEGACY_PREFIXES = ["kg:tutorial:v1:", "kg:tutorial-drill:v1:"];
const SESSION_FLAG = "kg:learning:migrated:checked:v1";

function collectLegacyEntries(): Array<{ storageKey: string; rawJson: string }> {
  const entries: Array<{ storageKey: string; rawJson: string }> = [];
  for (let i = 0; i < window.localStorage.length; i += 1) {
    const key = window.localStorage.key(i);
    if (!key) continue;
    if (!LEGACY_PREFIXES.some((prefix) => key.startsWith(prefix))) continue;
    const rawJson = window.localStorage.getItem(key);
    if (typeof rawJson === "string" && rawJson.length > 0) {
      entries.push({ storageKey: key, rawJson });
    }
  }
  return entries;
}

/**
 * 在浏览器端静默扫描旧版 localStorage（kg:tutorial:v1:* 与 kg:tutorial-drill:v1:*），
 * 自动通过同源 /api/learning 无损导入 data/learning.db，并保留浏览器本地备份。
 */
export function LearningMigrator() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.sessionStorage.getItem(SESSION_FLAG) === "1") return;

    const entries = collectLegacyEntries();
    if (entries.length === 0) {
      window.sessionStorage.setItem(SESSION_FLAG, "1");
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/learning", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "migrate-legacy", entries }),
        });
        if (!cancelled && res.ok) {
          window.sessionStorage.setItem(SESSION_FLAG, "1");
        }
      } catch {
        // 离线或服务未就绪时静默跳过，下次打开再自动补同步
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  return null;
}
