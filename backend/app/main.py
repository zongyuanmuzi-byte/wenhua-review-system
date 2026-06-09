from fastapi import Depends, FastAPI, Header, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware

from .config import get_app_settings, get_llm_settings
from .llm_reviewer import review_article_by_llm, rewrite_article_by_llm
from .rule_checker import build_summary, review_article_by_rules, sort_and_filter_overlapping_issues
from .schemas import ReviewIssue, ReviewMeta, ReviewRequest, ReviewResult, RewriteRequest, RewriteResult


app = FastAPI(title="Belgrade Cultural Center Review Backend")
app_settings = get_app_settings()

app.add_middleware(
    CORSMiddleware,
    allow_origins=app_settings.frontend_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

FORCED_MANUAL_REVIEW_TYPES = {"fact_check", "compliance_risk", "expression_risk", "ambiguity"}


def verify_review_access_token(x_review_access_token: str | None = Header(default=None)) -> None:
    expected_token = app_settings.review_access_token
    if not expected_token:
        return
    if x_review_access_token != expected_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid review access token",
        )


@app.get("/api/health")
def health() -> dict[str, str]:
    return {
        "status": "ok",
        "service": "chinese-article-review-backend",
    }


def _issue_type_to_id_part(issue_type: str) -> str:
    normalized = "".join(character.lower() if character.isalnum() else "-" for character in issue_type)
    return "-".join(part for part in normalized.split("-") if part) or "issue"


def locate_issue_span(text: str, issue: dict) -> dict | None:
    original = issue.get("original")
    if not isinstance(original, str) or not original:
        return None

    start = text.find(original)
    if start == -1:
        return None

    issue["start_index"] = start
    issue["end_index"] = start + len(original)
    return issue


def _normalize_action_type(issue_type: str, replacement: str, raw_action_type: object) -> str:
    action_type = raw_action_type if raw_action_type in {"auto_fix", "manual_review"} else "manual_review"
    if action_type == "auto_fix" and not replacement.strip():
        return "manual_review"
    if issue_type in FORCED_MANUAL_REVIEW_TYPES:
        return "manual_review"
    return str(action_type)


def _build_llm_review_issue(issue: dict, sequence: int) -> ReviewIssue:
    issue_type = str(issue.get("type") or "llm_issue")
    replacement = str(issue.get("replacement") or "")

    return ReviewIssue(
        id=f"llm-{_issue_type_to_id_part(issue_type)}-{sequence}",
        type=issue_type,
        label=str(issue.get("label") or "AI审校"),
        severity=issue.get("severity") if issue.get("severity") in {"high", "medium", "low"} else "medium",
        original=str(issue.get("original") or ""),
        replacement=replacement,
        explanation=str(issue.get("explanation") or ""),
        suggestion=str(issue.get("suggestion") or "建议人工复核。"),
        start_index=int(issue["start_index"]),
        end_index=int(issue["end_index"]),
        source="llm",
        action_type=_normalize_action_type(issue_type, replacement, issue.get("action_type")),
    )


def _build_meta(
    *,
    review_mode: str,
    rule_issue_count: int,
    llm_issue_count: int,
    fallback_reason: str | None,
) -> ReviewMeta:
    settings = get_llm_settings()
    return ReviewMeta(
        review_mode=review_mode,
        llm_enabled=settings.enable_llm_review and settings.has_api_key,
        llm_provider=settings.llm_provider,
        llm_model=settings.llm_model,
        rule_issue_count=rule_issue_count,
        llm_issue_count=llm_issue_count,
        fallback_reason=fallback_reason,
    )


def _apply_replacements_locally(text: str, issues: list[ReviewIssue]) -> str:
    revised_text = text
    replaceable_issues = sorted(
        [issue for issue in issues if issue.action_type == "auto_fix" and issue.replacement and issue.replacement.strip()],
        key=lambda issue: issue.start_index,
        reverse=True,
    )

    for issue in replaceable_issues:
        if issue.start_index < 0 or issue.end_index > len(revised_text) or issue.start_index >= issue.end_index:
            continue
        if revised_text[issue.start_index : issue.end_index] != issue.original:
            continue
        revised_text = revised_text[: issue.start_index] + issue.replacement + revised_text[issue.end_index :]

    return revised_text


@app.post("/api/review", response_model=ReviewResult, dependencies=[Depends(verify_review_access_token)])
async def review_article(request: ReviewRequest) -> ReviewResult:
    settings = get_llm_settings()
    rule_result = review_article_by_rules(request.text)
    rule_issue_count = len(rule_result.issues)

    if not settings.enable_llm_review or not settings.has_api_key:
        rule_result.meta = _build_meta(
            review_mode="rule_only",
            rule_issue_count=rule_issue_count,
            llm_issue_count=0,
            fallback_reason="llm_disabled_or_missing_api_key",
        )
        return rule_result

    try:
        raw_llm_issues = await review_article_by_llm(request.text, request.article_type)
    except Exception as error:
        print(f"Warning: LLM review failed, returning rule-only result. {error.__class__.__name__}")
        rule_result.meta = _build_meta(
            review_mode="rule_only",
            rule_issue_count=rule_issue_count,
            llm_issue_count=0,
            fallback_reason="llm_request_failed",
        )
        return rule_result

    located_llm_issues: list[ReviewIssue] = []
    for raw_issue in raw_llm_issues:
        located_issue = locate_issue_span(request.text, raw_issue)
        if located_issue is None:
            continue
        located_llm_issues.append(_build_llm_review_issue(located_issue, len(located_llm_issues) + 1))

    if not located_llm_issues:
        rule_result.meta = _build_meta(
            review_mode="rule_only",
            rule_issue_count=rule_issue_count,
            llm_issue_count=0,
            fallback_reason=None,
        )
        return rule_result

    issues = sort_and_filter_overlapping_issues([*rule_result.issues, *located_llm_issues])
    return ReviewResult(
        text=request.text,
        issues=issues,
        summary=build_summary(issues),
        meta=_build_meta(
            review_mode="rule_llm",
            rule_issue_count=rule_issue_count,
            llm_issue_count=len(located_llm_issues),
            fallback_reason=None,
        ),
    )


@app.post("/api/rewrite", response_model=RewriteResult, dependencies=[Depends(verify_review_access_token)])
async def rewrite_article(request: RewriteRequest) -> RewriteResult:
    auto_fix_issues = [issue for issue in request.accepted_issues if issue.action_type == "auto_fix"]
    accepted_issue_dicts = [issue.dict() for issue in auto_fix_issues]

    if not accepted_issue_dicts:
        return RewriteResult(
            text=request.text,
            revised_text=request.text,
            applied_issue_count=0,
            llm_used=False,
            fallback_reason="no_auto_fix_issues",
        )

    try:
        revised_text = await rewrite_article_by_llm(
            request.text,
            accepted_issue_dicts,
            request.article_type,
        )
    except Exception as error:
        print(f"Warning: LLM rewrite failed, using local replacement fallback. {error.__class__.__name__}")
        revised_text = ""

    if revised_text:
        return RewriteResult(
            text=request.text,
            revised_text=revised_text,
            applied_issue_count=len(auto_fix_issues),
            llm_used=True,
            fallback_reason=None,
        )

    return RewriteResult(
        text=request.text,
        revised_text=_apply_replacements_locally(request.text, auto_fix_issues),
        applied_issue_count=len([issue for issue in auto_fix_issues if issue.replacement and issue.replacement.strip()]),
        llm_used=False,
        fallback_reason="llm_rewrite_unavailable",
    )
