import assert from "node:assert/strict";
import test from "node:test";
import { emptyCourseLearningSnapshot } from "@kg/db";
import { mergeLearningSnapshotOnSync } from "./learning-snapshot-merge.ts";

test("mergeLearningSnapshotOnSync: 同课程按 updatedAt 保留更新的草稿笔迹", () => {
  const prev = emptyCourseLearningSnapshot("qbank:ziliaofenxi-600");
  prev.annotations = {
    "mat:m1": {
      courseKey: "qbank:ziliaofenxi-600",
      targetId: "mat:m1",
      strokesJson: '[{"points":[[1,1]]}]',
      aspect: 1.5,
      updatedAt: 2000,
    },
    "mat:m2": {
      courseKey: "qbank:ziliaofenxi-600",
      targetId: "mat:m2",
      strokesJson: '[{"points":[[2,2]]}]',
      aspect: 1.5,
      updatedAt: 1000,
    },
    "mat:local-only": {
      courseKey: "qbank:ziliaofenxi-600",
      targetId: "mat:local-only",
      strokesJson: '[{"points":[[3,3]]}]',
      aspect: 1.2,
      updatedAt: 1500,
    },
  };

  const incoming = emptyCourseLearningSnapshot("qbank:ziliaofenxi-600");
  incoming.questions = {
    "zlx600-s01-q01": {
      courseKey: "qbank:ziliaofenxi-600",
      questionId: "zlx600-s01-q01",
      lessonId: "set-01",
      currentChoice: "C",
      currentCorrect: true,
      currentAt: 3000,
      draftChoice: null,
      draftExcludedKeys: [],
      draftPayload: null,
      favorite: true,
      errorTags: [],
      dueAt: null,
      streak: 0,
      firstAttemptUntraceable: false,
      lapses: 0,
      leech: false,
      fsrsStabilityDays: null,
      fsrsDifficulty: null,
      fsrsState: null,
      attemptCount: 1,
      firstAttemptCorrect: true,
      latestAttemptCorrect: true,
      latestAttemptAt: 3000,
    },
  };
  incoming.annotations = {
    "mat:m1": {
      courseKey: "qbank:ziliaofenxi-600",
      targetId: "mat:m1",
      strokesJson: "[]",
      aspect: 1.5,
      updatedAt: 1000,
    },
    "mat:m2": {
      courseKey: "qbank:ziliaofenxi-600",
      targetId: "mat:m2",
      strokesJson: '[{"points":[[9,9]]}]',
      aspect: 1.5,
      updatedAt: 3000,
    },
  };

  const merged = mergeLearningSnapshotOnSync(prev, incoming);
  assert.equal(merged.questions["zlx600-s01-q01"]?.favorite, true);
  assert.equal(merged.annotations["mat:m1"]?.strokesJson, '[{"points":[[1,1]]}]');
  assert.equal(merged.annotations["mat:m2"]?.strokesJson, '[{"points":[[9,9]]}]');
  assert.equal(
    merged.annotations["mat:local-only"]?.strokesJson,
    '[{"points":[[3,3]]}]',
  );
});

test("mergeLearningSnapshotOnSync: 切换不同课程时直接替换不串笔迹", () => {
  const prev = emptyCourseLearningSnapshot("ziliaofenxi");
  prev.annotations["q1"] = {
    courseKey: "ziliaofenxi",
    targetId: "q1",
    strokesJson: '[{"points":[[1,1]]}]',
    aspect: 1,
    updatedAt: 9999,
  };
  const next = emptyCourseLearningSnapshot("yanyu");
  const merged = mergeLearningSnapshotOnSync(prev, next);
  assert.equal(merged, next);
  assert.equal(merged.annotations["q1"], undefined);
});
