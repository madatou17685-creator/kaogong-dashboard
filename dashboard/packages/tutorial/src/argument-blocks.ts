/**
 * 论证互动块的纯函数（M12.3）
 *
 * 客户端组件从 `@kg/tutorial/argument-blocks` 子路径导入，
 * 避免 barrel（index.ts）把 node:fs 带进浏览器包。
 *
 * 设计原则：
 *  - 校验函数接受 unknown，坏 JSON / 缺字段不抛异常，返回问题数组；
 *  - assignments 编码为 `[[id, value], ...]`，与 localStorage 的 choice 兼容；
 *  - 判分只看预期 key 与用户选择是否一一对应，忽略顺序。
 */
import type {
  ArgumentRole,
  ArgumentRoleSet,
  RawArgumentSortBlock,
  RawArgumentStructureBlock,
  RawRichParagraph,
  RawRichParagraphs,
} from "./raw-types.ts";

export const ARGUMENT_ROLES: readonly ArgumentRole[] = [
  "background",
  "premise",
  "conclusion",
  "question",
];

/** 言语句间结构角色集（M44）：不改变论证逻辑的默认四角色 */
export const PASSAGE_ROLES: readonly ArgumentRole[] = [
  "topic",
  "background",
  "problem",
  "solution",
  "conclusion",
  "example",
  "explanation",
  "parallel",
];

export const ARGUMENT_ROLE_LABELS: Record<ArgumentRole, string> = {
  background: "背景信息",
  premise: "论据",
  conclusion: "结论",
  question: "提问句",
  topic: "引出话题",
  problem: "提出问题",
  solution: "对策",
  example: "举例",
  explanation: "解释说明",
  parallel: "并列分述",
};

/** 按 roleSet 取角色按钮；缺省/未知一律回落到论证四角色 */
export function rolesForStructure(
  roleSet: unknown,
): readonly ArgumentRole[] {
  return roleSet === "passage" ? PASSAGE_ROLES : ARGUMENT_ROLES;
}

export type Assignment = [string, string];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyTokenArray(value: unknown): boolean {
  if (!Array.isArray(value)) return false;
  return value.some(
    (token) =>
      isRecord(token) &&
      typeof token.text === "string" &&
      token.text.trim().length > 0,
  );
}

function isNonEmptyText(value: unknown): boolean {
  if (typeof value === "string") return value.trim().length > 0;
  return isNonEmptyTokenArray(value);
}

function validateRichParagraphs(value: unknown, label: string): string[] {
  if (!Array.isArray(value) || value.length === 0) {
    return [`${label} 不能为空`];
  }
  if (!value.some((paragraph) => isNonEmptyTokenArray(paragraph))) {
    return [`${label} 没有任何文字`];
  }
  return [];
}

function isRoleAllowed(
  value: unknown,
  roles: readonly ArgumentRole[],
): value is ArgumentRole {
  return (
    typeof value === "string" &&
    (roles as readonly string[]).includes(value)
  );
}

/** 返回问题列表；空数组表示合法 */
export function validateArgumentStructureBlock(block: unknown): string[] {
  const problems: string[] = [];
  if (!isRecord(block)) return ["block 不是对象"];
  if (block.type !== "argument-structure") {
    problems.push("type 不是 argument-structure");
  }
  if (block.title !== undefined && typeof block.title !== "string") {
    problems.push("title 必须是字符串");
  }
  if (block.prompt !== undefined && typeof block.prompt !== "string") {
    problems.push("prompt 必须是字符串");
  }
  if (
    block.direction !== undefined &&
    block.direction !== "cause-to-effect" &&
    block.direction !== "effect-to-cause" &&
    block.direction !== "both"
  ) {
    problems.push("direction 非法");
  }
  if (
    block.roleSet !== undefined &&
    block.roleSet !== "argument" &&
    block.roleSet !== "passage"
  ) {
    problems.push("roleSet 非法");
  }
  const roles = rolesForStructure(block.roleSet);

  const segments = block.segments;
  if (!Array.isArray(segments)) {
    problems.push("segments 必须是数组");
    return problems;
  }
  if (segments.length < 2 || segments.length > 8) {
    problems.push(`segments 需要 2–8 段（当前 ${segments.length}）`);
  }

  const ids = new Set<string>();
  for (const [index, segment] of segments.entries()) {
    const label = `segments[${index}]`;
    if (!isRecord(segment)) {
      problems.push(`${label} 不是对象`);
      continue;
    }
    if (typeof segment.id !== "string" || segment.id.trim().length === 0) {
      problems.push(`${label}.id 不能为空`);
    } else if (ids.has(segment.id)) {
      problems.push(`segments id 重复：${segment.id}`);
    } else {
      ids.add(segment.id);
    }
    if (!isRoleAllowed(segment.role, roles)) {
      problems.push(`${label}.role 非法`);
    }
    if (!isNonEmptyText(segment.text)) {
      problems.push(`${label}.text 不能为空`);
    }
  }

  problems.push(
    ...validateRichParagraphs(block.explanation, "explanation"),
  );
  return problems;
}

