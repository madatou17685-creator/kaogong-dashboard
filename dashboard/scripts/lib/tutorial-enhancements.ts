/**
 * 教程内容增强层（M41）
 *
 * 为什么需要这一层：xingshi / lunzheng 的 src/*.json 由 gen-c*.mjs 生成，
 * 直接手改会被下一次生成覆盖。增强层只描述「在已有页面上加什么/改什么」，
 * 构建时在内存里应用，不碰生成器，也不复制整页。
 *
 * 目录约定：dashboard/content-enhancements/{tutorialKey}/
 *  - manifest.json：页面增强文件名字符串数组；缺省时读取目录下全部 *.json
 *  - {pageId}.json：{ pageId, operations: [...] }
 *
 * 操作按数组顺序执行；目标 block 不存在直接抛错，不静默跳过。
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import type {
  RawBlock,
  RawPage,
  RawRichParagraph,
  RawSectionNavItem,
} from "@kg/tutorial";

export type EnhancementOperation =
  | { op: "insertAfter"; blockId: string; blocks: RawBlock[] }
  | { op: "insertBefore"; blockId: string; blocks: RawBlock[] }
  | { op: "replace"; blockId: string; block: RawBlock }
  | { op: "remove"; blockId: string }
  | {
      op: "update";
      blockId: string;
      set?: Record<string, unknown>;
      unset?: string[];
    }
  | {
      op: "updateOption";
      blockId: string;
      optionKey: string;
      set?: {
        note?: string | RawRichParagraph;
        noteTone?: "positive" | "negative" | "neutral";
      };
      unset?: Array<"note" | "noteTone">;
    }
  | { op: "navInsert"; after?: string; item: RawSectionNavItem }
  | { op: "navRemove"; itemId: string }
  | {
      op: "pageUpdate";
      set?: Record<string, unknown>;
      unset?: string[];
    };

export interface EnhancementFile {
  pageId: string;
  operations: EnhancementOperation[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function fail(filePath: string, message: string): never {
  throw new Error(`${filePath}: ${message}`);
}

function parseStringArray(
  value: unknown,
  filePath: string,
  field: string,
): string[] {
  if (
    !Array.isArray(value) ||
    value.some((item) => typeof item !== "string")
  ) {
    fail(filePath, `${field} 必须是字符串数组`);
  }
  return value as string[];
}

function parseOperation(
  raw: unknown,
  filePath: string,
  index: number,
): EnhancementOperation {
  if (!isRecord(raw)) {
    fail(filePath, `operations[${index}] 不是对象`);
  }
  const op = raw.op;
  if (typeof op !== "string") {
    fail(filePath, `operations[${index}].op 缺失`);
  }

  if (op === "insertAfter" || op === "insertBefore") {
    if (typeof raw.blockId !== "string" || raw.blockId.trim().length === 0) {
      fail(filePath, `operations[${index}].blockId 为空`);
    }
    if (!Array.isArray(raw.blocks) || raw.blocks.length === 0) {
      fail(filePath, `operations[${index}].blocks 为空`);
    }
    return {
      op,
      blockId: raw.blockId,
      blocks: raw.blocks as RawBlock[],
    };
  }

  if (op === "replace") {
    if (typeof raw.blockId !== "string" || raw.blockId.trim().length === 0) {
      fail(filePath, `operations[${index}].blockId 为空`);
    }
    if (!isRecord(raw.block)) {
      fail(filePath, `operations[${index}].block 不是对象`);
    }
    return {
      op,
      blockId: raw.blockId,
      block: raw.block as unknown as RawBlock,
    };
  }

  if (op === "remove") {
    if (typeof raw.blockId !== "string" || raw.blockId.trim().length === 0) {
      fail(filePath, `operations[${index}].blockId 为空`);
    }
    return { op, blockId: raw.blockId };
  }

  if (op === "update") {
    if (typeof raw.blockId !== "string" || raw.blockId.trim().length === 0) {
      fail(filePath, `operations[${index}].blockId 为空`);
    }
    if (raw.set !== undefined && !isRecord(raw.set)) {
      fail(filePath, `operations[${index}].set 不是对象`);
    }
    const unset =
      raw.unset === undefined
        ? undefined
        : parseStringArray(raw.unset, filePath, `operations[${index}].unset`);
    return {
      op,
      blockId: raw.blockId,
      ...(raw.set !== undefined ? { set: raw.set } : {}),
      ...(unset !== undefined ? { unset } : {}),
    };
  }

  if (op === "updateOption") {
    if (typeof raw.blockId !== "string" || raw.blockId.trim().length === 0) {
      fail(filePath, `operations[${index}].blockId 为空`);
    }
    if (typeof raw.optionKey !== "string" || raw.optionKey.trim().length === 0) {
      fail(filePath, `operations[${index}].optionKey 为空`);
    }
    const allowedFields = new Set(["note", "noteTone"]);
    if (raw.set !== undefined && !isRecord(raw.set)) {
      fail(filePath, `operations[${index}].set 不是对象`);
    }
    const set = raw.set as Record<string, unknown> | undefined;
    for (const key of Object.keys(set ?? {})) {
      if (!allowedFields.has(key)) {
        fail(filePath, `operations[${index}].set 不允许改 ${key}`);
      }
    }
    if (
      set?.note !== undefined &&
      typeof set.note !== "string" &&
      !Array.isArray(set.note)
    ) {
      fail(filePath, `operations[${index}].set.note 必须是字符串或富文本段落`);
    }
    if (typeof set?.note === "string" && set.note.trim().length === 0) {
      fail(filePath, `operations[${index}].set.note 为空`);
    }
    if (
      set?.noteTone !== undefined &&
      set.noteTone !== "positive" &&
      set.noteTone !== "negative" &&
      set.noteTone !== "neutral"
    ) {
      fail(filePath, `operations[${index}].set.noteTone 非法`);
    }
    const unset =
      raw.unset === undefined
        ? undefined
        : parseStringArray(raw.unset, filePath, `operations[${index}].unset`);
    if (unset && unset.some((key) => !allowedFields.has(key))) {
      fail(filePath, `operations[${index}].unset 只允许 note / noteTone`);
    }
    if (!set && (!unset || unset.length === 0)) {
      fail(filePath, `operations[${index}] 必须提供 set 或 unset`);
    }
    return {
      op,
      blockId: raw.blockId,
      optionKey: raw.optionKey,
      ...(set !== undefined
        ? {
            set: {
              ...(set.note !== undefined
                ? { note: set.note as string | RawRichParagraph }
                : {}),
              ...(set.noteTone !== undefined
                ? {
                    noteTone: set.noteTone as
                      | "positive"
                      | "negative"
                      | "neutral",
                  }
                : {}),
            },
          }
        : {}),
      ...(unset !== undefined
        ? { unset: unset as Array<"note" | "noteTone"> }
        : {}),
    };
  }

  if (op === "navInsert") {
    if (!isRecord(raw.item)) {
      fail(filePath, `operations[${index}].item 不是对象`);
    }
    const item = raw.item;
    if (typeof item.id !== "string" || item.id.trim().length === 0) {
      fail(filePath, `operations[${index}].item.id 为空`);
    }
    if (typeof item.label !== "string" || item.label.trim().length === 0) {
      fail(filePath, `operations[${index}].item.label 为空`);
    }
    if (
      typeof item.targetBlockId !== "string" ||
      item.targetBlockId.trim().length === 0
    ) {
      fail(filePath, `operations[${index}].item.targetBlockId 为空`);
    }
    if (raw.after !== undefined && typeof raw.after !== "string") {
      fail(filePath, `operations[${index}].after 必须是字符串`);
    }
    return {
      op,
      ...(raw.after !== undefined ? { after: raw.after } : {}),
      item: {
        id: item.id,
        label: item.label,
        targetBlockId: item.targetBlockId,
      },
    };
  }

  if (op === "navRemove") {
    if (typeof raw.itemId !== "string" || raw.itemId.trim().length === 0) {
      fail(filePath, `operations[${index}].itemId 为空`);
    }
    return { op, itemId: raw.itemId };
  }

  if (op === "pageUpdate") {
    if (raw.set !== undefined && !isRecord(raw.set)) {
      fail(filePath, `operations[${index}].set 不是对象`);
    }
    const unset =
      raw.unset === undefined
        ? undefined
        : parseStringArray(raw.unset, filePath, `operations[${index}].unset`);
    return {
      op,
      ...(raw.set !== undefined ? { set: raw.set } : {}),
      ...(unset !== undefined ? { unset } : {}),
    };
  }

  return fail(filePath, `operations[${index}].op=${op} 不支持`);
}

/** 解析单个增强文件；坏结构直接抛错 */
export function parseEnhancementFile(
  raw: unknown,
  filePath = "enhancement.json",
): EnhancementFile {
  if (!isRecord(raw)) fail(filePath, "不是对象");
  if (typeof raw.pageId !== "string" || raw.pageId.trim().length === 0) {
    fail(filePath, "缺少非空 pageId");
  }
  if (!Array.isArray(raw.operations)) {
    fail(filePath, "缺少 operations 数组");
  }
  return {
    pageId: raw.pageId,
    operations: raw.operations.map((operation, index) =>
      parseOperation(operation, filePath, index),
    ),
  };
}

