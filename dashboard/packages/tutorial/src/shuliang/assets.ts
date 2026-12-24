import { createSvgAsset, type RawMedia, type ShuliangSvgAsset } from "./helpers.ts";
import { SHULIANG_GEO_SVG_ASSETS, SL_GEO_SVG } from "./geo-assets.ts";

// ===========================================================================
// 数量关系（王炎＋小P）· 矢量 SVG 教学示意图与几何配图
// ===========================================================================

/** 1. 考场 15 分钟挑题决策漏斗图 */
const svgExamStrategy = createSvgAsset(
  "sl-svg-exam-strategy",
  "数量关系考场三档挑题策略示意图：必拿送分、稳拿中档、战略舍弃",
  "考场三档取舍路线：先 60 秒扫题圈出「必拿送分」6～7 题（整除/工程/利润/和定最值/容斥/基础几何），再攻「稳拿中档」3～4 题，压轴难题直接蒙猜保全局",
  "0 0 600 220",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <text x="300" y="26" text-anchor="middle" font-size="14" font-weight="700" fill="#1F2937">数量关系考场 15 分钟三档挑题漏斗（目标 55% → 70%+）</text>
    <rect x="26" y="48" width="172" height="148" rx="10" fill="#ECFDF5" stroke="#059669" stroke-width="1.5"/>
    <text x="112" y="72" text-anchor="middle" font-size="13" font-weight="700" fill="#065F46">第一梯队 · 必拿送分</text>
    <text x="112" y="92" text-anchor="middle" font-size="11" fill="#047857">约 6～7 题｜耗时 7 分钟</text>
    <text x="112" y="114" text-anchor="middle" font-size="11" fill="#1F2937">整除/比例/特值/方程</text>
    <text x="112" y="132" text-anchor="middle" font-size="11" fill="#1F2937">工程 · 利润 · 容斥 · 溶液</text>
    <text x="112" y="150" text-anchor="middle" font-size="11" fill="#1F2937">等差/和定最值/最不利/周期</text>
    <text x="112" y="176" text-anchor="middle" font-size="11" font-weight="700" fill="#059669">目标正确率 ≥ 85%</text>

    <rect x="214" y="48" width="172" height="148" rx="10" fill="#EEF2FF" stroke="#4F46E5" stroke-width="1.5"/>
    <text x="300" y="72" text-anchor="middle" font-size="13" font-weight="700" fill="#312E81">第二梯队 · 稳拿中档</text>
    <text x="300" y="92" text-anchor="middle" font-size="11" fill="#4338CA">约 3～4 题｜耗时 6 分钟</text>
    <text x="300" y="114" text-anchor="middle" font-size="11" fill="#1F2937">直线/环线行程 · 钟表</text>
    <text x="300" y="132" text-anchor="middle" font-size="11" fill="#1F2937">捆绑/插空/古典概率</text>
    <text x="300" y="150" text-anchor="middle" font-size="11" fill="#1F2937">勾股相似/拉窗帘/立体体积</text>
    <text x="300" y="176" text-anchor="middle" font-size="11" font-weight="700" fill="#4F46E5">套模型稳拿 2～3 题</text>

    <rect x="402" y="48" width="172" height="148" rx="10" fill="#FFF1F2" stroke="#E11D48" stroke-width="1.5"/>
    <text x="488" y="72" text-anchor="middle" font-size="13" font-weight="700" fill="#9F1239">第三梯队 · 战略舍弃</text>
    <text x="488" y="92" text-anchor="middle" font-size="11" fill="#BE123C">约 2～3 题｜耗时 ≤ 2 分钟</text>
    <text x="488" y="114" text-anchor="middle" font-size="11" fill="#1F2937">多阶段复杂折返行程</text>
    <text x="488" y="132" text-anchor="middle" font-size="11" fill="#1F2937">复杂分类排列/条件概率</text>
    <text x="488" y="150" text-anchor="middle" font-size="11" fill="#1F2937">高维立体切拼/多约束统筹</text>
    <text x="488" y="176" text-anchor="middle" font-size="11" font-weight="700" fill="#E11D48">果断跳过·结合分布蒙猜</text>
  </g>`,
  "600px",
);

/** 2. 十字交叉法标准模型图 */
const svgCrossMethod = createSvgAsset(
  "sl-svg-cross-method",
  "十字交叉法标准模型图：部分比值、混合比值、交叉作差与分母量之比",
  "十字交叉法核心口诀：「部分放左、整体放中、交叉大减小、差值比等于比值分母量之比」",
  "0 0 600 220",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <text x="300" y="24" text-anchor="middle" font-size="14" font-weight="700" fill="#1F2937">十字交叉法标准结构（比值混合模型）</text>
    <rect x="34" y="48" width="136" height="44" rx="8" fill="#EEF2FF" stroke="#4F46E5" stroke-width="1.5"/>
    <text x="102" y="75" text-anchor="middle" font-size="13" font-weight="700" fill="#312E81">部分 A 比值：a</text>
    <rect x="34" y="138" width="136" height="44" rx="8" fill="#FEF3C7" stroke="#D97706" stroke-width="1.5"/>
    <text x="102" y="165" text-anchor="middle" font-size="13" font-weight="700" fill="#92400E">部分 B 比值：b</text>

    <rect x="236" y="93" width="128" height="44" rx="8" fill="#ECFDF5" stroke="#059669" stroke-width="1.5"/>
    <text x="300" y="120" text-anchor="middle" font-size="13" font-weight="700" fill="#065F46">混合比值：r</text>

    <line x1="170" y1="70" x2="236" y2="115" stroke="#64748B" stroke-width="1.6"/>
    <line x1="170" y1="160" x2="236" y2="115" stroke="#64748B" stroke-width="1.6"/>
    <line x1="364" y1="115" x2="424" y2="70" stroke="#4F46E5" stroke-width="1.6"/>
    <line x1="364" y1="115" x2="424" y2="160" stroke="#D97706" stroke-width="1.6"/>

    <rect x="424" y="48" width="144" height="44" rx="8" fill="#EEF2FF" stroke="#4F46E5" stroke-width="1.5"/>
    <text x="496" y="68" text-anchor="middle" font-size="12" font-weight="700" fill="#312E81">|r − b|</text>
    <text x="496" y="84" text-anchor="middle" font-size="10" fill="#4338CA">对应 A 的分母量</text>

    <rect x="424" y="138" width="144" height="44" rx="8" fill="#FEF3C7" stroke="#D97706" stroke-width="1.5"/>
    <text x="496" y="158" text-anchor="middle" font-size="12" font-weight="700" fill="#92400E">|a − r|</text>
    <text x="496" y="174" text-anchor="middle" font-size="10" fill="#B45309">对应 B 的分母量</text>

    <text x="300" y="206" text-anchor="middle" font-size="11" fill="#475569">例：平均分→人数比｜浓度→溶液质量比｜利润率→成本(进价)比｜折扣→定价总额比</text>
  </g>`,
  "600px",
);

