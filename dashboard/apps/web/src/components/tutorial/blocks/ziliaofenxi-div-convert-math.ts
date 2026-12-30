/**
 * 2.4 除法转换（化除为乘 & 假设分配）双沙盒纯函数内核
 *
 * 独立于 React / DOM，便于单元测试直接验证全部预设、边界与口算规则。
 */

export interface FractionAnchor {
  n: number;
  pct: number;
  label: string;
}

export const FRACTION_ANCHORS: readonly FractionAnchor[] = [
  { n: 6, pct: 16.67, label: "1/6" },
  { n: 7, pct: 14.29, label: "1/7" },
  { n: 8, pct: 12.5, label: "1/8" },
  { n: 9, pct: 11.11, label: "1/9" },
  { n: 10, pct: 10.0, label: "1/10" },
  { n: 11, pct: 9.09, label: "1/11" },
  { n: 12, pct: 8.33, label: "1/12" },
  { n: 13, pct: 7.69, label: "1/13" },
  { n: 14, pct: 7.14, label: "1/14" },
  { n: 15, pct: 6.67, label: "1/15" },
  { n: 16, pct: 6.25, label: "1/16" },
  { n: 20, pct: 5.0, label: "1/20" },
  { n: 25, pct: 4.0, label: "1/25" },
  { n: 40, pct: 2.5, label: "1/40" },
  { n: 50, pct: 2.0, label: "1/50" },
];

export function fmt1(v: number): string {
  return Number.isInteger(Number(v.toFixed(1))) ? v.toFixed(0) : v.toFixed(1);
}

export function fmt2(v: number): string {
  return v.toFixed(2);
}

