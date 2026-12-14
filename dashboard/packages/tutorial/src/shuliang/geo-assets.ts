import { createSvgAsset, type ShuliangSvgAsset } from "./helpers.ts";

// ===========================================================================
// 第 6 篇几何真题专属矢量配图（100% 忠实还原原题几何结构，无水印、自适应主题）
// ===========================================================================

/** 1. 26 联考：正方形内 4 切圆（灰=左上圆+中心曲边菱形，黑=右上圆） */
const geoFourCircles = createSvgAsset(
  "sl-geo-four-circles",
  "正方形试验田内四个彼此相切的等大圆形，灰色为左上圆与中央空隙，黑色为右上圆",
  "割补提示：4 个圆心连线构成边长 2r 的正方形，中央曲边空隙恰好等于 4r² − πr²",
  "0 0 260 220",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <rect x="46" y="20" width="168" height="168" fill="#FFFFFF" stroke="#334155" stroke-width="1.8"/>
    <!-- 中央曲边空隙灰底（先画圆心正方形灰底，再覆盖四圆） -->
    <rect x="88" y="62" width="84" height="84" fill="#94A3B8" fill-opacity="0.72"/>
    <circle cx="88" cy="62" r="42" fill="#94A3B8" stroke="#334155" stroke-width="1.5"/>
    <circle cx="172" cy="62" r="42" fill="#1E293B" stroke="#334155" stroke-width="1.5"/>
    <circle cx="88" cy="146" r="42" fill="#FFFFFF" stroke="#334155" stroke-width="1.5"/>
    <circle cx="172" cy="146" r="42" fill="#FFFFFF" stroke="#334155" stroke-width="1.5"/>
    <text x="88" y="66" text-anchor="middle" font-size="11" font-weight="700" fill="#FFFFFF">小麦(灰)</text>
    <text x="172" y="66" text-anchor="middle" font-size="11" font-weight="700" fill="#FFFFFF">玉米(黑)</text>
    <text x="130" y="206" text-anchor="middle" font-size="11" fill="#475569">灰区 = 左上圆 + 中央空隙；黑区 = 右上圆</text>
  </g>`,
  "280px",
);

/** 2. 26 浙江：两个半圆 + 矩形操场 */
const geoTrackField = createSvgAsset(
  "sl-geo-track-field",
  "由左右两个半圆与中间矩形 ABCD 组成的操场示意图",
  "左右两个半圆拼成 1 个整圆（半径 r = AD/2），外轮廓 = 2AB + 2πr",
  "0 0 340 160",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <path d="M 100 32 L 240 32 A 48 48 0 0 1 240 128 L 100 128 A 48 48 0 0 1 100 32 Z" fill="#ECFDF5" stroke="#059669" stroke-width="2"/>
    <line x1="100" y1="32" x2="100" y2="128" stroke="#334155" stroke-width="1.4" stroke-dasharray="4 3"/>
    <line x1="240" y1="32" x2="240" y2="128" stroke="#334155" stroke-width="1.4" stroke-dasharray="4 3"/>
    <circle cx="100" cy="80" r="3" fill="#334155"/>
    <circle cx="240" cy="80" r="3" fill="#334155"/>
    <text x="96" y="24" font-size="12" font-weight="700" fill="#1F2937">A</text>
    <text x="238" y="24" font-size="12" font-weight="700" fill="#1F2937">B</text>
    <text x="238" y="144" font-size="12" font-weight="700" fill="#1F2937">C</text>
    <text x="96" y="144" font-size="12" font-weight="700" fill="#1F2937">D</text>
  </g>`,
  "340px",
);

/** 3. 26 全国事考：正方形四小长方形 1:2:3:4 阴影 IFDH */
const geoFourRectsIfdh = createSvgAsset(
  "sl-geo-four-rects-ifdh",
  "正方形花坛由左上、右上、右下、左下四个面积比 1:2:3:4 的小长方形组成，阴影为四边形 IFDH",
  "阴影 IFDH = △IFH + △FDH，共底 FH（占正方形边长的 2/3），两高之和等于正方形边长",
  "0 0 260 220",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <rect x="48" y="26" width="160" height="160" fill="#FFFFFF" stroke="#334155" stroke-width="1.8"/>
    <!-- EH at y=26+48=74 (3/10), IF vertical at x=48+53=101 (1/3), GJ vertical at x=48+91=139 (4/7) -->
    <polygon points="101,26 208,74 48,186 101,74" fill="#4F46E5" fill-opacity="0.22" stroke="#4F46E5" stroke-width="1.8"/>
    <line x1="48" y1="74" x2="208" y2="74" stroke="#334155" stroke-width="1.3"/>
    <line x1="101" y1="26" x2="101" y2="74" stroke="#334155" stroke-width="1.3"/>
    <line x1="139" y1="74" x2="139" y2="186" stroke="#334155" stroke-width="1.3"/>
    <text x="36" y="28" font-size="11" font-weight="700" fill="#1F2937">A</text>
    <text x="101" y="20" text-anchor="middle" font-size="11" font-weight="700" fill="#1F2937">I</text>
    <text x="214" y="28" font-size="11" font-weight="700" fill="#1F2937">B</text>
    <text x="36" y="78" font-size="11" font-weight="700" fill="#1F2937">E</text>
    <text x="92" y="68" font-size="11" font-weight="700" fill="#4F46E5">F</text>
    <text x="145" y="88" font-size="11" font-weight="700" fill="#1F2937">G</text>
    <text x="214" y="78" font-size="11" font-weight="700" fill="#1F2937">H</text>
    <text x="36" y="192" font-size="11" font-weight="700" fill="#1F2937">D</text>
    <text x="139" y="202" text-anchor="middle" font-size="11" font-weight="700" fill="#1F2937">J</text>
    <text x="214" y="192" font-size="11" font-weight="700" fill="#1F2937">C</text>
  </g>`,
  "280px",
);

/** 4. 26 联考：直角扇形草坪 OACB（AC=4, BC=3, AC⊥BC） */
const geoSectorOacb = createSvgAsset(
  "sl-geo-sector-oacb",
  "直角扇形草坪内四边形 OACB，AC=4米、BC=3米且 AC 垂直 BC，C 在圆弧上",
  "连 AB 构 3-4-5 直角三角形，再由 OC = OA = R 解出 R = 2√5、OB = √5",
  "0 0 260 210",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <path d="M 52 176 L 52 36 A 140 140 0 0 1 192 176 Z" fill="#ECFDF5" stroke="#334155" stroke-width="1.6"/>
    <!-- R=140, b=70 -> B=(52, 106), A=(192,176), C=(52+84, 176-112)=(136,64) -->
    <polygon points="52,176 192,176 136,64 52,106" fill="#4F46E5" fill-opacity="0.16" stroke="#4F46E5" stroke-width="2"/>
    <text x="38" y="182" font-size="12" font-weight="700" fill="#1F2937">O</text>
    <text x="198" y="182" font-size="12" font-weight="700" fill="#1F2937">A</text>
    <text x="38" y="110" font-size="12" font-weight="700" fill="#1F2937">B</text>
    <text x="142" y="58" font-size="12" font-weight="700" fill="#4F46E5">C</text>
    <text x="86" y="78" font-size="11" font-weight="700" fill="#E11D48">3m</text>
    <text x="172" y="116" font-size="11" font-weight="700" fill="#E11D48">4m</text>
  </g>`,
  "280px",
);

