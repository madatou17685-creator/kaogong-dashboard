"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Sparkles,
  Wand2,
} from "lucide-react";
import type { ShenlunWordLimit } from "@kg/tutorial";
import type { ShenlunEssayDrill } from "@kg/tutorial/shenlun-essay-drills";
import { BAILU_THEORY_CARDS } from "@kg/tutorial/shenlun-arsenal";
import type { ShenlunScaffoldData } from "@/lib/shenlun2-types";
import {
  YUANDONG_POLISH_STYLES,
  analyzeEssayDraftYuanDong,
  analyzeSubpointOverlap,
  polishSubpointYuanDong,
  type YuanDongGenre,
  type YuanDongPolishStyle,
  type YuanDongStructureMode,
} from "@/lib/shenlun-yuandong-engine";
import { cn } from "@/lib/cn";

const THEME_TYPES = [
  "单主题",
  "单主题多维度",
  "双主题 AB",
  "双主题 ABC",
  "多主题",
] as const;
const GENRES: readonly YuanDongGenre[] = ["议论文", "策论文", "政论文"];
const STRUCTURE_MODES: ReadonlyArray<{
  id: YuanDongStructureMode;
  label: string;
  hint: string;
}> = [
  {
    id: "yd-5",
    label: "标准 5 段（3 分论点）",
    hint: "800–1150 字主力：开头 150 + 3 主体段各 230 + 结尾 130",
  },
  {
    id: "yd-6",
    label: "展开 6 段（4 分论点）",
    hint: "仅建议浙江 1200 字充裕篇幅：开头 + 4 主体段 + 结尾",
  },
  {
    id: "bl-two-point",
    label: "二分 + 落地对策段",
    hint: "材料仅 2 个主维度时：开头 + 2 分论点 + 对策段 + 结尾",
  },
  {
    id: "bl-vertical",
    label: "5 段纵式兜底结构",
    hint: "极抽象思辨题应急：开头 + 破题阐释 + 痛点转折 + 案例对策 + 结尾",
  },
];

function resolveInitialGenre(
  essayDrill: ShenlunEssayDrill | null,
): YuanDongGenre {
  if (!essayDrill) return "议论文";
  if (essayDrill.genre === "策论文") return "策论文";
  if (essayDrill.genre === "政论文") return "政论文";
  return "议论文";
}

function resolveInitialStructure(
  wordLimit: ShenlunWordLimit | null,
): YuanDongStructureMode {
  if ((wordLimit?.min ?? 0) >= 1100 || (wordLimit?.max ?? 0) >= 1200) {
    return "yd-6";
  }
  return "yd-5";
}

