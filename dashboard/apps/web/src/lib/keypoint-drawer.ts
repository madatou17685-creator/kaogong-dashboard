/**
 * 考点抽屉的数据形状（T4.4）
 *
 * 所有字段都在 Server Component 里算好；客户端只做 Map 查表和渲染，
 * 打开/切换考点都不会再发请求。
 */

export interface KeypointTrendPoint {
  /** YYYY-MM-DD（Asia/Shanghai） */
  date: string;
  /** 毫秒时间戳，用于 title */
  capturedAt: number;
  n: number;
  correct: number;
  rawAccuracy: number | null;
}

export interface KeypointSibling {
  keypointId: number;
  name: string;
  /** 收缩后正确率与目标的差（0 表示达标） */
  gap: number;
  n: number;
}

export interface KeypointChild {
  keypointId: number;
  name: string;
}

export interface KeypointDrawerItem {
  keypointId: number;
  name: string;
  path: string;
  module: string;
  n: number;
  correct: number;
  q: number;
  rawAccuracy: number | null;
  shrunkAccuracy: number;
  target: number;
  gap: number;
  coverage: number | null;
  roi: number;
  lowSample: boolean;
  /** 收缩先验来自哪个祖先；null = 默认先验 60% */
  priorFrom: string | null;
  priorN: number | null;
  /** 活跃错题中 full_path 等于本考点或以本考点为前缀的条数 */
  wrongCount: number;
  /** 真实快照序列；当前只有 1 个点，禁止插值 */
  trend: KeypointTrendPoint[];
  /** 叶子节点的子考点（当前表只列叶子，因此为空） */
  children: KeypointChild[];
  /** 同模块、n>=10、ROI 降序、排除自己，最多 3 条 */
  siblings: KeypointSibling[];
  /** 规则生成的建议动作（含先验说明） */
  advice: string;
}
