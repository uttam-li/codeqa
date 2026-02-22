from __future__ import annotations
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from core.database import get_db
from models.db import Codebase
import difflib
from typing import Iterable
from models.schemas import (
    QueryRequest, QueryResponse,
    RefactorRequest, RefactorResponse,
)
from services.rag.retriever import retrieve_relevant_chunks
from services.rag.generator import (
    generate_qa_answer_with_tags,
    generate_refactor_suggestion,
)
from services.history import save_qa

router = APIRouter(prefix="/query", tags=["query"])


@router.post("/", response_model=QueryResponse)
async def query_codebase(
    payload: QueryRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """
    Ask a question about a codebase.
    Returns answer text, file citations with snippets, and auto-generated tags.
    """
    # Verify codebase exists and is ready
    result = await db.execute(
        select(Codebase).where(Codebase.id == payload.codebase_id)
    )
    cb = result.scalar_one_or_none()
    if not cb:
        raise HTTPException(status_code=404, detail="Codebase not found")
    if cb.status == "processing":
        raise HTTPException(status_code=409, detail="Codebase is still being processed. Please wait.")
    if cb.status == "error":
        raise HTTPException(status_code=422, detail=f"Codebase ingestion failed: {cb.error_message}")

    def _flatten_file_tree(tree: dict, prefix: str = "") -> list[str]:
        files: list[str] = []
        for name, node in tree.items():
            path = f"{prefix}{name}" if not prefix else f"{prefix}/{name}"
            if node is None:
                files.append(path)
            else:
                files.extend(_flatten_file_tree(node, path))
        return files

    file_path_hint: str | None = None

    import re
    m = re.search(r"([\w\-.]{2,256}\.[a-zA-Z0-9]{1,5})", payload.question)
    if m and cb.file_tree:
        candidate = m.group(1)
        all_files = _flatten_file_tree(cb.file_tree)
        # Build a mapping from basename -> full paths
        basename_map: dict[str, list[str]] = {}
        for p in all_files:
            b = p.split("/")[-1]
            basename_map.setdefault(b.lower(), []).append(p)

        # Exact case-insensitive match first
        exact = basename_map.get(candidate.lower())
        if exact:
            file_path_hint = exact[0]
        else:
            # Fuzzy match against basenames
            basenames = list(basename_map.keys())
            close = difflib.get_close_matches(candidate.lower(), basenames, n=1, cutoff=0.6)
            if close:
                file_path_hint = basename_map[close[0]][0]

    # Retrieve relevant chunks (score-filtered + MMR-deduplicated)
    chunks = await retrieve_relevant_chunks(
        codebase_id=str(payload.codebase_id),
        question=payload.question,
        file_path_hint=file_path_hint,
    )

    # Generate answer, citations and tags in one call
    answer, citations, tags = await generate_qa_answer_with_tags(
        question=payload.question,
        chunks=chunks,
    )

    # Persist to history
    qa = await save_qa(
        db=db,
        codebase_id=payload.codebase_id,
        question=payload.question,
        answer=answer,
        citations=citations,
        tags=tags,
    )

    return QueryResponse(
        answer=answer,
        citations=citations,
        tags=tags,
        qa_id=qa.id,
    )


@router.post("/refactor", response_model=RefactorResponse)
async def refactor_snippet(payload: RefactorRequest):
    """
    Generate refactoring suggestions for a given code snippet.
    This is a differentiator feature, available on any citation card.
    """
    if not payload.snippet.strip():
        raise HTTPException(status_code=400, detail="Snippet cannot be empty")
    if len(payload.snippet) > 10_000:
        raise HTTPException(status_code=400, detail="Snippet too large (max 10,000 chars)")

    suggestion = await generate_refactor_suggestion(
        file_path=payload.file_path,
        snippet=payload.snippet,
        language=payload.language,
    )

    return RefactorResponse(suggestion=suggestion, file_path=payload.file_path)