/** 3. 两集合与三集合容斥韦恩图 */
const svgVennDiagram = createSvgAsset(
  "sl-svg-venn",
  "两集合与三集合容斥韦恩图示意图：标注标准型与非标准型各区域",
  "容斥原理核心：看清题目给的是「两两交集（AB/BC/AC）」还是「仅满足两项（②）」，优先画图从最里层 ③ 向外填数",
  "0 0 600 220",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <!-- 左：两集合 -->
    <text x="150" y="24" text-anchor="middle" font-size="13" font-weight="700" fill="#1F2937">两集合容斥</text>
    <rect x="24" y="38" width="252" height="142" rx="8" fill="#FFFFFF" stroke="#CBD5E1"/>
    <circle cx="118" cy="109" r="52" fill="#4F46E5" fill-opacity="0.14" stroke="#4F46E5" stroke-width="1.6"/>
    <circle cx="182" cy="109" r="52" fill="#059669" fill-opacity="0.14" stroke="#059669" stroke-width="1.6"/>
    <text x="92" y="113" text-anchor="middle" font-size="12" font-weight="700" fill="#312E81">只 A</text>
    <text x="150" y="113" text-anchor="middle" font-size="12" font-weight="700" fill="#0F172A">A∩B</text>
    <text x="208" y="113" text-anchor="middle" font-size="12" font-weight="700" fill="#065F46">只 B</text>
    <text x="245" y="170" text-anchor="middle" font-size="10" fill="#64748B">都不：m</text>
    <text x="150" y="202" text-anchor="middle" font-size="11" font-weight="600" fill="#334155">总数 = A + B − A∩B + 都不</text>

    <!-- 右：三集合 -->
    <text x="450" y="24" text-anchor="middle" font-size="13" font-weight="700" fill="#1F2937">三集合容斥（①②③ 分层）</text>
    <rect x="324" y="38" width="252" height="142" rx="8" fill="#FFFFFF" stroke="#CBD5E1"/>
    <circle cx="426" cy="92" r="42" fill="#4F46E5" fill-opacity="0.13" stroke="#4F46E5" stroke-width="1.5"/>
    <circle cx="474" cy="92" r="42" fill="#059669" fill-opacity="0.13" stroke="#059669" stroke-width="1.5"/>
    <circle cx="450" cy="130" r="42" fill="#D97706" fill-opacity="0.13" stroke="#D97706" stroke-width="1.5"/>
    <text x="404" y="84" text-anchor="middle" font-size="11" font-weight="700" fill="#312E81">①A</text>
    <text x="496" y="84" text-anchor="middle" font-size="11" font-weight="700" fill="#065F46">①B</text>
    <text x="450" y="156" text-anchor="middle" font-size="11" font-weight="700" fill="#92400E">①C</text>
    <text x="450" y="84" text-anchor="middle" font-size="10" font-weight="700" fill="#0F172A">②</text>
    <text x="428" y="122" text-anchor="middle" font-size="10" font-weight="700" fill="#0F172A">②</text>
    <text x="472" y="122" text-anchor="middle" font-size="10" font-weight="700" fill="#0F172A">②</text>
    <text x="450" y="109" text-anchor="middle" font-size="11" font-weight="700" fill="#E11D48">③</text>
    <text x="546" y="170" text-anchor="middle" font-size="10" fill="#64748B">都不</text>
    <text x="450" y="202" text-anchor="middle" font-size="11" font-weight="600" fill="#334155">A+B+C = ① + 2×② + 3×③</text>
  </g>`,
  "600px",
);

/** 4. 直线相遇、追及与多次折返示意图 */
const svgLinearTravel = createSvgAsset(
  "sl-svg-linear-travel",
  "直线相遇、追及与两端出发多次折返相遇路程规律示意图",
  "直线行程两大核心：相遇用速度和、追及用速度差；两端出发第 n 次相遇合走 (2n−1)S，同端出发第 n 次相遇合走 2nS",
  "0 0 600 220",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <text x="300" y="24" text-anchor="middle" font-size="14" font-weight="700" fill="#1F2937">直线相遇、追及与两端多次折返规律</text>
    <!-- 相遇 -->
    <text x="36" y="58" font-size="12" font-weight="700" fill="#312E81">① 相向相遇</text>
    <line x1="130" y1="54" x2="540" y2="54" stroke="#94A3B8" stroke-width="2"/>
    <circle cx="130" cy="54" r="5" fill="#4F46E5"/>
    <circle cx="540" cy="54" r="5" fill="#059669"/>
    <circle cx="360" cy="54" r="5" fill="#E11D48"/>
    <line x1="140" y1="44" x2="345" y2="44" stroke="#4F46E5" stroke-width="2"/>
    <polygon points="348,44 340,40 340,48" fill="#4F46E5"/>
    <line x1="530" y1="44" x2="375" y2="44" stroke="#059669" stroke-width="2"/>
    <polygon points="372,44 380,40 380,48" fill="#059669"/>
    <text x="242" y="39" text-anchor="middle" font-size="10" fill="#4F46E5">v₁t</text>
    <text x="452" y="39" text-anchor="middle" font-size="10" fill="#059669">v₂t</text>
    <text x="335" y="73" text-anchor="middle" font-size="11" fill="#334155">路程和 S = (v₁ + v₂) × t</text>

    <!-- 追及 -->
    <text x="36" y="114" font-size="12" font-weight="700" fill="#92400E">② 同向追及</text>
    <line x1="130" y1="110" x2="540" y2="110" stroke="#94A3B8" stroke-width="2"/>
    <circle cx="130" cy="110" r="5" fill="#D97706"/>
    <circle cx="280" cy="110" r="5" fill="#059669"/>
    <circle cx="520" cy="110" r="5" fill="#E11D48"/>
    <line x1="130" y1="100" x2="280" y2="100" stroke="#E11D48" stroke-width="2" stroke-dasharray="4 3"/>
    <text x="205" y="95" text-anchor="middle" font-size="10" font-weight="700" fill="#E11D48">初始距 ΔS</text>
    <text x="335" y="129" text-anchor="middle" font-size="11" fill="#334155">路程差 ΔS = (v快 − v慢) × t</text>

    <!-- 多次折返 -->
    <rect x="34" y="146" width="532" height="58" rx="8" fill="#EEF2FF" stroke="#C7D2FE"/>
    <text x="300" y="168" text-anchor="middle" font-size="12" font-weight="700" fill="#312E81">③ 多次迎面相遇路程和公式（单人路程与总路程成正比）</text>
    <text x="300" y="190" text-anchor="middle" font-size="11" fill="#334155">两端同时出发：第 n 次相遇合走 (2n−1)S（1S, 3S, 5S…）｜同端同时出发：第 n 次合走 2nS（2S, 4S, 6S…）</text>
  </g>`,
  "600px",
);

/** 5. 环形跑道相遇与追及示意图 */
const svgCircularTravel = createSvgAsset(
  "sl-svg-circular-travel",
  "环形跑道同起点背向相遇与同向追及套圈示意图",
  "环形跑道铁律：同起点出发，背向第 n 次相遇合走 n 圈（nC = (v₁+v₂)t）；同向第 n 次追及多走 n 圈（nC = (v快−v慢)t）",
  "0 0 600 220",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <text x="300" y="24" text-anchor="middle" font-size="14" font-weight="700" fill="#1F2937">环形跑道：背向相遇 vs 同向套圈追及</text>
    <!-- 左圆：背向相遇 -->
    <circle cx="155" cy="112" r="56" fill="none" stroke="#94A3B8" stroke-width="4"/>
    <circle cx="155" cy="56" r="6" fill="#E11D48"/>
    <text x="155" y="45" text-anchor="middle" font-size="11" font-weight="700" fill="#E11D48">共同起点</text>
    <path d="M 164 57 A 56 56 0 0 1 210 105" fill="none" stroke="#4F46E5" stroke-width="2.5"/>
    <path d="M 146 57 A 56 56 0 0 0 100 105" fill="none" stroke="#059669" stroke-width="2.5"/>
    <text x="155" y="108" text-anchor="middle" font-size="12" font-weight="700" fill="#312E81">背向相遇</text>
    <text x="155" y="126" text-anchor="middle" font-size="11" fill="#334155">nC = (v₁ + v₂)t</text>
    <text x="155" y="192" text-anchor="middle" font-size="11" fill="#475569">每次相遇合走 1 圈周长 C</text>

    <!-- 右圆：同向追及 -->
    <circle cx="445" cy="112" r="56" fill="none" stroke="#94A3B8" stroke-width="4"/>
    <circle cx="445" cy="56" r="6" fill="#E11D48"/>
    <text x="445" y="45" text-anchor="middle" font-size="11" font-weight="700" fill="#E11D48">共同起点</text>
    <path d="M 454 57 A 56 56 0 0 1 500 112" fill="none" stroke="#D97706" stroke-width="2.5"/>
    <path d="M 454 64 A 49 49 0 0 1 486 90" fill="none" stroke="#059669" stroke-width="2.5"/>
    <text x="445" y="108" text-anchor="middle" font-size="12" font-weight="700" fill="#92400E">同向套圈追及</text>
    <text x="445" y="126" text-anchor="middle" font-size="11" fill="#334155">nC = (v快 − v慢)t</text>
    <text x="445" y="192" text-anchor="middle" font-size="11" fill="#475569">每次追上快者多走 1 圈周长 C</text>
  </g>`,
  "600px",
);

/** 6. 钟表追及模型图 */
const svgClockModel = createSvgAsset(
  "sl-svg-clock-model",
  "钟表追及模型示意图：分针每分钟 6 度、时针每分钟 0.5 度、相对速度 5.5 度/分",
  "钟表问题本质是环形追及：分针 6°/分、时针 0.5°/分、速度差 5.5°/分（=11/2 °/分），每重合一次间隔 720/11 ≈ 65.45 分",
  "0 0 600 220",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <circle cx="130" cy="112" r="76" fill="#FFFFFF" stroke="#334155" stroke-width="2.5"/>
    <text x="130" y="54" text-anchor="middle" font-size="12" font-weight="700" fill="#1F2937">12</text>
    <text x="190" y="116" text-anchor="middle" font-size="12" font-weight="700" fill="#1F2937">3</text>
    <text x="130" y="178" text-anchor="middle" font-size="12" font-weight="700" fill="#1F2937">6</text>
    <text x="70" y="116" text-anchor="middle" font-size="12" font-weight="700" fill="#1F2937">9</text>
    <line x1="130" y1="112" x2="165" y2="92" stroke="#D97706" stroke-width="4" stroke-linecap="round"/>
    <line x1="130" y1="112" x2="130" y2="60" stroke="#4F46E5" stroke-width="2.5" stroke-linecap="round"/>
    <circle cx="130" cy="112" r="4" fill="#1F2937"/>
    <text x="148" y="88" font-size="10" font-weight="700" fill="#E11D48">θ</text>

    <rect x="240" y="34" width="330" height="156" rx="10" fill="#F8FAFC" stroke="#CBD5E1"/>
    <text x="405" y="58" text-anchor="middle" font-size="13" font-weight="700" fill="#1F2937">钟表四大秒杀常数</text>
    <text x="260" y="84" font-size="12" fill="#312E81" font-weight="600">• 分针速度：6°/分钟（1 格 = 30°）</text>
    <text x="260" y="108" font-size="12" fill="#92400E" font-weight="600">• 时针速度：0.5°/分钟（1 小时走 30°）</text>
    <text x="260" y="132" font-size="12" fill="#E11D48" font-weight="700">• 追及速度差：5.5°/分钟（= 11/2 °/分）</text>
    <text x="260" y="156" font-size="12" fill="#065F46" font-weight="600">• 任意时刻夹角：θ = |30H − 5.5M|（>180°取 360°−θ）</text>
    <text x="260" y="178" font-size="11" fill="#475569">• 12 小时内：重合 11 次｜成 180° 11 次｜垂直 22 次</text>
  </g>`,
  "600px",
);

