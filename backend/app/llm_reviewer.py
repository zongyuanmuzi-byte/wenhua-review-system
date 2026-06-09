import json
import re
from typing import Any

import httpx

from .config import get_llm_settings


SYSTEM_PROMPT = """你是中文机构文稿审校助手，面向文化中心、公众号、官网新闻稿、活动通知等正式发布场景。
你的任务不是重写文章，而是发现问题并标注风险。

只允许输出 JSON，不要输出 Markdown，不要输出解释性前后缀。
返回 JSON 格式必须是：
{
  "issues": [
    {
      "type": "grammar",
      "label": "语法问题",
      "severity": "medium",
      "original": "原文中的问题片段",
      "replacement": "可直接替换 original 的短文本；不确定则为空字符串",
      "explanation": "为什么这里可能有问题",
      "suggestion": "给人工审稿人的建议",
      "action_type": "auto_fix 或 manual_review"
    }
  ]
}

action_type 规则：
- auto_fix：只用于局部、文字层面、低风险、且有安全短 replacement 的问题。
- manual_review：用于事实、数字核验、机构名、人名、活动信息、政治/外交/机构语气、合规风险、语义不清、没有安全 replacement 的问题。
- 如果不确定，必须使用 manual_review。
- 如果 replacement 为空，通常必须使用 manual_review。
- fact_check、compliance_risk、expression_risk、ambiguity 默认必须是 manual_review。

字段要求：
- type: 英文类型，例如 grammar / expression_risk / fact_check / compliance_risk / style / ambiguity
- label: 中文标签，例如 语法问题 / 表达不严谨 / 事实待核查 / 合规风险 / 表达优化 / 指代不清
- severity: 只能是 high / medium / low
- original: 必须是原文中真实连续出现的片段，不能改写，不能概括
- replacement: 必须是可直接替换 original 的短文本；没有把握就留空字符串
- explanation: 简明说明问题原因
- suggestion: 只给建议，不替用户改全文

不要编造事实，不要过度审查，不要把正常表达强行判定为错误。
规则检测已覆盖手机号、邮箱、英文逗号、重复词、约150余名等确定性规则问题，不要重复这些确定性规则问题。"""


REWRITE_SYSTEM_PROMPT = """你是中文机构文稿修改助手。
你只允许根据用户已经采纳且允许自动修改的审校建议修改文章。
不要新增事实，不要扩写，不要改写未被建议覆盖的内容，不要改变原文段落结构。
如果某条建议包含 replacement，优先使用 replacement 精确替换对应 original。
只返回 JSON，不要返回 Markdown 或解释。
JSON 格式必须是：
{
  "revised_text": "修改后的完整文章"
}
"""


def _build_user_prompt(text: str, article_type: str) -> str:
    return f"""文章类型：{article_type}

请审校以下中文文章，只标注问题，不要改写全文。

文章正文：
{text}

请只返回 JSON。"""


def _build_rewrite_user_prompt(text: str, article_type: str, accepted_issues: list[dict[str, Any]]) -> str:
    compact_issues = [
        {
            "id": issue.get("id"),
            "type": issue.get("type"),
            "label": issue.get("label"),
            "original": issue.get("original"),
            "replacement": issue.get("replacement") or "",
            "suggestion": issue.get("suggestion"),
            "start_index": issue.get("start_index"),
            "end_index": issue.get("end_index"),
            "source": issue.get("source"),
            "action_type": issue.get("action_type"),
        }
        for issue in accepted_issues
    ]

    return f"""文章类型：{article_type}

请根据以下“已加入一键修改”的建议修改文章。
要求：
1. 只修改这些建议涉及的位置。
2. 不要修改其他文字、标点、段落和顺序。
3. 对有 replacement 的建议，按 replacement 替换对应 original。

已加入一键修改的建议 JSON：
{json.dumps(compact_issues, ensure_ascii=False)}

原文：
{text}

请只返回 JSON。"""


def _strip_json_code_fence(content: str) -> str:
    stripped = content.strip()
    fence_match = re.fullmatch(r"```(?:json)?\s*(.*?)\s*```", stripped, flags=re.DOTALL | re.IGNORECASE)
    if fence_match:
        return fence_match.group(1).strip()
    return stripped


