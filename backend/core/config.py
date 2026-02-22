from pydantic_settings import BaseSettings
from functools import lru_cache


class Settings(BaseSettings):
    # App
    APP_NAME: str = "CodeQA"
    DEBUG: bool = False

    # Database
    DATABASE_URL: str
    CHROMA_HOST: str = "chromadb"
    CHROMA_PORT: int = 8001

    # Gemini
    GEMINI_API_KEY: str
    GEMINI_EMBED_MODEL: str = "gemini-embedding-001"
    GEMINI_CHAT_MODEL: str = "gemini-2.5-flash"

    # Ingestion
    MAX_UPLOAD_SIZE_MB: int = 50
    CHUNK_SIZE_LINES: int = 50
    CHUNK_OVERLAP_LINES: int = 10
    RETRIEVAL_TOP_K: int = 8
    EMBED_BATCH_SIZE: int = 100

    # History
    MAX_QA_HISTORY: int = 10

    model_config = {
        "env_file": "../.env",
        "env_file_encoding": "utf-8",
        "extra": "ignore",
    }


@lru_cache()
def get_settings() -> Settings:
    return Settings()