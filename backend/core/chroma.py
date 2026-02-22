import os
import asyncio
import logging
import chromadb
from chromadb.config import Settings as ChromaSettings
from core.config import get_settings
from functools import lru_cache

log = logging.getLogger(__name__)
settings = get_settings()


@lru_cache()
def get_chroma_client() -> chromadb.Client:
    """
    Return a singleton ChromaDB HTTP client.
    """
    host = os.getenv("CHROMA_HOST", settings.CHROMA_HOST)
    port = int(os.getenv("CHROMA_PORT", settings.CHROMA_PORT))

    log.info("Creating Chroma client for %s:%s", host, port)

    if not host:
        raise ValueError("CHROMA_HOST is not set")

    try:
        return chromadb.HttpClient(
            host=host,
            port=port,
            settings=ChromaSettings(anonymized_telemetry=False),
        )
    except Exception as e:
        log.exception("Failed to create Chroma HTTP client: %s", e)
        raise


def get_collection_name(codebase_id: str) -> str:
    """Each codebase gets its own ChromaDB collection."""
    return f"codebase_{codebase_id.replace('-', '_')}"


async def check_chroma_health() -> bool:
    """
    Non-blocking health check heartbeat
    """
    try:
        client = get_chroma_client()
        loop = asyncio.get_running_loop()
        await loop.run_in_executor(None, client.heartbeat)
        return True
    except Exception:
        return False