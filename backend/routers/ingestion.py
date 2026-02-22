from __future__ import annotations
import asyncio
import uuid
import logging
from typing import Annotated

from fastapi import APIRouter, UploadFile, File, HTTPException, BackgroundTasks, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from core.database import get_db
from core.config import get_settings
from models.db import Codebase
from models.schemas import CodebaseCreate, CodebaseResponse
from services.ingestion.zip_handler import process_zip
from services.ingestion.github_handler import process_github
from services.ingestion.embedder import embed_and_store_chunks, delete_codebase_collection

logger = logging.getLogger(__name__)
settings = get_settings()

router = APIRouter(prefix="/ingest", tags=["ingestion"])


async def _run_ingestion(
    codebase_id: uuid.UUID,
    source: str,  # "zip" | "github"
    data: bytes | str,  # bytes for zip and str for github url
):
    """Background task: process codebase and store embeddings."""
    from core.database import AsyncSessionLocal
    from models.db import Codebase

    async with AsyncSessionLocal() as db:
        cb = None
        try:
            if source == "zip":
                name, chunks, file_tree, _ = process_zip(data)
            else:
                name, chunks, file_tree, _ = await process_github(data)

            # Store embeddings in ChromaDB
            total = await embed_and_store_chunks(str(codebase_id), chunks)

            # Update codebase record
            result = await db.execute(select(Codebase).where(Codebase.id == codebase_id))
            cb = result.scalar_one_or_none()
            if cb:
                cb.status = "ready"
                cb.file_tree = file_tree
                cb.total_chunks = total
                if source == "github":
                    cb.name = name
                await db.commit()

        except Exception as e:
            logger.exception(f"Ingestion failed for codebase {codebase_id}: {e}")
            await db.rollback()
            # Re-fetch inside the same session after rollback
            try:
                result = await db.execute(select(Codebase).where(Codebase.id == codebase_id))
                cb = result.scalar_one_or_none()
                if cb:
                    cb.status = "error"
                    cb.error_message = str(e)[:500]
                    await db.commit()
            except Exception:
                logger.exception("Failed to persist error status for codebase %s", codebase_id)


@router.post("/zip", response_model=CodebaseResponse, status_code=202)
async def ingest_zip(
    background_tasks: BackgroundTasks,
    db: Annotated[AsyncSession, Depends(get_db)],
    file: UploadFile = File(...),
):
    """Upload a ZIP file for ingestion."""
    # Validate file type
    if not file.filename or not file.filename.endswith(".zip"):
        raise HTTPException(status_code=400, detail="Only .zip files are accepted")

    # Read and validate size
    content = await file.read()
    max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
    if len(content) > max_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"File too large. Maximum size is {settings.MAX_UPLOAD_SIZE_MB}MB",
        )

    if len(content) == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")

    # Create codebase record
    name = file.filename.removesuffix(".zip") or "uploaded_project"
    cb = Codebase(
        name=name,
        source_type="zip",
        status="processing",
    )
    db.add(cb)
    await db.commit()
    await db.refresh(cb)

    # Kick off background ingestion
    background_tasks.add_task(_run_ingestion, cb.id, "zip", content)

    return cb


@router.post("/github", response_model=CodebaseResponse, status_code=202)
async def ingest_github(
    payload: CodebaseCreate,
    background_tasks: BackgroundTasks,
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Connect a public GitHub repository."""
    parts = payload.source_url.rstrip("/").split("/")
    name = parts[-1] if parts else "github_project"

    cb = Codebase(
        name=name,
        source_type="github",
        source_url=payload.source_url,
        status="processing",
    )
    db.add(cb)
    await db.commit()
    await db.refresh(cb)

    background_tasks.add_task(_run_ingestion, cb.id, "github", payload.source_url)

    return cb