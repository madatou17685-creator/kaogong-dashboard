import type { WrongClusterRow } from "@kg/db";
import { formatInt } from "./format.ts";

/** 页面文案只需要这两个字段；保留泛型便于单测传轻量对象。 */
export type TopClusterLike = Pick<WrongClusterRow, "leafName" | "n">;

/**
 * 取错题叶子聚类的 Top1。
 *
 * 查询已按 n DESC、name ASC 排好；这里只做空值兜底，
 * 避免页面里出现 `clusters[0]!` 或写死某个聚类的瞬时数字。
 */
export function pickTopCluster<T extends TopClusterLike>(
  clusters: readonly T[],
): T | null {
  return clusters[0] ?? null;
}

/** 统一「Top1 名称 n 题」的格式，数字走 formatInt（千分位）。 */
export function formatTopCluster(cluster: TopClusterLike): string {
  return `Top1 ${cluster.leafName} ${formatInt(cluster.n)} 题`;
}
