/**
 * 资料分析数值估算（calc-input）常见错因诊断（P1-5）
 *
 * 在仅给「偏高/偏低 X%」的基础上，识别高频结构性失误：
 * - 漏除 (1+R)，直接用 B×R 当增长量
 * - 求基期 B/(1+R) 符号算反，算成 B×(1+R)
 * - |R|>5% 时化除为乘漏补 r² 项
 * - 把基期 A 与增长量 X 答反
 */

function near(actual: number, expected: number, relTol = 0.035): boolean {
  if (!Number.isFinite(actual) || !Number.isFinite(expected)) return false;
  const denom = Math.max(1, Math.abs(expected));
  return Math.abs(actual - expected) / denom <= relTol;
}

function fmt(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, "");
}

export function diagnoseCalcEstimateTrap(input: {
  stemText: string;
  answerValue: number;
  userValue: number;
  tolerance: number;
}): string | null {
  const { stemText, answerValue, userValue, tolerance } = input;
  if (!Number.isFinite(userValue) || !Number.isFinite(answerValue)) return null;
  if (Math.abs(userValue - answerValue) <= tolerance) return null;

  // 提取题干里的现期 B 与增长率 R%
  const bMatch =
    stemText.match(/B\s*=\s*([0-9]+(?:\.[0-9]+)?)/i) ??
    stemText.match(/现期(?:量|值)?[^\d]{0,4}([0-9]+(?:\.[0-9]+)?)/);
  const rMatch =
    stemText.match(/R\s*=\s*([+-]?[0-9]+(?:\.[0-9]+)?)%/i) ??
    stemText.match(/(?:增长|增速|同比增)[^\d+-]{0,4}([+-]?[0-9]+(?:\.[0-9]+)?)%/) ??
    stemText.match(/(?:下降|减少|同比降)[^\d]{0,4}([0-9]+(?:\.[0-9]+)?)%/);

  if (!bMatch || !rMatch) return null;

  const B = Number(bMatch[1]);
  const rawPct = Number(rMatch[1]);
  if (!Number.isFinite(B) || !Number.isFinite(rawPct) || B <= 0 || rawPct === 0) {
    return null;
  }
  const isDeclineWord =
    !stemText.includes("R=") &&
    !stemText.includes("R =") &&
    /(?:下降|减少|同比降)/.test(rMatch[0]);
  const r = (isDeclineWord ? -Math.abs(rawPct) : rawPct) / 100;
  if (1 + r <= 0) return null;

  const exactBase = B / (1 + r);
  const exactDelta = B - exactBase; // B*r/(1+r)

  // 情形 1：本题求增长量/减少量 X
  if (near(Math.abs(answerValue), Math.abs(exactDelta), 0.04)) {
    const asksMagnitude = answerValue > 0 && exactDelta < 0;
    const displayDelta = asksMagnitude ? Math.abs(exactDelta) : exactDelta;
    const formulaLabel = asksMagnitude ? "B×|R|/(1−|R|)" : "B×R/(1+R)";
    const targetLabel = asksMagnitude ? "同比减少量 |X|" : "增长量";
    const absR = Math.abs(r);
    const methodAdvice =
      r < 0 && absR <= 0.105
        ? "建议首选化除为乘（r' = r + r²）"
        : r < 0
          ? "建议用 415 份数法 B/(n−1)"
          : absR <= 0.105
            ? "建议用假设分配或化除为乘（r' = r − r²）"
            : "建议用假设分配或百化分 B/(n+1)";

    const naiveBxR = B * absR;
    if (near(Math.abs(userValue), naiveBxR, 0.045) && !near(naiveBxR, Math.abs(exactDelta), 0.04)) {
      return `疑似直接算了 B×|R| ≈ ${fmt(naiveBxR)}，漏除了 (1+R)！${targetLabel}应为 ${formulaLabel} ≈ ${fmt(displayDelta)}，${methodAdvice}。`;
    }
    if (near(userValue, exactBase, 0.035)) {
      return `疑似把「基期 A ≈ ${fmt(exactBase)}」当成了${targetLabel}！本题求的是变化量 ${asksMagnitude ? "|X| = A − B" : "X = B − A"} ≈ ${fmt(displayDelta)}。`;
    }
    if (Math.sign(answerValue) !== 0 && Math.sign(userValue) === -Math.sign(answerValue) && near(Math.abs(userValue), Math.abs(answerValue), 0.06)) {
      return asksMagnitude
        ? "数值量级已接近，但题干要求输入正数（同比减少量 |X|），去掉负号即可！"
        : "数值量级已接近，但正负号反了！请核对题干是同比上升还是下降。";
    }
    // 百化分分母 n±1 记反（除成 n 或 n∓1）
    const n = 1 / absR;
    if (n >= 2 && n <= 20) {
      const wrongDenom = r > 0 ? Math.max(1, n - 1) : n + 1;
      const wrongVal = B / wrongDenom;
      if (near(Math.abs(userValue), wrongVal, 0.04)) {
        return `疑似百化分分母 n±1 用反（正增长应除 n+1，负增长应除 n−1，本题约除 ${(r > 0 ? n + 1 : n - 1).toFixed(1)}）。`;
      }
    }
  }

  // 情形 2：本题求基期量 A
  if (near(answerValue, exactBase, 0.035)) {
    const flippedSign = B * (1 + r);
    if (near(userValue, flippedSign, 0.035)) {
      return `疑似把基期公式 B/(1+R) 的符号算反成了 B×(1+R) ≈ ${fmt(flippedSign)}！${r > 0 ? "正增长求基期应小于现期 B" : "负增长求基期应大于现期 B"}。`;
    }
    const firstOrderOnly = B * (1 - r);
    if (
      Math.abs(r) > 0.05 &&
      near(userValue, firstOrderOnly, 0.025) &&
      Math.abs(userValue - answerValue) > tolerance
    ) {
      if (Math.abs(r) <= 0.105) {
        const patchHint =
          r < 0
            ? "负增长请补 r' = r + r²（A ≈ B×(1 + r + r²)）"
            : "正增长请补 r' = r − r²（A ≈ B×(1 − r + r²)）或改用假设分配";
        return `疑似只用了一阶近似 ${r < 0 ? "B×(1+|R|)" : "B×(1−R)"} ≈ ${fmt(firstOrderOnly)}，忽略了二阶修正 +r²！|R| ∈ (5%, 10%] 求基期时，${patchHint}。`;
      }
      return `疑似直接用了一阶化除为乘 ${r < 0 ? "B×(1+|R|)" : "B×(1−R)"} ≈ ${fmt(firstOrderOnly)}！|R| 已超过 10% 化除为乘红线，请改用假设分配或 415 份数法。`;
    }
    if (near(Math.abs(userValue), Math.abs(exactDelta), 0.04)) {
      return `疑似把「增长量 X ≈ ${fmt(Math.abs(exactDelta))}」当成了基期量 A！本题求基期 A = B/(1+R) ≈ ${fmt(exactBase)}。`;
    }
  }

  return null;
}
