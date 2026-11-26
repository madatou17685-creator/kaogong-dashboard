import assert from "node:assert/strict";
import test from "node:test";
import { isReadonlySite } from "./readonly-site.ts";

test("isReadonlySite: 仅在 KG_READONLY_SITE 为 1/true 时启用只读守卫", () => {
  assert.equal(isReadonlySite({}), false);
  assert.equal(isReadonlySite({ KG_READONLY_SITE: "0" }), false);
  assert.equal(isReadonlySite({ KG_READONLY_SITE: "false" }), false);
  assert.equal(isReadonlySite({ KG_READONLY_SITE: "1" }), true);
  assert.equal(isReadonlySite({ KG_READONLY_SITE: " 1 " }), true);
  assert.equal(isReadonlySite({ KG_READONLY_SITE: "true" }), true);
  assert.equal(isReadonlySite({ KG_READONLY_SITE: "TRUE" }), true);
});
