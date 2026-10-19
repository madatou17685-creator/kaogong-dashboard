/**
 * 建议动作（T4.4 纯函数）
 *
 * 规则写死，不调 LLM、不读库，输入全部来自 Server Component 预算好的行：
 *
 *   gap <= 0        → 已达标
 *   n < 10          → 样本不足，先建基线
 *   raw <= target   → 当前低于目标，20 题一组验证
 *   raw > target    → 先补 k 题（公式见 catchUpQuestions）
 *
 * 收缩先验非空时，在建议后追加一句来源说明，方便追溯到祖先节点。
 */

export interface KeypointAdviceInput {
  gap: number;
  n: number;
  correct: number;
  rawAccuracy: number | null;
  target: number;
  q: number;
  priorFrom: string | null;
  priorN: number | null;
}

/** 0.41666 → "41.7%"；0.6 → "60%"（建议文案里不显示无意义的 .0） */
export function formatAdvicePercent(ratio: number): string {
  const value = Math.round(ratio * 1000) / 10;
  return Number.isInteger(value) ? `${value}%` : `${value.toFixed(1)}%`;
}

/**
 * 规则里的补题数：
 *
 *   k = ceil((target*n − correct) / (rawAccuracy − target))，cap q−n
 *
 * 注意：按定义 rawAccuracy > target 时分子一定为负，公式会得到 ≤ 0。
 * 这里保留公式原样并 clamp 到 0；调用方在 k=0 时改用「已高于目标」的
 * 兜底文案，避免出现「先补 0 题」。返回 null 表示无法计算。
 */
export function catchUpQuestions(input: {
  n: number;
  correct: number;
  rawAccuracy: number | null;
  target: number;
  q: number;
}): number | null {
  if (input.rawAccuracy === null) return null;
  const denominator = input.rawAccuracy - input.target;
  if (!(denominator > 0)) return null;

  const raw = Math.ceil(
    (input.target * input.n - input.correct) / denominator - 1e-9,
  );
  if (!Number.isFinite(raw)) return null;

  const remaining = Math.max(0, input.q - input.n);
  return Math.min(Math.max(0, raw), remaining);
}

export function buildKeypointAdvice(input: KeypointAdviceInput): string {
  let text: string;

  if (input.gap <= 0) {
    text = "已达标，保持每周复训，把时间让给其他考点。";
  } else if (input.n < 10) {
    text = `样本不足（n=${input.n}），先做 10 题建立基线。`;
  } else if (input.rawAccuracy === null) {
    text = "暂无作答正确率，先做 10 题建立基线。";
  } else if (input.rawAccuracy <= input.target) {
    text = `当前 ${formatAdvicePercent(input.rawAccuracy)}，低于目标 ${formatAdvicePercent(
      input.target,
    )}，以 20 题为一组，正确率稳定过 ${formatAdvicePercent(
      input.target,
    )} 再加量。`;
  } else {
    const need = catchUpQuestions(input);
    text =
      need !== null && need > 0
        ? `先补 ${need} 题，把得分率拉到 ${formatAdvicePercent(input.target)}。`
        : `原始正确率已高于目标 ${formatAdvicePercent(
            input.target,
          )}，缺口来自样本收缩；再补 10 题巩固，保持当前正确率。`;
  }

  if (input.priorFrom !== null) {
    const priorN =
      input.priorN === null ? "—" : String(input.priorN);
    text += ` 先验来自 ${input.priorFrom}（n=${priorN}）。`;
  }

  return text;
}
