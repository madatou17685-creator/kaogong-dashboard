/**
 * 错题清单与生命周期（T1.7）
 *
 * 读写分离：本文件的所有写入函数只能由 apps/collector 调用。
 *
 * ┌─────────────────────────────────────────────────────────────────────────┐
 * │ 错题树的三个坑（实测 2026-10-19）                                        │
 * │                                                                         │
 * │ 1. 子节点字段名是 **children**（不是 keypoints）。写错只会静默少算节点。   │
 * │ 2. 父子重复包含同一 questionId：306 节点 / 3451 条原始记录 → 849 唯一题。  │
 * │    同一题最多出现 9 次（被 9 个祖先+自身节点同时包含）。                   │
 * │ 3. 但这 3451 条记录里，**depth=0 恰好就是 849 条**，                       │
 * │    且一级节点题数相加 = 849 = 唯一题数，跨模块重叠 = 0。                    │
 * │    说明 depth=0 是精确归类，子层是多标签细分（一题可属多个细分考点）。      │
 * └─────────────────────────────────────────────────────────────────────────┘
 *
 * 因此：
 *  - module（一级模块）**永远取 depth=0 的节点名**，一题只归一个模块。
 *  - leaf_name / full_path 取「最深、同级 ordinal 最小」的那条，**仅作展示**，
 *    不参与任何统计。
 *  - 统计口径只认 module，所以模块分布可以精确等于 GROUP BY module。
 */
import type { DatabaseSync } from "node:sqlite";

/** 错题树节点。注意子节点字段名是 children（报告树是 keypoints）。 */
export interface WrongTreeNode {
  id: number;
  name: string;
  questionIds?: readonly number[] | null;
  children?: readonly WrongTreeNode[] | null;
  hidden?: boolean;
  optional?: boolean;
}

/** 一级模块的固定顺序（仅用于展示排序，不是白名单） */
export const MODULE_ORDER: readonly string[] = [
  "政治理论",
  "常识判断",
  "言语理解与表达",
  "数量关系",
  "判断推理",
  "资料分析",
  "非行测考试大纲的题目",
];

/** 一个去重后的错题 */
export interface FlatWrongQuestion {
  questionId: number;
  /** 一级模块名（depth=0 的节点名），统计唯一口径 */
  module: string;
  /** 最深路径的叶子名，仅展示 */
  leafName: string;
  /** 最深路径的完整 path，仅展示 */
  fullPath: string;
  /** 最深路径的深度，便于排查 */
  depth: number;
}

interface Candidate {
  path: string;
  leafName: string;
  depth: number;
  ordinal: number;
  module: string;
}

/**
 * 把错题树压平成「一题一条」的数组。
 *
 * 去重规则（裁决 2）：
 *  - module 取 **depth=0** 的节点名。实测一题跨模块重叠 = 0，
 *    所以 depth=0 的归属唯一且精确。
 *  - leaf_name / full_path 取「**depth 最大、同级 ordinal 最小**」的那条
 *    （ordinal 用同层数组下标，接口不提供）。**仅展示用，不参与统计。**
 *
 * 实现：一次遍历收集每题所有候选路径，最后按 (depth desc, ordinal asc) 排序取第一条。
 * depth=0 的 module 在遍历时单独记录（它一定先被访问到，且唯一）。
 */
export function flattenWrongTree(tree: readonly WrongTreeNode[]): FlatWrongQuestion[] {
  const best = new Map<number, Candidate>();

  const walk = (
    list: readonly WrongTreeNode[],
    pathPrefix: string,
    depth: number,
    rootModule: string | null,
  ): void => {
    for (let i = 0; i < list.length; i += 1) {
      const n = list[i];
      if (!n) continue;
      const path = pathPrefix === "" ? n.name : `${pathPrefix} > ${n.name}`;
      // depth=0 的节点名就是一级模块；子层继承祖先的 rootModule
      const module = depth === 0 ? n.name : (rootModule ?? n.name);

      for (const qid of n.questionIds ?? []) {
        const candidate: Candidate = {
          path,
          leafName: n.name,
          depth,
          ordinal: i,
          module,
        };
        const prev = best.get(qid);
        if (
          !prev ||
          candidate.depth > prev.depth ||
          (candidate.depth === prev.depth && candidate.ordinal < prev.ordinal)
        ) {
          best.set(qid, candidate);
        }
      }

      if (n.children && n.children.length > 0) {
        walk(n.children, path, depth + 1, module);
      }
    }
  };

  walk(tree, "", 0, null);

  const out: FlatWrongQuestion[] = [];
  for (const [questionId, c] of best) {
    out.push({
      questionId,
      module: c.module,
      leafName: c.leafName,
      fullPath: c.path,
      depth: c.depth,
    });
  }
  return out;
}

