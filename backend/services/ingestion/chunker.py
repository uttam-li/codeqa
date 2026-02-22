from __future__ import annotations
import os
import re
from dataclasses import dataclass, field
from typing import List, Optional
from core.config import get_settings

settings = get_settings()

# Extensions we want to index
SUPPORTED_EXTENSIONS = {
    ".py", ".js", ".ts", ".jsx", ".tsx", ".java", ".go", ".rs",
    ".c", ".cpp", ".h", ".hpp", ".cs", ".rb", ".php", ".swift",
    ".kt", ".scala", ".sh", ".bash", ".yaml", ".yml", ".toml",
    ".json", ".md", ".sql", ".html", ".css", ".scss", ".vue",
    ".dockerfile", ".env.example", ".cfg", ".ini", ".xml",
}

# Directories to always skip
SKIP_DIRS = {
    "node_modules", ".git", ".svn", "dist", "build", "__pycache__",
    ".next", ".nuxt", "coverage", ".pytest_cache", "venv", ".venv",
    "env", ".env", "vendor", "target", ".idea", ".vscode",
}

# Max file size to process (bytes)
MAX_FILE_SIZE = 500_000  # 500 KB

# Per-language patterns that mark a preferred chunk boundary (top-level definitions).
# A line matching this pattern is treated as a "semantic break point".
_BOUNDARY_PATTERNS: dict[str, re.Pattern] = {
    "python":     re.compile(r"^(async\s+def |def |class )\s*\w"),
    "javascript": re.compile(r"^(export\s+)?(default\s+)?(async\s+)?(function\s+\w|class\s+\w|const\s+\w+\s*=\s*(async\s*)?\()"),
    "typescript": re.compile(r"^(export\s+)?(default\s+)?(async\s+)?(function\s+\w|class\s+\w|const\s+\w+\s*=\s*(async\s*)?\(|interface\s+\w|type\s+\w+\s*=)"),
    "jsx":        re.compile(r"^(export\s+)?(default\s+)?(async\s+)?(function\s+\w|class\s+\w|const\s+\w+\s*=)"),
    "tsx":        re.compile(r"^(export\s+)?(default\s+)?(async\s+)?(function\s+\w|class\s+\w|const\s+\w+\s*=)"),
    "java":       re.compile(r"^\s*(public|private|protected|static|final|abstract|@Override).*\s+(class|interface|enum|\w+\s*\()"),
    "go":         re.compile(r"^func\s"),
    "rust":       re.compile(r"^(pub\s+)?(async\s+)?(fn |struct |enum |impl |trait )"),
    "csharp":     re.compile(r"^\s*(public|private|protected|internal|static|override|virtual|abstract).*\s+(class|interface|void|Task|async)"),
    "kotlin":     re.compile(r"^(fun |class |object |data class |interface )"),
    "scala":      re.compile(r"^(def |class |object |trait |case class )"),
    "ruby":       re.compile(r"^(def |class |module )"),
    "php":        re.compile(r"^(function |class |interface |trait )"),
    "swift":      re.compile(r"^(func |class |struct |enum |protocol )"),
}


@dataclass
class CodeChunk:
    file_path: str
    start_line: int
    end_line: int
    content: str
    language: str
    file_summary: Optional[str] = field(default=None, compare=False)


def detect_language(file_path: str) -> str:
    ext = os.path.splitext(file_path)[1].lower()
    language_map = {
        ".py": "python", ".js": "javascript", ".ts": "typescript",
        ".jsx": "jsx", ".tsx": "tsx", ".java": "java", ".go": "go",
        ".rs": "rust", ".c": "c", ".cpp": "cpp", ".h": "c",
        ".cs": "csharp", ".rb": "ruby", ".php": "php",
        ".swift": "swift", ".kt": "kotlin", ".scala": "scala",
        ".sh": "bash", ".bash": "bash", ".yaml": "yaml", ".yml": "yaml",
        ".toml": "toml", ".json": "json", ".md": "markdown",
        ".sql": "sql", ".html": "html", ".css": "css",
        ".scss": "scss", ".vue": "vue", ".xml": "xml",
    }
    return language_map.get(ext, "text")


def should_process_file(file_path: str, file_size: int) -> bool:
    parts = file_path.replace("\\", "/").split("/")
    for part in parts[:-1]:
        if part in SKIP_DIRS or part.startswith("."):
            return False

    filename = os.path.basename(file_path)
    if filename.startswith(".") and filename not in {".env.example", ".gitignore"}:
        return False

    ext = os.path.splitext(filename)[1].lower()
    if ext not in SUPPORTED_EXTENSIONS and filename not in {"Dockerfile", "Makefile"}:
        return False

    if file_size > MAX_FILE_SIZE:
        return False

    return True


