import crypto from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createSvgAsset, type RawMedia, type ZlxSvgAsset } from "./helpers.ts";

const CHART_ASSETS_DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "chart-assets",
);

export interface ZlxBinaryAsset {
  id: string;
  sourceFile: string;
  fileName: string;
  src: string;
  sha256: string;
}

const CHART_ASSETS_MAP = new Map<string, ZlxBinaryAsset>();

/** 注册来自 PDF1 无损裁切的统计图资产（构建时按内容哈希复制到 content/ziliaofenxi/assets/） */
export function chartMedia(
  sourceFile: string,
  alt: string,
  caption?: string,
  maxWidth = "640px",
): RawMedia {
  let entry = CHART_ASSETS_MAP.get(sourceFile);
  if (!entry) {
    const absPath = path.join(CHART_ASSETS_DIR, sourceFile);
    const bytes = readFileSync(absPath);
    const sha256 = crypto.createHash("sha256").update(bytes).digest("hex");
    const ext = path.extname(sourceFile).toLowerCase() || ".jpg";
    const fileName = `${sha256}${ext}`;
    entry = {
      id: sourceFile,
      sourceFile: absPath,
      fileName,
      src: `assets/${fileName}`,
      sha256,
    };
    CHART_ASSETS_MAP.set(sourceFile, entry);
  }
  const ext = path.extname(sourceFile).toLowerCase();
  const mediaType =
    ext === ".png"
      ? "image/png"
      : ext === ".svg"
        ? "image/svg+xml"
        : "image/jpeg";
  return {
    src: entry.src,
    alt,
    ...(caption ? { caption } : {}),
    maxWidth,
    mediaType,
  };
}

export function listRegisteredChartAssets(): readonly ZlxBinaryAsset[] {
  return [...CHART_ASSETS_MAP.values()];
}

// ---------------------------------------------------------------------------
// 原生 SVG 方法示意图（8 张核心教学图解）
// ---------------------------------------------------------------------------

/** 1. ABRX 四量关系核心图 */
const svgAbrx = createSvgAsset(
  "svg-abrx-relations",
  "ABRX四量关系示意图：基期A、现期B、增长量X、增长率R互相推导",
  "ABRX 四量核心关系：知二求二，所有资料分析计算题均围绕 A、B、X、R 展开",
  "0 0 600 230",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <text x="300" y="26" text-anchor="middle" font-size="14" font-weight="700" fill="#1F2937">ABRX 四量核心关系（知二求二）</text>
    <!-- 四个节点 -->
    <rect x="44" y="54" width="128" height="58" rx="10" fill="#EEF2FF" stroke="#4F46E5" stroke-width="1.5"/>
    <text x="108" y="79" text-anchor="middle" font-size="16" font-weight="700" fill="#312E81">A（基期）</text>
    <text x="108" y="100" text-anchor="middle" font-size="11" fill="#4338CA">A = B - X = B/(1+R)</text>

    <rect x="428" y="54" width="128" height="58" rx="10" fill="#FEF3C7" stroke="#D97706" stroke-width="1.5"/>
    <text x="492" y="79" text-anchor="middle" font-size="16" font-weight="700" fill="#92400E">B（现期）</text>
    <text x="492" y="100" text-anchor="middle" font-size="11" fill="#B45309">B = A + X = A(1+R)</text>

    <rect x="44" y="148" width="128" height="58" rx="10" fill="#ECFDF5" stroke="#059669" stroke-width="1.5"/>
    <text x="108" y="173" text-anchor="middle" font-size="16" font-weight="700" fill="#065F46">X（增长量）</text>
    <text x="108" y="194" text-anchor="middle" font-size="11" fill="#047857">X = B - A = A × R</text>

    <rect x="428" y="148" width="128" height="58" rx="10" fill="#FFF1F2" stroke="#E11D48" stroke-width="1.5"/>
    <text x="492" y="173" text-anchor="middle" font-size="16" font-weight="700" fill="#9F1239">R（增长率）</text>
    <text x="492" y="194" text-anchor="middle" font-size="11" fill="#BE123C">R = X/A = B/A - 1</text>

    <!-- 连接箭头与中间核心式 -->
    <line x1="176" y1="83" x2="422" y2="83" stroke="#64748B" stroke-width="1.5" stroke-dasharray="4 3"/>
    <polygon points="424,83 416,79 416,87" fill="#64748B"/>
    <rect x="240" y="68" width="120" height="28" rx="6" fill="#FFFFFF" stroke="#CBD5E1"/>
    <text x="300" y="86" text-anchor="middle" font-size="12" font-weight="600" fill="#334155">+ X 或 ×(1+R)</text>

    <line x1="176" y1="177" x2="422" y2="177" stroke="#64748B" stroke-width="1.5"/>
    <rect x="230" y="162" width="140" height="28" rx="6" fill="#FFFFFF" stroke="#CBD5E1"/>
    <text x="300" y="180" text-anchor="middle" font-size="12" font-weight="600" fill="#0F172A">核心桥梁：X = A × R</text>

    <line x1="108" y1="112" x2="108" y2="146" stroke="#94A3B8" stroke-width="1.3"/>
    <line x1="492" y1="112" x2="492" y2="146" stroke="#94A3B8" stroke-width="1.3"/>
  </g>`,
  "600px",
);

/** 2. 假设分配拆解树示意图 */
const svgAssumeAssign = createSvgAsset(
  "svg-assume-assign-tree",
  "假设分配法拆解树示意图：以现期B=588、增长率R=12.8%为例分两步抓基期A与增长量X",
  "假设分配标准拆解树（例：B=588，R=12.8%）：先抓整百 A₁=500 得 X₁=64，余数 24 再分 A₂=21、X₂=3，得 A=521、X=67",
  "0 0 600 250",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <text x="300" y="24" text-anchor="middle" font-size="14" font-weight="700" fill="#1F2937">假设分配拆解树（示例：B = 588，R = 12.8%）</text>
    <!-- 顶部 B -->
    <rect x="235" y="38" width="130" height="34" rx="8" fill="#FEF3C7" stroke="#D97706" stroke-width="1.5"/>
    <text x="300" y="60" text-anchor="middle" font-size="14" font-weight="700" fill="#92400E">现期 B = 588</text>

    <!-- 第一层分支 -->
    <line x1="270" y1="72" x2="140" y2="112" stroke="#4F46E5" stroke-width="1.8"/>
    <line x1="300" y1="72" x2="300" y2="112" stroke="#64748B" stroke-width="1.8"/>
    <line x1="330" y1="72" x2="460" y2="112" stroke="#059669" stroke-width="1.8"/>

    <rect x="75" y="112" width="130" height="40" rx="8" fill="#EEF2FF" stroke="#4F46E5" stroke-width="1.4"/>
    <text x="140" y="130" text-anchor="middle" font-size="13" font-weight="700" fill="#312E81">A₁ = 500</text>
    <text x="140" y="146" text-anchor="middle" font-size="10.5" fill="#4338CA">先抓整百（口算好算）</text>

    <rect x="242" y="112" width="116" height="40" rx="8" fill="#F1F5F9" stroke="#64748B" stroke-width="1.4"/>
    <text x="300" y="130" text-anchor="middle" font-size="13" font-weight="700" fill="#1E293B">余数 B' = 24</text>
    <text x="300" y="146" text-anchor="middle" font-size="10.5" fill="#475569">588 - 500 - 64</text>

    <rect x="395" y="112" width="130" height="40" rx="8" fill="#ECFDF5" stroke="#059669" stroke-width="1.4"/>
    <text x="460" y="130" text-anchor="middle" font-size="13" font-weight="700" fill="#065F46">X₁ = 64</text>
    <text x="460" y="146" text-anchor="middle" font-size="10.5" fill="#047857">500 × 12.8%</text>

    <!-- 第二层分支 -->
    <line x1="278" y1="152" x2="215" y2="186" stroke="#4F46E5" stroke-width="1.5"/>
    <line x1="322" y1="152" x2="385" y2="186" stroke="#059669" stroke-width="1.5"/>

    <rect x="155" y="186" width="120" height="32" rx="6" fill="#EEF2FF" stroke="#4F46E5"/>
    <text x="215" y="206" text-anchor="middle" font-size="12" font-weight="700" fill="#312E81">A₂ = 21（24-3）</text>

    <rect x="325" y="186" width="120" height="32" rx="6" fill="#ECFDF5" stroke="#059669"/>
    <text x="385" y="206" text-anchor="middle" font-size="12" font-weight="700" fill="#065F46">X₂ ≈ 3（21×13%）</text>

    <!-- 底部汇总 -->
    <rect x="80" y="224" width="440" height="22" rx="4" fill="#FFFBEB"/>
    <text x="300" y="239" text-anchor="middle" font-size="12" font-weight="700" fill="#92400E">汇总：基期 A = 500 + 21 = 521 　｜　 增长量 X = 64 + 3 = 67（精算 A=521.3, X=66.7）</text>
  </g>`,
  "600px",
);

