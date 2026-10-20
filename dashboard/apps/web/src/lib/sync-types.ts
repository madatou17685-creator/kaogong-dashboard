/**
 * 同步 run 的共享视图类型。
 *
 * 放在独立文件里，避免纯函数/单测通过 `import type` 间接依赖
 * `lib/queries/meta.ts` 的 `server-only`。
 */
export interface SyncRunSummary {
  id: number;
  mode: string;
  status: string;
  startedAt: number | null;
  finishedAt: number | null;
  requests: number;
  failed: number;
  error: string | null;
}
