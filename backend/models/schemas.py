from __future__ import annotations
import uuid
from datetime import datetime
from typing import Optional, List, Any
from pydantic import BaseModel, HttpUrl, field_validator

class CodebaseCreate(BaseModel):
    source_url: str  # GitHub URL

    @field_validator("source_url")
    @classmethod
    def must_be_github(cls, v: str) -> str:
        if "github.com" not in v:
            raise ValueError("Only GitHub URLs are supported")
        return v.rstrip("/")


class CodebaseResponse(BaseModel):
    id: uuid.UUID
    name: str
    source_type: str
    source_url: Optional[str]
    file_tree: Optional[Any]
    status: str
    error_message: Optional[str]
    total_chunks: int
    created_at: datetime

    model_config = {"from_attributes": True}

class Citation(BaseModel):
    file_path: str
    start_line: int
    end_line: int
    snippet: str
    language: Optional[str] = None

class QueryRequest(BaseModel):
    codebase_id: uuid.UUID
    question: str

    @field_validator("question")
    @classmethod
    def question_not_empty(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Question cannot be empty")
        if len(v) > 1000:
            raise ValueError("Question too long (max 1000 chars)")
        return v


class QueryResponse(BaseModel):
    answer: str
    citations: List[Citation]
    tags: List[str]
    qa_id: uuid.UUID

class RefactorRequest(BaseModel):
    file_path: str
    snippet: str
    language: Optional[str] = None


class RefactorResponse(BaseModel):
    suggestion: str
    file_path: str

class QAHistoryResponse(BaseModel):
    id: uuid.UUID
    codebase_id: uuid.UUID
    question: str
    answer: str
    citations: Optional[List[Citation]]
    tags: Optional[List[str]]
    created_at: datetime

    model_config = {"from_attributes": True}

class ServiceHealth(BaseModel):
    status: str  # healthy | unhealthy
    latency_ms: Optional[float] = None
    detail: Optional[str] = None


class HealthResponse(BaseModel):
    status: str  # healthy | degraded | unhealthy
    backend: ServiceHealth
    database: ServiceHealth
    chromadb: ServiceHealth
    llm: ServiceHealth