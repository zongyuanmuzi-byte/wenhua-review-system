import { cautionWordRules, type TermRule } from "../data/rules/cautionWords";
import type { IssueActionType, IssueSeverity, ReviewIssue, ReviewResult, ReviewSummary } from "../types/review";

type RuleIssueInput = Omit<ReviewIssue, "source" | "action_type"> & {
  action_type?: IssueActionType;
};

const AUTO_FIX_TYPES = new Set(["duplicate_word", "number_expression", "punctuation"]);

const RULE_META: Record<
  "duplicate_word" | "number_expression" | "privacy" | "punctuation",
  {
    label: string;
    severity: IssueSeverity;
    explanation: string;
    suggestion: string;
  }
> = {
  duplicate_word: {
    label: "重复词",
    severity: "high",
    explanation: "连续重复出现相同词语，疑似输入错误。",
    suggestion: "建议删除重复内容，保留一次即可。",
  },
  number_expression: {
    label: "数字表达",
    severity: "medium",
    explanation: "“约/大约”和“余/多”都表示概数，不建议同时使用。",
    suggestion: "建议使用“约150名”或“150余名”这类更规范表达。",
  },
  privacy: {
    label: "隐私信息",
    severity: "high",
    explanation: "正文中包含疑似个人联系方式，公开发布前需要确认是否允许公开。",
    suggestion: "建议人工确认是否需要脱敏或删除。",
  },
  punctuation: {
    label: "标点问题",
    severity: "low",
    explanation: "中文正文中出现英文逗号，建议统一为中文标点。",
    suggestion: "建议将英文逗号替换为中文逗号。",
  },
};

function getActionType(type: string, replacement?: string | null): IssueActionType {
  return AUTO_FIX_TYPES.has(type) && Boolean(replacement && replacement.trim()) ? "auto_fix" : "manual_review";
}

function createRuleIssue(input: RuleIssueInput): ReviewIssue {
  return {
    ...input,
    source: "rule",
    action_type: input.action_type ?? getActionType(input.type, input.replacement),
  };
}

function createMetaIssue(
  id: string,
  type: keyof typeof RULE_META,
  original: string,
  startIndex: number,
  endIndex: number,
  replacement?: string,
): ReviewIssue {
  const meta = RULE_META[type];

  return createRuleIssue({
    id,
    type,
    label: meta.label,
    severity: meta.severity,
    original,
    replacement,
    explanation: meta.explanation,
    suggestion: meta.suggestion,
    start_index: startIndex,
    end_index: endIndex,
  });
}

function findTermMatches(text: string, rule: TermRule, idPrefix: string): ReviewIssue[] {
  const issues: ReviewIssue[] = [];
  let fromIndex = 0;
  let matchIndex = text.indexOf(rule.term, fromIndex);

  while (matchIndex !== -1) {
    issues.push(
      createRuleIssue({
        id: `${idPrefix}-${issues.length + 1}`,
        type: rule.type,
        label: rule.label,
        severity: rule.severity,
        original: rule.term,
        replacement: "",
        explanation: rule.explanation,
        suggestion: rule.suggestion,
        start_index: matchIndex,
        end_index: matchIndex + rule.term.length,
      }),
    );

    fromIndex = matchIndex + rule.term.length;
    matchIndex = text.indexOf(rule.term, fromIndex);
  }

  return issues;
}

function getDuplicateReplacement(original: string): string {
  return original.slice(0, original.length / 2);
}

function getNumberReplacement(original: string): string {
  return original.replace(/(约|大约)(\d+)(余|多)(名|人|位|个)/, "$1$2$4");
}

export function checkTermRules(text: string): ReviewIssue[] {
  return cautionWordRules.flatMap((rule) => findTermMatches(text, rule, "rule-caution"));
}