def _extract_file_summary(lines: List[str], language: str, max_lines: int = 20) -> str:
    """
    Extract a compact file-level summary (imports + top-level definitions) to
    prepend to every chunk's embedding text so the model always knows the
    broader context of the file.
    """
    summary_lines: List[str] = []
    import_patterns = {
        "python":     re.compile(r"^(import |from \S+ import)"),
        "javascript": re.compile(r"^(import |const .* = require\()"),
        "typescript": re.compile(r"^(import |const .* = require\()"),
        "jsx":        re.compile(r"^import "),
        "tsx":        re.compile(r"^import "),
        "go":         re.compile(r"^import\b"),
        "java":       re.compile(r"^import "),
        "rust":       re.compile(r"^use "),
        "csharp":     re.compile(r"^using "),
        "kotlin":     re.compile(r"^import "),
        "swift":      re.compile(r"^import "),
        "ruby":       re.compile(r"^require"),
        "php":        re.compile(r"^(use |require|include)"),
    }
    boundary_pat = _BOUNDARY_PATTERNS.get(language)
    import_pat = import_patterns.get(language)

    for line in lines[:50]:  # only scan first 50 lines for summary
        stripped = line.strip()
        if not stripped:
            continue
        is_import = import_pat and import_pat.match(stripped)
        is_def = boundary_pat and boundary_pat.match(stripped)
        if is_import or is_def:
            summary_lines.append(stripped)
        if len(summary_lines) >= max_lines:
            break

    return "\n".join(summary_lines)


def _find_boundary_breaks(lines: List[str], language: str) -> List[int]:
    """
    Return the 0-based line indices where a new top-level definition starts.
    Used to prefer breaking chunks at semantic boundaries.
    """
    pattern = _BOUNDARY_PATTERNS.get(language)
    if not pattern:
        return []
    return [i for i, line in enumerate(lines) if pattern.match(line.strip())]


def chunk_file(file_path: str, content: str) -> List[CodeChunk]:
    """
    Split a file into overlapping chunks, preferring semantic boundaries
    (function/class definitions) as split points when they fall within a
    configurable tolerance window of the desired chunk size.

    Strategy:
    1. Collect all semantic boundary line indices for the file's language.
    2. Slide through the file; when approaching the target chunk end, look
       ahead/behind up to `boundary_tolerance` lines for a boundary — if
       found, snap the split there instead of at the raw line count.
    3. Fall back to fixed-size splitting for languages with no boundary patterns.
    """
    chunk_size = settings.CHUNK_SIZE_LINES  # target lines per chunk
    overlap = settings.CHUNK_OVERLAP_LINES
    boundary_tolerance = max(5, chunk_size // 5)  # ±20% of chunk_size
    language = detect_language(file_path)

    lines = content.splitlines()
    if not lines:
        return []

    boundary_set = set(_find_boundary_breaks(lines, language))
    file_summary = _extract_file_summary(lines, language)

    chunks: List[CodeChunk] = []
    total_lines = len(lines)
    start = 0

    while start < total_lines:
        ideal_end = min(start + chunk_size, total_lines)

        # Try to snap to the nearest semantic boundary within tolerance
        if ideal_end < total_lines and boundary_set:
            snap_end = _nearest_boundary(
                boundary_set, ideal_end, total_lines,
                lo=max(start + 1, ideal_end - boundary_tolerance),
                hi=min(total_lines, ideal_end + boundary_tolerance),
            )
            end = snap_end if snap_end is not None else ideal_end
        else:
            end = ideal_end

        chunk_content = "\n".join(lines[start:end]).strip()
        if chunk_content:
            chunks.append(
                CodeChunk(
                    file_path=file_path,
                    start_line=start + 1,   # 1-indexed
                    end_line=end,
                    content=chunk_content,
                    language=language,
                    file_summary=file_summary if file_summary else None,
                )
            )

        if end >= total_lines:
            break
        start = end - overlap   # slide with overlap

    # Safety: ensure we didn't accidentally leave a trailing remainder un-chunked
    if chunks:
        last_end = chunks[-1].end_line
    else:
        last_end = 0

    if last_end < total_lines:
        rem_start_idx = last_end  # 0-based index where remaining lines start
        rem_content = "\n".join(lines[rem_start_idx:total_lines]).strip()
        if rem_content:
            chunks.append(
                CodeChunk(
                    file_path=file_path,
                    start_line=rem_start_idx + 1,
                    end_line=total_lines,
                    content=rem_content,
                    language=language,
                    file_summary=file_summary if file_summary else None,
                )
            )

    return chunks


def _nearest_boundary(
    boundary_set: set,
    target: int,
    total: int,
    lo: int,
    hi: int,
) -> Optional[int]:
    """
    Return the boundary index closest to `target` within [lo, hi).
    Prefers landing *before* the target (keeps chunks from being too large).
    Returns None if no boundary exists in the window.
    """
    candidates = [b for b in boundary_set if lo <= b < hi]
    if not candidates:
        return None
    # prefer boundaries just before target, otherwise just after
    before = [b for b in candidates if b <= target]
    after = [b for b in candidates if b > target]
    if before:
        return max(before)
    return min(after)


def build_chunk_text_for_embedding(chunk: CodeChunk) -> str:
    """
    Create a rich text representation for embedding.
    If a file-level summary is available (imports + top defs) it is prepended
    so that every vector carries broader file context, improving retrieval when
    the question mentions symbols defined elsewhere in the file.
    """
    header = (
        f"File: {chunk.file_path}\n"
        f"Lines: {chunk.start_line}-{chunk.end_line}\n"
        f"Language: {chunk.language}\n"
    )
    if chunk.file_summary:
        header += f"\nFile context (imports/definitions):\n{chunk.file_summary}\n"
    return header + f"\n{chunk.content}"
