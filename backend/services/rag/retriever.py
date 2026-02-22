from __future__ import annotations
import asyncio
import logging
from typing import List
from dataclasses import dataclass

from core.config import get_settings
from core.chroma import get_chroma_client, get_collection_name
from core.gemini import embed_query

log = logging.getLogger(__name__)
settings = get_settings()

# Cosine distance threshold — chunks with distance ≥ this value are too
# dissimilar to be useful and are discarded before citation / generation.
# ChromaDB returns cosine distance in [0, 2]; for well-embedded code a
# score above 0.75 is consistently noise.
DISTANCE_THRESHOLD = 0.75

# When doing MMR deduplication we bin each chunk into a "region" of this
# many lines. At most MMR_MAX_PER_REGION chunks from the same region are
# kept, preventing five nearly-identical windows from a hot file flooding
# the context.
_MMR_REGION_SIZE = 60
_MMR_MAX_PER_REGION = 2


@dataclass
class RetrievedChunk:
    file_path: str
    start_line: int
    end_line: int
    content: str
    language: str
    score: float  # cosine distance — lower = more similar


def _mmr_deduplicate(
    chunks: List[RetrievedChunk],
    top_k: int,
) -> List[RetrievedChunk]:
    """
    Maximum Marginal Relevance-style deduplication.

    Chunks are already sorted by ascending distance (best first).
    We greedily select the next best chunk that does not come from a
    region that already has _MMR_MAX_PER_REGION representatives.

    A "region" is identified by (file_path, start_line // _MMR_REGION_SIZE).
    This prevents a single hot 300-line file from occupying all top-K slots
    while also making the approach resilient to different chunk sizes.
    """
    region_counts: dict[tuple, int] = {}
    selected: List[RetrievedChunk] = []

    for chunk in chunks:
        region = (chunk.file_path, chunk.start_line // _MMR_REGION_SIZE)
        if region_counts.get(region, 0) < _MMR_MAX_PER_REGION:
            selected.append(chunk)
            region_counts[region] = region_counts.get(region, 0) + 1
        if len(selected) >= top_k:
            break

    return selected


async def retrieve_relevant_chunks(
    codebase_id: str,
    question: str,
    top_k: int | None = None,
    file_path_hint: str | None = None,
) -> List[RetrievedChunk]:
    """
    Embed the question and retrieve top-K most relevant chunks from ChromaDB.

    1. We fetch 3× top_k candidates from Chroma so that the distance-threshold
       filter and MMR deduplication have enough material to work with while
       still returning exactly top_k high-quality chunks.
    2. Distance threshold: discard chunks whose cosine distance exceeds
       DISTANCE_THRESHOLD (essentially irrelevant results).
    3. MMR deduplication: avoid flooding the context with multiple windows
       from the same file region.
    4. ChromaDB calls are dispatched via run_in_executor so they never block
       the async event loop.
    """
    k = top_k or settings.RETRIEVAL_TOP_K
    fetch_k = k * 3  # over-fetch to give the filter room to work

    loop = asyncio.get_running_loop()
    client = get_chroma_client()
    collection_name = get_collection_name(codebase_id)

    # Get collection (sync → executor) 
    try:
        collection = await loop.run_in_executor(
            None, lambda: client.get_collection(collection_name)
        )
    except Exception:
        return []

    count: int = await loop.run_in_executor(None, collection.count)
    if count == 0:
        return []

    # Embed query
    query_embedding = await embed_query(question)

    # Vector search (sync → executor) 
    n_results = min(fetch_k, count)
    results = await loop.run_in_executor(
        None,
        lambda: collection.query(
            query_embeddings=[query_embedding],
            n_results=n_results,
            include=["documents", "metadatas", "distances"],
        ),
    )

    if not results["ids"] or not results["ids"][0]:
        return []

    # Build candidate list
    candidates: List[RetrievedChunk] = []
    for i in range(len(results["ids"][0])):
        meta = results["metadatas"][0][i]
        doc  = results["documents"][0][i]
        dist = results["distances"][0][i]

        # Distance threshold filter
        if dist >= DISTANCE_THRESHOLD:
            log.debug(
                "Dropping chunk from %s (distance=%.3f ≥ threshold=%.3f)",
                meta["file_path"], dist, DISTANCE_THRESHOLD,
            )
            continue

        candidates.append(
            RetrievedChunk(
                file_path=meta["file_path"],
                start_line=meta["start_line"],
                end_line=meta["end_line"],
                content=doc,
                language=meta.get("language", "text"),
                score=dist,
            )
        )

    if not candidates:
        log.warning(
            "All %d retrieved chunks for codebase %s exceeded distance threshold %.2f",
            n_results, codebase_id, DISTANCE_THRESHOLD,
        )
        return []

    # If the caller provided a file_path_hint (resolved from the user's
    # question), prefer chunks from that file. We perform client-side
    # filtering because the ChromaDB HTTP client may not support the exact
    # metadata filtering syntax for every deployment.
    if file_path_hint:
        hint_norm = file_path_hint.replace("\\", "/").lstrip("./")
        filtered = [
            c for c in candidates
            if c.file_path.replace("\\", "/").lower().endswith(hint_norm.lower())
        ]
        if filtered:
            filtered.sort(key=lambda c: c.score)
            return _mmr_deduplicate(filtered, k)

    # MMR deduplication → final top-k
    return _mmr_deduplicate(candidates, k)