/** 5. 25 联考：弯月形戏水池（希波克拉底月牙） */
const geoLunePool = createSvgAsset(
  "sl-geo-lune-pool",
  "由半径 20 米半圆 O' 与半径 20√2 米半圆 O 的圆弧围成的弯月形阴影戏水池",
  "经典希波克拉底月牙：π 项 200π 完美抵消，阴影面积直接等于等腰直角 △OAB = 400 m²",
  "0 0 320 190",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <!-- O=(160,164), R=113, O'=(160,84), r=80, A=(80,84), B=(240,84) -->
    <path d="M 47 164 A 113 113 0 0 1 273 164 Z" fill="#FFFFFF" stroke="#334155" stroke-width="1.6"/>
    <!-- 弯月阴影：上弧半径80从A到B，下弧半径113从B回到A -->
    <path d="M 80 84 A 80 80 0 0 1 240 84 A 113 113 0 0 0 80 84 Z" fill="#4F46E5" fill-opacity="0.28" stroke="#4F46E5" stroke-width="2"/>
    <line x1="80" y1="84" x2="240" y2="84" stroke="#334155" stroke-width="1.3"/>
    <line x1="160" y1="84" x2="160" y2="164" stroke="#334155" stroke-width="1.3" stroke-dasharray="4 3"/>
    <text x="68" y="96" font-size="11" font-weight="700" fill="#1F2937">A</text>
    <text x="246" y="96" font-size="11" font-weight="700" fill="#1F2937">B</text>
    <text x="160" y="78" text-anchor="middle" font-size="11" font-weight="700" fill="#4F46E5">O'</text>
    <text x="160" y="180" text-anchor="middle" font-size="11" font-weight="700" fill="#1F2937">O</text>
  </g>`,
  "320px",
);

/** 6. 23 江苏：直角三角形纸片沿 AD 折叠 */
const geoFoldTriangle = createSvgAsset(
  "sl-geo-fold-triangle",
  "直角三角形 ABC 沿 AD 折叠，使直角边 AC 与斜边 AB 重叠于 AC'",
  "折叠对称：AC' = AC = 6、CD = C'D = x，在 Rt△BC'D 中列勾股 x² + 4² = (8−x)² 秒解 x = 3",
  "0 0 300 180",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <!-- B=(40,148), C=(240,148), A=(240,28) => BC=200(8), AC=120(6), AB=233 -->
    <polygon points="40,148 240,148 240,28" fill="#EEF2FF" stroke="#334155" stroke-width="1.8"/>
    <!-- D=(165,148) (CD=3, BD=5); C' on AB at 6/10 from A => (240 - 120, 28 + 72) = (120,100) -->
    <line x1="240" y1="28" x2="165" y2="148" stroke="#E11D48" stroke-width="1.8" stroke-dasharray="5 3"/>
    <line x1="165" y1="148" x2="120" y2="100" stroke="#4F46E5" stroke-width="1.6" stroke-dasharray="4 3"/>
    <text x="246" y="28" font-size="12" font-weight="700" fill="#1F2937">A</text>
    <text x="26" y="154" font-size="12" font-weight="700" fill="#1F2937">B</text>
    <text x="246" y="154" font-size="12" font-weight="700" fill="#1F2937">C</text>
    <text x="165" y="166" text-anchor="middle" font-size="12" font-weight="700" fill="#E11D48">D</text>
    <text x="106" y="96" font-size="12" font-weight="700" fill="#4F46E5">C'</text>
  </g>`,
  "300px",
);

