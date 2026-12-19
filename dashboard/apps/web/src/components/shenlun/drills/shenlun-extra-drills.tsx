"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  XCircle,
} from "lucide-react";
import { shenlunPaperProvinceDisplay } from "@/lib/shenlun2-types";
import { cn } from "@/lib/cn";

export interface PointHuntCandidate {
  id: string;
  quote: string;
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
  candidates: readonly PointHuntCandidate[];
}

export function PointHuntDrillPanel({
  items,
  doneSet,
  onMarkDone,
}: {
  items: readonly PointHuntDrillQuestion[];
  doneSet: ReadonlySet<string>;
  onMarkDone: (id: string) => void;
}) {
  const [idx, setIdx] = useState(0);
  const [pickedIds, setPickedIds] = useState<string[]>([]);
  const [revealed, setRevealed] = useState(false);

  const active = items[idx % Math.max(1, items.length)];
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
        暂无可用的句级找点模型题。
      </div>
    );
  }

  const drillId = `point-hunt:${active.questionKey}`;
  const isDone = doneSet.has(drillId);
  const hitCount = pickedIds.filter((id) => truePointIds.includes(id)).length;
  const wrongPickCount = pickedIds.filter(
    (id) => !truePointIds.includes(id),
  ).length;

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
            {idx + 1} / {items.length}
          </span>
          <span className="rounded-full border border-line-strong/30 bg-riso-mint/55 px-2 py-0.5 font-bold text-riso-ink">
            {active.year}{" "}
            {shenlunPaperProvinceDisplay(active.province, active.paperId)} ·{" "}
            {active.questionType}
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
            onClick={() => goTo(idx - 1)}
            aria-label="上一题"
            className="riso-tool tap-compact inline-flex size-8 items-center justify-center text-ink hover:bg-surface-2"
          >
            <ChevronLeft className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => goTo(idx + 1)}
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

      <p className="text-xs font-semibold text-mark">
        以下句段均取自本题真实材料，请点选出全部【真正采分点】，避开【背景/故事/过程陷阱】：
      </p>

      <div className="space-y-2">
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
                "tap-control flex w-full flex-col gap-1.5 rounded-control border p-3 text-left text-xs transition-colors",
                !revealed &&
                  (picked
                    ? "border-line-strong bg-riso-butter/40 text-ink"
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
              <div className="flex items-start justify-between gap-2">
                <span className="leading-6">「{cand.quote}」</span>
                {!revealed && picked ? (
                  <span className="shrink-0 rounded-full bg-riso-butter px-2 py-0.5 text-2xs font-bold text-riso-ink">
                    已圈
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
              {revealed ? (
                <p className="text-2xs leading-5 text-muted">{cand.note}</p>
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
              {wrongPickCount > 0 ? ` · 误选 ${wrongPickCount} 个陷阱` : " · 零误选！"}
            </span>
            <button
              type="button"
              onClick={() => goTo(idx + 1)}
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

interface GongwenFormatCase {
  id: string;
  source: string;
  prompt: string;
  genre: string;
  requiredElements: readonly ("title" | "salutation" | "signature" | "date")[];
  explanation: string;
  lessonHref: string;
}

const GONGWEN_FORMAT_CASES: readonly GongwenFormatCase[] = [
  {
    id: "gwf-01",
    source: "2018 江苏 A Q3",
    prompt: "请以市民代表名义拟写一封致 W 市第一人民医院的感谢信（要求格式规范）。",
    genre: "感谢信（全格式）",
    requiredElements: ["title", "salutation", "signature", "date"],
    explanation: "正式信函且明示格式规范：标题（无书名号）+ 顶格称谓 + 右下角先署名后日期，四要素全写。",
    lessonHref: "/shenlun/learn/sl-12-gongwen-format",
  },
  {
    id: "gwf-02",
    source: "2024 广东县镇 Q2",
    prompt: "请草拟 Z 市推进“百千万工程”调研汇报的主要内容（梳理问题与对策建议，不超过 300 字）。",
    genre: "局部调研汇报（免头尾）",
    requiredElements: [],
    explanation: "看到「主要内容」即触发省格开关：免称谓、免客套寒暄、免落款日期，最多留极简一行短标题，直接写“一、存在问题 二、对策建议”。",
    lessonHref: "/shenlun/learn/sl-14-gongwen-matrix",
  },
  {
    id: "gwf-03",
    source: "2026 浙江 A Q2",
    prompt: "结合给定资料，围绕中国电力“扬帆出海”写一篇 600 字新闻短评。",
    genre: "新闻短评（仅标题）",
    requiredElements: ["title"],
    explanation: "新闻短评只需一行有观点锐度的居中标题，绝不写称谓与落款日期，正文须去掉“1.2.3.”编号叙议结合。",
    lessonHref: "/shenlun/learn/sl-15-zhejiang-short-review",
  },
  {
    id: "gwf-04",
    source: "2023 浙江 A Q1",
    prompt: "假设你是主持人，请拟写座谈会结束前对应届毕业生的即席发言稿。",
    genre: "发言稿 / 讲话稿（半格式）",
    requiredElements: ["title", "salutation"],
    explanation: "发言稿属于口头宣讲文体：写居中标题 + 顶格称谓（如“各位同学：”），无右下角落款与日期，结尾口语致谢即可。",
    lessonHref: "/shenlun/learn/sl-12-gongwen-format",
  },
  {
    id: "gwf-05",
    source: "2025 江苏 A Q3",
    prompt: "请为扬州市第三届大运河青年文创产业合作大会拟写一则简讯（不超过 250 字）。",
    genre: "新闻简讯（仅标题）",
    requiredElements: ["title"],
    explanation: "简讯是精炼新闻消息：仅写醒目新闻标题，正文“倒金字塔”导语直入成果亮点，无称谓无落款。",
    lessonHref: "/shenlun/learn/sl-14-gongwen-matrix",
  },
  {
    id: "gwf-06",
    source: "2023 江苏 A Q3",
    prompt: "请拟写一份“清风廉韵”微视频征集启事（要求格式完整规范）。",
    genre: "征集启事（全格式）",
    requiredElements: ["title", "salutation", "signature", "date"],
    explanation: "面向社会公开发布的启事/倡议书，在要求格式规范时需写齐标题、顶格称谓、发文单位与日期四要素。",
    lessonHref: "/shenlun/learn/sl-12-gongwen-format",
  },
  {
    id: "gwf-07",
    source: "2020 江苏 A Q3",
    prompt: "为“小巷总理”在基层主题展览起草一份展览提纲（不超过 400 字）。",
    genre: "提纲类（仅标题）",
    requiredElements: ["title"],
    explanation: "提纲、要点、简报类重在干货分层：仅留居中标题，不写落款日期，正文用前置提炼分板块呈现。",
    lessonHref: "/shenlun/learn/sl-13-gongwen-structure",
  },
  {
    id: "gwf-08",
    source: "2024 浙江 A Q2",
    prompt: "请为县农业农村局微信公众号写一篇展示数字乡村建设成效的推文。",
    genre: "公众号文章（仅标题）",
    requiredElements: ["title"],
    explanation: "公众号推文只需鲜活吸睛的标题（可配副标题），不用公文称谓与红头落款，重在场景化导语+硬核材料事实。",
    lessonHref: "/shenlun/learn/sl-14-gongwen-matrix",
  },
];

const FORMAT_ELEM_LABELS: ReadonlyArray<{
  key: "title" | "salutation" | "signature" | "date";
  label: string;
}> = [
  { key: "title", label: "居中标题" },
  { key: "salutation", label: "顶格称谓" },
  { key: "signature", label: "右下发文单位/署名" },
  { key: "date", label: "右下成文日期" },
];

export const GONGWEN_FORMAT_DRILL_COUNT = GONGWEN_FORMAT_CASES.length;

export function GongwenFormatDrillPanel({
  doneSet,
  onMarkDone,
}: {
  doneSet: ReadonlySet<string>;
  onMarkDone: (id: string) => void;
}) {
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);
  const [revealed, setRevealed] = useState(false);

  const active = GONGWEN_FORMAT_CASES[idx % GONGWEN_FORMAT_CASES.length]!;
  const isDone = doneSet.has(active.id);

  const goTo = (next: number) => {
    setIdx((next + GONGWEN_FORMAT_CASES.length) % GONGWEN_FORMAT_CASES.length);
    setPicked([]);
    setRevealed(false);
  };

  const toggle = (key: string) => {
    if (revealed) return;
    setPicked((cur) =>
      cur.includes(key) ? cur.filter((x) => x !== key) : [...cur, key],
    );
  };

  const isExact = useMemo(() => {
    const a = [...picked].sort();
    const b = [...active.requiredElements].sort();
    return a.length === b.length && a.every((v, i) => v === b[i]);
  }, [active.requiredElements, picked]);

  return (
    <article className="riso-sheet space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-2xs">
          <span className="num font-mono font-bold text-ink">
            {idx + 1} / {GONGWEN_FORMAT_CASES.length}
          </span>
          <span className="rounded-full border border-line-strong/30 bg-riso-butter px-2 py-0.5 font-bold text-riso-ink">
            {active.source}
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
            onClick={() => goTo(idx - 1)}
            aria-label="上一题"
            className="riso-tool tap-compact inline-flex size-8 items-center justify-center text-ink hover:bg-surface-2"
          >
            <ChevronLeft className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => goTo(idx + 1)}
            aria-label="下一题"
            className="riso-tool tap-compact inline-flex size-8 items-center justify-center text-ink hover:bg-surface-2"
          >
            <ChevronRight className="size-4" aria-hidden />
          </button>
        </div>
      </div>

      <div className="rounded-control border border-line bg-surface-2/70 p-4 text-sm font-medium leading-6 text-ink">
        {active.prompt}
      </div>

      <div className="space-y-2">
        <p className="text-xs font-semibold text-mark">
          勾选本题考场【必须书写】的格式要素（若为「免头尾主要内容」，可以一项不勾直接提交）：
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
      </div>

      {!revealed ? (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => {
              setRevealed(true);
              onMarkDone(active.id);
            }}
            className="riso-pill tap-control bg-riso-butter px-5 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral"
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
            <Link
              href={active.lessonHref}
              className="font-semibold text-mark hover:underline"
            >
              回看对应公文方法课 →
            </Link>
            <button
              type="button"
              onClick={() => goTo(idx + 1)}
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
