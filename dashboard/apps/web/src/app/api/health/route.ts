import { io } from "next/cache";
import { DbUnavailableError, withReader } from "@/lib/db";
import { countSessions } from "@/lib/queries/meta";

export async function GET() {
  await io();

  try {
    const sessions = withReader(countSessions);
    return Response.json(
      { ok: true, db: "ok", rows: { sessions } },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (error) {
    if (process.env.NODE_ENV !== "production") {
      console.error(
        error instanceof DbUnavailableError
          ? `health: ${error.message}`
          : `health: ${error instanceof Error ? error.message : String(error)}`,
      );
    }

    return Response.json(
      { ok: false, db: "error", rows: { sessions: null } },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
}