/** 7. 排列组合四大模型速览图 */
const svgPermModels = createSvgAsset(
  "sl-svg-perm-models",
  "排列组合四大核心模型速览图：捆绑、插空、隔板与错位重排",
  "排列组合秒判口诀：相邻捆绑算内部、不邻插空先排余、同素分堆用隔板、全不回位背错位（0,1,2,9,44）",
  "0 0 600 220",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <text x="300" y="24" text-anchor="middle" font-size="14" font-weight="700" fill="#1F2937">排列组合四大核心模型速查</text>
    <rect x="24" y="42" width="132" height="156" rx="8" fill="#EEF2FF" stroke="#4F46E5" stroke-width="1.4"/>
    <text x="90" y="64" text-anchor="middle" font-size="12" font-weight="700" fill="#312E81">① 捆绑法</text>
    <text x="90" y="84" text-anchor="middle" font-size="10" fill="#4338CA">触发：必须相邻</text>
    <rect x="44" y="96" width="48" height="24" rx="4" fill="#4F46E5" fill-opacity="0.18" stroke="#4F46E5"/>
    <text x="68" y="112" text-anchor="middle" font-size="11" font-weight="700" fill="#312E81">A B</text>
    <rect x="98" y="96" width="20" height="24" rx="4" fill="#FFFFFF" stroke="#94A3B8"/>
    <text x="108" y="112" text-anchor="middle" font-size="11" fill="#334155">C</text>
    <text x="90" y="146" text-anchor="middle" font-size="11" font-weight="700" fill="#1F2937">先捆再排×内部</text>
    <text x="90" y="166" text-anchor="middle" font-size="10" fill="#475569">A(整体) × A(内部)</text>

    <rect x="166" y="42" width="132" height="156" rx="8" fill="#ECFDF5" stroke="#059669" stroke-width="1.4"/>
    <text x="232" y="64" text-anchor="middle" font-size="12" font-weight="700" fill="#065F46">② 插空法</text>
    <text x="232" y="84" text-anchor="middle" font-size="10" fill="#047857">触发：互不相邻</text>
    <text x="232" y="112" text-anchor="middle" font-size="12" font-weight="700" fill="#059669">^ □ ^ □ ^ □ ^</text>
    <text x="232" y="146" text-anchor="middle" font-size="11" font-weight="700" fill="#1F2937">先排其余再插空</text>
    <text x="232" y="166" text-anchor="middle" font-size="10" fill="#475569">m 个主体 → m+1 空</text>

    <rect x="308" y="42" width="132" height="156" rx="8" fill="#FEF3C7" stroke="#D97706" stroke-width="1.4"/>
    <text x="374" y="64" text-anchor="middle" font-size="12" font-weight="700" fill="#92400E">③ 隔板法</text>
    <text x="374" y="84" text-anchor="middle" font-size="10" fill="#B45309">触发：同素分不同堆</text>
    <text x="374" y="112" text-anchor="middle" font-size="12" font-weight="700" fill="#D97706">○ ○ | ○ | ○ ○</text>
    <text x="374" y="146" text-anchor="middle" font-size="11" font-weight="700" fill="#1F2937">每人≥1：C(n−1,m−1)</text>
    <text x="374" y="166" text-anchor="middle" font-size="10" fill="#475569">可为0先借m｜≥k先发</text>

    <rect x="450" y="42" width="126" height="156" rx="8" fill="#FFF1F2" stroke="#E11D48" stroke-width="1.4"/>
    <text x="513" y="64" text-anchor="middle" font-size="12" font-weight="700" fill="#9F1239">④ 错位/环形</text>
    <text x="513" y="84" text-anchor="middle" font-size="10" fill="#BE123C">触发：全不回原位</text>
    <text x="513" y="108" text-anchor="middle" font-size="11" font-weight="700" fill="#E11D48">D₁=0  D₂=1</text>
    <text x="513" y="126" text-anchor="middle" font-size="11" font-weight="700" fill="#E11D48">D₃=2  D₄=9  D₅=44</text>
    <text x="513" y="152" text-anchor="middle" font-size="11" font-weight="700" fill="#1F2937">环形：A(n−1,n−1)</text>
    <text x="513" y="170" text-anchor="middle" font-size="10" fill="#475569">固定 1 人变直线</text>
  </g>`,
  "600px",
);

/** 8. 解直角三角形：常用勾股数与 30°/45°/60° 边长比 */
const svgRightTriangle = createSvgAsset(
  "sl-svg-right-triangle",
  "解直角三角形核心图：30-60-90与45-45-90特殊角边长比及高频勾股数",
  "几何长度提速器：看到 30°/45°/60°/120°/135° 立刻作高构造特殊直角三角形，直接套 1:√3:2 与 1:1:√2",
  "0 0 600 220",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <text x="300" y="24" text-anchor="middle" font-size="14" font-weight="700" fill="#1F2937">解直角三角形：特殊角比例与高频勾股数</text>
    <!-- 30-60-90 -->
    <polygon points="46,166 196,166 196,79" fill="#EEF2FF" stroke="#4F46E5" stroke-width="2"/>
    <rect x="184" y="154" width="12" height="12" fill="none" stroke="#4F46E5" stroke-width="1.3"/>
    <text x="74" y="158" font-size="11" fill="#4F46E5" font-weight="700">30°</text>
    <text x="172" y="106" font-size="11" fill="#4F46E5" font-weight="700">60°</text>
    <text x="121" y="184" text-anchor="middle" font-size="12" font-weight="700" fill="#312E81">√3</text>
    <text x="208" y="128" font-size="12" font-weight="700" fill="#312E81">1</text>
    <text x="108" y="116" font-size="12" font-weight="700" fill="#E11D48">2</text>

    <!-- 45-45-90 -->
    <polygon points="248,166 348,166 348,66" fill="#ECFDF5" stroke="#059669" stroke-width="2"/>
    <rect x="336" y="154" width="12" height="12" fill="none" stroke="#059669" stroke-width="1.3"/>
    <text x="266" y="158" font-size="11" fill="#059669" font-weight="700">45°</text>
    <text x="298" y="184" text-anchor="middle" font-size="12" font-weight="700" fill="#065F46">1</text>
    <text x="360" y="120" font-size="12" font-weight="700" fill="#065F46">1</text>
    <text x="282" y="110" font-size="12" font-weight="700" fill="#E11D48">√2</text>

    <!-- 勾股数表 -->
    <rect x="396" y="48" width="180" height="142" rx="8" fill="#FEF3C7" stroke="#D97706" stroke-width="1.4"/>
    <text x="486" y="70" text-anchor="middle" font-size="12" font-weight="700" fill="#92400E">必背六组勾股数</text>
    <text x="486" y="94" text-anchor="middle" font-size="12" font-weight="600" fill="#1F2937">(3, 4, 5) 及其倍数</text>
    <text x="486" y="114" text-anchor="middle" font-size="12" font-weight="600" fill="#1F2937">(5, 12, 13)</text>
    <text x="486" y="134" text-anchor="middle" font-size="12" font-weight="600" fill="#1F2937">(6, 8, 10) · (7, 24, 25)</text>
    <text x="486" y="154" text-anchor="middle" font-size="12" font-weight="600" fill="#1F2937">(8, 15, 17)</text>
    <text x="486" y="174" text-anchor="middle" font-size="11" fill="#B45309">120° 等腰边比 1 : 1 : √3</text>
  </g>`,
  "600px",
);

