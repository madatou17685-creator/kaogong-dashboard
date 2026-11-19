import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const legacyRoute = readFileSync(
  new URL(
    "../app/(dashboard)/tutorials/shenlun-hub/page.tsx",
    import.meta.url,
  ),
  "utf8",
);
const hubPage = readFileSync(
  new URL("../components/shenlun/hub-page.tsx", import.meta.url),
  "utf8",
);

test("旧 /tutorials/shenlun-hub 只做 308 重定向到 /shenlun", () => {
  assert.match(legacyRoute, /permanentRedirect\("\/shenlun"\)/u);
  assert.doesNotMatch(legacyRoute, /ShenlunHubPage/u);
});

test("新 hub 仍使用题库统计与下一步纯函数", () => {
  assert.match(hubPage, /buildShenlunBankStats/u);
  assert.match(hubPage, /buildShenlunBankNextAction/u);
});
