from __future__ import annotations
import uuid
from typing import Annotated, List
import os

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, delete
from sqlalchemy.ext.asyncio import AsyncSession

from core.database import get_db
from models.db import Codebase
from models.schemas import CodebaseResponse
from services.ingestion.embedder import delete_codebase_collection
from core.chroma import get_chroma_client, get_collection_name
import asyncio

router = APIRouter(prefix="/codebases", tags=["codebases"])


@router.get("/", response_model=List[CodebaseResponse])
async def list_codebases(db: Annotated[AsyncSession, Depends(get_db)]):
    """Return all codebases ordered by creation date descending."""
    result = await db.execute(
        select(Codebase).order_by(Codebase.created_at.desc())
    )
    return result.scalars().all()


@router.get("/{codebase_id}", response_model=CodebaseResponse)
async def get_codebase(
    codebase_id: uuid.UUID,
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Get a single codebase by ID."""
    result = await db.execute(select(Codebase).where(Codebase.id == codebase_id))
    cb = result.scalar_one_or_none()
    if not cb:
        raise HTTPException(status_code=404, detail="Codebase not found")
    return cb


@router.get("/{codebase_id}/status")
async def get_codebase_status(
    codebase_id: uuid.UUID,
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Lightweight polling endpoint for ingestion status."""
    result = await db.execute(select(Codebase).where(Codebase.id == codebase_id))
    cb = result.scalar_one_or_none()
    if not cb:
        raise HTTPException(status_code=404, detail="Codebase not found")
    return {
        "id": str(cb.id),
        "status": cb.status,
        "total_chunks": cb.total_chunks,
        "error_message": cb.error_message,
    }


@router.delete("/{codebase_id}", status_code=204)
async def delete_codebase(
    codebase_id: uuid.UUID,
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Delete a codebase and its ChromaDB collection."""
    result = await db.execute(select(Codebase).where(Codebase.id == codebase_id))
    cb = result.scalar_one_or_none()
    if not cb:
        raise HTTPException(status_code=404, detail="Codebase not found")

    # Remove from ChromaDB
    await delete_codebase_collection(str(codebase_id))

    # Remove from Postgres (cascades to qa_history)
    await db.execute(delete(Codebase).where(Codebase.id == codebase_id))
    await db.commit()


@router.get("/{codebase_id}/file")
async def get_codebase_file(
    codebase_id: uuid.UUID,
    path: str,
):
    """Return the reconstructed file content and the chunk ranges for highlights.

    This fetches all documents from the codebase's Chroma collection and
    assembles the full file by ordering chunks by `start_line`.
    """
    loop = asyncio.get_running_loop()
    client = get_chroma_client()
    collection_name = get_collection_name(str(codebase_id))

    try:
        collection = await loop.run_in_executor(None, lambda: client.get_collection(collection_name))
    except Exception:
        raise HTTPException(status_code=404, detail="Collection not found")

    # Get all documents + metadata (sync call dispatched to executor)
    try:
        results = await loop.run_in_executor(
            None,
            lambda: collection.get(include=["documents", "metadatas"]),
        )
    except Exception:
        raise HTTPException(status_code=500, detail="Failed to read collection")

    docs = results.get("documents", [])
    metas = results.get("metadatas", [])

    # results are returned per-tenant list; flatten
    flat_docs = []
    flat_metas = []
    if docs and isinstance(docs[0], list):
        flat_docs = docs[0]
    else:
        flat_docs = docs
    if metas and isinstance(metas[0], list):
        flat_metas = metas[0]
    else:
        flat_metas = metas

    # Collect chunks for the requested path
    path_norm = path.replace("\\", "/").lstrip("./")
    chunks = []
    for doc, meta in zip(flat_docs, flat_metas):
        if not meta:
            continue
        file_path = meta.get("file_path")
        if not file_path:
            continue
        if file_path.replace("\\", "/").endswith(path_norm):
            chunks.append({
                "start_line": int(meta.get("start_line", 0)),
                "end_line": int(meta.get("end_line", 0)),
                "content": doc,
            })

    # Fallbacks: if we didn't find any chunks by exact endswith match,
    # try matching by basename (filename only) and then by substring.
    if not chunks:
        target_basename = os.path.basename(path_norm)
        for doc, meta in zip(flat_docs, flat_metas):
            if not meta:
                continue
            file_path = meta.get("file_path")
            if not file_path:
                continue
            fp_norm = file_path.replace("\\", "/")
            if os.path.basename(fp_norm) == target_basename:
                chunks.append({
                    "start_line": int(meta.get("start_line", 0)),
                    "end_line": int(meta.get("end_line", 0)),
                    "content": doc,
                })

    if not chunks:
        for doc, meta in zip(flat_docs, flat_metas):
            if not meta:
                continue
            file_path = meta.get("file_path")
            if not file_path:
                continue
            fp_norm = file_path.replace("\\", "/")
            if path_norm in fp_norm or fp_norm in path_norm:
                chunks.append({
                    "start_line": int(meta.get("start_line", 0)),
                    "end_line": int(meta.get("end_line", 0)),
                    "content": doc,
                })

    if not chunks:
        raise HTTPException(status_code=404, detail="File not found in index")

    # Sort by start_line and stitch content; if there are gaps we insert newlines
    chunks.sort(key=lambda c: c["start_line"])
    lines = []
    for c in chunks:
        chunk_lines = c["content"].splitlines()
        if lines and not lines[-1].strip():
            pass
        lines.extend(chunk_lines)

    content = "\n".join(lines)
    highlights = [{"start_line": c["start_line"], "end_line": c["end_line"]} for c in chunks]

    return {"file_path": path, "content": content, "highlights": highlights}