/** 返回问题列表；空数组表示合法 */
export function validateArgumentSortBlock(block: unknown): string[] {
  const problems: string[] = [];
  if (!isRecord(block)) return ["block 不是对象"];
  if (block.type !== "argument-sort") {
    problems.push("type 不是 argument-sort");
  }
  if (block.title !== undefined && typeof block.title !== "string") {
    problems.push("title 必须是字符串");
  }
  if (block.prompt !== undefined && typeof block.prompt !== "string") {
    problems.push("prompt 必须是字符串");
  }

  const buckets = block.buckets;
  if (!Array.isArray(buckets)) {
    problems.push("buckets 必须是数组");
    return problems;
  }
  if (buckets.length < 2 || buckets.length > 4) {
    problems.push(`buckets 需要 2–4 个（当前 ${buckets.length}）`);
  }
  const bucketIds = new Set<string>();
  for (const [index, bucket] of buckets.entries()) {
    const label = `buckets[${index}]`;
    if (!isRecord(bucket)) {
      problems.push(`${label} 不是对象`);
      continue;
    }
    if (typeof bucket.id !== "string" || bucket.id.trim().length === 0) {
      problems.push(`${label}.id 不能为空`);
    } else if (bucketIds.has(bucket.id)) {
      problems.push(`bucket id 重复：${bucket.id}`);
    } else {
      bucketIds.add(bucket.id);
    }
    if (typeof bucket.label !== "string" || bucket.label.trim().length === 0) {
      problems.push(`${label}.label 不能为空`);
    }
    if (
      bucket.tone !== undefined &&
      bucket.tone !== "positive" &&
      bucket.tone !== "negative" &&
      bucket.tone !== "neutral"
    ) {
      problems.push(`${label}.tone 非法`);
    }
  }

  const items = block.items;
  if (!Array.isArray(items)) {
    problems.push("items 必须是数组");
    return problems;
  }
  if (items.length < 2 || items.length > 8) {
    problems.push(`items 需要 2–8 项（当前 ${items.length}）`);
  }
  const itemIds = new Set<string>();
  for (const [index, item] of items.entries()) {
    const label = `items[${index}]`;
    if (!isRecord(item)) {
      problems.push(`${label} 不是对象`);
      continue;
    }
    if (typeof item.id !== "string" || item.id.trim().length === 0) {
      problems.push(`${label}.id 不能为空`);
    } else if (itemIds.has(item.id)) {
      problems.push(`item id 重复：${item.id}`);
    } else {
      itemIds.add(item.id);
    }
    if (!isNonEmptyText(item.text)) {
      problems.push(`${label}.text 不能为空`);
    }
    if (typeof item.bucket !== "string" || !bucketIds.has(item.bucket)) {
      problems.push(`${label}.bucket 不存在：${String(item.bucket)}`);
    }
    if (item.note !== undefined && !isNonEmptyText(item.note)) {
      problems.push(`${label}.note 不能为空`);
    }
  }

  problems.push(
    ...validateRichParagraphs(block.explanation, "explanation"),
  );
  return problems;
}

/** 校验并返回具体问题；供构建门禁 / LUN-19 复用 */
export function validateArgumentBlocks(
  block: unknown,
): string[] {
  if (!isRecord(block)) return ["block 不是对象"];
  if (block.type === "argument-structure") {
    return validateArgumentStructureBlock(block);
  }
  if (block.type === "argument-sort") {
    return validateArgumentSortBlock(block);
  }
  return [];
}

/** 期望值：id → 正确 role / bucket */
export function encodeAssignments(assignments: readonly Assignment[]): string {
  return JSON.stringify(
    assignments.filter(
      (assignment) =>
        Array.isArray(assignment) &&
        typeof assignment[0] === "string" &&
        typeof assignment[1] === "string",
    ),
  );
}

/** 容错解码；坏 JSON / 非数组 → [] */
export function decodeAssignments(choice: unknown): Assignment[] {
  let parsed: unknown = choice;
  if (typeof choice === "string") {
    try {
      parsed = JSON.parse(choice);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(
    (assignment): assignment is Assignment =>
      Array.isArray(assignment) &&
      assignment.length === 2 &&
      typeof assignment[0] === "string" &&
      typeof assignment[1] === "string",
  );
}

/**
 * 判分：预期 key 与用户选择一一对应，顺序无关。
 * 多选、少选、错选、重复 key 都判错。
 */
export function scoreAssignments(
  expected: Record<string, string>,
  actual: readonly Assignment[],
): boolean {
  const expectedKeys = Object.keys(expected);
  if (expectedKeys.length === 0) return false;
  if (actual.length !== expectedKeys.length) return false;
  const actualMap = new Map<string, string>();
  for (const [id, value] of actual) {
    if (actualMap.has(id)) return false;
    actualMap.set(id, value);
  }
  return expectedKeys.every((key) => actualMap.get(key) === expected[key]);
}

export type {
  ArgumentRole,
  ArgumentRoleSet,
  RawArgumentSortBlock,
  RawArgumentStructureBlock,
  RawRichParagraph,
  RawRichParagraphs,
};