/** 9. 相似三角形 A/8 字模型 + 拉窗帘 + 蝴蝶定理示意图 */
const svgGeoSimilarityButterfly = createSvgAsset(
  "sl-svg-geo-sim-butterfly",
  "相似三角形A/8字模型、拉窗帘等积变形与任意四边形蝴蝶定理示意图",
  "平面几何三大秒杀模型：平行出相似（面积比=相似比²）、平行线间「拉窗帘」底高不变面积相等、任意四边形对角面积乘积 S₁×S₃ = S₂×S₄",
  "0 0 600 250",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <!-- A字相似 -->
    <text x="102" y="52" text-anchor="middle" font-size="12" font-weight="700" fill="#312E81">① 平行 A 字相似</text>
    <polygon points="102,70 42,194 162,194" fill="#EEF2FF" stroke="#4F46E5" stroke-width="1.8"/>
    <line x1="72" y1="132" x2="132" y2="132" stroke="#E11D48" stroke-width="2"/>
    <text x="102" y="124" text-anchor="middle" font-size="10" fill="#E11D48" font-weight="700">DE ∥ BC</text>
    <text x="102" y="220" text-anchor="middle" font-size="11" fill="#334155">边比 k → 面积比 k²</text>

    <!-- 拉窗帘 -->
    <text x="300" y="52" text-anchor="middle" font-size="12" font-weight="700" fill="#065F46">② 平行线拉窗帘</text>
    <line x1="216" y1="82" x2="384" y2="82" stroke="#059669" stroke-width="1.8" stroke-dasharray="4 3"/>
    <line x1="216" y1="194" x2="384" y2="194" stroke="#334155" stroke-width="1.8"/>
    <polygon points="248,194 346,194 276,82" fill="#059669" fill-opacity="0.16" stroke="#059669" stroke-width="1.6"/>
    <polygon points="248,194 346,194 356,82" fill="#D97706" fill-opacity="0.14" stroke="#D97706" stroke-width="1.5" stroke-dasharray="3 2"/>
    <text x="274" y="75" text-anchor="middle" font-size="10" font-weight="700" fill="#059669">P₁ → P₂</text>
    <text x="300" y="220" text-anchor="middle" font-size="11" fill="#334155">同底等高：S△P₁AB = S△P₂AB</text>

    <!-- 蝴蝶定理 -->
    <text x="488" y="52" text-anchor="middle" font-size="12" font-weight="700" fill="#9F1239">③ 四边形蝴蝶定理</text>
    <polygon points="444,86 552,86 574,194 422,194" fill="#FFF1F2" stroke="#E11D48" stroke-width="1.8"/>
    <line x1="444" y1="86" x2="574" y2="194" stroke="#E11D48" stroke-width="1.5"/>
    <line x1="552" y1="86" x2="422" y2="194" stroke="#E11D48" stroke-width="1.5"/>
    <text x="498" y="116" text-anchor="middle" font-size="11" font-weight="700" fill="#9F1239">S₁</text>
    <text x="532" y="142" text-anchor="middle" font-size="11" font-weight="700" fill="#312E81">S₂</text>
    <text x="498" y="176" text-anchor="middle" font-size="11" font-weight="700" fill="#9F1239">S₃</text>
    <text x="464" y="142" text-anchor="middle" font-size="11" font-weight="700" fill="#312E81">S₄</text>
    <text x="498" y="220" text-anchor="middle" font-size="11" fill="#334155">S₁×S₃ = S₂×S₄（梯形 S₂=S₄）</text>
  </g>`,
  "600px",
);

/** 10. 立体几何展开最短路径与相似立方比示意图 */
const svgSolidGeo = createSvgAsset(
  "sl-svg-solid-geo",
  "立体几何核心图：表面展开最短路径与立体相似平方/立方放缩规律",
  "立体几何两大必杀技：① 线长变为 k 倍 → 表面积变 k² 倍、体积变 k³ 倍；② 表面蚂蚁爬行最短距离 = 展开平面后连直线套勾股",
  "0 0 600 220",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <!-- 左：长方体展开最短 -->
    <text x="155" y="24" text-anchor="middle" font-size="13" font-weight="700" fill="#312E81">① 长方体表面展开最短路径</text>
    <rect x="44" y="54" width="110" height="80" fill="#EEF2FF" stroke="#4F46E5" stroke-width="1.8"/>
    <rect x="154" y="54" width="110" height="80" fill="#ECFDF5" stroke="#059669" stroke-width="1.8"/>
    <line x1="44" y1="134" x2="264" y2="54" stroke="#E11D48" stroke-width="2.4"/>
    <circle cx="44" cy="134" r="4.5" fill="#E11D48"/>
    <circle cx="264" cy="54" r="4.5" fill="#E11D48"/>
    <text x="36" y="148" font-size="11" font-weight="700" fill="#E11D48">A</text>
    <text x="268" y="50" font-size="11" font-weight="700" fill="#E11D48">B</text>
    <text x="99" y="150" text-anchor="middle" font-size="11" fill="#312E81">a</text>
    <text x="209" y="150" text-anchor="middle" font-size="11" fill="#065F46">b</text>
    <text x="274" y="98" font-size="11" fill="#334155">c</text>
    <text x="155" y="182" text-anchor="middle" font-size="11" font-weight="600" fill="#1F2937">最短 = √[(最短两棱和)² + 最长棱²]</text>

    <!-- 右：立体相似缩放 -->
    <text x="450" y="24" text-anchor="middle" font-size="13" font-weight="700" fill="#92400E">② 立体相似尺度定律</text>
    <rect x="330" y="48" width="242" height="142" rx="10" fill="#FEF3C7" stroke="#D97706" stroke-width="1.4"/>
    <text x="451" y="76" text-anchor="middle" font-size="12" font-weight="700" fill="#92400E">边长 / 半径 / 高 变为 k 倍</text>
    <text x="451" y="106" text-anchor="middle" font-size="12" font-weight="700" fill="#312E81">→ 表面积 / 侧面积 变为 k² 倍</text>
    <text x="451" y="136" text-anchor="middle" font-size="12" font-weight="700" fill="#E11D48">→ 体积 / 质量 变为 k³ 倍</text>
    <text x="451" y="168" text-anchor="middle" font-size="11" fill="#475569">例：圆锥水深 1/2 → 体积为 1/8；球截面 r²+d²=R²</text>
  </g>`,
  "600px",
);

