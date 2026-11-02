import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const hubCard = readFileSync(
  new URL("../components/shenlun-hub/hub-card.tsx", import.meta.url),
  "utf8",
);
const hubPage = readFileSync(
  new URL("../components/shenlun-hub/hub-page.tsx", import.meta.url),
  "utf8",
);

test("首页合并卡与 hub 都只调用 buildShenlunHubSummary", () => {
  assert.match(hubCard, /buildShenlunHubSummary/u);
  assert.match(hubPage, /buildShenlunHubSummary/u);
  assert.doesNotMatch(hubCard, /pickShenlunNextAction/u);
  assert.doesNotMatch(hubPage, /pickShenlunNextAction/u);
});

test("hub 完整布局包含方法网格、21 页大纲、计划与错题本", () => {
  for (const component of [
    "HubMethodGrid",
    "HubPaperOutline",
    "HubPlanChecklist",
    "HubErrorBook",
  ]) {
    assert.match(hubPage, new RegExp(component, "u"));
  }
  assert.match(hubPage, /useShenlunHubErrors/u);
  assert.match(hubPage, /useShenlunHubPlan/u);
});
