"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import { ArrowUpRight, BookOpen, Calculator, X } from "lucide-react";
import { resolveKeypointTutorialLink } from "@kg/tutorial/keypoint-links";
import { cn } from "@/lib/cn";
import type {
  KeypointDrawerItem,
  KeypointSibling,
  KeypointTrendPoint,
} from "@/lib/keypoint-drawer";
import { EMPTY, formatIndex, formatPercent } from "@/lib/format";

interface KeypointDrawerValue {
  openId: number | null;
  byId: Map<number, KeypointDrawerItem>;
  open: (keypointId: number) => void;
  close: () => void;
  switchTo: (keypointId: number) => void;
}

const KeypointDrawerContext = createContext<KeypointDrawerValue | null>(null);

/**
 * 抽屉 Provider（T4.4）。
 *
 * 数据在 Server Component 里按全部叶子预算好，这里只建一次 Map；
 * 打开、切换兄弟考点都只改 openId，不发请求。
 */
export function KeypointDrawerProvider({
  items,
  children,
}: {
  items: readonly KeypointDrawerItem[];
  children: ReactNode;
}) {
  const [openId, setOpenId] = useState<number | null>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const openIdRef = useRef<number | null>(null);

  useEffect(() => {
    openIdRef.current = openId;
  }, [openId]);

  const byId = useMemo(
    () => new Map(items.map((item) => [item.keypointId, item])),
    [items],
  );

  // 支持从 /overview、/plan 通过 ?kp=<keypointId> 直达展开抽屉
  useEffect(() => {
    if (typeof window === "undefined") return;
    const raw = new URLSearchParams(window.location.search).get("kp");
    if (!raw) return;
    const parsedId = Number(raw);
    if (Number.isInteger(parsedId) && byId.has(parsedId)) {
      const frame = window.requestAnimationFrame(() => setOpenId(parsedId));
      return () => window.cancelAnimationFrame(frame);
    }
  }, [byId]);

  const open = useCallback((keypointId: number) => {
    if (openIdRef.current === null) {
      restoreFocusRef.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
    }
    setOpenId(keypointId);
  }, []);

  const close = useCallback(() => setOpenId(null), []);

  const switchTo = useCallback((keypointId: number) => {
    setOpenId(keypointId);
  }, []);

  const value = useMemo(
    () => ({ openId, byId, open, close, switchTo }),
    [openId, byId, open, close, switchTo],
  );

  return (
    <KeypointDrawerContext.Provider value={value}>
      {children}
      <KeypointDrawerPanel restoreFocusRef={restoreFocusRef} />
    </KeypointDrawerContext.Provider>
  );
}

/**
 * 铺满整行的按钮。
 *
 * 按钮本身**不能**是 position:relative，否则 after:inset-0 只覆盖按钮盒。
 * 定位上下文由 DataTable 的 `<tr class="relative">` 提供，伪元素才能盖住整行。
 */
export function KeypointRowTrigger({
  keypointId,
  name,
  children,
}: {
  keypointId: number;
  name: string;
  children: ReactNode;
}) {
  const ctx = useContext(KeypointDrawerContext);
  const active = ctx?.openId === keypointId;

  return (
    <button
      type="button"
      tabIndex={0}
      aria-label={`查看考点详情：${name}`}
      aria-haspopup="dialog"
      aria-expanded={active}
      aria-controls="keypoint-drawer"
      onClick={() => ctx?.open(keypointId)}
      className={cn(
        "block w-full rounded-control px-1 py-0.5 text-left",
        "after:absolute after:inset-0 after:content-['']",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
        active ? "bg-riso-butter/35" : undefined,
      )}
    >
      {children}
    </button>
  );
}

