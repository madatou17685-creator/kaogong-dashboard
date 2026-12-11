"use client";

import { useMemo, useState } from "react";
import {
  CheckCircle2,
  History,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  XCircle,
} from "lucide-react";
import type {
  ShenlunMicroDrillRecord,
  ShenlunMicroDrillSkillKind,
} from "@kg/db";
import {
  GONGWEN_FORMAT_ELEMENT_LABELS,
  MICRO_SKILL_META,
  pickMicroDrillBatch,
  type CompressMicroItem,
  type GongwenFormatMicroItem,
  type GroupingMicroItem,
  type ShenlunMicroDrillPool,
  type TrapHuntMicroItem,
} from "@/lib/shenlun-micro-drills";
import {
  matchesShenlunTrackFilter,
  type ShenlunTrackFilter,
} from "@/lib/shenlun2-types";
import { cn } from "@/lib/cn";

function matchesMicroQuestionProvince(
  questionKey: string,
  filter: ShenlunTrackFilter,
): boolean {
  if (filter === "all") return true;
  const paperId = questionKey.split("/")[0] ?? "";
  const province = paperId.startsWith("jiangsu")
    ? "jiangsu-a"
    : paperId.startsWith("zhejiang")
      ? "zhejiang-a"
      : "guangdong";
  return matchesShenlunTrackFilter({ province, paperId }, filter);
}

const SKILL_ORDER: readonly ShenlunMicroDrillSkillKind[] = [
  "trap-hunt",
  "compress",
  "grouping",
  "gongwen-format",
];

type RoundAnswerRecord = {
  itemId: string;
  correct: boolean;
  summary: string;
};

