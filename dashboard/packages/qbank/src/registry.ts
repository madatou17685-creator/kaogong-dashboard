/**
 * 题库注册表（预留言语 / 判断 / 图推 / 数量多模块扩展）
 */
import { qbankCourseKey } from "./client.ts";
import type { QbankBankDefinition, QbankSubjectMeta } from "./types.ts";

export const QBANK_SUBJECTS: readonly QbankSubjectMeta[] = [
  {
    subject: "ziliaofenxi",
    label: "资料分析",
    description: "套题模考与速算配速专项（四篇二十题）",
  },
  {
    subject: "yanyu",
    label: "言语理解",
    description: "中心理解、逻辑填空与语句表达（待接入）",
  },
  {
    subject: "panduan",
    label: "判断推理",
    description: "逻辑判断、定义判断与类比推理（待接入）",
  },
  {
    subject: "tuxing",
    label: "图形推理",
    description: "平面规律与立体空间专项（挑战图推 700 题）",
  },
  {
    subject: "shuliang",
    label: "数量关系",
    description: "高频考点与思维快解专项（待接入）",
  },
];

export const QBANK_REGISTRY: readonly QbankBankDefinition[] = [
  {
    bankKey: "ziliaofenxi-600",
    courseKey: qbankCourseKey("ziliaofenxi-600"),
    subject: "ziliaofenxi",
    subjectLabel: "资料分析",
    title: "资料分析 600 题",
    subtitle: "花生十三 · 30 套 × 20 题实战题库（30 套 / 600 题全量完结）",
    contentSubdir: "ziliaofenxi-600",
    status: "active",
    totalPlannedSets: 30,
    totalPlannedQuestions: 600,
    structure: {
      kind: "material-sets",
      materialsPerSet: 4,
      questionsPerMaterial: 5,
      questionsPerSet: 20,
      hasBenchmark: true,
      hasReferenceAccuracy: true,
    },
  },
  {
    bankKey: "tuxing-700",
    courseKey: qbankCourseKey("tuxing-700"),
    subject: "tuxing",
    subjectLabel: "图形推理",
    title: "挑战图形推理 700 题",
    subtitle: "刘义恒 · 35 套 × 20 题专项实战题库（第 01–02 套已开放，持续更新）",
    contentSubdir: "tuxing-700",
    status: "active",
    totalPlannedSets: 35,
    totalPlannedQuestions: 700,
    structure: {
      kind: "standalone-sets",
      questionsPerSet: 20,
      hasBenchmark: false,
      hasReferenceAccuracy: false,
    },
  },
];

const BY_KEY = new Map(QBANK_REGISTRY.map((def) => [def.bankKey, def]));

export function getQbankDefinition(
  bankKey: string,
): QbankBankDefinition | null {
  return BY_KEY.get(bankKey) ?? null;
}

export function listQbankDefinitions(): readonly QbankBankDefinition[] {
  return QBANK_REGISTRY;
}

export function listActiveQbankDefinitions(): readonly QbankBankDefinition[] {
  return QBANK_REGISTRY.filter((def) => def.status === "active");
}