/** 11. 广东 2026 四边形菜地蝴蝶定理真题配图 (c6-p2) */
const svgGd2026Quad = createSvgAsset(
  "sl-svg-gd2026-quad",
  "2026 广东省考四边形菜地沿对角线分为四个区域示意图",
  "考场口诀：四边形对角线分四区，直接列「青菜∶毛豆 = 番茄∶茄子」15 秒出解",
  "0 0 420 200",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <polygon points="88,36 312,48 354,166 56,158" fill="#ECFDF5" stroke="#059669" stroke-width="2"/>
    <line x1="88" y1="36" x2="354" y2="166" stroke="#334155" stroke-width="1.6"/>
    <line x1="312" y1="48" x2="56" y2="158" stroke="#334155" stroke-width="1.6"/>
    <text x="202" y="76" text-anchor="middle" font-size="12" font-weight="700" fill="#065F46">青菜</text>
    <text x="292" y="110" text-anchor="middle" font-size="12" font-weight="700" fill="#92400E">毛豆</text>
    <text x="206" y="144" text-anchor="middle" font-size="12" font-weight="700" fill="#312E81">茄子</text>
    <text x="118" y="106" text-anchor="middle" font-size="12" font-weight="700" fill="#E11D48">番茄</text>
    <text x="210" y="188" text-anchor="middle" font-size="11" fill="#475569">不规则四边形菜地沿对角线分为四区</text>
  </g>`,
  "420px",
);

/** 12. 勾股/解直角三角形典型几何真题配图模板集合（后续随第 6 篇按实际真题增补） */
const svgGeoRightFold = createSvgAsset(
  "sl-svg-geo-right-fold",
  "直角三角形与扇形割补典型示意图",
  "扇形割补与等积转化：遇到阴影曲线边界先看「扇形 ± 三角形」与 π 隔离消元",
  "0 0 420 200",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <rect x="130" y="34" width="140" height="120" fill="#FFFFFF" stroke="#334155" stroke-width="1.8"/>
    <path d="M 130 154 L 130 34 A 120 120 0 0 1 250 154 Z" fill="#4F46E5" fill-opacity="0.16" stroke="#4F46E5" stroke-width="1.8"/>
    <line x1="130" y1="34" x2="250" y2="154" stroke="#E11D48" stroke-width="1.6" stroke-dasharray="4 3"/>
    <text x="166" y="122" font-size="12" font-weight="700" fill="#312E81">扇形 − 三角形</text>
    <text x="210" y="182" text-anchor="middle" font-size="11" fill="#475569">弓形面积 = (n°/360°)πr² − S△</text>
  </g>`,
  "420px",
);

/** 13. 牛吃草动态净消耗示意图 */
const svgCowGrass = createSvgAsset(
  "sl-svg-cow-grass",
  "牛吃草模型示意图：原有草量 Y、草长速度 x 与牛吃速度 N 的净消耗关系",
  "牛吃草核心公式：Y = (N − x) × T（草长用减，草枯用加），代入两组 (N, T) 直接秒解草长速度 x 与原有量 Y",
  "0 0 600 190",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <text x="300" y="24" text-anchor="middle" font-size="14" font-weight="700" fill="#1F2937">牛吃草（检票口/抽水机）动态净消耗模型</text>
    <rect x="40" y="54" width="148" height="72" rx="8" fill="#ECFDF5" stroke="#059669" stroke-width="1.6"/>
    <text x="114" y="82" text-anchor="middle" font-size="13" font-weight="700" fill="#065F46">原有存量 Y</text>
    <text x="114" y="104" text-anchor="middle" font-size="11" fill="#047857">初始排队人数 / 原有草</text>

    <rect x="226" y="54" width="148" height="72" rx="8" fill="#EEF2FF" stroke="#4F46E5" stroke-width="1.6"/>
    <text x="300" y="82" text-anchor="middle" font-size="13" font-weight="700" fill="#312E81">+ 均匀新增 x/分</text>
    <text x="300" y="104" text-anchor="middle" font-size="11" fill="#4338CA">新来旅客 / 生长草量</text>

    <rect x="412" y="54" width="148" height="72" rx="8" fill="#FFF1F2" stroke="#E11D48" stroke-width="1.6"/>
    <text x="486" y="82" text-anchor="middle" font-size="13" font-weight="700" fill="#9F1239">− 匀速消耗 N/分</text>
    <text x="486" y="104" text-anchor="middle" font-size="11" fill="#BE123C">检票口数 / 吃草牛数</text>

    <text x="300" y="162" text-anchor="middle" font-size="13" font-weight="700" fill="#0F172A">核心等式：Y = (N − x) × T   ⇒   x = (N₁T₁ − N₂T₂) ÷ (T₁ − T₂)</text>
  </g>`,
  "600px",
);

/** 14. 等差数列对称中项求和图 */
const svgArithmeticSeq = createSvgAsset(
  "sl-svg-arithmetic-seq",
  "等差数列对称配对与中项求和示意图",
  "等差数列核心口诀：奇数项直接「中项 × 项数」秒算总和；任意两项下标和相等则数值和相等（aₘ+aₙ = aₚ+a_q）",
  "0 0 600 185",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <text x="300" y="24" text-anchor="middle" font-size="14" font-weight="700" fill="#1F2937">等差数列：对称配对与中项秒杀求和</text>
    <rect x="52" y="56" width="66" height="40" rx="6" fill="#EEF2FF" stroke="#4F46E5"/>
    <text x="85" y="81" text-anchor="middle" font-size="13" font-weight="700" fill="#312E81">a₁</text>
    <rect x="148" y="56" width="66" height="40" rx="6" fill="#EEF2FF" stroke="#4F46E5"/>
    <text x="181" y="81" text-anchor="middle" font-size="13" font-weight="700" fill="#312E81">a₂</text>
    <rect x="267" y="50" width="66" height="52" rx="8" fill="#FEF3C7" stroke="#D97706" stroke-width="2"/>
    <text x="300" y="74" text-anchor="middle" font-size="13" font-weight="700" fill="#92400E">a中</text>
    <text x="300" y="92" text-anchor="middle" font-size="10" fill="#B45309">平均数</text>
    <rect x="386" y="56" width="66" height="40" rx="6" fill="#EEF2FF" stroke="#4F46E5"/>
    <text x="419" y="81" text-anchor="middle" font-size="13" font-weight="700" fill="#312E81">aₙ₋₁</text>
    <rect x="482" y="56" width="66" height="40" rx="6" fill="#EEF2FF" stroke="#4F46E5"/>
    <text x="515" y="81" text-anchor="middle" font-size="13" font-weight="700" fill="#312E81">aₙ</text>

    <path d="M 85 96 Q 300 138 515 96" fill="none" stroke="#E11D48" stroke-width="1.5" stroke-dasharray="4 3"/>
    <path d="M 181 96 Q 300 124 419 96" fill="none" stroke="#059669" stroke-width="1.5"/>
    <text x="300" y="156" text-anchor="middle" font-size="12" font-weight="700" fill="#0F172A">Sₙ = n × (a₁ + aₙ) / 2 = n × a中（n 为奇数时 Sₙ 必被 n 整除！）</text>
  </g>`,
  "600px",
);

