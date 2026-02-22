from functools import lru_cache
from typing import List

from google import genai
from google.genai import types

from core.config import get_settings

settings = get_settings()


@lru_cache(maxsize=1)
def _get_client() -> genai.Client:
    """
    Singleton client. Cached so we reuse the same HTTP connection pool
    across the application lifetime.
    """
    return genai.Client(api_key=settings.GEMINI_API_KEY)


# Embeddings
async def embed_texts(texts: List[str]) -> List[List[float]]:
    """
    Embed a batch of document texts using gemini-embedding-001.
    Returns a list of float vectors, one per input text.
    """
    client = _get_client()

    response = await client.aio.models.embed_content(
        model=settings.GEMINI_EMBED_MODEL,
        contents=texts,
        config=types.EmbedContentConfig(
            task_type="RETRIEVAL_DOCUMENT",
        ),
    )

    # response.embeddings: List[ContentEmbedding]
    # Each ContentEmbedding has a .values attribute (List[float])
    return [embedding.values for embedding in response.embeddings]


async def embed_query(text: str) -> List[float]:
    """
    Embed a single query string using gemini-embedding-001.
    Returns a single float vector.
    """
    client = _get_client()

    response = await client.aio.models.embed_content(
        model=settings.GEMINI_EMBED_MODEL,
        contents=[text],
        config=types.EmbedContentConfig(
            task_type="RETRIEVAL_QUERY",
        ),
    )

    return response.embeddings[0].values


# Generation

async def generate_answer(system_prompt: str, user_prompt: str) -> str:
    """
    Generate a response using Gemini Flash.
    """
    client = _get_client()

    response = await client.aio.models.generate_content(
        model=settings.GEMINI_CHAT_MODEL,
        contents=user_prompt,
        config=types.GenerateContentConfig(
            system_instruction=system_prompt,
            temperature=0.2,          # lower = more deterministic for code Q&A
            max_output_tokens=8192,
        ),
    )

    return response.text


# Health
async def check_llm_health() -> bool:
    """
    Ping Gemini with a minimal embed call to verify API key + connectivity.
    Uses embed (cheaper + faster) rather than generate for a health check.
    """
    try:
        result = await embed_texts(["health check"])
        return len(result) > 0 and len(result[0]) > 0
    except Exception:
        return False