/** 7. 25 全国事考：直角梯形音乐会区域 △ABQ */
const geoTrapezoidAbq = createSvgAsset(
  "sl-geo-trapezoid-abq",
  "直角梯形 ABCD 中 AD=200、BC=100、AB=260、DQ=100，阴影为无人机区 △ABQ",
  "过 B 作高构 5-12-13 直角三角形（100-240-260），立得 CD = 240，再用梯形面积减两空白直角三角形",
  "0 0 320 185",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <!-- D=(46,154), C=(262,154) [len 216=240*0.9], A=(46,34) [AD=120], B=(262,94) [BC=60], Q=(136,154) [DQ=90] -->
    <polygon points="46,34 262,94 262,154 46,154" fill="#FFFFFF" stroke="#334155" stroke-width="1.8"/>
    <polygon points="46,34 262,94 136,154" fill="#4F46E5" fill-opacity="0.2" stroke="#4F46E5" stroke-width="2"/>
    <text x="34" y="34" font-size="12" font-weight="700" fill="#1F2937">A</text>
    <text x="270" y="96" font-size="12" font-weight="700" fill="#1F2937">B</text>
    <text x="270" y="160" font-size="12" font-weight="700" fill="#1F2937">C</text>
    <text x="34" y="160" font-size="12" font-weight="700" fill="#1F2937">D</text>
    <text x="136" y="172" text-anchor="middle" font-size="12" font-weight="700" fill="#E11D48">Q</text>
    <text x="156" y="54" font-size="11" font-weight="700" fill="#334155">260m</text>
    <text x="18" y="98" font-size="10" fill="#334155">200</text>
    <text x="272" y="130" font-size="10" fill="#334155">100</text>
  </g>`,
  "320px",
);

/** 8. 25 国考：矩形 ABCD + 直角梯形 ABEF 阴影 ADGF（拉窗帘秒杀） */
const geoCurtainAdgf = createSvgAsset(
  "sl-geo-curtain-adgf",
  "矩形 ABCD 与直角梯形 ABEF 拼接图，AB 与 DE 交于 G，阴影为涉密区域 ADGF",
  "拉窗帘绝杀：EF ∥ AB ⇒ 固定底 AG 把 F 拉到 E，S(ADGF) = S△AGD + S△AGE = S△ADE = ½×AD×AB = 1.2 万 m²",
  "0 0 320 190",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <!-- E=(58,154), B=(118,154), C=(262,154), A=(118,94), D=(262,94), F=(58,34) -->
    <!-- DE line from (58,154) to (262,94), intersects x=118 at y=154 - 60*(60/204) = 136.4 -->
    <polygon points="58,34 118,94 262,94 262,154 58,154" fill="#FFFFFF" stroke="#334155" stroke-width="1.8"/>
    <polygon points="118,94 262,94 118,136 58,34" fill="#4F46E5" fill-opacity="0.22" stroke="#4F46E5" stroke-width="1.8"/>
    <line x1="118" y1="94" x2="118" y2="154" stroke="#334155" stroke-width="1.5"/>
    <line x1="58" y1="154" x2="262" y2="94" stroke="#E11D48" stroke-width="1.6"/>
    <circle cx="118" cy="136.4" r="2.6" fill="#E11D48"/>
    <text x="50" y="28" font-size="12" font-weight="700" fill="#1F2937">F</text>
    <text x="122" y="88" font-size="12" font-weight="700" fill="#1F2937">A</text>
    <text x="268" y="96" font-size="12" font-weight="700" fill="#1F2937">D</text>
    <text x="50" y="170" font-size="12" font-weight="700" fill="#1F2937">E</text>
    <text x="118" y="170" text-anchor="middle" font-size="12" font-weight="700" fill="#1F2937">B</text>
    <text x="268" y="170" font-size="12" font-weight="700" fill="#1F2937">C</text>
    <text x="124" y="148" font-size="11" font-weight="700" fill="#E11D48">G</text>
  </g>`,
  "320px",
);

/** 9. 25 天津：矩形农场 ABCD 内阴影 △COD */
const geoFarmCod = createSvgAsset(
  "sl-geo-farm-cod",
  "矩形农场 ABCD 由生产区 ADEF 与休闲区 BCEF 组成，对角线 BD 交 EF 于 O，阴影为 △COD",
  "相似乘积定值：OE/FE = DE/DC ⇒ OE×DC = DE×FE = 600×400，故 S△COD = ½×DC×OE = 12 万 m²（与 BC 宽无关）",
  "0 0 320 175",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <rect x="44" y="30" width="232" height="114" fill="#FFFFFF" stroke="#334155" stroke-width="1.8"/>
    <!-- F=(214,30), E=(214,144), BD from (276,30) to (44,144) -> at x=214, y=30 + 114*(62/232)=60.5 -->
    <polygon points="44,144 276,144 214,61" fill="#4F46E5" fill-opacity="0.22" stroke="#4F46E5" stroke-width="1.8"/>
    <line x1="214" y1="30" x2="214" y2="144" stroke="#334155" stroke-width="1.5"/>
    <line x1="44" y1="144" x2="276" y2="30" stroke="#334155" stroke-width="1.5"/>
    <text x="34" y="28" font-size="12" font-weight="700" fill="#1F2937">A</text>
    <text x="214" y="22" text-anchor="middle" font-size="12" font-weight="700" fill="#1F2937">F</text>
    <text x="282" y="28" font-size="12" font-weight="700" fill="#1F2937">B</text>
    <text x="34" y="158" font-size="12" font-weight="700" fill="#1F2937">D</text>
    <text x="214" y="160" text-anchor="middle" font-size="12" font-weight="700" fill="#1F2937">E</text>
    <text x="282" y="158" font-size="12" font-weight="700" fill="#1F2937">C</text>
    <text x="200" y="58" font-size="11" font-weight="700" fill="#E11D48">O</text>
  </g>`,
  "320px",
);

/** 10. 25 联考：等腰梯形中点阴影艺术广场 */
const geoTrapezoidArt = createSvgAsset(
  "sl-geo-trapezoid-art",
  "等腰梯形 ABCD（AB=BC=AD=CD/2），E、F、G 为三边中点，阴影五边形 EFGCD 为艺术广场",
  "由 3 个全等正三角形拼成（各 40 亩），左上/右上两空白角各占 1/4 正三角形（10 亩），阴影 = 120 − 20 = 100 亩",
  "0 0 320 165",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <!-- D=(40,138), C=(280,138), A=(100,34), B=(220,34); E=(70,86), F=(160,34), G=(250,86) -->
    <polygon points="100,34 220,34 280,138 40,138" fill="#FFFFFF" stroke="#334155" stroke-width="1.8"/>
    <polygon points="70,86 160,34 250,86 280,138 40,138" fill="#059669" fill-opacity="0.22" stroke="#059669" stroke-width="1.8"/>
    <text x="92" y="28" font-size="12" font-weight="700" fill="#1F2937">A</text>
    <text x="160" y="26" text-anchor="middle" font-size="12" font-weight="700" fill="#059669">F</text>
    <text x="224" y="28" font-size="12" font-weight="700" fill="#1F2937">B</text>
    <text x="56" y="88" font-size="12" font-weight="700" fill="#059669">E</text>
    <text x="258" y="88" font-size="12" font-weight="700" fill="#059669">G</text>
    <text x="26" y="144" font-size="12" font-weight="700" fill="#1F2937">D</text>
    <text x="286" y="144" font-size="12" font-weight="700" fill="#1F2937">C</text>
  </g>`,
  "320px",
);

