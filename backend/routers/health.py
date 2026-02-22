from __future__ import annotations
import asyncio
import time

from fastapi import APIRouter
from sqlalchemy import text

from core.database import AsyncSessionLocal
from core.chroma import check_chroma_health
from core.gemini import check_llm_health
from models.schemas import HealthResponse, ServiceHealth

router = APIRouter(prefix="/health", tags=["health"])


async def _check_db() -> ServiceHealth:
    start = time.monotonic()
    try:
        async with AsyncSessionLocal() as db:
            await db.execute(text("SELECT 1"))
        latency = (time.monotonic() - start) * 1000
        return ServiceHealth(status="healthy", latency_ms=round(latency, 2))
    except Exception as e:
        return ServiceHealth(status="unhealthy", detail=str(e)[:200])


async def _check_chroma() -> ServiceHealth:
    start = time.monotonic()
    ok = await check_chroma_health()
    latency = (time.monotonic() - start) * 1000
    if ok:
        return ServiceHealth(status="healthy", latency_ms=round(latency, 2))
    return ServiceHealth(status="unhealthy", detail="ChromaDB unreachable")


async def _check_llm() -> ServiceHealth:
    start = time.monotonic()
    ok = await check_llm_health()
    latency = (time.monotonic() - start) * 1000
    if ok:
        return ServiceHealth(status="healthy", latency_ms=round(latency, 2))
    return ServiceHealth(status="unhealthy", detail="Gemini API unreachable")


@router.get("/", response_model=HealthResponse)
async def health_check():
    """Check health of all services concurrently."""
    start = time.monotonic()
    db_health, chroma_health, llm_health = await asyncio.gather(
        _check_db(),
        _check_chroma(),
        _check_llm(),
    )

    backend_latency = (time.monotonic() - start) * 1000
    backend_health = ServiceHealth(status="healthy", latency_ms=round(backend_latency, 2))

    all_statuses = [db_health.status, chroma_health.status, llm_health.status]
    if all(s == "healthy" for s in all_statuses):
        overall = "healthy"
    elif any(s == "healthy" for s in all_statuses):
        overall = "degraded"
    else:
        overall = "unhealthy"

    return HealthResponse(
        status=overall,
        backend=backend_health,
        database=db_health,
        chromadb=chroma_health,
        llm=llm_health,
    )