/** 3. 415 份数法示意图 */
const svg415 = createSvgAsset(
  "svg-415-shares",
  "415份数法示意图：当增长率R近似等于1/n时，基期A占n份、增长量X占1份、现期B占n+1份",
  "415 份数法（R ≈ 1/n，以 R = 25% = 1/4 为例）：A = 4 份，X = 1 份，B = 5 份；若 R = -1/n 则 B = n - 1 份",
  "0 0 600 185",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <text x="300" y="24" text-anchor="middle" font-size="14" font-weight="700" fill="#1F2937">415 份数法模型（以 R = +25% = 1/4 为例）</text>
    <!-- 份数条 -->
    <rect x="60" y="48" width="90" height="44" rx="4" fill="#EEF2FF" stroke="#4F46E5" stroke-width="1.4"/>
    <rect x="154" y="48" width="90" height="44" rx="4" fill="#EEF2FF" stroke="#4F46E5" stroke-width="1.4"/>
    <rect x="248" y="48" width="90" height="44" rx="4" fill="#EEF2FF" stroke="#4F46E5" stroke-width="1.4"/>
    <rect x="342" y="48" width="90" height="44" rx="4" fill="#EEF2FF" stroke="#4F46E5" stroke-width="1.4"/>
    <rect x="444" y="48" width="96" height="44" rx="4" fill="#ECFDF5" stroke="#059669" stroke-width="1.8"/>

    <text x="105" y="75" text-anchor="middle" font-size="13" font-weight="600" fill="#312E81">1 份</text>
    <text x="199" y="75" text-anchor="middle" font-size="13" font-weight="600" fill="#312E81">1 份</text>
    <text x="293" y="75" text-anchor="middle" font-size="13" font-weight="600" fill="#312E81">1 份</text>
    <text x="387" y="75" text-anchor="middle" font-size="13" font-weight="600" fill="#312E81">1 份</text>
    <text x="492" y="75" text-anchor="middle" font-size="13" font-weight="700" fill="#065F46">+1 份 (X)</text>

    <!-- 括号标注 -->
    <path d="M60,100 L60,108 L432,108 L432,100" fill="none" stroke="#4F46E5" stroke-width="1.5"/>
    <text x="246" y="126" text-anchor="middle" font-size="12.5" font-weight="700" fill="#312E81">基期 A = n 份（4 份）</text>

    <path d="M444,100 L444,108 L540,108 L540,100" fill="none" stroke="#059669" stroke-width="1.5"/>
    <text x="492" y="126" text-anchor="middle" font-size="12.5" font-weight="700" fill="#065F46">增量 X = 1 份</text>

    <path d="M60,138 L60,146 L540,146 L540,138" fill="none" stroke="#D97706" stroke-width="1.6"/>
    <text x="300" y="168" text-anchor="middle" font-size="13" font-weight="700" fill="#92400E">现期 B = n + 1 份（5 份）→ X = B / (n+1)，A = B × n / (n+1)</text>
  </g>`,
  "600px",
);

/** 4. 盐水线段法图解 */
const svgSaltwater = createSvgAsset(
  "svg-saltwater-segment",
  "盐水线段法图解：整体增速居中且偏向基期量大的一侧，距离之比与基期量之比成反比",
  "盐水（线段法）核心：整体 R 居于 R₁ 与 R₂ 之间，且距离反比于基期量（A₁ : A₂ = d₂ : d₁）",
  "0 0 600 205",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <text x="300" y="24" text-anchor="middle" font-size="14" font-weight="700" fill="#1F2937">盐水思维（线段法）：距离与量成反比</text>
    <!-- 主线段 -->
    <line x1="90" y1="95" x2="510" y2="95" stroke="#334155" stroke-width="2.5"/>
    <circle cx="90" cy="95" r="7" fill="#4F46E5"/>
    <circle cx="370" cy="95" r="8" fill="#D97706"/>
    <circle cx="510" cy="95" r="7" fill="#059669"/>

    <!-- 节点文字 -->
    <text x="90" y="62" text-anchor="middle" font-size="13" font-weight="700" fill="#312E81">部分1：R₁（小）</text>
    <text x="90" y="79" text-anchor="middle" font-size="11.5" fill="#4338CA">基期量 A₁</text>

    <text x="370" y="58" text-anchor="middle" font-size="13.5" font-weight="700" fill="#92400E">整体 R（居中偏大）</text>
    <text x="370" y="76" text-anchor="middle" font-size="11.5" fill="#B45309">离 A₂ 更近 ⇒ A₂ &gt; A₁</text>

    <text x="510" y="62" text-anchor="middle" font-size="13" font-weight="700" fill="#065F46">部分2：R₂（大）</text>
    <text x="510" y="79" text-anchor="middle" font-size="11.5" fill="#047857">基期量 A₂</text>

    <!-- 距离弧线 -->
    <path d="M94,106 Q230,145 366,106" fill="none" stroke="#E11D48" stroke-width="1.6" stroke-dasharray="4 3"/>
    <text x="230" y="138" text-anchor="middle" font-size="12.5" font-weight="700" fill="#BE123C">距离 d₁ = R - R₁</text>

    <path d="M374,106 Q442,145 506,106" fill="none" stroke="#0284C7" stroke-width="1.6" stroke-dasharray="4 3"/>
    <text x="440" y="138" text-anchor="middle" font-size="12.5" font-weight="700" fill="#0369A1">距离 d₂ = R₂ - R</text>

    <!-- 反比公式框 -->
    <rect x="120" y="160" width="360" height="30" rx="6" fill="#FFFBEB" stroke="#F59E0B"/>
    <text x="300" y="180" text-anchor="middle" font-size="13" font-weight="700" fill="#92400E">反比关系：A₁ / A₂ = d₂ / d₁ = (R₂ - R) / (R - R₁)</text>
  </g>`,
  "600px",
);

/** 5. 比值大小比较：趋势法与双线法示意图 */
const svgCompareTrend = createSvgAsset(
  "svg-compare-trend-double",
  "比值比较方法图解：趋势法看分子分母谁增长倍数更大，双线法按横纵箭头方向快速判定",
  "比值比较三板斧：先瞪眼看量级与直觉 → 同向变化看趋势倍数（或双线法） → 极近分式切小P差分法外挂",
  "0 0 600 205",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <text x="300" y="24" text-anchor="middle" font-size="14" font-weight="700" fill="#1F2937">分数 / 比值大小比较核心图解</text>
    <!-- 左栏：趋势法 -->
    <rect x="24" y="42" width="266" height="146" rx="8" fill="#EEF2FF" stroke="#818CF8"/>
    <text x="157" y="65" text-anchor="middle" font-size="13" font-weight="700" fill="#312E81">① 趋势法（分子分母同增同减）</text>
    <text x="90" y="102" text-anchor="middle" font-size="14" font-weight="700" fill="#1E293B">A₁ / B₁</text>
    <line x1="128" y1="97" x2="186" y2="97" stroke="#4F46E5" stroke-width="2"/>
    <polygon points="190,97 182,93 182,101" fill="#4F46E5"/>
    <text x="226" y="102" text-anchor="middle" font-size="14" font-weight="700" fill="#1E293B">A₂ / B₂</text>
    <text x="157" y="132" text-anchor="middle" font-size="11.5" fill="#3730A3">分子增速 &gt; 分母增速 ⇒ 右边大</text>
    <text x="157" y="152" text-anchor="middle" font-size="11.5" fill="#3730A3">分子增速 &lt; 分母增速 ⇒ 左边大</text>
    <text x="157" y="172" text-anchor="middle" font-size="11" fill="#6366F1">（小P外挂：差值极小时切差分法）</text>

    <!-- 右栏：双线法 -->
    <rect x="310" y="42" width="266" height="146" rx="8" fill="#ECFDF5" stroke="#34D399"/>
    <text x="443" y="65" text-anchor="middle" font-size="13" font-weight="700" fill="#065F46">② 双线法（横看/纵看化倍数）</text>
    <text x="372" y="100" text-anchor="middle" font-size="13" font-weight="700" fill="#0F172A">124 / 310</text>
    <text x="443" y="100" text-anchor="middle" font-size="12" fill="#059669">vs</text>
    <text x="514" y="100" text-anchor="middle" font-size="13" font-weight="700" fill="#0F172A">148 / 362</text>
    <text x="443" y="128" text-anchor="middle" font-size="11.5" fill="#047857">横看倍数：分子 +24（约+19.4%）</text>
    <text x="443" y="148" text-anchor="middle" font-size="11.5" fill="#047857">分母 +52（约+16.8%）⇒ 右边大</text>
    <text x="443" y="172" text-anchor="middle" font-size="11" fill="#059669">箭头永远指向倍数大的一侧</text>
  </g>`,
  "600px",
);

/** 6. 追及问题（利用增量大小确定差值变化）示意图 */
const svgChase = createSvgAsset(
  "svg-chase-diff",
  "追及问题示意图：判断今年差值B1-B2与去年差值A1-A2谁大，只需比较两者增量X1与X2的大小",
  "追及思维核心：(B₁-B₂) - (A₁-A₂) = X₁ - X₂；大者增量更大则差距拉大（去年差更小），小者增量更大则差距缩小（去年差更大）",
  "0 0 600 185",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <text x="300" y="24" text-anchor="middle" font-size="14" font-weight="700" fill="#1F2937">追及问题：用增量 X₁ vs X₂ 秒判基期和差范围</text>
    <!-- 柱条示意 -->
    <rect x="46" y="48" width="240" height="118" rx="8" fill="#FFF1F2" stroke="#FDA4AF"/>
    <text x="166" y="70" text-anchor="middle" font-size="12.5" font-weight="700" fill="#9F1239">情形 1：大者跑得快（X₁ &gt; X₂）</text>
    <text x="166" y="96" text-anchor="middle" font-size="12" fill="#881337">今年差距 = B₁ - B₂ 被拉大了</text>
    <text x="166" y="120" text-anchor="middle" font-size="13" font-weight="700" fill="#BE123C">⇒ 基期差 (A₁-A₂) &lt; 现期差 (B₁-B₂)</text>
    <text x="166" y="146" text-anchor="middle" font-size="11" fill="#9F1239">例：B₁大且R₁大 ⇒ X₁必大于X₂ ⇒ 去年差更小</text>

    <rect x="314" y="48" width="240" height="118" rx="8" fill="#ECFDF5" stroke="#6EE7B7"/>
    <text x="434" y="70" text-anchor="middle" font-size="12.5" font-weight="700" fill="#065F46">情形 2：小者追上来（X₂ &gt; X₁）</text>
    <text x="434" y="96" text-anchor="middle" font-size="12" fill="#064E3B">今年差距 = B₁ - B₂ 被缩小了</text>
    <text x="434" y="120" text-anchor="middle" font-size="13" font-weight="700" fill="#047857">⇒ 基期差 (A₁-A₂) &gt; 现期差 (B₁-B₂)</text>
    <text x="434" y="146" text-anchor="middle" font-size="11" fill="#065F46">无需精算两基期，直接排除错误半区选项</text>
  </g>`,
  "600px",
);

/** 7. 格尺法求年均增长率数轴示意图 */
const svgRulerCagr = createSvgAsset(
  "svg-ruler-cagr",
  "格尺法求年均增长率数轴示意图：以n=4为例，标出1.05^4=1.216、1.10^4=1.464、1.15^4=1.749、1.20^4=2.074刻度并线性插值",
  "格尺法数轴（n=4 常见刻度）：先算 末期/基期 落在哪两个基准点之间，再按每格步长线性插值秒锁极近选项",
  "0 0 600 205",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <text x="300" y="24" text-anchor="middle" font-size="14" font-weight="700" fill="#1F2937">格尺法求年均增长率（n = 4 核心刻度）</text>
    <!-- 刻度轴 -->
    <line x1="55" y1="100" x2="545" y2="100" stroke="#334155" stroke-width="2.5"/>
    <!-- 刻度点 5%, 10%, 15%, 20% -->
    <line x1="80" y1="90" x2="80" y2="110" stroke="#334155" stroke-width="2"/>
    <text x="80" y="80" text-anchor="middle" font-size="12" font-weight="700" fill="#1E293B">5%</text>
    <text x="80" y="128" text-anchor="middle" font-size="11.5" fill="#475569">1.05⁴ ≈ 1.216</text>

    <line x1="226" y1="90" x2="226" y2="110" stroke="#4F46E5" stroke-width="2.5"/>
    <text x="226" y="80" text-anchor="middle" font-size="12.5" font-weight="700" fill="#312E81">10%</text>
    <text x="226" y="128" text-anchor="middle" font-size="11.5" font-weight="700" fill="#312E81">1.10⁴ ≈ 1.464</text>

    <line x1="373" y1="90" x2="373" y2="110" stroke="#4F46E5" stroke-width="2.5"/>
    <text x="373" y="80" text-anchor="middle" font-size="12.5" font-weight="700" fill="#312E81">15%</text>
    <text x="373" y="128" text-anchor="middle" font-size="11.5" font-weight="700" fill="#312E81">1.15⁴ ≈ 1.749</text>

    <line x1="520" y1="90" x2="520" y2="110" stroke="#334155" stroke-width="2"/>
    <text x="520" y="80" text-anchor="middle" font-size="12" font-weight="700" fill="#1E293B">20%</text>
    <text x="520" y="128" text-anchor="middle" font-size="11.5" fill="#475569">1.20⁴ ≈ 2.074</text>

    <!-- 示例落点 10.9% -->
    <circle cx="253" cy="100" r="6" fill="#E11D48"/>
    <line x1="253" y1="54" x2="253" y2="92" stroke="#E11D48" stroke-width="1.5" stroke-dasharray="3 2"/>
    <text x="295" y="54" text-anchor="middle" font-size="11.5" font-weight="700" fill="#BE123C">例：末/基 = 1.51 ⇒ 约 10.8%~10.9%</text>

    <rect x="65" y="148" width="470" height="42" rx="6" fill="#FFFBEB" stroke="#F59E0B"/>
    <text x="300" y="166" text-anchor="middle" font-size="12" font-weight="700" fill="#92400E">10%→15% 共 5 格，总跨度 1.75 - 1.46 = 0.29 ⇒ 每 1% 约占 0.058（≈0.06）</text>
    <text x="300" y="183" text-anchor="middle" font-size="11.5" fill="#B45309">1.51 - 1.464 = 0.046 ≈ 0.8 格 ⇒ 精准锁定 r ≈ 10.8%（远快于逐项四次方试算）</text>
  </g>`,
  "600px",
);

/** 8. 小P 外挂：拉平增长率（低增速补正）示意图 */
const svgLeveling = createSvgAsset(
  "svg-leveling-growth",
  "小P外挂拉平增长率示意图：把高增速与低增速统一拉平到同一基准增速，用差额补正基期比值或基期和差",
  "小P外挂·拉平增长率：当两指标增长率接近或需要快速比基期比值/基期和差时，给低增速一方补正 Δr 即可化归同分母",
  "0 0 600 185",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <text x="300" y="24" text-anchor="middle" font-size="14" font-weight="700" fill="#1F2937">小P 场景化外挂：拉平增长率（低增速补正）</text>
    <rect x="30" y="44" width="252" height="122" rx="8" fill="#F8FAFC" stroke="#94A3B8"/>
    <text x="156" y="66" text-anchor="middle" font-size="12.5" font-weight="700" fill="#0F172A">场景 A：基期比值 / 基期比重</text>
    <text x="156" y="92" text-anchor="middle" font-size="12" fill="#334155">原式：(A/B) × (1+b)/(1+a)</text>
    <text x="156" y="116" text-anchor="middle" font-size="12" font-weight="700" fill="#4F46E5">拉平：给小增速补 Δr = b - a</text>
    <text x="156" y="140" text-anchor="middle" font-size="11" fill="#475569">现期比重 × [1 + (b-a)/(1+a)]</text>
    <text x="156" y="157" text-anchor="middle" font-size="10.5" fill="#64748B">触发条件：a、b 接近且选项略近</text>

    <rect x="318" y="44" width="252" height="122" rx="8" fill="#F8FAFC" stroke="#94A3B8"/>
    <text x="444" y="66" text-anchor="middle" font-size="12.5" font-weight="700" fill="#0F172A">场景 B：基期和差 A₁ ± A₂</text>
    <text x="444" y="92" text-anchor="middle" font-size="12" fill="#334155">两增速接近（|r₁-r₂| ≤ 3%）：</text>
    <text x="444" y="116" text-anchor="middle" font-size="12" font-weight="700" fill="#059669">先把 B₂ 调整到同增速 r₁</text>
    <text x="444" y="140" text-anchor="middle" font-size="11" fill="#475569">合并为 (B₁ ± B₂') / (1 + r₁) 一次除</text>
    <text x="444" y="157" text-anchor="middle" font-size="10.5" fill="#64748B">触发条件：省去两次独立假设分配</text>
  </g>`,
  "600px",
);

