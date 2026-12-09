/**
 * 错题清单同步（T1.7）
 *
 * 流程：拉 getWrongTree() → 压平去重 → 单事务 upsert 本轮错题
 *       → 替换多标签表 → 给未出现的题累计 miss。
 *
 * ⚠️ 最关键的约束（AGENTS.md + 本轮裁决）：
 *    **拉取失败或树为空时，绝对不执行「本次没出现 → 累计 miss / 清空」。**
 *    否则接口一次异常返回空树，849 道错题会被全部误清。
 *    实现：tree 为空直接 return，不写任何字段。
 *
 * M36.2：写库前还要过 `guardWrongTree` 交叉校验闸门 —— `apiCount` 必须等于
 *        去重后的唯一题数；拿不到 `apiCount` 时退化为「与库内活跃数比较」的收缩
 *        闸门。闸门在 `withTransaction` **之前**，失败时标签表都不会被清空。
 */
import type { DatabaseSync } from "node:sqlite";
import {
  flattenWrongTags,
  flattenWrongTree,
  incrementMisses,
  replaceWrongTags,
  upsertWrongQuestions,
  withTransaction,
} from "@kg/db";
import type { FlatWrongQuestion, FlatWrongTag, WrongTreeNode } from "@kg/db";
import { AuthError, getCollectNoteErrorCounts, getWrongTree } from "@kg/fenbi";
import { guardWrongTree } from "./payload-guards.ts";

export interface SyncErrorsOptions {
  verbose?: boolean;
}

export interface SyncErrorsResult {
  ok: boolean;
  /** 本轮出现的唯一错题数 */
  present: number;
  /** 本轮被判定为「未出现」并累加的题数 */
  missed: number;
  /** 本轮被清除的题数 */
  cleared: number;
  /** 本轮写入的多标签成员数（全部节点，不是唯一题） */
  tags: number;
  /** 接口给的总数（userCollectNoteError 的错题 allCount），用于交叉校验 */
  apiCount: number | null;
  byModule: Array<{ module: string; n: number }>;
  error: string | null;
}

/**
 * 拉一次错题树并写库。
 *
 * 幂等：
 *  - 同一天连跑两次：present 的题 miss_count 归 0、last_miss_at 清空；
 *    未出现的题因「按自然日去重」不会重复累加。
 *  - 同一题在父子多处出现：flattenWrongTree 已按 questionId 去重。
 */
export async function syncErrors(
  db: DatabaseSync,
  options: SyncErrorsOptions = {},
): Promise<SyncErrorsResult> {
  const empty: SyncErrorsResult = {
    ok: false,
    present: 0,
    missed: 0,
    cleared: 0,
    tags: 0,
    apiCount: null,
    byModule: [],
    error: null,
  };

  const rawTree = (await getWrongTree()) as unknown;

  // ── 空树 / 非数组 = 拉取失败，一行都不写 ──────────────────────────────
  // 注意：无法区分「接口异常返回空」与「用户真的清空了错题本」。
  // 后者极罕见，前者会导致 849 道误清，所以一律按失败处理。
  if (rawTree != null && !Array.isArray(rawTree)) {
    return { ...empty, error: "错题树不是数组，视为接口异常，不写库" };
  }
  const tree = (Array.isArray(rawTree) ? rawTree : []) as readonly WrongTreeNode[];
  if (tree.length === 0) {
    return {
      ...empty,
      error: "错题树为空，视为拉取失败，不写库（避免误清 849 道）",
    };
  }

  const flat: FlatWrongQuestion[] = flattenWrongTree(tree);
  const tags: FlatWrongTag[] = flattenWrongTags(tree);
  if (flat.length === 0 || tags.length === 0) {
    return {
      ...empty,
      error: "错题树非空但没有任何 questionId，视为异常，不写库",
    };
  }

  // 接口给的总数（交叉校验的唯一权威）。失败不再静默：拿不到就记原因、
  // 让下面的收缩闸门兜底，并在成功后把原因写进 sync_runs.error。
  let apiCount: number | null = null;
  let countError: string | null = null;
  try {
    const counts = await getCollectNoteErrorCounts();
    const errEntry = counts?.userCollectNoteErrorDatas?.find((d) => d.type === 1);
    apiCount = errEntry?.allCount ?? null;
    if (apiCount === null) countError = "计数接口未返回 type=1 的 allCount";
  } catch (e) {
    if (e instanceof AuthError) throw e;
    countError = e instanceof Error ? e.message : String(e);
  }

  // ── 交叉校验闸门：必须在 withTransaction 之前 ─────────────────────────
  // 失败时连 replaceWrongTags 都不能执行 —— 标签表是「先清空再插入」，
  // 哪怕只清空也算写。
  const previousActiveCount = Number(
    (
      db
        .prepare(
          "SELECT COUNT(*) AS n FROM wrong_questions WHERE cleared_at IS NULL",
        )
        .get() as unknown as { n: number }
    ).n,
  );
  const verdict = guardWrongTree({
    flatCount: flat.length,
    tagCount: tags.length,
    apiCount,
    previousActiveCount,
  });
  if (!verdict.ok) {
    return { ...empty, apiCount, error: verdict.reason };
  }
  if (countError !== null) {
    console.warn(
      `⚠ 错题计数接口不可用（${countError.slice(0, 120)}），已退化为收缩闸门` +
        `（flatCount=${flat.length} previousActiveCount=${previousActiveCount}）`,
    );
  }

  const presentIds = flat.map((f) => f.questionId);

  const written = withTransaction(db, () => {
    const upserted = upsertWrongQuestions(db, flat);
    // 标签表是接口树的完整快照：先清空再插入，避免已清除题留下幽灵聚类。
    const tagCount = replaceWrongTags(db, tags);
    const miss = incrementMisses(db, presentIds);
    return { upserted, tagCount, miss };
  });

  const byModule = db
    .prepare(
      `SELECT module, COUNT(*) AS n
         FROM wrong_questions
        WHERE cleared_at IS NULL
        GROUP BY module
        ORDER BY n DESC`,
    )
    .all() as unknown as Array<{ module: string; n: number }>;

  if (options.verbose) {
    console.log(
      `  出现 ${written.upserted} 道，多标签 ${written.tagCount} 条，` +
        `未出现累计 ${written.miss.incremented} 道`,
    );
    console.log(
      `  模块分布: ${byModule.map((m) => `${m.module}:${m.n}`).join(" | ")}`,
    );
  }

  // 成功但计数接口不可用：降级事实必须留痕（写进 sync_runs.error，index 会打 ⚠）
  const warning =
    countError !== null
      ? `错题计数接口不可用（${countError.slice(0, 120)}），本次按收缩闸门放行（flatCount=${presentIds.length} previousActiveCount=${previousActiveCount}）`
      : null;

  return {
    ok: true,
    present: written.upserted,
    missed: written.miss.incremented,
    cleared: written.miss.cleared,
    tags: written.tagCount,
    apiCount,
    byModule,
    error: warning,
  };
}
