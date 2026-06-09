from typing import Literal

from pydantic import BaseModel, Field


IssueSeverity = Literal["high", "medium", "low"]
IssueSource = Literal["rule", "llm", "manual"]
IssueActionType = Literal["auto_fix", "manual_review"]
ReviewMode = Literal["rule_only", "rule_llm", "frontend_fallback"]


class ReviewRequest(BaseModel):
    title: str = ""
    article_type: str = ""
    text: str = ""


class ReviewIssue(BaseModel):
    id: str
    type: str
    label: str
    severity: IssueSeverity
    original: str
    replacement: str | None = None
    explanation: str
    suggestion: str
    start_index: int = Field(ge=0)
    end_index: int = Field(ge=0)
    source: IssueSource
    action_type: IssueActionType = "manual_review"


class ReviewSummary(BaseModel):
    total: int
    high: int
    medium: int
    low: int


class ReviewMeta(BaseModel):
    review_mode: ReviewMode
    llm_enabled: bool
    llm_provider: str | None = None
    llm_model: str | None = None
    rule_issue_count: int
    llm_issue_count: int
    fallback_reason: str | None = None


class ReviewResult(BaseModel):
    text: str
    issues: list[ReviewIssue]
    summary: ReviewSummary
    meta: ReviewMeta | None = None


class RewriteRequest(BaseModel):
    title: str = ""
    article_type: str = ""
    text: str = ""
    accepted_issues: list[ReviewIssue] = []


class RewriteResult(BaseModel):
    text: str
    revised_text: str
    applied_issue_count: int
    llm_used: bool
    fallback_reason: str | None = None
