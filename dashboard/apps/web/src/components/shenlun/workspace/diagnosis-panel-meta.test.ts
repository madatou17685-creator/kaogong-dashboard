import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildReferenceTabLabels,
  computeHonestPointConsensus,
  isLocalRewriteReference,
} from "./diagnosis-panel-meta.ts";

describe("diagnosis-panel-meta honest provenance & consensus", () => {
  it("labels Guangdong & jiangsu-a-2026 teacher rewrites as local demonstrations and excludes them from consensus", () => {
    const gdRefs = [
      {
        referenceId: "q1-r1",
        organization: "粉笔题库",
        sourceKind: "institution",
        referenceGroup: "fenbi",
      },
      {
        referenceId: "q1-r2",
        organization: "粉笔·小马哥",
        sourceKind: "teacher",
        referenceGroup: "fenbi",
      },
      {
        referenceId: "q1-r3",
        organization: "粉笔·白鹭",
        sourceKind: "teacher",
        referenceGroup: "fenbi",
      },
    ];

    assert.equal(isLocalRewriteReference(gdRefs[0]!, "guangdong-shishi-2024"), false);
    assert.equal(isLocalRewriteReference(gdRefs[1]!, "guangdong-shishi-2024"), true);
    assert.equal(isLocalRewriteReference(gdRefs[2]!, "guangdong-shishi-2024"), true);

    assert.deepEqual(
      buildReferenceTabLabels(gdRefs, "guangdong-shishi-2024"),
      ["粉笔参考", "小马哥示范(本地)", "白鹭示范(本地)"],
    );

    const consensus = computeHonestPointConsensus(
      ["q1-r1", "q1-r2", "q1-r3"],
      gdRefs,
      "guangdong-shishi-2024",
    );
    assert.equal(consensus.isMultiSource, false);
    assert.equal(consensus.independentSupportCount, 1);
    assert.equal(consensus.independentTotalCount, 1);
    assert.equal(consensus.localDemoSupportCount, 2);
    assert.equal(consensus.badgeLabel, "单源参考 + 本地示范");
  });

  it("keeps authentic published Jiangsu 2021-2025 teacher versions as multi-version consensus", () => {
    const jsRefs = [
      {
        referenceId: "q1-r1",
        organization: "粉笔题库",
        sourceKind: "institution",
        referenceGroup: "fenbi",
      },
      {
        referenceId: "q1-r2",
        organization: "粉笔·小马哥",
        sourceKind: "teacher",
        referenceGroup: "fenbi",
      },
      {
        referenceId: "q1-r3",
        organization: "粉笔·白鹭",
        sourceKind: "teacher",
        referenceGroup: "fenbi",
      },
    ];

    assert.equal(isLocalRewriteReference(jsRefs[1]!, "jiangsu-a-2024"), false);
    assert.deepEqual(
      buildReferenceTabLabels(jsRefs, "jiangsu-a-2024"),
      ["粉笔参考", "小马哥版", "白鹭版"],
    );

    const consensus = computeHonestPointConsensus(
      ["q1-r1", "q1-r2", "q1-r3"],
      jsRefs,
      "jiangsu-a-2024",
    );
    assert.equal(consensus.isMultiSource, true);
    assert.equal(consensus.badgeLabel, "多源共识 3/3");
  });

  it("labels jiangsu-a-2026 public-analysis and local rewrites honestly", () => {
    const js26Refs = [
      {
        referenceId: "q1-r1",
        organization: "网络公开解析",
        sourceKind: "teacher",
        referenceGroup: "public-analysis",
      },
      {
        referenceId: "q1-r2",
        organization: "小马哥方法论（本地整理）",
        sourceKind: "teacher",
        referenceGroup: null,
      },
      {
        referenceId: "q1-r3",
        organization: "白鹭方法论（本地整理）",
        sourceKind: "teacher",
        referenceGroup: null,
      },
    ];

    assert.equal(isLocalRewriteReference(js26Refs[0]!, "jiangsu-a-2026"), false);
    assert.equal(isLocalRewriteReference(js26Refs[1]!, "jiangsu-a-2026"), true);
    assert.deepEqual(
      buildReferenceTabLabels(js26Refs, "jiangsu-a-2026"),
      ["公开解析(回忆)", "小马哥示范(本地)", "白鹭示范(本地)"],
    );

    const consensus = computeHonestPointConsensus(
      ["q1-r1", "q1-r2"],
      js26Refs,
      "jiangsu-a-2026",
    );
    assert.equal(consensus.isMultiSource, false);
    assert.equal(consensus.badgeLabel, "单源参考 + 本地示范");
  });

  it("labels local-compact-demo references as 考场控格示范 and excludes them from multi-source consensus (P1-8)", () => {
    const zjRefs = [
      {
        referenceId: "q1-r1",
        organization: "粉笔题库",
        sourceKind: "institution",
        referenceGroup: "fenbi",
      },
      {
        referenceId: "q1-compact-demo",
        organization: "考场控格示范稿（本地）",
        sourceKind: "teacher",
        referenceGroup: "local-compact-demo",
      },
    ];
    assert.equal(isLocalRewriteReference(zjRefs[1]!, "zhejiang-a-2026"), true);
    assert.deepEqual(buildReferenceTabLabels(zjRefs, "zhejiang-a-2026"), [
      "粉笔参考",
      "考场控格示范",
    ]);
    const consensus = computeHonestPointConsensus(
      ["q1-r1", "q1-compact-demo"],
      zjRefs,
      "zhejiang-a-2026",
    );
    assert.equal(consensus.isMultiSource, false);
    assert.equal(consensus.independentSupportCount, 1);
    assert.equal(consensus.localDemoSupportCount, 1);
    assert.equal(consensus.badgeLabel, "单源参考 + 本地示范");
  });
});
