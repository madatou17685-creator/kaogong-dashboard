import { pickMethodBlock } from "../helpers.ts";
import type { ShenlunLesson } from "../types.ts";

const ALL_EXAMS = ["guokao", "jiangsu-a", "zhejiang-a", "guangdong"] as const;

/**
 * 篇 06 · 申论大作文（16–21）
 * 整题 4 步拆解 + 第 4 步聚焦本讲核心板块亲手写透
 */
export const P6_ESSAY_LESSONS: readonly ShenlunLesson[] = [
  {
    slug: "sl-16-essay-thesis",
    order: 16,
    code: "16",
    trackId: "essay",
    title: "审题判型与立意红线（单 / 双 / 多主题）",
    shortTitle: "大作文审题立意",
    subtitle: "四档评分红线 · 单/双 AB·ABC/多主题判别 · 标题与首段总论点严格同向",
    durationMin: 10,
    mantra: "立意不跑题先锁二类以上；单双多主题先定逻辑关系，题干原词必须进标题和总论点。",
    triggerCard: {
      summary:
        "大作文占 40–50 分定生死，第一关永远是「绝不跑题、不漏关键词」：先判清主题类型（单 / 双 AB / 双 ABC / 多主题），让标题与第一段末句总论点严格同向咬合。",
      signals: [
        "单主题（1 个核心词）：注意区分“大背景词”与“核心对策词”（如「数字时代」是背景，「公平竞争」才是单主题核心）。",
        "双主题 AB / 双主题 ABC（A、B 共同促进 C）：标题和总论点必须同时保住全部核心关键词，不可只写一半！",
        "多主题（≥3 词，如《梦想、创新、实干》）：并列有机统筹，缺动词时用比喻词组串联。",
        "近取原则：优先选用离题干“主题 / 画线句”最近的规范原词，宁窄勿宽，防止立意漂移。",
      ],
      redLines: [
        "遇到双主题/思辨题只抓一半关键词丢掉另一半，极易跌入三类甚至四类跑题！",
        "标题和第一段末句的总论点各说各话，阅卷人 5 秒扫视抓不到中心思想。",
      ],
    },
    teachBlocks: [
      pickMethodBlock("m10-table-tiers", "一、评分四档红线：先保不跑题，再冲一类文"),
      pickMethodBlock("m10-compare", "二、双主题分水岭：AB 互动型 vs ABC 共促型"),
      pickMethodBlock("m10-callout", "三、防过度解读：遇到单主题别强行硬凑双主题"),
    ],
    guidedExample: {
      questionKey: "guangdong-xianzhen-2026/q3",
      kind: "essay",
      essayFocusSection: "thesis",
      focusNote:
        "带练 2026 广东县镇 Q3 完整真卷（典型双主题 ABC：绿美广东生态建设 A → 长远发展 B + 民生福祉 C）：先跟学立意判型与骨架拆解，再亲手拟出绝不跑题的克制标题与总论点。",
      writeTaskTitle: "第 4 步聚焦写透：拟定本题「克制政论标题 + 总论点句」",
      writeTaskPrompt:
        "锁死「绿美广东生态建设」「长远发展」「民生福祉」核心关系，拒用“以XX为笔绘就画卷”套壳，亲手写出 1 个克制标题和 1 句开头尾句总论点（合计 ≤90 字）。",
      writeTargetChars: 90,
      writePlaceholder: "标题：\n总论点：唯有……，方能……",
    },
    practiceKeys: ["guangdong-shishi-2026/q3", "zhejiang-a-2021/q3"],
    linkedArsenalIds: ["yd-t-01", "yd-t-02"],
    cheatsheetTabId: "essay-skeleton",
    highFreqFor: ALL_EXAMS,
    errorCauses: ["thesis-drift", "audit-drift"],
    sourceNote: "融合大作文四档评分红线、单/双/多主题破题法与 2026 广东县镇 Q3 完整真卷带练。",
  },
  {
    slug: "sl-17-essay-opening",
    order: 17,
    code: "17",
    trackId: "essay",
    title: "标题拟定与三步稳入题开头（5–7 行稳写）",
    shortTitle: "标题与克制开头",
    subtitle: "克制政论好标题 · 三步开头稳入题（130–180 字）· 严守 5–7 行红线",
    durationMin: 9,
    mantra: "标题克制留原词，三步稳写 150 字开头：材料或题干切入，现实过渡引总论，绝不超 8 行。",
    triggerCard: {
      summary:
        "阅卷老师扫完标题和第一段基本就定下文章档次：用「克制政论标题 + 三步稳入题开头（5–7 行 / 130–180 字）」，干净利落定调、彻底告别开头卡壳与宏大废话空转。",
      signals: [
        "好标题公式：精准动词 + 核心对象 + 价值结果（或鲜明辩证判断）；克制有力，留题干原词。",
        "三步高分开头（约 130–180 字 / 5–7 行）：①材料场景或题干原句切入（第 1 句即扣题）→ ②现实意义或痛点转折（不塞“雄关漫道”类万金油口号）→ ③总论点句（与标题严格同向收尾）。",
        "点例排比起手式（材料案例鲜明时）：分号浓缩 2–3 个材料场景 +「凡此种种，无不印证……」+ 亮明总论点。",
      ],
      redLines: [
        "开头写「随着改革开放不断深入……」空转超 10 行还不入题，头重脚轻极易拉低印象分。",
        "千篇一律滥用烂大街套壳（如不看语境硬套《以XX为笔 绘就XX新画卷》），不如直接用材料动作+价值写出克制政论风。",
      ],
    },
    teachBlocks: [
      pickMethodBlock("m11-compare", "一、标题升级对比：告别烂大街套壳，转向克制政论风"),
      pickMethodBlock("m11-rule-cards", "二、三种考场高质感开头起手式（3–4 句干净入题）"),
      pickMethodBlock("m11-callout", "三、标题防跑题三大警报"),
    ],
    guidedExample: {
      questionKey: "guangdong-shishi-2026/q3",
      kind: "essay",
      essayFocusSection: "opening",
      focusNote:
        "带练 2026 广东省市 Q3「绿色发展是高质量发展的底色」：完整拆解本题立意与示范开头后，亲手套用四步公式写出 6–8 行考场高分第一段。",
      writeTaskTitle: "第 4 步聚焦写透：写本题「标题 + 180 字四步高分开头」",
      writeTaskPrompt:
        "按「居中标题 + ①题干/名言破题 ②生态与高质量发展影响 ③简短过渡 ④总论点收尾」写出 150–200 字高分开头（严守 6–8 行，绝不空转）。",
      writeTargetChars: 200,
      writePlaceholder: "（标题）\n    （第一句直接破题扣「绿色发展」「高质量发展」……）",
    },
    practiceKeys: ["guangdong-xianzhen-2026/q3", "zhejiang-a-2026/q3", "jiangsu-a-2024/q4"],
    linkedArsenalIds: ["yd-o-01", "yd-o-02", "yd-d-01", "yd-d-04"],
    cheatsheetTabId: "essay-skeleton",
    highFreqFor: ALL_EXAMS,
    errorCauses: ["audit-drift", "word-overflow"],
    sourceNote: "融合克制政论标题升级法、四步标准开头积木与 2026 广东省市 Q3 整题带练。",
  },
  {
    slug: "sl-18-essay-subpoints",
    order: 18,
    code: "18",
    trackId: "essay",
    title: "找准分论点与排比结构包装",
    shortTitle: "分论点拆解与润色",
    subtitle: "分论点三大来源优先级 · 单/双主题拆法 · 议/策/政三样式 · 段首排比亮眼",
    durationMin: 11,
    mantra: "先找题干与小题，再扫段首尾和并列主体；三条分论点同维度不交叉，段首第一句旗帜鲜明。",
    triggerCard: {
      summary:
        "分论点是大作文的骨架：80% 的优质分论点直接长在「题干 + 前面小题 + 材料段首尾」里；抽出来后统一用同一套句式包装放在每段第一句，阅卷人 3 秒看透你的全篇格局。",
      signals: [
        "三大来源优先级：①题干原词拆分 → ②前面几道客观小题的宏观主题 → ③粗读给定材料各段首尾高频词 / 并列主体 / 并列领域。",
        "1000 字主力写 5 段（开头 150 + 3 主体段各 230–250 + 结尾 130）；800–1000 字广东县镇卷同样守 5 段（切忌凑 4 分论点）；1200 字浙江卷可写 5 段或 6 段。",
        "双主题万能三段拆法：分论点 1（A→B 或 A→C）；分论点 2（B→A 或 B→C）；分论点 3（A+B 协同共进）。",
        "文体三样式：未限定文体首选「议论文（总论点 + 分论点对策 + 分论点影响）」，内容最饱满。",
      ],
      redLines: [
        "三条分论点维度混杂交叉（如第 1 条写科技创新、第 2 条写人工智能，逻辑包含重叠）。",
        "把一个具体材料小案例直接当分论点，或者分论点藏在段落中间，段首第一句看不出中心思想。",
      ],
    },
    teachBlocks: [
      pickMethodBlock("m12-steps", "一、找准 3 条高分分论点的四步优先法"),
      {
        id: "sl18-fullpaper-walkthrough",
        type: "table",
        title: "二、全卷材料长出总论点与 3 条不交叉分论点（2025 浙江 A 全卷实景演示）",
        caption: "大作文最难的是“面对 7–10 份材料无从下手”：看懂哪些材料已在小题用过、哪些未用材料专供作文分论点，10 分钟即可搭出不交叉骨架。",
        columns: ["全卷材料定位", "小题使用情况", "大作文提炼出的独立维度", "如何防交叉"],
        rows: [
          [
            "资料 1–3（居民耐用品以旧换新调研）",
            "已被 Q1 约稿使用",
            "可作背景或微例（消费牵引升级），不单独占大作文核心分论点",
            "避免把 Q1 小题整段搬进作文凑字数",
          ],
          [
            "资料 4–5（浙江服务型制造双第一、工业设计/检验检测）",
            "已被 Q2 新闻短评使用",
            "二次活化为论据支撑：服务型制造正是生产性服务业融合典范",
            "用 2–3 行浓缩为理证素材，不复述短评",
          ],
          [
            "资料 6–7（明确聚焦研发设计、创新中心、数智运维）",
            "前面小题未用！专供 Q3 作文",
            "→ 分论点 1：做强研发设计与智能运维，筑牢新质生产力创新底盘",
            "锁定制造业「前端研发 + 后端运维」技术链",
          ],
          [
            "资料 8–9（工业互联网平台、供应链协同与现代物流）",
            "前面小题未用！专供 Q3 作文",
            "→ 分论点 2：畅通数智平台与现代物流，打通产业链高效流通堵点",
            "锁定「中端生态与要素流转」，与前端研发正交",
          ],
          [
            "资料 10（科技金融、知识产权与复合人才制度保障）",
            "前面小题未用！专供 Q3 作文",
            "→ 分论点 3：强化科技金融与制度保障，厚植两业融合长效生态",
            "锁定「制度与要素护航」，三层形成技术—流通—生态闭环",
          ],
        ],
      },
      {
        id: "sl18-polish-cards",
        type: "rule-cards",
        title: "三、文体三样式与段首排比润色工具箱",
        columns: 2,
        items: [
          {
            label: "句式选择",
            title: "议论文首选「总 + 对策 + 影响」",
            detail: "例：「做强生产性服务业，需在科技研发赋能上下功夫，锻造制造升级“强引擎”。」前半句给抓手，后半句亮价值。",
          },
          {
            label: "排比包装",
            title: "三字动词 / 尺度词 / 压舱石比喻",
            detail: "三字组：下功夫 / 做文章 / 动真格；尺度组：加大力度 / 提高温度 / 拓展广度；比喻组：压舱石 / 强引擎 / 连心桥。",
          },
        ],
      },
    ],
    guidedExample: {
      questionKey: "zhejiang-a-2025/q3",
      kind: "essay",
      essayFocusSection: "subpoints",
      focusNote:
        "带练 2025 浙江 A Q3「做强生产性服务业 赋能新质生产力」：重点跟学如何从全卷材料抽出 3 条互不交叉的高分维度，再用工整排比句式润色段首。",
      writeTaskTitle: "第 4 步聚焦写透：拟写本题 3 条排比润色分论点",
      writeTaskPrompt:
        "结合左栏材料线索，用同一套「总论点 + 对策抓手 + 价值影响」排比句式写出 3 条彼此独立不交叉的段首分论点（合计 ≤130 字）。",
      writeTargetChars: 130,
      writePlaceholder: "1. 做强生产性服务业，需……\n2. 做强生产性服务业，需……\n3. 做强生产性服务业，需……",
    },
    practiceKeys: ["guangdong-shishi-2025/q3", "guangdong-xianzhen-2025/q3"],
    linkedArsenalIds: ["yd-p-01", "yd-p-02", "yd-d-03"],
    cheatsheetTabId: "essay-skeleton",
    highFreqFor: ALL_EXAMS,
    errorCauses: ["logic-overlap", "thesis-drift"],
    sourceNote: "融合分论点三大来源优先级、排比包装法与 2025 浙江 A Q3 整题带练。",
  },
  {
    slug: "sl-19-essay-argument",
    order: 19,
    code: "19",
    trackId: "essay",
    title: "主体段深度论证（压缩事例 + 机理剖析 + 辩证理证）",
    shortTitle: "主体段深度论证",
    subtitle: "230 字五步公式 · 杜绝「只举未证」 · 案例压 3 行 + 公共治理机理升华",
    durationMin: 12,
    mantra: "段首亮论点，痛点机理打底，材料案例压 3 行加剖析外拓，变式回扣收尾。",
    triggerCard: {
      summary:
        "决定大作文是二类（26 分）还是一类（34+ 分）的分水岭在于「主体段有没有真正把道理讲透」：戒掉大段抄材料讲故事和空喊口号，用「机理剖析 + 压缩例证 + 类比外拓 + 变式回扣」打出纵深感。",
      signals: [
        "230 字主体段五步标准公式：①段首分论点（20–30 字）→ ②痛点/机理剖析（说清为什么关键或堵点何在）→ ③材料案例高度压缩改写（主体+做法+成效，≤3 行）→ ④紧跟「由此可见/其深层逻辑在于…」析因与 1 句同领域外拓 → ⑤变式回扣本段分论点。",
        "反「只举未证」铁律：例子写完后必须紧跟 1–2 句机理分析，把事实拉回论点！",
        "高级理证工具（告别陈旧管理学鸡汤效应）：思辨双主题用唯物辩证法（对立统一/普遍联系/扬弃/内外因）；治理产业题用公共治理机理（源头治理/供需适配/权责边界/标准协同/精准补短）。",
      ],
      redLines: [
        "一个例子原样抄材料 5–6 行（占掉整段 70% 篇幅），沦为“记叙文讲故事”，直接拉低议论文得分档。",
        "整段全是「政府要…企业应…社会必须…」纯对策罗列，说理分析占比低于 5 成。",
      ],
    },
    teachBlocks: [
      pickMethodBlock("m12-compare", "一、主体段两大高效论证法（例证与理证如何分工）"),
      {
        id: "sl19-six-step",
        type: "steps",
        title: "二、230 字一类主体段六步装配流",
        steps: [
          {
            title: "段首旗帜亮分论点",
            action: "第一句直接抛出本段分论点（20–32 字），绝不用故事或问句开段。",
          },
          {
            title: "辩证原理或治理机理定深度",
            action: "接 1 句贴题名言，或嵌入 1 个哲学思辨原理/公共治理机理（如源头治理、供需适配、内因外因）并一句落地破理。",
          },
          {
            title: "反面痛点或因果破理",
            action: "用 1–2 句点出“不这么做会怎样/现实堵点何在”，形成说理张力。",
          },
          {
            title: "压缩材料案例（≤3 行）",
            action: "按「主体 + 核心做法 + 关键成效」把长段材料压成 40–55 字硬核例证。",
          },
          {
            title: "剖析外拓跳出材料局限",
            action: "先写 1 句「其深层逻辑在于…」揭示案例共性，再视需要补充 1 句同领域现实实践展现视野宽度。",
          },
          {
            title: "变式回扣本段分论点",
            action: "换句式把案例与说理收口回本段分论点，完成闭环。",
          },
        ],
      },
    ],
    guidedExample: {
      questionKey: "jiangsu-a-2025/q4",
      kind: "essay",
      essayFocusSection: "argument",
      focusNote:
        "带练 2025 江苏 A Q4「文化创新赋能新质生产力」：拆透范文主力论证段如何把文旅与 IP 材料压成 3 行硬核例证、再做机理剖析与回扣。",
      writeTaskTitle: "第 4 步聚焦写透：写 1 个 200 字高分主体论证段",
      writeTaskPrompt:
        "从本题 3 条分论点中任选 1 条，按六步公式（分论点 + 名言/哲理 + 痛点说理 + 左栏压缩案例 ≤3 行 + 类比外拓 + 变式回扣）亲手写透 1 个 180–240 字主体段。",
      writeTargetChars: 240,
      writePlaceholder: "（段首亮分论点）……（名言/痛点）……（压缩材料案例+类比）……（变式回扣）……",
    },
    practiceKeys: ["zhejiang-a-2024/q3", "guangdong-shishi-2024/q3"],
    linkedArsenalIds: ["yd-a-01", "yd-a-02", "bl-p-03", "bl-e-06", "bl-e-07"],
    cheatsheetTabId: "essay-skeleton",
    highFreqFor: ALL_EXAMS,
    errorCauses: ["hollow-argument", "material-copy"],
    sourceNote: "融合主体段六步论证公式、十大哲理效应与 2025 江苏 A Q4 整题带练。",
  },
  {
    slug: "sl-20-essay-ending-vertical",
    order: 20,
    code: "20",
    trackId: "essay",
    title: "克制收束结尾与考场「纵式」救场骨架",
    shortTitle: "结尾收束与纵式兜底",
    subtitle: "4–6 行克制收口（110–150 字，严禁新起炉灶）· 凑不出三分论点时的五段纵式救急法",
    durationMin: 9,
    mantra: "结尾紧扣总论点与分论点核心词务实收口，绝不新起炉灶或套烂大街口号；卡壳切纵式稳兜底。",
    triggerCard: {
      summary:
        "考场最后 10 分钟最容易犯两大错：一是结尾草率断尾、突然抛新论点或套烂大街口号毁掉质感；二是遇极抽象哲学题凑不齐 3 个并列分论点急得满头汗。本讲配齐「三步克制结尾」与「五段纵式救场骨架」。",
      signals: [
        "三步克制结尾（110–150 字 / 4–6 行）：①可选短古语起势 → ②大小回扣（重申总论点 + 一句串联前文分论点核心词）→ ③务实升华收口（落到发展动能或民生获得感）。",
        "何时启动「五段起承转合纵式」兜底：遇到极抽象思辨/哲理句，10 分钟实在拆不出 3 个互不交叉的并列分论点时立刻切换！",
        "纵式五段骨架：①开头亮总论点（6 行）→ ②破题阐释段（承，8 行）→ ③现实痛点转折段（转，8 行）→ ④案例对策落地段（合，10 行）→ ⑤克制结尾（5 行）。",
      ],
      redLines: [
        "结尾突然冒出前文从未提过的新领域、新建议，严重破坏文章完整度。",
        "大作文不足字数红线（如低于 800/1000 字）会按每少 50 字扣 1 分，严重不足（如低于 800 字）直接跌入四类文！",
      ],
    },
    teachBlocks: [
      {
        id: "sl20-ending-steps",
        type: "steps",
        title: "一、三步克制结尾（4–6 行 / 110–150 字稳锁分）",
        steps: [
          {
            title: "① 凝练起势（可选贴题短古语）",
            action: "用 1 句凝练古语自然转入收尾（如“道虽迩，不行不至；事虽小，不为不成”），也可直接承接全文主题。",
          },
          {
            title: "② 大小回扣（总论点 + 分论点核心词）",
            action: "重申总论点绝非一朝一夕之功，并用 1 组简短并列把前文 3 条分论点核心词凝练收拢。",
          },
          {
            title: "③ 务实展望干脆封口（反套壳）",
            action: "「唯有久久为功、务实笃行，方能让……真正转化为高质量发展的持久动能（或群众实实在在的获得感）。」拒用“绘就壮美画卷”滥套收尾，总字数压在 110–150 字。",
          },
        ],
      },
      {
        id: "sl20-structure-compare",
        type: "compare",
        title: "二、考场结构双保险：主力并列式 vs 应急纵式",
        leftTitle: "主力 · 5 段三分论点并列式",
        rightTitle: "应急 · 5 段起承转合纵式（遇抽象题救场）",
        leftTone: "positive",
        rightTone: "neutral",
        pairs: [
          {
            label: "适用题型",
            left: "85% 常规考题：能从题干/小题/材料抽出 3 条清晰并列维度。",
            right: "极抽象哲学/格言题，或临场只能想到 1–2 个大层面的救急场景。",
          },
          {
            label: "中间三段",
            left: "分论点 1 + 分论点 2 + 分论点 3（结构清晰、阅卷扫视最省力）。",
            right: "第 2 段破题阐释（承）+ 第 3 段反面痛点过渡（转）+ 第 4 段案例式对策落地（合）。",
          },
        ],
      },
    ],
    guidedExample: {
      questionKey: "jiangsu-a-2023/q4",
      kind: "essay",
      essayFocusSection: "ending",
      focusNote:
        "带练 2023 江苏 A Q4（双主题 AB：从传统文化中汲取青春力量）：完整看清全篇立意与示范收尾后，亲手用四步收束法写出 5–6 行高分结尾。",
      writeTaskTitle: "第 4 步聚焦写透：写本题 150 字四步收束结尾",
      writeTaskPrompt:
        "按「①收束名言 ②大回归（传统文化+青春力量）③小回归（串收分论点）④时代升华」写出 120–170 字结尾，严禁新起炉灶。",
      writeTargetChars: 170,
      writePlaceholder: "（收束名言）……（回扣传统文化与青春力量）……唯有如此，方能……",
    },
    practiceKeys: ["zhejiang-a-2023/q3", "jiangsu-a-2021/q4"],
    linkedArsenalIds: ["yd-e-01", "bl-m-09", "yd-d-09"],
    cheatsheetTabId: "essay-skeleton",
    highFreqFor: ALL_EXAMS,
    errorCauses: ["word-shortfall", "logic-overlap"],
    sourceNote: "融合四步回扣结尾公式、五段纵式应急骨架与 2023 江苏 A Q4 整题带练。",
  },
  {
    slug: "sl-21-essay-diagnosis",
    order: 21,
    code: "21",
    trackId: "essay",
    title: "四大典型病文诊改与一类文五维透视",
    shortTitle: "病文诊改与一类文透视",
    subtitle: "排查纯对策/堆名词/长故事/断尾四大硬伤 · 完整一类范文五维交互解剖",
    durationMin: 11,
    mantra: "写完大作文先过四雷自检，再看一类文五维标杆：议论占大半、案例压 3 行、首尾严咬合。",
    triggerCard: {
      summary:
        "为什么很多考生背了满满素材，大作文还是常年卡在 22–25 分？因为踩中了四大隐形病根。本讲先带你用五维交互透视看清真正的一类文标杆，再亲手把典型病段升格成高分段。",
      signals: [
        "病根 ① 沦为纯对策文：通篇「政府应…部门要…群众必须…」，议论说理占比不足 5 成。",
        "病根 ② 开头空转超 10 行 & 概念堆砌：把经济文化生态全塞进开头却不讲关系。",
        "病根 ③ 段首缺分论点 & 故事占 80%：用长故事起段、讲完故事不分析、尾句还与分论点错位。",
        "病根 ④ 结尾新起炉灶或草率断尾：末尾突然抛出前文没讲过的新建议。",
      ],
      redLines: [
        "交卷前务必花 2 分钟做「五维快查」：①标题与总论点锁死题干原词 ②3 条分论点在段首且不交叉 ③案例 ≤3 行且跟分析 ④结尾无新炉灶 ⑤字数稳过红线。",
      ],
    },
    teachBlocks: [
      {
        id: "sl21-four-bugs",
        type: "rule-cards",
        title: "一、大作文最常掉档的四大典型病根清单",
        columns: 2,
        items: [
          {
            label: "病根 01",
            title: "纯对策无说理（文体跑偏）",
            detail: "议论文必须以「为什么重要 / 内在机理 / 辩证剖析」为主，说理占 5–8 成，切忌通篇写“要/应/必须”。",
          },
          {
            label: "病根 02",
            title: "开头超 10 行堆名词",
            detail: "宏大套话空转 200+ 字还没见主题词，应果断砍回 6–8 行直入主题。",
          },
          {
            label: "病根 03",
            title: "段首缺论点 + 长段讲故事",
            detail: "阅卷速度极快，段首第一句必须亮明分论点，例子压 3 行内并紧跟分析回扣。",
          },
          {
            label: "病根 04",
            title: "结尾新起炉灶 / 虎头蛇尾",
            detail: "结尾只能回扣总论点与前文分论点，严禁在最后一段突然拓展全新话题。",
          },
        ],
      },
      pickMethodBlock("m13-anatomy", "二、整篇一类高分范文五维交互透视（点击切换维度解剖）"),
      pickMethodBlock("m13-steps", "三、考前提分加速器：7 天大作文 10 分钟提纲冲刺法"),
    ],
    guidedExample: {
      questionKey: "zhejiang-a-2026/q3",
      kind: "essay",
      essayFocusSection: "revision",
      focusNote:
        "带练 2026 浙江 A Q3 完整议论文真卷「“电力自由”带来产业竞争优势」：先看清高分议论文骨架，再亲手把下方“纯对策口号病段”升格改写成有机理、有材料实证的一类主体段。",
      writeTaskTitle: "第 4 步聚焦写透：把下方「纯对策口号病段」改写成一类议论段",
      writeTaskPrompt:
        "删掉干瘪的“要/应当/必须”空话，补入「段首明确分论点 + 电力稳定与成本如何转化为产业优势的机理剖析 + 左栏材料具体实践 + 变式回扣」，写成一段 180–240 字一类主体段。",
      writeTargetChars: 240,
      writePlaceholder: "（段首亮明分论点）……（剖析电力保障与产业竞争力的内在机理）……（结合材料压缩案例并回扣）……",
      flawedDraftForRevision:
        "电力对产业发展很重要。首先，政府要高度重视电力建设，加大财政投入多建电厂和电网。其次，有关部门应当加强监管，制定完善政策规范电力市场，降低企业电费。最后，企业自己也要积极响应号召节约用电，只要大家共同努力，产业竞争力就一定会越来越强。",
    },
    practiceKeys: ["guangdong-xianzhen-2024/q3", "zhejiang-a-2021/q3"],
    linkedArsenalIds: ["bl-m-09", "yd-a-01", "bl-p-01"],
    cheatsheetTabId: "essay-skeleton",
    highFreqFor: ALL_EXAMS,
    errorCauses: ["hollow-argument", "tone-mismatch", "thesis-drift"],
    sourceNote: "融合四大典型习作病文诊改、五维范文透视与 2026 浙江 A Q3 议论文升格带练。",
  },
];