export function XiaotiMicroDrillPanel({
  pool,
  history,
  initialSkill = "trap-hunt",
  provinceFilter = "all",
  onSkillChange,
  onRecorded,
}: {
  pool: ShenlunMicroDrillPool;
  history: readonly ShenlunMicroDrillRecord[];
  initialSkill?: ShenlunMicroDrillSkillKind;
  provinceFilter?: ShenlunTrackFilter;
  onSkillChange?: (skill: ShenlunMicroDrillSkillKind) => void;
  onRecorded: (record: ShenlunMicroDrillRecord) => void;
}) {
  const [activeSkill, setActiveSkill] =
    useState<ShenlunMicroDrillSkillKind>(initialSkill);
  const [roundSeed, setRoundSeed] = useState(0);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [results, setResults] = useState<RoundAnswerRecord[]>([]);
  const [revealed, setRevealed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // 单题作答暂态
  const [compressUserText, setCompressUserText] = useState("");
  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  const [gongwenElements, setGongwenElements] = useState<
    Array<"title" | "salutation" | "signature" | "date">
  >([]);
  const [gongwenBulletsChoice, setGongwenBulletsChoice] = useState<
    boolean | null
  >(null);

  const batch = useMemo(() => {
    if (activeSkill === "trap-hunt") {
      const scoped = pool.trapHunt.filter((i) =>
        matchesMicroQuestionProvince(i.questionKey, provinceFilter),
      );
      return pickMicroDrillBatch(
        scoped.length > 0 ? scoped : pool.trapHunt,
        roundSeed,
        5,
      );
    }
    if (activeSkill === "compress") {
      return pickMicroDrillBatch(pool.compress, roundSeed, 5);
    }
    if (activeSkill === "grouping") {
      const scoped = pool.grouping.filter((i) =>
        matchesMicroQuestionProvince(i.questionKey, provinceFilter),
      );
      return pickMicroDrillBatch(
        scoped.length > 0 ? scoped : pool.grouping,
        roundSeed,
        5,
      );
    }
    const scoped = pool.gongwenFormat.filter((i) =>
      matchesMicroQuestionProvince(i.questionKey, provinceFilter),
    );
    return pickMicroDrillBatch(
      scoped.length > 0 ? scoped : pool.gongwenFormat,
      roundSeed,
      5,
    );
  }, [activeSkill, pool, provinceFilter, roundSeed]);

  const currentItem = batch[currentIdx] ?? null;
  const isFinished = batch.length > 0 && currentIdx >= batch.length;

  const resetQuestionInputs = () => {
    setRevealed(false);
    setCompressUserText("");
    setSelectedChoice(null);
    setGongwenElements([]);
    setGongwenBulletsChoice(null);
  };

  const switchSkill = (skill: ShenlunMicroDrillSkillKind) => {
    setActiveSkill(skill);
    onSkillChange?.(skill);
    setRoundSeed((s) => s + 1);
    setCurrentIdx(0);
    setResults([]);
    setSavedNotice(null);
    resetQuestionInputs();
  };

  const startNextRound = () => {
    setRoundSeed((s) => s + 1);
    setCurrentIdx(0);
    setResults([]);
    setSavedNotice(null);
    resetQuestionInputs();
  };

  const recordSingleAnswer = (
    itemId: string,
    correct: boolean,
    summary: string,
  ) => {
    setRevealed(true);
    setResults((prev) => {
      if (prev.some((r) => r.itemId === itemId)) return prev;
      return [...prev, { itemId, correct, summary }];
    });
  };

  const advanceOrFinish = async () => {
    const nextIdx = currentIdx + 1;
    resetQuestionInputs();
    setCurrentIdx(nextIdx);
    if (nextIdx >= batch.length && results.length > 0) {
      setSaving(true);
      try {
        const correctCount = results.filter((r) => r.correct).length;
        const res = await fetch("/api/shenlun", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "recordMicroDrill",
            skillKind: activeSkill,
            totalCount: batch.length,
            correctCount,
            payloadJson: JSON.stringify({
              roundSeed,
              items: results,
            }),
          }),
        });
        if (res.ok) {
          const json = (await res.json()) as {
            record?: ShenlunMicroDrillRecord;
          };
          if (json.record) {
            onRecorded(json.record);
            setSavedNotice("本轮练习记录已写入 learning.db");
          }
        } else {
          setSavedNotice(`保存失败（HTTP ${res.status}），可重新开始下一轮`);
        }
      } catch {
        setSavedNotice("网络异常，本轮微练未能保存");
      } finally {
        setSaving(false);
      }
    }
  };

  const recentSkillStats = useMemo(() => {
    const stats = new Map<
      ShenlunMicroDrillSkillKind,
      { rounds: number; total: number; correct: number }
    >();
    for (const r of history) {
      const prev = stats.get(r.skillKind) ?? { rounds: 0, total: 0, correct: 0 };
      stats.set(r.skillKind, {
        rounds: prev.rounds + 1,
        total: prev.total + r.totalCount,
        correct: prev.correct + r.correctCount,
      });
    }
    return stats;
  }, [history]);

  return (
    <div data-shenlun-micro-drill className="space-y-4">
      {/* 四项子技能选择器 */}
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {SKILL_ORDER.map((skill) => {
          const meta = MICRO_SKILL_META[skill];
          const stat = recentSkillStats.get(skill);
          const active = activeSkill === skill;
          return (
            <button
              key={skill}
              type="button"
              onClick={() => switchSkill(skill)}
              className={cn(
                "rounded-card border p-3 text-left transition-colors",
                active
                  ? "border-accent/60 bg-accent/10"
                  : "border-line bg-surface hover:border-line-strong",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={cn(
                    "text-xs font-medium",
                    active ? "text-accent" : "text-ink",
                  )}
                >
                  {meta.title}
                </span>
                <span className="text-2xs tabular-nums text-subtle">
                  {stat ? `已练 ${stat.rounds} 轮` : meta.durationLabel}
                </span>
              </div>
              <p className="mt-1 text-2xs leading-4 text-muted">
                {meta.subtitle}
              </p>
              <div className="mt-1.5 text-2xs text-subtle">
                {meta.targetError}
              </div>
            </button>
          );
        })}
      </div>

      {/* 主练卡 */}
      <section className="rounded-card border border-line bg-surface p-5">
        {batch.length === 0 ? (
          <div className="py-8 text-center text-xs text-subtle">
            该专项暂无可用微练题目。
          </div>
        ) : isFinished ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-medium text-ink">
                  本轮完成 · {MICRO_SKILL_META[activeSkill].title}
                </h3>
                <p className="text-xs text-muted">
                  命中 {results.filter((r) => r.correct).length} /{" "}
                  {batch.length} 题
                  {saving ? " · 正在保存…" : savedNotice ? ` · ${savedNotice}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={startNextRound}
                className="inline-flex items-center gap-1.5 rounded-control bg-accent px-3.5 py-1.5 text-xs font-medium text-accent-ink hover:opacity-90"
              >
                <RotateCcw className="size-3.5" />
                再来一轮（换 5 题）
              </button>
            </div>

            <div className="space-y-1.5">
              {results.map((r, i) => (
                <div
                  key={r.itemId}
                  className="flex items-center justify-between gap-2 rounded-control border border-line bg-surface-2/40 px-3 py-2 text-xs"
                >
                  <span className="truncate text-ink">
                    {i + 1}. {r.summary}
                  </span>
                  <span
                    className={cn(
                      "shrink-0 font-medium",
                      r.correct ? "text-positive" : "text-warning",
                    )}
                  >
                    {r.correct ? "命中" : "待加强"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : currentItem ? (
          <div className="space-y-4">
            {/* 进度条 */}
            <div className="flex items-center justify-between gap-2 border-b border-line pb-3 text-xs">
              <span className="font-medium text-ink">
                {MICRO_SKILL_META[activeSkill].title}
              </span>
              <div className="flex items-center gap-2">
                <div className="flex gap-1">
                  {batch.map((item, idx) => {
                    const done = results[idx];
                    return (
                      <span
                        key={item.id}
                        className={cn(
                          "h-1.5 w-6 rounded-full",
                          done
                            ? done.correct
                              ? "bg-positive"
                              : "bg-warning"
                            : idx === currentIdx
                              ? "bg-accent"
                              : "bg-surface-2",
                        )}
                      />
                    );
                  })}
                </div>
                <span className="text-2xs tabular-nums text-subtle">
                  {currentIdx + 1} / {batch.length}
                </span>
              </div>
            </div>

            {currentItem.skillKind === "trap-hunt" && (
              <TrapHuntCard
                item={currentItem}
                revealed={revealed}
                selectedChoice={selectedChoice}
                onJudge={(choice) => {
                  setSelectedChoice(choice);
                  const userPickedPoint = choice === "point";
                  recordSingleAnswer(
                    currentItem.id,
                    userPickedPoint === currentItem.isPoint,
                    currentItem.quote.slice(0, 32),
                  );
                }}
              />
            )}

            {currentItem.skillKind === "compress" && (
              <CompressCard
                item={currentItem}
                revealed={revealed}
                userText={compressUserText}
                selectedChoice={selectedChoice}
                onChangeUserText={setCompressUserText}
                onChooseOption={(opt) => {
                  setSelectedChoice(opt);
                  recordSingleAnswer(
                    currentItem.id,
                    opt === currentItem.formal,
                    `${currentItem.colloquial.slice(0, 18)} → ${currentItem.formal}`,
                  );
                }}
              />
            )}

            {currentItem.skillKind === "grouping" && (
              <GroupingCard
                item={currentItem}
                revealed={revealed}
                selectedChoice={selectedChoice}
                onChoose={(opt) => {
                  setSelectedChoice(opt);
                  recordSingleAnswer(
                    currentItem.id,
                    opt === currentItem.correctLabel,
                    `概括词：${currentItem.correctLabel}`,
                  );
                }}
              />
            )}

            {currentItem.skillKind === "gongwen-format" && (
              <GongwenFormatCard
                item={currentItem}
                revealed={revealed}
                selectedElements={gongwenElements}
                forbidBulletsChoice={gongwenBulletsChoice}
                onToggleElement={(el) =>
                  setGongwenElements((prev) =>
                    prev.includes(el)
                      ? prev.filter((x) => x !== el)
                      : [...prev, el],
                  )
                }
                onChangeBulletsChoice={setGongwenBulletsChoice}
                onVerify={() => {
                  const reqSet = new Set(currentItem.requiredElements);
                  const pickedSet = new Set(gongwenElements);
                  const elementsOk =
                    reqSet.size === pickedSet.size &&
                    [...reqSet].every((x) => pickedSet.has(x));
                  const bulletsOk =
                    gongwenBulletsChoice === currentItem.forbidBullets;
                  recordSingleAnswer(
                    currentItem.id,
                    elementsOk && bulletsOk,
                    `${currentItem.genreName}（${currentItem.questionKey}）`,
                  );
                }}
              />
            )}

            {revealed && (
              <div className="flex justify-end border-t border-line pt-3">
                <button
                  type="button"
                  onClick={() => void advanceOrFinish()}
                  className="rounded-control bg-accent px-4 py-1.5 text-xs font-medium text-accent-ink hover:opacity-90"
                >
                  {currentIdx + 1 >= batch.length ? "查看本轮小结" : "下一题 →"}
                </button>
              </div>
            )}
          </div>
        ) : null}
      </section>

      {/* 最近微练记录 */}
      {history.length > 0 && (
        <section className="rounded-card border border-line bg-surface p-4">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-ink">
            <History className="size-3.5 text-subtle" />
            最近微练记录（共 {history.length} 轮）
          </div>
          <div className="flex flex-wrap gap-2 text-2xs">
            {history.slice(0, 8).map((rec) => (
              <span
                key={rec.id}
                className="rounded-control border border-line bg-surface-2/60 px-2.5 py-1 tabular-nums text-muted"
              >
                {MICRO_SKILL_META[rec.skillKind].title}：{rec.correctCount}/
                {rec.totalCount}
              </span>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function TrapHuntCard({
  item,
  revealed,
  selectedChoice,
  onJudge,
}: {
  item: TrapHuntMicroItem;
  revealed: boolean;
  selectedChoice: string | null;
  onJudge: (choice: "point" | "trap") => void;
}) {
  return (
    <div className="space-y-3">
      <div className="text-2xs text-subtle">
        题干情境：{item.questionContext}（{item.questionKey}）
      </div>
      <blockquote className="rounded-control border border-line bg-surface-2/50 p-3.5 text-sm leading-7 text-ink">
        “{item.quote}”
      </blockquote>
      <div className="grid gap-2 sm:grid-cols-2">
        <button
          type="button"
          disabled={revealed}
          onClick={() => onJudge("point")}
          className={cn(
            "rounded-control border px-3 py-2.5 text-left text-xs transition-colors",
            revealed && item.isPoint
              ? "border-positive/60 bg-positive/15 text-positive"
              : selectedChoice === "point" && !item.isPoint
                ? "border-negative/60 bg-negative/10 text-negative"
                : "border-line bg-surface-2/40 text-ink hover:border-accent/50",
          )}
        >
          <div className="font-medium">保留 · 有效采分句</div>
          <div className="text-2xs opacity-80">紧扣作答对象，应压缩进答案</div>
        </button>
        <button
          type="button"
          disabled={revealed}
          onClick={() => onJudge("trap")}
          className={cn(
            "rounded-control border px-3 py-2.5 text-left text-xs transition-colors",
            revealed && !item.isPoint
              ? "border-positive/60 bg-positive/15 text-positive"
              : selectedChoice === "trap" && item.isPoint
                ? "border-negative/60 bg-negative/10 text-negative"
                : "border-line bg-surface-2/40 text-ink hover:border-accent/50",
          )}
        >
          <div className="font-medium">剔除 · 流程/背景干扰项</div>
          <div className="text-2xs opacity-80">属于做法过程、大背景或重复细节</div>
        </button>
      </div>
      {revealed && (
        <div
          className={cn(
            "rounded-control border p-3 text-xs",
            item.isPoint
              ? "border-positive/40 bg-positive/10 text-ink"
              : "border-warning/40 bg-warning/10 text-ink",
          )}
        >
          <div className="flex items-center gap-1.5 font-medium">
            {item.isPoint ? (
              <CheckCircle2 className="size-3.5 text-positive" />
            ) : (
              <ShieldAlert className="size-3.5 text-warning" />
            )}
            参考判断：{item.label}
          </div>
          <p className="mt-1 leading-5 text-muted">{item.explanation}</p>
        </div>
      )}
    </div>
  );
}

function CompressCard({
  item,
  revealed,
  userText,
  selectedChoice,
  onChangeUserText,
  onChooseOption,
}: {
  item: CompressMicroItem;
  revealed: boolean;
  userText: string;
  selectedChoice: string | null;
  onChangeUserText: (val: string) => void;
  onChooseOption: (opt: string) => void;
}) {
  const options = useMemo(() => {
    const all = [item.formal, ...item.distractors];
    return all.sort((a, b) => a.localeCompare(b, "zh-Hans-CN"));
  }, [item]);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-2xs text-subtle">
        <span>主题：{item.theme}</span>
        <span>先把大白话口译一遍，再选最精炼的规范词</span>
      </div>
      <div className="rounded-control border border-line bg-surface-2/50 p-3.5 text-sm leading-6 text-ink">
        材料原话：<span className="font-medium">“{item.colloquial}”</span>
      </div>
      <input
        type="text"
        value={userText}
        onChange={(e) => onChangeUserText(e.target.value)}
        placeholder="选填：先默写一版你的规范词压缩表达（约 8–16 字）"
        className="w-full rounded-control border border-line bg-surface-2/30 px-3 py-2 text-xs text-ink focus:border-accent"
      />
      <div className="space-y-1.5">
        {options.map((opt) => {
          const isTarget = opt === item.formal;
          const isPicked = opt === selectedChoice;
          return (
            <button
              key={opt}
              type="button"
              disabled={revealed}
              onClick={() => onChooseOption(opt)}
              className={cn(
                "block w-full rounded-control border px-3 py-2 text-left text-xs transition-colors",
                revealed && isTarget
                  ? "border-positive/60 bg-positive/15 font-medium text-positive"
                  : revealed && isPicked && !isTarget
                    ? "border-negative/60 bg-negative/10 text-negative"
                    : "border-line bg-surface-2/30 text-ink hover:border-accent/50",
              )}
            >
              {opt}
            </button>
          );
        })}
      </div>
      {revealed && (
        <div className="space-y-2 rounded-control border border-accent/30 bg-accent/5 p-3 text-xs">
          {userText.trim().length > 0 && (
            <div className="rounded-control border border-line bg-surface px-2.5 py-1.5 text-muted">
              <span className="font-medium text-ink">你的转写（{userText.trim().length} 字）：</span>
              {userText.trim()}
            </div>
          )}
          <div className="flex items-center gap-1.5 font-medium text-accent">
            <Sparkles className="size-3.5" />
            高分转写（{item.formal.length} 字）：{item.formal}
          </div>
          <p className="text-muted">适用场景：{item.usage}</p>
        </div>
      )}
    </div>
  );
}

function GroupingCard({
  item,
  revealed,
  selectedChoice,
  onChoose,
}: {
  item: GroupingMicroItem;
  revealed: boolean;
  selectedChoice: string | null;
  onChoose: (opt: string) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="text-2xs text-subtle">
        题型：{item.questionType} · {item.questionKey}（为下列同组材料句选前置概括词）
      </div>
      <div className="space-y-1.5 rounded-control border border-line bg-surface-2/50 p-3 text-xs leading-6 text-ink">
        {item.sampleQuotes.map((q, idx) => (
          <div key={`${q}-${idx}`}>· “{q}”</div>
        ))}
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {item.options.map((opt) => {
          const isTarget = opt === item.correctLabel;
          const isPicked = opt === selectedChoice;
          return (
            <button
              key={opt}
              type="button"
              disabled={revealed}
              onClick={() => onChoose(opt)}
              className={cn(
                "rounded-control border px-3 py-2 text-left text-xs transition-colors",
                revealed && isTarget
                  ? "border-positive/60 bg-positive/15 font-medium text-positive"
                  : revealed && isPicked && !isTarget
                    ? "border-negative/60 bg-negative/10 text-negative"
                    : "border-line bg-surface-2/30 text-ink hover:border-accent/50",
              )}
            >
              {opt}
            </button>
          );
        })}
      </div>
      {revealed && (
        <div className="rounded-control border border-positive/40 bg-positive/10 p-3 text-xs">
          <div className="font-medium text-positive">
            参考上位词：{item.correctLabel}
          </div>
          <p className="mt-1 leading-5 text-muted">{item.rationale}</p>
        </div>
      )}
    </div>
  );
}

function GongwenFormatCard({
  item,
  revealed,
  selectedElements,
  forbidBulletsChoice,
  onToggleElement,
  onChangeBulletsChoice,
  onVerify,
}: {
  item: GongwenFormatMicroItem;
  revealed: boolean;
  selectedElements: readonly ("title" | "salutation" | "signature" | "date")[];
  forbidBulletsChoice: boolean | null;
  onToggleElement: (el: "title" | "salutation" | "signature" | "date") => void;
  onChangeBulletsChoice: (forbid: boolean) => void;
  onVerify: () => void;
}) {
  const elements: Array<"title" | "salutation" | "signature" | "date"> = [
    "title",
    "salutation",
    "signature",
    "date",
  ];
  return (
    <div className="space-y-3">
      <div className="text-2xs text-subtle">
        文种：{item.genreName}（{item.questionKey}）
      </div>
      <div className="rounded-control border border-line bg-surface-2/50 p-3.5 text-sm leading-6 text-ink">
        {item.promptSnippet}
      </div>

      <div className="space-y-2">
        <div className="text-xs font-medium text-ink">
          1. 勾选本题必须保留的格式要素（可多选，全不需可留空）：
        </div>
        <div className="flex flex-wrap gap-2">
          {elements.map((el) => {
            const checked = selectedElements.includes(el);
            const expected = item.requiredElements.includes(el);
            return (
              <button
                key={el}
                type="button"
                disabled={revealed}
                onClick={() => onToggleElement(el)}
                className={cn(
                  "rounded-control border px-3 py-1.5 text-xs transition-colors",
                  revealed && expected
                    ? "border-positive/60 bg-positive/15 font-medium text-positive"
                    : revealed && checked && !expected
                      ? "border-negative/60 bg-negative/10 text-negative"
                      : checked
                        ? "border-accent/60 bg-accent/15 font-medium text-accent"
                        : "border-line bg-surface-2/40 text-muted hover:text-ink",
                )}
              >
                {GONGWEN_FORMAT_ELEMENT_LABELS[el]}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2">
        <div className="text-xs font-medium text-ink">
          2. 正文结构是否严禁写成“1. 2. 3.”纯条目清单体？
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={revealed}
            onClick={() => onChangeBulletsChoice(true)}
            className={cn(
              "rounded-control border px-3 py-1.5 text-xs transition-colors",
              revealed && item.forbidBullets
                ? "border-positive/60 bg-positive/15 font-medium text-positive"
                : forbidBulletsChoice === true
                  ? "border-accent/60 bg-accent/15 text-accent"
                  : "border-line bg-surface-2/40 text-muted",
            )}
          >
            是 · 禁写清单体（需叙议成段）
          </button>
          <button
            type="button"
            disabled={revealed}
            onClick={() => onChangeBulletsChoice(false)}
            className={cn(
              "rounded-control border px-3 py-1.5 text-xs transition-colors",
              revealed && !item.forbidBullets
                ? "border-positive/60 bg-positive/15 font-medium text-positive"
                : forbidBulletsChoice === false
                  ? "border-accent/60 bg-accent/15 text-accent"
                  : "border-line bg-surface-2/40 text-muted",
            )}
          >
            否 · 允许分点概括陈列
          </button>
        </div>
      </div>

      {!revealed && (
        <button
          type="button"
          disabled={forbidBulletsChoice === null}
          onClick={onVerify}
          className="rounded-control bg-accent px-3.5 py-1.5 text-xs font-medium text-accent-ink disabled:opacity-40"
        >
          提交判断
        </button>
      )}

      {revealed && (
        <div className="rounded-control border border-line bg-surface-2/40 p-3 text-xs">
          <div className="flex items-center gap-1.5 font-medium text-ink">
            {item.requiredElements.length > 0 ? (
              <CheckCircle2 className="size-3.5 text-positive" />
            ) : (
              <XCircle className="size-3.5 text-accent" />
            )}
            必留要素：
            {item.requiredElements.length > 0
              ? item.requiredElements
                  .map((e) => GONGWEN_FORMAT_ELEMENT_LABELS[e])
                  .join(" + ")
              : "无需四件套复杂格式"}
            {" · "}
            {item.forbidBullets ? "禁清单体" : "可有序号分点"}
          </div>
          <p className="mt-1 leading-5 text-muted">{item.explanation}</p>
        </div>
      )}
    </div>
  );
}
