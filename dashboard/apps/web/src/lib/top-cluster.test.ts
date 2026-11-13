import test from "node:test";
import assert from "node:assert/strict";
import { formatTopCluster, pickTopCluster } from "./top-cluster.ts";

test("pickTopCluster：空列表返回 null", () => {
  assert.equal(pickTopCluster([]), null);
});

test("pickTopCluster：返回查询已排好的第一行", () => {
  const clusters = [
    { leafName: "对应关系-前后呼应", n: 82 },
    { leafName: "综合资料", n: 50 },
  ];
  assert.deepEqual(pickTopCluster(clusters), clusters[0]);
});

test("formatTopCluster：带名称与千分位题量", () => {
  assert.equal(
    formatTopCluster({ leafName: "对应关系-前后呼应", n: 82 }),
    "Top1 对应关系-前后呼应 82 题",
  );
  assert.equal(
    formatTopCluster({ leafName: "综合资料", n: 1268 }),
    "Top1 综合资料 1,268 题",
  );
});
