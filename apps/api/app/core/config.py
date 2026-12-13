from __future__ import annotations

import os
import re
from dataclasses import dataclass
from typing import Literal

from dotenv import load_dotenv

load_dotenv()


def _env(name: str, default: str = "") -> str:
    return os.environ.get(name, default)


def _env_int(name: str, default: int) -> int:
    raw = os.environ.get(name)
    return int(raw) if raw else default


def _env_list(name: str, default: tuple[str, ...]) -> tuple[str, ...]:
    raw = os.environ.get(name)
    if not raw:
        return default
    return tuple(part.strip() for part in raw.split(",") if part.strip())


@dataclass(frozen=True)
class Settings:
    app_env: Literal["local", "staging", "production"]
    app_log_level: str
    app_base_url: str
    cors_origins: tuple[str, ...]

    database_url: str
    storage_dir: str
    storage_public_base_url: str

    jwt_secret: str
    jwt_access_ttl_seconds: int
    jwt_refresh_ttl_seconds: int

    ai_default_llm_provider: str
    ai_default_image_provider: str
    ai_default_3d_provider: str
    ai_default_region: str

    replicate_api_token: str
    qwen_api_key: str
    qwen_base_url: str
    deepseek_api_key: str
    anthropic_api_key: str
    openai_api_key: str
    minimax_api_key: str
    minimax_base_url: str
    live_generation_enabled: bool


_INSECURE_JWT_DEFAULT = "dev-insecure-change-me"
_JWT_PLACEHOLDERS = {_INSECURE_JWT_DEFAULT, "change-me-to-32-random-bytes"}


def load_settings() -> Settings:
    match _env("APP_ENV", "local"):
        case "local" | "staging" | "production" as env:
            pass
        case _:
            raise ValueError("APP_ENV must be local, staging, or production")

    live_generation = _env("LIVE_GENERATION_ENABLED", "false")
    if live_generation not in ("true", "false"):
        raise ValueError("LIVE_GENERATION_ENABLED must be true or false")
    if live_generation == "true" and env != "local":
        raise RuntimeError("LIVE_GENERATION_ENABLED is restricted to local development")

    jwt_secret = _env("JWT_SECRET", _INSECURE_JWT_DEFAULT)
    if (env != "local" or live_generation == "true") and (
        jwt_secret in _JWT_PLACEHOLDERS
        or re.fullmatch(r"[A-Za-z0-9_-]{43,}", jwt_secret) is None
        or len(set(jwt_secret)) < 16
        or re.fullmatch(r"(.{1,32})\1+", jwt_secret) is not None
    ):
        raise RuntimeError(
            "JWT_SECRET must be a URL-safe token generated from at least 32 random bytes "
            "outside offline local development."
        )

    return Settings(
        app_env=env,
        app_log_level=_env("APP_LOG_LEVEL", "info"),
        app_base_url=_env("APP_BASE_URL", "http://localhost:8000"),
        cors_origins=_env_list(
            "APP_CORS_ORIGINS",
            ("http://localhost:5173", "http://127.0.0.1:5173"),
        ),
        database_url=_env("DATABASE_URL", "sqlite:///./dormvibe.db"),
        storage_dir=_env("STORAGE_DIR", "./storage"),
        storage_public_base_url=_env(
            "STORAGE_PUBLIC_BASE_URL", "http://localhost:8000/storage"
        ),
        jwt_secret=jwt_secret or _INSECURE_JWT_DEFAULT,
        jwt_access_ttl_seconds=_env_int("JWT_ACCESS_TTL_SECONDS", 900),
        jwt_refresh_ttl_seconds=_env_int("JWT_REFRESH_TTL_SECONDS", 2592000),
        ai_default_llm_provider=_env("AI_DEFAULT_LLM_PROVIDER", "qwen"),
        ai_default_image_provider=_env("AI_DEFAULT_IMAGE_PROVIDER", "replicate"),
        ai_default_3d_provider=_env("AI_DEFAULT_3D_PROVIDER", "replicate"),
        ai_default_region=_env("AI_DEFAULT_REGION", "cn"),
        replicate_api_token=_env("REPLICATE_API_TOKEN"),
        qwen_api_key=_env("QWEN_API_KEY"),
        qwen_base_url=_env(
            "QWEN_BASE_URL", "https://dashscope.aliyuncs.com/compatible-mode/v1"
        ),
        deepseek_api_key=_env("DEEPSEEK_API_KEY"),
        anthropic_api_key=_env("ANTHROPIC_API_KEY"),
        openai_api_key=_env("OPENAI_API_KEY"),
        minimax_api_key=_env("MINIMAX_API_KEY"),
        minimax_base_url=_env("MINIMAX_BASE_URL", "https://api.minimaxi.com/v1"),
        live_generation_enabled=live_generation == "true",
    )


settings = load_settings()


def get_settings() -> Settings:
    return settings
