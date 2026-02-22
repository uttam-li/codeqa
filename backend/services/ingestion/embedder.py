from __future__ import annotations
import asyncio
import uuid
import logging
from typing import List

from core.config import get_settings
from core.chroma import get_chroma_client, get_collection_name
from core.gemini import embed_texts
from services.ingestion.chunker import CodeChunk, build_chunk_text_for_embedding

log = logging.getLogger(__name__)
settings = get_settings()

_MAX_CONCURRENT_EMBED_BATCHES = 3


async def _embed_batch_guarded(
    sem: asyncio.Semaphore,
    texts: List[str],
    batch_index: int,
) -> List[List[float]]:
    """Embed one batch, respecting the concurrency semaphore."""
    async with sem:
        log.debug("Embedding batch %d (%d texts)", batch_index, len(texts))
        return await embed_texts(texts)


async def embed_and_store_chunks(
    codebase_id: str,
    chunks: List[CodeChunk],
) -> int:
    """
    Embed all chunks in parallel batches and store them in ChromaDB.

    Returns the number of chunks stored.
    """
    if not chunks:
        return 0

    loop = asyncio.get_running_loop()
    client = get_chroma_client()
    collection_name = get_collection_name(codebase_id)

    # Create / retrieve collection (off the event loop – sync call)
    collection = await loop.run_in_executor(
        None,
        lambda: client.get_or_create_collection(
            name=collection_name,
            metadata={"hnsw:space": "cosine"},
        ),
    )

    batch_size = settings.EMBED_BATCH_SIZE
    sem = asyncio.Semaphore(_MAX_CONCURRENT_EMBED_BATCHES)

    # Build all batches
    batches: List[List[CodeChunk]] = []
    for i in range(0, len(chunks), batch_size):
        batches.append(chunks[i : i + batch_size])

    # Embed all batches concurrently
    text_batches = [
        [build_chunk_text_for_embedding(c) for c in batch]
        for batch in batches
    ]
    embedding_results: List[List[List[float]]] = await asyncio.gather(
        *[
            _embed_batch_guarded(sem, texts, idx)
            for idx, texts in enumerate(text_batches)
        ]
    )

    # Write to ChromaDB (sync → executor) 
    total_stored = 0

    def _store_batch(batch: List[CodeChunk], embeddings: List[List[float]]) -> int:
        collection.add(
            ids=[str(uuid.uuid4()) for _ in batch],
            embeddings=embeddings,
            documents=[c.content for c in batch],
            metadatas=[
                {
                    "file_path": c.file_path,
                    "start_line": c.start_line,
                    "end_line": c.end_line,
                    "language": c.language,
                    "codebase_id": codebase_id,
                }
                for c in batch
            ],
        )
        return len(batch)

    for batch, embeddings in zip(batches, embedding_results):
        stored = await loop.run_in_executor(None, _store_batch, batch, embeddings)
        total_stored += stored

    log.info(
        "Stored %d chunks for codebase %s (%d batches)",
        total_stored, codebase_id, len(batches),
    )
    return total_stored

async def delete_codebase_collection(codebase_id: str) -> None:
    """Remove a codebase's ChromaDB collection."""
    loop = asyncio.get_running_loop()
    client = get_chroma_client()
    collection_name = get_collection_name(codebase_id)
    try:
        await loop.run_in_executor(
            None, lambda: client.delete_collection(collection_name)
        )
    except Exception:
        pass  # Collection may not exist