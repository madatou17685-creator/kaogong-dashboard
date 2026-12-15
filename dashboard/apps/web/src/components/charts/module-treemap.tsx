import { cn } from "@/lib/cn";
import { formatPercent } from "@/lib/format";

/**
 * 模块 Treemap（T4.3）
 *
 * 只画 depth=0 的 6 个模块：子节点之间存在交叉归类（D19），
 * 若对子节点做面积图，同一道题会被重复计入，面积失真。
 *
 * 面积 = 大纲题库量 question_count（合计 28,663）；
 * 颜色 = 缺口（目标 − 收缩正确率）；缺口 0 用中性色。
 *
 * 为什么不用 recharts `<Treemap>`：在 Next 16 + ResponsiveContainer 下
 * 实测同一页两次加载会出现一次正常、一次整块空白（测量竞态）。
 * 这里改用确定性的「二分切分」布局，纯百分比定位，服务端渲染，
 * 无客户端 JS，也不会因容器测量失败而消失。
 */
export interface TreemapDatum {
  name: string;
  questionCount: number;
  coverage: number | null;
  gap: number;
}

export interface ModuleTreemapProps {
  data: readonly TreemapDatum[];
  height?: number;
  ariaLabel?: string;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Tile extends Rect {
  datum: TreemapDatum;
}

function total(items: readonly TreemapDatum[]): number {
  return items.reduce((sum, item) => sum + item.questionCount, 0);
}

/**
 * 二分切分：每次按面积中位数把列表分成两半，
 * 沿较长边按面积比例切开，递归到单块。
 * 对 6 个模块足够稳定，且比 slice-and-dice 更接近方形。
 */
function split(
  items: readonly TreemapDatum[],
  rect: Rect,
  out: Tile[],
): void {
  if (items.length === 0) return;
  if (items.length === 1) {
    const datum = items[0];
    if (datum) out.push({ ...rect, datum });
    return;
  }

  const sum = total(items);
  let acc = 0;
  let cut = 1;
  for (let i = 0; i < items.length - 1; i += 1) {
    const item = items[i];
    if (!item) continue;
    acc += item.questionCount;
    cut = i + 1;
    if (acc >= sum / 2) break;
  }

  const head = items.slice(0, cut);
  const tail = items.slice(cut);
  if (tail.length === 0) {
    const datum = items[0];
    if (datum) out.push({ ...rect, datum });
    return;
  }

  const ratio = total(head) / sum;
  if (rect.w >= rect.h) {
    const w = rect.w * ratio;
    split(head, { ...rect, w }, out);
    split(tail, { x: rect.x + w, y: rect.y, w: rect.w - w, h: rect.h }, out);
  } else {
    const h = rect.h * ratio;
    split(head, { ...rect, h }, out);
    split(tail, { x: rect.x, y: rect.y + h, w: rect.w, h: rect.h - h }, out);
  }
}

function layout(data: readonly TreemapDatum[]): Tile[] {
  const sorted = [...data].sort((a, b) => b.questionCount - a.questionCount);
  const out: Tile[] = [];
  split(sorted, { x: 0, y: 0, w: 100, h: 100 }, out);
  return out;
}

/** 缺口 0 → 薄荷绿；缺口渐大 → 奶油黄过渡珊瑚橙（与背景混合，兼顾暗色护眼） */
function gapBackground(gap: number): string {
  if (gap <= 0) return "color-mix(in oklab, var(--riso-mint) 36%, var(--surface))";
  const ratio = Math.min(1, gap / 0.25);
  const tint = `color-mix(in oklab, var(--riso-coral) ${Math.round(
    20 + ratio * 62,
  )}%, var(--riso-butter))`;
  return `color-mix(in oklab, ${tint} 62%, var(--surface))`;
}

export function ModuleTreemap({
  data,
  height = 260,
  ariaLabel,
}: ModuleTreemapProps) {
  const tiles = layout(data);
  const sum = total(data);

  return (
    <div
      role="img"
      aria-label={
        ariaLabel ??
        `六模块题库量 Treemap，合计 ${sum} 题；颜色越深缺口越大`
      }
      className="relative w-full overflow-hidden rounded-card border-2 border-line-strong shadow-card-sm"
      style={{ height }}
    >
      {tiles.map((tile) => {
        const gapPt = tile.datum.gap * 100;
        const showDetails = tile.w >= 20 && tile.h >= 34;
        return (
          <div
            key={tile.datum.name}
            className="absolute overflow-hidden border border-line-strong p-2.5"
            style={{
              left: `${tile.x}%`,
              top: `${tile.y}%`,
              width: `${tile.w}%`,
              height: `${tile.h}%`,
              backgroundColor: gapBackground(tile.datum.gap),
            }}
            title={`${tile.datum.name}：题库 ${tile.datum.questionCount} 题，覆盖 ${formatPercent(
              tile.datum.coverage,
              1,
            )}，缺口 ${gapPt <= 0 ? "0（达标）" : `${gapPt.toFixed(1)}pt`}`}
          >
            <div
              data-treemap-label
              className="w-fit max-w-full rounded-control border-[1.5px] border-line-strong bg-surface px-2.5 py-1 shadow-control"
            >
              <p
                className={cn(
                  "truncate text-[12px] font-bold text-ink",
                  showDetails ? undefined : "text-2xs",
                )}
              >
                {tile.datum.name}
              </p>
              {showDetails ? (
                <>
                  <p className="mt-0.5 font-mono text-2xs num text-muted">
                    覆盖 {formatPercent(tile.datum.coverage, 1)}
                  </p>
                  <p className="font-mono text-2xs num text-subtle">
                    {gapPt <= 0 ? "缺口 0 · 达标" : `缺口 ${gapPt.toFixed(1)}pt`}
                  </p>
                </>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}