/** 11. 22 广东乡镇：8 块相同正方形草皮围成的空心回字形草坪 */
const geoGd2022Lawn = createSvgAsset(
  "sl-geo-gd2022-lawn",
  "由 8 块相同正方形草皮围成的 3×3 回字形草坪，外圈周长共 12 条小正方形边长",
  "8 块正方形围成 3×3 空心回字形，外周 12a + 内洞 4a = 16a = 48 米 ⇒ 单边 a = 3 米 ⇒ 面积 = 8 × 9 = 72 m²",
  "0 0 260 200",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <!-- 8 块正方形围成外圈 16 条小边（3×3 空心回字外12+内4=16！小石子带铺在内外边缘共16边=48m => a=3m => S=8×9=72） -->
    <rect x="70" y="28" width="120" height="120" fill="#059669" fill-opacity="0.22" stroke="#059669" stroke-width="2"/>
    <rect x="110" y="68" width="40" height="40" fill="#FFFFFF" stroke="#059669" stroke-width="2"/>
    <line x1="110" y1="28" x2="110" y2="148" stroke="#059669" stroke-width="1" stroke-dasharray="3 2"/>
    <line x1="150" y1="28" x2="150" y2="148" stroke="#059669" stroke-width="1" stroke-dasharray="3 2"/>
    <line x1="70" y1="68" x2="190" y2="68" stroke="#059669" stroke-width="1" stroke-dasharray="3 2"/>
    <line x1="70" y1="108" x2="190" y2="108" stroke="#059669" stroke-width="1" stroke-dasharray="3 2"/>
    <text x="130" y="176" text-anchor="middle" font-size="11" fill="#334155">8 块相同正方形草皮围成空心回字形</text>
  </g>`,
  "260px",
);

/** 12. 26 联考：△ABC 三边延长 1/2/3 倍构造 △DEF 造林面积 */
const geoTriangleExtend = createSvgAsset(
  "sl-geo-triangle-extend",
  "△ABC 三边依次延长 1 倍到 D、2 倍到 E、3 倍到 F 构成大三角形 △DEF",
  "共角/补角面积比：记 S△ABC = 1，外围三块面积分别为 2×3=6、1×3=3、2×4=8，合计剩余面积 17 倍",
  "0 0 320 185",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <!-- A=(168,102), B=(196,120), C=(158,124) -->
    <!-- D=B+1(B-A)=(224,138), E=C+2(C-B)=(82,132), F=A+3(A-C)=(198,36) -->
    <polygon points="224,138 82,132 198,36" fill="#EEF2FF" fill-opacity="0.55" stroke="#4F46E5" stroke-width="1.8"/>
    <polygon points="168,102 196,120 158,124" fill="#059669" fill-opacity="0.28" stroke="#059669" stroke-width="1.8"/>
    <line x1="168" y1="102" x2="224" y2="138" stroke="#334155" stroke-width="1.3" stroke-dasharray="3 2"/>
    <line x1="196" y1="120" x2="82" y2="132" stroke="#334155" stroke-width="1.3" stroke-dasharray="3 2"/>
    <line x1="158" y1="124" x2="198" y2="36" stroke="#334155" stroke-width="1.3" stroke-dasharray="3 2"/>
    <text x="158" y="98" font-size="11" font-weight="700" fill="#065F46">A</text>
    <text x="200" y="118" font-size="11" font-weight="700" fill="#065F46">B</text>
    <text x="151" y="137" font-size="11" font-weight="700" fill="#065F46">C</text>
    <text x="230" y="143" font-size="12" font-weight="700" fill="#312E81">D</text>
    <text x="68" y="136" font-size="12" font-weight="700" fill="#312E81">E</text>
    <text x="198" y="28" text-anchor="middle" font-size="12" font-weight="700" fill="#312E81">F</text>
    <text x="160" y="172" text-anchor="middle" font-size="10.5" fill="#475569">AB 延 1 倍至 D · BC 延 2 倍至 E · CA 延 3 倍至 F</text>
  </g>`,
  "320px",
);

