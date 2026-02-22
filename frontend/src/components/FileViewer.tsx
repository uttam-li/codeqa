import { IconX } from "@tabler/icons-react";
import { highlightCode } from "@/lib/highlight";

interface FileViewerProps {
  file_path?: string;
  content?: string;
  onClose?: () => void;
}

export function FileViewer({ file_path, content, onClose }: FileViewerProps) {
  const code = content ?? "";
  const languageFromExt = (() => {
    if (!file_path) return undefined;
    const m = file_path.match(/\.([a-z0-9]+)$/i);
    if (!m) return undefined;
    const ext = m[1].toLowerCase();
    const map: Record<string, string> = {
      py: "python",
      js: "javascript",
      ts: "typescript",
      jsx: "javascript",
      tsx: "typescript",
      java: "java",
      go: "go",
      rs: "rust",
      c: "c",
      cpp: "cpp",
      h: "c",
      cs: "csharp",
      rb: "ruby",
      php: "php",
      swift: "swift",
      kt: "kotlin",
      scala: "scala",
      sh: "bash",
      yml: "yaml",
      yaml: "yaml",
      json: "json",
      md: "markdown",
      sql: "sql",
      html: "xml",
      css: "css",
      scss: "scss",
      vue: "vue",
    };
    return map[ext];
  })();

  const highlighted = highlightCode(code, languageFromExt);
  // Try to split highlighted HTML into lines for line-number rendering.
  let highlightedLines: string[] = highlighted.split("\n");
  if (highlightedLines.length <= 1) {
    // Fallback: highlight each original line separately to preserve per-line HTML.
    highlightedLines = (code.split("\n")).map((ln) => highlightCode(ln || "\n", languageFromExt));
  }

  return (
    <div className="h-full flex">
      <div className="w-full border border-border bg-card overflow-auto rounded-md">
        <div className="flex items-center justify-between px-3 py-2 border-b border-border">
          <div>
            <p className="text-sm font-medium truncate">{file_path}</p>
          </div>
          {onClose && (
            <button onClick={onClose} className="p-1 rounded hover:bg-muted">
              <IconX />
            </button>
          )}
        </div>
        <div className="p-2">
          <div className="text-xs font-mono leading-relaxed">
            {highlightedLines.map((lineHtml, idx) => (
              <div key={idx} className="flex gap-3 px-2 py-0.5">
                <span className="text-muted-foreground w-12 text-right pr-3 select-none">{idx + 1}</span>
                <span className="whitespace-pre-wrap break-all flex-1" dangerouslySetInnerHTML={{ __html: lineHtml || " " }} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default FileViewer;