/** 9. 双轴柱折统计图陷阱示意（左轴绝对量 / 右轴增速%） */
const svgDualAxisTrap = createSvgAsset(
  "svg-dual-axis-trap",
  "2021至2025年某省软件业务收入与同比增速双轴柱折组合图",
  "双轴统计图读图示范：柱状图读左轴（亿元），折线图读右轴（%），严禁直接对比柱顶与折线高低",
  "0 0 600 250",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <text x="300" y="22" text-anchor="middle" font-size="13.5" font-weight="700" fill="#1F2937">2021–2025 年某省软件业务收入（亿元）与同比增速（%）</text>
    <!-- 图例 -->
    <rect x="170" y="32" width="12" height="10" rx="2" fill="#4F46E5" fill-opacity="0.75"/>
    <text x="187" y="41" font-size="11" fill="#312E81">软件业务收入（左轴：亿元）</text>
    <line x1="350" y1="37" x2="372" y2="37" stroke="#E11D48" stroke-width="2.2"/>
    <circle cx="361" cy="37" r="3.5" fill="#E11D48"/>
    <text x="378" y="41" font-size="11" fill="#9F1239">同比增速（右轴：%）</text>

    <!-- 网格与左右坐标轴 (y=210 为 0, y=50 为 8000 / 20%) -->
    <line x1="68" y1="210" x2="532" y2="210" stroke="#475569" stroke-width="1.5"/>
    <line x1="68" y1="50" x2="68" y2="210" stroke="#4F46E5" stroke-width="1.4"/>
    <line x1="532" y1="50" x2="532" y2="210" stroke="#E11D48" stroke-width="1.4"/>
    <line x1="68" y1="170" x2="532" y2="170" stroke="#E2E8F0" stroke-dasharray="3 3"/>
    <line x1="68" y1="130" x2="532" y2="130" stroke="#E2E8F0" stroke-dasharray="3 3"/>
    <line x1="68" y1="90" x2="532" y2="90" stroke="#E2E8F0" stroke-dasharray="3 3"/>
    <line x1="68" y1="50" x2="532" y2="50" stroke="#E2E8F0" stroke-dasharray="3 3"/>

    <!-- 左轴刻度 -->
    <text x="62" y="214" text-anchor="end" font-size="10.5" fill="#4338CA">0</text>
    <text x="62" y="174" text-anchor="end" font-size="10.5" fill="#4338CA">2000</text>
    <text x="62" y="134" text-anchor="end" font-size="10.5" fill="#4338CA">4000</text>
    <text x="62" y="94" text-anchor="end" font-size="10.5" fill="#4338CA">6000</text>
    <text x="62" y="54" text-anchor="end" font-size="10.5" fill="#4338CA">8000</text>

    <!-- 右轴刻度 -->
    <text x="538" y="214" text-anchor="start" font-size="10.5" fill="#BE123C">0%</text>
    <text x="538" y="174" text-anchor="start" font-size="10.5" fill="#BE123C">5%</text>
    <text x="538" y="134" text-anchor="start" font-size="10.5" fill="#BE123C">10%</text>
    <text x="538" y="94" text-anchor="start" font-size="10.5" fill="#BE123C">15%</text>
    <text x="538" y="54" text-anchor="start" font-size="10.5" fill="#BE123C">20%</text>

    <!-- 柱条：2021(4200->y=126), 2022(4830->y=113.4), 2023(5603->y=97.9), 2024(6275->y=84.5), 2025(7216->y=65.7) -->
    <rect x="98" y="126" width="38" height="84" rx="3" fill="#4F46E5" fill-opacity="0.72"/>
    <text x="117" y="142" text-anchor="middle" font-size="10.5" font-weight="700" fill="#FFFFFF">4200</text>
    <text x="117" y="228" text-anchor="middle" font-size="11" font-weight="600" fill="#1E293B">2021年</text>

    <rect x="190" y="113.4" width="38" height="96.6" rx="3" fill="#4F46E5" fill-opacity="0.72"/>
    <text x="209" y="130" text-anchor="middle" font-size="10.5" font-weight="700" fill="#FFFFFF">4830</text>
    <text x="209" y="228" text-anchor="middle" font-size="11" font-weight="600" fill="#1E293B">2022年</text>

    <rect x="282" y="97.9" width="38" height="112.1" rx="3" fill="#4F46E5" fill-opacity="0.72"/>
    <text x="301" y="115" text-anchor="middle" font-size="10.5" font-weight="700" fill="#FFFFFF">5603</text>
    <text x="301" y="228" text-anchor="middle" font-size="11" font-weight="600" fill="#1E293B">2023年</text>

    <rect x="374" y="84.5" width="38" height="125.5" rx="3" fill="#4F46E5" fill-opacity="0.72"/>
    <text x="393" y="101" text-anchor="middle" font-size="10.5" font-weight="700" fill="#FFFFFF">6275</text>
    <text x="393" y="228" text-anchor="middle" font-size="11" font-weight="600" fill="#1E293B">2024年</text>

    <rect x="466" y="65.7" width="38" height="144.3" rx="3" fill="#4F46E5" fill-opacity="0.72"/>
    <text x="485" y="82" text-anchor="middle" font-size="10.5" font-weight="700" fill="#FFFFFF">7216</text>
    <text x="485" y="228" text-anchor="middle" font-size="11" font-weight="600" fill="#1E293B">2025年</text>

    <!-- 折线：2021(16%->y=82), 2022(15%->y=90), 2023(16%->y=82), 2024(12%->y=114), 2025(15%->y=90) -->
    <polyline points="117,82 209,90 301,82 393,114 485,90" fill="none" stroke="#E11D48" stroke-width="2.4"/>
    <circle cx="117" cy="82" r="4" fill="#E11D48" stroke="#FFFFFF" stroke-width="1.5"/>
    <text x="117" y="73" text-anchor="middle" font-size="10.5" font-weight="700" fill="#BE123C">16.0%</text>

    <circle cx="209" cy="90" r="4" fill="#E11D48" stroke="#FFFFFF" stroke-width="1.5"/>
    <text x="209" y="81" text-anchor="middle" font-size="10.5" font-weight="700" fill="#BE123C">15.0%</text>

    <circle cx="301" cy="82" r="4" fill="#E11D48" stroke="#FFFFFF" stroke-width="1.5"/>
    <text x="301" y="73" text-anchor="middle" font-size="10.5" font-weight="700" fill="#BE123C">16.0%</text>

    <circle cx="393" cy="114" r="4" fill="#E11D48" stroke="#FFFFFF" stroke-width="1.5"/>
    <text x="415" y="128" text-anchor="middle" font-size="10.5" font-weight="700" fill="#FFFFFF">12.0%</text>

    <circle cx="485" cy="90" r="4" fill="#E11D48" stroke="#FFFFFF" stroke-width="1.5"/>
    <text x="485" y="106" text-anchor="middle" font-size="10.5" font-weight="700" fill="#FFFFFF">15.0%</text>
  </g>`,
  "600px",
);

/** 10. 纵轴非零截断柱状图陷阱示意（起点=400） */
const svgTruncatedBarTrap = createSvgAsset(
  "svg-truncated-bar-trap",
  "2025年1至4季度某市跨境电商交易额柱状图，纵轴起点为400亿元而非0",
  "非零纵轴警报：本图纵轴从 400 起步，二季度柱高虽为一季度的 3 倍，但实际数值仅 550 ÷ 450 ≈ 1.22 倍",
  "0 0 600 245",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <text x="300" y="22" text-anchor="middle" font-size="13.5" font-weight="700" fill="#1F2937">2025 年 1–4 季度某市跨境电商交易额（亿元）</text>
    <rect x="380" y="34" width="166" height="22" rx="4" fill="#FFF1F2" stroke="#E11D48"/>
    <text x="463" y="49" text-anchor="middle" font-size="10.5" font-weight="700" fill="#BE123C">警示：纵轴起点为 400（非 0）</text>

    <!-- 坐标轴与网格 (400->y=200, 500->160, 600->120, 700->80, 800->40) -->
    <line x1="78" y1="200" x2="536" y2="200" stroke="#334155" stroke-width="1.6"/>
    <line x1="78" y1="40" x2="78" y2="200" stroke="#334155" stroke-width="1.6"/>
    <line x1="78" y1="160" x2="536" y2="160" stroke="#E2E8F0" stroke-dasharray="3 3"/>
    <line x1="78" y1="120" x2="536" y2="120" stroke="#E2E8F0" stroke-dasharray="3 3"/>
    <line x1="78" y1="80" x2="536" y2="80" stroke="#E2E8F0" stroke-dasharray="3 3"/>
    <line x1="78" y1="40" x2="536" y2="40" stroke="#E2E8F0" stroke-dasharray="3 3"/>

    <text x="70" y="204" text-anchor="end" font-size="11" font-weight="700" fill="#BE123C">400</text>
    <text x="70" y="164" text-anchor="end" font-size="10.5" fill="#475569">500</text>
    <text x="70" y="124" text-anchor="end" font-size="10.5" fill="#475569">600</text>
    <text x="70" y="84" text-anchor="end" font-size="10.5" fill="#475569">700</text>
    <text x="70" y="44" text-anchor="end" font-size="10.5" fill="#475569">800</text>

    <!-- Q1: 450 -> height=20, y=180 -->
    <rect x="116" y="180" width="56" height="20" rx="3" fill="#0284C7" fill-opacity="0.82"/>
    <text x="144" y="173" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0369A1">450</text>
    <text x="144" y="220" text-anchor="middle" font-size="11.5" font-weight="600" fill="#1E293B">第一季度</text>

    <!-- Q2: 550 -> height=60, y=140 -->
    <rect x="222" y="140" width="56" height="60" rx="3" fill="#0284C7" fill-opacity="0.82"/>
    <text x="250" y="133" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0369A1">550</text>
    <text x="250" y="220" text-anchor="middle" font-size="11.5" font-weight="600" fill="#1E293B">第二季度</text>

    <!-- Q3: 640 -> height=96, y=104 -->
    <rect x="328" y="104" width="56" height="96" rx="3" fill="#0284C7" fill-opacity="0.82"/>
    <text x="356" y="97" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0369A1">640</text>
    <text x="356" y="220" text-anchor="middle" font-size="11.5" font-weight="600" fill="#1E293B">第三季度</text>

    <!-- Q4: 750 -> height=140, y=60 -->
    <rect x="434" y="60" width="56" height="140" rx="3" fill="#0284C7" fill-opacity="0.82"/>
    <text x="462" y="53" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0369A1">750</text>
    <text x="462" y="220" text-anchor="middle" font-size="11.5" font-weight="600" fill="#1E293B">第四季度</text>
  </g>`,
  "600px",
);

