from __future__ import annotations
import uuid
from typing import List, Optional

from sqlalchemy import select, delete, func
from sqlalchemy.ext.asyncio import AsyncSession

from models.db import QAHistory
from models.schemas import Citation
from core.config import get_settings

settings = get_settings()


async def save_qa(
    db: AsyncSession,
    codebase_id: uuid.UUID,
    question: str,
    answer: str,
    citations: List[Citation],
    tags: List[str],
) -> QAHistory:
    """Save a Q&A entry and enforce the 10-item limit per codebase."""
    # Enforce max history limit: delete oldest if at limit
    count_result = await db.execute(
        select(func.count(QAHistory.id)).where(QAHistory.codebase_id == codebase_id)
    )
    count = count_result.scalar_one()

    if count >= settings.MAX_QA_HISTORY:
        # Delete oldest entries to make room
        oldest = await db.execute(
            select(QAHistory.id)
            .where(QAHistory.codebase_id == codebase_id)
            .order_by(QAHistory.created_at.asc())
            .limit(count - settings.MAX_QA_HISTORY + 1)
        )
        ids_to_delete = [row[0] for row in oldest.all()]
        await db.execute(
            delete(QAHistory).where(QAHistory.id.in_(ids_to_delete))
        )

    qa = QAHistory(
        codebase_id=codebase_id,
        question=question,
        answer=answer,
        citations=[c.model_dump() for c in citations],
        tags=tags,
    )
    db.add(qa)
    await db.commit()
    await db.refresh(qa)
    return qa


async def get_history(
    db: AsyncSession,
    codebase_id: uuid.UUID,
    search: Optional[str] = None,
    tag: Optional[str] = None,
) -> List[QAHistory]:
    """Retrieve Q&A history with optional search and tag filtering."""
    stmt = (
        select(QAHistory)
        .where(QAHistory.codebase_id == codebase_id)
        .order_by(QAHistory.created_at.desc())
    )

    if search:
        stmt = stmt.where(QAHistory.question.ilike(f"%{search}%"))

    result = await db.execute(stmt)
    items = result.scalars().all()

    # Tag filtering
    if tag:
        items = [item for item in items if item.tags and tag in item.tags]

    return list(items)


async def delete_qa(db: AsyncSession, qa_id: uuid.UUID) -> bool:
    """Delete a specific Q&A entry. Returns True if deleted."""
    result = await db.execute(
        delete(QAHistory).where(QAHistory.id == qa_id)
    )
    await db.commit()
    return result.rowcount > 0