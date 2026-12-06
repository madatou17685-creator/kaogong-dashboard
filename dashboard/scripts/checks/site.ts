/**
 * SITE — 线上只读快照的学习写入边界（2 条）
 *
 * 锁两件事：
 *  1. 部署 start.sh 必须把 learning.db 放到可写 $DATA_DIR，并显式放行学习写入；
 *  2. 只读站默认仍拦截学习写入，只有 KG_ALLOW_LEARNING_WRITES=1 才放行。
 * 防止以后改回「整站只读」或误把 fenbi.db 放行。
 */
import { isLearningWriteBlocked } from "../../apps/web/src/lib/readonly-site.ts";
import { renderSiteStartSh } from "../lib/site-start-sh.ts";
import type { CheckGroup, CheckResult } from "./types.ts";

function ok(detail: string): CheckResult {
  return { ok: true, detail };
}

function fail(detail: string, repro: string): CheckResult {
  return { ok: false, detail, repro };
}

const REQUIRED_START_LINES = [
  'export KG_READONLY_SITE=1',
  'export KG_ALLOW_LEARNING_WRITES=1',
  'RUNTIME_DIR="${DATA_DIR:-/data}"',
  'export DB_PATH="$RUNTIME_DIR/fenbi.db"',
  'gunzipSync',
  'export KG_LEARNING_DB_PATH="$RUNTIME_DIR/learning.db"',
  'cp "$ROOT/data/learning.db" "$RUNTIME_DIR/learning.db"',
] as const;

export const siteGroup: CheckGroup = {
  prefix: "SITE",
  label: "线上学习写入边界",
  checks: [
    {
      id: "SITE-01",
      name: "start.sh 将 learning.db 指向 $DATA_DIR 并放行学习写入",
      run: async () => {
        const sh = renderSiteStartSh("apps/web/server.js");
        const missing = REQUIRED_START_LINES.filter(
          (line) => !sh.includes(line),
        );
        if (missing.length > 0) {
          return fail(
            `start.sh 缺少：${missing.join(" / ")}`,
            "node --experimental-strip-types -e \"import('./scripts/lib/site-start-sh.ts').then(m=>console.log(m.renderSiteStartSh('apps/web/server.js')))\"",
          );
        }
        return ok("$DATA_DIR + seed + KG_ALLOW_LEARNING_WRITES=1 均存在");
      },
    },
    {
      id: "SITE-02",
      name: "只读站默认拦截学习写入，显式放行后才可写",
      run: async () => {
        const blockedByDefault = isLearningWriteBlocked({
          KG_READONLY_SITE: "1",
        });
        const blockedWhenOff = isLearningWriteBlocked({
          KG_READONLY_SITE: "1",
          KG_ALLOW_LEARNING_WRITES: "0",
        });
        const allowed = !isLearningWriteBlocked({
          KG_READONLY_SITE: "1",
          KG_ALLOW_LEARNING_WRITES: "1",
        });
        const localWritable = !isLearningWriteBlocked({});
        if (
          blockedByDefault &&
          blockedWhenOff &&
          allowed &&
          localWritable
        ) {
          return ok("默认拦截 / 显式放行 / 本机可写 三种组合正确");
        }
        return fail(
          `守卫矩阵异常：default=${blockedByDefault} off=${blockedWhenOff} allowed=${allowed} local=${localWritable}`,
          "node --test apps/web/src/lib/readonly-site.test.ts",
        );
      },
    },
  ],
};