/** 15. 溶液反复稀释与混合图 */
const svgSolutionDilute = createSvgAsset(
  "sl-svg-solution-dilute",
  "溶液反复倒出再加满水稀释公式示意图",
  "溶液反复操作口诀：每次倒出 a 升再加满水，溶质按 (1 − a/V) 等比衰减，操作 n 次后浓度 Cₙ = C₀ × (1 − a/V)ⁿ",
  "0 0 600 185",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <text x="300" y="24" text-anchor="middle" font-size="14" font-weight="700" fill="#1F2937">溶液反复倒出加满水：等比衰减模型</text>
    <rect x="42" y="52" width="118" height="72" rx="8" fill="#EEF2FF" stroke="#4F46E5" stroke-width="1.6"/>
    <text x="101" y="82" text-anchor="middle" font-size="13" font-weight="700" fill="#312E81">初始浓度 C₀</text>
    <text x="101" y="104" text-anchor="middle" font-size="11" fill="#4338CA">总溶液 V</text>

    <line x1="166" y1="88" x2="226" y2="88" stroke="#64748B" stroke-width="2"/>
    <polygon points="228,88 220,84 220,92" fill="#64748B"/>
    <text x="196" y="78" text-anchor="middle" font-size="10" font-weight="700" fill="#E11D48">×(1−a/V)</text>

    <rect x="234" y="52" width="132" height="72" rx="8" fill="#ECFDF5" stroke="#059669" stroke-width="1.6"/>
    <text x="300" y="82" text-anchor="middle" font-size="13" font-weight="700" fill="#065F46">第 1 次后 C₁</text>
    <text x="300" y="104" text-anchor="middle" font-size="11" fill="#047857">C₀(1 − a/V)</text>

    <line x1="372" y1="88" x2="432" y2="88" stroke="#64748B" stroke-width="2"/>
    <polygon points="434,88 426,84 426,92" fill="#64748B"/>
    <text x="402" y="78" text-anchor="middle" font-size="10" font-weight="700" fill="#E11D48">重复 n 次</text>

    <rect x="440" y="52" width="124" height="72" rx="8" fill="#FEF3C7" stroke="#D97706" stroke-width="1.6"/>
    <text x="502" y="82" text-anchor="middle" font-size="13" font-weight="700" fill="#92400E">第 n 次后 Cₙ</text>
    <text x="502" y="104" text-anchor="middle" font-size="11" fill="#B45309">C₀(1 − a/V)ⁿ</text>

    <text x="300" y="158" text-anchor="middle" font-size="11" fill="#475569">蒸发/加水只改溶剂不改溶质；等量互换两杯浓度相等 ⇒ 交换量 = m₁m₂/(m₁+m₂)</text>
  </g>`,
  "600px",
);

/** 16. 植树与方阵计数模型图 */
const svgTreeSquare = createSvgAsset(
  "sl-svg-tree-square",
  "植树问题（两端植树、环形植树）与实心/空心方阵核心公式示意图",
  "计数模型秒记：线性两端植树 棵数=段数+1，环形植树 棵数=段数；方阵每向外一层多 8 人，最外层 = 4(N−1)",
  "0 0 600 190",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <rect x="28" y="28" width="260" height="136" rx="8" fill="#ECFDF5" stroke="#059669" stroke-width="1.4"/>
    <text x="158" y="52" text-anchor="middle" font-size="13" font-weight="700" fill="#065F46">植树与楼层/剪绳模型</text>
    <text x="44" y="80" font-size="11" fill="#1F2937">• 两端都植（楼间）：棵数 = L÷d + 1</text>
    <text x="44" y="102" font-size="11" fill="#1F2937">• 环形/单端植树：棵数 = L÷d</text>
    <text x="44" y="124" font-size="11" fill="#1F2937">• 两端都不植（锯木）：棵数 = L÷d − 1</text>
    <text x="44" y="146" font-size="11" font-weight="700" fill="#059669">• 两侧植树结果别忘 × 2！</text>

    <rect x="312" y="28" width="260" height="136" rx="8" fill="#EEF2FF" stroke="#4F46E5" stroke-width="1.4"/>
    <text x="442" y="52" text-anchor="middle" font-size="13" font-weight="700" fill="#312E81">N 阶方阵四大性质</text>
    <text x="328" y="80" font-size="11" fill="#1F2937">• 实心总人数 = N²</text>
    <text x="328" y="102" font-size="11" fill="#1F2937">• 最外层人数 = 4N − 4 = 4(N − 1)</text>
    <text x="328" y="124" font-size="11" fill="#1F2937">• 相邻两层差 8 人（每边差 2 人）</text>
    <text x="328" y="146" font-size="11" font-weight="700" fill="#4F46E5">• K 层空心方阵 = 4K(N − K)</text>
  </g>`,
  "600px",
);

/** 17. 广东 2022 梯形堆叠管材真题配图 (c7-p1) */
const svgGd2022Pipes = createSvgAsset(
  "sl-svg-gd2022-pipes",
  "2022 广东省考梯形堆叠管材示意图：每层比上一层多 1 根",
  "梯形堆叠管材本质是公差 d = 1 的等差数列：少了 3 层余 10 层 ⇒ 原有 13 层，总根数 = 13 × 中项 a₇",
  "0 0 380 185",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <!-- 顶层 4 个圆示意（公差 d=1） -->
    <g fill="#EEF2FF" stroke="#4F46E5" stroke-width="1.6">
      <circle cx="154" cy="40" r="12"/><circle cx="178" cy="40" r="12"/><circle cx="202" cy="40" r="12"/><circle cx="226" cy="40" r="12"/>
      <circle cx="142" cy="61" r="12"/><circle cx="166" cy="61" r="12"/><circle cx="190" cy="61" r="12"/><circle cx="214" cy="61" r="12"/><circle cx="238" cy="61" r="12"/>
      <circle cx="130" cy="82" r="12"/><circle cx="154" cy="82" r="12"/><circle cx="178" cy="82" r="12"/><circle cx="202" cy="82" r="12"/><circle cx="226" cy="82" r="12"/><circle cx="250" cy="82" r="12"/>
    </g>
    <text x="190" y="112" text-anchor="middle" font-size="14" font-weight="700" fill="#64748B">……</text>
    <g fill="#ECFDF5" stroke="#059669" stroke-width="1.6">
      <circle cx="106" cy="134" r="12"/><circle cx="130" cy="134" r="12"/><circle cx="154" cy="134" r="12"/><circle cx="178" cy="134" r="12"/><circle cx="202" cy="134" r="12"/><circle cx="226" cy="134" r="12"/><circle cx="250" cy="134" r="12"/><circle cx="274" cy="134" r="12"/>
    </g>
    <text x="306" y="64" font-size="11" font-weight="700" fill="#E11D48">顶 3 层搬空</text>
    <text x="306" y="138" font-size="11" font-weight="700" fill="#059669">余下各层递减</text>
    <text x="190" y="170" text-anchor="middle" font-size="11" fill="#475569">管材按梯形逐层堆叠，每层比上层多 1 根</text>
  </g>`,
  "380px",
);

/** 18. 比例统一不变量三路对齐图 (c1-p3) */
const svgRatioUnify = createSvgAsset(
  "sl-svg-ratio-unify",
  "比例份数法统一不变量的三种核心情形：单量不变、总量不变、差值不变",
  "多组比例串联口诀：先抓变化前后绝对不变的锚点，统一为最小公倍数后直接读差值份数",
  "0 0 600 190",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <text x="300" y="24" text-anchor="middle" font-size="13.5" font-weight="700" fill="#1F2937">比例份数法 · 统一不变量三路破题图</text>
    <rect x="20" y="42" width="176" height="130" rx="10" fill="#EEF2FF" stroke="#4F46E5" stroke-width="1.4"/>
    <text x="108" y="66" text-anchor="middle" font-size="12" font-weight="700" fill="#312E81">① 单量不变</text>
    <text x="108" y="90" text-anchor="middle" font-size="11" fill="#334155">只补招女生 / 只加水</text>
    <text x="108" y="114" text-anchor="middle" font-size="11.5" font-weight="700" fill="#4F46E5">锚点：男生 / 溶质不变</text>
    <text x="108" y="140" text-anchor="middle" font-size="10.5" fill="#475569">例 2∶3 → 4∶7</text>
    <text x="108" y="158" text-anchor="middle" font-size="10.5" fill="#059669">化为 4∶6 → 4∶7（增 1 份）</text>

    <rect x="212" y="42" width="176" height="130" rx="10" fill="#ECFDF5" stroke="#059669" stroke-width="1.4"/>
    <text x="300" y="66" text-anchor="middle" font-size="12" font-weight="700" fill="#065F46">② 总量不变</text>
    <text x="300" y="90" text-anchor="middle" font-size="11" fill="#334155">内部调动 / 互相给钱</text>
    <text x="300" y="114" text-anchor="middle" font-size="11.5" font-weight="700" fill="#059669">锚点：总份数之和不变</text>
    <text x="300" y="140" text-anchor="middle" font-size="10.5" fill="#475569">例 5∶3∶3(11) → 1∶1∶1(3)</text>
    <text x="300" y="158" text-anchor="middle" font-size="10.5" fill="#059669">统一 33 份：15∶9∶9 → 11∶11∶11</text>

    <rect x="404" y="42" width="176" height="130" rx="10" fill="#FEF3C7" stroke="#D97706" stroke-width="1.4"/>
    <text x="492" y="66" text-anchor="middle" font-size="12" font-weight="700" fill="#92400E">③ 差值不变</text>
    <text x="492" y="90" text-anchor="middle" font-size="11" fill="#334155">同增同减 / 年龄增长</text>
    <text x="492" y="114" text-anchor="middle" font-size="11.5" font-weight="700" fill="#D97706">锚点：两量份数差不变</text>
    <text x="492" y="140" text-anchor="middle" font-size="10.5" fill="#475569">例 3∶5(差2) → 4∶7(差3)</text>
    <text x="492" y="158" text-anchor="middle" font-size="10.5" fill="#059669">统一差 6：9∶15 → 8∶14（同减1）</text>
  </g>`,
  "600px",
);

