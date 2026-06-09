import re

from .schemas import ReviewIssue, ReviewResult, ReviewSummary


AUTO_FIX_TYPES = {"duplicate_word", "number_expression", "punctuation"}

CAUTION_WORD_RULES = [
    {
        "term": "隆重召开",
        "type": "caution_word",
        "label": "慎用词",
        "severity": "medium",
        "explanation": "正式宣传语境中“隆重”可能显得夸大，建议根据发布场景人工复核。",
        "suggestion": "建议慎用“隆重”，可考虑使用更客观、平实的表述。",
    }
]

RULE_META = {
    "duplicate_word": {
        "label": "重复词",
        "severity": "high",
        "explanation": "连续重复出现相同词语，疑似输入错误。",
        "suggestion": "建议删除重复内容，保留一次即可。",
    },
    "number_expression": {
        "label": "数字表达",
        "severity": "medium",
        "explanation": "“约/大约”和“余/多”都表示概数，不建议同时使用。",
        "suggestion": "建议使用“约150名”或“150余名”这类更规范表达。",
    },
    "privacy": {
        "label": "隐私信息",
        "severity": "high",
        "explanation": "正文中包含疑似个人联系方式，公开发布前需要确认是否允许公开。",
        "suggestion": "建议人工确认是否需要脱敏或删除。",
    },
    "punctuation": {
        "label": "标点问题",
        "severity": "low",
        "explanation": "中文正文中出现英文逗号，建议统一为中文标点。",
        "suggestion": "建议将英文逗号替换为中文逗号。",
    },
}


def _get_action_type(issue_type: str, replacement: str | None) -> str:
    return "auto_fix" if issue_type in AUTO_FIX_TYPES and replacement and replacement.strip() else "manual_review"


def _create_rule_issue(
    *,
    issue_id: str,
    issue_type: str,
    label: str,
    severity: str,
    original: str,
    explanation: str,
    suggestion: str,
    start_index: int,
    end_index: int,
    replacement: str | None = None,
) -> ReviewIssue:
    return ReviewIssue(
        id=issue_id,
        type=issue_type,
        label=label,
        severity=severity,
        original=original,
        replacement=replacement,
        explanation=explanation,
        suggestion=suggestion,
        start_index=start_index,
        end_index=end_index,
        source="rule",
        action_type=_get_action_type(issue_type, replacement),
    )


def _create_meta_issue(
    issue_id: str,
    issue_type: str,
    original: str,
    start_index: int,
    end_index: int,
    replacement: str | None = None,
) -> ReviewIssue:
    meta = RULE_META[issue_type]
    return _create_rule_issue(
        issue_id=issue_id,
        issue_type=issue_type,
        label=meta["label"],
        severity=meta["severity"],
        original=original,
        replacement=replacement,
        explanation=meta["explanation"],
        suggestion=meta["suggestion"],
        start_index=start_index,
        end_index=end_index,
    )


def _duplicate_replacement(original: str) -> str:
    return original[: len(original) // 2]


def _number_replacement(original: str) -> str:
    return re.sub(r"(约|大约)(\d+)(余|多)(名|人|位|个)", r"\1\2\4", original)


def check_caution_words(text: str) -> list[ReviewIssue]:
    issues: list[ReviewIssue] = []

    for rule in CAUTION_WORD_RULES:
        from_index = 0
        match_index = text.find(rule["term"], from_index)

        while match_index != -1:
            issues.append(
                _create_rule_issue(
                    issue_id=f"rule-caution-{len(issues) + 1}",
                    issue_type=rule["type"],
                    label=rule["label"],
                    severity=rule["severity"],
                    original=rule["term"],
                    explanation=rule["explanation"],
                    suggestion=rule["suggestion"],
                    start_index=match_index,
                    end_index=match_index + len(rule["term"]),
                    replacement="",
                )
            )
            from_index = match_index + len(rule["term"])
            match_index = text.find(rule["term"], from_index)

    return issues


def check_duplicate_words(text: str) -> list[ReviewIssue]:
    return [
        _create_meta_issue(
            issue_id=f"rule-duplicate-{index}",
            issue_type="duplicate_word",
            original=match.group(0),
            replacement=_duplicate_replacement(match.group(0)),
            start_index=match.start(),
            end_index=match.end(),
        )
        for index, match in enumerate(re.finditer(r"([\u4e00-\u9fff]{2,4})\1", text), start=1)
    ]


def check_number_expressions(text: str) -> list[ReviewIssue]:
    return [
        _create_meta_issue(
            issue_id=f"rule-number-{index}",
            issue_type="number_expression",
            original=match.group(0),
            replacement=_number_replacement(match.group(0)),
            start_index=match.start(),
            end_index=match.end(),
        )
        for index, match in enumerate(re.finditer(r"(?:约|大约)\d+(?:余|多)(?:名|人|位|个)", text), start=1)
    ]


def check_privacy_info(text: str) -> list[ReviewIssue]:
    phone_issues = [
        _create_meta_issue(
            issue_id=f"rule-privacy-phone-{index}",
            issue_type="privacy",
            original=match.group(0),
            start_index=match.start(),
            end_index=match.end(),
        )
        for index, match in enumerate(re.finditer(r"1[3-9]\d{9}", text), start=1)
    ]

    email_issues = [
        _create_meta_issue(
            issue_id=f"rule-privacy-email-{index}",
            issue_type="privacy",
            original=match.group(0),
            start_index=match.start(),
            end_index=match.end(),
        )
        for index, match in enumerate(
            re.finditer(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", text),
            start=1,
        )
    ]

    return [*phone_issues, *email_issues]


def check_punctuation_issues(text: str) -> list[ReviewIssue]:
    return [
        _create_meta_issue(
            issue_id=f"rule-punctuation-{index}",
            issue_type="punctuation",
            original=match.group(0),
            replacement="，",
            start_index=match.start(),
            end_index=match.end(),
        )
        for index, match in enumerate(re.finditer(r"(?<=[\u4e00-\u9fff]),(?=[\u4e00-\u9fff])", text), start=1)
    ]


def build_summary(issues: list[ReviewIssue]) -> ReviewSummary:
    return ReviewSummary(
        total=len(issues),
        high=sum(1 for issue in issues if issue.severity == "high"),
        medium=sum(1 for issue in issues if issue.severity == "medium"),
        low=sum(1 for issue in issues if issue.severity == "low"),
    )


def sort_and_filter_overlapping_issues(issues: list[ReviewIssue]) -> list[ReviewIssue]:
    accepted_issues: list[ReviewIssue] = []

    for issue in sorted(issues, key=lambda item: (item.start_index, item.end_index)):
        overlaps_accepted_issue = any(
            issue.start_index < accepted.end_index and issue.end_index > accepted.start_index
            for accepted in accepted_issues
        )

        if not overlaps_accepted_issue:
            accepted_issues.append(issue)

    return accepted_issues


def review_article_by_rules(text: str) -> ReviewResult:
    issues = sort_and_filter_overlapping_issues(
        [
            *check_caution_words(text),
            *check_duplicate_words(text),
            *check_number_expressions(text),
            *check_privacy_info(text),
            *check_punctuation_issues(text),
        ]
    )
    issues = [issue for issue in issues if text[issue.start_index : issue.end_index] == issue.original]

    return ReviewResult(text=text, issues=issues, summary=build_summary(issues))
