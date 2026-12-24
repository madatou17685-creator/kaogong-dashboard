import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CUBE_NETS,
  evaluateFoldedTransforms,
  type Vec3Tuple,
} from "./cube-net-math.ts";
import {
  SOLID_SECTIONS,
  computeCrossSection,
} from "./cross-section-math.ts";
import {
  ORTHO_PRESETS,
  computeOrthoProjection,
  cycleColumnHeight,
  getColumnHeight,
} from "./ortho-views-math.ts";

function dist(a: Vec3Tuple, b: Vec3Tuple): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function dot(a: Vec3Tuple, b: Vec3Tuple): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function edgesCoincide(
  e1: [Vec3Tuple, Vec3Tuple],
  e2: [Vec3Tuple, Vec3Tuple],
  eps = 1e-6,
): boolean {
  const direct = dist(e1[0], e2[0]) < eps && dist(e1[1], e2[1]) < eps;
  const swapped = dist(e1[0], e2[1]) < eps && dist(e1[1], e2[0]) < eps;
  return direct || swapped;
}

describe("cube-net-math", () => {
  it("folds all 4 classic nets into exact closed unit cubes with coincident public edges", () => {
    for (const net of CUBE_NETS) {
      const transforms = evaluateFoldedTransforms(net, 1);
      assert.equal(transforms.size, 6, `${net.id} should have 6 faces`);

      // Each face center is at distance 0.5 from origin along one cardinal axis
      const seenNormals = new Set<string>();
      for (const face of net.faces) {
        const tf = transforms.get(face.id)!;
        assert.ok(Math.abs(dist(tf.center, [0, 0, 0]) - 0.5) < 1e-6, `${net.id} face ${face.id} center radius`);
        const nKey = tf.normal.map((c) => Math.round(c)).join(",");
        assert.ok(
          ["1,0,0", "-1,0,0", "0,1,0", "0,-1,0", "0,0,1", "0,0,-1"].includes(nKey),
          `${net.id} face ${face.id} invalid normal ${nKey}`,
        );
        seenNormals.add(nKey);

        // Opposite face normal dot product must be -1
        const oppTf = transforms.get(face.opposite)!;
        assert.ok(
          Math.abs(dot(tf.normal, oppTf.normal) + 1) < 1e-6,
          `${net.id} face ${face.id} opposite ${face.opposite} not antiparallel`,
        );
      }
      assert.equal(seenNormals.size, 6, `${net.id} must cover all 6 cube normals`);

      // Every public edge pair must match in 3D space when folded to 100%
      const byPos = new Map(net.faces.map((f) => [`${f.row},${f.col}`, f.id]));
      for (const pe of net.publicEdges) {
        const idA = byPos.get(`${pe.a[0]},${pe.a[1]}`)!;
        const idB = byPos.get(`${pe.b[0]},${pe.b[1]}`)!;
        const edgeA = transforms.get(idA)!.edges[pe.a[2]];
        const edgeB = transforms.get(idB)!.edges[pe.b[2]];
        assert.ok(
          edgesCoincide(edgeA, edgeB),
          `${net.id} public edge ${pe.label} failed to coincide`,
        );
      }
    }
  });

  it("keeps all faces flat at progress = 0", () => {
    for (const net of CUBE_NETS) {
      const transforms = evaluateFoldedTransforms(net, 0);
      for (const face of net.faces) {
        const tf = transforms.get(face.id)!;
        assert.ok(Math.abs(tf.center[1]) < 1e-6);
        assert.ok(Math.abs(tf.normal[1] - 1) < 1e-6);
      }
    }
  });
});