/** 11. 第8章成套实战二专用图：2020–2025 年某省新能源汽车产量与增速双轴图 */
const svgSet2NewEnergyChart = createSvgAsset(
  "svg-set2-new-energy-chart",
  "2020至2025年某省新能源汽车产量与同比增速双轴统计图",
  "2020–2025 年某省新能源汽车产量（左轴，万辆）与同比增速（右轴，%，含 2024 年负增长）",
  "0 0 600 255",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <text x="300" y="22" text-anchor="middle" font-size="13.5" font-weight="700" fill="#1F2937">2020–2025 年某省新能源汽车产量（万辆）与同比增速（%）</text>
    <rect x="165" y="32" width="12" height="10" rx="2" fill="#059669" fill-opacity="0.72"/>
    <text x="182" y="41" font-size="11" fill="#065F46">产量（左轴：万辆）</text>
    <line x1="336" y1="37" x2="358" y2="37" stroke="#D97706" stroke-width="2.2"/>
    <circle cx="347" cy="37" r="3.5" fill="#D97706"/>
    <text x="364" y="41" font-size="11" fill="#92400E">同比增速（右轴：%）</text>

    <!-- 坐标轴：左轴 0..200 (y=210..50, 0.8px/万辆), 右轴 -10%..40% (y=210..50, 3.2px/1%, 0%在y=178) -->
    <line x1="62" y1="210" x2="538" y2="210" stroke="#475569" stroke-width="1.5"/>
    <line x1="62" y1="50" x2="62" y2="210" stroke="#059669" stroke-width="1.4"/>
    <line x1="538" y1="50" x2="538" y2="210" stroke="#D97706" stroke-width="1.4"/>
    <line x1="62" y1="170" x2="538" y2="170" stroke="#E2E8F0" stroke-dasharray="3 3"/>
    <line x1="62" y1="130" x2="538" y2="130" stroke="#E2E8F0" stroke-dasharray="3 3"/>
    <line x1="62" y1="90" x2="538" y2="90" stroke="#E2E8F0" stroke-dasharray="3 3"/>
    <line x1="62" y1="50" x2="538" y2="50" stroke="#E2E8F0" stroke-dasharray="3 3"/>

    <!-- 左轴标签 -->
    <text x="56" y="214" text-anchor="end" font-size="10.5" fill="#047857">0</text>
    <text x="56" y="174" text-anchor="end" font-size="10.5" fill="#047857">50</text>
    <text x="56" y="134" text-anchor="end" font-size="10.5" fill="#047857">100</text>
    <text x="56" y="94" text-anchor="end" font-size="10.5" fill="#047857">150</text>
    <text x="56" y="54" text-anchor="end" font-size="10.5" fill="#047857">200</text>

    <!-- 右轴标签 (-10% at 210, 0% at 178, 10% at 146, 20% at 114, 30% at 82, 40% at 50) -->
    <text x="544" y="214" text-anchor="start" font-size="10.5" fill="#B45309">-10%</text>
    <text x="544" y="182" text-anchor="start" font-size="10.5" fill="#B45309">0%</text>
    <text x="544" y="150" text-anchor="start" font-size="10.5" fill="#B45309">10%</text>
    <text x="544" y="118" text-anchor="start" font-size="10.5" fill="#B45309">20%</text>
    <text x="544" y="86" text-anchor="start" font-size="10.5" fill="#B45309">30%</text>
    <text x="544" y="54" text-anchor="start" font-size="10.5" fill="#B45309">40%</text>

    <!-- 柱条 (6年 x centers: 102, 181, 260, 339, 418, 497)；深祖母绿底色确保白色数值高对比度 -->
    <!-- 2020: 80.0 (h=64, y=146) -->
    <rect x="85" y="146" width="34" height="64" rx="3" fill="#047857" fill-opacity="0.88"/>
    <text x="102" y="198" text-anchor="middle" font-size="10" font-weight="700" fill="#FFFFFF">80.0</text>
    <text x="102" y="228" text-anchor="middle" font-size="11" font-weight="600" fill="#1E293B">2020年</text>

    <!-- 2021: 100.0 (h=80, y=130) -->
    <rect x="164" y="130" width="34" height="80" rx="3" fill="#047857" fill-opacity="0.88"/>
    <text x="181" y="198" text-anchor="middle" font-size="10" font-weight="700" fill="#FFFFFF">100.0</text>
    <text x="181" y="228" text-anchor="middle" font-size="11" font-weight="600" fill="#1E293B">2021年</text>

    <!-- 2022: 120.0 (h=96, y=114) -->
    <rect x="243" y="114" width="34" height="96" rx="3" fill="#047857" fill-opacity="0.88"/>
    <text x="260" y="198" text-anchor="middle" font-size="10" font-weight="700" fill="#FFFFFF">120.0</text>
    <text x="260" y="228" text-anchor="middle" font-size="11" font-weight="600" fill="#1E293B">2022年</text>

    <!-- 2023: 150.0 (h=120, y=90) -->
    <rect x="322" y="90" width="34" height="120" rx="3" fill="#047857" fill-opacity="0.88"/>
    <text x="339" y="198" text-anchor="middle" font-size="10" font-weight="700" fill="#FFFFFF">150.0</text>
    <text x="339" y="228" text-anchor="middle" font-size="11" font-weight="600" fill="#1E293B">2023年</text>

    <!-- 2024: 144.0 (h=115.2, y=94.8) -->
    <rect x="401" y="94.8" width="34" height="115.2" rx="3" fill="#047857" fill-opacity="0.88"/>
    <text x="418" y="112" text-anchor="middle" font-size="10" font-weight="700" fill="#FFFFFF">144.0</text>
    <text x="418" y="228" text-anchor="middle" font-size="11" font-weight="600" fill="#1E293B">2024年</text>

    <!-- 2025: 158.4 (h=126.7, y=83.3) -->
    <rect x="480" y="83.3" width="34" height="126.7" rx="3" fill="#047857" fill-opacity="0.88"/>
    <text x="497" y="100" text-anchor="middle" font-size="10" font-weight="700" fill="#FFFFFF">158.4</text>
    <text x="497" y="228" text-anchor="middle" font-size="11" font-weight="600" fill="#1E293B">2025年</text>

    <!-- 折线：2020(+10%->146), 2021(+25%->98), 2022(+20%->114), 2023(+25%->98), 2024(-4%->190.8), 2025(+10%->146) -->
    <polyline points="102,146 181,98 260,114 339,98 418,190.8 497,146" fill="none" stroke="#D97706" stroke-width="2.4"/>
    <circle cx="102" cy="146" r="4" fill="#D97706" stroke="#FFFFFF" stroke-width="1.5"/>
    <rect x="78" y="124" width="48" height="15" rx="3" fill="#FFFBEB" stroke="#F59E0B" stroke-width="0.8"/>
    <text x="102" y="135" text-anchor="middle" font-size="10" font-weight="700" fill="#92400E">+10.0%</text>

    <circle cx="181" cy="98" r="4" fill="#D97706" stroke="#FFFFFF" stroke-width="1.5"/>
    <rect x="157" y="76" width="48" height="15" rx="3" fill="#FFFBEB" stroke="#F59E0B" stroke-width="0.8"/>
    <text x="181" y="87" text-anchor="middle" font-size="10" font-weight="700" fill="#92400E">+25.0%</text>

    <circle cx="260" cy="114" r="4" fill="#D97706" stroke="#FFFFFF" stroke-width="1.5"/>
    <rect x="236" y="92" width="48" height="15" rx="3" fill="#FFFBEB" stroke="#F59E0B" stroke-width="0.8"/>
    <text x="260" y="103" text-anchor="middle" font-size="10" font-weight="700" fill="#92400E">+20.0%</text>

    <circle cx="339" cy="98" r="4" fill="#D97706" stroke="#FFFFFF" stroke-width="1.5"/>
    <rect x="315" y="70" width="48" height="15" rx="3" fill="#FFFBEB" stroke="#F59E0B" stroke-width="0.8"/>
    <text x="339" y="81" text-anchor="middle" font-size="10" font-weight="700" fill="#92400E">+25.0%</text>

    <circle cx="418" cy="190.8" r="4" fill="#E11D48" stroke="#FFFFFF" stroke-width="1.5"/>
    <rect x="396" y="168" width="44" height="15" rx="3" fill="#FFF1F2" stroke="#FB7185" stroke-width="0.8"/>
    <text x="418" y="179" text-anchor="middle" font-size="10" font-weight="700" fill="#9F1239">-4.0%</text>

    <circle cx="497" cy="146" r="4" fill="#D97706" stroke="#FFFFFF" stroke-width="1.5"/>
    <rect x="473" y="124" width="48" height="15" rx="3" fill="#FFFBEB" stroke="#F59E0B" stroke-width="0.8"/>
    <text x="497" y="135" text-anchor="middle" font-size="10" font-weight="700" fill="#92400E">+10.0%</text>
  </g>`,
  "600px",
);

/** 12. 第8章成套实战四专用图：2020–2025 年某省跨境电商进出口额（左轴）与出口增速（右轴） */
const svgSet4CrossBorderChart = createSvgAsset(
  "svg-set4-cross-border-chart",
  "2020至2025年某省跨境电商出口额与进口额分组柱状图及出口同比增速双轴图",
  "图：2020–2025 年某省跨境电商出口额、进口额（左轴：亿元）与出口同比增速（右轴：%）",
  "0 0 620 275",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <text x="310" y="22" text-anchor="middle" font-size="13.5" font-weight="700" fill="#1F2937">2020–2025 年某省跨境电商进出口额（亿元）与出口同比增速（%）</text>
    <rect x="112" y="32" width="12" height="10" rx="2" fill="#1D4ED8"/>
    <text x="129" y="41" font-size="11" fill="#1E3A8A">出口额（左轴）</text>
    <rect x="235" y="32" width="12" height="10" rx="2" fill="#0D9488"/>
    <text x="252" y="41" font-size="11" fill="#115E59">进口额（左轴）</text>
    <line x1="365" y1="37" x2="387" y2="37" stroke="#D97706" stroke-width="2.2"/>
    <circle cx="376" cy="37" r="3.5" fill="#D97706"/>
    <text x="393" y="41" font-size="11" fill="#92400E">出口同比增速（右轴）</text>

    <!-- 坐标轴：左轴 0..1600 (y=230..70, 0.1px/亿元)；右轴 0%..40% (y=230..70, 4px/1%) -->
    <line x1="60" y1="230" x2="560" y2="230" stroke="#475569" stroke-width="1.5"/>
    <line x1="60" y1="70" x2="60" y2="230" stroke="#1D4ED8" stroke-width="1.4"/>
    <line x1="560" y1="70" x2="560" y2="230" stroke="#D97706" stroke-width="1.4"/>
    <line x1="60" y1="190" x2="560" y2="190" stroke="#E2E8F0" stroke-dasharray="3 3"/>
    <line x1="60" y1="150" x2="560" y2="150" stroke="#E2E8F0" stroke-dasharray="3 3"/>
    <line x1="60" y1="110" x2="560" y2="110" stroke="#E2E8F0" stroke-dasharray="3 3"/>
    <line x1="60" y1="70" x2="560" y2="70" stroke="#E2E8F0" stroke-dasharray="3 3"/>

    <!-- 左轴刻度 -->
    <text x="54" y="234" text-anchor="end" font-size="10.5" fill="#1E40AF">0</text>
    <text x="54" y="194" text-anchor="end" font-size="10.5" fill="#1E40AF">400</text>
    <text x="54" y="154" text-anchor="end" font-size="10.5" fill="#1E40AF">800</text>
    <text x="54" y="114" text-anchor="end" font-size="10.5" fill="#1E40AF">1200</text>
    <text x="54" y="74" text-anchor="end" font-size="10.5" fill="#1E40AF">1600</text>

    <!-- 右轴刻度 -->
    <text x="566" y="234" text-anchor="start" font-size="10.5" fill="#B45309">0%</text>
    <text x="566" y="194" text-anchor="start" font-size="10.5" fill="#B45309">10%</text>
    <text x="566" y="154" text-anchor="start" font-size="10.5" fill="#B45309">20%</text>
    <text x="566" y="114" text-anchor="start" font-size="10.5" fill="#B45309">30%</text>
    <text x="566" y="74" text-anchor="start" font-size="10.5" fill="#B45309">40%</text>

    <!-- 2020: 出口500(h=50,y=180), 进口300(h=30,y=200) -->
    <rect x="76" y="180" width="24" height="50" rx="2" fill="#1D4ED8"/>
    <text x="88" y="175" text-anchor="middle" font-size="9.5" font-weight="700" fill="#1E3A8A">500</text>
    <rect x="103" y="200" width="24" height="30" rx="2" fill="#0D9488"/>
    <text x="115" y="195" text-anchor="middle" font-size="9.5" font-weight="700" fill="#115E59">300</text>
    <text x="101" y="247" text-anchor="middle" font-size="11" font-weight="600" fill="#1E293B">2020年</text>

    <!-- 2021: 出口600(h=60,y=170), 进口330(h=33,y=197) -->
    <rect x="159" y="170" width="24" height="60" rx="2" fill="#1D4ED8"/>
    <text x="171" y="165" text-anchor="middle" font-size="9.5" font-weight="700" fill="#1E3A8A">600</text>
    <rect x="186" y="197" width="24" height="33" rx="2" fill="#0D9488"/>
    <text x="198" y="192" text-anchor="middle" font-size="9.5" font-weight="700" fill="#115E59">330</text>
    <text x="184" y="247" text-anchor="middle" font-size="11" font-weight="600" fill="#1E293B">2021年</text>

    <!-- 2022: 出口720(h=72,y=158), 进口360(h=36,y=194) -->
    <rect x="242" y="158" width="24" height="72" rx="2" fill="#1D4ED8"/>
    <text x="254" y="153" text-anchor="middle" font-size="9.5" font-weight="700" fill="#1E3A8A">720</text>
    <rect x="269" y="194" width="24" height="36" rx="2" fill="#0D9488"/>
    <text x="281" y="189" text-anchor="middle" font-size="9.5" font-weight="700" fill="#115E59">360</text>
    <text x="267" y="247" text-anchor="middle" font-size="11" font-weight="600" fill="#1E293B">2022年</text>

    <!-- 2023: 出口900(h=90,y=140), 进口400(h=40,y=190) -->
    <rect x="325" y="140" width="24" height="90" rx="2" fill="#1D4ED8"/>
    <text x="337" y="135" text-anchor="middle" font-size="9.5" font-weight="700" fill="#1E3A8A">900</text>
    <rect x="352" y="190" width="24" height="40" rx="2" fill="#0D9488"/>
    <text x="364" y="185" text-anchor="middle" font-size="9.5" font-weight="700" fill="#115E59">400</text>
    <text x="350" y="247" text-anchor="middle" font-size="11" font-weight="600" fill="#1E293B">2023年</text>

    <!-- 2024: 出口1080(h=108,y=122), 进口440(h=44,y=186) -->
    <rect x="408" y="122" width="24" height="108" rx="2" fill="#1D4ED8"/>
    <text x="420" y="117" text-anchor="middle" font-size="9.5" font-weight="700" fill="#1E3A8A">1080</text>
    <rect x="435" y="186" width="24" height="44" rx="2" fill="#0D9488"/>
    <text x="447" y="181" text-anchor="middle" font-size="9.5" font-weight="700" fill="#115E59">440</text>
    <text x="433" y="247" text-anchor="middle" font-size="11" font-weight="600" fill="#1E293B">2024年</text>

    <!-- 2025: 出口1296(h=129.6,y=100.4), 进口506(h=50.6,y=179.4) -->
    <rect x="491" y="100.4" width="24" height="129.6" rx="2" fill="#1D4ED8"/>
    <text x="503" y="95" text-anchor="middle" font-size="9.5" font-weight="700" fill="#1E3A8A">1296</text>
    <rect x="518" y="179.4" width="24" height="50.6" rx="2" fill="#0D9488"/>
    <text x="530" y="174" text-anchor="middle" font-size="9.5" font-weight="700" fill="#115E59">506</text>
    <text x="516" y="247" text-anchor="middle" font-size="11" font-weight="600" fill="#1E293B">2025年</text>

    <!-- 折线：出口同比增速 2021(20%->150), 2022(20%->150), 2023(25%->130), 2024(20%->150), 2025(20%->150) -->
    <!-- 注意折线落在柱体上方的清晰带：用胶囊标签显示右轴增速 -->
    <polyline points="184,150 267,150 350,130 433,150 516,150" fill="none" stroke="#D97706" stroke-width="2.2"/>
    <circle cx="184" cy="150" r="3.8" fill="#D97706" stroke="#FFFFFF" stroke-width="1.3"/>
    <rect x="163" y="131" width="42" height="14" rx="3" fill="#FFFBEB" stroke="#F59E0B" stroke-width="0.8"/>
    <text x="184" y="141" text-anchor="middle" font-size="9.5" font-weight="700" fill="#92400E">20.0%</text>

    <circle cx="267" cy="150" r="3.8" fill="#D97706" stroke="#FFFFFF" stroke-width="1.3"/>
    <rect x="246" y="131" width="42" height="14" rx="3" fill="#FFFBEB" stroke="#F59E0B" stroke-width="0.8"/>
    <text x="267" y="141" text-anchor="middle" font-size="9.5" font-weight="700" fill="#92400E">20.0%</text>

    <circle cx="350" cy="130" r="3.8" fill="#D97706" stroke="#FFFFFF" stroke-width="1.3"/>
    <rect x="329" y="109" width="42" height="14" rx="3" fill="#FFFBEB" stroke="#F59E0B" stroke-width="0.8"/>
    <text x="350" y="119" text-anchor="middle" font-size="9.5" font-weight="700" fill="#92400E">25.0%</text>

    <circle cx="433" cy="150" r="3.8" fill="#D97706" stroke="#FFFFFF" stroke-width="1.3"/>
    <rect x="412" y="131" width="42" height="14" rx="3" fill="#FFFBEB" stroke="#F59E0B" stroke-width="0.8"/>
    <text x="433" y="141" text-anchor="middle" font-size="9.5" font-weight="700" fill="#92400E">20.0%</text>

    <circle cx="516" cy="150" r="3.8" fill="#D97706" stroke="#FFFFFF" stroke-width="1.3"/>
    <rect x="495" y="131" width="42" height="14" rx="3" fill="#FFFBEB" stroke="#F59E0B" stroke-width="0.8"/>
    <text x="516" y="141" text-anchor="middle" font-size="9.5" font-weight="700" fill="#92400E">20.0%</text>

    <text x="310" y="266" text-anchor="middle" font-size="10" fill="#64748B">注：2020 年出口增速未在图中标出；进出口总额 = 出口额 + 进口额，贸易顺差 = 出口额 − 进口额。</text>
  </g>`,
  "620px",
);