/** 13. 120° 三风叶双仰角解直角三角形示意图 (c6-p1-q08) */
const geoWindTurbine = createSvgAsset(
  "sl-geo-wind-turbine",
  "三片互成 120° 的风力发电机叶片及 45°、60° 仰角观测示意图",
  "解直角三角形：两仰角 45° 与 60° 构成等腰直角与 30°-60°-90° 双三角形，先求轮毂高再加叶长",
  "0 0 320 185",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <line x1="28" y1="158" x2="292" y2="158" stroke="#334155" stroke-width="1.8"/>
    <line x1="224" y1="74" x2="224" y2="158" stroke="#334155" stroke-width="2.6"/>
    <!-- 3 blades at 120 deg (one straight up) -->
    <line x1="224" y1="74" x2="224" y2="26" stroke="#4F46E5" stroke-width="2.4"/>
    <line x1="224" y1="74" x2="265" y2="98" stroke="#4F46E5" stroke-width="2.4"/>
    <line x1="224" y1="74" x2="183" y2="98" stroke="#4F46E5" stroke-width="2.4"/>
    <circle cx="224" cy="74" r="4" fill="#4F46E5"/>
    <!-- Sight lines from P(78,158) -->
    <line x1="78" y1="158" x2="224" y2="74" stroke="#059669" stroke-width="1.4" stroke-dasharray="4 3"/>
    <line x1="78" y1="158" x2="224" y2="26" stroke="#E11D48" stroke-width="1.4" stroke-dasharray="4 3"/>
    <circle cx="78" cy="158" r="3.5" fill="#1F2937"/>
    <text x="66" y="174" font-size="11" font-weight="700" fill="#1F2937">观测点 P</text>
    <text x="230" y="28" font-size="11" font-weight="700" fill="#E11D48">最高点</text>
    <text x="232" y="76" font-size="10.5" fill="#4F46E5">轮毂 O</text>
    <text x="128" y="148" font-size="10.5" font-weight="700" fill="#059669">45°</text>
    <text x="114" y="128" font-size="10.5" font-weight="700" fill="#E11D48">60°</text>
    <text x="224" y="174" text-anchor="middle" font-size="11" fill="#334155">塔底</text>
  </g>`,
  "320px",
);

/** 14. 将军饮马：东北方向输电线接 B、D 最短电缆 (c6-p1-q11) */
const geoHorseDrink = createSvgAsset(
  "sl-geo-horse-drink",
  "A 地东北方向输电线 y=x 与正东方向 B(4,0)、C(6,0) 及 C 正北 D(6,2) 坐标示意图",
  "将军饮马对称法：作 B(4,0) 关于 y=x 的对称点 B'(0,4)，连 B'D 由勾股 √[(6−0)²+(2−4)²] = 2√10 秒杀",
  "0 0 320 190",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <!-- Axes: A=(54,158), scale 28px/km -->
    <line x1="54" y1="158" x2="274" y2="158" stroke="#334155" stroke-width="1.6"/>
    <line x1="54" y1="158" x2="54" y2="24" stroke="#334155" stroke-width="1.6"/>
    <!-- Line y=x (NE 45 deg) -->
    <line x1="54" y1="158" x2="188" y2="24" stroke="#4F46E5" stroke-width="2"/>
    <text x="192" y="34" font-size="10.5" font-weight="700" fill="#4F46E5">输电线（东北 45°）</text>
    <!-- Points B=(166,158), C=(222,158), D=(222,102) -->
    <line x1="222" y1="158" x2="222" y2="102" stroke="#94A3B8" stroke-width="1.4" stroke-dasharray="3 2"/>
    <circle cx="54" cy="158" r="3.5" fill="#1F2937"/>
    <circle cx="166" cy="158" r="4" fill="#059669"/>
    <circle cx="222" cy="158" r="3" fill="#64748B"/>
    <circle cx="222" cy="102" r="4" fill="#E11D48"/>
    <text x="42" y="172" font-size="11" font-weight="700" fill="#1F2937">A</text>
    <text x="166" y="174" text-anchor="middle" font-size="11" font-weight="700" fill="#059669">B(4km)</text>
    <text x="224" y="174" text-anchor="middle" font-size="10.5" fill="#64748B">C(6km)</text>
    <text x="230" y="102" font-size="11" font-weight="700" fill="#E11D48">D(北2km)</text>
    <text x="48" y="32" text-anchor="end" font-size="10" fill="#64748B">北</text>
    <text x="278" y="162" font-size="10" fill="#64748B">东</text>
  </g>`,
  "320px",
);

/** 15. 货轮正南航行 8 km 观测灯塔方位角变化 (c6-p1-q17) */
const geoShipLighthouse = createSvgAsset(
  "sl-geo-ship-lighthouse",
  "货轮由 A 向正南航行 8 千米至 B，灯塔 C 方位角由南偏东 30° 变为南偏东 60°",
  "外角定理：∠ACB = 60° − 30° = 30° = ∠CAB ⇒ △ABC 为等腰三角形，BC = AB = 8 km ⇒ 最近距离 = 4√3 km",
  "0 0 300 185",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <!-- A=(90,34), B=(90,104), D=(90,152), C=(176,152) -->
    <line x1="90" y1="24" x2="90" y2="164" stroke="#334155" stroke-width="1.8"/>
    <line x1="90" y1="34" x2="176" y2="152" stroke="#4F46E5" stroke-width="1.6"/>
    <line x1="90" y1="104" x2="176" y2="152" stroke="#059669" stroke-width="1.8"/>
    <line x1="90" y1="152" x2="176" y2="152" stroke="#94A3B8" stroke-width="1.3" stroke-dasharray="3 2"/>
    <circle cx="90" cy="34" r="3.8" fill="#1F2937"/>
    <circle cx="90" cy="104" r="3.8" fill="#059669"/>
    <circle cx="176" cy="152" r="4.5" fill="#E11D48"/>
    <text x="74" y="38" font-size="11.5" font-weight="700" fill="#1F2937">A</text>
    <text x="74" y="108" font-size="11.5" font-weight="700" fill="#059669">B</text>
    <text x="54" y="74" font-size="10.5" fill="#334155">8 km</text>
    <text x="184" y="156" font-size="11.5" font-weight="700" fill="#E11D48">灯塔 C</text>
    <text x="98" y="64" font-size="10.5" font-weight="700" fill="#4F46E5">30°</text>
    <text x="98" y="128" font-size="10.5" font-weight="700" fill="#059669">60°</text>
    <text x="90" y="176" text-anchor="middle" font-size="10" fill="#64748B">正南 ↓</text>
  </g>`,
  "300px",
);

/** 16. 广东三船方位角示意 (c6-p1-q22) */
const geoThreeShips = createSvgAsset(
  "sl-geo-three-ships",
  "甲船观测乙船位于北偏西 30° 距 6 km，丙船位于正西距 6 km",
  "北偏西 30° 与正西夹角 = 90° − 30° = 60°，且甲乙 = 甲丙 = 6 km ⇒ 等边三角形秒得乙丙 = 6 km",
  "0 0 280 180",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <!-- 甲=(204,136), 丙=(94,136), 乙=(149,41) -->
    <line x1="204" y1="136" x2="204" y2="26" stroke="#94A3B8" stroke-width="1.3" stroke-dasharray="3 2"/>
    <polygon points="204,136 94,136 149,41" fill="#EEF2FF" fill-opacity="0.45" stroke="#4F46E5" stroke-width="1.8"/>
    <circle cx="204" cy="136" r="4" fill="#1F2937"/>
    <circle cx="94" cy="136" r="4" fill="#059669"/>
    <circle cx="149" cy="41" r="4" fill="#E11D48"/>
    <text x="212" y="140" font-size="11.5" font-weight="700" fill="#1F2937">甲</text>
    <text x="76" y="140" font-size="11.5" font-weight="700" fill="#059669">丙</text>
    <text x="149" y="31" text-anchor="middle" font-size="11.5" font-weight="700" fill="#E11D48">乙</text>
    <text x="210" y="34" font-size="10" fill="#64748B">北 ↑</text>
    <text x="182" y="72" font-size="10.5" font-weight="700" fill="#E11D48">30°</text>
    <text x="149" y="152" text-anchor="middle" font-size="10.5" fill="#334155">正西 6 km</text>
    <text x="186" y="98" font-size="10.5" fill="#334155">6 km</text>
  </g>`,
  "280px",
);