describe("cross-section-math", () => {
  it("resolves every valid preset accurately", () => {
    const byId = new Map(SOLID_SECTIONS.map((s) => [s.id, s]));

    const cubeSq = computeCrossSection("cube", byId.get("cube")!.presets.find((p) => p.id === "cube-sq")!.params!);
    assert.equal(cubeSq.loops[0]!.points.length, 4);
    assert.equal(cubeSq.shapeLabel, "正方形");

    const cubeTri = computeCrossSection("cube", byId.get("cube")!.presets.find((p) => p.id === "cube-tri")!.params!);
    assert.equal(cubeTri.loops[0]!.points.length, 3);
    assert.ok(cubeTri.anglesDeg!.every((a) => Math.abs(a - 60) < 0.5));

    const cubeTrap = computeCrossSection("cube", byId.get("cube")!.presets.find((p) => p.id === "cube-trap")!.params!);
    assert.equal(cubeTrap.loops[0]!.points.length, 4);
    assert.match(cubeTrap.shapeLabel, /梯形/u);

    const cubeHex = computeCrossSection("cube", byId.get("cube")!.presets.find((p) => p.id === "cube-hex")!.params!);
    assert.equal(cubeHex.loops[0]!.points.length, 6);
    assert.equal(cubeHex.shapeLabel, "正六边形");

    const cylEll = computeCrossSection("cylinder", byId.get("cylinder")!.presets.find((p) => p.id === "cyl-ell")!.params!);
    assert.equal(cylEll.shapeLabel, "椭圆形");

    const coneTri = computeCrossSection("cone", byId.get("cone")!.presets.find((p) => p.id === "cone-tri")!.params!);
    assert.equal(coneTri.shapeLabel, "等腰三角形");

    const holRing = computeCrossSection("hollow", byId.get("hollow")!.presets.find((p) => p.id === "hol-ring")!.params!);
    assert.equal(holRing.loops.length, 1);
    assert.equal(holRing.loops[0]!.holes?.length, 1);
    assert.equal(holRing.shapeLabel, "同心圆环");

    const holTwo = computeCrossSection("hollow", byId.get("hollow")!.presets.find((p) => p.id === "hol-two")!.params!);
    assert.equal(holTwo.loops.length, 2);

    const holSolid = computeCrossSection("hollow", byId.get("hollow")!.presets.find((p) => p.id === "hol-solid")!.params!);
    assert.equal(holSolid.loops.length, 1);
    assert.equal(holSolid.loops[0]!.holes?.length ?? 0, 0);
    assert.equal(holSolid.shapeLabel, "单块实心矩形");
  });

  it("proves cube triangle sections are strictly acute across 200 samples", () => {
    let seed = 42;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };
    let triCount = 0;
    for (let i = 0; i < 600 && triCount < 200; i += 1) {
      const pitchDeg = 10 + rand() * 75;
      const yawDeg = rand() * 360;
      const offset = (rand() > 0.5 ? 1 : -1) * (0.45 + rand() * 0.72);
      const res = computeCrossSection("cube", { offset, pitchDeg, yawDeg });
      if (!res.isEmpty && res.loops[0]?.points.length === 3) {
        triCount += 1;
        assert.ok(
          res.anglesDeg!.every((a) => a < 90.0),
          `Expected strictly acute triangle, got ${res.anglesDeg}`,
        );
      }
    }
    assert.ok(triCount >= 100, `Expected plenty of triangle samples, got ${triCount}`);
  });
});

describe("ortho-views-math", () => {
  it("satisfies GB first-angle alignment across all 5 presets", () => {
    for (const preset of ORTHO_PRESETS) {
      const front = computeOrthoProjection(preset.voxels, "front");
      const top = computeOrthoProjection(preset.voxels, "top");
      const left = computeOrthoProjection(preset.voxels, "left");

      assert.equal(front.boundingWidth, top.boundingWidth, `${preset.id} 长对正`);
      assert.equal(front.boundingHeight, left.boundingHeight, `${preset.id} 高平齐`);
      assert.equal(top.boundingHeight, left.boundingWidth, `${preset.id} 宽相等`);
    }
  });

  it("omits internal lines between coplanar adjacent cells and flags occluded blocks", () => {
    const stair = ORTHO_PRESETS.find((p) => p.id === "stair-occlude")!;
    const front = computeOrthoProjection(stair.voxels, "front");
    assert.ok(front.occludedCount >= 2, "stair-occlude front view should detect hidden rear blocks");
    // (0,0,2) and (1,0,2) share frontDepth=0 so NO depth-step edge between u=0 and u=1 at bottom row v=2
    const seamEdge = front.depthStepEdges.find(
      (e) => e.x1 === 1 && e.x2 === 1 && e.y1 === 2 && e.y2 === 3,
    );
    assert.equal(seamEdge, undefined, "coplanar adjacent blocks should not draw an internal line");

    const updated = cycleColumnHeight(stair.voxels, 2, 0);
    assert.equal(getColumnHeight(updated, 2, 0), 1);
  });
});
