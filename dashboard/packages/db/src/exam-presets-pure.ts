export type ExamPresetId =
  | "jiangsu-a"
  | "zhejiang-a"
  | "guangdong"
  | "guokao"
  | "yunnan";

export interface ExamPresetModule {
  module: string;
  parentModule: string | null;
  questionCount: number;
  targetAccuracy: number;
  /** 仅用于估算加权分（非官方公布权重） */
  estimatedPointWeight: number;
  sortOrder: number;
  note: string | null;
}

export interface ExamPreset {
  id: ExamPresetId;
  name: string;
  shortLabel: string;
  description: string;
  totalQuestions: number;
  examMinutes: number;
  defaultShenlunProvince: string;
  sessionMatchKeywords: readonly string[];
  moduleSpeedBudgetsSec: Readonly<Record<string, number>>;
  modules: readonly ExamPresetModule[];
}

export const DEFAULT_MODULE_SPEED_BUDGETS_SEC: Readonly<Record<string, number>> = {
  政治理论: 30,
  常识判断: 30,
  言语理解与表达: 50,
  判断推理: 52,
  资料分析: 80,
  数量关系: 100,
};

export const EXAM_PRESETS: readonly ExamPreset[] = [
  {
    id: "jiangsu-a",
    name: "江苏省考（A类）",
    shortLabel: "江苏 A",
    description: "135 题 / 120 分钟 · 含数字推理 5 题拆分 · 行测总分 100",
    totalQuestions: 135,
    examMinutes: 120,
    defaultShenlunProvince: "江苏",
    sessionMatchKeywords: ["江苏"],
    moduleSpeedBudgetsSec: {
      政治理论: 30,
      常识判断: 30,
      言语理解与表达: 50,
      判断推理: 52,
      资料分析: 80,
      数量关系: 100,
    },
    modules: [
      {
        module: "政治理论",
        parentModule: null,
        questionCount: 15,
        targetAccuracy: 65,
        estimatedPointWeight: 0.65,
        sortOrder: 10,
        note: null,
      },
      {
        module: "常识判断",
        parentModule: null,
        questionCount: 5,
        targetAccuracy: 65,
        estimatedPointWeight: 0.6,
        sortOrder: 20,
        note: null,
      },
      {
        module: "言语理解与表达",
        parentModule: null,
        questionCount: 30,
        targetAccuracy: 82,
        estimatedPointWeight: 0.75,
        sortOrder: 30,
        note: null,
      },
      {
        module: "数量关系",
        parentModule: null,
        questionCount: 20,
        targetAccuracy: 65,
        estimatedPointWeight: 0.85,
        sortOrder: 40,
        note: null,
      },
      {
        module: "数字推理",
        parentModule: "数量关系",
        questionCount: 5,
        targetAccuracy: 82,
        estimatedPointWeight: 0.8,
        sortOrder: 45,
        note: "从数量关系 20 题中拆出",
      },
      {
        module: "判断推理",
        parentModule: null,
        questionCount: 45,
        targetAccuracy: 75,
        estimatedPointWeight: 0.75,
        sortOrder: 50,
        note: null,
      },
      {
        module: "资料分析",
        parentModule: null,
        questionCount: 20,
        targetAccuracy: 88,
        estimatedPointWeight: 0.85,
        sortOrder: 60,
        note: null,
      },
    ],
  },
  {
    id: "zhejiang-a",
    name: "浙江省考（A类）",
    shortLabel: "浙江 A",
    description: "120 题 / 120 分钟 · 政治 10 / 常识 10 / 言语 25 / 数量 20（无数推）/ 判断 40 / 资料 15",
    totalQuestions: 120,
    examMinutes: 120,
    defaultShenlunProvince: "浙江",
    sessionMatchKeywords: ["浙江"],
    moduleSpeedBudgetsSec: {
      政治理论: 30,
      常识判断: 30,
      言语理解与表达: 52,
      判断推理: 55,
      资料分析: 80,
      数量关系: 95,
    },
    modules: [
      {
        module: "政治理论",
        parentModule: null,
        questionCount: 10,
        targetAccuracy: 70,
        estimatedPointWeight: 0.65,
        sortOrder: 10,
        note: null,
      },
      {
        module: "常识判断",
        parentModule: null,
        questionCount: 10,
        targetAccuracy: 65,
        estimatedPointWeight: 0.6,
        sortOrder: 20,
        note: null,
      },
      {
        module: "言语理解与表达",
        parentModule: null,
        questionCount: 25,
        targetAccuracy: 82,
        estimatedPointWeight: 0.75,
        sortOrder: 30,
        note: null,
      },
      {
        module: "数量关系",
        parentModule: null,
        questionCount: 20,
        targetAccuracy: 68,
        estimatedPointWeight: 0.85,
        sortOrder: 40,
        note: "26 浙江 A 20 题（无单独数字推理）",
      },
      {
        module: "判断推理",
        parentModule: null,
        questionCount: 40,
        targetAccuracy: 78,
        estimatedPointWeight: 0.78,
        sortOrder: 50,
        note: null,
      },
      {
        module: "资料分析",
        parentModule: null,
        questionCount: 15,
        targetAccuracy: 88,
        estimatedPointWeight: 0.85,
        sortOrder: 60,
        note: null,
      },
    ],
  },
  {
    id: "guangdong",
    name: "广东省考",
    shortLabel: "广东",
    description:
      "90 题 / 90 分钟 · 政治 10 / 常识 5 / 言语 15 / 数量 15（含数推 5）/ 判断 25（含科推 5）/ 资料 20",
    totalQuestions: 90,
    examMinutes: 90,
    defaultShenlunProvince: "广东",
    sessionMatchKeywords: ["广东"],
    moduleSpeedBudgetsSec: {
      政治理论: 35,
      常识判断: 30,
      言语理解与表达: 50,
      判断推理: 52,
      资料分析: 75,
      数量关系: 70,
    },
    modules: [
      {
        module: "政治理论",
        parentModule: null,
        questionCount: 10,
        targetAccuracy: 65,
        estimatedPointWeight: 0.8,
        sortOrder: 10,
        note: "25/26 广东省考 10 题（判 4 + 单 4 + 多 2）",
      },
      {
        module: "常识判断",
        parentModule: null,
        questionCount: 5,
        targetAccuracy: 65,
        estimatedPointWeight: 0.7,
        sortOrder: 20,
        note: null,
      },
      {
        module: "言语理解与表达",
        parentModule: null,
        questionCount: 15,
        targetAccuracy: 82,
        estimatedPointWeight: 1.0,
        sortOrder: 30,
        note: null,
      },
      {
        module: "数量关系",
        parentModule: null,
        questionCount: 15,
        targetAccuracy: 65,
        estimatedPointWeight: 1.1,
        sortOrder: 40,
        note: "含数字推理 5 题 + 数学运算 10 题",
      },
      {
        module: "数字推理",
        parentModule: "数量关系",
        questionCount: 5,
        targetAccuracy: 82,
        estimatedPointWeight: 1.0,
        sortOrder: 45,
        note: "从数量关系 15 题中拆出",
      },
      {
        module: "判断推理",
        parentModule: null,
        questionCount: 25,
        targetAccuracy: 75,
        estimatedPointWeight: 1.1,
        sortOrder: 50,
        note: "含图形/逻辑 20 题 + 科学推理 5 题",
      },
      {
        module: "科学推理",
        parentModule: "判断推理",
        questionCount: 5,
        targetAccuracy: 70,
        estimatedPointWeight: 1.2,
        sortOrder: 55,
        note: "从判断推理 25 题中拆出",
      },
      {
        module: "资料分析",
        parentModule: null,
        questionCount: 20,
        targetAccuracy: 88,
        estimatedPointWeight: 1.3,
        sortOrder: 60,
        note: null,
      },
    ],
  },
  {
    id: "guokao",
    name: "国家公务员（地市/执法）",
    shortLabel: "国考",
    description:
      "130 题 / 120 分钟 · 政治 20 / 常识 15 / 言语 30 / 数量 10 / 判断 35 / 资料 20",
    totalQuestions: 130,
    examMinutes: 120,
    defaultShenlunProvince: "国考",
    sessionMatchKeywords: ["国考", "国家公务员"],
    moduleSpeedBudgetsSec: {
      政治理论: 30,
      常识判断: 30,
      言语理解与表达: 52,
      判断推理: 55,
      资料分析: 80,
      数量关系: 90,
    },
    modules: [
      {
        module: "政治理论",
        parentModule: null,
        questionCount: 20,
        targetAccuracy: 70,
        estimatedPointWeight: 0.7,
        sortOrder: 10,
        note: null,
      },
      {
        module: "常识判断",
        parentModule: null,
        questionCount: 15,
        targetAccuracy: 65,
        estimatedPointWeight: 0.6,
        sortOrder: 20,
        note: null,
      },
      {
        module: "言语理解与表达",
        parentModule: null,
        questionCount: 30,
        targetAccuracy: 82,
        estimatedPointWeight: 0.8,
        sortOrder: 30,
        note: null,
      },
      {
        module: "数量关系",
        parentModule: null,
        questionCount: 10,
        targetAccuracy: 70,
        estimatedPointWeight: 0.8,
        sortOrder: 40,
        note: null,
      },
      {
        module: "判断推理",
        parentModule: null,
        questionCount: 35,
        targetAccuracy: 78,
        estimatedPointWeight: 0.8,
        sortOrder: 50,
        note: null,
      },
      {
        module: "资料分析",
        parentModule: null,
        questionCount: 20,
        targetAccuracy: 88,
        estimatedPointWeight: 0.85,
        sortOrder: 60,
        note: null,
      },
    ],
  },
  {
    id: "yunnan",
    name: "云南省考",
    shortLabel: "云南",
    description:
      "110 题 / 120 分钟 · 政治 10 / 常识 10 / 言语 30 / 数量 10（无数推）/ 判断 35（无科推）/ 资料 15",
    totalQuestions: 110,
    examMinutes: 120,
    defaultShenlunProvince: "联考通用",
    sessionMatchKeywords: ["云南"],
    moduleSpeedBudgetsSec: {
      政治理论: 30,
      常识判断: 30,
      言语理解与表达: 52,
      判断推理: 56,
      资料分析: 82,
      数量关系: 95,
    },
    modules: [
      {
        module: "政治理论",
        parentModule: null,
        questionCount: 10,
        targetAccuracy: 75,
        estimatedPointWeight: 0.9,
        sortOrder: 10,
        note: null,
      },
      {
        module: "常识判断",
        parentModule: null,
        questionCount: 10,
        targetAccuracy: 70,
        estimatedPointWeight: 0.9,
        sortOrder: 20,
        note: null,
      },
      {
        module: "言语理解与表达",
        parentModule: null,
        questionCount: 30,
        targetAccuracy: 85,
        estimatedPointWeight: 0.9,
        sortOrder: 30,
        note: null,
      },
      {
        module: "数量关系",
        parentModule: null,
        questionCount: 10,
        targetAccuracy: 75,
        estimatedPointWeight: 1.0,
        sortOrder: 40,
        note: "25/26 云南省考 10 题（无单独数字推理）",
      },
      {
        module: "判断推理",
        parentModule: null,
        questionCount: 35,
        targetAccuracy: 82,
        estimatedPointWeight: 0.9,
        sortOrder: 50,
        note: null,
      },
      {
        module: "资料分析",
        parentModule: null,
        questionCount: 15,
        targetAccuracy: 90,
        estimatedPointWeight: 0.9,
        sortOrder: 60,
        note: null,
      },
    ],
  },
];

export function getExamPreset(id: string): ExamPreset | null {
  return EXAM_PRESETS.find((preset) => preset.id === id) ?? null;
}

export function resolveExamPresetByName(
  blueprintName: string | null | undefined,
): ExamPreset {
  const normalized = blueprintName?.trim() ?? "";
  if (normalized) {
    const exact = EXAM_PRESETS.find((preset) => preset.name === normalized);
    if (exact) return exact;
    const byKeyword = EXAM_PRESETS.find((preset) =>
      preset.sessionMatchKeywords.some((kw) => normalized.includes(kw)),
    );
    if (byKeyword) return byKeyword;
  }
  return EXAM_PRESETS[0]!;
}

export function getModuleSpeedBudgetSec(
  moduleName: string,
  preset?: ExamPreset,
): number {
  const map = preset?.moduleSpeedBudgetsSec ?? DEFAULT_MODULE_SPEED_BUDGETS_SEC;
  const hit = map[moduleName];
  if (typeof hit === "number" && Number.isFinite(hit) && hit > 0) {
    return hit;
  }
  if (preset && preset.totalQuestions > 0 && preset.examMinutes > 0) {
    return Math.round((preset.examMinutes * 60) / preset.totalQuestions);
  }
  return 53;
}
