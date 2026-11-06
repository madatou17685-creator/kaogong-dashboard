/**
 * 单题作答页布局纯函数（M24.1）
 *
 * 只回答三件事：
 *  - 作答卡内部是单列还是双列（按容器宽度，不按 viewport）；
 *  - 统计三卡是 1 / 2 / 3 列；
 *  - 移动端「定位材料栏」应该是打开抽屉还是直接滚动。
 *
 * 不读 DOM、不读 localStorage、不依赖 React，供 SLX-01 / SLX-04 直接断言。
 */

export const SHENLUN_ANSWER_SPLIT_MIN_WIDTH = 720;
export const SHENLUN_ANSWER_COLUMN_GAP = 16;

export interface ShenlunAnswerLayoutInput {
  /** 作答卡内容区宽度（不是 viewport 宽度） */
  containerWidth: number;
  isEssay: boolean;
  /** 只有 HubAnswerWorkspace 显式开启时才为 true；legacy 页面恒为 false */
  focusMode: boolean;
}

export interface ShenlunAnswerLayout {
  /** 题目区与作答区是否左右分栏 */
  split: boolean;
  columns: 1 | 2;
  statsColumns: 1 | 2 | 3;
  /** 按容器宽度估算的 textarea 可用宽度，用于回归断言与样式兜底 */
  textareaWidth: number;
  /** 专注模式隐藏题干长卡，只保留折叠入口 */
  showQuestionPanel: boolean;
  focusMode: boolean;
  isEssay: boolean;
}

function safeWidth(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.round(value);
}

export function resolveShenlunAnswerLayout(
  input: ShenlunAnswerLayoutInput,
): ShenlunAnswerLayout {
  const width = safeWidth(input.containerWidth);
  const focusMode = input.focusMode === true;
  const split = !focusMode && width >= SHENLUN_ANSWER_SPLIT_MIN_WIDTH;
  const columns: 1 | 2 = split ? 2 : 1;
  const textareaWidth = split
    ? Math.max(0, Math.round((width - SHENLUN_ANSWER_COLUMN_GAP) / 2))
    : width;

  // 窄容器不允许「正文字符数」竖排：先 2 列，极窄再 1 列。
  const statsColumns: 1 | 2 | 3 =
    width === 0 || width < 360 ? 1 : width < 680 ? 2 : 3;

  return {
    split,
    columns,
    statsColumns,
    textareaWidth,
    showQuestionPanel: !focusMode,
    focusMode,
    isEssay: input.isEssay === true,
  };
}

export type ShenlunMaterialLocateKind = "open-drawer" | "scroll";

export interface ShenlunMaterialLocateInput {
  /** <1280 或专注模式下没有同屏材料栏，只能开抽屉 */
  drawerAvailable: boolean;
  paragraphId: string;
}

export interface ShenlunMaterialLocateResult {
  kind: ShenlunMaterialLocateKind;
  paragraphId: string;
  targetId: string;
}

/**
 * 移动材料定位契约（SLX-04）：
 * 绝不返回裸 `#` 锚点；抽屉不可用（桌面同屏）才直接滚动。
 */
export function resolveShenlunMaterialLocate(
  input: ShenlunMaterialLocateInput,
): ShenlunMaterialLocateResult {
  const paragraphId = input.paragraphId.trim();
  return {
    kind: input.drawerAvailable ? "open-drawer" : "scroll",
    paragraphId,
    targetId: paragraphId.length > 0 ? `shenlun-paragraph-${paragraphId}` : "",
  };
}
