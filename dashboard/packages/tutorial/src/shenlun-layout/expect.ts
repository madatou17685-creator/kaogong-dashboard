/**
 * 本地新增（M18.2）：vitest → node:test 的最小断言适配层。
 *
 * 上游测试用 `expect(...).toBe/toEqual/...`；本项目不安装 Vitest，
 * 这里用 node:assert 实现被移植用例实际用到的那几个匹配器，
 * 让移植用例尽量保持原文，减少抄写误差。
 *
 * 只被 *.test.ts 引用，不进生产包。
 */
import assert from "node:assert/strict";

interface Matchers {
  toBe(expected: unknown, message?: string): void;
  toEqual(expected: unknown, message?: string): void;
  toHaveLength(expected: number, message?: string): void;
  toBeTruthy(message?: string): void;
  toBeUndefined(message?: string): void;
  toBeNull(message?: string): void;
  toBeGreaterThan(expected: number, message?: string): void;
  toBeGreaterThanOrEqual(expected: number, message?: string): void;
  toBeLessThan(expected: number, message?: string): void;
  toBeLessThanOrEqual(expected: number, message?: string): void;
  toContain(expected: unknown, message?: string): void;
  not: {
    toThrow(message?: string): void;
    toBe(expected: unknown, message?: string): void;
    toContain(expected: unknown, message?: string): void;
  };
}

export function expect(actual: unknown, message?: string): Matchers {
  const matchers: Matchers = {
    toBe(expected, msg) {
      assert.equal(actual, expected, msg ?? message);
    },
    toEqual(expected, msg) {
      assert.deepEqual(actual, expected, msg ?? message);
    },
    toHaveLength(expected, msg) {
      assert.equal(
        (actual as { length: number }).length,
        expected,
        msg ?? message,
      );
    },
    toBeTruthy(msg) {
      assert.ok(actual, msg ?? message);
    },
    toBeUndefined(msg) {
      assert.equal(actual, undefined, msg ?? message);
    },
    toBeNull(msg) {
      assert.equal(actual, null, msg ?? message);
    },
    toBeGreaterThan(expected, msg) {
      assert.ok(
        (actual as number) > expected,
        msg ?? `${String(actual)} 应大于 ${expected}`,
      );
    },
    toBeGreaterThanOrEqual(expected, msg) {
      assert.ok(
        (actual as number) >= expected,
        msg ?? `${String(actual)} 应不小于 ${expected}`,
      );
    },
    toBeLessThan(expected, msg) {
      assert.ok(
        (actual as number) < expected,
        msg ?? `${String(actual)} 应小于 ${expected}`,
      );
    },
    toBeLessThanOrEqual(expected, msg) {
      assert.ok(
        (actual as number) <= expected,
        msg ?? `${String(actual)} 应不大于 ${expected}`,
      );
    },
    toContain(expected, msg) {
      assert.ok(
        (actual as readonly unknown[]).includes(expected),
        msg ?? `${JSON.stringify(actual)} 应包含 ${JSON.stringify(expected)}`,
      );
    },
    not: {
      toThrow(msg) {
        assert.doesNotThrow(actual as () => void, msg ?? message);
      },
      toBe(expected, msg) {
        assert.notEqual(actual, expected, msg ?? message);
      },
      toContain(expected, msg) {
        assert.ok(
          !(actual as readonly unknown[]).includes(expected),
          msg ?? `${JSON.stringify(actual)} 不应包含 ${JSON.stringify(expected)}`,
        );
      },
    },
  };
  return matchers;
}