/** 13. 第8章成套实战五专用图：2021–2025 年清洁能源发电量堆积柱状图与占总发电量比重折线 */
const svgSet5EnergyMixChart = createSvgAsset(
  "svg-set5-energy-mix-chart",
  "2021至2025年全国清洁能源发电量结构堆积柱状图与占全国总发电量比重双轴图",
  "图：2021–2025 年全国清洁能源发电量构成（左轴：千亿千瓦时）及占全国总发电量比重（右轴：%）",
  "0 0 620 285",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <text x="310" y="21" text-anchor="middle" font-size="13" font-weight="700" fill="#1F2937">2021–2025 年全国清洁能源发电量构成（千亿千瓦时）及占总发电量比重（%）</text>
    <!-- 图例 -->
    <rect x="76" y="31" width="11" height="10" rx="2" fill="#1D4ED8"/>
    <text x="91" y="40" font-size="10.5" fill="#1E3A8A">水电</text>
    <rect x="130" y="31" width="11" height="10" rx="2" fill="#059669"/>
    <text x="145" y="40" font-size="10.5" fill="#065F46">风电</text>
    <rect x="184" y="31" width="11" height="10" rx="2" fill="#D97706"/>
    <text x="199" y="40" font-size="10.5" fill="#92400E">光伏</text>
    <rect x="238" y="31" width="11" height="10" rx="2" fill="#7C3AED"/>
    <text x="253" y="40" font-size="10.5" fill="#5B21B6">核电</text>
    <line x1="304" y1="36" x2="326" y2="36" stroke="#E11D48" stroke-width="2.2"/>
    <circle cx="315" cy="36" r="3.5" fill="#E11D48"/>
    <text x="332" y="40" font-size="10.5" fill="#9F1239">占全国总发电量比重（右轴：%）</text>

    <!-- 左轴 0..50 (y=235..65, 3.4px/单位)；右轴 25%..45% (y=235..65, 8.5px/1%) -->
    <line x1="60" y1="235" x2="555" y2="235" stroke="#475569" stroke-width="1.5"/>
    <line x1="60" y1="65" x2="60" y2="235" stroke="#334155" stroke-width="1.3"/>
    <line x1="555" y1="65" x2="555" y2="235" stroke="#E11D48" stroke-width="1.3"/>
    <line x1="60" y1="201" x2="555" y2="201" stroke="#E2E8F0" stroke-dasharray="3 3"/>
    <line x1="60" y1="167" x2="555" y2="167" stroke="#E2E8F0" stroke-dasharray="3 3"/>
    <line x1="60" y1="133" x2="555" y2="133" stroke="#E2E8F0" stroke-dasharray="3 3"/>
    <line x1="60" y1="99" x2="555" y2="99" stroke="#E2E8F0" stroke-dasharray="3 3"/>
    <line x1="60" y1="65" x2="555" y2="65" stroke="#E2E8F0" stroke-dasharray="3 3"/>

    <text x="54" y="239" text-anchor="end" font-size="10" fill="#334155">0</text>
    <text x="54" y="205" text-anchor="end" font-size="10" fill="#334155">10</text>
    <text x="54" y="171" text-anchor="end" font-size="10" fill="#334155">20</text>
    <text x="54" y="137" text-anchor="end" font-size="10" fill="#334155">30</text>
    <text x="54" y="103" text-anchor="end" font-size="10" fill="#334155">40</text>
    <text x="54" y="69" text-anchor="end" font-size="10" fill="#334155">50</text>

    <text x="561" y="239" text-anchor="start" font-size="10" fill="#BE123C">25%</text>
    <text x="561" y="196" text-anchor="start" font-size="10" fill="#BE123C">30%</text>
    <text x="561" y="154" text-anchor="start" font-size="10" fill="#BE123C">35%</text>
    <text x="561" y="111" text-anchor="start" font-size="10" fill="#BE123C">40%</text>
    <text x="561" y="69" text-anchor="start" font-size="10" fill="#BE123C">45%</text>

    <!-- 2021 (x=92..136, cx=114): 水13.0(44.2), 风6.5(22.1), 光3.3(11.2), 核4.2(14.3) => 合计27.0(y=143.2) -->
    <rect x="92" y="190.8" width="44" height="44.2" fill="#1D4ED8"/>
    <text x="114" y="216" text-anchor="middle" font-size="9.5" font-weight="700" fill="#FFFFFF">13.0</text>
    <rect x="92" y="168.7" width="44" height="22.1" fill="#059669"/>
    <text x="114" y="183" text-anchor="middle" font-size="9.5" font-weight="700" fill="#FFFFFF">6.5</text>
    <rect x="92" y="157.5" width="44" height="11.2" fill="#D97706"/>
    <text x="114" y="166.5" text-anchor="middle" font-size="8.5" font-weight="700" fill="#FFFFFF">3.3</text>
    <rect x="92" y="143.2" width="44" height="14.3" fill="#7C3AED"/>
    <text x="114" y="153.5" text-anchor="middle" font-size="9" font-weight="700" fill="#FFFFFF">4.2</text>
    <text x="114" y="138" text-anchor="middle" font-size="9.5" font-weight="700" fill="#1E293B">合27.0</text>
    <text x="114" y="252" text-anchor="middle" font-size="11" font-weight="600" fill="#1E293B">2021年</text>

    <!-- 2022 (cx=211): 水13.5(45.9), 风7.6(25.8), 光4.3(14.6), 核4.2(14.3) => 合计29.6(y=134.4) -->
    <rect x="189" y="189.1" width="44" height="45.9" fill="#1D4ED8"/>
    <text x="211" y="215" text-anchor="middle" font-size="9.5" font-weight="700" fill="#FFFFFF">13.5</text>
    <rect x="189" y="163.3" width="44" height="25.8" fill="#059669"/>
    <text x="211" y="179" text-anchor="middle" font-size="9.5" font-weight="700" fill="#FFFFFF">7.6</text>
    <rect x="189" y="148.7" width="44" height="14.6" fill="#D97706"/>
    <text x="211" y="159" text-anchor="middle" font-size="9" font-weight="700" fill="#FFFFFF">4.3</text>
    <rect x="189" y="134.4" width="44" height="14.3" fill="#7C3AED"/>
    <text x="211" y="144.5" text-anchor="middle" font-size="9" font-weight="700" fill="#FFFFFF">4.2</text>
    <text x="211" y="129" text-anchor="middle" font-size="9.5" font-weight="700" fill="#1E293B">合29.6</text>
    <text x="211" y="252" text-anchor="middle" font-size="11" font-weight="600" fill="#1E293B">2022年</text>

    <!-- 2023 (cx=308): 水12.8(43.5), 风8.8(29.9), 光5.8(19.7), 核4.3(14.6) => 合计31.7(y=127.3) -->
    <rect x="286" y="191.5" width="44" height="43.5" fill="#1D4ED8"/>
    <text x="308" y="216" text-anchor="middle" font-size="9.5" font-weight="700" fill="#FFFFFF">12.8</text>
    <rect x="286" y="161.6" width="44" height="29.9" fill="#059669"/>
    <text x="308" y="179" text-anchor="middle" font-size="9.5" font-weight="700" fill="#FFFFFF">8.8</text>
    <rect x="286" y="141.9" width="44" height="19.7" fill="#D97706"/>
    <text x="308" y="155" text-anchor="middle" font-size="9.5" font-weight="700" fill="#FFFFFF">5.8</text>
    <rect x="286" y="127.3" width="44" height="14.6" fill="#7C3AED"/>
    <text x="308" y="137.5" text-anchor="middle" font-size="9" font-weight="700" fill="#FFFFFF">4.3</text>
    <text x="308" y="122" text-anchor="middle" font-size="9.5" font-weight="700" fill="#1E293B">合31.7</text>
    <text x="308" y="252" text-anchor="middle" font-size="11" font-weight="600" fill="#1E293B">2023年</text>

    <!-- 2024 (cx=405): 水13.5(45.9), 风9.6(32.6), 光8.4(28.6), 核4.5(15.3) => 合计36.0(y=112.6) -->
    <rect x="383" y="189.1" width="44" height="45.9" fill="#1D4ED8"/>
    <text x="405" y="215" text-anchor="middle" font-size="9.5" font-weight="700" fill="#FFFFFF">13.5</text>
    <rect x="383" y="156.5" width="44" height="32.6" fill="#059669"/>
    <text x="405" y="176" text-anchor="middle" font-size="9.5" font-weight="700" fill="#FFFFFF">9.6</text>
    <rect x="383" y="127.9" width="44" height="28.6" fill="#D97706"/>
    <text x="405" y="145" text-anchor="middle" font-size="9.5" font-weight="700" fill="#FFFFFF">8.4</text>
    <rect x="383" y="112.6" width="44" height="15.3" fill="#7C3AED"/>
    <text x="405" y="123" text-anchor="middle" font-size="9" font-weight="700" fill="#FFFFFF">4.5</text>
    <text x="405" y="107" text-anchor="middle" font-size="9.5" font-weight="700" fill="#1E293B">合36.0</text>
    <text x="405" y="252" text-anchor="middle" font-size="11" font-weight="600" fill="#1E293B">2024年</text>

    <!-- 2025 (cx=502): 水14.4(49.0), 风12.0(40.8), 光12.0(40.8), 核4.8(16.3) => 合计43.2(y=88.1) -->
    <rect x="480" y="186.0" width="44" height="49.0" fill="#1D4ED8"/>
    <text x="502" y="213" text-anchor="middle" font-size="9.5" font-weight="700" fill="#FFFFFF">14.4</text>
    <rect x="480" y="145.2" width="44" height="40.8" fill="#059669"/>
    <text x="502" y="169" text-anchor="middle" font-size="9.5" font-weight="700" fill="#FFFFFF">12.0</text>
    <rect x="480" y="104.4" width="44" height="40.8" fill="#D97706"/>
    <text x="502" y="128" text-anchor="middle" font-size="9.5" font-weight="700" fill="#FFFFFF">12.0</text>
    <rect x="480" y="88.1" width="44" height="16.3" fill="#7C3AED"/>
    <text x="502" y="99" text-anchor="middle" font-size="9" font-weight="700" fill="#FFFFFF">4.8</text>
    <text x="502" y="83" text-anchor="middle" font-size="9.5" font-weight="700" fill="#1E293B">合43.2</text>
    <text x="502" y="252" text-anchor="middle" font-size="11" font-weight="600" fill="#1E293B">2025年</text>

    <!-- 比重折线（右轴25..45%）：2021(32.0%->175.5), 2022(33.6%->161.9), 2023(34.0%->158.5), 2024(36.0%->141.5), 2025(40.0%->107.5) -->
    <polyline points="114,175.5 211,161.9 308,158.5 405,141.5 502,107.5" fill="none" stroke="#E11D48" stroke-width="2.2"/>
    <circle cx="114" cy="175.5" r="3.8" fill="#E11D48" stroke="#FFFFFF" stroke-width="1.3"/>
    <rect x="93" y="114" width="42" height="14" rx="3" fill="#FFF1F2" stroke="#FB7185" stroke-width="0.8"/>
    <text x="114" y="124" text-anchor="middle" font-size="9.5" font-weight="700" fill="#9F1239">32.0%</text>

    <circle cx="211" cy="161.9" r="3.8" fill="#E11D48" stroke="#FFFFFF" stroke-width="1.3"/>
    <rect x="190" y="106" width="42" height="14" rx="3" fill="#FFF1F2" stroke="#FB7185" stroke-width="0.8"/>
    <text x="211" y="116" text-anchor="middle" font-size="9.5" font-weight="700" fill="#9F1239">33.6%</text>

    <circle cx="308" cy="158.5" r="3.8" fill="#E11D48" stroke="#FFFFFF" stroke-width="1.3"/>
    <rect x="287" y="99" width="42" height="14" rx="3" fill="#FFF1F2" stroke="#FB7185" stroke-width="0.8"/>
    <text x="308" y="109" text-anchor="middle" font-size="9.5" font-weight="700" fill="#9F1239">34.0%</text>

    <circle cx="405" cy="141.5" r="3.8" fill="#E11D48" stroke="#FFFFFF" stroke-width="1.3"/>
    <rect x="384" y="84" width="42" height="14" rx="3" fill="#FFF1F2" stroke="#FB7185" stroke-width="0.8"/>
    <text x="405" y="94" text-anchor="middle" font-size="9.5" font-weight="700" fill="#9F1239">36.0%</text>

    <circle cx="502" cy="107.5" r="3.8" fill="#E11D48" stroke="#FFFFFF" stroke-width="1.3"/>
    <rect x="481" y="60" width="42" height="14" rx="3" fill="#FFF1F2" stroke="#FB7185" stroke-width="0.8"/>
    <text x="502" y="70" text-anchor="middle" font-size="9.5" font-weight="700" fill="#9F1239">40.0%</text>

    <text x="310" y="274" text-anchor="middle" font-size="10" fill="#64748B">注：各段柱内数值为该类电源净发电量，柱顶「合」为四类清洁能源之和；红底标签为清洁能源占全国总发电量比重。</text>
  </g>`,
  "620px",
);

/** 14. 6.3 读图排雷专用图3：堆积柱状图（净段高 vs 柱顶累计高防坑） */
const svgChartStackedTrap = createSvgAsset(
  "svg-chart-stacked-trap",
  "2022至2025年某市快递业务量堆积柱状图：同城、异地与国际及港澳台",
  "读图排雷图3：堆积柱状图（每段高度仅代表自身净量，严禁把柱顶累计刻度当最上层数值）",
  "0 0 600 250",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <text x="300" y="22" text-anchor="middle" font-size="13.5" font-weight="700" fill="#1F2937">2022–2025 年某市快递业务量构成（亿件）</text>
    <rect x="148" y="32" width="12" height="10" rx="2" fill="#0284C7"/>
    <text x="164" y="41" font-size="11" fill="#0369A1">异地</text>
    <rect x="216" y="32" width="12" height="10" rx="2" fill="#059669"/>
    <text x="232" y="41" font-size="11" fill="#065F46">同城</text>
    <rect x="284" y="32" width="12" height="10" rx="2" fill="#D97706"/>
    <text x="300" y="41" font-size="11" fill="#92400E">国际及港澳台</text>

    <!-- 纵轴 0..25 (y=210..60, 6px/亿件) -->
    <line x1="65" y1="210" x2="545" y2="210" stroke="#475569" stroke-width="1.5"/>
    <line x1="65" y1="60" x2="65" y2="210" stroke="#475569" stroke-width="1.4"/>
    <line x1="65" y1="180" x2="545" y2="180" stroke="#E2E8F0" stroke-dasharray="3 3"/>
    <line x1="65" y1="150" x2="545" y2="150" stroke="#E2E8F0" stroke-dasharray="3 3"/>
    <line x1="65" y1="120" x2="545" y2="120" stroke="#E2E8F0" stroke-dasharray="3 3"/>
    <line x1="65" y1="90" x2="545" y2="90" stroke="#E2E8F0" stroke-dasharray="3 3"/>
    <line x1="65" y1="60" x2="545" y2="60" stroke="#E2E8F0" stroke-dasharray="3 3"/>

    <text x="58" y="214" text-anchor="end" font-size="10.5" fill="#475569">0</text>
    <text x="58" y="184" text-anchor="end" font-size="10.5" fill="#475569">5</text>
    <text x="58" y="154" text-anchor="end" font-size="10.5" fill="#475569">10</text>
    <text x="58" y="124" text-anchor="end" font-size="10.5" fill="#475569">15</text>
    <text x="58" y="94" text-anchor="end" font-size="10.5" fill="#475569">20</text>
    <text x="58" y="64" text-anchor="end" font-size="10.5" fill="#475569">25</text>

    <!-- 2022: 异地10.0(60), 同城3.0(18), 国际2.0(12) => 总15.0 (y=120) -->
    <rect x="108" y="150" width="56" height="60" fill="#0284C7"/>
    <text x="136" y="184" text-anchor="middle" font-size="10.5" font-weight="700" fill="#FFFFFF">10.0</text>
    <rect x="108" y="132" width="56" height="18" fill="#059669"/>
    <text x="136" y="145" text-anchor="middle" font-size="10" font-weight="700" fill="#FFFFFF">3.0</text>
    <rect x="108" y="120" width="56" height="12" fill="#D97706"/>
    <text x="136" y="114" text-anchor="middle" font-size="10" font-weight="700" fill="#92400E">2.0</text>
    <text x="136" y="229" text-anchor="middle" font-size="11.5" font-weight="600" fill="#1E293B">2022年</text>

    <!-- 2023: 异地12.0(72), 同城3.6(21.6), 国际2.4(14.4) => 总18.0 (y=102) -->
    <rect x="220" y="138" width="56" height="72" fill="#0284C7"/>
    <text x="248" y="178" text-anchor="middle" font-size="10.5" font-weight="700" fill="#FFFFFF">12.0</text>
    <rect x="220" y="116.4" width="56" height="21.6" fill="#059669"/>
    <text x="248" y="131" text-anchor="middle" font-size="10" font-weight="700" fill="#FFFFFF">3.6</text>
    <rect x="220" y="102" width="56" height="14.4" fill="#D97706"/>
    <text x="248" y="96" text-anchor="middle" font-size="10" font-weight="700" fill="#92400E">2.4</text>
    <text x="248" y="229" text-anchor="middle" font-size="11.5" font-weight="600" fill="#1E293B">2023年</text>

    <!-- 2024: 异地14.5(87), 同城3.5(21), 国际2.0(12) => 总20.0 (y=90) -->
    <rect x="332" y="123" width="56" height="87" fill="#0284C7"/>
    <text x="360" y="170" text-anchor="middle" font-size="10.5" font-weight="700" fill="#FFFFFF">14.5</text>
    <rect x="332" y="102" width="56" height="21" fill="#059669"/>
    <text x="360" y="116" text-anchor="middle" font-size="10" font-weight="700" fill="#FFFFFF">3.5</text>
    <rect x="332" y="90" width="56" height="12" fill="#D97706"/>
    <text x="360" y="84" text-anchor="middle" font-size="10" font-weight="700" fill="#92400E">2.0</text>
    <text x="360" y="229" text-anchor="middle" font-size="11.5" font-weight="600" fill="#1E293B">2024年</text>

    <!-- 2025: 异地18.0(108), 同城4.2(25.2), 国际1.8(10.8) => 总24.0 (y=66) -->
    <rect x="444" y="102" width="56" height="108" fill="#0284C7"/>
    <text x="472" y="160" text-anchor="middle" font-size="10.5" font-weight="700" fill="#FFFFFF">18.0</text>
    <rect x="444" y="76.8" width="56" height="25.2" fill="#059669"/>
    <text x="472" y="93" text-anchor="middle" font-size="10" font-weight="700" fill="#FFFFFF">4.2</text>
    <rect x="444" y="66" width="56" height="10.8" fill="#D97706"/>
    <text x="472" y="60" text-anchor="middle" font-size="10" font-weight="700" fill="#92400E">1.8</text>
    <text x="472" y="229" text-anchor="middle" font-size="11.5" font-weight="600" fill="#1E293B">2025年</text>
  </g>`,
  "600px",
);

