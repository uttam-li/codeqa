from __future__ import annotations
import asyncio
import json
from typing import List, Tuple

from core.gemini import generate_answer
from services.rag.retriever import RetrievedChunk
from models.schemas import Citation

SYSTEM_PROMPT = """You are an expert software engineer helping developers understand a codebase.
You are given a set of numbered code snippets retrieved from the codebase, each annotated with its file path and line range.

Rules:
1. Base your answer ONLY on the provided snippets. Do not invent code that isn't shown.
2. Cite every claim with the exact file path and line range, e.g. `services/auth.py:45-72`.
3. When the answer involves multiple files, explain how they interact.
4. If the snippets lack enough information, say so explicitly and suggest where else to look.
5. Write in clear technical prose — avoid bullet-point walls unless listing distinct items.
6. Keep the answer focused; do not pad with definitions the developer already knows."""

TAG_SYSTEM_PROMPT = """You are a code analysis assistant. Given a Q&A pair about a codebase, produce 2-4 short semantic tags that categorise the topic.

Rules:
- Return ONLY a JSON array of lowercase strings, nothing else.
- Each tag is 1-3 words, no punctuation.
- Prefer specific technical terms over vague ones.

Example: ["jwt authentication", "middleware", "token refresh"]"""

REFACTOR_SYSTEM_PROMPT = """You are a senior software engineer performing a thorough code review.
Analyse the provided snippet and give concrete, actionable improvement suggestions.

Cover these areas (only those applicable):
- Correctness / edge cases / potential bugs
- Performance (algorithmic, I/O, memory)
- Readability and naming
- Language-specific best practices and idioms
- Testability
- Security considerations

Format: brief explanation + improved code block where the change is non-trivial."""

MAX_CONTEXT_CHUNKS = 6

# Only promote a chunk to a user-visible citation if its distance score is
# below this value.  Chunks that barely made it past the retriever threshold
# but still have mediocre relevance are used for context only, not cited.
CITATION_SCORE_CUTOFF = 0.55


# Helpers
def _build_context(chunks: List[RetrievedChunk]) -> str:
    """
    Format retrieved chunks into a numbered context block for the prompt.
    Chunks are shown best-first (already sorted by score ascending).
    """
    parts = []
    for i, chunk in enumerate(chunks[:MAX_CONTEXT_CHUNKS], 1):
        parts.append(
            f"--- Snippet {i} | {chunk.file_path}:{chunk.start_line}-{chunk.end_line} ---\n"
            f"```{chunk.language}\n{chunk.content}\n```"
        )
    return "\n\n".join(parts)


# Public API 
async def generate_qa_answer(
    question: str,
    chunks: List[RetrievedChunk],
) -> Tuple[str, List[Citation]]:
    """
    Generate an answer for the question using retrieved chunks.

    Returns (answer_text, citations).
    """
    if not chunks:
        return (
            "I couldn't find relevant code in this codebase to answer your question. "
            "Try rephrasing.",
            [],
        )

    context_chunks = chunks[:MAX_CONTEXT_CHUNKS]
    context = _build_context(context_chunks)
    user_prompt = f"Code Context:\n{context}\n\nQuestion: {question}"

    answer = await generate_answer(SYSTEM_PROMPT, user_prompt)

    # Only surface high-confidence chunks as actual citations
    citations = [
        Citation(
            file_path=c.file_path,
            start_line=c.start_line,
            end_line=c.end_line,
            snippet=c.content,
            language=c.language,
        )
        for c in context_chunks
        if c.score < CITATION_SCORE_CUTOFF
    ]

    # Fallback: if the cutoff drops everything, include the single best chunk
    if not citations and context_chunks:
        best = context_chunks[0]
        citations = [
            Citation(
                file_path=best.file_path,
                start_line=best.start_line,
                end_line=best.end_line,
                snippet=best.content,
                language=best.language,
            )
        ]

    return answer, citations


async def generate_tags(question: str, answer: str) -> List[str]:
    """
    Generate semantic tags for a Q&A pair.

    The answer is truncated to 600 chars — we only need the first part to
    understand the topic; sending the full answer wastes tokens.
    """
    user_prompt = f"Question: {question}\n\nAnswer summary: {answer[:600]}"
    try:
        raw = await generate_answer(TAG_SYSTEM_PROMPT, user_prompt)
        # Strip optional markdown fences
        raw = raw.strip().lstrip("```json").lstrip("```").rstrip("```").strip()
        tags = json.loads(raw)
        if isinstance(tags, list):
            return [str(t).lower()[:40] for t in tags[:4]]
    except Exception:
        pass
    return []


async def generate_qa_answer_with_tags(
    question: str,
    chunks: List[RetrievedChunk],
) -> Tuple[str, List[Citation], List[str]]:
    """
    Convenience wrapper that runs answer generation and tag generation
    concurrently.  Tag generation requires the answer text, so we run it as
    soon as the answer is ready — but we schedule both tasks so that the tag
    call is issued immediately after the answer task resolves without an extra
    await round-trip in the caller.

    Returns (answer, citations, tags).
    """
    answer, citations = await generate_qa_answer(question, chunks)
    # tags depend on answer, so they can't fully overlap — but we call
    # generate_tags right here so the caller doesn't have to chain awaits.
    tags = await generate_tags(question, answer)
    return answer, citations, tags


async def generate_refactor_suggestion(
    file_path: str,
    snippet: str,
    language: str | None,
) -> str:
    """Generate a refactor suggestion for a code snippet."""
    lang = language or "unknown"
    user_prompt = (
        f"File: {file_path}\n"
        f"Language: {lang}\n\n"
        f"```{lang}\n{snippet}\n```\n\n"
        "Provide concrete refactoring suggestions for this code."
    )
    return await generate_answer(REFACTOR_SYSTEM_PROMPT, user_prompt)