/** 17. 梯形 ABCD 对角线蝴蝶模型示意图 (c6-p2-q01) */
const geoTrapezoidButterfly = createSvgAsset(
  "sl-geo-trapezoid-butterfly",
  "梯形 ABCD 上底 AD=4m、下底 BC=8m，对角线 AC 与 BD 相交于 O",
  "梯形蝴蝶比例：AD∶BC = 1∶2 ⇒ 四区面积比 1²∶2∶2∶2² = 1∶2∶2∶4（共 9 份），总面积 = 5 × 9 = 45 m²",
  "0 0 300 175",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <!-- A=(110,36), D=(190,36), B=(56,144), C=(244,144), O=(150,72) -->
    <polygon points="110,36 190,36 244,144 56,144" fill="#FFFFFF" stroke="#334155" stroke-width="1.8"/>
    <polygon points="110,36 190,36 150,72" fill="#EEF2FF" stroke="#4F46E5" stroke-width="1.4"/>
    <line x1="110" y1="36" x2="244" y2="144" stroke="#334155" stroke-width="1.5"/>
    <line x1="190" y1="36" x2="56" y2="144" stroke="#334155" stroke-width="1.5"/>
    <circle cx="150" cy="72" r="3" fill="#E11D48"/>
    <text x="98" y="34" font-size="11.5" font-weight="700" fill="#1F2937">A</text>
    <text x="196" y="34" font-size="11.5" font-weight="700" fill="#1F2937">D</text>
    <text x="42" y="150" font-size="11.5" font-weight="700" fill="#1F2937">B</text>
    <text x="250" y="150" font-size="11.5" font-weight="700" fill="#1F2937">C</text>
    <text x="150" y="90" text-anchor="middle" font-size="11" font-weight="700" fill="#E11D48">O</text>
    <text x="150" y="28" text-anchor="middle" font-size="10.5" fill="#4F46E5">AD = 4 m</text>
    <text x="150" y="160" text-anchor="middle" font-size="10.5" fill="#334155">BC = 8 m</text>
    <text x="150" y="56" text-anchor="middle" font-size="10" font-weight="700" fill="#4F46E5">S=5</text>
  </g>`,
  "300px",
);

/** 18. 借景拍照视线重合相似示意图 (c6-p2-q08) */
const geoViewBorrow = createSvgAsset(
  "sl-geo-view-borrow",
  "相机高 1 m，A 楼高 41 m、B 楼高 161 m，三点一线拍摄楼顶重合示意图",
  "借景先减相机高：有效高度 40 m 与 160 m（比 1∶4）⇒ 相机到 A 楼与到 B 楼水平距离比 1∶4",
  "0 0 320 180",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <line x1="20" y1="154" x2="300" y2="154" stroke="#334155" stroke-width="1.8"/>
    <line x1="48" y1="142" x2="276" y2="142" stroke="#94A3B8" stroke-width="1.2" stroke-dasharray="3 2"/>
    <!-- Camera at (48,142), A top at (124,106), B top at (276,34) -->
    <rect x="116" y="106" width="18" height="48" fill="#EEF2FF" stroke="#4F46E5" stroke-width="1.6"/>
    <rect x="266" y="34" width="22" height="120" fill="#ECFDF5" stroke="#059669" stroke-width="1.6"/>
    <line x1="48" y1="142" x2="276" y2="34" stroke="#E11D48" stroke-width="1.7"/>
    <circle cx="48" cy="142" r="3.8" fill="#E11D48"/>
    <text x="48" y="170" text-anchor="middle" font-size="10.5" font-weight="700" fill="#E11D48">相机(1m)</text>
    <text x="125" y="170" text-anchor="middle" font-size="10.5" font-weight="700" fill="#4F46E5">A楼(41m)</text>
    <text x="277" y="170" text-anchor="middle" font-size="10.5" font-weight="700" fill="#059669">B楼(161m)</text>
  </g>`,
  "320px",
);