function readJson(filePath: string): unknown {
  try {
    return JSON.parse(readFileSync(filePath, "utf8")) as unknown;
  } catch (error) {
    throw new Error(
      `${filePath}: 读取失败（${error instanceof Error ? error.message : String(error)}）`,
    );
  }
}

function listEnhancementFiles(dir: string): string[] {
  const manifestPath = path.join(dir, "manifest.json");
  if (!existsSync(manifestPath)) {
    return readdirSync(dir)
      .filter((name) => name.endsWith(".json") && name !== "manifest.json")
      .sort();
  }
  const manifest = readJson(manifestPath);
  return parseStringArray(manifest, manifestPath, "manifest").map((name) => {
    if (path.basename(name) !== name || !name.endsWith(".json")) {
      fail(manifestPath, `非法文件名：${name}`);
    }
    return name;
  });
}

/**
 * 读取一个教程的增强文件。
 *
 * - 目录不存在 → 空 Map（旧教程零影响）
 * - manifest.json 存在时按 manifest 顺序读；不存在时读全部 *.json
 * - 同一 pageId 出现两次直接抛错
 */
export function readEnhancementFiles(
  dir: string,
): Map<string, EnhancementFile> {
  const result = new Map<string, EnhancementFile>();
  if (!existsSync(dir)) return result;

  for (const name of listEnhancementFiles(dir)) {
    const filePath = path.join(dir, name);
    if (!existsSync(filePath)) {
      fail(filePath, "增强文件不存在");
    }
    const file = parseEnhancementFile(readJson(filePath), filePath);
    if (result.has(file.pageId)) {
      fail(filePath, `pageId=${file.pageId} 重复`);
    }
    result.set(file.pageId, file);
  }
  return result;
}

