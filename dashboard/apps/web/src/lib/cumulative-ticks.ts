/**
 * 累计曲线 X 轴刻度。
 *
 * 先按现有密度采样，再按格式化后的 YY-MM 去重；
 * 保留首月与窗口末尾：末尾与上一刻度同月时，用末尾日期替换前一个。
 */
export function buildCumulativeTicks(dates: readonly string[]): string[] {
  if (dates.length <= 1) return [...dates];

  const step = Math.max(1, Math.ceil(dates.length / 7));
  const candidates: string[] = [];
  for (let i = 0; i < dates.length; i += step) {
    const date = dates[i];
    if (date) candidates.push(date);
  }

  const last = dates[dates.length - 1];
  if (last && candidates[candidates.length - 1] !== last) {
    candidates.push(last);
  }

  const out: string[] = [];
  const seen = new Set<string>();
  for (const date of candidates) {
    const label = date.slice(2, 7);
    if (seen.has(label)) {
      if (date === last && out.length > 0) {
        out[out.length - 1] = date;
      }
      continue;
    }
    seen.add(label);
    out.push(date);
  }

  return out;
}
