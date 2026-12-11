"use client";

import { useMemo, useState } from "react";
import {
  ArrowRight,
  BookmarkPlus,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Sparkles,
  Wand2,
} from "lucide-react";
import type { ShenlunEssayDrill } from "@kg/tutorial/shenlun-essay-drills";
import {
  SHENLUN_TEMPLATES,
  SHENLUN_TEMPLATE_GENRES,
  shenlunTemplateIdForThemeType,
  type ShenlunTemplateGenre,
} from "@kg/tutorial/shenlun-templates";
import type { ShenlunSentenceCategory } from "@kg/tutorial/shenlun-sentences";
import type { ShenlunUnifiedQuestionProjection } from "@/lib/shenlun2-types";
import { cn } from "@/lib/cn";

export interface EssayBodyCapsule {
  explain: string;
  evidence: string;
  echo: string;
}

export interface EssayTemplateSlots {
  title: string;
  opening: string;
  thesis: string;
  point1: string;
  point2: string;
  point3: string;
  point4?: string;
  pointCount?: 3 | 4;
  ending: string;
  capsules: EssayBodyCapsule[];
}

const EMPTY_CAPSULE: EssayBodyCapsule = { explain: "", evidence: "", echo: "" };

function normalizeCapsules(
  raw: readonly EssayBodyCapsule[] | undefined,
  count: 3 | 4,
): EssayBodyCapsule[] {
  const result: EssayBodyCapsule[] = [];
  for (let i = 0; i < count; i += 1) {
    const c = raw?.[i];
    result.push({
      explain: c?.explain ?? "",
      evidence: c?.evidence ?? "",
      echo: c?.echo ?? "",
    });
  }
  return result;
}

export function resolveEssayPointCount(slots: EssayTemplateSlots): 3 | 4 {
  if (slots.pointCount === 4 || (slots.point4 && slots.point4.trim().length > 0)) {
    return 4;
  }
  return 3;
}

export function emptyEssaySlots(): EssayTemplateSlots {
  return {
    title: "",
    opening: "",
    thesis: "",
    point1: "",
    point2: "",
    point3: "",
    point4: "",
    pointCount: 3,
    ending: "",
    capsules: [
      { ...EMPTY_CAPSULE },
      { ...EMPTY_CAPSULE },
      { ...EMPTY_CAPSULE },
      { ...EMPTY_CAPSULE },
    ],
  };
}

export function assembleEssayDraft(slots: EssayTemplateSlots): string {
  const parts: string[] = [];
  if (slots.title.trim()) parts.push(slots.title.trim());

  const opening = slots.opening.trim() || slots.thesis.trim();
  if (opening) {
    const withThesis =
      slots.thesis.trim() && !opening.includes(slots.thesis.trim())
        ? `${opening}${opening.endsWith("。") ? "" : "。"}${slots.thesis.trim()}`
        : opening;
    parts.push(withThesis);
  }

  const pointCount = resolveEssayPointCount(slots);
  const rawPoints = [slots.point1, slots.point2, slots.point3, slots.point4 ?? ""];
  const points = rawPoints.slice(0, pointCount);
  points.forEach((pt, idx) => {
    const cap = slots.capsules[idx];
    const segs = [
      pt.trim(),
      cap?.explain.trim() ?? "",
      cap?.evidence.trim() ?? "",
      cap?.echo.trim() ?? "",
    ].filter(Boolean);
    if (segs.length > 0) parts.push(segs.join(""));
  });

  if (slots.ending.trim()) parts.push(slots.ending.trim());
  return parts.join("\n\n");
}