/** 增强文件声明的插入块 id（insertAfter / insertBefore） */
export function insertedBlockIds(file: EnhancementFile): string[] {
  const ids: string[] = [];
  for (const operation of file.operations) {
    if (operation.op === "insertAfter" || operation.op === "insertBefore") {
      for (const block of operation.blocks) {
        if (typeof block.id === "string") ids.push(block.id);
      }
    }
  }
  return ids;
}

/** 增强文件声明的 navInsert item id */
export function insertedNavIds(file: EnhancementFile): string[] {
  return file.operations
    .filter((operation) => operation.op === "navInsert")
    .map((operation) =>
      operation.op === "navInsert" ? operation.item.id : "",
    )
    .filter((id) => id.length > 0);
}

/**
 * 移除上一次增强插入的块和 nav item，得到「原始页面 + 补丁」的基线。
 * 只移除增强文件自己声明过的 id，不碰原稿块。
 */
export function stripEnhancementsFromPage<T extends RawPage>(
  page: T,
  file: EnhancementFile,
): T {
  const blockIds = new Set(insertedBlockIds(file));
  const navIds = new Set(insertedNavIds(file));
  const next = clonePage(page);
  next.blocks = next.blocks.filter((block) => !blockIds.has(block.id));
  if (next.sectionNav) {
    next.sectionNav.items = next.sectionNav.items.filter(
      (item) => !navIds.has(item.id),
    );
  }
  return next;
}

function clonePage<T extends RawPage>(page: T): T {
  return JSON.parse(JSON.stringify(page)) as T;
}

function blockIndex(blocks: Array<Record<string, unknown>>): Map<string, number> {
  const index = new Map<string, number>();
  for (const [position, block] of blocks.entries()) {
    const id = typeof block.id === "string" ? block.id : "";
    index.set(id, position);
  }
  return index;
}

/**
 * 在内存里应用一个页面的增强操作，返回新页面；输入对象不被修改。
 *
 * `replace` 要求新 block.id 与目标 id 相同，避免 sectionNav / 笔记 / 题目
 * 进度锚点失效。`insert*` 的新 block id 必须页内唯一。
 */