export function YuanDongEssayPanel({
  answerText,
  gridCells,
  wordLimit,
  essayDrill,
  prompt = "",
  hidePreSubmitHints = false,
  province,
  paperId,
  scaffold,
  onChangeScaffold,
  onInsertText,
  onOpenArsenal,
}: {
  answerText: string;
  gridCells?: number;
  wordLimit: ShenlunWordLimit | null;
  essayDrill: ShenlunEssayDrill | null;
  prompt?: string;
  hidePreSubmitHints?: boolean;
  province?: string;
  paperId?: string;
  scaffold: ShenlunScaffoldData;
  onChangeScaffold: (next: ShenlunScaffoldData) => void;
  onInsertText: (text: string, mode?: "cursor" | "append" | "replace") => void;
  onOpenArsenal: () => void;
}) {
  const [builderOpen, setBuilderOpen] = useState(false);
  const [weightOpen, setWeightOpen] = useState(false);
  const [measureInput, setMeasureInput] = useState(["", "", "", ""]);
  const [effectInput, setEffectInput] = useState(["", "", "", ""]);

  const outline = useMemo(
    () =>
      scaffold.essayOutline ?? {
        themeType: hidePreSubmitHints ? "单主题" : (essayDrill?.themeType ?? "单主题"),
        title: "",
        thesis: "",
        points: ["", "", ""] as [string, string, string],
        materialBasis: "",
      },
    [essayDrill?.themeType, hidePreSubmitHints, scaffold.essayOutline],
  );

  const genre: YuanDongGenre =
    outline.genre ??
    (hidePreSubmitHints ? "议论文" : resolveInitialGenre(essayDrill));
  const structureMode: YuanDongStructureMode =
    outline.structureMode ?? resolveInitialStructure(wordLimit);
  const polishStyle: YuanDongPolishStyle =
    outline.polishStyle ?? "standard";
  const openingCue = outline.openingCue ?? "";
  const selectedTheoryIds = outline.theoryIds ?? ["", "", "", ""];

  const keywords = useMemo(() => {
    const list: string[] = [];
    if (essayDrill?.keywords.a) list.push(essayDrill.keywords.a);
    if (essayDrill?.keywords.b) list.push(essayDrill.keywords.b);
    if (essayDrill?.keywords.c) list.push(essayDrill.keywords.c);
    if (!hidePreSubmitHints) return list;
    // 提交一稿前仅保留题干中已直接出现的原词，防止泄露提炼型参考立意词
    return list.filter((kw) => {
      const clean = kw.replace(/（.*?）|\(.*?\)/gu, "").trim();
      return clean
        .split(/[/／、|]/u)
        .some((v) => v.trim().length > 0 && prompt.includes(v.trim()));
    });
  }, [essayDrill, hidePreSubmitHints, prompt]);

  const diagnosis = useMemo(
    () =>
      analyzeEssayDraftYuanDong({
        answerText,
        gridCells,
        wordLimit,
        keywords,
        genre,
        province,
        paperId,
      }),
    [answerText, genre, gridCells, keywords, paperId, province, wordLimit],
  );

  const updateOutline = (
    patch: Partial<NonNullable<ShenlunScaffoldData["essayOutline"]>>,
  ) => {
    onChangeScaffold({
      ...scaffold,
      essayOutline: {
        ...outline,
        ...patch,
      },
    });
  };

  const pointCount =
    structureMode === "yd-6" ? 4 : structureMode === "bl-two-point" ? 2 : 3;

  const subpointOverlap = useMemo(
    () =>
      analyzeSubpointOverlap(outline.points.slice(0, pointCount), keywords),
    [keywords, outline.points, pointCount],
  );

  const handleApplyPolish = () => {
    const nextPoints: string[] = [];
    for (let i = 0; i < Math.max(3, pointCount); i += 1) {
      if (i < pointCount) {
        nextPoints.push(
          polishSubpointYuanDong({
            thesis: outline.thesis || outline.title,
            measure: measureInput[i] || `核心抓手${i + 1}`,
            effect: effectInput[i] || `推动长效提质增效`,
            genre,
            style: polishStyle,
            index: i,
          }),
        );
      } else {
        nextPoints.push("");
      }
    }
    updateOutline({
      points:
        pointCount === 4
          ? [
              nextPoints[0] ?? "",
              nextPoints[1] ?? "",
              nextPoints[2] ?? "",
              nextPoints[3] ?? "",
            ]
          : [nextPoints[0] ?? "", nextPoints[1] ?? "", nextPoints[2] ?? ""],
    });
  };

  /**
   * 仅输出干净的「结构化提纲占位」（零套话正文、单换行 `\n` 严格贴合 25 格真实纸面）。
   */
  const buildOpeningScaffold = (): string => {
    const cuePart = openingCue.trim()
      ? `${openingCue.trim().replace(/[。]+$/u, "")}。`
      : "【开头切入：用 1–2 句浓缩材料场景或直扣题干原句，点出现实意义/痛点。】";
    const thesisSentence =
      outline.thesis.trim() ||
      (outline.title.trim()
        ? `【总论点收尾：将标题《${outline.title.trim()}》扩写为鲜明中心论点。】`
        : "【总论点收尾：段尾亮明与标题一致的中心论点（全段控在 130–180 字）。】");
    return `${cuePart}${thesisSentence}`;
  };

  const handleInsertOpeningOnly = () => {
    const titleLine = outline.title.trim();
    const opening = buildOpeningScaffold();
    onInsertText(titleLine ? `${titleLine}\n${opening}` : opening, "cursor");
  };

  const handleAssembleIntoEditor = () => {
    const titleLine = outline.title.trim() || "【拟定克制政论标题（保留题干核心词）】";
    const paras: string[] = [titleLine, buildOpeningScaffold()];

    if (structureMode === "bl-vertical") {
      paras.push(
        "【破题阐释段（承）：紧扣题干原句拆解核心内涵与时代意义，结合材料 1–2 个鲜活切片阐理。】",
      );
      paras.push(
        "【痛点转折段（转）：直指材料暴露的现实堵点与深层成因，形成说理张力。】",
      );
      paras.push(
        "【案例对策段（合）：围绕上述症结，结合材料举措提出 2–3 条可落地的制度与实践抓手。】",
      );
    } else {
      const activePts = outline.points.slice(0, pointCount);
      activePts.forEach((pt, idx) => {
        const head = pt.trim() || `【分论点 ${idx + 1}（段首亮观点，20–32 字）】`;
        const theoryId = selectedTheoryIds[idx];
        const theoryCard = theoryId
          ? BAILU_THEORY_CARDS.find((c) => c.id === theoryId)
          : null;
        const theoryCue = theoryCard
          ? `【机理提示：${theoryCard.title}——${theoryCard.mantra}】`
          : "【机理/痛点剖析：说清为何关键或现实堵点何在】";
        paras.push(
          `${head}${theoryCue}【压缩材料案例 ≤3 行：主体+做法+成效】【紧跟分析与变式回扣本段分论点】`,
        );
      });
      if (structureMode === "bl-two-point") {
        paras.push(
          "【集中对策段：结合材料痛点，从制度保障与一线落实两端补齐可执行抓手。】",
        );
      }
    }

    paras.push(
      "【克制结尾（110–150 字）：回扣总论点 → 一句串联前文分论点核心词 → 务实收口展望（严禁新起炉灶）。】",
    );

    // 单换行 `\n` 分段，防止 `\n\n` 在 25 格稿纸上制造空白废行
    onInsertText(
      paras.join("\n"),
      answerText.trim().length === 0 ? "replace" : "append",
    );
    setBuilderOpen(false);
  };

  const warnOrDangerCount = diagnosis.checks.filter(
    (c) => c.level !== "ok",
  ).length;
  const missingTitleKwCount = diagnosis.keywordHits.filter(
    (k) => !k.inTitle,
  ).length;

  return (
    <section className="riso-sheet space-y-2.5 p-3 text-xs">
      {/* 顶部紧凑条：大作文结构脚手架开关 + 配重体检开关 + 武器库一键插句 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-accent/35 bg-accent/10 px-2 py-0.5 text-2xs font-bold text-accent">
            大作文结构脚手架
          </span>
          <span className="num font-mono text-2xs text-ink">
            正文 {diagnosis.bodyParagraphCount} 段 · {diagnosis.totalChars} 字
          </span>
          {essayDrill && !hidePreSubmitHints ? (
            <span className="hidden rounded-full border border-line bg-surface-2 px-2 py-0.5 text-2xs text-muted sm:inline">
              参考文体：{genre} · {outline.themeType}
            </span>
          ) : null}
          {diagnosis.totalChars >= 100 ? (
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-2xs font-medium",
                warnOrDangerCount === 0 && missingTitleKwCount === 0
                  ? "bg-positive/15 text-positive"
                  : "bg-warning/15 text-warning",
              )}
            >
              {warnOrDangerCount === 0 && missingTitleKwCount === 0
                ? "结构与防跑题全绿"
                : `${warnOrDangerCount} 项结构/红线提醒`}
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-expanded={builderOpen}
            onClick={() => setBuilderOpen((v) => !v)}
            className={cn(
              "riso-tool tap-compact inline-flex items-center gap-1 px-2.5 py-1 text-2xs font-medium",
              builderOpen
                ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                : "text-ink hover:bg-surface-2",
            )}
          >
            <Wand2 className="size-3" aria-hidden />
            {builderOpen ? "收起提纲脚手架" : "提纲脚手架"}
          </button>
          <button
            type="button"
            onClick={onOpenArsenal}
            className="riso-tool tap-compact inline-flex items-center gap-1 px-2.5 py-1 text-2xs font-medium text-ink hover:bg-surface-2"
          >
            <Sparkles className="size-3 text-mark" aria-hidden />
            案例/规范词库
          </button>
          <button
            type="button"
            aria-expanded={weightOpen}
            onClick={() => setWeightOpen((v) => !v)}
            className="riso-tool tap-compact inline-flex items-center gap-0.5 px-2 py-1 text-2xs text-muted hover:text-ink"
          >
            {weightOpen ? (
              <ChevronDown className="size-3" aria-hidden />
            ) : (
              <ChevronRight className="size-3" aria-hidden />
            )}
            配重 & 防跑题
          </button>
        </div>
      </div>

      {/* 实时段落配重 + 关键词防跑题四维矩阵 */}
      {weightOpen ? (
        <div className="space-y-2.5 border-t border-line pt-2.5 text-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-ink">
              大作文段落配重 & 阅卷形式红线体检
            </span>
            <span className="font-medium text-mark">
              {diagnosis.estimatedTierHint}
            </span>
          </div>

          {diagnosis.keywordHits.length > 0 ? (
            <div className="space-y-1.5 rounded-control border border-line bg-surface-2/50 p-2">
              <p className="font-semibold text-ink">
                防跑题关键词四维分布（标题 / 开头 / 主体段 / 结尾）
              </p>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {diagnosis.keywordHits.map((kh) => (
                  <div
                    key={kh.keyword}
                    className="flex items-center justify-between gap-2 rounded-control border border-line bg-surface px-2 py-1"
                  >
                    <span className="font-bold text-ink">「{kh.keyword}」</span>
                    <div className="flex flex-wrap gap-1">
                      <span
                        className={cn(
                          "rounded px-1.5 py-0.5",
                          kh.inTitle
                            ? "bg-positive/15 text-positive"
                            : "bg-negative/12 text-negative",
                        )}
                      >
                        标题{kh.inTitle ? "✓" : "✗"}
                      </span>
                      <span
                        className={cn(
                          "rounded px-1.5 py-0.5",
                          kh.inOpening
                            ? "bg-positive/15 text-positive"
                            : "bg-warning/15 text-warning",
                        )}
                      >
                        开头{kh.inOpening ? "✓" : "✗"}
                      </span>
                      <span
                        className={cn(
                          "num rounded px-1.5 py-0.5",
                          kh.inBodyCount > 0
                            ? "bg-positive/15 text-positive"
                            : "bg-warning/15 text-warning",
                        )}
                      >
                        主体×{kh.inBodyCount}
                      </span>
                      <span
                        className={cn(
                          "rounded px-1.5 py-0.5",
                          kh.inEnding
                            ? "bg-positive/15 text-positive"
                            : "bg-warning/15 text-warning",
                        )}
                      >
                        结尾{kh.inEnding ? "✓" : "✗"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : hidePreSubmitHints && essayDrill ? (
            <p className="rounded-control border border-line bg-surface-2/50 px-2.5 py-1.5 text-subtle">
              独立审题保护中：提炼型立意关键词与参考文体将在提交一稿后于复盘体检中揭示。
            </p>
          ) : null}

          {diagnosis.paragraphs.length > 0 ? (
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {diagnosis.paragraphs.map((p) => (
                <div
                  key={p.index}
                  className={cn(
                    "min-w-0 rounded-control border px-2 py-1.5",
                    p.status === "ok"
                      ? "border-positive/35 bg-positive/8"
                      : p.status === "short"
                        ? "border-warning/40 bg-warning/10"
                        : "border-negative/35 bg-negative/8",
                  )}
                >
                  <div className="flex items-center justify-between gap-1.5 font-semibold text-ink">
                    <span className="whitespace-nowrap">{p.role}</span>
                    <span className="num shrink-0 whitespace-nowrap font-mono">
                      {p.charCount}字
                    </span>
                  </div>
                  <p className="mt-0.5 truncate whitespace-nowrap text-subtle">
                    参考 {p.targetMin}–{p.targetMax} 字
                  </p>
                </div>
              ))}
            </div>
          ) : null}

          <div className="grid gap-1.5 sm:grid-cols-2">
            {diagnosis.checks.map((c) => (
              <div
                key={c.id}
                className="flex items-start gap-1.5 rounded-control border border-line bg-surface px-2.5 py-1.5"
              >
                {c.level === "ok" ? (
                  <CheckCircle2
                    className="mt-0.5 size-3.5 shrink-0 text-positive"
                    aria-hidden
                  />
                ) : (
                  <AlertTriangle
                    className={cn(
                      "mt-0.5 size-3.5 shrink-0",
                      c.level === "danger" ? "text-negative" : "text-warning",
                    )}
                    aria-hidden
                  />
                )}
                <div>
                  <p className="font-semibold text-ink">{c.label}</p>
                  <p className="text-subtle">{c.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* 大作文结构化提纲脚手架（紧凑抽屉限高，保证 1440 宽屏展开时下方写作框始终可见） */}
      {builderOpen ? (
        <div
          data-essay-outline-builder
          className="max-h-[340px] space-y-3 overflow-y-auto border-t border-line pr-1 pt-3 text-2xs"
        >
          {/* Step 1: 主题类型 & 结构 & 文体 */}
          <div className="grid gap-2.5 sm:grid-cols-3">
            <div className="space-y-1">
              <span className="font-semibold text-muted">1. 判主题类型</span>
              <div className="flex flex-wrap gap-1">
                {THEME_TYPES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={outline.themeType === t}
                    onClick={() => updateOutline({ themeType: t })}
                    className={cn(
                      "rounded-full border px-2 py-0.5",
                      outline.themeType === t
                        ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                        : "border-line bg-surface text-muted hover:text-ink",
                    )}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <span className="font-semibold text-muted">2. 选文章结构</span>
              <select
                value={structureMode}
                onChange={(e) =>
                  updateOutline({
                    structureMode: e.target.value as YuanDongStructureMode,
                  })
                }
                aria-label="选择大作文结构"
                className="w-full rounded-control border border-line bg-surface px-2 py-1 text-2xs text-ink"
              >
                {STRUCTURE_MODES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} · {m.hint}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <span className="font-semibold text-muted">3. 选文体倾向</span>
              <div className="flex flex-wrap gap-1">
                {GENRES.map((g) => (
                  <button
                    key={g}
                    type="button"
                    aria-pressed={genre === g}
                    onClick={() => updateOutline({ genre: g })}
                    className={cn(
                      "rounded-full border px-2 py-0.5",
                      genre === g
                        ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                        : "border-line bg-surface text-muted hover:text-ink",
                    )}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Step 2: 标题与总论点 */}
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="space-y-1">
              <span className="font-semibold text-ink">
                标题（保留题干核心词，克制政论风）
              </span>
              <input
                type="text"
                value={outline.title}
                onChange={(e) => updateOutline({ title: e.target.value })}
                placeholder="例：做强生产性服务业 赋能新质生产力"
                className="w-full rounded-control border border-line bg-surface px-2.5 py-1.5 text-xs text-ink placeholder:text-subtle"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-ink">
                开头末句总论点（与标题同向）
              </span>
              <input
                type="text"
                value={outline.thesis}
                onChange={(e) => updateOutline({ thesis: e.target.value })}
                placeholder="例：唯有做强生产性服务业，方能为新质生产力提供坚实支撑。"
                className="w-full rounded-control border border-line bg-surface px-2.5 py-1.5 text-xs text-ink placeholder:text-subtle"
              />
            </label>
          </div>

          {/* Step 2.5: 开头切入锚点 */}
          <div className="space-y-2 rounded-control border border-line bg-surface-2/50 p-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-ink">
                开头切入锚点（建议 130–180 字：材料场景/题干切入 + 现实痛点/价值 + 总论点）
              </span>
              <button
                type="button"
                onClick={handleInsertOpeningOnly}
                className="riso-tool tap-compact px-2 py-0.5 text-2xs font-semibold text-mark hover:bg-surface"
              >
                仅插入标题与开头占位
              </button>
            </div>
            <input
              type="text"
              value={openingCue}
              onChange={(e) => updateOutline({ openingCue: e.target.value })}
              placeholder="可选：写下你要引用的材料核心场景或题干原句切入（不塞套话）"
              className="w-full rounded-control border border-line bg-surface px-2.5 py-1.5 text-2xs text-ink placeholder:text-subtle"
            />
          </div>

          {/* Step 3: 分论点骨架 + 可选理证机理配对 */}
          {structureMode !== "bl-vertical" ? (
            <div className="space-y-2 rounded-control border border-line bg-surface-2/50 p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-ink">
                  分论点骨架（{pointCount} 条，同层不交叉）· 可选句式整理 & 哲理/治理机理
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    value={polishStyle}
                    onChange={(e) =>
                      updateOutline({
                        polishStyle: e.target.value as YuanDongPolishStyle,
                      })
                    }
                    aria-label="选择分论点整理样式"
                    className="rounded-control border border-line bg-surface px-2 py-0.5 text-2xs text-ink"
                  >
                    {YUANDONG_POLISH_STYLES.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleApplyPolish}
                    className="riso-tool tap-compact px-2 py-0.5 text-2xs font-semibold text-mark hover:bg-surface"
                  >
                    按所填词组句
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                {Array.from({ length: pointCount }).map((_, idx) => (
                  <div
                    key={idx}
                    className="space-y-1.5 rounded-control border border-line/80 bg-surface/60 p-2"
                  >
                    <input
                      type="text"
                      data-essay-subpoint-input={idx}
                      value={outline.points[idx] ?? ""}
                      onChange={(e) => {
                        const next = [...outline.points];
                        next[idx] = e.target.value;
                        updateOutline({
                          points:
                            pointCount === 4
                              ? [
                                  next[0] ?? "",
                                  next[1] ?? "",
                                  next[2] ?? "",
                                  next[3] ?? "",
                                ]
                              : [
                                  next[0] ?? "",
                                  next[1] ?? "",
                                  next[2] ?? "",
                                ],
                        });
                      }}
                      placeholder={`分论点 ${idx + 1} 完整段首句（整宽输入，直接用作主体段首句）`}
                      className="w-full rounded-control border border-line-strong/60 bg-surface px-2.5 py-1.5 text-xs text-ink placeholder:text-subtle"
                    />
                    <div className="grid gap-1.5 sm:grid-cols-3">
                      <input
                        type="text"
                        value={measureInput[idx] ?? ""}
                        onChange={(e) =>
                          setMeasureInput((prev) =>
                            prev.map((v, i) => (i === idx ? e.target.value : v)),
                          )
                        }
                        placeholder={`抓手词 ${idx + 1}（可选）`}
                        className="min-w-0 rounded-control border border-line bg-surface px-2 py-1 text-2xs text-ink placeholder:text-subtle"
                      />
                      <input
                        type="text"
                        value={effectInput[idx] ?? ""}
                        onChange={(e) =>
                          setEffectInput((prev) =>
                            prev.map((v, i) => (i === idx ? e.target.value : v)),
                          )
                        }
                        placeholder={`价值词 ${idx + 1}（可选）`}
                        className="min-w-0 rounded-control border border-line bg-surface px-2 py-1 text-2xs text-ink placeholder:text-subtle"
                      />
                      <select
                        value={selectedTheoryIds[idx] ?? ""}
                        onChange={(e) => {
                          const nextIds = [
                            selectedTheoryIds[0] ?? "",
                            selectedTheoryIds[1] ?? "",
                            selectedTheoryIds[2] ?? "",
                            selectedTheoryIds[3] ?? "",
                          ];
                          nextIds[idx] = e.target.value;
                          updateOutline({ theoryIds: nextIds });
                        }}
                        aria-label={`第 ${idx + 1} 段哲理或治理机理`}
                        className="min-w-0 rounded-control border border-line bg-surface px-1.5 py-1 text-2xs text-muted"
                      >
                        <option value="">＋ 哲理/治理机理</option>
                        {BAILU_THEORY_CARDS.map((card) => (
                          <option key={card.id} value={card.id}>
                            {card.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ))}
              </div>
              {subpointOverlap.hasHighOverlap ? (
                <div
                  data-subpoint-overlap-warning
                  role="status"
                  className="flex items-start gap-2 rounded-control border border-warning/45 bg-warning-soft px-3 py-2 text-2xs leading-5 text-warning"
                >
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  <div className="space-y-0.5">
                    <p className="font-bold">
                      分论点交叉提醒（最高二字重合率{" "}
                      <span className="num">
                        {Math.round(subpointOverlap.maxOverlapRatio * 100)}%
                      </span>
                      ）
                    </p>
                    <p className="text-ink/90">
                      {subpointOverlap.pairs
                        .map(
                          (pair) =>
                            `分论点 ${pair.indexA + 1} 与分论点 ${pair.indexB + 1}（重合 ${Math.round(pair.overlapRatio * 100)}%：${pair.sharedBigrams.join("、")}）`,
                        )
                        .join("；")}
                      。建议改按不同维度切开（如主体 / 制度 / 技术 / 场景），避免观点车轱辘重复。
                    </p>
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            <p className="rounded-control border border-mark/30 bg-mark/8 px-3 py-2 text-2xs text-ink">
              已切至<strong>5 段起承转合纵式应急结构</strong>：开头亮总论点 →
              破题阐释段 → 现实痛点转折段 → 案例对策落地段 → 克制结尾。点击下方仅导入干净分段占位，绝不代写套话。
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-subtle">
              提纲选项自动随草稿持久化；导出仅含结构占位与单换行（不浪费 25 格空行）
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setBuilderOpen(false)}
                className="riso-tool tap-compact px-2.5 py-1 text-2xs font-medium text-muted hover:text-ink"
              >
                收起提纲
              </button>
              <button
                type="button"
                onClick={handleAssembleIntoEditor}
                className="riso-pill tap-compact inline-flex items-center gap-1.5 bg-riso-butter px-3.5 py-1.5 text-2xs font-bold text-riso-ink hover:bg-riso-coral"
              >
                汇入提纲占位到稿纸
                <ArrowRight className="size-3" aria-hidden />
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