/** 15. 6.3 读图排雷专用图4：含 0% 基准线的负值折线图（降幅收窄 vs 同比上升防坑） */
const svgChartNegLineTrap = createSvgAsset(
  "svg-chart-neg-line-trap",
  "2025年1至6月某省商品房销售额当月同比增速折线图（含0%水平基准线）",
  "读图排雷图4：含负值的增速折线图（折线在 0% 线下方上翘 = 降幅收窄，但当月销售额依然低于上年同期！）",
  "0 0 600 245",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <text x="300" y="22" text-anchor="middle" font-size="13.5" font-weight="700" fill="#1F2937">2025 年 1–6 月某省商品房销售额当月同比增速（%）</text>
    <!-- 纵轴 -15%..+10% (y=205..55, 6px/1%, 0% 在 y=115) -->
    <line x1="66" y1="55" x2="66" y2="205" stroke="#475569" stroke-width="1.4"/>
    <line x1="66" y1="205" x2="545" y2="205" stroke="#CBD5E1" stroke-dasharray="3 3"/>
    <line x1="66" y1="175" x2="545" y2="175" stroke="#CBD5E1" stroke-dasharray="3 3"/>
    <line x1="66" y1="145" x2="545" y2="145" stroke="#CBD5E1" stroke-dasharray="3 3"/>
    <line x1="66" y1="115" x2="545" y2="115" stroke="#E11D48" stroke-width="1.8" stroke-dasharray="5 3"/>
    <line x1="66" y1="85" x2="545" y2="85" stroke="#CBD5E1" stroke-dasharray="3 3"/>
    <line x1="66" y1="55" x2="545" y2="55" stroke="#CBD5E1" stroke-dasharray="3 3"/>

    <text x="60" y="209" text-anchor="end" font-size="10.5" fill="#475569">-15%</text>
    <text x="60" y="179" text-anchor="end" font-size="10.5" fill="#475569">-10%</text>
    <text x="60" y="149" text-anchor="end" font-size="10.5" fill="#475569">-5%</text>
    <text x="60" y="119" text-anchor="end" font-size="11" font-weight="700" fill="#BE123C">0%</text>
    <text x="60" y="89" text-anchor="end" font-size="10.5" fill="#475569">+5%</text>
    <text x="60" y="59" text-anchor="end" font-size="10.5" fill="#475569">+10%</text>

    <text x="540" y="110" text-anchor="end" font-size="10" font-weight="700" fill="#BE123C">0% 同比持平线</text>

    <!-- 折线点：1月(-12.4->189.4), 2月(-9.8->173.8), 3月(-6.2->152.2), 4月(-3.5->136.0), 5月(+1.8->104.2), 6月(+4.6->87.4) -->
    <polyline points="110,189.4 190,173.8 270,152.2 350,136.0 430,104.2 510,87.4" fill="none" stroke="#1D4ED8" stroke-width="2.5"/>

    <circle cx="110" cy="189.4" r="4.5" fill="#E11D48" stroke="#FFFFFF" stroke-width="1.5"/>
    <text x="110" y="180" text-anchor="middle" font-size="10.5" font-weight="700" fill="#9F1239">-12.4%</text>
    <text x="110" y="225" text-anchor="middle" font-size="11" font-weight="600" fill="#1E293B">1月</text>

    <circle cx="190" cy="173.8" r="4.5" fill="#E11D48" stroke="#FFFFFF" stroke-width="1.5"/>
    <text x="190" y="164" text-anchor="middle" font-size="10.5" font-weight="700" fill="#9F1239">-9.8%</text>
    <text x="190" y="225" text-anchor="middle" font-size="11" font-weight="600" fill="#1E293B">2月</text>

    <circle cx="270" cy="152.2" r="4.5" fill="#E11D48" stroke="#FFFFFF" stroke-width="1.5"/>
    <text x="270" y="143" text-anchor="middle" font-size="10.5" font-weight="700" fill="#9F1239">-6.2%</text>
    <text x="270" y="225" text-anchor="middle" font-size="11" font-weight="600" fill="#1E293B">3月</text>

    <circle cx="350" cy="136.0" r="4.5" fill="#E11D48" stroke="#FFFFFF" stroke-width="1.5"/>
    <text x="350" y="128" text-anchor="middle" font-size="10.5" font-weight="700" fill="#9F1239">-3.5%</text>
    <text x="350" y="225" text-anchor="middle" font-size="11" font-weight="600" fill="#1E293B">4月</text>

    <circle cx="430" cy="104.2" r="4.5" fill="#059669" stroke="#FFFFFF" stroke-width="1.5"/>
    <text x="430" y="95" text-anchor="middle" font-size="10.5" font-weight="700" fill="#065F46">+1.8%</text>
    <text x="430" y="225" text-anchor="middle" font-size="11" font-weight="600" fill="#1E293B">5月</text>

    <circle cx="510" cy="87.4" r="4.5" fill="#059669" stroke="#FFFFFF" stroke-width="1.5"/>
    <text x="510" y="78" text-anchor="middle" font-size="10.5" font-weight="700" fill="#065F46">+4.6%</text>
    <text x="510" y="225" text-anchor="middle" font-size="11" font-weight="600" fill="#1E293B">6月</text>
  </g>`,
  "600px",
);

/** 16. 6.3 读图排雷专用图5：饼状图 12 点顺时针起读 + 基准线示意图 */
const svgChartPieClockwiseTrap = createSvgAsset(
  "svg-chart-pie-clockwise-trap",
  "2025年某科技集团五大业务营收结构饼状图（12点顺时针起读：甲38%、乙27%、丙18%、丁11%、戊6%）",
  "读图排雷图5：饼状图默认从 12 点钟方向顺时针对应图例（先盯 1/4=25%、1/2=50% 基准线，再核相邻扇区倍数）",
  "0 0 600 245",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <text x="300" y="22" text-anchor="middle" font-size="13.5" font-weight="700" fill="#1F2937">2025 年某科技集团五大业务营收结构（总营收 500 亿元）</text>
    <!-- 圆心 (195, 134), 半径 R = 78 -->
    <!-- 甲 38% (0°..136.8°): 起点(195,56), 终点(195+78*sin136.8, 134-78*cos136.8)=(248.4, 190.9) -->
    <path d="M195,134 L195,56 A78,78 0 0,1 248.4,190.9 Z" fill="#1D4ED8" stroke="#FFFFFF" stroke-width="1.5"/>
    <!-- 乙 27% (136.8°..234°): 终点(195+78*sin234, 134-78*cos234)=(131.9, 179.8) -->
    <path d="M195,134 L248.4,190.9 A78,78 0 0,1 131.9,179.8 Z" fill="#059669" stroke="#FFFFFF" stroke-width="1.5"/>
    <!-- 丙 18% (234°..298.8°): 终点(195+78*sin298.8, 134-78*cos298.8)=(126.6, 96.4) -->
    <path d="M195,134 L131.9,179.8 A78,78 0 0,1 126.6,96.4 Z" fill="#D97706" stroke="#FFFFFF" stroke-width="1.5"/>
    <!-- 丁 11% (298.8°..338.4°): 终点(195+78*sin338.4, 134-78*cos338.4)=(166.3, 61.5) -->
    <path d="M195,134 L126.6,96.4 A78,78 0 0,1 166.3,61.5 Z" fill="#7C3AED" stroke="#FFFFFF" stroke-width="1.5"/>
    <!-- 戊 6% (338.4°..360°): 终点(195,56) -->
    <path d="M195,134 L166.3,61.5 A78,78 0 0,1 195,56 Z" fill="#E11D48" stroke="#FFFFFF" stroke-width="1.5"/>

    <!-- 12 点起读线 + 顺时针标记 -->
    <line x1="195" y1="42" x2="195" y2="56" stroke="#1E293B" stroke-width="1.8"/>
    <text x="195" y="38" text-anchor="middle" font-size="10" font-weight="700" fill="#1E293B">12点起读 ↻</text>

    <!-- 扇区内标签 -->
    <text x="236" y="118" text-anchor="middle" font-size="11.5" font-weight="700" fill="#FFFFFF">甲 38%</text>
    <text x="192" y="182" text-anchor="middle" font-size="11.5" font-weight="700" fill="#FFFFFF">乙 27%</text>
    <text x="148" y="138" text-anchor="middle" font-size="11" font-weight="700" fill="#FFFFFF">丙 18%</text>
    <text x="160" y="92" text-anchor="middle" font-size="10" font-weight="700" fill="#FFFFFF">丁 11%</text>
    <text x="183" y="75" text-anchor="middle" font-size="9.5" font-weight="700" fill="#FFFFFF">戊6%</text>

    <!-- 右侧图例与核查提示 -->
    <rect x="330" y="58" width="236" height="156" rx="8" fill="#FFFFFF" stroke="#CBD5E1"/>
    <text x="348" y="80" font-size="11.5" font-weight="700" fill="#1E293B">图例顺序（12 点顺时针）</text>
    <rect x="348" y="92" width="12" height="10" rx="2" fill="#1D4ED8"/>
    <text x="366" y="101" font-size="11" fill="#334155">甲：云基础设施（38% → 190 亿元）</text>
    <rect x="348" y="113" width="12" height="10" rx="2" fill="#059669"/>
    <text x="366" y="122" font-size="11" fill="#334155">乙：智能终端（27% → 135 亿元）</text>
    <rect x="348" y="134" width="12" height="10" rx="2" fill="#D97706"/>
    <text x="366" y="143" font-size="11" fill="#334155">丙：企业软件（18% → 90 亿元）</text>
    <rect x="348" y="155" width="12" height="10" rx="2" fill="#7C3AED"/>
    <text x="366" y="164" font-size="11" fill="#334155">丁：芯片模组（11% → 55 亿元）</text>
    <rect x="348" y="176" width="12" height="10" rx="2" fill="#E11D48"/>
    <text x="366" y="185" font-size="11" fill="#334155">戊：其他业务（6% → 30 亿元）</text>
    <text x="348" y="205" font-size="10" font-weight="600" fill="#B45309">快判：甲+乙 = 65%（刚过半圆+1/4）</text>
  </g>`,
  "600px",
);

