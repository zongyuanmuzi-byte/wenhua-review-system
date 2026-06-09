import type { ReviewIssue, ReviewResult } from "../types/review";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";
const REVIEW_ACCESS_TOKEN = import.meta.env.VITE_REVIEW_ACCESS_TOKEN || "";

function buildHeaders(): HeadersInit {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  if (REVIEW_ACCESS_TOKEN) {
    headers["X-Review-Access-Token"] = REVIEW_ACCESS_TOKEN;
  }

  return headers;
}

export interface ReviewApiPayload {
  title: string;
  article_type: string;
  text: string;
}

export async function reviewArticleByApi(payload: ReviewApiPayload): Promise<ReviewResult> {
  const response = await fetch(`${API_BASE_URL}/api/review`, {
    method: "POST",
    headers: buildHeaders(),
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(`Backend review failed with status ${response.status}`);
  }

  return response.json() as Promise<ReviewResult>;
}

export interface RewriteApiPayload {
  title: string;
  article_type: string;
  text: string;
  accepted_issues: ReviewIssue[];
}

export interface RewriteApiResult {
  text: string;
  revised_text: string;
  applied_issue_count: number;
  llm_used: boolean;
  fallback_reason?: string | null;
}

export async function rewriteArticleByApi(payload: RewriteApiPayload): Promise<RewriteApiResult> {
  const response = await fetch(`${API_BASE_URL}/api/rewrite`, {
    method: "POST",
    headers: buildHeaders(),
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(`Backend rewrite failed with status ${response.status}`);
  }

  return response.json() as Promise<RewriteApiResult>;
}
