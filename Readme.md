# CodeQA — Ask Questions About Any Codebase

Compact web app to upload a small codebase (ZIP) or point to a public GitHub repo and ask natural-language questions. Answers include grounded citations (file paths + line ranges or code snippets), clickable links to files in the UI, and a separate view for retrieved snippets. Last 10 Q&As are saved per-session.

Features

- Upload a ZIP or submit a public GitHub URL to ingest a codebase.
- Ask questions (e.g. “Where is auth handled?”). Answers return file paths, line ranges, and extracted snippets.
- Click citations to open files in the frontend file viewer.
- Saved Q&A history (last 10) available in the UI.
- Status page showing backend, database, and LLM connection health.
- Basic validation and error handling for empty/wrong inputs.

Core strategies used

- Chunking: language-aware, boundary-preferred splitting with overlap and a safety trailing chunk; file-level summaries (imports + top defs) are prepended to each chunk to give embeddings broader file context (`services/ingestion/chunker.py`).
- Embedding & storage: batched concurrent embedding with a semaphore limiter, then synchronous Chroma writes run in an executor; each codebase uses a dedicated Chroma collection and per-chunk metadata (file path, start/end lines) (`services/ingestion/embedder.py`, `core/chroma.py`).
- Retrieval: over-fetch (3× requested K), cosine distance threshold filtering (noise cutoff), and MMR-style deduplication by file-region to avoid hot-file flooding; optional filename hinting favours results from a hinted file (`services/rag/retriever.py`).
- Generation: strict system prompts that require answers to cite snippets; only high-confidence chunks (score cutoff) are shown as citations and context is limited to a small number of top chunks to keep prompts focused (`services/rag/generator.py`).

Quick flow

1. Upload ZIP or provide GitHub repo URL on the Home page.
2. Backend ingests files, creates embeddings (Chroma), and stores metadata in Postgres.
3. Ask a question from the UI → backend retrieves relevant chunks → LLM generates answer with citations.
4. UI presents the answer, clickable file links, and a separate code-snippets panel.

Deployment and hosting

- The reference deployment runs all services on a single GCP e2-medium instance (Docker Compose). Services used:
  - `postgres` (PostgreSQL)
  - `chromadb` (vector store for embeddings)
  - `backend` (FastAPI)
  - `frontend` (React/Vite served by nginx)
  - `nginx` reverse proxy

Run locally (recommended: Docker)

1. Copy `.env.example` to `.env` and set required secrets (no API keys in repo).
2. Start full stack (Docker Compose):

```bash
docker compose up -d --build
```

Available API endpoints (single-line explanations; see `/docs` in the running app for full details)

Health

- `GET /api/health/` — Health Check (overall app, DB, Chroma, LLM connectivity).
- `GET /api/ping` — Ping (simple liveness check).

Ingestion

- `POST /api/ingest/zip` — Ingest Zip (upload or reference a ZIP to ingest files and create embeddings).
- `POST /api/ingest/github` — Ingest Github (ingest a public GitHub repo by URL).

Codebases

- `GET /api/codebases/` — List Codebases (shows uploaded/ingested codebases).
- `GET /api/codebases/{codebase_id}` — Get Codebase (metadata and basic info for a specific codebase).
- `DELETE /api/codebases/{codebase_id}` — Delete Codebase (remove codebase and associated data).
- `GET /api/codebases/{codebase_id}/status` — Get Codebase Status (ingestion/embedding progress and health for that codebase).

Querying and refactor

- `POST /api/query/` — Query Codebase (ask a question; returns answer, citations, and referenced snippets).
- `POST /api/query/refactor` — Refactor Snippet (ask for refactor suggestions for a provided snippet).

History

- `GET /api/history/{codebase_id}` — List History (last saved Q&As for a codebase).
- `DELETE /api/history/{qa_id}` — Remove History Item (delete a saved Q&A entry).

Docs

- `GET /docs` — OpenAPI docs (full API specification and request/response schemas).

What is not done / limitations

- No production-grade authentication/authorization.
- LLM failover, rate limiting, and advanced RBAC are not implemented.
- Limited automated tests and unit/integration tests before production.

If you want, I can also add: CI checks, TLS-ready nginx config, or a short runbook for backups and monitoring.
