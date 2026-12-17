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
  polishSubpointYuanDong,
  type YuanDongGenre,
  type YuanDongPolishStyle,
  type YuanDongStructureMode,
} from "@/lib/shenlun-yuandong-engine";
import { cn } from "@/lib/cn";

const THEME_TYPES = ["单主题", "双主题 AB", "双主题 ABC", "多主题"] as const;
const GENRES: readonly YuanDongGenre[] = ["议论文", "策论文", "政论文"];
const STRUCTURE_MODES: ReadonlyArray<{
  id: YuanDongStructureMode;
  label: string;
  hint: string;
}> = [
  { id: "yd-5", label: "袁东 5 段 (200×5)", hint: "1000字主力：开头+3分论点+结尾" },
  { id: "yd-6", label: "袁东 6 段 (200×6)", hint: "1200字：开头+4分论点+结尾" },
  { id: "bl-two-point", label: "白鹭二分+对策", hint: "仅找到2分论点：开头+2分论点+对策段+结尾" },
  { id: "bl-vertical", label: "白鹭纵式兜底", hint: "极抽象题救场：开头+破题+反面过渡+案例对策+结尾" },
];

const OPENING_IMPACT_PRESETS = [
  {
    label: "政治民生",
    text: "这事关人民群众的根本利益，事关政府治理能力和治理水平的提升，事关社会主义现代化建设事业的成败。",
  },
  {
    label: "基层治理",
    text: "这既是破解治理“堵点”的有效路径，也是打通服务“断点”的关键抓手，更是消除民生“痛点”、夯实基层善治根基的核心举措。",
  },
  {
    label: "科技创新",
    text: "创新是引领发展的第一动力，新质生产力的核心要素是科技创新，以科技创新推动产业创新，是实现高质量发展的必由之路。",
  },
  {
    label: "生态绿色",
    text: "良好生态环境是最公平的公共产品、最普惠的民生福祉，把生态优势转化为发展优势，是实现永续发展的必然选择。",
  },
  {
    label: "乡村振兴",
    text: "民族要复兴，乡村必振兴，统筹城乡融合与产业兴旺，是激活县域经济内生动能、绘就和美乡村画卷的关键之举。",
  },
] as const;

const OPENING_TRANSITIONS = [
  "雄关漫道真如铁，而今迈步从头越。",
  "扬帆起航正当时，砥砺奋进谱华章。",
  "追风赶月莫停留，平芜尽处是春山。",
  "历尽天华成此景，人间万事出艰辛。",
] as const;