/** 19. 工程问题三大赋值法与效率条形图 (c3-p1) */
const svgWorkAssign = createSvgAsset(
  "sl-svg-work-assign",
  "工程问题三大题型赋值路径图：完工时间型赋总量、效率比例型赋效率、给具体量设方程",
  "工程问题读题 3 秒定型：见多个完工时间赋公倍总量，见效率倍数直接赋最简整数比",
  "0 0 600 195",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <text x="300" y="24" text-anchor="middle" font-size="13.5" font-weight="700" fill="#1F2937">工程问题三大题型 · 3 秒赋值决策图</text>
    <rect x="20" y="42" width="176" height="136" rx="10" fill="#EEF2FF" stroke="#4F46E5" stroke-width="1.4"/>
    <text x="108" y="65" text-anchor="middle" font-size="12" font-weight="700" fill="#312E81">① 给定完工时间型</text>
    <text x="108" y="88" text-anchor="middle" font-size="10.5" fill="#334155">甲独做 10 天、乙独做 15 天</text>
    <rect x="36" y="102" width="144" height="22" rx="5" fill="#4F46E5"/>
    <text x="108" y="117" text-anchor="middle" font-size="11" font-weight="700" fill="#FFFFFF">赋 W = lcm(10,15) = 30</text>
    <text x="108" y="146" text-anchor="middle" font-size="11" fill="#312E81">⇒ p甲 = 3，p乙 = 2</text>
    <text x="108" y="166" text-anchor="middle" font-size="10.5" fill="#059669">合作 t = 30 ÷ (3+2) = 6 天</text>

    <rect x="212" y="42" width="176" height="136" rx="10" fill="#ECFDF5" stroke="#059669" stroke-width="1.4"/>
    <text x="300" y="65" text-anchor="middle" font-size="12" font-weight="700" fill="#065F46">② 给定效率比例型</text>
    <text x="300" y="88" text-anchor="middle" font-size="10.5" fill="#334155">甲效率比乙高 25%（5∶4）</text>
    <rect x="228" y="102" width="144" height="22" rx="5" fill="#059669"/>
    <text x="300" y="117" text-anchor="middle" font-size="11" font-weight="700" fill="#FFFFFF">直接赋 p甲 = 5，p乙 = 4</text>
    <text x="300" y="146" text-anchor="middle" font-size="11" fill="#065F46">按合作天数反算总量 W</text>
    <text x="300" y="166" text-anchor="middle" font-size="10.5" fill="#059669">含「同效率人数」赋每人 = 1</text>

    <rect x="404" y="42" width="176" height="136" rx="10" fill="#FEF3C7" stroke="#D97706" stroke-width="1.4"/>
    <text x="492" y="65" text-anchor="middle" font-size="12" font-weight="700" fill="#92400E">③ 给定具体单位量</text>
    <text x="492" y="88" text-anchor="middle" font-size="10.5" fill="#334155">甲每天多做 12 件 / 总 300 个</text>
    <rect x="420" y="102" width="144" height="22" rx="5" fill="#D97706"/>
    <text x="492" y="117" text-anchor="middle" font-size="11" font-weight="700" fill="#FFFFFF">设效率 x 列方程 / 比例份数</text>
    <text x="492" y="146" text-anchor="middle" font-size="11" fill="#92400E">严禁再乱赋总量冲突</text>
    <text x="492" y="166" text-anchor="middle" font-size="10.5" fill="#475569">优先用 W = p×t 比例秒推</text>
  </g>`,
  "600px",
);

/** 20. 普通行程等路程/等时间比例转化线段图 (c4-p1) */
const svgTravelRatio = createSvgAsset(
  "sl-svg-travel-ratio",
  "普通行程中 S 一定速度时间反比、t 一定路程速度正比与等路程平均速度图解",
  "行程比例铁律：提速/减速走同一段路用反比（差份数对时间差）；同时出发相遇看正比（路程比 = 速度比）",
  "0 0 600 195",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <text x="300" y="24" text-anchor="middle" font-size="13.5" font-weight="700" fill="#1F2937">普通行程 · 比例法双模型线段对比</text>
    <!-- 左：S一定 -->
    <rect x="20" y="42" width="272" height="136" rx="10" fill="#EEF2FF" stroke="#4F46E5" stroke-width="1.4"/>
    <text x="156" y="64" text-anchor="middle" font-size="12" font-weight="700" fill="#312E81">① 路程 S 一定：v₁∶v₂ = t₂∶t₁（反比）</text>
    <line x1="44" y1="92" x2="268" y2="92" stroke="#4F46E5" stroke-width="3"/>
    <circle cx="44" cy="92" r="4" fill="#4F46E5"/><circle cx="268" cy="92" r="4" fill="#4F46E5"/>
    <text x="156" y="84" text-anchor="middle" font-size="10.5" fill="#312E81">同一段路 S（提速 25% ⇒ v原∶v现 = 4∶5）</text>
    <text x="156" y="116" text-anchor="middle" font-size="11.5" font-weight="700" fill="#E11D48">⇒ 时间比 t原∶t现 = 5∶4（早到 1 份！）</text>
    <text x="156" y="140" text-anchor="middle" font-size="10.5" fill="#475569">若早到 12 分钟 ⇒ 1 份 = 12 分 ⇒ 原用 60 分</text>
    <text x="156" y="162" text-anchor="middle" font-size="10.5" font-weight="700" fill="#059669">等路程往返平均速度：v̄ = 2v₁v₂ / (v₁+v₂)</text>

    <!-- 右：t一定 -->
    <rect x="308" y="42" width="272" height="136" rx="10" fill="#ECFDF5" stroke="#059669" stroke-width="1.4"/>
    <text x="444" y="64" text-anchor="middle" font-size="12" font-weight="700" fill="#065F46">② 时间 t 一定：S₁∶S₂ = v₁∶v₂（正比）</text>
    <line x1="332" y1="92" x2="492" y2="92" stroke="#059669" stroke-width="3.5"/>
    <line x1="492" y1="92" x2="556" y2="92" stroke="#D97706" stroke-width="3.5"/>
    <circle cx="492" cy="92" r="5" fill="#E11D48"/>
    <text x="412" y="84" text-anchor="middle" font-size="10.5" font-weight="700" fill="#065F46">甲 S₁（5 份）</text>
    <text x="524" y="84" text-anchor="middle" font-size="10.5" font-weight="700" fill="#92400E">乙 S₂（2 份）</text>
    <text x="444" y="116" text-anchor="middle" font-size="11.5" font-weight="700" fill="#065F46">同时间相遇：路程差 (5−2)=3 份 = 2×距中点</text>
    <text x="444" y="140" text-anchor="middle" font-size="10.5" fill="#475569">全程共 5+2 = 7 份，直接口算全长免设未知数</text>
    <text x="444" y="162" text-anchor="middle" font-size="10.5" font-weight="700" fill="#4F46E5">高频：中点相遇偏移 d ⇒ 路程差 = 2d！</text>
  </g>`,
  "600px",
);