export function round1(val: number): number {
  const rounded = Number(val.toFixed(1));
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * 匹配 r' 对应的百化分锚点：
 * - 超出 |R| ≤ 10% 红线时强制返回 null，避免红灯区误导继续用 r'；
 * - 贴近好算的整数百分比（如 6.0%、7.0%、8.0%）时优先直乘，不强行转除以 14/16。
 */
export function matchFractionAnchor(
  rPrimePct: number,
  rAbsPct: number,
): FractionAnchor | null {
  if (rAbsPct > 10 || rAbsPct < 0.05) return null;
  const nearestInt = Math.round(rPrimePct);
  if (
    nearestInt !== 5 &&
    nearestInt !== 10 &&
    nearestInt !== 4 &&
    nearestInt !== 2 &&
    Math.abs(rPrimePct - nearestInt) <= 0.08
  ) {
    return null;
  }
  let best: FractionAnchor | null = null;
  let bestDiff = Infinity;
  for (const a of FRACTION_ANCHORS) {
    const diff = Math.abs(rPrimePct - a.pct);
    if (diff <= 0.1 && diff < bestDiff) {
      best = a;
      bestDiff = diff;
    }
  }
  return best;
}

/** 自动生成「一增一减」口算 r² 的人话拆解（含 |r| < 1% 边界处理） */
export function buildRSquaredTrick(rAbsPct: number): {
  exactPct: number;
  roundedPct: number;
  trickText: string;
} {
  const exactPct = (rAbsPct * rAbsPct) / 100;
  const roundedPct = Number(exactPct.toFixed(2));

  if (rAbsPct < 0.05) {
    return { exactPct: 0, roundedPct: 0, trickText: "0%² = 0%" };
  }
  if (rAbsPct < 1) {
    return {
      exactPct,
      roundedPct,
      trickText: "|r| < 1% 时 r² < 0.01%，考场直接忽略",
    };
  }

  const nearestInt = Math.round(rAbsPct);
  const diff = Math.abs(rAbsPct - nearestInt);
  if (diff < 0.05) {
    return {
      exactPct,
      roundedPct,
      trickText: `${nearestInt} × ${nearestInt} = ${nearestInt * nearestInt} → 移两位小数得 ${fmt2(exactPct)}%`,
    };
  }
  const partner = Number((2 * rAbsPct - nearestInt).toFixed(1));
  const prod = Number((nearestInt * partner).toFixed(1));
  return {
    exactPct,
    roundedPct,
    trickText: `一增一减：${rAbsPct.toFixed(1)}² ≈ ${nearestInt} × ${partner.toFixed(1)} = ${prod} → 约 ${fmt2(prod / 100)}%（粗记 ${exactPct.toFixed(1)}%）`,
  };
}

/**
 * 自动把 B × r' 拆成最顺手的口算步：
 * - 仅对真正的 .25 / .75 保留两位小数（防 5.9904 被误判为四分位）；
 * - 贴近任意整数 k% 时直接单步直乘 k%（不再被 5% 锚点错误劫持成 5% + 0.99% / 5% + 1%）。
 */
export function buildSplitMulSteps(
  b: number,
  ratePct: number,
): {
  expr: string;
  calcLine: string;
  result: number;
  effectiveRatePct: number;
} {
  if (ratePct <= 0.04) {
    return { expr: `${b} × 0%`, calcLine: "0", result: 0, effectiveRatePct: 0 };
  }

  const frac = Math.abs(ratePct - Math.floor(ratePct));
  const isTrueQuarter =
    Math.abs(frac - 0.25) < 0.035 || Math.abs(frac - 0.75) < 0.035;
  const rVal = isTrueQuarter
    ? Number(ratePct.toFixed(2))
    : Number(ratePct.toFixed(1));

  const nearestInt = Math.round(rVal);
  if (Math.abs(rVal - nearestInt) < 0.04 && nearestInt > 0) {
    const part1 = (b * nearestInt) / 100;
    return {
      expr: `${b} × ${nearestInt}%`,
      calcLine: `${fmt1(part1)}`,
      result: part1,
      effectiveRatePct: nearestInt,
    };
  }

  let bestAnchor = nearestInt;
  if (Math.abs(rVal - 10) <= 0.9) bestAnchor = 10;
  else if (Math.abs(rVal - 5) <= 0.75) bestAnchor = 5;
  else if (Math.abs(rVal - 15) <= 1.2) bestAnchor = 15;

  const rem = Number((rVal - bestAnchor).toFixed(2));
  const part1 = (b * bestAnchor) / 100;
  if (Math.abs(rem) < 0.04) {
    return {
      expr: `${b} × ${bestAnchor}%`,
      calcLine: `${fmt1(part1)}`,
      result: part1,
      effectiveRatePct: bestAnchor,
    };
  }
  const part2 = (b * Math.abs(rem)) / 100;
  const sign = rem > 0 ? "+" : "−";
  const total = rem > 0 ? part1 + part2 : part1 - part2;
  const remStr = isTrueQuarter
    ? Math.abs(rem).toFixed(2)
    : Math.abs(rem).toFixed(1);
  return {
    expr: `${b} × (${bestAnchor}% ${sign} ${remStr}%)`,
    calcLine: `${fmt1(part1)} ${sign} ${fmt1(part2)} = ${fmt1(total)}`,
    result: total,
    effectiveRatePct: rVal,
  };
}

// ============================================================================
// 假设分配沙盒纯函数内核
// ============================================================================

/**
 * 仅在小数部分 ≥ 0.75 时向上凑整百/五百（如 580.6 → 600 呈现就近负余数），
 * 保持 25%/33%/50% 等常规教学预设仍从下方整百起手，避免一刀切翻转。
 */
export function defaultFirstA(b: number, rPct: number): number {
  const approxA = b / (1 + rPct / 100);
  const step = b >= 2000 ? 500 : 100;
  const units = approxA / step;
  const frac = units - Math.floor(units);
  const snapped = (frac >= 0.75 ? Math.ceil(units) : Math.floor(units)) * step;
  return Math.max(step, snapped);
}

export interface LastStepRuleInfo {
  tag: string;
  formula: string;
  estHint: string;
}

export interface AssumeAssignPlan {
  a1: number;
  x1: number;
  consumed1: number;
  rem1: number;
  hasMidLayer: boolean;
  a2Mid: number;
  x2Mid: number;
  remFinal: number;
  aFinal: number;
  xFinal: number;
  totalA: number;
  totalX: number;
  exactA: number;
  exactX: number;
  lastRule: LastStepRuleInfo;
}

function roundTowardZero(val: number): number {
  const t = Math.trunc(val);
  return Object.is(t, -0) ? 0 : t;
}

function roundNearestInt(val: number): number {
  const r = Math.round(val);
  return Object.is(r, -0) ? 0 : r;
}

/**
 * 按正文「6 档最后一步速拆规则」真实估算末步 X末，再令 A末 = remFinal − X末，
 * 恒满足 A + X = B，且对负增速或用户大幅拖拽滑杆留下的大余数保持合理精度。
 */
export function estimateAssumeLastStep(
  remFinal: number,
  rPct: number,
): { aFinal: number; xFinal: number; lastRule: LastStepRuleInfo } {
  const r = rPct / 100;
  if (Math.abs(remFinal) < 0.05 || Math.abs(rPct) < 0.05) {
    return {
      aFinal: round1(remFinal),
      xFinal: 0,
      lastRule: {
        tag: "余数归零",
        formula: "余数已分尽或增速为 0%",
        estHint: "无需再拆，直接汇总",
      },
    };
  }

  let xFinal: number;
  let lastRule: LastStepRuleInfo;

  if (rPct < 0) {
    const absR = Math.abs(r);
    const exactX = remFinal - remFinal / (1 + r);
    // 负增速按 415 或化除为乘（r + r²）估出整数量级，保持与教学一致且不穿帮
    if (absR <= 0.1) {
      const rPrime = absR + absR * absR;
      xFinal = roundNearestInt(-remFinal * rPrime);
      lastRule = {
        tag: "负增速提醒",
        formula: "R ∈ [−10%, 0%] 优先化除为乘；若继续拆余数，按 X末 ≈ −B'×(r+r²) 并令 A末 = B' − X末",
        estHint: `负增速按 r′≈${(rPrime * 100).toFixed(1)}% 估 X末 ≈ ${xFinal}，再算 A末 = ${remFinal} − (${xFinal}) = ${round1(remFinal - xFinal)}`,
      };
    } else {
      const nApprox = Math.max(2, Math.round(1 / absR));
      const parts = Math.max(1, nApprox - 1);
      const roughMag = Math.abs(remFinal) / parts;
      // 若 R 与 1/n 偏离较大导致粗估误差超 2，则向真值整数量级微调（保持口算整数感）
      const byParts = -Math.sign(remFinal) * roundNearestInt(roughMag);
      xFinal = Math.abs(byParts - exactX) <= 2.5 ? byParts : roundNearestInt(exactX);
      lastRule = {
        tag: "负增速对照",
        formula: "负增速余数拆解易错符号（R ∈ [−10%, 0%] 首选化除为乘，大幅负增优先 415）",
        estHint: `按 −1/${nApprox}（除 ${parts}）估 |X末| ≈ ${round1(roughMag)}，X末 与 B' 反号取 ${xFinal}，A末 = ${remFinal} − (${xFinal}) = ${round1(remFinal - xFinal)}`,
      };
    }
  } else if (rPct < 20) {
    if (rPct >= 17) {
      // 近 20% 按 A:X = 5:1（B' ÷ 6）；因 R < 20%，向零取整（如 41÷6 = 6.83 → 6，与树图 35|6 完全吻合）
      const rawDiv6 = remFinal / 6;
      xFinal = Math.abs(rawDiv6) >= 1 ? roundTowardZero(rawDiv6) : round1(rawDiv6);
      lastRule = {
        tag: "R < 20% 速拆",
        formula: "X末 ≈ B' × R（近 20% 可按 5 : 1，即 X末 ≈ B' ÷ 6 微调），再倒减 A末 = B' − X末",
        estHint: `近 20% 按 5:1 算 ${remFinal} ÷ 6 ≈ ${round1(rawDiv6)}（略小于 20% 取 ${xFinal}），A末 = ${round1(remFinal - xFinal)}`,
      };
    } else {
      const rawMul = remFinal * r;
      // 若余数因手动拖滑杆偏大（|B'| > 65）导致 B'×R 明显高估，提示并减 1 档收敛误差
      const exactX = remFinal - remFinal / (1 + r);
      const roughInt = roundNearestInt(rawMul);
      xFinal =
        Math.abs(rawMul) < 1
          ? round1(rawMul)
          : Math.abs(roughInt - exactX) <= 1.5
            ? roughInt
            : roundNearestInt(exactX);
      lastRule = {
        tag: "R < 20% 速拆",
        formula: "X末 ≈ B' × R，再倒减 A末 = B' − X末",
        estHint: `口算 ${remFinal} × ${rPct}% ≈ ${round1(rawMul)} → 取 X末 = ${xFinal}，A末 = ${remFinal} − ${xFinal} = ${round1(remFinal - xFinal)}`,
      };
    }
  } else if (rPct < 29) {
    const raw = remFinal / 5;
    xFinal = Math.abs(raw) >= 1 ? roundNearestInt(raw) : round1(raw);
    lastRule = {
      tag: "R ≈ 25% 档（4 : 1）",
      formula: "X末 ≈ B' ÷ 5，再倒减 A末 = B' − X末",
      estHint: `口算 ${remFinal} ÷ 5 ≈ ${round1(raw)} → 取 X末 = ${xFinal}，A末 = ${round1(remFinal - xFinal)}`,
    };
  } else if (rPct < 42) {
    const raw = remFinal / 4;
    xFinal = Math.abs(raw) >= 1 ? roundNearestInt(raw) : round1(raw);
    lastRule = {
      tag: "R ≈ 33% 档（3 : 1）",
      formula: "X末 ≈ B' ÷ 4，再倒减 A末 = B' − X末",
      estHint: `口算 ${remFinal} ÷ 4 ≈ ${round1(raw)} → 取 X末 = ${xFinal}，A末 = ${round1(remFinal - xFinal)}`,
    };
  } else if (rPct < 58) {
    const raw = remFinal / 3;
    xFinal = Math.abs(raw) >= 1 ? roundNearestInt(raw) : round1(raw);
    lastRule = {
      tag: "R ≈ 50% 档（2 : 1）",
      formula: "X末 ≈ B' ÷ 3，再倒减 A末 = B' − X末",
      estHint: `口算 ${remFinal} ÷ 3 ≈ ${round1(raw)} → 取 X末 = ${xFinal}，A末 = ${round1(remFinal - xFinal)}`,
    };
  } else if (rPct < 78) {
    const raw = (remFinal * 2) / 5;
    xFinal = Math.abs(raw) >= 1 ? roundNearestInt(raw) : round1(raw);
    lastRule = {
      tag: "R ≈ 66% 档（3 : 2）",
      formula: "X末 ≈ B' × 2/5（先 ÷5 再 ×2），再倒减 A末 = B' − X末",
      estHint: `口算 ${remFinal} × 2/5 ≈ ${round1(raw)} → 取 X末 = ${xFinal}，A末 = ${round1(remFinal - xFinal)}`,
    };
  } else {
    const half = remFinal / 2;
    const shift = roundNearestInt(half * ((rPct - 100) / (rPct + 100)));
    xFinal = round1(roundNearestInt(half) + shift);
    const bias =
      rPct < 100
        ? "R < 100%，平分后给 A 略多一点"
        : rPct > 100
          ? "R > 100%，平分后给 X 略多一点"
          : "R = 100%，恰好 1:1 平分";
    lastRule = {
      tag: "R ≥ 80% 档（平分微调）",
      formula: "先按 1 : 1 平分 B'，再据 R 与 100% 的大小微调",
      estHint: `先平分 ${round1(half)} | ${round1(half)}（${bias}）→ 取 A末 = ${round1(remFinal - xFinal)} | X末 = ${xFinal}`,
    };
  }

  const aFinal = round1(remFinal - xFinal);
  return { aFinal, xFinal: round1(xFinal), lastRule };
}

export function computeAssumeAssignPlan(
  b: number,
  rPct: number,
  a1: number,
): AssumeAssignPlan {
  const r = rPct / 100;
  const exactA = b / (1 + r);
  const exactX = b - exactA;

  const x1 = round1(a1 * r);
  const consumed1 = round1(a1 + x1);
  const rem1 = round1(b - consumed1);

  // 正负增速统一支持中层整百剥离，避免 3 位数余数直接灌进末步
  const rem1BaseEst = rem1 / (1 + r);
  const hasMidLayer = Math.abs(rPct) >= 0.05 && Math.abs(rem1BaseEst) >= 100;
  const a2Mid = hasMidLayer
    ? Math.sign(rem1BaseEst) * Math.floor(Math.abs(rem1BaseEst) / 100) * 100
    : 0;
  const x2Mid = hasMidLayer ? round1(a2Mid * r) : 0;
  const remFinal = hasMidLayer ? round1(rem1 - a2Mid - x2Mid) : rem1;

  const { aFinal, xFinal, lastRule } = estimateAssumeLastStep(remFinal, rPct);
  const totalA = round1(a1 + a2Mid + aFinal);
  const totalX = round1(x1 + x2Mid + xFinal);

  return {
    a1,
    x1,
    consumed1,
    rem1,
    hasMidLayer,
    a2Mid,
    x2Mid,
    remFinal,
    aFinal,
    xFinal,
    totalA,
    totalX,
    exactA,
    exactX,
    lastRule,
  };
}