/** 17. 6.3 读图排雷专用图6：累计柱 + 累计增速折线（累计反推单月 & 盐水三排序防坑） */
const svgChartCumVsMonthlyTrap = createSvgAsset(
  "svg-chart-cum-vs-monthly-trap",
  "2025年1至5月某省软件业务累计收入与累计同比增速双轴图",
  "读图排雷图6：累计柱与累计增速（单月量 = 本期累计 − 上期累计；累计增速上升 ⇒ 当月增速 > 累计增速）",
  "0 0 600 255",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <text x="300" y="22" text-anchor="middle" font-size="13.5" font-weight="700" fill="#1F2937">2025 年 1–5 月某省软件业务累计收入（亿元）与累计增速（%）</text>
    <rect x="148" y="32" width="12" height="10" rx="2" fill="#4F46E5"/>
    <text x="164" y="41" font-size="11" fill="#312E81">累计收入（左轴：亿元）</text>
    <line x1="330" y1="37" x2="352" y2="37" stroke="#E11D48" stroke-width="2.2"/>
    <circle cx="341" cy="37" r="3.5" fill="#E11D48"/>
    <text x="358" y="41" font-size="11" fill="#9F1239">累计同比增速（右轴：%）</text>

    <!-- 左轴 0..2500 (y=215..65, 0.06px/亿元)；右轴 5%..20% (y=215..65, 10px/1%) -->
    <line x1="62" y1="215" x2="538" y2="215" stroke="#475569" stroke-width="1.5"/>
    <line x1="62" y1="65" x2="62" y2="215" stroke="#4F46E5" stroke-width="1.4"/>
    <line x1="538" y1="65" x2="538" y2="215" stroke="#E11D48" stroke-width="1.4"/>
    <line x1="62" y1="185" x2="538" y2="185" stroke="#E2E8F0" stroke-dasharray="3 3"/>
    <line x1="62" y1="155" x2="538" y2="155" stroke="#E2E8F0" stroke-dasharray="3 3"/>
    <line x1="62" y1="125" x2="538" y2="125" stroke="#E2E8F0" stroke-dasharray="3 3"/>
    <line x1="62" y1="95" x2="538" y2="95" stroke="#E2E8F0" stroke-dasharray="3 3"/>
    <line x1="62" y1="65" x2="538" y2="65" stroke="#E2E8F0" stroke-dasharray="3 3"/>

    <text x="56" y="219" text-anchor="end" font-size="10.5" fill="#3730A3">0</text>
    <text x="56" y="189" text-anchor="end" font-size="10.5" fill="#3730A3">500</text>
    <text x="56" y="159" text-anchor="end" font-size="10.5" fill="#3730A3">1000</text>
    <text x="56" y="129" text-anchor="end" font-size="10.5" fill="#3730A3">1500</text>
    <text x="56" y="99" text-anchor="end" font-size="10.5" fill="#3730A3">2000</text>
    <text x="56" y="69" text-anchor="end" font-size="10.5" fill="#3730A3">2500</text>

    <text x="544" y="219" text-anchor="start" font-size="10.5" fill="#BE123C">5%</text>
    <text x="544" y="169" text-anchor="start" font-size="10.5" fill="#BE123C">10%</text>
    <text x="544" y="119" text-anchor="start" font-size="10.5" fill="#BE123C">15%</text>
    <text x="544" y="69" text-anchor="start" font-size="10.5" fill="#BE123C">20%</text>

    <!-- 4根累计柱: 1-2月(740), 1-3月(1180), 1-4月(1590), 1-5月(2100) -->
    <!-- 1-2月: h=44.4, y=170.6 -->
    <rect x="104" y="170.6" width="52" height="44.4" rx="3" fill="#4F46E5"/>
    <text x="130" y="198" text-anchor="middle" font-size="10.5" font-weight="700" fill="#FFFFFF">740</text>
    <text x="130" y="233" text-anchor="middle" font-size="11" font-weight="600" fill="#1E293B">1–2月</text>

    <!-- 1-3月: h=70.8, y=144.2 (3月单月=440) -->
    <rect x="214" y="144.2" width="52" height="70.8" rx="3" fill="#4F46E5"/>
    <text x="240" y="198" text-anchor="middle" font-size="10.5" font-weight="700" fill="#FFFFFF">1180</text>
    <text x="240" y="233" text-anchor="middle" font-size="11" font-weight="600" fill="#1E293B">1–3月</text>

    <!-- 1-4月: h=95.4, y=119.6 (4月单月=410) -->
    <rect x="324" y="119.6" width="52" height="95.4" rx="3" fill="#4F46E5"/>
    <text x="350" y="198" text-anchor="middle" font-size="10.5" font-weight="700" fill="#FFFFFF">1590</text>
    <text x="350" y="233" text-anchor="middle" font-size="11" font-weight="600" fill="#1E293B">1–4月</text>

    <!-- 1-5月: h=126.0, y=89.0 (5月单月=510) -->
    <rect x="434" y="89.0" width="52" height="126.0" rx="3" fill="#4F46E5"/>
    <text x="460" y="198" text-anchor="middle" font-size="10.5" font-weight="700" fill="#FFFFFF">2100</text>
    <text x="460" y="233" text-anchor="middle" font-size="11" font-weight="600" fill="#1E293B">1–5月</text>

    <!-- 累计增速折线: 1-2月(11.2%->153), 1-3月(12.6%->139), 1-4月(11.8%->147), 1-5月(13.5%->130) -->
    <polyline points="130,153 240,139 350,147 460,130" fill="none" stroke="#E11D48" stroke-width="2.4"/>
    <circle cx="130" cy="153" r="4" fill="#E11D48" stroke="#FFFFFF" stroke-width="1.5"/>
    <rect x="108" y="132" width="44" height="15" rx="3" fill="#FFF1F2" stroke="#FB7185" stroke-width="0.8"/>
    <text x="130" y="143" text-anchor="middle" font-size="10" font-weight="700" fill="#9F1239">11.2%</text>

    <circle cx="240" cy="139" r="4" fill="#E11D48" stroke="#FFFFFF" stroke-width="1.5"/>
    <rect x="218" y="116" width="44" height="15" rx="3" fill="#FFF1F2" stroke="#FB7185" stroke-width="0.8"/>
    <text x="240" y="127" text-anchor="middle" font-size="10" font-weight="700" fill="#9F1239">12.6%</text>

    <circle cx="350" cy="147" r="4" fill="#E11D48" stroke="#FFFFFF" stroke-width="1.5"/>
    <rect x="328" y="125" width="44" height="15" rx="3" fill="#FFF1F2" stroke="#FB7185" stroke-width="0.8"/>
    <text x="350" y="136" text-anchor="middle" font-size="10" font-weight="700" fill="#9F1239">11.8%</text>

    <circle cx="460" cy="130" r="4" fill="#E11D48" stroke="#FFFFFF" stroke-width="1.5"/>
    <rect x="438" y="108" width="44" height="15" rx="3" fill="#FFF1F2" stroke="#FB7185" stroke-width="0.8"/>
    <text x="460" y="119" text-anchor="middle" font-size="10" font-weight="700" fill="#9F1239">13.5%</text>
  </g>`,
  "600px",
);

export const ZLX_SVG = {
  abrx: svgAbrx.media,
  assumeAssign: svgAssumeAssign.media,
  shares415: svg415.media,
  saltwater: svgSaltwater.media,
  compareTrend: svgCompareTrend.media,
  chase: svgChase.media,
  rulerCagr: svgRulerCagr.media,
  leveling: svgLeveling.media,
  dualAxisTrap: svgDualAxisTrap.media,
  truncatedBarTrap: svgTruncatedBarTrap.media,
  set2NewEnergyChart: svgSet2NewEnergyChart.media,
  set4CrossBorderChart: svgSet4CrossBorderChart.media,
  set5EnergyMixChart: svgSet5EnergyMixChart.media,
  chartStackedTrap: svgChartStackedTrap.media,
  chartNegLineTrap: svgChartNegLineTrap.media,
  chartPieClockwiseTrap: svgChartPieClockwiseTrap.media,
  chartCumVsMonthlyTrap: svgChartCumVsMonthlyTrap.media,
} as const;

export const ZLX_SVG_ASSETS: readonly ZlxSvgAsset[] = [
  svgAbrx.asset,
  svgAssumeAssign.asset,
  svg415.asset,
  svgSaltwater.asset,
  svgCompareTrend.asset,
  svgChase.asset,
  svgRulerCagr.asset,
  svgLeveling.asset,
  svgDualAxisTrap.asset,
  svgTruncatedBarTrap.asset,
  svgSet2NewEnergyChart.asset,
  svgSet4CrossBorderChart.asset,
  svgSet5EnergyMixChart.asset,
  svgChartStackedTrap.asset,
  svgChartNegLineTrap.asset,
  svgChartPieClockwiseTrap.asset,
  svgChartCumVsMonthlyTrap.asset,
];