function resolveInitialGenre(essayDrill: ShenlunEssayDrill | null): YuanDongGenre {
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
  wordLimit,
  essayDrill,
  scaffold,
  onChangeScaffold,
  onInsertText,
  onOpenArsenal,
}: {
  answerText: string;
  wordLimit: ShenlunWordLimit | null;
  essayDrill: ShenlunEssayDrill | null;
  scaffold: ShenlunScaffoldData;
  onChangeScaffold: (next: ShenlunScaffoldData) => void;
  onInsertText: (text: string, mode?: "cursor" | "append" | "replace") => void;
  onOpenArsenal: () => void;
}) {
  const [builderOpen, setBuilderOpen] = useState(false);
  const [weightOpen, setWeightOpen] = useState(false);
  const [genre, setGenre] = useState<YuanDongGenre>(() =>
    resolveInitialGenre(essayDrill),
  );
  const [structureMode, setStructureMode] = useState<YuanDongStructureMode>(() =>
    resolveInitialStructure(wordLimit),
  );
  const [polishStyle, setPolishStyle] =
    useState<YuanDongPolishStyle>("three-verbs");
  const [measureInput, setMeasureInput] = useState(["", "", "", ""]);
  const [effectInput, setEffectInput] = useState(["", "", "", ""]);
  const [openingQuote, setOpeningQuote] = useState("");
  const [openingImpactIdx, setOpeningImpactIdx] = useState(0);
  const [openingTransIdx, setOpeningTransIdx] = useState(0);
  const [selectedTheoryIds, setSelectedTheoryIds] = useState<string[]>([
    "",
    "",
    "",
    "",
  ]);

  const outline = scaffold.essayOutline ?? {
    themeType: essayDrill?.themeType ?? "单主题",
    title: "",
    thesis: "",
    points: ["", "", ""] as [string, string, string],
    materialBasis: "",
  };

  const keywords = useMemo(() => {
    const list: string[] = [];
    if (essayDrill?.keywords.a) list.push(essayDrill.keywords.a);
    if (essayDrill?.keywords.b) list.push(essayDrill.keywords.b);
    if (essayDrill?.keywords.c) list.push(essayDrill.keywords.c);
    return list;
  }, [essayDrill]);

  const diagnosis = useMemo(
    () =>
      analyzeEssayDraftYuanDong({
        answerText,
        wordLimit,
        keywords,
      }),
    [answerText, keywords, wordLimit],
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

  const handleApplyPolish = () => {
    const nextPoints: string[] = [];
    for (let i = 0; i < Math.max(3, pointCount); i += 1) {
      if (i < pointCount) {
        nextPoints.push(
          polishSubpointYuanDong({
            thesis: outline.thesis || outline.title,
            measure: measureInput[i] || `核心举措${i + 1}`,
            effect: effectInput[i] || `赋能高质量发展`,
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

  const buildOpeningParagraph = (): string => {
    const titleLine = outline.title.trim() || "【请结合题干原词拟定标题】";
    const thesisSentence =
      outline.thesis.trim() ||
      (outline.title.trim()
        ? `站在新的历史起点上，唯有${outline.title.trim()}，方能行稳致远。`
        : "【请在此写出与标题一致的总论点完整句。】");
    const quotePart = openingQuote.trim()
      ? `“${openingQuote.trim().replace(/^[“”"]+|[“”"]+$/gu, "")}。”`
      : "“志之所趋，无远弗届；穷山距海，不能限也。”";
    const impactPart =
      OPENING_IMPACT_PRESETS[openingImpactIdx]?.text ??
      OPENING_IMPACT_PRESETS[0].text;
    const transPart =
      OPENING_TRANSITIONS[openingTransIdx] ?? OPENING_TRANSITIONS[0];
    return `${quotePart}${impactPart}${transPart}${thesisSentence}`;
  };

  const handleInsertOpeningOnly = () => {
    const titleLine = outline.title.trim();
    const opening = buildOpeningParagraph();
    onInsertText(titleLine ? `${titleLine}\n\n${opening}` : opening, "cursor");
  };

  const handleAssembleIntoEditor = () => {
    const titleLine = outline.title.trim() || "【请结合题干原词拟定标题】";
    const thesisSentence =
      outline.thesis.trim() ||
      (outline.title.trim()
        ? `唯有${outline.title.trim()}，方能行稳致远。`
        : "【请结合题干与材料补全总论点。】");

    const paras: string[] = [titleLine, buildOpeningParagraph()];

    if (structureMode === "bl-vertical") {
      paras.push(
        `回顾时代脉搏，我们不难发现这一命题背后蕴含的深层逻辑。可见，${thesisSentence}`,
      );
      paras.push(
        `揆诸现实，一些领域的短板与堵点仍是困扰发展的一大顽疾。若任其发展，美好蓝图便难以真正落地生根。`,
      );
      paras.push(
        `君子之道，辟如行远，必自迩。结合给定材料中的典型实践，今后我们要从制度保障与实干落实两端精准发力，让理念真正落地见效。`,
      );
    } else {
      const activePts = outline.points.slice(0, pointCount);
      activePts.forEach((pt, idx) => {
        const head = pt.trim() || `分论点 ${idx + 1}：`;
        const theoryId = selectedTheoryIds[idx];
        const theoryCard = theoryId
          ? BAILU_THEORY_CARDS.find((c) => c.id === theoryId)
          : null;
        const theorySentence = theoryCard ? theoryCard.insertText : "";
        const bodyLead = theorySentence
          ? `${head}${theorySentence}放眼现实，结合材料实践加以推进，方能把这一举措落到实处。`
          : `${head}揆诸现实，破解相关堵点亟须精准施策。结合材料典型案例与全国实践拓展，事实充分证明，唯有把这一环节抓实抓细，方能见行见效。`;
        paras.push(bodyLead);
      });
      if (structureMode === "bl-two-point") {
        paras.push(
          `揆诸现实，推动蓝图落地离不开系统施策。今后，应从机制完善与基层执行两端协同发力，确保各项举措落到实处。`,
        );
      }
    }

    paras.push(
      `“道虽迩，不行不至；事虽小，不为不成。”${thesisSentence}唯有久久为功、步履铿锵，方能在新时代新征程上书写壮美新篇！`,
    );

    onInsertText(
      paras.join("\n\n"),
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
      {/* 顶部紧凑条：袁东积木开关 + 配重体检开关 + 武器库一键插句 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-accent/35 bg-accent/10 px-2 py-0.5 text-2xs font-bold text-accent">
            袁东 × 白鹭大作文
          </span>
          <span className="num font-mono text-2xs text-ink">
            正文 {diagnosis.bodyParagraphCount} 段 · {diagnosis.totalChars} 字
          </span>
          {essayDrill ? (
            <span className="hidden rounded-full border border-line bg-surface-2 px-2 py-0.5 text-2xs text-muted sm:inline">
              推荐：{essayDrill.genre} · {essayDrill.themeType}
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
                : `${warnOrDangerCount} 项配重/红线提醒`}
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setBuilderOpen((v) => !v)}
            className={cn(
              "riso-tool tap-compact inline-flex items-center gap-1 px-2.5 py-1 text-2xs font-medium",
              builderOpen
                ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                : "text-ink hover:bg-surface-2",
            )}
          >
            <Wand2 className="size-3" aria-hidden />
            {builderOpen ? "收起提纲积木" : "提纲积木"}
          </button>
          <button
            type="button"
            onClick={onOpenArsenal}
            className="riso-tool tap-compact inline-flex items-center gap-1 px-2.5 py-1 text-2xs font-medium text-ink hover:bg-surface-2"
          >
            <Sparkles className="size-3 text-mark" aria-hidden />
            武器库插句
          </button>
          <button
            type="button"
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
              袁东 200×5/200×6 配重 & 白鹭病文实时体检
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
          ) : null}

          {diagnosis.paragraphs.length > 0 ? (
            <div className="grid gap-1.5 sm:grid-cols-3 lg:grid-cols-5">
              {diagnosis.paragraphs.map((p) => (
                <div
                  key={p.index}
                  className={cn(
                    "rounded-control border px-2 py-1.5",
                    p.status === "ok"
                      ? "border-positive/35 bg-positive/8"
                      : p.status === "short"
                        ? "border-warning/40 bg-warning/10"
                        : "border-negative/35 bg-negative/8",
                  )}
                >
                  <div className="flex items-center justify-between font-semibold text-ink">
                    <span>{p.role}</span>
                    <span className="num font-mono">{p.charCount}字</span>
                  </div>
                  <p className="mt-0.5 truncate text-subtle">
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

      {/* 袁东提纲积木视图（含开头四步拼装器 + 分论点润色 + 白鹭哲理效应注入） */}
      {builderOpen ? (
        <div className="space-y-3 border-t border-line pt-3 text-2xs">
          {/* Step 1: 主题类型 & 结构 & 文体 */}
          <div className="grid gap-2.5 sm:grid-cols-3">
            <div className="space-y-1">
              <span className="font-semibold text-muted">1. 判主题类型</span>
              <div className="flex flex-wrap gap-1">
                {THEME_TYPES.map((t) => (
                  <button
                    key={t}
                    type="button"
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
                  setStructureMode(e.target.value as YuanDongStructureMode)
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
              <span className="font-semibold text-muted">3. 选文体样式</span>
              <div className="flex flex-wrap gap-1">
                {GENRES.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGenre(g)}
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

          {/* Step 2: 标题 = 总论点 */}
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="space-y-1">
              <span className="font-semibold text-ink">
                标题（对策 + 影响，保留题干原词）
              </span>
              <input
                type="text"
                value={outline.title}
                onChange={(e) => updateOutline({ title: e.target.value })}
                placeholder="例：立足科技创新 推动产业提质增效"
                className="w-full rounded-control border border-line bg-surface px-2.5 py-1.5 text-xs text-ink placeholder:text-subtle"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-ink">
                开头尾句总论点（= 标题完整句）
              </span>
              <input
                type="text"
                value={outline.thesis}
                onChange={(e) => updateOutline({ thesis: e.target.value })}
                placeholder="例：唯有坚持科技创新，方能推动产业提质增效。"
                className="w-full rounded-control border border-line bg-surface px-2.5 py-1.5 text-xs text-ink placeholder:text-subtle"
              />
            </label>
          </div>

          {/* Step 2.5: 袁东开头四步拼装器 */}
          <div className="space-y-2 rounded-control border border-line bg-surface-2/50 p-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-ink">
                袁东开头四步拼装（题干/材料名言 + 五位一体影响 + 过渡句 + 总论点）
              </span>
              <button
                type="button"
                onClick={handleInsertOpeningOnly}
                className="riso-tool tap-compact px-2 py-0.5 text-2xs font-semibold text-mark hover:bg-surface"
              >
                仅插入开头段
              </button>
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              <input
                type="text"
                value={openingQuote}
                onChange={(e) => setOpeningQuote(e.target.value)}
                placeholder="① 粘贴题干划线句/材料名言"
                className="rounded-control border border-line bg-surface px-2 py-1 text-2xs text-ink placeholder:text-subtle"
              />
              <select
                value={openingImpactIdx}
                onChange={(e) => setOpeningImpactIdx(Number(e.target.value))}
                aria-label="选择五位一体宏观影响句"
                className="rounded-control border border-line bg-surface px-2 py-1 text-2xs text-ink"
              >
                {OPENING_IMPACT_PRESETS.map((p, idx) => (
                  <option key={p.label} value={idx}>
                    ② 五位一体：{p.label}
                  </option>
                ))}
              </select>
              <select
                value={openingTransIdx}
                onChange={(e) => setOpeningTransIdx(Number(e.target.value))}
                aria-label="选择过渡金句"
                className="rounded-control border border-line bg-surface px-2 py-1 text-2xs text-ink"
              >
                {OPENING_TRANSITIONS.map((t, idx) => (
                  <option key={t} value={idx}>
                    ③ {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Step 3: 分论点 + 袁东一键排比润色器 + 白鹭哲理效应配对 */}
          {structureMode !== "bl-vertical" ? (
            <div className="space-y-2 rounded-control border border-line bg-surface-2/50 p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-ink">
                  分论点（{pointCount} 条）· 袁东润色 & 白鹭哲理/效应理证配对
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    value={polishStyle}
                    onChange={(e) =>
                      setPolishStyle(e.target.value as YuanDongPolishStyle)
                    }
                    aria-label="选择袁东排比润色样式"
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
                    一键排比润色
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {Array.from({ length: pointCount }).map((_, idx) => (
                  <div key={idx} className="space-y-1">
                    <div className="grid gap-1.5 sm:grid-cols-[110px_110px_minmax(0,1fr)_140px]">
                      <input
                        type="text"
                        value={measureInput[idx] ?? ""}
                        onChange={(e) =>
                          setMeasureInput((prev) =>
                            prev.map((v, i) => (i === idx ? e.target.value : v)),
                          )
                        }
                        placeholder={`对策词 ${idx + 1}`}
                        className="rounded-control border border-line bg-surface px-2 py-1 text-2xs text-ink placeholder:text-subtle"
                      />
                      <input
                        type="text"
                        value={effectInput[idx] ?? ""}
                        onChange={(e) =>
                          setEffectInput((prev) =>
                            prev.map((v, i) => (i === idx ? e.target.value : v)),
                          )
                        }
                        placeholder={`影响词 ${idx + 1}`}
                        className="rounded-control border border-line bg-surface px-2 py-1 text-2xs text-ink placeholder:text-subtle"
                      />
                      <input
                        type="text"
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
                        placeholder={`分论点 ${idx + 1} 完整句`}
                        className="rounded-control border border-line bg-surface px-2 py-1 text-2xs text-ink placeholder:text-subtle"
                      />
                      <select
                        value={selectedTheoryIds[idx] ?? ""}
                        onChange={(e) =>
                          setSelectedTheoryIds((prev) =>
                            prev.map((v, i) => (i === idx ? e.target.value : v)),
                          )
                        }
                        aria-label={`第 ${idx + 1} 段理证原理`}
                        className="rounded-control border border-line bg-surface px-1.5 py-1 text-2xs text-muted"
                      >
                        <option value="">＋ 白鹭哲理/效应</option>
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
            </div>
          ) : (
            <p className="rounded-control border border-mark/30 bg-mark/8 px-3 py-2 text-2xs text-ink">
              已切至<strong>白鹭「起承转合纵式」应急结构</strong>：开头段 →
              破题段 → 反面过渡段（揆诸现实）→ 案例式对策段 → 四步结尾。点击下方即可一键带入完整 5 段骨架。
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-subtle">
              提纲自动随草稿持久化；也可直接关闭积木在下方盲写
            </span>
            <button
              type="button"
              onClick={handleAssembleIntoEditor}
              className="riso-pill tap-compact inline-flex items-center gap-1.5 bg-riso-butter px-3.5 py-1.5 text-2xs font-bold text-riso-ink hover:bg-riso-coral"
            >
              一键汇入下方稿纸
              <ArrowRight className="size-3" aria-hidden />
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
