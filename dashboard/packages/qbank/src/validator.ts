/**
 * 题库强门禁校验器（npm run qbank:verify 调用）
 *
 * 强制校验：
 *  1. manifest 完备性与套/题总数一致；
 *  2. 每个 ready 套严格 4 篇 × 5 题 = 20 题、题号 1..20 连续无重、ID 全局唯一；
 *  3. 【全篇答案】5 字母与该篇 5 道单题 reference answer 100% 一致；
 *  4. 题目.pdf 与解析.pdf 题干/选项交叉比对通过，选项 A/B/C/D 完整（文字或图片）；
 *  5. 所有引用图片资产存在、非空、且文件名 SHA-256 与文件内容一致；
 *  6. 提交前可见字段零剧透关键词扫描。
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import type { RawTableCell, RawTableHeader, RawTableData } from "@kg/tutorial";
import { loadQbankManifest, loadQbankSet, qbankContentDir } from "./loader.ts";
import type {
  QbankMedia,
  QbankOptionKey,
  QbankValidationIssue,
  QbankValidationReport,
} from "./types.ts";

const SAFE_ASSET_SRC = /^assets\/([a-f0-9]{64})\.(png|webp|jpe?g)$/;
const EXPECTED_OPTION_KEYS: readonly QbankOptionKey[] = ["A", "B", "C", "D"];

const SPOILER_PATTERNS: ReadonlyArray<{ label: string; pattern: RegExp }> = [
  { label: "【参考答案", pattern: /【\s*参考答案/u },
  { label: "【全篇答案", pattern: /【\s*全篇答案/u },
  { label: "【题型分类", pattern: /【\s*题型分类/u },
  { label: "【实战解析", pattern: /【\s*实战解析/u },
  { label: "花生批注", pattern: /花生批注/u },
  { label: "题目定位标注", pattern: /[（(]\s*第\s*[一二三四五1-5]\s*题/u },
  { label: "答案泄露", pattern: /答案\s*[为是：:]\s*[ABCD]/u },
];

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

function checkTableSpoilers(
  table: RawTableData,
  scope: string,
  issues: QbankValidationIssue[],
): void {
  if (typeof table.title === "string") {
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
    seenAssets.add(media.src);
  }
}

export function validateQbankBank(
  bankKey: string,
  options?: { contentDir?: string },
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

  const seenQuestionIds = new Set<string>();
  const seenAssets = new Set<string>();
  let readySets = 0;
  let readyMaterials = 0;
  let readyQuestions = 0;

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
    const benchSum =
      setData.benchmark.peanutAvgCorrect + setData.benchmark.peanutAvgWrong;
    if (benchSum < 19.8 || benchSum > 20.2) {
      issues.push({
        level: "error",
        code: "INVALID_BENCHMARK",
        scope: setScope,
        message: `花生平均对/错题数之和异常: ${setData.benchmark.peanutAvgCorrect} + ${setData.benchmark.peanutAvgWrong} = ${benchSum}`,
      });
    }

    if (setData.materials.length !== 4) {
      issues.push({
        level: "error",
        code: "MATERIAL_COUNT_INVALID",
        scope: setScope,
        message: `材料数必须为 4，实际为 ${setData.materials.length}`,
      });
    }

    const seenSetQuestionNos = new Set<number>();

    for (const mat of setData.materials) {
      readyMaterials += 1;
      const matScope = `${setScope}.m${mat.materialNo}`;

      if (!mat.sourceExam || mat.sourceExam.trim().length === 0) {
        issues.push({
          level: "error",
          code: "MISSING_SOURCE_EXAM",
          scope: matScope,
          message: "缺少真题出处 sourceExam",
        });
      }

      if (mat.questions.length !== 5) {
        issues.push({
          level: "error",
          code: "MATERIAL_QUESTION_COUNT_INVALID",
          scope: matScope,
          message: `每篇材料必须包含 5 题，实际为 ${mat.questions.length}`,
        });
      }

      // 校验材料块（防剧透 + 资产完整性）
      mat.blocks.forEach((block, bi) => {
        const bScope = `${matScope}.block[${bi}]`;
        if (block.type === "paragraph" || block.type === "note") {
          checkSpoilerText(block.text, bScope, issues);
        } else if (block.type === "table") {
          checkTableSpoilers(block.table, bScope, issues);
          const rowsLen = block.table.rows?.length ?? 0;
          if (rowsLen === 0) {
            issues.push({
              level: "error",
              code: "EMPTY_TABLE",
              scope: bScope,
              message: "表格 rows 不能为空",
            });
          }
        } else if (block.type === "figure") {
          checkAsset(block.media, contentDir, bScope, seenAssets, issues, true);
        }
      });

      // 校验【全篇答案】5 字母与 5 道单题参考答案 100% 一致
      const joinedAnswers = mat.questions.map((q) => q.answer).join("");
      if (!/^[ABCD]{5}$/.test(mat.fullAnswerKey)) {
        issues.push({
          level: "error",
          code: "INVALID_FULL_ANSWER_KEY",
          scope: matScope,
          message: `【全篇答案】格式异常: "${mat.fullAnswerKey}"（应为 5 位 ABCD 字母）`,
        });
      } else if (mat.fullAnswerKey !== joinedAnswers) {
        issues.push({
          level: "error",
          code: "FULL_ANSWER_MISMATCH",
          scope: matScope,
          message: `【全篇答案】不一致: fullAnswerKey=${mat.fullAnswerKey} vs 单题答案=${joinedAnswers}`,
        });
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

        // 答案、正确率、解析、题型
        if (!EXPECTED_OPTION_KEYS.includes(q.answer)) {
          issues.push({
            level: "error",
            code: "INVALID_ANSWER",
            scope: qScope,
            message: `非法参考答案: "${String(q.answer)}"`,
          });
        }
        if (
          !Number.isInteger(q.referenceAccuracy) ||
          q.referenceAccuracy < 0 ||
          q.referenceAccuracy > 100
        ) {
          issues.push({
            level: "error",
            code: "INVALID_ACCURACY",
            scope: qScope,
            message: `非法参考正确率: ${q.referenceAccuracy}`,
          });
        }
        if (!q.questionType || q.questionType.trim().length === 0) {
          issues.push({
            level: "error",
            code: "MISSING_QUESTION_TYPE",
            scope: qScope,
            message: "缺少【题型分类】",
          });
        }
        if (!Array.isArray(q.analysis) || q.analysis.length === 0) {
          issues.push({
            level: "error",
            code: "MISSING_ANALYSIS",
            scope: qScope,
            message: "缺少【实战解析】",
          });
        }

        // 花生批注内嵌图片资产检查（提交后可见，不扫剧透词）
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

    // 校验题号 1..20 连续完整
    for (let no = 1; no <= 20; no += 1) {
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

  const hasError = issues.some((i) => i.level === "error");
  return {
    bankKey,
    ok: !hasError,
    readySets,
    readyMaterials,
    readyQuestions,
    assetCount: seenAssets.size,
    issues,
  };
}