/** 错题树的一个节点成员（多标签；同一题可出现在多个节点） */
export interface FlatWrongTag {
  questionId: number;
  keypointId: number;
  /** depth=0 的根节点名 */
  module: string;
  /** 节点名（可能是父节点，也可能是叶子） */
  name: string;
  /** 完整路径 */
  path: string;
  depth: number;
  /** 该节点没有 children；聚类只取叶子 */
  isLeaf: boolean;
}

/**
 * 把错题树压平成**全部节点成员**，按 (questionId, keypointId) 去重。
 *
 * 与 flattenWrongTree 的区别：
 *  - flattenWrongTree 每题只留一条 canonical 路径，供 wrong_questions 展示；
 *  - 本函数保留父子所有成员，供 T4.7 的多标签聚类。
 *
 * 实测 306 个节点 / 3,451 条成员 / 849 道唯一题；叶子成员 1,217 条。
 * 同一题出现在多个叶子节点是正常现象，**不能把聚类计数相加当负债总数**。
 */
export function flattenWrongTags(
  tree: readonly WrongTreeNode[],
): FlatWrongTag[] {
  const out = new Map<string, FlatWrongTag>();

  const walk = (
    list: readonly WrongTreeNode[],
    pathPrefix: string,
    depth: number,
    rootModule: string | null,
  ): void => {
    for (const n of list) {
      if (!n) continue;
      const path = pathPrefix === "" ? n.name : `${pathPrefix} > ${n.name}`;
      const module = depth === 0 ? n.name : (rootModule ?? n.name);
      const isLeaf = !n.children || n.children.length === 0;

      // 同一节点的 questionIds 可能重复；Set 先去重，Map 再按题+节点去重
      for (const questionId of new Set(n.questionIds ?? [])) {
        const key = `${questionId}:${n.id}`;
        if (out.has(key)) continue;
        out.set(key, {
          questionId,
          keypointId: n.id,
          module,
          name: n.name,
          path,
          depth,
          isLeaf,
        });
      }

      if (n.children && n.children.length > 0) {
        walk(n.children, path, depth + 1, module);
      }
    }
  };

  walk(tree, "", 0, null);
  return [...out.values()];
}

// ---------------------------------------------------------------------------
// 多标签写入
// ---------------------------------------------------------------------------

/**
 * 用本轮错题树替换多标签表（**调用方负责开事务**）。
 *
 * 全表 DELETE + INSERT 是有意的：错题树是完整快照，旧标签可能对应已经
 * 被清掉的题；只增量更新会留下幽灵聚类。空树在 syncErrors 里已经拦截，
 * 不会走到这里。
 */
