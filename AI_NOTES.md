# AI Notes

## What I used AI for

**Answer generation** — Gemini generates answers grounded in retrieved code snippets, always citing file paths and line ranges. Prompt is in `services/rag/generator.py`.

**Embeddings** — source file chunks are embedded via Gemini's embedding model before being stored in Chroma. Query embeddings use a separate task type (`RETRIEVAL_QUERY` vs `RETRIEVAL_DOCUMENT`) so retrieval quality is better.

**Tags and refactor hints** — a lightweight secondary call generates short semantic tags per Q&A and optional refactor suggestions when the user requests them. These are low-stakes calls so failures are handled silently.

**Boilerplate and structure** — used AI to generate the initial layered folder structure, Dockerfiles, and docker-compose skeleton. No application logic in that pass, just scaffolding.

**UI skeleton** — roughly 70% of layout, component structure, and styling decisions were AI-generated. Core workspace logic, request handling, and user flows were written manually.

**Docs and comments** — README and inline docstrings were generated with AI after the logic was already in place, then reviewed and edited.

## Model and provider

Google Gemini via the `google-genai` SDK (`core/gemini.py`). Chosen because it gives direct access to both generation and embedding in one SDK without going through LangChain, which would have hidden the RAG steps I wanted visible during review.

## What I checked myself (with some AI help)

- Did not blindly accept AI output in any loop, every suggestion was reviewed before being used.
- User flows were written manually (Copilot suggested structure but final implementation was mine).
- Decided which services to include and how they connect, AI did not drive those calls.
- Chunking strategy went through two iterations: started with simple file-line-based splitting, then improved it to respect function and class boundaries. Both iterations were designed by hand; AI gave suggestions but the actual approach was chosen after testing.
- All request and response handling — validation, error shapes, edge cases
- Workspace logic and frontend request handling were implemented without AI, using internet for suggestions instead, excluding visual and design decisions.

## What I did not use AI for

Infrastructure decisions, architecture and strategy planning. Decided which services to include and how they connect, AI did not drive those calls. How services are networked, how secrets are handled, what the deployment topology looks like on GCP, and how the docker-compose is structured, all of that was decided and implemented by hand.