export function EssayStepTemplate({
  question,
  drill,
  templateId,
  genre,
  slots,
  activeField,
  onChangeTemplateId,
  onChangeGenre,
  onChangeSlots,
  onFocusField,
  onRequestMaterial,
  onAssembleAndWrite,
  onSaveMasterTemplate,
}: {
  question: ShenlunUnifiedQuestionProjection;
  drill: ShenlunEssayDrill;
  templateId: string;
  genre: ShenlunTemplateGenre;
  slots: EssayTemplateSlots;
  activeField: string;
  onChangeTemplateId: (id: string) => void;
  onChangeGenre: (genre: ShenlunTemplateGenre) => void;
  onChangeSlots: (next: EssayTemplateSlots) => void;
  onFocusField: (fieldId: string, label: string) => void;
  onRequestMaterial: (
    tab: "cases" | "quotes" | "sentences",
    category?: ShenlunSentenceCategory,
  ) => void;
  onAssembleAndWrite: (assembledText: string) => void;
  onSaveMasterTemplate: (name: string) => Promise<void>;
}) {
  const [openCapsules, setOpenCapsules] = useState<[boolean, boolean, boolean, boolean]>([
    true,
    false,
    false,
    false,
  ]);
  const [saveName, setSaveName] = useState("");
  const [savingTpl, setSavingTpl] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const pointCount = resolveEssayPointCount(slots);
  const normalizedCapsules = useMemo(
    () => normalizeCapsules(slots.capsules, pointCount),
    [pointCount, slots.capsules],
  );

  const recommendedId = shenlunTemplateIdForThemeType(drill.themeType);
  const template =
    SHENLUN_TEMPLATES.find((t) => t.templateId === templateId) ??
    SHENLUN_TEMPLATES[0]!;
  const patterns = template.pointPatterns[genre];

  // 实时 5 项防跑题体检（按 themeType 判定必含词；含 "/" 的备选词组命中任一即可）
  const checks = useMemo(() => {
    const parseAltGroup = (raw?: string | null): string[] =>
      (raw ?? "")
        .replace(/（.*?）/gu, "")
        .split(/[\/／]/u)
        .map((s) => s.trim())
        .filter((s) => s.length > 0);

    const rawGroups: string[][] = [
      parseAltGroup(drill.keywords.a),
      parseAltGroup(drill.keywords.b),
      parseAltGroup(drill.keywords.c),
    ];

    const requiredGroups = rawGroups.filter((g) => g.length > 0);
    const groupLabel = (g: string[]) => g.join("/");
    const kwJoin = requiredGroups.map(groupLabel).join(" · ");
    const matchesText = (text: string, candidate: string) => {
      const cleanT = text.normalize("NFKC").replace(/\s+/gu, "");
      const cleanC = candidate.normalize("NFKC").replace(/\s+/gu, "");
      if (cleanC.length === 0) return false;
      if (cleanT.includes(cleanC)) return true;
      if (cleanC.length >= 4) {
        const grams: string[] = [];
        for (let i = 0; i <= cleanC.length - 2; i += 1) {
          grams.push(cleanC.slice(i, i + 2));
        }
        const hits = grams.filter((g) => cleanT.includes(g)).length;
        return hits / grams.length >= 0.65;
      }
      return false;
    };
    const matchesGroup = (text: string, g: string[]) =>
      g.some((alt) => matchesText(text, alt));

    const missingInTitle = requiredGroups
      .filter((g) => !matchesGroup(slots.title, g))
      .map(groupLabel);
    const missingInThesis = requiredGroups
      .filter((g) => !matchesGroup(slots.thesis, g))
      .map(groupLabel);
    const missingInEnding = requiredGroups
      .filter((g) => !matchesGroup(slots.ending, g))
      .map(groupLabel);

    const hasKwTitle = requiredGroups.length > 0 && missingInTitle.length === 0;
    const hasKwThesis = requiredGroups.length > 0 && missingInThesis.length === 0;
    const pointValues =
      pointCount === 4
        ? [slots.point1, slots.point2, slots.point3, slots.point4 ?? ""]
        : [slots.point1, slots.point2, slots.point3];
    const allPointsReady = pointValues.every((p) => p.trim().length >= 6);
    const hasEvidence = normalizedCapsules.some(
      (c) => c.evidence.trim().length >= 15,
    );
    const endingEcho =
      slots.ending.trim().length >= 10 && missingInEnding.length === 0;

    return [
      {
        label:
          missingInTitle.length > 0
            ? `标题需含核心词（缺：${missingInTitle.join("、")}）`
            : `标题含核心词「${kwJoin}」`,
        ok: hasKwTitle,
      },
      {
        label:
          missingInThesis.length > 0
            ? `总论点需扣紧「${missingInThesis.join("、")}」`
            : `总论点扣紧「${kwJoin}」`,
        ok: hasKwThesis,
      },
      { label: `${pointCount} 条分论点已填齐`, ok: allPointsReady },
      { label: "主体段已嵌入案例/论据", ok: hasEvidence },
      {
        label:
          slots.ending.trim().length < 10
            ? "结尾回扣主题词（至少 10 字）"
            : missingInEnding.length > 0
              ? `结尾需回扣核心词（缺：${missingInEnding.join("、")}）`
              : "结尾已回扣核心主题词",
        ok: endingEcho,
      },
    ];
  }, [
    drill.keywords.a,
    drill.keywords.b,
    drill.keywords.c,
    normalizedCapsules,
    pointCount,
    slots,
  ]);

  const applyPatterns = () => {
    const fourthFallback = `围绕「${drill.keywords.a}」，强化制度政策与监督保障落地。`;
    onChangeSlots({
      ...slots,
      point1: slots.point1.trim() ? slots.point1 : patterns[0],
      point2: slots.point2.trim() ? slots.point2 : patterns[1],
      point3: slots.point3.trim() ? slots.point3 : patterns[2],
      ...(pointCount === 4 && !(slots.point4 ?? "").trim()
        ? { point4: fourthFallback }
        : {}),
    });
  };

  const assembledPreview = useMemo(() => assembleEssayDraft(slots), [slots]);
  const assembledChars = assembledPreview.replace(/\s+/g, "").length;

  const handleSaveMaster = async () => {
    const name =
      saveName.trim() || `${template.name} · ${question.year}${question.provinceLabel}`;
    setSavingTpl(true);
    await onSaveMasterTemplate(name);
    setSavingTpl(false);
    setSaveName("");
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2000);
  };

  const updateCapsule = (
    idx: number,
    key: keyof EssayBodyCapsule,
    value: string,
  ) => {
    const nextCapsules = normalizeCapsules(slots.capsules, 4);
    nextCapsules[idx]![key] = value;
    onChangeSlots({ ...slots, capsules: nextCapsules });
  };

  return (
    <div data-shenlun-essay-step="template" className="space-y-4">
      {/* 母版变体 & 文体切换条 */}
      <section className="space-y-3 rounded-card border border-line bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-2xs">
            <span className="text-subtle">兜底母版</span>
            {SHENLUN_TEMPLATES.map((tpl) => {
              const active = tpl.templateId === template.templateId;
              const isRec = tpl.templateId === recommendedId;
              return (
                <button
                  key={tpl.templateId}
                  type="button"
                  onClick={() => onChangeTemplateId(tpl.templateId)}
                  className={cn(
                    "rounded-control border px-2.5 py-1 font-medium transition-colors",
                    active
                      ? "border-mark/50 bg-mark/15 text-mark"
                      : "border-line bg-surface-2/40 text-muted hover:text-ink",
                  )}
                >
                  {tpl.themeType}
                  {isRec ? " · 推荐" : ""}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-2xs">
            <span className="text-subtle">文体</span>
            {SHENLUN_TEMPLATE_GENRES.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => onChangeGenre(g)}
                className={cn(
                  "rounded-control border px-2 py-1 font-medium",
                  genre === g
                    ? "border-accent/50 bg-accent/10 text-accent"
                    : "border-line text-muted hover:text-ink",
                )}
              >
                {g}
              </button>
            ))}
            <span className="mx-0.5 text-line">|</span>
            <span className="text-subtle">结构</span>
            {([3, 4] as const).map((cnt) => (
              <button
                key={cnt}
                type="button"
                onClick={() =>
                  onChangeSlots({
                    ...slots,
                    pointCount: cnt,
                    capsules: normalizeCapsules(slots.capsules, 4),
                  })
                }
                className={cn(
                  "rounded-control border px-2 py-1 font-medium",
                  pointCount === cnt
                    ? "border-mark/50 bg-mark/15 text-mark"
                    : "border-line text-muted hover:text-ink",
                )}
              >
                {cnt} 个分论点
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-2xs text-subtle">
          <span>
            {template.summary}（本题关键词：{drill.keywords.a}
            {drill.keywords.b ? ` / ${drill.keywords.b}` : ""}
            {drill.keywords.c ? ` → ${drill.keywords.c}` : ""}）
          </span>
          <button
            type="button"
            onClick={applyPatterns}
            className="inline-flex items-center gap-1 text-accent hover:underline"
          >
            <Wand2 className="size-3" />
            一键预填分论点骨架
          </button>
        </div>
        {question.province === "guangdong" && (
          <p className="rounded-control border border-line bg-surface-2 px-2.5 py-1.5 text-2xs text-muted">
            {question.paperId.includes("xianzhen")
              ? "广东县镇卷提示：严控 800–1000 字（920–980 字最稳）；立足县镇村基层实践与「百千万工程」富民实效，政论定调+务实策论忌空洞口号。"
              : "广东省市卷提示：篇幅 1000 字左右；紧扣高质量发展、制造业当家、科技创新或绿色转型，政论高度+广东产业实策兼顾，若按袁东四分论点展开可将第 4 维并入第 3 段或精炼四段主体。"}
          </p>
        )}
      </section>

      {/* 实时 5 项防跑题体检 */}
      <div className="flex flex-wrap items-center gap-2 rounded-card border border-line bg-surface-2/40 px-3.5 py-2.5 text-2xs">
        <span className="font-semibold text-ink">防跑题体检：</span>
        {checks.map((c) => (
          <span
            key={c.label}
            className={cn(
              "inline-flex items-center gap-1 rounded-control border px-2 py-0.5",
              c.ok
                ? "border-positive/40 bg-positive/10 text-positive"
                : "border-line bg-surface text-subtle",
            )}
          >
            <CheckCircle2 className="size-3" />
            {c.label}
          </span>
        ))}
      </div>

      {/* 7 槽位 + 主体段论证胶囊 */}
      <div className="space-y-3">
        {/* 标题 + 总论点 + 开头 */}
        <section className="space-y-3 rounded-card border border-line bg-surface p-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label className="font-semibold text-ink">1. 标题</label>
              <button
                type="button"
                onClick={() => {
                  onFocusField("title", "标题");
                  onRequestMaterial("sentences", "标题");
                }}
                className="text-2xs text-accent hover:underline"
              >
                挑标题句式
              </button>
            </div>
            <input
              type="text"
              value={slots.title}
              onFocus={() => onFocusField("title", "标题")}
              onChange={(e) =>
                onChangeSlots({ ...slots, title: e.target.value })
              }
              placeholder="请结合全卷材料自拟标题（需包含全部核心主题词，建议对仗或点明中心论点）"
              className={cn(
                "w-full rounded-control border bg-surface px-3 py-2 text-sm text-ink",
                activeField === "title" ? "border-mark" : "border-line",
              )}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label className="font-semibold text-ink">2. 总论点</label>
              <button
                type="button"
                onClick={() => {
                  onFocusField("thesis", "总论点");
                  onRequestMaterial("sentences", "影响");
                }}
                className="text-2xs text-accent hover:underline"
              >
                查过渡/影响句
              </button>
            </div>
            <input
              type="text"
              value={slots.thesis}
              onFocus={() => onFocusField("thesis", "总论点")}
              onChange={(e) =>
                onChangeSlots({ ...slots, thesis: e.target.value })
              }
              placeholder="用一句话点明核心词之间的内在逻辑关系（例如：以 A 为抓手，实现 B 与 C 的协同推进）"
              className={cn(
                "w-full rounded-control border bg-surface px-3 py-2 text-xs text-ink",
                activeField === "thesis" ? "border-mark" : "border-line",
              )}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label className="font-semibold text-ink">
                3. 开头段（名言/背景 → 过渡 → 总论点，约 150 字）
              </label>
              <button
                type="button"
                onClick={() => {
                  onFocusField("opening", "开头段");
                  onRequestMaterial("quotes");
                }}
                className="text-2xs text-accent hover:underline"
              >
                插开头金句
              </button>
            </div>
            <textarea
              rows={3}
              value={slots.opening}
              onFocus={() => onFocusField("opening", "开头段")}
              onChange={(e) =>
                onChangeSlots({ ...slots, opening: e.target.value })
              }
              placeholder="引导结构：切入材料背景/名言引题（约50字）→ 结合题干矛盾过渡分析（约60字）→ 亮明总论点（约40字）"
              className={cn(
                "w-full rounded-control border bg-surface p-2.5 text-xs leading-6 text-ink",
                activeField === "opening" ? "border-mark" : "border-line",
              )}
            />
          </div>
        </section>

        {/* 3 / 4 大分论点 + 主体段论证胶囊 */}
        {Array.from({ length: pointCount }, (_, idx) => idx).map((idx) => {
          const fieldKey = `point${idx + 1}` as
            | "point1"
            | "point2"
            | "point3"
            | "point4";
          const patternHint =
            patterns[idx] ?? `补充维度（机制/法治/监督保障，扣紧「${drill.keywords.a}」）`;
          const cap = normalizedCapsules[idx] ?? EMPTY_CAPSULE;
          const isOpen = openCapsules[idx] ?? false;
          return (
            <section
              key={fieldKey}
              className="space-y-2.5 rounded-card border border-line bg-surface p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <label className="font-semibold text-ink">
                  分论点 {idx + 1}
                  <span className="ml-2 font-normal text-2xs text-subtle">
                    骨架：{patternHint}
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const next: [boolean, boolean, boolean, boolean] = [
                      ...openCapsules,
                    ];
                    next[idx] = !next[idx];
                    setOpenCapsules(next);
                  }}
                  className="inline-flex items-center gap-1 text-2xs text-muted hover:text-ink"
                >
                  {isOpen ? (
                    <ChevronDown className="size-3.5" />
                  ) : (
                    <ChevronRight className="size-3.5" />
                  )}
                  主体段展开（阐理+案例+回扣）
                </button>
              </div>
              <input
                type="text"
                value={slots[fieldKey] ?? ""}
                onFocus={() => onFocusField(fieldKey, `分论点 ${idx + 1}`)}
                onChange={(e) =>
                  onChangeSlots({ ...slots, [fieldKey]: e.target.value })
                }
                placeholder={`请围绕本卷材料凝练第 ${idx + 1} 条分论点（参考骨架：${patternHint}）`}
                className={cn(
                  "w-full rounded-control border bg-surface px-3 py-2 text-xs text-ink",
                  activeField === fieldKey ? "border-mark" : "border-line",
                )}
              />

              {isOpen && (
                <div className="space-y-2 rounded-control border border-line/80 bg-surface-2/40 p-3 text-xs">
                  <input
                    type="text"
                    value={cap.explain}
                    onFocus={() =>
                      onFocusField(
                        `capsule-${idx}-explain`,
                        `第 ${idx + 1} 段阐理`,
                      )
                    }
                    onChange={(e) =>
                      updateCapsule(idx, "explain", e.target.value)
                    }
                    placeholder="① 说理阐释（约 60 字：解释为什么/怎么做）"
                    className="w-full rounded-control border border-line bg-surface px-2.5 py-1.5 text-xs text-ink"
                  />
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-2xs">
                      <span className="text-subtle">
                        ② 案例 / 材料论据（约 90 字，直接从素材库点选最省时）
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onFocusField(
                            `capsule-${idx}-evidence`,
                            `第 ${idx + 1} 段案例论据`,
                          );
                          onRequestMaterial("cases");
                        }}
                        className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
                      >
                        <Sparkles className="size-3" />
                        从素材库塞案例
                      </button>
                    </div>
                    <textarea
                      rows={3}
                      value={cap.evidence}
                      onFocus={() =>
                        onFocusField(
                          `capsule-${idx}-evidence`,
                          `第 ${idx + 1} 段案例论据`,
                        )
                      }
                      onChange={(e) =>
                        updateCapsule(idx, "evidence", e.target.value)
                      }
                      placeholder="点击右上角「从素材库塞案例」，或改写本卷给定资料中的事例…"
                      className="w-full rounded-control border border-line bg-surface p-2 text-xs leading-6 text-ink"
                    />
                  </div>
                  <input
                    type="text"
                    value={cap.echo}
                    onFocus={() =>
                      onFocusField(
                        `capsule-${idx}-echo`,
                        `第 ${idx + 1} 段回扣`,
                      )
                    }
                    onChange={(e) => updateCapsule(idx, "echo", e.target.value)}
                    placeholder="③ 段尾回扣（约 40 字：把案例拉回分论点与总论点）"
                    className="w-full rounded-control border border-line bg-surface px-2.5 py-1.5 text-xs text-ink"
                  />
                </div>
              )}
            </section>
          );
        })}

        {/* 结尾段 */}
        <section className="space-y-1.5 rounded-card border border-line bg-surface p-4">
          <div className="flex items-center justify-between text-xs">
            <label className="font-semibold text-ink">
              结尾段（回扣标题 → 影响 → 展望，约 130 字）
            </label>
            <button
              type="button"
              onClick={() => {
                onFocusField("ending", "结尾段");
                onRequestMaterial("sentences", "结尾");
              }}
              className="text-2xs text-accent hover:underline"
            >
              挑结尾金句
            </button>
          </div>
          <textarea
            rows={3}
            value={slots.ending}
            onFocus={() => onFocusField("ending", "结尾段")}
            onChange={(e) =>
              onChangeSlots({ ...slots, ending: e.target.value })
            }
            placeholder="引导结构：重申核心论点与标题呼应（约40字）→ 联系时代背景升华意义（约50字）→ 落脚青年/治理实践展望（约40字）"
            className={cn(
              "w-full rounded-control border bg-surface p-2.5 text-xs leading-6 text-ink",
              activeField === "ending" ? "border-mark" : "border-line",
            )}
          />
        </section>
      </div>

      {/* 底部双出口：存为个人背诵母版 + 一键拼装带入第 3 步 */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-surface-2/60 p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={saveName}
            onChange={(e) => setSaveName(e.target.value)}
            placeholder="母版名称（可选）"
            className="w-40 rounded-control border border-line bg-surface px-2.5 py-1.5 text-xs text-ink"
          />
          <button
            type="button"
            disabled={savingTpl}
            onClick={() => void handleSaveMaster()}
            className="inline-flex min-h-9 items-center gap-1 rounded-control border border-line bg-surface px-3 text-xs text-muted hover:text-ink"
          >
            <BookmarkPlus className="size-3.5" />
            {savedNotice ? "已存为个人母版" : "存为速背母版"}
          </button>
        </div>

        <button
          type="button"
          data-shenlun-essay-assemble
          onClick={() => onAssembleAndWrite(assembledPreview)}
          className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-riso-butter px-4 text-xs font-bold text-riso-ink hover:bg-riso-coral"
        >
          携带提纲底稿（{assembledChars} 字）去工坊成文
          <ArrowRight className="size-3.5" />
        </button>
      </div>
    </div>
  );
}
