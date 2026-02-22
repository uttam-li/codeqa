from __future__ import annotations
import io
import os
import zipfile
from typing import Dict, Tuple

from services.ingestion.chunker import should_process_file, chunk_file, CodeChunk


def build_file_tree(file_paths: list[str]) -> dict:
    """Build a nested tree structure from flat file paths."""
    tree = {}
    seen: set[str] = set()
    normalized: list[str] = []
    for p in file_paths:
        np = p.replace("\\", "/").lstrip("./")
        if not np or np.startswith("__MACOSX/"):
            continue
        if np in seen:
            continue
        seen.add(np)
        normalized.append(np)

    for path in sorted(normalized):
        parts = path.split("/")
        node = tree
        for part in parts[:-1]:
            node = node.setdefault(part, {})
        node[parts[-1]] = None  # leaf = file
    return tree


def process_zip(content: bytes) -> Tuple[str, list[CodeChunk], dict, list[str]]:
    """
    Extract a zip archive and return:
    - name (str): inferred project name
    - chunks (list[CodeChunk]): all extracted code chunks
    - file_tree (dict): nested file structure for UI
    - file_paths (list[str]): relative paths of all processed files
    """
    chunks: list[CodeChunk] = []
    all_files: list[str] = []
    processed_files: list[str] = []
    name = "uploaded_project"

    with zipfile.ZipFile(io.BytesIO(content)) as zf:
        members = zf.infolist()

        # Determine root prefix to strip (e.g., "my-project-main/")
        prefix = ""
        dirs = {m.filename.split("/")[0] for m in members if "/" in m.filename}
        if len(dirs) == 1:
            prefix = dirs.pop() + "/"
            name = prefix.rstrip("/")

        for member in members:
            if member.is_dir():
                continue

            # Strip common prefix
            rel_path = member.filename
            if prefix and rel_path.startswith(prefix):
                rel_path = rel_path[len(prefix):]

            if not rel_path:
                continue

            all_files.append(rel_path)

            if not should_process_file(rel_path, member.file_size):
                continue

            try:
                with zf.open(member) as f:
                    file_bytes = f.read()
                    file_content = file_bytes.decode("utf-8", errors="replace")
            except Exception:
                continue

            file_chunks = chunk_file(rel_path, file_content)
            chunks.extend(file_chunks)
            processed_files.append(rel_path)

    file_tree = build_file_tree(all_files)
    return name, chunks, file_tree, processed_files
