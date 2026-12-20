"use client";

import Link from "next/link";
import { Fragment, useMemo, useState } from "react";
import {
  ArrowRight,
  BookOpenText,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  XCircle,
} from "lucide-react";
import type { ShenlunMicroDrillSkillKind } from "@kg/db";
import { shenlunPaperProvinceDisplay } from "@/lib/shenlun2-types";
import { cn } from "@/lib/cn";

export interface PointHuntCandidate {
  id: string;
  quote: string;
  materialLabel: string;
  paragraphText: string;
  isPoint: boolean;
  roleLabel: string;
  note: string;
}

export interface PointHuntDrillQuestion {
  questionKey: string;
  paperId: string;
  year: number;
  province: "jiangsu-a" | "zhejiang-a" | "guangdong";
  title: string;
  questionType: string;
  promptSummary: string;
  isRecollection?: boolean;
  candidates: readonly PointHuntCandidate[];
}

export type GongwenFormatElementKey =
  | "title"
  | "salutation"
  | "signature"
  | "date";

export interface GongwenFormatDrillItem {
  id: string;
  questionKey: string;
  paperId: string;
  year: number;
  province: "jiangsu-a" | "zhejiang-a" | "guangdong";
  source: string;
  title: string;
  wordLimitLabel: string;
  prompt: string;
  requirements: readonly string[];
  genre: string;
  requiredElements: readonly GongwenFormatElementKey[];
  explanation: string;
  lessonHref: string;
}

export type RecordMicroDrillFn = (params: {
  skillKind: ShenlunMicroDrillSkillKind;
  totalCount: number;
  correctCount: number;
  payload?: Record<string, unknown>;
}) => void;

function renderQuoteInParagraph(paragraphText: string, quote: string) {
  if (!paragraphText || !quote) {
    return <span>「{quote}」</span>;
  }
  const idx = paragraphText.indexOf(quote);
  if (idx < 0) {
    return (
      <>
        <span className="text-muted">{paragraphText}</span>
        <span className="mt-1 block font-semibold text-ink">
          待判句：「{quote}」
        </span>
      </>
    );
  }
  const before = paragraphText.slice(0, idx);
  const after = paragraphText.slice(idx + quote.length);
  return (
    <Fragment>
      {before ? <span className="text-muted">{before}</span> : null}
      <mark className="rounded bg-riso-butter/70 px-1 py-0.5 font-semibold text-riso-ink">
        {quote}
      </mark>
      {after ? <span className="text-muted">{after}</span> : null}
    </Fragment>
  );
}

