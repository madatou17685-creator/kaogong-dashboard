/**
 * 蓝图编辑校验（T4.9）
 *
 * 纯函数，不读库；collector writer 与 web Server Action 共用同一套规则。
 *
 * 规则：
 *   1. 模块白名单/数量/父子关系不变（只允许改题量与目标正确率）
 *   2. 一级模块题量和 == blueprints.total_questions
 *   3. 每个父行的子行题量和 <= 父行题量
 *   4. question_count 为正整数
 *   5. target_accuracy 为 0-100
 *   6. exam_date 为合法 YYYY-MM-DD，或 null/空表示未设置
 */

export type BlueprintEditField =
  | "module"
  | "questionCount"
  | "targetAccuracy"
  | "examDate"
  | "form";

export interface BlueprintEditError {
  /** 出错的模块名；全局错误用「总计」/「考期」 */
  module: string;
  field: BlueprintEditField;
  message: string;
}

export interface BlueprintEditCurrentModule {
  module: string;
  parentModule: string | null;
  questionCount: number;
  targetAccuracy: number;
}

export interface BlueprintEditCurrent {
  totalQuestions: number;
  modules: readonly BlueprintEditCurrentModule[];
}

export interface BlueprintEditInput {
  module: string;
  /** null = 表单缺值/非数字 */
  questionCount: number | null;
  /** null = 表单缺值/非数字 */
  targetAccuracy: number | null;
}

/**
 * 校验蓝图编辑。返回空数组表示通过。
 *
 * 注意：调用方必须在写入事务内再跑一次 `loadActiveBlueprint`，
 * 防止两个请求并发时校验后状态被改。
 */
export function validateBlueprintEdit(
  current: BlueprintEditCurrent,
  input: readonly BlueprintEditInput[],
): BlueprintEditError[] {
  const errors: BlueprintEditError[] = [];
  const currentByName = new Map(
    current.modules.map((module) => [module.module, module]),
  );
  const seen = new Set<string>();
  const values = new Map<string, { q: number; target: number }>();

  if (input.length !== current.modules.length) {
    errors.push({
      module: "总计",
      field: "form",
      message: `模块行数 ${input.length} ≠ 蓝图 ${current.modules.length} 行`,
    });
  }

  for (const row of input) {
    const module = typeof row.module === "string" ? row.module.trim() : "";
    const existing = currentByName.get(module);

    if (!existing) {
      errors.push({
        module: module || "(空模块)",
        field: "module",
        message: `未知模块：${module || "(空)"}`,
      });
      continue;
    }
    if (seen.has(module)) {
      errors.push({
        module,
        field: "module",
        message: `模块重复：${module}`,
      });
      continue;
    }
    seen.add(module);

    const q = row.questionCount;
    if (q === null || !Number.isFinite(q)) {
      errors.push({
        module,
        field: "questionCount",
        message: "题量必须是数字",
      });
    } else if (!Number.isInteger(q) || q <= 0) {
      errors.push({
        module,
        field: "questionCount",
        message: "题量必须是正整数",
      });
    }

    const target = row.targetAccuracy;
    if (target === null || !Number.isFinite(target)) {
      errors.push({
        module,
        field: "targetAccuracy",
        message: "目标正确率必须是数字",
      });
    } else if (target < 0 || target > 100) {
      errors.push({
        module,
        field: "targetAccuracy",
        message: `目标 ${target} 超出 0–100`,
      });
    }

    if (
      q !== null &&
      Number.isInteger(q) &&
      q > 0 &&
      target !== null &&
      Number.isFinite(target)
    ) {
      values.set(module, { q, target });
    }
  }

  for (const module of current.modules) {
    if (!seen.has(module.module)) {
      errors.push({
        module: module.module,
        field: "module",
        message: `缺少模块：${module.module}`,
      });
    }
  }

  // 行级错误优先；有错时不再叠加合计错误，避免同一处红两次
  if (errors.length > 0) return errors;

  const topSum = current.modules
    .filter((module) => module.parentModule === null)
    .reduce((sum, module) => sum + (values.get(module.module)?.q ?? 0), 0);

  if (topSum !== current.totalQuestions) {
    errors.push({
      module: "总计",
      field: "form",
      message: `一级模块题量和 ${topSum} ≠ ${current.totalQuestions}`,
    });
  }

  for (const parent of current.modules) {
    if (parent.parentModule !== null) continue;
    const children = current.modules.filter(
      (module) => module.parentModule === parent.module,
    );
    if (children.length === 0) continue;
    const childSum = children.reduce(
      (sum, child) => sum + (values.get(child.module)?.q ?? 0),
      0,
    );
    const parentQ = values.get(parent.module)?.q ?? 0;
    if (childSum > parentQ) {
      errors.push({
        module: parent.module,
        field: "questionCount",
        message: `子行合计 ${childSum} 超过父行 ${parentQ}`,
      });
    }
  }

  return errors;
}

/**
 * 考期校验：合法 YYYY-MM-DD，或 null/空字符串（未设置）。
 * 用 UTC 零点往返，拒绝 2026-02-31 这类会被 Date 自动进位的日期。
 */
export function isValidExamDate(value: string | null): boolean {
  if (value === null) return true;
  const trimmed = value.trim();
  if (trimmed === "") return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return false;
  const ms = Date.parse(`${trimmed}T00:00:00Z`);
  if (!Number.isFinite(ms)) return false;
  return new Date(ms).toISOString().slice(0, 10) === trimmed;
}