def _normalize_issue(raw_issue: Any) -> dict[str, Any] | None:
    if not isinstance(raw_issue, dict):
        return None

    original = raw_issue.get("original")
    if not isinstance(original, str) or not original.strip():
        return None

    severity = raw_issue.get("severity")
    if severity not in {"high", "medium", "low"}:
        severity = "medium"

    issue_type = raw_issue.get("type")
    if not isinstance(issue_type, str) or not issue_type.strip():
        issue_type = "llm_issue"

    label = raw_issue.get("label")
    if not isinstance(label, str) or not label.strip():
        label = "AI审校"

    explanation = raw_issue.get("explanation")
    if not isinstance(explanation, str):
        explanation = ""

    suggestion = raw_issue.get("suggestion")
    if not isinstance(suggestion, str) or not suggestion.strip():
        suggestion = "建议人工复核。"

    replacement = raw_issue.get("replacement")
    if not isinstance(replacement, str):
        replacement = ""

    action_type = raw_issue.get("action_type")
    if action_type not in {"auto_fix", "manual_review"}:
        action_type = "manual_review"

    return {
        "type": issue_type,
        "label": label,
        "severity": severity,
        "original": original.strip(),
        "replacement": replacement.strip(),
        "explanation": explanation,
        "suggestion": suggestion,
        "source": "llm",
        "action_type": action_type,
    }


def _parse_llm_content(content: str) -> list[dict[str, Any]]:
    try:
        parsed = json.loads(_strip_json_code_fence(content))
    except json.JSONDecodeError:
        print("Warning: failed to parse LLM review JSON.")
        return []

    issues = parsed.get("issues") if isinstance(parsed, dict) else None
    if not isinstance(issues, list):
        return []

    normalized_issues: list[dict[str, Any]] = []
    for issue in issues:
        normalized_issue = _normalize_issue(issue)
        if normalized_issue is not None:
            normalized_issues.append(normalized_issue)

    return normalized_issues


def _parse_rewrite_content(content: str) -> str:
    try:
        parsed = json.loads(_strip_json_code_fence(content))
    except json.JSONDecodeError:
        return ""

    revised_text = parsed.get("revised_text") if isinstance(parsed, dict) else None
    return revised_text if isinstance(revised_text, str) else ""


async def _request_chat_completion(
    client: httpx.AsyncClient,
    url: str,
    headers: dict[str, str],
    payload: dict[str, Any],
) -> dict[str, Any]:
    response = await client.post(url, headers=headers, json=payload)
    response.raise_for_status()
    return response.json()


async def review_article_by_llm(text: str, article_type: str = "通用文章") -> list[dict[str, Any]]:
    settings = get_llm_settings()

    if not settings.enable_llm_review or not settings.has_api_key:
        return []

    url = f"{settings.llm_base_url.rstrip('/')}/chat/completions"
    headers = {
        "Authorization": f"Bearer {settings.llm_api_key}",
        "Content-Type": "application/json",
    }
    payload: dict[str, Any] = {
        "model": settings.llm_model,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": _build_user_prompt(text, article_type)},
        ],
        "temperature": 0.2,
        "response_format": {"type": "json_object"},
    }

    async with httpx.AsyncClient(timeout=settings.llm_timeout_seconds) as client:
        try:
            data = await _request_chat_completion(client, url, headers, payload)
        except httpx.HTTPStatusError:
            payload_without_response_format = dict(payload)
            payload_without_response_format.pop("response_format", None)
            data = await _request_chat_completion(client, url, headers, payload_without_response_format)

    content = data["choices"][0]["message"]["content"]
    if not isinstance(content, str):
        return []
    return _parse_llm_content(content)


async def rewrite_article_by_llm(
    text: str,
    accepted_issues: list[dict[str, Any]],
    article_type: str = "通用文章",
) -> str:
    settings = get_llm_settings()

    if not settings.enable_llm_review or not settings.has_api_key:
        return ""

    url = f"{settings.llm_base_url.rstrip('/')}/chat/completions"
    headers = {
        "Authorization": f"Bearer {settings.llm_api_key}",
        "Content-Type": "application/json",
    }
    payload: dict[str, Any] = {
        "model": settings.llm_model,
        "messages": [
            {"role": "system", "content": REWRITE_SYSTEM_PROMPT},
            {"role": "user", "content": _build_rewrite_user_prompt(text, article_type, accepted_issues)},
        ],
        "temperature": 0.1,
        "response_format": {"type": "json_object"},
    }

    async with httpx.AsyncClient(timeout=settings.llm_timeout_seconds) as client:
        try:
            data = await _request_chat_completion(client, url, headers, payload)
        except httpx.HTTPStatusError:
            payload_without_response_format = dict(payload)
            payload_without_response_format.pop("response_format", None)
            data = await _request_chat_completion(client, url, headers, payload_without_response_format)

    content = data["choices"][0]["message"]["content"]
    if not isinstance(content, str):
        return ""
    return _parse_rewrite_content(content)
