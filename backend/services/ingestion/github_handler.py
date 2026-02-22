from __future__ import annotations
import os
import shutil
import asyncio
import tempfile
from typing import Tuple

from services.ingestion.chunker import should_process_file, chunk_file, CodeChunk
from services.ingestion.zip_handler import build_file_tree


async def process_github(github_url: str) -> Tuple[str, list[CodeChunk], dict, list[str]]:
    """
    Clone a public GitHub repo (shallow) and process its files.
    Returns same shape as process_zip.
    """
    # Normalize URL
    url = github_url.rstrip("/")
    if url.endswith(".git"):
        url = url[:-4]

    # Infer project name from URL
    parts = url.rstrip("/").split("/")
    name = parts[-1] if parts else "github_project"

    tmpdir = tempfile.mkdtemp(prefix="codeqa_github_")
    try:
        clone_url = url + ".git"
        proc = await asyncio.create_subprocess_exec(
            "git", "clone", "--depth=1", "--single-branch",
            clone_url, tmpdir,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout, stderr = await asyncio.wait_for(proc.communicate(), timeout=120)

        if proc.returncode != 0:
            error = stderr.decode("utf-8", errors="replace")
            raise ValueError(f"git clone failed: {error[:300]}")

        chunks, all_files, processed_files = _walk_directory(tmpdir)
        file_tree = build_file_tree(all_files)
        return name, chunks, file_tree, processed_files

    finally:
        shutil.rmtree(tmpdir, ignore_errors=True)


def _walk_directory(
    root: str,
) -> Tuple[list[CodeChunk], list[str], list[str]]:
    chunks: list[CodeChunk] = []
    all_files: list[str] = []
    processed_files: list[str] = []

    for dirpath, dirnames, filenames in os.walk(root):
        # Prune directories in-place so os.walk skips them
        dirnames[:] = [
            d for d in dirnames
            if not d.startswith(".") and d not in {
                "node_modules", "__pycache__", "dist", "build",
                ".git", "venv", ".venv", "vendor", "target",
            }
        ]

        for filename in filenames:
            abs_path = os.path.join(dirpath, filename)
            rel_path = os.path.relpath(abs_path, root).replace("\\", "/")
            all_files.append(rel_path)

            try:
                file_size = os.path.getsize(abs_path)
            except OSError:
                continue

            if not should_process_file(rel_path, file_size):
                continue

            try:
                with open(abs_path, "r", encoding="utf-8", errors="replace") as f:
                    content = f.read()
            except Exception:
                continue

            file_chunks = chunk_file(rel_path, content)
            chunks.extend(file_chunks)
            processed_files.append(rel_path)

    return chunks, all_files, processed_files