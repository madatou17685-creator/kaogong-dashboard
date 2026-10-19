import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/cn";

interface Token {
  name: string;
  variable: string;
  value: string;
  composite?: boolean;
}

const TOKENS: Token[] = [
  {
    name: "canvas",
    variable: "--canvas",
    value: "深 #0A0A0A / 浅 #FAFAFA",
  },
  {
    name: "surface",
    variable: "--surface",
    value: "深 #111111 / 浅 #FFFFFF",
  },
  {
    name: "surface-2",
    variable: "--surface-2",
    value: "深 #161616 / 浅 #F4F4F5",
  },
  {
    name: "line",
    variable: "--line",
    value: "深 white 8% / 浅 black 8%",
  },
  {
    name: "ink",
    variable: "--ink",
    value: "深 #EDEDED / 浅 #18181B",
  },
  {
    name: "muted",
    variable: "--muted",
    value: "深 #A1A1AA / 浅 #52525B",
  },
  {
    name: "subtle",
    variable: "--subtle",
    value: "深 #71717A / 浅 #71717A",
  },
  {
    name: "accent",
    variable: "--accent",
    value: "深 #2DD4BF / 浅 #0D9488",
  },
  {
    name: "positive",
    variable: "--positive",
    value: "深 #34D399 / 浅 #059669",
  },
  {
    name: "negative",
    variable: "--negative",
    value: "深 #F87171 / 浅 #DC2626",
  },
  {
    name: "warning",
    variable: "--warning",
    value: "深 #FBBF24 / 浅 #B45309",
  },
  {
    name: "line on surface",
    variable: "--line",
    value: "边框/分隔线在卡片上的效果",
    composite: true,
  },
];

const TYPE_SCALE = [
  { size: "text-xs", label: "12px" },
  { size: "text-[13px]", label: "13px" },
  { size: "text-sm", label: "14px" },
  { size: "text-base", label: "16px" },
  { size: "text-xl", label: "20px" },
  { size: "text-[28px]", label: "28px" },
  { size: "text-4xl", label: "36px" },
];

function Swatch({ token }: { token: Token }) {
  return (
    <div className="min-w-0 rounded-card border border-line bg-surface p-3">
      <div
        className={cn(
          "mb-3 h-12 rounded-[6px] border border-line",
          token.composite && "flex items-center bg-surface p-2",
        )}
        style={
          token.composite ? undefined : { backgroundColor: `var(${token.variable})` }
        }
      >
        {token.composite ? (
          <div className="h-2 w-full rounded-[2px] bg-line" />
        ) : null}
      </div>
      <div className="break-words font-mono text-xs text-ink">{token.name}</div>
      <div className="mt-1 break-words text-[11px] leading-4 text-subtle">
        {token.value}
      </div>
    </div>
  );
}

export default function ThemePreviewPage() {
  return (
    <main className="min-h-screen bg-canvas px-4 py-8 text-ink md:px-10 md:py-12">
      <div className="mx-auto max-w-5xl space-y-10">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.18em] text-accent">
              Design tokens
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight">
              设计令牌预览
            </h1>
            <p className="mt-2 text-sm text-muted">
              临时页面，用于检查深色 / 浅色两套变量。T3.6 后删除。
            </p>
          </div>
          <ThemeToggle />
        </header>

        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h2 className="text-lg font-semibold">颜色</h2>
            <p className="hidden font-mono text-xs text-subtle sm:block">
              @theme → bg-surface / text-ink / border-line
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {TOKENS.map((token) => (
              <Swatch key={`${token.name}-${token.variable}`} token={token} />
            ))}
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-lg font-semibold">字号阶梯</h2>
          <div className="rounded-card border border-line bg-surface p-5">
            <div className="space-y-3">
              {TYPE_SCALE.map((item) => (
                <div
                  key={item.label}
                  className="flex items-baseline justify-between gap-4 border-b border-line pb-3 last:border-0 last:pb-0"
                >
                  <span className={cn(item.size, "font-medium")}>
                    行测学习数据 · {item.label}
                  </span>
                  <span className="font-mono text-[11px] text-subtle">
                    {item.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-lg font-semibold">卡片 · 数字 · 按钮</h2>
          <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
            <div className="rounded-card border border-line bg-surface p-5">
              <p className="text-xs text-muted">预测分 · 报告口径</p>
              <p className="mt-2 text-4xl font-semibold tabular-nums tracking-tight">
                68.29
              </p>
              <p className="mt-2 text-xs text-subtle">n=305 · 国考行政执法类</p>
              <div className="mt-4 h-px bg-line" />
              <p className="mt-3 text-sm text-positive">+1.55 pt 较上次</p>
            </div>

            <div className="space-y-4 rounded-card border border-line bg-surface p-5">
              <div>
                <p className="text-sm font-medium">按钮</p>
                <p className="mt-1 text-xs text-subtle">
                  主按钮用 accent；次按钮用边框 + surface。
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  className="rounded-card bg-accent px-4 py-2 text-sm font-medium text-[#0A0A0A] transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  开始练习
                </button>
                <button
                  type="button"
                  className="rounded-card border border-line bg-surface-2 px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  查看详情
                </button>
              </div>
              <div className="rounded-card border border-line bg-surface-2 p-3">
                <p className="text-xs text-muted">错题负债</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-negative">
                  26.28%
                </p>
              </div>
            </div>
          </div>
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
          <p className="text-xs text-subtle">仅本机 · 127.0.0.1</p>
          <p className="font-mono text-[11px] text-subtle">
            radius-card 0.75rem · tabular-nums
          </p>
        </footer>
      </div>
    </main>
  );
}
