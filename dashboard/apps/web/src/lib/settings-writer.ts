import "server-only";

import { spawn } from "node:child_process";
import path from "node:path";
import type { BlueprintEditError, ExamPresetId } from "@kg/db";
import { getDashboardRoot } from "@/lib/db";

export type SettingsWriterPayload =
  | {
      action: "updateBlueprint";
      modules: Array<{
        module: string;
        /** 原始表单值；writer 负责解析与校验 */
        questionCount: string | number | null;
        targetAccuracy: string | number | null;
      }>;
    }
  | {
      action: "updateExamDate";
      examDate: string | null;
    }
  | {
      action: "applyPreset";
      presetId: ExamPresetId;
    };

export type SettingsWriterResult =
  | { ok: true }
  | { ok: false; errors: BlueprintEditError[]; message: string };

const TIMEOUT_MS = 10_000;
const STDOUT_LIMIT = 64 * 1024;
const STDERR_LIMIT = 8 * 1024;

function failure(message: string): SettingsWriterResult {
  return {
    ok: false,
    message,
    errors: [{ module: "form", field: "form", message }],
  };
}

interface WriterJson {
  ok?: unknown;
  errors?: unknown;
}

function parseWriterOutput(stdout: string): WriterJson | null {
  const text = stdout.trim();
  if (text === "") return null;
  try {
    return JSON.parse(text) as WriterJson;
  } catch {
    return null;
  }
}

function isErrorList(value: unknown): value is BlueprintEditError[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        item !== null &&
        typeof item === "object" &&
        typeof (item as { module?: unknown }).module === "string" &&
        typeof (item as { field?: unknown }).field === "string" &&
        typeof (item as { message?: unknown }).message === "string",
    )
  );
}

/**
 * 调 collector 的 settings writer。
 *
 * 为什么 spawn 而不是在 web 里 openWriter：
 *   AGENTS §2.3 规定 apps/web 只读，只有 apps/collector 能写库。
 *   Server Action 只负责解析/转发，writer 内部再做一次完整校验。
 *
 * 安全边界：
 *   - 不走 shell，参数固定为 node + writer 路径；
 *   - 用户输入只通过 stdin JSON 传递；
 *   - 超时 10s，失败返回可读错误，不把 stderr 原样塞进页面（只截断到 300 字）。
 */
export function runSettingsWriter(
  payload: SettingsWriterPayload,
): Promise<SettingsWriterResult> {
  return new Promise((resolve) => {
    const root = getDashboardRoot();
    const script = path.join(root, "apps", "collector", "src", "settings.ts");

    const child = spawn(
      process.execPath,
      ["--experimental-strip-types", script],
      {
        cwd: root,
        env: process.env,
        stdio: ["pipe", "pipe", "pipe"],
      },
    );

    let stdout = "";
    let stderr = "";
    let settled = false;
    let timedOut = false;
    let killTimer: NodeJS.Timeout | null = null;

    const finish = (result: SettingsWriterResult): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (killTimer !== null) clearTimeout(killTimer);
      resolve(result);
    };

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGTERM");
      killTimer = setTimeout(() => {
        child.kill("SIGKILL");
      }, 1_000);
    }, TIMEOUT_MS);

    child.stdout.on("data", (chunk: Buffer | string) => {
      stdout += chunk.toString();
      if (stdout.length > STDOUT_LIMIT) stdout = stdout.slice(-STDOUT_LIMIT);
    });
    child.stderr.on("data", (chunk: Buffer | string) => {
      stderr += chunk.toString();
      if (stderr.length > STDERR_LIMIT) stderr = stderr.slice(-STDERR_LIMIT);
    });

    child.on("error", (error) => {
      finish(failure(`无法启动设置写入器：${error.message}`));
    });

    child.on("close", (code) => {
      if (timedOut) {
        finish(failure(`保存超时（${TIMEOUT_MS / 1000}s），未确认写入`));
        return;
      }

      const parsed = parseWriterOutput(stdout);
      if (parsed === null) {
        const detail = stderr.trim().slice(0, 300);
        finish(
          failure(
            code === 0
              ? "设置写入器没有返回合法 JSON"
              : `设置写入器失败（exit ${code}）${detail ? `：${detail}` : ""}`,
          ),
        );
        return;
      }

      if (parsed.ok === true) {
        finish({ ok: true });
        return;
      }

      if (isErrorList(parsed.errors) && parsed.errors.length > 0) {
        finish({
          ok: false,
          errors: parsed.errors,
          message: parsed.errors.map((e) => e.message).join("；"),
        });
        return;
      }

      const detail = stderr.trim().slice(0, 300);
      finish(
        failure(
          `设置写入器失败${code === 0 ? "" : `（exit ${code}）`}${detail ? `：${detail}` : ""}`,
        ),
      );
    });

    child.stdin.on("error", (error) => {
      // 子进程提前退出时 stdin 可能 EPIPE；settle 一次，避免未处理错误。
      finish(failure(`写入设置失败：${error.message}`));
    });
    child.stdin.end(JSON.stringify(payload));
  });
}
