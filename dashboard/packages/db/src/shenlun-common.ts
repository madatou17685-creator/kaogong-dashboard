import crypto from "node:crypto";

export * from "./shenlun-constants.ts";

export function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`;
}
