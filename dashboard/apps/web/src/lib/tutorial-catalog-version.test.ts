import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { TUTORIAL_REGISTRY } from "@kg/tutorial";
import {
  catalogCacheKey,
  createTutorialCatalogCache,
  readTutorialCatalogVersion,
  selectTutorialDefinitions,
} from "./tutorial-catalog-version.ts";

function tempContentDir(): string {
  const dir = mkdtempSync(path.join(tmpdir(), "kg-catalog-"));
  writeFileSync(path.join(dir, "outline.json"), "{}");
  mkdirSync(path.join(dir, "pages"));
  writeFileSync(path.join(dir, "pages", "p1.json"), "{}");
  writeFileSync(
    path.join(dir, "manifest.json"),
    JSON.stringify({ hashes: { outline: "o1", pages: "p1" } }),
  );
  return dir;
}

test("catalog: 按 key 只选指定教程，保持 registry 顺序，未知 key 忽略", () => {
  const one = selectTutorialDefinitions(TUTORIAL_REGISTRY, ["ziliaofenxi"]);
  assert.equal(one.length, 1);
  assert.equal(one[0]?.key, "ziliaofenxi");

  const two = selectTutorialDefinitions(TUTORIAL_REGISTRY, [
    "yanyu",
    "ziliaofenxi",
  ]);
  assert.deepEqual(
    two.map((definition) => definition.key),
    ["ziliaofenxi", "yanyu"],
  );

  const unknown = selectTutorialDefinitions(TUTORIAL_REGISTRY, ["nope"]);
  assert.equal(unknown.length, 0);

  assert.equal(
    selectTutorialDefinitions(TUTORIAL_REGISTRY).length,
    TUTORIAL_REGISTRY.length,
  );
});

test("catalog: 缓存键与传入顺序无关", () => {
  const a = TUTORIAL_REGISTRY.filter((definition) =>
    ["ziliaofenxi", "yanyu"].includes(definition.key),
  );
  const b = [...a].reverse();
  assert.equal(catalogCacheKey(a), catalogCacheKey(b));
});

test("catalog: 第二次命中缓存，版本变化后重建", () => {
  const definitions = TUTORIAL_REGISTRY.slice(0, 2);
  let builds = 0;
  let version = "v1";
  const get = createTutorialCatalogCache({
    build: (items) => {
      builds += 1;
      return { build: builds, keys: items.map((item) => item.key) };
    },
    versionOf: () => version,
  });

  const first = get(definitions);
  const second = get(definitions);
  assert.equal(builds, 1);
  assert.equal(second, first);

  version = "v2";
  const third = get(definitions);
  assert.equal(builds, 2);
  assert.notEqual(third, first);
});

test("catalog: 同 key 集合不同顺序共用一条缓存", () => {
  const definitions = TUTORIAL_REGISTRY.slice(0, 2);
  let builds = 0;
  const get = createTutorialCatalogCache({
    build: () => {
      builds += 1;
      return builds;
    },
    versionOf: () => "v1",
  });

  get(definitions);
  get([...definitions].reverse());
  assert.equal(builds, 1);
});

test("catalog: KG_DISABLE_CATALOG_CACHE=1 时每次重建且不写缓存", () => {
  const definitions = TUTORIAL_REGISTRY.slice(0, 1);
  let builds = 0;
  const get = createTutorialCatalogCache({
    build: () => {
      builds += 1;
      return builds;
    },
    versionOf: () => "v1",
  });

  process.env.KG_DISABLE_CATALOG_CACHE = "1";
  try {
    assert.equal(get(definitions), 1);
    assert.equal(get(definitions), 2);
  } finally {
    delete process.env.KG_DISABLE_CATALOG_CACHE;
  }
  assert.equal(get(definitions), 3);
  assert.equal(get(definitions), 3);
});

test("catalog: 版本键随 manifest hash / outline mtime / pages 条目数变化", () => {
  const dir = tempContentDir();
  try {
    const v1 = readTutorialCatalogVersion(dir);
    assert.match(v1, /^hash:o1:p1:/);

    writeFileSync(
      path.join(dir, "manifest.json"),
      JSON.stringify({ hashes: { outline: "o2", pages: "p2" } }),
    );
    const v2 = readTutorialCatalogVersion(dir);
    assert.notEqual(v2, v1);

    const future = new Date(Date.now() + 10_000);
    utimesSync(path.join(dir, "outline.json"), future, future);
    const v3 = readTutorialCatalogVersion(dir);
    assert.notEqual(v3, v2);

    rmSync(path.join(dir, "manifest.json"));
    const fallback = readTutorialCatalogVersion(dir);
    assert.match(fallback, /^fallback:outline:/);
    assert.match(fallback, /:pages:1$/);

    writeFileSync(path.join(dir, "pages", "p2.json"), "{}");
    const afterAdd = readTutorialCatalogVersion(dir);
    assert.match(afterAdd, /:pages:2$/);
    assert.notEqual(afterAdd, fallback);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
