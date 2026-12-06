import { createSvgAsset, type ShutuiSvgAsset } from "./helpers.ts";

function renderTableGrid(
  rows: ReadonlyArray<ReadonlyArray<string>>,
  cellW = 68,
  cellH = 38,
  padX = 24,
  padY = 18,
): { viewBox: string; body: string } {
  const numRows = rows.length;
  const numCols = rows[0]?.length ?? 1;
  const tableW = numCols * cellW;
  const tableH = numRows * cellH;
  const totalW = tableW + padX * 2;
  const totalH = tableH + padY * 2;

  const lines: string[] = [
    `  <rect x="${padX}" y="${padY}" width="${tableW}" height="${tableH}" fill="#FFFFFF" stroke="#1E293B" stroke-width="2" rx="4"/>`,
  ];

  for (let c = 1; c < numCols; c += 1) {
    const x = padX + c * cellW;
    lines.push(
      `  <line x1="${x}" y1="${padY}" x2="${x}" y2="${padY + tableH}" stroke="#475569" stroke-width="1.3"/>`,
    );
  }
  for (let r = 1; r < numRows; r += 1) {
    const y = padY + r * cellH;
    lines.push(
      `  <line x1="${padX}" y1="${y}" x2="${padX + tableW}" y2="${y}" stroke="#475569" stroke-width="1.3"/>`,
    );
  }

  for (let r = 0; r < numRows; r += 1) {
    for (let c = 0; c < numCols; c += 1) {
      const val = rows[r]?.[c] ?? "";
      const cx = padX + c * cellW + cellW / 2;
      const cy = padY + r * cellH + cellH / 2 + 5;
      const isBlank = val === "?" || val === "( )" || val === "x" || val === "y";
      if (isBlank) {
        lines.push(
          `  <rect x="${padX + c * cellW + 4}" y="${padY + r * cellH + 4}" width="${cellW - 8}" height="${cellH - 8}" rx="4" fill="#FEF3C7"/>`,
        );
      }
      lines.push(
        `  <text x="${cx}" y="${cy}" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-size="16" font-weight="${isBlank ? "700" : "600"}" fill="${isBlank ? "#B45309" : "#0F172A"}">${val}</text>`,
      );
    }
  }

  return {
    viewBox: `0 0 ${totalW} ${totalH}`,
    body: lines.join("\n"),
  };
}

function renderQuadCircles(
  circles: ReadonlyArray<[string, string, string, string]>,
): { viewBox: string; body: string } {
  const r = 42;
  const gap = 28;
  const padX = 24;
  const totalW = padX * 2 + circles.length * (r * 2) + (circles.length - 1) * gap;
  const totalH = 128;
  const cy = 64;
  const lines: string[] = [];

  circles.forEach(([tl, tr, bl, br], idx) => {
    const cx = padX + r + idx * (r * 2 + gap);
    lines.push(
      `  <circle cx="${cx}" cy="${cy}" r="${r}" fill="#FFFFFF" stroke="#1E293B" stroke-width="2"/>`,
      `  <line x1="${cx - r}" y1="${cy}" x2="${cx + r}" y2="${cy}" stroke="#475569" stroke-width="1.3"/>`,
      `  <line x1="${cx}" y1="${cy - r}" x2="${cx}" y2="${cy + r}" stroke="#475569" stroke-width="1.3"/>`,
    );
    const cells: Array<[string, number, number]> = [
      [tl, cx - r * 0.44, cy - r * 0.25],
      [tr, cx + r * 0.44, cy - r * 0.25],
      [bl, cx - r * 0.44, cy + r * 0.45],
      [br, cx + r * 0.44, cy + r * 0.45],
    ];
    for (const [val, tx, ty] of cells) {
      const isBlank = val === "?";
      lines.push(
        `  <text x="${tx}" y="${ty}" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-size="15" font-weight="${isBlank ? "700" : "600"}" fill="${isBlank ? "#B45309" : "#0F172A"}">${val}</text>`,
      );
    }
  });

  return {
    viewBox: `0 0 ${totalW} ${totalH}`,
    body: lines.join("\n"),
  };
}

