import { existsSync } from "node:fs";
import { openLearningReadonly } from "@kg/db";
import { DbUnavailableError, resolveDbPath, withReader } from "@/lib/db";
import { resolveLearningDbPath } from "@/lib/learning-db";
import { countSessions } from "@/lib/queries/meta";

type ComponentHealth = "ok" | "unconfigured" | "error";

export function evaluateHealthStatus(): {
  status: number;
  body: {
    ok: boolean;
    db: "ok" | "unconfigured" | "error";
    learningDb: ComponentHealth;
    fenbiDb: ComponentHealth;
    rows: { sessions: number | null };
  };
} {
  const learningDb = checkLearningDbHealth();
  let fenbiDb: ComponentHealth = "unconfigured";
  let sessions: number | null = null;

  let fenbiPath: string | null = null;
  try {
    fenbiPath = resolveDbPath();
  } catch {
    fenbiPath = null;
  }

  if (fenbiPath && existsSync(fenbiPath)) {
    try {
      sessions = withReader(countSessions);
      fenbiDb = "ok";
    } catch (error) {
      fenbiDb = "error";
      if (process.env.NODE_ENV !== "production") {
        console.error(
          error instanceof DbUnavailableError
            ? `health: ${error.message}`
            : `health: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
  }

  const healthy = learningDb === "ok" && fenbiDb !== "error";
  const dbStatus =
    fenbiDb === "ok"
      ? "ok"
      : fenbiDb === "unconfigured"
        ? "unconfigured"
        : "error";

  return {
    status: healthy ? 200 : 503,
    body: {
      ok: healthy,
      db: dbStatus,
      learningDb,
      fenbiDb,
      rows: { sessions },
    },
  };
}

function checkLearningDbHealth(): ComponentHealth {
  const file = resolveLearningDbPath();
  if (!existsSync(file)) {
    return "ok";
  }
  try {
    const db = openLearningReadonly(file);
    if (!db) return "ok";
    try {
      db.prepare("SELECT 1 AS ok").get();
      return "ok";
    } finally {
      db.close();
    }
  } catch {
    return "error";
  }
}

export async function GET() {
  const { io } = await import("next/cache");
  if (typeof io === "function") {
    await io();
  }

  const result = evaluateHealthStatus();
  return Response.json(result.body, {
    status: result.status,
    headers: { "cache-control": "no-store" },
  });
}