export function applyEnhancementsToPage<T extends RawPage>(
  page: T,
  file: EnhancementFile,
): T {
  if (file.pageId !== page.id) {
    throw new Error(
      `增强文件 pageId=${file.pageId} 与页面 id=${page.id} 不一致`,
    );
  }

  const next = clonePage(page);
  const blocks = next.blocks as unknown as Array<Record<string, unknown>>;

  for (const operation of file.operations) {
    if (operation.op === "pageUpdate") {
      if (operation.set?.id !== undefined && operation.set.id !== page.id) {
        throw new Error(`${page.id}: pageUpdate 不允许改 id`);
      }
      if (operation.set?.blocks !== undefined) {
        throw new Error(`${page.id}: pageUpdate 不允许改 blocks`);
      }
      if (operation.set) {
        for (const [key, value] of Object.entries(operation.set)) {
          (next as unknown as Record<string, unknown>)[key] = value;
        }
      }
      for (const key of operation.unset ?? []) {
        delete (next as unknown as Record<string, unknown>)[key];
      }
      continue;
    }

    if (operation.op === "navInsert") {
      if (!next.sectionNav) next.sectionNav = { items: [] };
      const items = next.sectionNav.items;
      if (items.some((item) => item.id === operation.item.id)) {
        throw new Error(`${page.id}: navInsert id 重复 ${operation.item.id}`);
      }
      if (operation.after === undefined) {
        items.push(operation.item);
      } else {
        const position = items.findIndex(
          (item) => item.id === operation.after,
        );
        if (position < 0) {
          throw new Error(
            `${page.id}: navInsert 目标不存在 ${operation.after}`,
          );
        }
        items.splice(position + 1, 0, operation.item);
      }
      continue;
    }

    if (operation.op === "navRemove") {
      if (!next.sectionNav) {
        throw new Error(`${page.id}: navRemove 时 sectionNav 不存在`);
      }
      const position = next.sectionNav.items.findIndex(
        (item) => item.id === operation.itemId,
      );
      if (position < 0) {
        throw new Error(`${page.id}: navRemove 目标不存在 ${operation.itemId}`);
      }
      next.sectionNav.items.splice(position, 1);
      continue;
    }

    const index = blockIndex(blocks);
    const target = index.get(operation.blockId);
    if (target === undefined) {
      throw new Error(`${page.id}: block 不存在 ${operation.blockId}`);
    }

    if (operation.op === "insertAfter" || operation.op === "insertBefore") {
      for (const block of operation.blocks) {
        if (
          !isRecord(block) ||
          typeof block.id !== "string" ||
          block.id.trim().length === 0
        ) {
          throw new Error(`${page.id}: insert 的 block 缺少 id`);
        }
        if (index.has(block.id)) {
          throw new Error(`${page.id}: insert 的 block id 重复 ${block.id}`);
        }
      }
      const at = operation.op === "insertAfter" ? target + 1 : target;
      blocks.splice(at, 0, ...(operation.blocks as unknown as Array<Record<string, unknown>>));
      continue;
    }

    if (operation.op === "replace") {
      if (
        !isRecord(operation.block) ||
        typeof operation.block.id !== "string"
      ) {
        throw new Error(`${page.id}: replace 的 block 缺少 id`);
      }
      if (operation.block.id !== operation.blockId) {
        throw new Error(
          `${page.id}: replace 必须保持原 block id（${operation.blockId}）`,
        );
      }
      blocks[target] = operation.block as unknown as Record<string, unknown>;
      continue;
    }

    if (operation.op === "remove") {
      blocks.splice(target, 1);
      continue;
    }

    if (operation.op === "update") {
      const block = blocks[target];
      if (!block) {
        throw new Error(`${page.id}: block 不存在 ${operation.blockId}`);
      }
      if (operation.set?.id !== undefined && operation.set.id !== block.id) {
        throw new Error(`${page.id}#${operation.blockId}: update 不允许改 id`);
      }
      if (
        operation.set?.type !== undefined &&
        operation.set.type !== block.type
      ) {
        throw new Error(`${page.id}#${operation.blockId}: update 不允许改 type`);
      }
      if (operation.set) {
        for (const [key, value] of Object.entries(operation.set)) {
          block[key] = value;
        }
      }
      for (const key of operation.unset ?? []) {
        delete block[key];
      }
    }

    if (operation.op === "updateOption") {
      const block = blocks.find((item) => item.id === operation.blockId);
      if (!block) {
        throw new Error(`${page.id}: block 不存在 ${operation.blockId}`);
      }
      if (block.type !== "example-reveal") {
        throw new Error(
          `${page.id}#${operation.blockId}: updateOption 只支持 example-reveal`,
        );
      }
      const options = Array.isArray(block.options)
        ? block.options.filter((item): item is Record<string, unknown> =>
            isRecord(item),
          )
        : [];
      const option = options.find(
        (item) => item.key === operation.optionKey,
      );
      if (!option) {
        throw new Error(
          `${page.id}#${operation.blockId}: 选项不存在 ${operation.optionKey}`,
        );
      }
      if (operation.set) {
        if (operation.set.note !== undefined) {
          option.note = operation.set.note;
        }
        if (operation.set.noteTone !== undefined) {
          option.noteTone = operation.set.noteTone;
        }
      }
      for (const key of operation.unset ?? []) {
        delete option[key];
      }
    }
  }

  const ids = new Set<string>();
  for (const block of blocks) {
    const id = typeof block.id === "string" ? block.id : "";
    if (id.length === 0) {
      throw new Error(`${page.id}: 增强后存在缺少 id 的 block`);
    }
    if (ids.has(id)) {
      throw new Error(`${page.id}: 增强后 block id 重复 ${id}`);
    }
    ids.add(id);
  }

  return next;
}
