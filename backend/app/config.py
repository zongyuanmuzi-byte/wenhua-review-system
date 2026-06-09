import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv


ENV_PATH = Path(__file__).resolve().parents[1] / ".env"
load_dotenv(ENV_PATH)


def _read_bool(name: str, default: bool = False) -> bool:
    value = os.getenv(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _read_int(name: str, default: int) -> int:
    value = os.getenv(name)
    if value is None:
        return default


def _read_first(*names: str, default: str = "") -> str:
    for name in names:
        value = os.getenv(name)
        if value is not None and value.strip():
            return value.strip()
    return default


def _read_csv(name: str, default: list[str]) -> list[str]:
    value = os.getenv(name)
    if value is None:
        return default
    items = [item.strip() for item in value.split(",") if item.strip()]
    return items or default
    try:
        return int(value)
    except ValueError:
        return default


@dataclass(frozen=True)
class LLMSettings:
    enable_llm_review: bool
    llm_provider: str
    llm_api_key: str
    llm_base_url: str
    llm_model: str
    llm_timeout_seconds: int

    @property
    def has_api_key(self) -> bool:
        return bool(self.llm_api_key.strip())


@dataclass(frozen=True)
class AppSettings:
    frontend_origins: list[str]
    review_access_token: str


def get_llm_settings() -> LLMSettings:
    return LLMSettings(
        enable_llm_review=_read_bool("ENABLE_LLM_REVIEW", False),
        llm_provider=_read_first("LLM_PROVIDER", default="deepseek"),
        llm_api_key=_read_first("LLM_API_KEY", "DEEPSEEK_API_KEY"),
        llm_base_url=_read_first("LLM_BASE_URL", "DEEPSEEK_BASE_URL", default="https://api.deepseek.com"),
        llm_model=_read_first("LLM_MODEL", "DEEPSEEK_MODEL", default="deepseek-chat"),
        llm_timeout_seconds=_read_int("LLM_TIMEOUT_SECONDS", 30),
    )


def get_app_settings() -> AppSettings:
    return AppSettings(
        frontend_origins=_read_csv(
            "FRONTEND_ORIGINS",
            ["http://127.0.0.1:5174", "http://localhost:5174"],
        ),
        review_access_token=_read_first("REVIEW_ACCESS_TOKEN"),
    )