export function checkDuplicateWords(text: string): ReviewIssue[] {
  return Array.from(text.matchAll(/([\u4e00-\u9fa5]{2,4})\1/g), (match, index) => {
    const startIndex = match.index ?? 0;
    return createMetaIssue(
      `rule-duplicate-${index + 1}`,
      "duplicate_word",
      match[0],
      startIndex,
      startIndex + match[0].length,
      getDuplicateReplacement(match[0]),
    );
  });
}

export function checkNumberExpressions(text: string): ReviewIssue[] {
  return Array.from(text.matchAll(/(?:约|大约)\d+(?:余|多)(?:名|人|位|个)/g), (match, index) => {
    const startIndex = match.index ?? 0;
    return createMetaIssue(
      `rule-number-${index + 1}`,
      "number_expression",
      match[0],
      startIndex,
      startIndex + match[0].length,
      getNumberReplacement(match[0]),
    );
  });
}

export function checkPrivacyInfo(text: string): ReviewIssue[] {
  const phoneIssues = Array.from(text.matchAll(/1[3-9]\d{9}/g), (match, index) => {
    const startIndex = match.index ?? 0;
    return createMetaIssue(
      `rule-privacy-phone-${index + 1}`,
      "privacy",
      match[0],
      startIndex,
      startIndex + match[0].length,
    );
  });

  const emailIssues = Array.from(
    text.matchAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g),
    (match, index) => {
      const startIndex = match.index ?? 0;
      return createMetaIssue(
        `rule-privacy-email-${index + 1}`,
        "privacy",
        match[0],
        startIndex,
        startIndex + match[0].length,
      );
    },
  );

  return [...phoneIssues, ...emailIssues];
}

export function checkPunctuationIssues(text: string): ReviewIssue[] {
  return Array.from(text.matchAll(/(?<=[\u4e00-\u9fa5]),(?=[\u4e00-\u9fa5])/g), (match, index) => {
    const startIndex = match.index ?? 0;
    return createMetaIssue(
      `rule-punctuation-${index + 1}`,
      "punctuation",
      match[0],
      startIndex,
      startIndex + match[0].length,
      "，",
    );
  });
}

export function buildSummary(issues: ReviewIssue[]): ReviewSummary {
  return issues.reduce<ReviewSummary>(
    (summary, issue) => ({
      total: summary.total + 1,
      high: summary.high + (issue.severity === "high" ? 1 : 0),
      medium: summary.medium + (issue.severity === "medium" ? 1 : 0),
      low: summary.low + (issue.severity === "low" ? 1 : 0),
    }),
    { total: 0, high: 0, medium: 0, low: 0 },
  );
}

export function sortAndFilterOverlappingIssues(issues: ReviewIssue[]): ReviewIssue[] {
  const sortedIssues = [...issues].sort((a, b) => a.start_index - b.start_index || a.end_index - b.end_index);
  const acceptedIssues: ReviewIssue[] = [];

  for (const issue of sortedIssues) {
    const overlapsAcceptedIssue = acceptedIssues.some(
      (accepted) => issue.start_index < accepted.end_index && issue.end_index > accepted.start_index,
    );

    if (!overlapsAcceptedIssue) {
      acceptedIssues.push(issue);
    }
  }

  return acceptedIssues;
}

export function reviewArticleByRules(text: string): ReviewResult {
  const issues = sortAndFilterOverlappingIssues([
    ...checkTermRules(text),
    ...checkDuplicateWords(text),
    ...checkNumberExpressions(text),
    ...checkPrivacyInfo(text),
    ...checkPunctuationIssues(text),
  ]).filter((issue) => text.slice(issue.start_index, issue.end_index) === issue.original);

  return {
    text,
    issues,
    summary: buildSummary(issues),
    meta: {
      review_mode: "frontend_fallback",
      llm_enabled: false,
      rule_issue_count: issues.length,
      llm_issue_count: 0,
      fallback_reason: "backend_unavailable",
    },
  };
}

export function reviewArticle(text: string): ReviewResult {
  return reviewArticleByRules(text);
}