/** 19. 22 广东路灯影子缩短相似图 (c6-p2-q23) */
const geoStreetLamp = createSvgAsset(
  "sl-geo-street-lamp",
  "小刘身高 1.6 m 向路灯走近 1 m，影长由 3.2 m 缩短为 1.6 m",
  "影长缩半 ⇒ 距灯水平距离缩半（2 m → 1 m）；由相似 (H−1.6)/1.6 = 1/1.6 秒得灯高 H = 2.6 m",
  "0 0 320 175",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <line x1="20" y1="146" x2="300" y2="146" stroke="#334155" stroke-width="1.8"/>
    <!-- Lamp at x=260, top y=34 -->
    <line x1="260" y1="34" x2="260" y2="146" stroke="#D97706" stroke-width="2.4"/>
    <circle cx="260" cy="34" r="5" fill="#D97706"/>
    <!-- Person pos 1 (x=156) & pos 2 (x=208) -->
    <line x1="156" y1="90" x2="156" y2="146" stroke="#4F46E5" stroke-width="2.2"/>
    <line x1="208" y1="90" x2="208" y2="146" stroke="#059669" stroke-width="2.2"/>
    <line x1="260" y1="34" x2="52" y2="146" stroke="#4F46E5" stroke-width="1.3" stroke-dasharray="4 3"/>
    <line x1="260" y1="34" x2="156" y2="146" stroke="#059669" stroke-width="1.3" stroke-dasharray="4 3"/>
    <text x="260" y="24" text-anchor="middle" font-size="11" font-weight="700" fill="#D97706">路灯 H</text>
    <text x="104" y="162" text-anchor="middle" font-size="10" fill="#4F46E5">原影 3.2m</text>
    <text x="182" y="162" text-anchor="middle" font-size="10" fill="#059669">前进 1m</text>
    <text x="150" y="84" text-anchor="end" font-size="10" fill="#4F46E5">1.6m</text>
  </g>`,
  "320px",
);

/** 20. 正方体面心连线构正八面体 3D 透视图 (c6-p3-q04) */
const geoOctahedron = createSvgAsset(
  "sl-geo-octahedron",
  "正方体 6 个面中心两两相连构成内接正八面体立体示意图",
  "正方体内接正八面体体积恒占正方体体积的 1/6（V = a³/6 = 6³/6 = 36 cm³）",
  "0 0 260 200",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <!-- Cube outer wireframe -->
    <rect x="64" y="54" width="112" height="112" fill="none" stroke="#94A3B8" stroke-width="1.4"/>
    <rect x="92" y="28" width="112" height="112" fill="none" stroke="#94A3B8" stroke-width="1.2" stroke-dasharray="4 3"/>
    <line x1="64" y1="54" x2="92" y2="28" stroke="#94A3B8" stroke-width="1.2"/>
    <line x1="176" y1="54" x2="204" y2="28" stroke="#94A3B8" stroke-width="1.2"/>
    <line x1="176" y1="166" x2="204" y2="140" stroke="#94A3B8" stroke-width="1.2"/>
    <line x1="64" y1="166" x2="92" y2="140" stroke="#94A3B8" stroke-width="1.2" stroke-dasharray="3 3"/>
    <!-- Octahedron vertices: top=(134,41), bot=(134,153), left=(78,97), right=(190,97), front=(120,110), back=(148,84) -->
    <polygon points="134,41 78,97 120,110" fill="#4F46E5" fill-opacity="0.22" stroke="#4F46E5" stroke-width="1.7"/>
    <polygon points="134,41 190,97 120,110" fill="#4F46E5" fill-opacity="0.14" stroke="#4F46E5" stroke-width="1.7"/>
    <polygon points="134,153 78,97 120,110" fill="#059669" fill-opacity="0.20" stroke="#4F46E5" stroke-width="1.7"/>
    <polygon points="134,153 190,97 120,110" fill="#059669" fill-opacity="0.12" stroke="#4F46E5" stroke-width="1.7"/>
    <text x="130" y="186" text-anchor="middle" font-size="10.5" fill="#475569">正方体 6 个面心连成正八面体</text>
  </g>`,
  "260px",
);

/** 21. 20 cm 正方体挖 10 cm 贯通方孔 3D 透视图 (c6-p3-q06) */
const geoHollowCube = createSvgAsset(
  "sl-geo-hollow-cube",
  "边长 20 cm 的正方体竖直居中挖去一个边长 10 cm 的正方形贯通通道",
  "贯通挖孔表面积净增量 = +4 个内侧壁 − 2 个洞口 = 4×10×20 − 2×10×10 = +600 cm²",
  "0 0 260 200",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <!-- Front face -->
    <rect x="54" y="64" width="116" height="106" fill="#FFFFFF" stroke="#334155" stroke-width="1.8"/>
    <!-- Top face -->
    <polygon points="54,64 90,34 206,34 170,64" fill="#EEF2FF" stroke="#334155" stroke-width="1.8"/>
    <!-- Right face -->
    <polygon points="170,64 206,34 206,140 170,170" fill="#F1F5F9" stroke="#334155" stroke-width="1.8"/>
    <!-- Top square hole -->
    <polygon points="104,54 122,40 156,40 138,54" fill="#E11D48" fill-opacity="0.22" stroke="#E11D48" stroke-width="1.6"/>
    <!-- Vertical inner walls (dashed) -->
    <line x1="104" y1="54" x2="104" y2="156" stroke="#E11D48" stroke-width="1.4" stroke-dasharray="3 2"/>
    <line x1="138" y1="54" x2="138" y2="156" stroke="#E11D48" stroke-width="1.4" stroke-dasharray="3 2"/>
    <line x1="156" y1="40" x2="156" y2="142" stroke="#E11D48" stroke-width="1.2" stroke-dasharray="3 2"/>
    <text x="42" y="120" text-anchor="end" font-size="10.5" fill="#334155">20</text>
    <text x="112" y="185" text-anchor="middle" font-size="10.5" fill="#334155">20 cm（中心贯通 10×10 方孔）</text>
  </g>`,
  "260px",
);

/** 22. 长方体表面展开最短爬行路径示意图 (c6-p3-q11) */
const geoBoxUnfold = createSvgAsset(
  "sl-geo-box-unfold",
  "长宽高为 7、5、3 的长方体表面两面展开为平面矩形求体对角最短距离",
  "长方体表面最短路径：把最短两棱 (3+5=8) 合并作一直角边、最长棱 7 作另一直角边 ⇒ √(8²+7²) = √113",
  "0 0 320 175",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <!-- Unfolded two faces: left 7x5, right 7x3 -->
    <rect x="44" y="34" width="140" height="100" fill="#EEF2FF" fill-opacity="0.45" stroke="#4F46E5" stroke-width="1.7"/>
    <rect x="184" y="34" width="84" height="100" fill="#ECFDF5" fill-opacity="0.45" stroke="#059669" stroke-width="1.7"/>
    <line x1="44" y1="134" x2="268" y2="34" stroke="#E11D48" stroke-width="2.2"/>
    <circle cx="44" cy="134" r="4" fill="#E11D48"/>
    <circle cx="268" cy="34" r="4" fill="#E11D48"/>
    <text x="32" y="140" font-size="11.5" font-weight="700" fill="#E11D48">A</text>
    <text x="274" y="36" font-size="11.5" font-weight="700" fill="#E11D48">B</text>
    <text x="30" y="88" text-anchor="end" font-size="11" font-weight="700" fill="#334155">7</text>
    <text x="114" y="152" text-anchor="middle" font-size="11" font-weight="700" fill="#4F46E5">5</text>
    <text x="226" y="152" text-anchor="middle" font-size="11" font-weight="700" fill="#059669">3</text>
    <text x="160" y="24" text-anchor="middle" font-size="10.5" fill="#475569">展开为平面直角三角形求斜边 AB</text>
  </g>`,
  "320px",
);

