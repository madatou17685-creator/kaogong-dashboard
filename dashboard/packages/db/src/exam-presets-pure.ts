export type ExamPresetId = "jiangsu-a" | "zhejiang-a" | "guokao-zhifa";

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
    description: "130 题 / 120 分钟 · 数量 25 题（含数字推理 5 题）· 判断 30 题",
    totalQuestions: 130,
    examMinutes: 120,
    defaultShenlunProvince: "浙江",
    sessionMatchKeywords: ["浙江"],
    moduleSpeedBudgetsSec: {
      政治理论: 32,
      常识判断: 32,
      言语理解与表达: 52,
      判断推理: 54,
      资料分析: 82,
      数量关系: 96,
    },
    modules: [
      {
        module: "政治理论",
        parentModule: null,
        questionCount: 15,
        targetAccuracy: 70,
        estimatedPointWeight: 0.65,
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
        questionCount: 25,
        targetAccuracy: 82,
        estimatedPointWeight: 0.75,
        sortOrder: 30,
        note: null,
      },
      {
        module: "数量关系",
        parentModule: null,
        questionCount: 25,
        targetAccuracy: 68,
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
        note: "从数量关系 25 题中拆出",
      },
      {
        module: "判断推理",
        parentModule: null,
        questionCount: 30,
        targetAccuracy: 78,
        estimatedPointWeight: 0.78,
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
    id: "guokao-zhifa",
    name: "国考行政执法",
    shortLabel: "国考执法",
    description: "130 题 / 120 分钟 · 政治 20 题 / 言语 30 题 / 数量 10 题",
    totalQuestions: 130,
    examMinutes: 120,
    defaultShenlunProvince: "国考",
    sessionMatchKeywords: ["国考", "国家", "行政执法"],
    moduleSpeedBudgetsSec: {
      政治理论: 32,
      常识判断: 30,
      言语理解与表达: 52,
      判断推理: 54,
      资料分析: 82,
      数量关系: 100,
    },
    modules: [
      {
        module: "政治理论",
        parentModule: null,
        questionCount: 20,
        targetAccuracy: 75,
        estimatedPointWeight: 0.65,
        sortOrder: 10,
        note: null,
      },
      {
        module: "常识判断",
        parentModule: null,
        questionCount: 15,
        targetAccuracy: 65,
        estimatedPointWeight: 0.55,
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
        targetAccuracy: 60,
        estimatedPointWeight: 0.85,
        sortOrder: 40,
        note: "国考行政执法 10 题（无单独数字推理）",
      },
      {
        module: "判断推理",
        parentModule: null,
        questionCount: 35,
        targetAccuracy: 78,
        estimatedPointWeight: 0.78,
        sortOrder: 50,
        note: null,
      },
      {
        module: "资料分析",
        parentModule: null,
        questionCount: 20,
        targetAccuracy: 88,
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
