import test from "node:test";
import assert from "node:assert/strict";
import {
  clearShenlunDraftHandoff,
  readShenlunDraftHandoff,
  SHENLUN_DRAFT_HANDOFF_KEY,
  SHENLUN_DRAFT_HANDOFF_MAX_CHARS,
  SHENLUN_DRAFT_HANDOFF_TTL_MS,
  writeShenlunDraftHandoff,
  type ShenlunDraftHandoffStorage,
} from "./shenlun-draft-handoff.ts";

class MemoryStorage implements ShenlunDraftHandoffStorage {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

const QUESTION_KEY = "jiangsu-a-2025/q1";

function payload(text = "南京：A；西安：B。") {
  return {
    questionKey: QUESTION_KEY,
    paperId: "jiangsu-a-2025",
    questionId: "q1",
    text,
    methodVersion: "2026-11-19.2",
    createdAt: 1_000,
  };
}

test("handoff：写入 / 读取 / 清空", () => {
  const storage = new MemoryStorage();
  assert.equal(writeShenlunDraftHandoff(payload(), storage), true);
  const read = readShenlunDraftHandoff(QUESTION_KEY, storage, 1_100);
  assert.equal(read?.text, "南京：A；西安：B。");
  assert.equal(read?.questionKey, QUESTION_KEY);
  clearShenlunDraftHandoff(storage);
  assert.equal(readShenlunDraftHandoff(QUESTION_KEY, storage, 1_100), null);
  assert.equal(storage.getItem(SHENLUN_DRAFT_HANDOFF_KEY), null);
});

test("handoff：题号不匹配不消费，留给正确题目", () => {
  const storage = new MemoryStorage();
  writeShenlunDraftHandoff(payload(), storage);
  assert.equal(
    readShenlunDraftHandoff("jiangsu-a-2025/q2", storage, 1_100),
    null,
  );
  assert.notEqual(storage.getItem(SHENLUN_DRAFT_HANDOFF_KEY), null);
  assert.equal(
    readShenlunDraftHandoff(QUESTION_KEY, storage, 1_100)?.text,
    "南京：A；西安：B。",
  );
});

test("handoff：过期 / 坏 JSON / 版本不匹配会删除", () => {
  const storage = new MemoryStorage();
  writeShenlunDraftHandoff(payload(), storage);
  assert.equal(
    readShenlunDraftHandoff(
      QUESTION_KEY,
      storage,
      1_000 + SHENLUN_DRAFT_HANDOFF_TTL_MS + 1,
    ),
    null,
  );
  assert.equal(storage.getItem(SHENLUN_DRAFT_HANDOFF_KEY), null);

  storage.setItem(SHENLUN_DRAFT_HANDOFF_KEY, "{");
  assert.equal(readShenlunDraftHandoff(QUESTION_KEY, storage, 1_100), null);
  assert.equal(storage.getItem(SHENLUN_DRAFT_HANDOFF_KEY), null);

  storage.setItem(
    SHENLUN_DRAFT_HANDOFF_KEY,
    JSON.stringify({ ...payload(), schemaVersion: 2 }),
  );
  assert.equal(readShenlunDraftHandoff(QUESTION_KEY, storage, 1_100), null);
  assert.equal(storage.getItem(SHENLUN_DRAFT_HANDOFF_KEY), null);
});

test("handoff：空文本 / 超长文本不写入", () => {
  const storage = new MemoryStorage();
  assert.equal(writeShenlunDraftHandoff(payload("   "), storage), false);
  assert.equal(
    writeShenlunDraftHandoff(
      payload("字".repeat(SHENLUN_DRAFT_HANDOFF_MAX_CHARS + 1)),
      storage,
    ),
    false,
  );
  assert.equal(storage.getItem(SHENLUN_DRAFT_HANDOFF_KEY), null);
});

test("handoff：TTL 边界（等于 TTL 仍可读）", () => {
  const storage = new MemoryStorage();
  writeShenlunDraftHandoff(payload(), storage);
  assert.notEqual(
    readShenlunDraftHandoff(
      QUESTION_KEY,
      storage,
      1_000 + SHENLUN_DRAFT_HANDOFF_TTL_MS,
    ),
    null,
  );
});
