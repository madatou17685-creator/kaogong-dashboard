import assert from "node:assert/strict";
import test from "node:test";
import { renderSiteStartSh } from "./site-start-sh.ts";

test("renderSiteStartSh: 学习库落在 $DATA_DIR 并可写", () => {
  const sh = renderSiteStartSh("apps/web/server.js");
  assert.match(sh, /RUNTIME_DIR="\$\{DATA_DIR:-\/data\}"/);
  assert.match(sh, /export DB_PATH="\$RUNTIME_DIR\/fenbi\.db"/);
  assert.match(sh, /gunzipSync/);
  assert.match(
    sh,
    /export KG_LEARNING_DB_PATH="\$RUNTIME_DIR\/learning\.db"/,
  );
  assert.match(
    sh,
    /cp "\$ROOT\/data\/learning\.db" "\$RUNTIME_DIR\/learning\.db"/,
  );
  assert.match(sh, /export KG_ALLOW_LEARNING_WRITES=1/);
  assert.match(sh, /export KG_READONLY_SITE=1/);
  assert.match(sh, /exec node apps\/web\/server\.js/);
});

test("renderSiteStartSh: 目录不可写时回退只读", () => {
  const sh = renderSiteStartSh("apps/web/server.js");
  assert.match(sh, /export KG_ALLOW_LEARNING_WRITES=0/);
  assert.match(sh, /学习记录保持只读/);
  assert.match(sh, /writable=\$KG_ALLOW_LEARNING_WRITES/);
});