function renderTriangles(
  tris: ReadonlyArray<{ top: string; left: string; right: string; center: string }>,
): { viewBox: string; body: string } {
  const padX = 20;
  const triW = 104;
  const gap = 18;
  const totalW = padX * 2 + tris.length * triW + (tris.length - 1) * gap;
  const totalH = 128;
  const lines: string[] = [];

  tris.forEach((t, idx) => {
    const x0 = padX + idx * (triW + gap);
    const topX = x0 + triW / 2;
    const topY = 16;
    const blX = x0;
    const brX = x0 + triW;
    const baseY = 110;
    const midL = (topX + blX) / 2;
    const midR = (topX + brX) / 2;
    const midY = (topY + baseY) / 2;
    const midB = topX;

    lines.push(
      `  <polygon points="${topX},${topY} ${blX},${baseY} ${brX},${baseY}" fill="#FFFFFF" stroke="#1E293B" stroke-width="2"/>`,
      `  <polygon points="${midL},${midY} ${midR},${midY} ${midB},${baseY}" fill="#F8FAFC" stroke="#475569" stroke-width="1.3"/>`,
    );

    const slots: Array<[string, number, number]> = [
      [t.top, topX, topY + 34],
      [t.left, x0 + 26, baseY - 12],
      [t.right, x0 + triW - 26, baseY - 12],
      [t.center, topX, midY + 22],
    ];
    for (const [val, tx, ty] of slots) {
      const isBlank = val === "?";
      lines.push(
        `  <text x="${tx}" y="${ty}" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-size="15" font-weight="${isBlank ? "700" : "600"}" fill="${isBlank ? "#B45309" : "#0F172A"}">${val}</text>`,
      );
    }
  });

  return {
    viewBox: `0 0 ${totalW} ${totalH}`,
    body: lines.join("\n"),
  };
}

function buildDistributionChartSvg(): string {
  const items = [
    { label: "基础", count: 2, color: "#64748B" },
    { label: "多级", count: 8, color: "#D97706" },
    { label: "递推", count: 4, color: "#EAB308" },
    { label: "分组", count: 7, color: "#16A34A" },
    { label: "幂次", count: 3, color: "#0D9488" },
    { label: "分数", count: 7, color: "#0284C7" },
    { label: "机械", count: 7, color: "#2563EB" },
    { label: "图形", count: 4, color: "#7C3AED" },
  ];
  const baseY = 196;
  const maxH = 128;
  const maxVal = 8;
  const startX = 42;
  const stepX = 56;
  const barW = 32;

  const parts: string[] = [
    `  <text x="260" y="26" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-size="14" font-weight="700" fill="#0F172A">广东 2021–2026 数字推理真题模型分布（总计 42 题次统计）</text>`,
    `  <line x1="32" y1="${baseY}" x2="492" y2="${baseY}" stroke="#CBD5E1" stroke-width="1.5"/>`,
  ];

  items.forEach((item, idx) => {
    const h = Math.round((item.count / maxVal) * maxH);
    const x = startX + idx * stepX;
    const y = baseY - h;
    parts.push(
      `  <rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="4" fill="${item.color}"/>`,
      `  <text x="${x + barW / 2}" y="${y - 6}" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-size="13" font-weight="700" fill="#0F172A">${item.count}</text>`,
      `  <text x="${x + barW / 2}" y="${baseY + 18}" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12" font-weight="600" fill="#334155">${item.label}</text>`,
    );
  });

  return parts.join("\n");
}

export const FIG_GD_DISTRIBUTION = createSvgAsset(
  "fig-gd-distribution",
  "2021–2026 广东数字推理真题模型分布柱状图：多级 8、分组 7、分数 7、机械 7、递推 4、图形 4、幂次 3、基础 2",
  "广东 2021–2026 年数推真题高频分布：多级、分组、分数、机械四大模型占比超七成",
  "0 0 520 232",
  buildDistributionChartSvg(),
  "520px",
);

const t2025 = renderTableGrid([
  ["4", "6", "9"],
  ["12", "9", "2"],
  ["18", "?", "3"],
]);
export const FIG_2025_GD_TABLE = createSvgAsset(
  "fig-2025-gd-table",
  "2025 广东统考 3×3 表格数阵：第一行 4,6,9；第二行 12,9,2；第三行 18,?,3",
  "2025 广东统考 3×3 表格数阵",
  t2025.viewBox,
  t2025.body,
  "280px",
);

const cIntro = renderQuadCircles([
  ["15", "5", "10", "7"],
  ["24", "4", "8", "2"],
  ["32", "8", "8", "?"],
]);
export const FIG_INTRO_CIRCLES = createSvgAsset(
  "fig-intro-circles",
  "三个四等分圆圈数阵示范：(15,5,10,7)、(24,4,8,2)、(32,8,8,?)",
  "无中心四分圆圈示范：商值等于对侧或相邻差值",
  cIntro.viewBox,
  cIntro.body,
  "420px",
);

const t2023 = renderTableGrid([
  ["2", "3", "4", "5"],
  ["5", "6", "11", "13"],
  ["8", "9", "18", "( )"],
]);
export const FIG_2023_GD_TABLE = createSvgAsset(
  "fig-2023-gd-table",
  "2023 广东 3×4 表格数阵：行一 2,3,4,5；行二 5,6,11,13；行三 8,9,18,( )",
  "2023 广东 3×4 表格数阵",
  t2023.viewBox,
  t2023.body,
  "340px",
);