export function PointHuntDrillPanel({
  items,
  doneSet,
  onMarkDone,
  onRecordRun,
}: {
  items: readonly PointHuntDrillQuestion[];
  doneSet: ReadonlySet<string>;
  onMarkDone: (id: string) => void;
  onRecordRun: RecordMicroDrillFn;
}) {
  const [idx, setIdx] = useState(0);
  const [pickedIds, setPickedIds] = useState<string[]>([]);
  const [revealed, setRevealed] = useState(false);

  const safeIdx = items.length > 0 ? idx % items.length : 0;
  const active = items[safeIdx];
  const truePointIds = useMemo(
    () =>
      active
        ? active.candidates.filter((c) => c.isPoint).map((c) => c.id)
        : [],
    [active],
  );

  if (!active) {
    return (
      <div className="riso-sheet p-5 text-xs text-muted">
        当前省份筛选下暂无可用的句级找点模型题，请切换上方省份筛选。
      </div>
    );
  }

  const drillId = `point-hunt:${active.questionKey}`;
  const isDone = doneSet.has(drillId);
  const hitCount = pickedIds.filter((id) => truePointIds.includes(id)).length;
  const wrongPickCount = pickedIds.filter(
    (id) => !truePointIds.includes(id),
  ).length;
  const trapCount = active.candidates.length - truePointIds.length;

  const goTo = (next: number) => {
    setIdx((next + items.length) % items.length);
    setPickedIds([]);
    setRevealed(false);
  };

  const toggle = (id: string) => {
    if (revealed) return;
    setPickedIds((cur) =>
      cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id],
    );
  };

  const qid = active.questionKey.split("/")[1] ?? "q1";

  return (
    <article className="riso-sheet space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-2xs">
          <span className="num font-mono font-bold text-ink">
            {safeIdx + 1} / {items.length}
          </span>
          <span className="rounded-full border border-line-strong/30 bg-riso-mint/55 px-2 py-0.5 font-bold text-riso-ink">
            {active.year}{" "}
            {shenlunPaperProvinceDisplay(active.province, active.paperId)} ·{" "}
            {active.questionType}
          </span>
          {active.isRecollection ? (
            <span className="rounded-full bg-warning/15 px-2 py-0.5 font-semibold text-warning">
              回忆重构参考卷
            </span>
          ) : null}
          {isDone ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-positive/15 px-2 py-0.5 font-semibold text-positive">
              <CheckCircle2 className="size-3" aria-hidden />
              已练过
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => goTo(safeIdx - 1)}
            aria-label="上一题"
            className="riso-tool tap-compact inline-flex size-8 items-center justify-center text-ink hover:bg-surface-2"
          >
            <ChevronLeft className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => goTo(safeIdx + 1)}
            aria-label="下一题"
            className="riso-tool tap-compact inline-flex size-8 items-center justify-center text-ink hover:bg-surface-2"
          >
            <ChevronRight className="size-4" aria-hidden />
          </button>
        </div>
      </div>

      <div className="space-y-1.5 rounded-control border border-line bg-surface-2/70 p-3.5">
        <h3 className="text-sm font-bold text-ink">{active.title}</h3>
        <p className="text-xs leading-6 text-muted">{active.promptSummary}</p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <p className="font-semibold text-mark">
          结合完整自然段语境，点选出全部【真正采分点】，避开【背景/举例/过程干扰】：
        </p>
        <span className="text-2xs text-subtle">
          本题共 {active.candidates.length} 处待判句段（采分点与陷阱数量不固定）
        </span>
      </div>

      <div className="space-y-2.5">
        {active.candidates.map((cand) => {
          const picked = pickedIds.includes(cand.id);
          const hit = revealed && cand.isPoint && picked;
          const missed = revealed && cand.isPoint && !picked;
          const trapPicked = revealed && !cand.isPoint && picked;
          return (
            <button
              key={cand.id}
              type="button"
              disabled={revealed}
              aria-pressed={picked}
              onClick={() => toggle(cand.id)}
              className={cn(
                "tap-control flex w-full flex-col gap-2 rounded-control border p-3.5 text-left text-xs transition-colors",
                !revealed &&
                  (picked
                    ? "border-line-strong bg-riso-butter/30 text-ink"
                    : "border-line bg-surface text-ink hover:bg-surface-2"),
                hit && "border-positive bg-positive/10 text-ink",
                missed && "border-warning bg-warning/10 text-ink",
                trapPicked && "border-negative bg-negative/10 text-ink",
                revealed &&
                  !cand.isPoint &&
                  !picked &&
                  "border-line bg-surface text-muted opacity-75",
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-2xs font-semibold text-subtle">
                  <BookOpenText className="size-3" aria-hidden />
                  {cand.materialLabel} · 完整自然段语境
                </span>
                {!revealed && picked ? (
                  <span className="shrink-0 rounded-full bg-riso-butter px-2 py-0.5 text-2xs font-bold text-riso-ink">
                    已圈为采分点
                  </span>
                ) : null}
                {revealed ? (
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2 py-0.5 text-2xs font-bold",
                      hit && "bg-positive/20 text-positive",
                      missed && "bg-warning/25 text-warning",
                      trapPicked && "bg-negative/20 text-negative",
                      !cand.isPoint && !picked && "bg-surface-2 text-subtle",
                    )}
                  >
                    {hit
                      ? `✓ 采分点 · ${cand.roleLabel}`
                      : missed
                        ? `漏选 · ${cand.roleLabel}`
                        : trapPicked
                          ? `误选陷阱 · ${cand.roleLabel}`
                          : `干扰项 · ${cand.roleLabel}`}
                  </span>
                ) : null}
              </div>

              <p className="leading-6">
                {renderQuoteInParagraph(cand.paragraphText, cand.quote)}
              </p>

              {revealed ? (
                <p className="rounded bg-surface/80 px-2.5 py-1.5 text-2xs leading-5 text-muted">
                  判别依据：{cand.note}
                </p>
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
        <Link
          href={`/shenlun/q/${active.paperId}/${qid}?returnTo=/shenlun/drills?tab=point-hunt`}
          className="inline-flex items-center gap-1 text-xs font-semibold text-mark hover:underline"
        >
          进双栏工作台完整写这道题
          <ArrowRight className="size-3.5" aria-hidden />
        </Link>

        {!revealed ? (
          <button
            type="button"
            disabled={pickedIds.length === 0}
            onClick={() => {
              setRevealed(true);
              onMarkDone(drillId);
              const totalChoices = active.candidates.length;
              const correctChoices =
                hitCount + (trapCount - wrongPickCount);
              onRecordRun({
                skillKind: "trap-hunt",
                totalCount: totalChoices,
                correctCount: correctChoices,
                payload: {
                  tab: "point-hunt",
                  questionKey: active.questionKey,
                  hitCount,
                  truePoints: truePointIds.length,
                  wrongPickCount,
                },
              });
            }}
            className="riso-pill tap-control bg-riso-butter px-5 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral disabled:opacity-45"
          >
            <Sparkles className="mr-1 inline size-3.5" aria-hidden />
            提交比对（已圈 {pickedIds.length} 句）
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <span className="num text-xs font-bold text-ink">
              命中 {hitCount}/{truePointIds.length} 个采分点
              {wrongPickCount > 0
                ? ` · 误选 ${wrongPickCount} 个陷阱`
                : " · 零误选！"}
            </span>
            <button
              type="button"
              onClick={() => goTo(safeIdx + 1)}
              className="riso-pill tap-control bg-riso-mint px-4 py-1.5 text-xs font-bold text-riso-ink hover:bg-riso-butter"
            >
              下一题 →
            </button>
          </div>
        )}
      </div>
    </article>
  );
}

const FORMAT_ELEM_LABELS: ReadonlyArray<{
  key: GongwenFormatElementKey;
  label: string;
}> = [
  { key: "title", label: "居中标题" },
  { key: "salutation", label: "顶格称谓" },
  { key: "signature", label: "右下发文单位/署名" },
  { key: "date", label: "右下成文日期" },
];

export function GongwenFormatDrillPanel({
  items,
  doneSet,
  onMarkDone,
  onRecordRun,
}: {
  items: readonly GongwenFormatDrillItem[];
  doneSet: ReadonlySet<string>;
  onMarkDone: (id: string) => void;
  onRecordRun: RecordMicroDrillFn;
}) {
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<GongwenFormatElementKey[]>([]);
  const [confirmNoFormat, setConfirmNoFormat] = useState(false);
  const [revealed, setRevealed] = useState(false);

  const safeIdx = items.length > 0 ? idx % items.length : 0;
  const active = items[safeIdx];

  const isExact = useMemo(() => {
    if (!active) return false;
    const a = [...picked].sort();
    const b = [...active.requiredElements].sort();
    return a.length === b.length && a.every((v, i) => v === b[i]);
  }, [active, picked]);

  if (!active) {
    return (
      <div className="riso-sheet p-5 text-xs text-muted">
        当前省份筛选下暂无公文格式真题，请切换上方省份筛选。
      </div>
    );
  }

  const isDone = doneSet.has(active.id);
  const canSubmit = picked.length > 0 || confirmNoFormat;

  const goTo = (next: number) => {
    setIdx((next + items.length) % items.length);
    setPicked([]);
    setConfirmNoFormat(false);
    setRevealed(false);
  };

  const toggle = (key: GongwenFormatElementKey) => {
    if (revealed) return;
    setConfirmNoFormat(false);
    setPicked((cur) =>
      cur.includes(key) ? cur.filter((x) => x !== key) : [...cur, key],
    );
  };

  const qid = active.questionKey.split("/")[1] ?? "q3";

  return (
    <article className="riso-sheet space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-2xs">
          <span className="num font-mono font-bold text-ink">
            {safeIdx + 1} / {items.length}
          </span>
          <span className="rounded-full border border-line-strong/30 bg-riso-butter px-2 py-0.5 font-bold text-riso-ink">
            {active.source}
          </span>
          <span className="rounded-full bg-surface-2 px-2 py-0.5 font-mono text-subtle">
            {active.wordLimitLabel}
          </span>
          {isDone ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-positive/15 px-2 py-0.5 font-semibold text-positive">
              <CheckCircle2 className="size-3" aria-hidden />
              已练过
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => goTo(safeIdx - 1)}
            aria-label="上一题"
            className="riso-tool tap-compact inline-flex size-8 items-center justify-center text-ink hover:bg-surface-2"
          >
            <ChevronLeft className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => goTo(safeIdx + 1)}
            aria-label="下一题"
            className="riso-tool tap-compact inline-flex size-8 items-center justify-center text-ink hover:bg-surface-2"
          >
            <ChevronRight className="size-4" aria-hidden />
          </button>
        </div>
      </div>

      <div className="space-y-2 rounded-control border border-line bg-surface-2/70 p-4">
        <p className="text-sm font-medium leading-6 text-ink">
          {active.prompt}
        </p>
        {active.requirements.length > 0 ? (
          <ul className="list-disc space-y-0.5 pl-4 text-xs text-muted">
            {active.requirements.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className="space-y-2">
        <p className="text-xs font-semibold text-mark">
          结合真题原题干，判断本题考场【必须书写】的格式要素：
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {FORMAT_ELEM_LABELS.map((el) => {
            const isPicked = picked.includes(el.key);
            const isReq = active.requiredElements.includes(el.key);
            return (
              <button
                key={el.key}
                type="button"
                disabled={revealed}
                aria-pressed={isPicked}
                onClick={() => toggle(el.key)}
                className={cn(
                  "tap-control flex items-center justify-between rounded-control border px-3.5 py-2.5 text-xs font-semibold transition-colors",
                  !revealed &&
                    (isPicked
                      ? "border-line-strong bg-riso-butter text-riso-ink"
                      : "border-line bg-surface text-ink hover:bg-surface-2"),
                  revealed &&
                    isReq &&
                    "border-positive bg-positive/12 text-ink",
                  revealed &&
                    !isReq &&
                    isPicked &&
                    "border-negative bg-negative/12 text-negative",
                  revealed &&
                    !isReq &&
                    !isPicked &&
                    "border-line bg-surface text-subtle",
                )}
              >
                <span>{el.label}</span>
                {revealed ? (
                  <span className="text-2xs">
                    {isReq ? "必写 ✓" : isPicked ? "多余 ✗" : "免写"}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {!revealed ? (
          <button
            type="button"
            aria-pressed={confirmNoFormat}
            onClick={() => {
              setPicked([]);
              setConfirmNoFormat((v) => !v);
            }}
            className={cn(
              "tap-compact mt-1 inline-flex items-center gap-1.5 rounded-control border px-3 py-1.5 text-xs font-semibold transition-colors",
              confirmNoFormat
                ? "border-line-strong bg-riso-butter text-riso-ink"
                : "border-dashed border-line bg-surface text-muted hover:text-ink",
            )}
          >
            本题属于「局部主要内容 / 谈思路」，四项均免写（直入正文）
          </button>
        ) : null}
      </div>

      {!revealed ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href={`/shenlun/q/${active.paperId}/${qid}?returnTo=/shenlun/drills?tab=gongwen-format`}
            className="text-xs font-semibold text-mark hover:underline"
          >
            去双栏工作台写这道真题 →
          </Link>
          <button
            type="button"
            disabled={!canSubmit}
            onClick={() => {
              setRevealed(true);
              onMarkDone(active.id);
              const correctFlags = FORMAT_ELEM_LABELS.filter((el) => {
                const isReq = active.requiredElements.includes(el.key);
                const isPicked = picked.includes(el.key);
                return isReq === isPicked;
              }).length;
              onRecordRun({
                skillKind: "gongwen-format",
                totalCount: 4,
                correctCount: correctFlags,
                payload: {
                  tab: "gongwen-format",
                  questionKey: active.questionKey,
                  exact: isExact,
                },
              });
            }}
            className="riso-pill tap-control bg-riso-butter px-5 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral disabled:opacity-45"
          >
            提交格式判定
          </button>
        </div>
      ) : (
        <div className="space-y-2.5 rounded-control border border-line bg-surface-2/70 p-4 text-xs leading-6">
          <p className="flex items-center gap-1.5 font-bold">
            {isExact ? (
              <CheckCircle2 className="size-4 text-positive" aria-hidden />
            ) : (
              <XCircle className="size-4 text-negative" aria-hidden />
            )}
            <span className={isExact ? "text-positive" : "text-negative"}>
              {isExact ? "完全精准！" : "有偏差"} · {active.genre}
            </span>
          </p>
          <p className="text-ink">{active.explanation}</p>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href={active.lessonHref}
                className="font-semibold text-mark hover:underline"
              >
                回看对应公文方法课 →
              </Link>
              <Link
                href={`/shenlun/q/${active.paperId}/${qid}?returnTo=/shenlun/drills?tab=gongwen-format`}
                className="font-semibold text-accent hover:underline"
              >
                进工作台实战本题 →
              </Link>
            </div>
            <button
              type="button"
              onClick={() => goTo(safeIdx + 1)}
              className="riso-pill tap-control bg-riso-mint px-4 py-1.5 text-xs font-bold text-riso-ink hover:bg-riso-butter"
            >
              下一题 →
            </button>
          </div>
        </div>
      )}
    </article>
  );
}
