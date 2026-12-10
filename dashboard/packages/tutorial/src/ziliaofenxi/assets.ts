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

export const ZLX_SVG = {
  abrx: svgAbrx.media,
  assumeAssign: svgAssumeAssign.media,
  shares415: svg415.media,
  saltwater: svgSaltwater.media,
  compareTrend: svgCompareTrend.media,
  chase: svgChase.media,
  rulerCagr: svgRulerCagr.media,
  leveling: svgLeveling.media,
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
];