const t2022 = renderTableGrid([
  ["1", "2", "3"],
  ["2", "5", "10"],
  ["3", "10", "29"],
  ["4", "17", "( )"],
]);
export const FIG_2022_GD_TABLE = createSvgAsset(
  "fig-2022-gd-table",
  "2022 广东 4×3 表格数阵：1,2,3 / 2,5,10 / 3,10,29 / 4,17,( )",
  "2022 广东 4×3 表格数阵",
  t2022.viewBox,
  t2022.body,
  "280px",
);

const t2020 = renderTableGrid([
  ["4", "5", "7"],
  ["8", "8", "16"],
  ["12", "9", "27"],
  ["16", "10", "?"],
]);
export const FIG_2020_GD_TABLE = createSvgAsset(
  "fig-2020-gd-table",
  "2020 广东 4×3 表格数阵：4,5,7 / 8,8,16 / 12,9,27 / 16,10,?",
  "2020 广东 4×3 表格数阵",
  t2020.viewBox,
  t2020.body,
  "280px",
);

const t2019 = renderTableGrid([
  ["63", "56", "49"],
  ["76", "68", "60"],
  ["81", "72", "( )"],
]);
export const FIG_2019_GD_TABLE = createSvgAsset(
  "fig-2019-gd-table",
  "2019 广东选调 3×3 表格数阵：63,56,49 / 76,68,60 / 81,72,( )",
  "2019 广东选调 3×3 表格数阵",
  t2019.viewBox,
  t2019.body,
  "280px",
);

const t2017 = renderTableGrid([
  ["4", "3", "6", "8"],
  ["2", "4", "5", "7"],
  ["6", "x", "11", "15"],
  ["36", "49", "y", "225"],
]);
export const FIG_2017_GZ_TABLE = createSvgAsset(
  "fig-2017-gz-table",
  "2017 广州 4×4 表格数阵：4,3,6,8 / 2,4,5,7 / 6,x,11,15 / 36,49,y,225",
  "2017 广州 4×4 表格数阵",
  t2017.viewBox,
  t2017.body,
  "340px",
);

const t2016 = renderTableGrid([
  ["9", "47", "17"],
  ["15", "?", "6.5"],
  ["4", "-36", "26"],
]);
export const FIG_2016_GD_TABLE = createSvgAsset(
  "fig-2016-gd-table",
  "2016 广东 3×3 表格数阵：9,47,17 / 15,?,6.5 / 4,-36,26",
  "2016 广东 3×3 表格数阵",
  t2016.viewBox,
  t2016.body,
  "280px",
);

const c2020a = renderQuadCircles([
  ["1", "2", "3", "9"],
  ["2", "4", "2", "12"],
  ["1", "5", "1", "6"],
  ["3", "6", "2", "?"],
]);
export const FIG_2020_ZJ_CIRCLE1 = createSvgAsset(
  "fig-2020-zj-circle1",
  "2020 浙江四分圆圈数阵一：(1,2,3,9)、(2,4,2,12)、(1,5,1,6)、(3,6,2,?)",
  "2020 浙江四等分圆圈数阵（一）",
  c2020a.viewBox,
  c2020a.body,
  "480px",
);

const c2020b = renderQuadCircles([
  ["3", "5", "14", "7"],
  ["2", "4", "8", "4"],
  ["6", "9", "9", "3"],
  ["10", "?", "15", "5"],
]);
export const FIG_2020_ZJ_CIRCLE2 = createSvgAsset(
  "fig-2020-zj-circle2",
  "2020 浙江四分圆圈数阵二：(3,5,14,7)、(2,4,8,4)、(6,9,9,3)、(10,?,15,5)",
  "2020 浙江四等分圆圈数阵（二）",
  c2020b.viewBox,
  c2020b.body,
  "480px",
);

const tri2019 = renderTriangles([
  { top: "3", left: "3", right: "5", center: "15" },
  { top: "2", left: "7", right: "4", center: "28" },
  { top: "3", left: "12", right: "6", center: "12" },
  { top: "1", left: "8", right: "6", center: "?" },
]);
export const FIG_2019_ZJ_TRIANGLE = createSvgAsset(
  "fig-2019-zj-triangle",
  "2019 浙江有中心三角形数阵：中心分别为 15, 28, 12, ?",
  "2019 浙江有中心三角形数阵",
  tri2019.viewBox,
  tri2019.body,
  "500px",
);

export const SHUTUI_SVG_ASSETS: readonly ShutuiSvgAsset[] = [
  FIG_GD_DISTRIBUTION.asset,
  FIG_2025_GD_TABLE.asset,
  FIG_INTRO_CIRCLES.asset,
  FIG_2023_GD_TABLE.asset,
  FIG_2022_GD_TABLE.asset,
  FIG_2020_GD_TABLE.asset,
  FIG_2019_GD_TABLE.asset,
  FIG_2017_GZ_TABLE.asset,
  FIG_2016_GD_TABLE.asset,
  FIG_2020_ZJ_CIRCLE1.asset,
  FIG_2020_ZJ_CIRCLE2.asset,
  FIG_2019_ZJ_TRIANGLE.asset,
];