/** 23. 圆锥侧面展开扇形最短路径图 (c6-p3-q12) */
const geoConeUnfold = createSvgAsset(
  "sl-geo-cone-unfold",
  "底面半径 6、高 6√3 的圆锥侧面展开为半圆扇形，绕侧面一周回到起点为直线弦",
  "母线 l = √(6²+(6√3)²) = 12 ⇒ 展开扇形圆心角 = 360°×(r/l) = 180°（半圆）⇒ 绕一圈最短距离即直径 = 2l = 24",
  "0 0 320 175",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <!-- Left: small cone -->
    <polygon points="74,34 38,132 110,132" fill="#EEF2FF" stroke="#4F46E5" stroke-width="1.6"/>
    <ellipse cx="74" cy="132" rx="36" ry="9" fill="#FFFFFF" stroke="#4F46E5" stroke-width="1.6"/>
    <line x1="74" y1="34" x2="74" y2="132" stroke="#94A3B8" stroke-width="1.2" stroke-dasharray="3 2"/>
    <text x="74" y="156" text-anchor="middle" font-size="10.5" fill="#334155">r = 6, h = 6√3</text>
    <!-- Arrow -->
    <text x="142" y="96" text-anchor="middle" font-size="11" font-weight="700" fill="#4F46E5">展开 →</text>
    <!-- Right: semicircle fan -->
    <path d="M 176 132 A 64 64 0 0 1 304 132 Z" fill="#ECFDF5" stroke="#059669" stroke-width="1.8"/>
    <line x1="176" y1="132" x2="304" y2="132" stroke="#E11D48" stroke-width="2.4"/>
    <circle cx="176" cy="132" r="3.5" fill="#E11D48"/>
    <circle cx="304" cy="132" r="3.5" fill="#E11D48"/>
    <text x="240" y="152" text-anchor="middle" font-size="10.5" font-weight="700" fill="#E11D48">绕一圈最短 = 展开弦长</text>
    <text x="240" y="122" text-anchor="middle" font-size="10.5" fill="#065F46">圆心角 θ</text>
  </g>`,
  "320px",
);

export const SL_GEO_SVG = {
  fourCircles: geoFourCircles.media,
  trackField: geoTrackField.media,
  fourRectsIfdh: geoFourRectsIfdh.media,
  sectorOacb: geoSectorOacb.media,
  lunePool: geoLunePool.media,
  foldTriangle: geoFoldTriangle.media,
  trapezoidAbq: geoTrapezoidAbq.media,
  curtainAdgf: geoCurtainAdgf.media,
  farmCod: geoFarmCod.media,
  trapezoidArt: geoTrapezoidArt.media,
  gd2022Lawn: geoGd2022Lawn.media,
  triangleExtend: geoTriangleExtend.media,
  windTurbine: geoWindTurbine.media,
  horseDrink: geoHorseDrink.media,
  shipLighthouse: geoShipLighthouse.media,
  threeShips: geoThreeShips.media,
  trapezoidButterfly: geoTrapezoidButterfly.media,
  viewBorrow: geoViewBorrow.media,
  streetLamp: geoStreetLamp.media,
  octahedron: geoOctahedron.media,
  hollowCube: geoHollowCube.media,
  boxUnfold: geoBoxUnfold.media,
  coneUnfold: geoConeUnfold.media,
} as const;

export const SHULIANG_GEO_SVG_ASSETS: readonly ShuliangSvgAsset[] = [
  geoFourCircles.asset,
  geoTrackField.asset,
  geoFourRectsIfdh.asset,
  geoSectorOacb.asset,
  geoLunePool.asset,
  geoFoldTriangle.asset,
  geoTrapezoidAbq.asset,
  geoCurtainAdgf.asset,
  geoFarmCod.asset,
  geoTrapezoidArt.asset,
  geoGd2022Lawn.asset,
  geoTriangleExtend.asset,
  geoWindTurbine.asset,
  geoHorseDrink.asset,
  geoShipLighthouse.asset,
  geoThreeShips.asset,
  geoTrapezoidButterfly.asset,
  geoViewBorrow.asset,
  geoStreetLamp.asset,
  geoOctahedron.asset,
  geoHollowCube.asset,
  geoBoxUnfold.asset,
  geoConeUnfold.asset,
];