function KeypointDrawerPanel({
  restoreFocusRef,
}: {
  restoreFocusRef: React.RefObject<HTMLElement | null>;
}) {
  const ctx = useContext(KeypointDrawerContext);
  const panelRef = useRef<HTMLElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  const openId = ctx?.openId ?? null;
  const isOpen = openId !== null;
  const item = openId === null ? null : ctx?.byId.get(openId) ?? null;

  // 打开时锁定页面滚动；关闭或卸载时恢复原值。
  useEffect(() => {
    if (!isOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [isOpen]);

  // 打开后焦点移到关闭按钮；关闭后回到触发行。
  useEffect(() => {
    if (isOpen) {
      closeRef.current?.focus();
      return;
    }
    const target = restoreFocusRef.current;
    restoreFocusRef.current = null;
    if (target?.isConnected) target.focus();
  }, [isOpen, restoreFocusRef]);

  // 抽屉内切换考点：如果原焦点所在的兄弟按钮被新列表移除，
  // 把焦点收回抽屉，避免 Tab 跑回背后的页面。
  const previousOpenIdRef = useRef<number | null>(null);
  useEffect(() => {
    if (isOpen && previousOpenIdRef.current !== openId) {
      const active = document.activeElement;
      if (panelRef.current && (!active || !panelRef.current.contains(active))) {
        panelRef.current.focus();
      }
    }
    previousOpenIdRef.current = openId;
  }, [openId, isOpen]);

  // Esc 关闭 + Tab 焦点循环。
  useEffect(() => {
    if (!isOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        ctx?.close();
        return;
      }
      if (event.key !== "Tab") return;

      const root = panelRef.current;
      if (!root) return;
      const focusables = Array.from(
        root.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter(
        (element) =>
          element.offsetParent !== null || element === document.activeElement,
      );
      if (focusables.length === 0) {
        event.preventDefault();
        root.focus();
        return;
      }

      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      const current = document.activeElement;
      if (!root.contains(current) || current === root) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }
      if (event.shiftKey) {
        if (current === first) {
          event.preventDefault();
          last.focus();
        }
      } else if (current === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isOpen, ctx]);

  return (
    <>
      <div
        aria-hidden
        onClick={() => ctx?.close()}
        className={cn(
          "fixed inset-0 z-40 bg-scrim transition-opacity duration-200",
          isOpen
            ? "opacity-100"
            : "pointer-events-none opacity-0",
        )}
      />

      <aside
        id="keypoint-drawer"
        ref={panelRef}
        role={isOpen ? "dialog" : undefined}
        aria-modal={isOpen ? true : undefined}
        aria-labelledby="keypoint-drawer-title"
        aria-hidden={!isOpen}
        inert={!isOpen}
        tabIndex={-1}
        className={cn(
          "fixed inset-y-0 right-0 z-50 flex h-dvh w-[min(92vw,480px)] flex-col",
          "border-l-2 border-line-strong bg-surface shadow-card",
          "transition-transform duration-200 ease-out motion-reduce:transition-none",
          isOpen ? "translate-x-0" : "translate-x-full",
        )}
      >
        <header className="flex items-start justify-between gap-3 border-b-2 border-line bg-surface-2/60 px-6 py-5">
          <div className="min-w-0">
            <h2
              id="keypoint-drawer-title"
              aria-live="polite"
              className="break-words font-display text-xl font-bold tracking-tight text-ink"
            >
              {item?.name ?? "考点详情"}
            </h2>
            <p className="mt-1 break-words font-mono text-xs leading-5 text-subtle">
              {item ? item.path : null}
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            aria-label="关闭考点详情"
            onClick={() => ctx?.close()}
            className="riso-pill shrink-0 flex size-8 items-center justify-center bg-surface text-ink hover:bg-riso-butter hover:text-riso-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <X className="size-4" aria-hidden />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-5">
          {item ? (
            <div className="space-y-6">
              <Stats item={item} />
              <TrendSection trend={item.trend} />
              <ChildrenSection item={item} />
              <SiblingsSection
                siblings={item.siblings}
                onSwitch={(id) => ctx?.switchTo(id)}
              />
              <WrongSection item={item} />
              <AdviceSection advice={item.advice} item={item} />
            </div>
          ) : isOpen ? (
            <p className="text-sm text-muted">暂未找到该考点的详细数据。</p>
          ) : null}
        </div>
      </aside>
    </>
  );
}

function Stats({ item }: { item: KeypointDrawerItem }) {
  const gapPt = item.gap * 100;

  return (
    <section aria-label="考点数字">
      <dl className="grid grid-cols-3 gap-[2px] overflow-hidden rounded-card border-2 border-line-strong bg-line shadow-card-sm">
        <Stat label="已答题数" hint="报告口径">
          <span
            className={cn(
              "num",
              item.lowSample ? "text-subtle" : "text-ink",
            )}
          >
            {item.n}
          </span>
          {item.lowSample ? (
            <span className="mt-1 block text-2xs text-subtle">
              样本不足
            </span>
          ) : null}
        </Stat>
        <Stat label="正确率" hint="已答为分母">
          <span className="num text-ink">
            {formatPercent(item.rawAccuracy, 1)}
          </span>
        </Stat>
        <Stat label="平滑正确率" hint="小样本纠偏">
          <span className="num text-ink">
            {formatPercent(item.shrunkAccuracy, 1)}
          </span>
        </Stat>
        <Stat label="缺口" hint={`目标 ${formatPercent(item.target, 0)}`}>
          <span
            className={cn(
              "num",
              gapPt <= 0 ? "text-positive" : "text-negative",
            )}
          >
            {gapPt <= 0 ? "达标" : `${gapPt.toFixed(1)}pt`}
          </span>
        </Stat>
        <Stat label="覆盖" hint={`${item.n} / ${item.q}`}>
          <span className="num text-ink">
            {formatPercent(item.coverage, 2)}
          </span>
        </Stat>
        <Stat label="优先级指数">
          <span
            className="font-mono num text-muted"
            title="排序指数，不是提分预测"
          >
            {formatIndex(item.roi)}
          </span>
        </Stat>
      </dl>
      <p className="mt-2 text-xs leading-4 text-subtle">
        {item.priorFrom
          ? `平滑基准参考 ${item.priorFrom}（已答 ${item.priorN ?? "—"} 题）`
          : "平滑基准参考默认 60%（上级考点样本不足 30 题）"}
      </p>
    </section>
  );
}

function Stat({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="bg-surface px-3.5 py-3">
      <dt className="text-2xs font-medium text-subtle">{label}</dt>
      <dd className="mt-0.5 text-sm font-bold">{children}</dd>
      {hint ? (
        <p className="mt-0.5 text-2xs leading-4 text-subtle">{hint}</p>
      ) : null}
    </div>
  );
}

function DrawerSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="border-t-2 border-line pt-5">
      <h3 className="font-display text-sm font-bold text-ink">{title}</h3>
      <div className="mt-2.5">{children}</div>
    </section>
  );
}

function TrendSection({ trend }: { trend: readonly KeypointTrendPoint[] }) {
  const latest = trend[trend.length - 1];

  return (
    <DrawerSection title="走势">
      {trend.length === 0 ? (
        <p className="rounded-card border-2 border-line-strong bg-surface-2 px-3 py-4 text-xs leading-5 text-muted">
          暂无快照数据；完成一次报告快照同步后生成走势。
        </p>
      ) : trend.length === 1 && latest ? (
        <>
          <div className="relative flex h-24 items-center justify-center rounded-card border-2 border-line-strong bg-surface-2">
            <span
              className="size-3 rounded-full border-2 border-line-strong bg-riso-coral"
              title={`${latest.date}：n=${latest.n}，正确率 ${formatPercent(
                latest.rawAccuracy,
                1,
              )}`}
            />
            <span className="absolute left-3 top-2 font-mono text-2xs num text-subtle">
              {latest.date}
            </span>
            <span className="absolute bottom-2 right-3 font-mono text-2xs num text-subtle">
              n={latest.n} · {formatPercent(latest.rawAccuracy, 1)}
            </span>
          </div>
          <p className="mt-2 text-xs leading-4 text-subtle">
            仅 1 个快照，趋势将在后续同步中积累。
          </p>
        </>
      ) : (
        <>
          <TrendLine trend={trend} />
          <p className="mt-2 text-xs leading-4 text-subtle">
            共 {trend.length} 个快照：{trend[0]?.date} → {latest?.date}
          </p>
        </>
      )}
    </DrawerSection>
  );
}

function TrendLine({ trend }: { trend: readonly KeypointTrendPoint[] }) {
  const pts = trend
    .map((point, index) => ({ ...point, index }))
    .filter((point) => point.rawAccuracy !== null);
  if (pts.length === 0) {
    return (
      <p className="rounded-card border-2 border-line-strong bg-surface-2 px-3 py-4 text-xs text-muted">
        快照存在，但没有可用的正确率。
      </p>
    );
  }

  const width = 100;
  const height = 40;
  const x = (index: number) =>
    trend.length <= 1 ? width / 2 : 4 + (index / (trend.length - 1)) * 92;
  const y = (accuracy: number) => 36 - Math.min(1, Math.max(0, accuracy)) * 32;

  return (
    <div className="rounded-card border-2 border-line-strong bg-surface-2 px-2 py-3">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="h-24 w-full"
        role="img"
        aria-label={`考点正确率走势，共 ${pts.length} 个快照`}
      >
        {pts.length > 1 ? (
          <polyline
            points={pts
              .map((point) => `${x(point.index)},${y(point.rawAccuracy!)}`)
              .join(" ")}
            fill="none"
            stroke="var(--riso-coral)"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
          />
        ) : null}
        {pts.map((point) => (
          <circle
            key={`${point.capturedAt}-${point.index}`}
            cx={x(point.index)}
            cy={y(point.rawAccuracy!)}
            r="1.8"
            fill="var(--riso-coral)"
            stroke="var(--line-strong)"
            strokeWidth="0.8"
          >
            <title>
              {point.date}：n={point.n}，正确率{" "}
              {formatPercent(point.rawAccuracy, 1)}
            </title>
          </circle>
        ))}
      </svg>
    </div>
  );
}

function ChildrenSection({ item }: { item: KeypointDrawerItem }) {
  if (item.children.length === 0) return null;
  return (
    <DrawerSection title="子考点">
      <ul className="divide-y divide-line rounded-card border-2 border-line-strong bg-surface-2/40">
        {item.children.map((child) => (
          <li
            key={child.keypointId}
            className="px-3.5 py-2 text-xs font-medium text-ink"
          >
            {child.name}
          </li>
        ))}
      </ul>
    </DrawerSection>
  );
}

function SiblingsSection({
  siblings,
  onSwitch,
}: {
  siblings: readonly KeypointSibling[];
  onSwitch: (keypointId: number) => void;
}) {
  return (
    <DrawerSection title="同模块其他薄弱考点 Top3">
      {siblings.length === 0 ? (
        <p className="text-xs text-muted">同模块暂无已答满 10 题的其他考点。</p>
      ) : (
        <ul className="space-y-2">
          {siblings.map((sibling) => (
            <li key={sibling.keypointId}>
              <button
                type="button"
                onClick={() => onSwitch(sibling.keypointId)}
                className="flex w-full items-center justify-between gap-3 rounded-control border-2 border-line-strong bg-surface px-3.5 py-2 text-left text-xs font-medium shadow-control transition-[background-color,transform] duration-150 hover:-translate-x-px hover:-translate-y-px hover:bg-riso-butter/35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent motion-reduce:transition-none motion-reduce:hover:translate-x-0 motion-reduce:hover:translate-y-0"
              >
                <span className="min-w-0 truncate text-ink">
                  {sibling.name}
                </span>
                <span className="shrink-0 font-mono num text-subtle">
                  <span
                    className={
                      sibling.gap <= 0 ? "text-positive" : "text-negative"
                    }
                  >
                    {sibling.gap <= 0
                      ? "达标"
                      : `${(sibling.gap * 100).toFixed(1)}pt`}
                  </span>
                  <span className="mx-1">·</span>n={sibling.n}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </DrawerSection>
  );
}

function WrongSection({ item }: { item: KeypointDrawerItem }) {
  return (
    <DrawerSection title="相关错题">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-display text-xl font-bold num text-ink">
          {item.wrongCount}
          <span className="ml-1 font-sans text-xs font-normal text-muted">道</span>
        </p>
        <p className="text-xs leading-4 text-subtle">
          按考点层级匹配
          {item.wrongCount === 0 ? "；当前没有活跃错题。" : "。"}
        </p>
      </div>
    </DrawerSection>
  );
}

function AdviceSection({
  advice,
  item,
}: {
  advice: string;
  item: KeypointDrawerItem;
}) {
  const tutorial = resolveKeypointTutorialLink(item.path);
  const isDataAnalysis = item.module === "资料分析";

  return (
    <DrawerSection title="建议动作与训练入口">
      <p className="rounded-card border-2 border-line-strong bg-riso-butter/28 px-4 py-3 text-sm leading-6 text-ink">
        {advice || EMPTY}
      </p>
      {(tutorial || isDataAnalysis) ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {tutorial ? (
            <Link
              href={tutorial.href}
              className="riso-pill inline-flex items-center gap-1.5 bg-riso-butter px-3.5 py-1.5 text-xs font-bold text-riso-ink hover:bg-riso-coral focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <BookOpen className="size-3.5" aria-hidden />
              去教程补方法：{tutorial.label}
              <ArrowUpRight className="size-3" aria-hidden />
            </Link>
          ) : null}
          {isDataAnalysis ? (
            <Link
              href="/suansuan"
              className="riso-pill inline-flex items-center gap-1.5 bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-riso-mint hover:text-riso-ink"
            >
              <Calculator className="size-3.5" aria-hidden />
              资料分析高频速算练习
              <ArrowUpRight className="size-3" aria-hidden />
            </Link>
          ) : null}
        </div>
      ) : null}
      <p className="mt-2.5 text-xs leading-4 text-subtle">
        规则由缺口、样本量与原始正确率生成，不调用模型。
      </p>
    </DrawerSection>
  );
}
