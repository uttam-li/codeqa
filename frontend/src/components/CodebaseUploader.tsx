import { useState, useRef, useEffect, type DragEvent } from "react";
import { IconUpload , IconBrandGithub , IconLoader , IconAlertCircle  } from "@tabler/icons-react";
import { useIngestion } from "@/hooks/useIngestion";
import { type Codebase } from "@/lib/api";
import { cn } from "@/lib/utils";

interface CodebaseUploaderProps {
  onSuccess: (codebase: Codebase) => void;
}

export function CodebaseUploader({ onSuccess }: CodebaseUploaderProps) {
  const [mode, setMode] = useState<"zip" | "github">("zip");
  const [githubUrl, setGithubUrl] = useState("");
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const { loading, error, codebase, ingestZip, ingestGithub } = useIngestion();

  // Notify parent when ingestion completes (run as an effect, once)
  const notifiedRef = useRef(false);
  useEffect(() => {
    if (notifiedRef.current) return;
    if (codebase?.status === "ready" && !loading) {
      notifiedRef.current = true;
      onSuccess(codebase);
    }
  }, [codebase, loading, onSuccess]);

  const handleFile = async (file: File) => {
    if (!file.name.endsWith(".zip")) {
      alert("Please upload a .zip file");
      return;
    }
    await ingestZip(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  };

  const handleGithubSubmit = async () => {
    const url = githubUrl.trim();
    if (!url) return;
    if (!url.includes("github.com")) {
      alert("Please enter a valid GitHub URL");
      return;
    }
    await ingestGithub(url);
  };

  const isProcessing = loading || codebase?.status === "processing";

  return (
    <div className="space-y-4">
      {/* Mode toggle */}
      <div className="flex rounded-lg border border-border overflow-hidden">
        <button
          onClick={() => setMode("zip")}
          className={cn(
            "flex-1 flex items-center justify-center gap-2 py-2.5 text-sm font-medium transition-colors",
            mode === "zip"
              ? "bg-primary text-primary-foreground"
              : "bg-background text-muted-foreground hover:bg-muted"
          )}
        >
          <IconUpload size={15} />
          Upload ZIP
        </button>
        <button
          onClick={() => setMode("github")}
          className={cn(
            "flex-1 flex items-center justify-center gap-2 py-2.5 text-sm font-medium transition-colors",
            mode === "github"
              ? "bg-primary text-primary-foreground"
              : "bg-background text-muted-foreground hover:bg-muted"
          )}
        >
          <IconBrandGithub size={15} />
          GitHub URL
        </button>
      </div>

      {/* ZIP drop zone */}
      {mode === "zip" && (
        <div
          onDrop={handleDrop}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onClick={() => fileRef.current?.click()}
          className={cn(
            "border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors",
            dragging
              ? "border-primary bg-primary/5"
              : "border-border hover:border-primary/50 hover:bg-muted/30",
            isProcessing && "pointer-events-none opacity-60"
          )}
        >
          <input
            ref={fileRef}
            type="file"
            accept=".zip"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
          />
          <IconUpload size={32} className="mx-auto mb-3 text-muted-foreground" />
          <p className="text-sm font-medium text-foreground">
            Drop your ZIP here or click to browse
          </p>
          <p className="text-xs text-muted-foreground mt-1">Max 50MB • Text files only</p>
        </div>
      )}

      {/* GitHub URL input */}
      {mode === "github" && (
        <div className="space-y-3">
          <div className="flex gap-2">
            <input
              type="url"
              placeholder="https://github.com/owner/repo"
              value={githubUrl}
              onChange={(e) => setGithubUrl(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleGithubSubmit()}
              disabled={isProcessing}
              className="flex-1 px-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-60"
            />
            <button
              onClick={handleGithubSubmit}
              disabled={isProcessing || !githubUrl.trim()}
              className="px-4 py-2 text-sm font-medium bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-60 transition-colors"
            >
              Connect
            </button>
          </div>
          <p className="text-xs text-muted-foreground">Public repositories only</p>
        </div>
      )}

      {/* Status feedback */}
      {isProcessing && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground bg-muted/50 rounded-lg px-3 py-2">
          <IconLoader size={14} className="animate-spin" />
          <span>
            {codebase?.status === "processing"
              ? `Indexing codebase… ${codebase.total_chunks > 0 ? `(${codebase.total_chunks} chunks)` : ""}`
              : "Uploading…"}
          </span>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 text-sm text-red-600 bg-red-50 dark:bg-red-950/30 dark:text-red-400 rounded-lg px-3 py-2">
          <IconAlertCircle size={14} className="shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}