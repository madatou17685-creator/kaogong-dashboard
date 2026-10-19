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
import { getCollectNoteErrorCounts, getWrongTree } from "@kg/fenbi";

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

  const tree = (await getWrongTree()) as unknown as readonly WrongTreeNode[] | null;

  // ── 空树 = 拉取失败，一行都不写 ──────────────────────────────────────
  // 注意：无法区分「接口异常返回空」与「用户真的清空了错题本」。
  // 后者极罕见，前者会导致 849 道误清，所以一律按失败处理。
  if (!tree || tree.length === 0) {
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

  // 接口给的总数，仅用于交叉校验（不一致时打印警告，不阻断写入）
  let apiCount: number | null = null;
  try {
    const counts = await getCollectNoteErrorCounts();
    const errEntry = counts?.userCollectNoteErrorDatas?.find((d) => d.type === 1);
    apiCount = errEntry?.allCount ?? null;
  } catch {
    // 计数接口失败不影响主流程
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

  const warning =
    apiCount !== null && apiCount !== presentIds.length
      ? `接口总数 ${apiCount} 与解析出的唯一题数 ${presentIds.length} 不一致`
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
