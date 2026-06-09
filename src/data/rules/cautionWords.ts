import type { IssueSeverity } from "../../types/review";

export interface TermRule {
  term: string;
  type: string;
  label: string;
  severity: IssueSeverity;
  explanation: string;
  suggestion: string;
}

export const cautionWordRules: TermRule[] = [
  {
    term: "隆重召开",
    type: "caution_word",
    label: "慎用词",
    severity: "medium",
    explanation: "正式宣传语境中“隆重”可能显得夸大，建议根据发布场景人工复核。",
    suggestion: "建议慎用“隆重”，可考虑使用更客观、平实的表述。",
  },
];
