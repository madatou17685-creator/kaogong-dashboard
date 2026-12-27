/**
 * 题库强门禁校验器（npm run qbank:verify 与 verify --only=QB 调用）
 *
 * 配置驱动支持两类结构（兼容未来言语/判断/图推/数量单题型扩展）：
 *  - material-sets（如资料分析：每套 M 篇 × K 题 = N 题，含材料定位与基准分校验）
 *  - standalone-sets（如言语/判断/图推/数量：每套 N 道独立题，不强锁 4 篇 × 5 题）
 *
 * 强制校验：
 *  1. manifest 完备性、套/题总数、categoryCounts 与 pitfallQuestionIds 一致性；
 *  2. 套内题号 1..questionsPerSet 连续无重、ID 全局唯一、跨套无非通用重复题干；
 *  3. 【全篇答案】与该篇单题参考答案 100% 一致；
 *  4. 题目/解析交叉比对通过，选项 A/B/C/D 完整（文字或图片），q.category === normalizeQbankCategory(q.questionType)；
 *  5. 材料定位（空 quote / 越界 paragraphIndex / 块或文本命中）与表格标题/列宽语义完备性；
 *  6. 所有引用图片存在、非空、SHA-256 校验通过、assets/ 零孤立文件且单图 >200KB 告警；
 *  7. 提交前可见字段零剧透关键词扫描（含扩展正则）。
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import type { RawTableCell, RawTableData, RawTableHeader } from "@kg/tutorial";
import {
  QBANK_PITFALL_ACCURACY_THRESHOLD,
  TUXING_QBANK_CATEGORY_SET,
  analyzeMaterialLocatorMatches,
  isQbankPitfallQuestion,
  normalizeQbankCategory,
} from "./client.ts";
import { loadQbankManifest, loadQbankSet, qbankContentDir } from "./loader.ts";
import { getQbankDefinition } from "./registry.ts";
import type {
  QbankMedia,
  QbankOptionKey,
  QbankStructureSpec,
  QbankValidationIssue,
  QbankValidationReport,
} from "./types.ts";

const SAFE_ASSET_SRC = /^assets\/([a-f0-9]{64})\.(png|webp|jpe?g)$/;
const EXPECTED_OPTION_KEYS: readonly QbankOptionKey[] = ["A", "B", "C", "D"];
const OVERSIZED_ASSET_BYTES = 200 * 1024;
const GENERIC_STEM_RE =
  /^(以下|下列|能够|不能|关于|根据上述|根据资料|由上述|下列说法|把下面的六个图形分为两类|从所给的四个选项中|请从所给的四个选项中|从四个图中选出|左边给定的是|左图给定的是|下图为给定|下图给定)/u;

const SPOILER_PATTERNS: ReadonlyArray<{ label: string; pattern: RegExp }> = [
  { label: "【参考答案", pattern: /【\s*参考答案/u },
  { label: "【全篇答案", pattern: /【\s*全篇答案/u },
  { label: "【题型分类", pattern: /【\s*题型分类/u },
  { label: "【实战解析/参考解析", pattern: /【\s*实战解析|参考解析/u },
  { label: "花生批注/花生十三", pattern: /花生批注|花生十三/u },
  { label: "题目定位标注", pattern: /[（(]\s*第\s*[一二三四五1-5]\s*题/u },
  {
    label: "答案泄露",
    pattern: /答案\s*[为是：:]\s*[ABCD]|本题选\s*[ABCD]|故\s*选\s*[ABCD]/u,
  },
  { label: "正确率泄露", pattern: /正确率\s*[为是：:]?\s*\d+%/u },
  { label: "思路/规律/点拨泄露", pattern: /(?:思路|规律|命题点拨)\s*[：:]/u },
  { label: "超格水印", pattern: /超格学员专用/u },
  { label: "真题出处前缀", pattern: /[（(]\s*2\d\s*[\u4e00-\u9fa5]+[^）)]*[）)]/u },
];

const DEFAULT_STRUCTURE: QbankStructureSpec = {
  kind: "material-sets",
  materialsPerSet: 4,
  questionsPerMaterial: 5,
  questionsPerSet: 20,
  hasBenchmark: true,
};

function checkSpoilerText(
  text: string,
  scope: string,
  issues: QbankValidationIssue[],
): void {
  for (const rule of SPOILER_PATTERNS) {
    if (rule.pattern.test(text)) {
      issues.push({
        level: "error",
        code: "PRE_SUBMIT_SPOILER",
        scope,
        message: `提交前字段包含疑似剧透词「${rule.label}」: ${text.slice(0, 60)}`,
      });
    }
  }
}

function extractCellText(cell: RawTableCell | RawTableHeader): string {
  if (typeof cell === "string") return cell;
  if (Array.isArray(cell)) return cell.map((t) => t.text ?? "").join("");
  if (cell && typeof cell === "object" && "content" in cell) {
    const c = cell.content;
    if (typeof c === "string") return c;
    if (Array.isArray(c)) return c.map((t) => t.text ?? "").join("");
  }
  return "";
}

function checkTableSemanticsAndSpoilers(
  table: RawTableData,
  scope: string,
  issues: QbankValidationIssue[],
): void {
  if (typeof table.title !== "string" || table.title.trim().length === 0) {
    issues.push({
      level: "error",
      code: "TABLE_MISSING_TITLE",
      scope: `${scope}.title`,
      message: "统计表缺少非空 title",
    });
  } else {
    checkSpoilerText(table.title, `${scope}.title`, issues);
  }
  if (typeof table.caption === "string") {
    checkSpoilerText(table.caption, `${scope}.caption`, issues);
  }
  for (const col of table.columns ?? []) {
    checkSpoilerText(col, `${scope}.columns`, issues);
  }
  for (const row of table.headerRows ?? []) {
    for (const cell of row) {
      checkSpoilerText(extractCellText(cell), `${scope}.headerRows`, issues);
    }
  }
  for (const row of table.rows ?? []) {
    for (const cell of row) {
      checkSpoilerText(extractCellText(cell), `${scope}.rows`, issues);
    }
  }

  const rows = table.rows ?? [];
  if (rows.length === 0) {
    issues.push({
      level: "error",
      code: "EMPTY_TABLE",
      scope,
      message: "表格 rows 不能为空",
    });
    return;
  }

  const maxRowLen = Math.max(...rows.map((r) => r.length));
  const hasCols = Array.isArray(table.columns) && table.columns.length > 0;
  const hasHR = Array.isArray(table.headerRows) && table.headerRows.length > 0;
  if (hasCols && table.columns!.length !== maxRowLen) {
    issues.push({
      level: "error",
      code: "TABLE_COLUMN_MISMATCH",
      scope,
      message: `表格 columns.length=${table.columns!.length} 与最大行宽 ${maxRowLen} 不一致`,
    });
  }
  const hasRowSpan = rows.some((r) =>
    r.some(
      (c) =>
        typeof c === "object" &&
        c !== null &&
        !Array.isArray(c) &&
        typeof c.rowSpan === "number" &&
        c.rowSpan > 1,
    ),
  );
  if (!hasCols && !hasHR && !hasRowSpan) {
    issues.push({
      level: "warning",
      code: "TABLE_MISSING_HEADER",
      scope,
      message: "常规表格同时缺少 columns 与 headerRows 表头定义",
    });
  }
}

function checkAsset(
  media: QbankMedia,
  contentDir: string,
  scope: string,
  seenAssets: Set<string>,
  issues: QbankValidationIssue[],
  checkAltSpoiler: boolean,
): void {
  if (checkAltSpoiler) {
    checkSpoilerText(media.alt, `${scope}.alt`, issues);
    if (media.caption) {
      checkSpoilerText(media.caption, `${scope}.caption`, issues);
    }
  }
  const match = SAFE_ASSET_SRC.exec(media.src);
  if (!match) {
    issues.push({
      level: "error",
      code: "BAD_ASSET_PATH",
      scope,
      message: `非法图片路径 "${media.src}"（必须匹配 assets/{sha256}.{png|webp|jpg}）`,
    });
    return;
  }
  const expectedSha = match[1]!;
  const fullPath = path.join(contentDir, media.src);
  if (!existsSync(fullPath)) {
    issues.push({
      level: "error",
      code: "MISSING_ASSET",
      scope,
      message: `图片文件不存在: ${media.src}`,
    });
    return;
  }
  const info = statSync(fullPath);
  if (!info.isFile() || info.size <= 0) {
    issues.push({
      level: "error",
      code: "EMPTY_ASSET",
      scope,
      message: `图片文件为空或非常规文件: ${media.src}`,
    });
    return;
  }
  if (!seenAssets.has(media.src)) {
    const bytes = readFileSync(fullPath);
    const actualSha = createHash("sha256").update(bytes).digest("hex");
    if (actualSha !== expectedSha) {
      issues.push({
        level: "error",
        code: "ASSET_SHA_MISMATCH",
        scope,
        message: `图片 SHA-256 不匹配: 文件名=${expectedSha.slice(0, 12)} 实际=${actualSha.slice(0, 12)}`,
      });
    }
    if (info.size > OVERSIZED_ASSET_BYTES) {
      issues.push({
        level: "warning",
        code: "OVERSIZED_ASSET",
        scope,
        message: `图片超过 200KB（${Math.round(info.size / 1024)}KB）: ${media.src}`,
      });
    }
    seenAssets.add(media.src);
  }
}

export function validateQbankBank(
  bankKey: string,
  options?: { contentDir?: string; structure?: QbankStructureSpec },
): QbankValidationReport {
  const issues: QbankValidationIssue[] = [];
  const contentDir = options?.contentDir ?? qbankContentDir(bankKey);
  if (!contentDir) {
    return {
      bankKey,
      ok: false,
      readySets: 0,
      readyMaterials: 0,
      readyQuestions: 0,
      assetCount: 0,
      peanutNoteCount: 0,
      issues: [
        {
          level: "error",
          code: "UNKNOWN_BANK",
          scope: bankKey,
          message: `未注册的题库 key: ${bankKey}`,
        },
      ],
    };
  }

  const manifest = loadQbankManifest(bankKey, contentDir);
  if (!manifest) {
    return {
      bankKey,
      ok: false,
      readySets: 0,
      readyMaterials: 0,
      readyQuestions: 0,
      assetCount: 0,
      peanutNoteCount: 0,
      issues: [
        {
          level: "error",
          code: "MISSING_MANIFEST",
          scope: bankKey,
          message: `缺少 manifest.json (${contentDir})`,
        },
      ],
    };
  }

  if (manifest.bankKey !== bankKey) {
    issues.push({
      level: "error",
      code: "MANIFEST_KEY_MISMATCH",
      scope: "manifest",
      message: `manifest.bankKey=${manifest.bankKey} 与预期 ${bankKey} 不一致`,
    });
  }

  const def = getQbankDefinition(bankKey);
  const structure: QbankStructureSpec =
    options?.structure ??
    manifest.structure ??
    def?.structure ??
    DEFAULT_STRUCTURE;

  const seenQuestionIds = new Set<string>();
  const seenAssets = new Set<string>();
  const seenNonGenericStems = new Map<string, string>();
  const actualCategoryCounts = new Map<string, number>();
  const actualPitfallIds = new Set<string>();
  const pitfallThreshold =
    manifest.pitfallThreshold ?? QBANK_PITFALL_ACCURACY_THRESHOLD;

  let readySets = 0;
  let readyMaterials = 0;
  let readyQuestions = 0;
  let peanutNoteCount = 0;

  const readySummaries = manifest.sets.filter((s) => s.status === "ready");
  if (readySummaries.length !== manifest.readySetCount) {
    issues.push({
      level: "error",
      code: "MANIFEST_SET_COUNT_MISMATCH",
      scope: "manifest",
      message: `manifest.readySetCount=${manifest.readySetCount}，但 status=ready 套数为 ${readySummaries.length}`,
    });
  }

  for (const summary of readySummaries) {
    const setScope = `set-${String(summary.setNo).padStart(2, "0")}`;
    const setData = loadQbankSet(bankKey, summary.setNo, contentDir);
    if (!setData) {
      issues.push({
        level: "error",
        code: "MISSING_SET_FILE",
        scope: setScope,
        message: `manifest 标记为 ready，但缺少 sets/${setScope}.json`,
      });
      continue;
    }

    readySets += 1;
    const expectedQCount = summary.questionCount || structure.questionsPerSet;

    if (structure.hasBenchmark) {
      if (!setData.benchmark) {
        issues.push({
          level: "error",
          code: "INVALID_BENCHMARK",
          scope: setScope,
          message: "题库要求包含基准分 benchmark，但当前为 null",
        });
      } else {
        const benchSum =
          setData.benchmark.peanutAvgCorrect + setData.benchmark.peanutAvgWrong;
        if (benchSum < expectedQCount - 0.2 || benchSum > expectedQCount + 0.2) {
          issues.push({
            level: "error",
            code: "INVALID_BENCHMARK",
            scope: setScope,
            message: `基准对/错题数之和异常: ${setData.benchmark.peanutAvgCorrect} + ${setData.benchmark.peanutAvgWrong} = ${benchSum}（期望 ≈ ${expectedQCount}）`,
          });
        }
      }
    }

    if (
      structure.kind === "material-sets" &&
      structure.materialsPerSet !== undefined &&
      setData.materials.length !== structure.materialsPerSet
    ) {
      issues.push({
        level: "error",
        code: "MATERIAL_COUNT_INVALID",
        scope: setScope,
        message: `材料数必须为 ${structure.materialsPerSet}，实际为 ${setData.materials.length}`,
      });
    } else if (setData.materials.length === 0) {
      issues.push({
        level: "error",
        code: "MATERIAL_COUNT_INVALID",
        scope: setScope,
        message: "套卷至少需包含 1 个题组容器",
      });
    }

    const seenSetQuestionNos = new Set<number>();

    for (const mat of setData.materials) {
      readyMaterials += 1;
      const matScope = `${setScope}.m${mat.materialNo}`;

      if (
        structure.kind === "material-sets" &&
        (!mat.sourceExam || mat.sourceExam.trim().length === 0)
      ) {
        issues.push({
          level: "error",
          code: "MISSING_SOURCE_EXAM",
          scope: matScope,
          message: "缺少真题出处 sourceExam",
        });
      }

      if (
        structure.kind === "material-sets" &&
        structure.questionsPerMaterial !== undefined &&
        mat.questions.length !== structure.questionsPerMaterial
      ) {
        issues.push({
          level: "error",
          code: "MATERIAL_QUESTION_COUNT_INVALID",
          scope: matScope,
          message: `每篇材料必须包含 ${structure.questionsPerMaterial} 题，实际为 ${mat.questions.length}`,
        });
      }

      // 校验材料块（防剧透 + 表格语义 + 资产完整性）
      const paragraphCount = mat.blocks.filter(
        (b) => b.type === "paragraph",
      ).length;
      mat.blocks.forEach((block, bi) => {
        const bScope = `${matScope}.block[${bi}]`;
        if (block.type === "paragraph" || block.type === "note") {
          checkSpoilerText(block.text, bScope, issues);
        } else if (block.type === "table") {
          checkTableSemanticsAndSpoilers(block.table, bScope, issues);
        } else if (block.type === "figure") {
          checkAsset(block.media, contentDir, bScope, seenAssets, issues, true);
        }
      });

      // 校验材料定位（空 quote / 越界 paragraphIndex）
      if (Array.isArray(mat.locators)) {
        mat.locators.forEach((loc, li) => {
          const lScope = `${matScope}.locators[${li}](q${loc.questionNo})`;
          if (typeof loc.quote !== "string" || loc.quote.trim().length === 0) {
            issues.push({
              level: "error",
              code: "LOCATOR_EMPTY_QUOTE",
              scope: lScope,
              message: "材料定位条缺少非空 quote",
            });
          }
          if (
            loc.paragraphIndex !== undefined &&
            (!Number.isInteger(loc.paragraphIndex) ||
              loc.paragraphIndex < 0 ||
              loc.paragraphIndex >= paragraphCount)
          ) {
            issues.push({
              level: "error",
              code: "LOCATOR_PARAGRAPH_OOB",
              scope: lScope,
              message: `locator.paragraphIndex=${loc.paragraphIndex} 越界（该篇共 ${paragraphCount} 段文字）`,
            });
          }
        });
      }

      // 校验【全篇答案】与该篇单题参考答案 100% 一致
      const joinedAnswers = mat.questions.map((q) => q.answer).join("");
      const expectedKeyRe = new RegExp(`^[ABCD]{${mat.questions.length}}$`);
      if (mat.questions.length > 0) {
        if (!expectedKeyRe.test(mat.fullAnswerKey)) {
          issues.push({
            level: "error",
            code: "INVALID_FULL_ANSWER_KEY",
            scope: matScope,
            message: `【全篇答案】格式异常: "${mat.fullAnswerKey}"（应为 ${mat.questions.length} 位 ABCD 字母）`,
          });
        } else if (mat.fullAnswerKey !== joinedAnswers) {
          issues.push({
            level: "error",
            code: "FULL_ANSWER_MISMATCH",
            scope: matScope,
            message: `【全篇答案】不一致: fullAnswerKey=${mat.fullAnswerKey} vs 单题答案=${joinedAnswers}`,
          });
        }
      }

      for (const q of mat.questions) {
        readyQuestions += 1;
        const qScope = `${setScope}.q${String(q.questionNo).padStart(2, "0")}`;

        if (seenQuestionIds.has(q.id)) {
          issues.push({
            level: "error",
            code: "DUPLICATE_QUESTION_ID",
            scope: qScope,
            message: `重复题目 ID: ${q.id}`,
          });
        }
        seenQuestionIds.add(q.id);

        if (seenSetQuestionNos.has(q.questionNo)) {
          issues.push({
            level: "error",
            code: "DUPLICATE_QUESTION_NO",
            scope: qScope,
            message: `套内题号重复: ${q.questionNo}`,
          });
        }
        seenSetQuestionNos.add(q.questionNo);

        // 非通用题干重复检测（含图推 stemMedia 复合键，避免同文案不同图误报）
        const normStem = q.stem
          .replace(/\s+/g, "")
          .replace(/[：:？?。，、()（）]/g, "");
        if (!GENERIC_STEM_RE.test(normStem) && normStem.length >= 16) {
          const optionMediaKey = q.options
            .map((o) => o.media?.src ?? "")
            .filter(Boolean)
            .join("|");
          const stemKey = q.stemMedia
            ? `${normStem}::${q.stemMedia.src}`
            : optionMediaKey
              ? `${normStem}::opts:${optionMediaKey}`
              : normStem;
          const prevId = seenNonGenericStems.get(stemKey);
          if (prevId) {
            issues.push({
              level: "error",
              code: "DUPLICATE_STEM",
              scope: qScope,
              message: `疑似重复题干（与 ${prevId} 完全一致）: ${q.stem.slice(0, 48)}`,
            });
          } else {
            seenNonGenericStems.set(stemKey, q.id);
          }
        }

        // 防剧透检查：题干
        checkSpoilerText(q.stem, `${qScope}.stem`, issues);
        if (q.stemMedia) {
          checkAsset(
            q.stemMedia,
            contentDir,
            `${qScope}.stemMedia`,
            seenAssets,
            issues,
            true,
          );
        }

        // 选项完备性 + 图片选项 + 防剧透
        if (q.options.length !== 4) {
          issues.push({
            level: "error",
            code: "INVALID_OPTION_COUNT",
            scope: qScope,
            message: `选项数量必须为 4，实际为 ${q.options.length}`,
          });
        } else {
          const keys = q.options.map((o) => o.key).join("");
          if (keys !== EXPECTED_OPTION_KEYS.join("")) {
            issues.push({
              level: "error",
              code: "INVALID_OPTION_KEYS",
              scope: qScope,
              message: `选项键顺序必须为 ABCD，实际为 "${keys}"`,
            });
          }
          for (const opt of q.options) {
            const hasText =
              typeof opt.text === "string" && opt.text.trim().length > 0;
            const hasMedia = Boolean(opt.media);
            if (!hasText && !hasMedia) {
              issues.push({
                level: "error",
                code: "EMPTY_OPTION",
                scope: `${qScope}.opt${opt.key}`,
                message: `选项 ${opt.key} 既无文字也无图片`,
              });
            }
            if (hasText && opt.text) {
              checkSpoilerText(opt.text, `${qScope}.opt${opt.key}`, issues);
            }
            if (opt.media) {
              checkAsset(
                opt.media,
                contentDir,
                `${qScope}.opt${opt.key}.media`,
                seenAssets,
                issues,
                true,
              );
            }
          }
        }

        // 答案、正确率、解析、题型归一化一致性
        if (!EXPECTED_OPTION_KEYS.includes(q.answer)) {
          issues.push({
            level: "error",
            code: "INVALID_ANSWER",
            scope: qScope,
            message: `非法参考答案: "${String(q.answer)}"`,
          });
        }
        if (structure.hasReferenceAccuracy === false) {
          if (q.referenceAccuracy !== undefined) {
            issues.push({
              level: "error",
              code: "UNEXPECTED_ACCURACY",
              scope: qScope,
              message: `该题库无真实参考正确率（hasReferenceAccuracy=false），严禁编造 referenceAccuracy=${String(q.referenceAccuracy)}`,
            });
          }
        } else if (
          typeof q.referenceAccuracy !== "number" ||
          !Number.isInteger(q.referenceAccuracy) ||
          q.referenceAccuracy < 0 ||
          q.referenceAccuracy > 100
        ) {
          issues.push({
            level: "error",
            code: "INVALID_ACCURACY",
            scope: qScope,
            message: `非法参考正确率: ${String(q.referenceAccuracy)}`,
          });
        }
        if (!q.questionType || q.questionType.trim().length === 0) {
          issues.push({
            level: "error",
            code: "MISSING_QUESTION_TYPE",
            scope: qScope,
            message: "缺少【题型分类】",
          });
        } else if (structure.kind === "material-sets") {
          const expectedCategory = normalizeQbankCategory(q.questionType);
          if (q.category !== expectedCategory) {
            issues.push({
              level: "error",
              code: "CATEGORY_MISMATCH",
              scope: qScope,
              message: `category="${q.category}" 与 normalizeQbankCategory("${q.questionType}")="${expectedCategory}" 不一致`,
            });
          }
        } else if (
          def?.subject === "tuxing" &&
          !TUXING_QBANK_CATEGORY_SET.has(q.category)
        ) {
          issues.push({
            level: "error",
            code: "INVALID_TUXING_CATEGORY",
            scope: qScope,
            message: `图推主分类 "${q.category}" 不在规范 9 大类中`,
          });
        }

        actualCategoryCounts.set(
          q.category,
          (actualCategoryCounts.get(q.category) ?? 0) + 1,
        );
        if (isQbankPitfallQuestion(q, pitfallThreshold)) {
          actualPitfallIds.add(q.id);
        }

        if (!Array.isArray(q.analysis) || q.analysis.length === 0) {
          issues.push({
            level: "error",
            code: "MISSING_ANALYSIS",
            scope: qScope,
            message: "缺少【实战解析】",
          });
        }

        if (Array.isArray(q.peanutNotes) && q.peanutNotes.length > 0) {
          peanutNoteCount += 1;
          q.peanutNotes.forEach((pn, pi) => {
            if (pn.diagramMedia) {
              checkAsset(
                pn.diagramMedia,
                contentDir,
                `${qScope}.peanutNotes[${pi}].diagramMedia`,
                seenAssets,
                issues,
                false,
              );
            }
          });
        }

        // 材料定位匹配率检查（仅当该材料包含 locators 且为材料题型时）
        if (
          structure.kind === "material-sets" &&
          mat.blocks.length > 0 &&
          mat.locators.length > 0
        ) {
          const qLocs = mat.locators.filter((l) => l.questionNo === q.questionNo);
          if (qLocs.length > 0) {
            const match = analyzeMaterialLocatorMatches(mat.blocks, qLocs);
            if (match.kind === "none") {
              issues.push({
                level: "error",
                code: "LOCATOR_UNMATCHED",
                scope: qScope,
                message: "该题全部材料定位条均无法在材料块中命中",
              });
            }
          }
        }

        // 题目.pdf vs 解析.pdf 交叉比对门禁
        if (!q.crossCheck.stemMatches) {
          issues.push({
            level: "error",
            code: "CROSSCHECK_STEM_MISMATCH",
            scope: qScope,
            message: `题目.pdf(p.${q.crossCheck.questionPdfPage}) 与解析.pdf(p.${q.crossCheck.answerPdfPage}) 题干比对未通过`,
          });
        }
        if (!q.crossCheck.optionsMatch || q.crossCheck.optionCount !== 4) {
          issues.push({
            level: "error",
            code: "CROSSCHECK_OPTIONS_MISMATCH",
            scope: qScope,
            message: `题目.pdf(p.${q.crossCheck.questionPdfPage}) 与解析.pdf(p.${q.crossCheck.answerPdfPage}) 选项比对未通过`,
          });
        }
      }
    }

    // 校验题号 1..expectedQCount 连续完整
    for (let no = 1; no <= expectedQCount; no += 1) {
      if (!seenSetQuestionNos.has(no)) {
        issues.push({
          level: "error",
          code: "MISSING_QUESTION_NO",
          scope: setScope,
          message: `套内缺少题号 ${no}`,
        });
      }
    }
  }

  if (readyQuestions !== manifest.readyQuestionCount) {
    issues.push({
      level: "error",
      code: "MANIFEST_QUESTION_COUNT_MISMATCH",
      scope: "manifest",
      message: `manifest.readyQuestionCount=${manifest.readyQuestionCount}，实际加载题数为 ${readyQuestions}`,
    });
  }

  // 校验 manifest.categoryCounts 与实际分布一致
  const manifestCatMap = new Map(
    (manifest.categoryCounts ?? []).map((c) => [c.category, c.count]),
  );
  for (const [cat, cnt] of actualCategoryCounts) {
    if (manifestCatMap.get(cat) !== cnt) {
      issues.push({
        level: "error",
        code: "MANIFEST_CATEGORY_MISMATCH",
        scope: "manifest.categoryCounts",
        message: `分类「${cat}」manifest=${manifestCatMap.get(cat) ?? 0} 与实际 ${cnt} 不一致`,
      });
    }
  }
  for (const [cat, cnt] of manifestCatMap) {
    if ((actualCategoryCounts.get(cat) ?? 0) !== cnt) {
      issues.push({
        level: "error",
        code: "MANIFEST_CATEGORY_MISMATCH",
        scope: "manifest.categoryCounts",
        message: `manifest 多出或失配分类「${cat}」=${cnt}`,
      });
    }
  }

  // 校验 manifest.pitfallQuestionIds 与实际坑题集合一致
  const manifestPitfalls = new Set(manifest.pitfallQuestionIds ?? []);
  if (
    manifestPitfalls.size !== actualPitfallIds.size ||
    [...actualPitfallIds].some((id) => !manifestPitfalls.has(id))
  ) {
    issues.push({
      level: "error",
      code: "MANIFEST_PITFALL_MISMATCH",
      scope: "manifest.pitfallQuestionIds",
      message: `manifest 坑题数 ${manifestPitfalls.size} 与实际 ${actualPitfallIds.size} 不一致`,
    });
  }

  // 校验 assets/ 目录零孤立未引用文件
  const assetsDir = path.join(contentDir, "assets");
  if (existsSync(assetsDir)) {
    const diskFiles = readdirSync(assetsDir).filter((f) => !f.startsWith("."));
    for (const file of diskFiles) {
      const rel = `assets/${file}`;
      if (!seenAssets.has(rel)) {
        issues.push({
          level: "error",
          code: "ORPHAN_ASSET",
          scope: rel,
          message: `存在未被任何题库 JSON 引用的孤立图片资产: ${rel}`,
        });
      }
    }
  }

  const hasError = issues.some((i) => i.level === "error");
  return {
    bankKey,
    ok: !hasError,
    readySets,
    readyMaterials,
    readyQuestions,
    assetCount: seenAssets.size,
    peanutNoteCount,
    issues,
  };
}
