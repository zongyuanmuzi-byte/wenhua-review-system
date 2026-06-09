export type IssueSeverity = "high" | "medium" | "low";

export type IssueSource = "rule" | "llm" | "manual";

export type IssueActionType = "auto_fix" | "manual_review";

export interface ReviewIssue {
  id: string;
  type: string;
  label: string;
  severity: IssueSeverity;
  original: string;
  replacement?: string | null;
  explanation: string;
  suggestion: string;
  start_index: number;
  end_index: number;
  source: IssueSource;
  action_type: IssueActionType;
  dismissed?: boolean;
}

export interface ReviewSummary {
  total: number;
  high: number;
  medium: number;
  low: number;
}

export interface ReviewMeta {
  review_mode: "rule_only" | "rule_llm" | "frontend_fallback";
  llm_enabled: boolean;
  llm_provider?: string;
  llm_model?: string;
  rule_issue_count: number;
  llm_issue_count: number;
  fallback_reason?: string | null;
}

export interface ReviewResult {
  text: string;
  issues: ReviewIssue[];
  summary: ReviewSummary;
  meta?: ReviewMeta;
}