export function replaceWrongTags(
  db: DatabaseSync,
  tags: readonly FlatWrongTag[],
): number {
  db.exec("DELETE FROM wrong_question_tags");
  const stmt = db.prepare(
    `INSERT INTO wrong_question_tags (
       question_id, keypoint_id, module, name, path, depth, is_leaf
     ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const tag of tags) {
    stmt.run(
      tag.questionId,
      tag.keypointId,
      tag.module,
      tag.name,
      tag.path,
      tag.depth,
      tag.isLeaf ? 1 : 0,
    );
  }
  return tags.length;
}

// ---------------------------------------------------------------------------
// 生命周期写入
// ---------------------------------------------------------------------------

const UPSERT_SQL = `
  INSERT INTO wrong_questions (
    question_id, module, leaf_name, full_path,
    first_seen_at, last_seen_at, cleared_at, miss_count, last_miss_at
  ) VALUES (?, ?, ?, ?, ?, ?, NULL, 0, NULL)
  ON CONFLICT(question_id) DO UPDATE SET
    module       = excluded.module,
    leaf_name    = excluded.leaf_name,
    full_path    = excluded.full_path,
    last_seen_at = excluded.last_seen_at,
    cleared_at   = NULL,
    miss_count   = 0,
    last_miss_at = NULL
    -- first_seen_at 故意不出现在 UPDATE 里：首次出现时间永不改写
`;

/**
 * 写入本轮的错题（**调用方负责开事务**）。
 *
 * 幂等：
 *  - 同一题第二次出现：first_seen_at 不变、last_seen_at 更新、
 *    cleared_at 置 NULL（复活）、miss_count 归 0、last_miss_at 清空。
 *  - 同一题重复传入：外层的 Map 已去重，不会写两遍。
 *
 * cleared_at 置 NULL 是「复活」语义：曾经被清掉的题，现在又错了。
 */
export function upsertWrongQuestions(
  db: DatabaseSync,
  items: readonly FlatWrongQuestion[],
  now: number = Date.now(),
): number {
  const stmt = db.prepare(UPSERT_SQL);
  for (const it of items) {
    stmt.run(it.questionId, it.module, it.leafName, it.fullPath, now, now);
  }
  return items.length;
}

/**
 * 给「本次未出现」的题累计 miss（**调用方负责开事务**）。
 *
 * 按**自然日**去重（裁决 1）：
 *   同一自然日内无论跑多少次同步，未出现的题 miss_count 只 +1。
 *   连续 2 个自然日没出现才置 cleared_at。
 *
 * 为什么不用「1 小时窗口」：挡不住「上午跑一次、下午调代码又跑两次」
 * 这种真实场景。按日后，调代码时随便重跑都不会误清。
 * 代价是清理延迟约 24 小时 —— 错题本不是实时指标，可接受；
 * 误清 849 道才是事故。
 *
 * 已经 cleared 的题（cleared_at IS NOT NULL）不再累加，保持幂等：
 * 同一天连跑两次，第二次不会把 miss_count 从 2 涨到 3。
 *
 * 时区：日期比较用 Asia/Shanghai（+8 小时），与 D6 一致。
 */
export function incrementMisses(
  db: DatabaseSync,
  presentIds: readonly number[],
  now: number = Date.now(),
): { incremented: number; cleared: number } {
  if (presentIds.length === 0) {
    // 防御：调用方必须保证 presentIds 非空（空树视为拉取失败，不写库）。
    // 这里直接拒绝执行，避免「本次没出现」把全表推进清理。
    throw new Error("incrementMisses: presentIds 为空，拒绝执行（空树应视为拉取失败）");
  }

  const placeholders = presentIds.map(() => "?").join(",");

  // 只对「仍活跃」且「今天还没记过」的题累加
  const res = db
    .prepare(
      `UPDATE wrong_questions SET
         miss_count = CASE
                        WHEN last_miss_at IS NULL
                          OR date(? / 1000, 'unixepoch', '+8 hours')
                             > date(last_miss_at / 1000, 'unixepoch', '+8 hours')
                        THEN miss_count + 1
                        ELSE miss_count
                      END,
         last_miss_at = CASE
                          WHEN last_miss_at IS NULL
                            OR date(? / 1000, 'unixepoch', '+8 hours')
                               > date(last_miss_at / 1000, 'unixepoch', '+8 hours')
                          THEN ?
                          ELSE last_miss_at
                        END,
         cleared_at = CASE
                        WHEN cleared_at IS NULL
                          AND (last_miss_at IS NULL
                               OR date(? / 1000, 'unixepoch', '+8 hours')
                                  > date(last_miss_at / 1000, 'unixepoch', '+8 hours'))
                          AND miss_count + 1 >= 2
                        THEN ?
                        ELSE cleared_at
                      END
       WHERE cleared_at IS NULL
         AND question_id NOT IN (${placeholders})`,
    )
    .run(now, now, now, now, now, ...presentIds);

  const cleared = db
    .prepare(
      `SELECT COUNT(*) AS n FROM wrong_questions WHERE cleared_at = ?`,
    )
    .get(now) as unknown as { n: number };

  return { incremented: Number(res.changes), cleared: cleared.n };
}

/**
 * 统计（--status 与验收共用）
 */
export interface WrongStats {
  active: number;
  cleared: number;
  total: number;
  byModule: Array<{ module: string | null; n: number }>;
}

export function wrongQuestionStats(db: DatabaseSync): WrongStats {
  const active = db
    .prepare("SELECT COUNT(*) AS n FROM wrong_questions WHERE cleared_at IS NULL")
    .get() as unknown as { n: number };
  const cleared = db
    .prepare("SELECT COUNT(*) AS n FROM wrong_questions WHERE cleared_at IS NOT NULL")
    .get() as unknown as { n: number };
  const total = db
    .prepare("SELECT COUNT(*) AS n FROM wrong_questions")
    .get() as unknown as { n: number };
  const byModule = db
    .prepare(
      `SELECT module, COUNT(*) AS n
         FROM wrong_questions
        WHERE cleared_at IS NULL
        GROUP BY module
        ORDER BY n DESC`,
    )
    .all() as unknown as Array<{ module: string | null; n: number }>;

  return { active: active.n, cleared: cleared.n, total: total.n, byModule };
}