/** 21. 三集合容斥标准型 vs 非标准型重叠层数对比图 (c2-p5) */
const svgVennThreeCompare = createSvgAsset(
  "sl-svg-venn-three-compare",
  "三集合容斥标准型与非标准型重叠层数对比示意图",
  "核心区分：两两交（AB/BC/AC）覆盖中心 3 次，最后要 +ABC；仅两项不覆盖中心，最后必须 −2×ABC",
  "0 0 600 205",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <text x="300" y="22" text-anchor="middle" font-size="13.5" font-weight="700" fill="#1F2937">三集合容斥核心陷阱 · 为什么一个 +ABC、一个 −2×ABC？</text>
    <!-- 左：标准型 -->
    <rect x="20" y="38" width="270" height="152" rx="10" fill="#EEF2FF" stroke="#4F46E5" stroke-width="1.4"/>
    <text x="155" y="58" text-anchor="middle" font-size="12" font-weight="700" fill="#312E81">① 标准型（给两两交 AB, BC, AC）</text>
    <circle cx="155" cy="96" r="28" fill="#4F46E5" fill-opacity="0.16" stroke="#4F46E5" stroke-width="1.6"/>
    <circle cx="136" cy="126" r="28" fill="#059669" fill-opacity="0.16" stroke="#059669" stroke-width="1.6"/>
    <circle cx="174" cy="126" r="28" fill="#D97706" fill-opacity="0.16" stroke="#D97706" stroke-width="1.6"/>
    <text x="155" y="119" text-anchor="middle" font-size="10.5" font-weight="700" fill="#E11D48">3−3=0</text>
    <text x="155" y="170" text-anchor="middle" font-size="11" font-weight="700" fill="#312E81">中心被减空 ⇒ 最后补 +1×ABC</text>
    <text x="155" y="185" text-anchor="middle" font-size="10" fill="#475569">I = A+B+C − (AB+BC+AC) + ABC + 都不</text>

    <!-- 右：非标准型 -->
    <rect x="310" y="38" width="270" height="152" rx="10" fill="#FEF3C7" stroke="#D97706" stroke-width="1.4"/>
    <text x="445" y="58" text-anchor="middle" font-size="12" font-weight="700" fill="#92400E">② 非标准型（给「仅两项」总数）</text>
    <circle cx="445" cy="96" r="28" fill="#4F46E5" fill-opacity="0.16" stroke="#4F46E5" stroke-width="1.6"/>
    <circle cx="426" cy="126" r="28" fill="#059669" fill-opacity="0.16" stroke="#059669" stroke-width="1.6"/>
    <circle cx="464" cy="126" r="28" fill="#D97706" fill-opacity="0.16" stroke="#D97706" stroke-width="1.6"/>
    <text x="445" y="119" text-anchor="middle" font-size="10.5" font-weight="700" fill="#E11D48">叠 3 层</text>
    <text x="445" y="170" text-anchor="middle" font-size="11" font-weight="700" fill="#E11D48">仅两项未扣中心 ⇒ 必须 −2×ABC</text>
    <text x="445" y="185" text-anchor="middle" font-size="10" fill="#475569">I = A+B+C − 仅两项 − 2×ABC + 都不</text>
  </g>`,
  "600px",
);

/** 22. 古典概率定位法圆桌与分组示意图 (c5-p4) */
const svgProbLocate = createSvgAsset(
  "sl-svg-prob-locate",
  "古典概率定位法两类高频模型：圆桌相邻锁定与均匀分组锁定",
  "定位法口诀：求两人「相邻 / 同排 / 同组」概率，先固定第一人，直接用「剩余合法位 ÷ 剩余总位」1 秒出答案",
  "0 0 600 190",
  `
  <g font-family="system-ui, -apple-system, sans-serif">
    <text x="300" y="22" text-anchor="middle" font-size="13.5" font-weight="700" fill="#1F2937">古典概率第一神技 · 定位法 5 秒秒杀图解</text>
    <!-- 左：圆桌 -->
    <rect x="20" y="38" width="272" height="138" rx="10" fill="#EEF2FF" stroke="#4F46E5" stroke-width="1.4"/>
    <text x="156" y="58" text-anchor="middle" font-size="11.5" font-weight="700" fill="#312E81">① 圆桌相邻（以 8 人为例）</text>
    <circle cx="110" cy="116" r="32" fill="#FFFFFF" stroke="#94A3B8" stroke-width="1.6"/>
    <circle cx="110" cy="74" r="9" fill="#4F46E5"/><text x="110" y="77.5" text-anchor="middle" font-size="9" font-weight="700" fill="#FFFFFF">甲</text>
    <circle cx="140" cy="86" r="8" fill="#059669"/><text x="140" y="89.5" text-anchor="middle" font-size="8.5" font-weight="700" fill="#FFFFFF">可</text>
    <circle cx="80" cy="86" r="8" fill="#059669"/><text x="80" y="89.5" text-anchor="middle" font-size="8.5" font-weight="700" fill="#FFFFFF">可</text>
    <circle cx="152" cy="116" r="7" fill="#E2E8F0"/><circle cx="68" cy="116" r="7" fill="#E2E8F0"/>
    <circle cx="140" cy="146" r="7" fill="#E2E8F0"/><circle cx="80" cy="146" r="7" fill="#E2E8F0"/>
    <circle cx="110" cy="158" r="7" fill="#E2E8F0"/>
    <text x="224" y="102" text-anchor="middle" font-size="11" fill="#334155">固定甲后余 7 座</text>
    <text x="224" y="122" text-anchor="middle" font-size="11" fill="#059669">左右紧邻仅 2 座</text>
    <text x="224" y="146" text-anchor="middle" font-size="13" font-weight="700" fill="#4F46E5">P = 2 / 7</text>

    <!-- 右：均匀分组 -->
    <rect x="308" y="38" width="272" height="138" rx="10" fill="#ECFDF5" stroke="#059669" stroke-width="1.4"/>
    <text x="444" y="58" text-anchor="middle" font-size="11.5" font-weight="700" fill="#065F46">② 均匀分组同组（12 人分 3 组×4 人）</text>
    <rect x="326" y="74" width="68" height="36" rx="6" fill="#FFFFFF" stroke="#059669" stroke-width="1.6"/>
    <text x="360" y="96" text-anchor="middle" font-size="10.5" font-weight="700" fill="#059669">甲 + 3 空位</text>
    <rect x="410" y="74" width="68" height="36" rx="6" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.4"/>
    <text x="444" y="96" text-anchor="middle" font-size="10.5" fill="#64748B">4 空位</text>
    <rect x="494" y="74" width="68" height="36" rx="6" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.4"/>
    <text x="528" y="96" text-anchor="middle" font-size="10.5" fill="#64748B">4 空位</text>
    <text x="444" y="134" text-anchor="middle" font-size="11" fill="#334155">固定甲在第 1 组 ⇒ 全场余 11 空位，同组剩 3 空位</text>
    <text x="444" y="158" text-anchor="middle" font-size="13" font-weight="700" fill="#059669">P = (4 − 1) / (12 − 1) = 3 / 11</text>
  </g>`,
  "600px",
);

export const SL_SVG = {
  ...SL_GEO_SVG,
  examStrategy: svgExamStrategy.media,
  crossMethod: svgCrossMethod.media,
  vennDiagram: svgVennDiagram.media,
  linearTravel: svgLinearTravel.media,
  circularTravel: svgCircularTravel.media,
  clockModel: svgClockModel.media,
  permModels: svgPermModels.media,
  rightTriangle: svgRightTriangle.media,
  geoSimButterfly: svgGeoSimilarityButterfly.media,
  solidGeo: svgSolidGeo.media,
  gd2026Quad: svgGd2026Quad.media,
  geoRightFold: svgGeoRightFold.media,
  cowGrass: svgCowGrass.media,
  arithmeticSeq: svgArithmeticSeq.media,
  solutionDilute: svgSolutionDilute.media,
  treeSquare: svgTreeSquare.media,
  gd2022Pipes: svgGd2022Pipes.media,
  ratioUnify: svgRatioUnify.media,
  workAssign: svgWorkAssign.media,
  travelRatio: svgTravelRatio.media,
  vennThreeCompare: svgVennThreeCompare.media,
  probLocate: svgProbLocate.media,
} as const;

export const SHULIANG_SVG_ASSETS: readonly ShuliangSvgAsset[] = [
  ...SHULIANG_GEO_SVG_ASSETS,
  svgExamStrategy.asset,
  svgCrossMethod.asset,
  svgVennDiagram.asset,
  svgLinearTravel.asset,
  svgCircularTravel.asset,
  svgClockModel.asset,
  svgPermModels.asset,
  svgRightTriangle.asset,
  svgGeoSimilarityButterfly.asset,
  svgSolidGeo.asset,
  svgGd2026Quad.asset,
  svgGeoRightFold.asset,
  svgCowGrass.asset,
  svgArithmeticSeq.asset,
  svgSolutionDilute.asset,
  svgTreeSquare.asset,
  svgGd2022Pipes.asset,
  svgRatioUnify.asset,
  svgWorkAssign.asset,
  svgTravelRatio.asset,
  svgVennThreeCompare.asset,
  svgProbLocate.asset,
];

export type { RawMedia };
