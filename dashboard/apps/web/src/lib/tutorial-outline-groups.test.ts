import test from "node:test";
import assert from "node:assert/strict";
import type { TutorialIndex, TutorialIndexPage } from "@kg/tutorial";
import { buildTutorialOutlineGroups } from "./tutorial-outline-groups.ts";

function page(id: string, title = id): TutorialIndexPage {
  return {
    id,
    title,
    nodeId: `node-${id}`,
    accessLevel: "full",
    accessible: true,
  };
}

function indexFixture(overrides: Partial<TutorialIndex> = {}): TutorialIndex {
  const pages = [page("p1"), page("p2"), page("p3"), page("p4")];
  return {
    tutorial: {
      id: 1,
      tutorialKey: "demo",
      title: "演示教程",
      subtitle: null,
      description: null,
      accessMode: "full",
    },
    defaultPageId: "p1",
    pages,
    outlinePages: pages.map((entry) => ({
      id: entry.id,
      nodeId: entry.nodeId,
      title: entry.title,
      accessLevel: entry.accessLevel,
      accessible: entry.accessible,
    })),
    toc: [],
    totalOutlinePages: pages.length,
    importedPageCount: pages.length,
    manifest: null,
    fetchedAt: null,
    ...overrides,
  };
}

test("分组：按 toc 顶层节点归组，重复页只进第一个组", () => {
  const index = indexFixture({
    toc: [
      {
        id: "g1",
        title: "第一章",
        level: 1,
        children: [
          { id: "n1", title: "p1", level: 2, pageId: "p1" },
          {
            id: "n2",
            title: "p2",
            level: 2,
            children: [{ id: "n2a", title: "p2", level: 3, pageId: "p2" }],
          },
          // 重复页：不应在第二个组里再出现
          { id: "n3", title: "p3", level: 2, pageId: "p3" },
        ],
      },
      {
        id: "g2",
        title: "第二章",
        level: 1,
        children: [{ id: "n4", title: "p3", level: 2, pageId: "p3" }],
      },
    ],
  });

  const groups = buildTutorialOutlineGroups(index);
  assert.equal(groups.length, 2);
  assert.deepEqual(
    groups[0]?.pages.map((entry) => entry.id),
    ["p1", "p2", "p3"],
  );
  // 空组不输出，p4 进「其他页面」
  assert.deepEqual(
    groups.map((group) => group.title),
    ["第一章", "其他页面"],
  );
  assert.deepEqual(
    groups[1]?.pages.map((entry) => entry.id),
    ["p4"],
  );
});

test("分组：无 toc 时返回全部页面组，不丢页", () => {
  const groups = buildTutorialOutlineGroups(indexFixture());
  assert.equal(groups.length, 1);
  assert.equal(groups[0]?.id, "__all");
  assert.deepEqual(
    groups[0]?.pages.map((entry) => entry.id),
    ["p1", "p2", "p3", "p4"],
  );
});

test("分组：考点 badge 同路径只留最弱一条并按准确率升序", () => {
  const index = indexFixture({
    toc: [
      {
        id: "g1",
        title: "第一章",
        level: 1,
        children: [
          { id: "n1", title: "p1", level: 2, pageId: "p1" },
          { id: "n2", title: "p2", level: 2, pageId: "p2" },
        ],
      },
    ],
  });
  const groups = buildTutorialOutlineGroups(index, {
    p1: [
      { path: "A > 中心理解", label: "中心理解", n: 10, accuracy: 80, target: 85 },
      { path: "A > 主题词", label: "主题词", n: 5, accuracy: 60, target: 80 },
    ],
    p2: [
      { path: "A > 中心理解", label: "中心理解", n: 8, accuracy: 50, target: 85 },
    ],
  });
  assert.deepEqual(
    groups[0]?.badges.map((badge) => `${badge.path}:${badge.accuracy}`),
    ["A > 中心理解:50", "A > 主题词:60"],
  );
});

test("分组：顶层组数与详情页 N 组口径一致", () => {
  const pages = [page("p1"), page("p2")];
  const index = indexFixture({
    pages,
    outlinePages: pages.map((entry) => ({
      id: entry.id,
      nodeId: entry.nodeId,
      title: entry.title,
      accessLevel: entry.accessLevel,
      accessible: entry.accessible,
    })),
    totalOutlinePages: pages.length,
    importedPageCount: pages.length,
    toc: [
      { id: "g1", title: "第一章", level: 1, pageId: "p1" },
      { id: "g2", title: "第二章", level: 1, pageId: "p2" },
      { id: "g3", title: "空组", level: 1 },
    ],
  });
  assert.equal(buildTutorialOutlineGroups(index).length, 2);
});
