"""Small provider registry that keeps model configuration explicit."""

from dataclasses import dataclass
from os import getenv


@dataclass(frozen=True)
class ModelConfig:
    name: str
    base_url: str
    timeout_seconds: int


def get_default_model_config() -> ModelConfig:
    return ModelConfig(
        name=getenv("GEMMA_MODEL", "gemma2:9b-instruct-q4_0"),
        base_url=getenv("OLLAMA_BASE_URL", "http://localhost:11434"),
        timeout_seconds=int(getenv("GEMMA_TIMEOUT_SECONDS", "30")),
    )
