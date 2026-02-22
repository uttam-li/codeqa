from __future__ import annotations
import uuid
from typing import Annotated, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from core.database import get_db
from models.db import Codebase, QAHistory
from models.schemas import QAHistoryResponse, Citation
from services.history import get_history, delete_qa

router = APIRouter(prefix="/history", tags=["history"])


@router.get("/{codebase_id}", response_model=List[QAHistoryResponse])
async def list_history(
    codebase_id: uuid.UUID,
    db: Annotated[AsyncSession, Depends(get_db)],
    search: Optional[str] = Query(None, description="Search in question text"),
    tag: Optional[str] = Query(None, description="Filter by tag"),
):
    """Get Q&A history for a codebase with optional search and tag filter."""
    # Verify codebase exists
    result = await db.execute(select(Codebase).where(Codebase.id == codebase_id))
    if not result.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Codebase not found")

    items = await get_history(db, codebase_id, search=search, tag=tag)

    # Deserialize citations JSON -> Citation objects
    response = []
    for item in items:
        citations = []
        if item.citations:
            for c in item.citations:
                try:
                    citations.append(Citation(**c))
                except Exception:
                    pass
        response.append(
            QAHistoryResponse(
                id=item.id,
                codebase_id=item.codebase_id,
                question=item.question,
                answer=item.answer,
                citations=citations,
                tags=item.tags or [],
                created_at=item.created_at,
            )
        )

    return response


@router.delete("/{qa_id}", status_code=204)
async def remove_history_item(
    qa_id: uuid.UUID,
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Delete a specific Q&A history entry."""
    deleted = await delete_qa(db, qa_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Q&A entry not found")