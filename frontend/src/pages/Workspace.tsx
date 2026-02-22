import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  IconArrowLeft,
  IconLoader,
  IconCode,
  IconLayoutSidebarFilled,
  IconHistory,
  IconFile,
  IconFileTextAi,
} from "@tabler/icons-react";
import { FileTree } from "@/components/FileTree";
import { AnswerPanel } from "@/components/AnswerPanel";
import FileViewer from "@/components/FileViewer";
import { QuestionInput } from "@/components/QuestionInput";
import { HistoryPanel } from "@/components/HistoryPanel";
import { apiClient, type Codebase, type QAHistory } from "@/lib/api";
import { useQuery } from "@/hooks/useQuery";
import { getStatusBg, cn } from "@/lib/utils";

export default function Workspace() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [codebase, setCodebase] = useState<Codebase | null>(null);
  const [question, setQuestion] = useState("");
  const [showTree, setShowTree] = useState(true);
  const [showHistory, setShowHistory] = useState(false);
  const [mode, setMode] = useState<"ask" | "view">("ask");
  const { loading, error, result, submitQuery, loadFromHistory } = useQuery();
  const [historyKey, setHistoryKey] = useState(0);
  const [fileViewerContent, setFileViewerContent] = useState<
    string | undefined
  >(undefined);
  const [fileViewerPath, setFileViewerPath] = useState<string | undefined>(
    undefined,
  );

  useEffect(() => {
    if (!id) return;
    apiClient
      .getCodebase(id)
      .then(setCodebase)
      .catch(() => navigate("/"));
  }, [id, navigate]);

  const handleAsk = async () => {
    if (!id || !question.trim() || loading) return;
    await submitQuery(id, question);
    setHistoryKey((k) => k + 1);
  };

  const openFile = async (path: string) => {
    if (!id) return;
    try {
      const res = await apiClient.getFileContent(id, path);
      setFileViewerPath(res.file_path ?? path);
      setFileViewerContent(res.content ?? "");
      setMode("view");
    } catch (e) {
      console.error("Failed to open file", e);
    }
  };

  const handleHistorySelect = (item: QAHistory) => {
    setQuestion(item.question);
    loadFromHistory(item);
    setShowHistory(false);
  };

  if (!codebase) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <IconLoader className="animate-spin text-muted-foreground" size={24} />
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-background overflow-hidden">
      {/* Top bar */}
      <header className="relative border-b border-border bg-card flex items-center gap-3 px-4 py-3 shrink-0">
        <button
          onClick={() => navigate("/")}
          className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
        >
          <IconArrowLeft size={16} />
        </button>
        <IconCode size={18} className="text-primary" />
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-sm truncate">{codebase.name}</p>
          <span
            className={`text-xs px-1.5 py-0.5 rounded-full font-medium ${getStatusBg(codebase.status)}`}
          >
            {codebase.status} · {codebase.total_chunks} chunks
          </span>
        </div>

        {/* Centered mode toggle */}
        <div className="absolute left-1/2 top-1/2 transform -translate-x-1/2 -translate-y-1/2">
          <div className="inline-flex rounded-md bg-muted/10 p-0.5">
            <button
              onClick={() => setMode("ask")}
              className={cn(
                "flex items-center px-3 py-1.5 rounded",
                mode === "ask"
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground hover:bg-muted",
              )}
            >
              <IconFileTextAi size={20} className="mr-2" />
              Ask
            </button>
            <button
              onClick={() => setMode("view")}
              className={cn(
                "flex items-center px-3 py-1.5 rounded",
                mode === "view"
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground hover:bg-muted",
              )}
            >
              <IconFile size={20} className="mr-2"/>
              Files
            </button>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setShowTree((s) => !s)}
            title="Toggle file tree"
            className={cn(
              "flex items-center p-1.5 rounded transition-colors text-xs",
              showTree
                ? "bg-primary/10 text-primary"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <IconLayoutSidebarFilled className="mr-1" size={16} />
            <span>{showTree ? "Hide Tree" : "Show Tree"}</span>
          </button>
          <button
            onClick={() => setShowHistory((s) => !s)}
            title="Toggle history"
            className={cn(
              "flex items-center p-1.5 rounded transition-colors text-xs",
              showHistory
                ? "bg-primary/10 text-primary"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <IconHistory className="mr-1" size={16} />
            <span>History</span>
          </button>
          <a
            href="/status"
            className="text-xs text-muted-foreground hover:text-foreground ml-2 transition-colors"
          >
            Status
          </a>
        </div>
      </header>

      {/* Main content */}
      <div className="flex flex-1 overflow-hidden">
        {/* File tree sidebar */}
        {showTree && codebase.file_tree && (
          <aside className="w-56 border-r border-border bg-card overflow-y-auto shrink-0">
            <div className="px-3 py-2 border-b border-border">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                Files
              </p>
            </div>
            <FileTree
              tree={codebase.file_tree as Record<string, unknown>}
              onFileClick={(path) => {
                if (mode === "ask") {
                  setQuestion(`What does ${path} do?`);
                } else {
                  openFile(path);
                }
              }}
              className="py-2"
            />
          </aside>
        )}

        {/* Center: Q&A or File viewer depending on mode */}
        <main className="flex-1 flex flex-col overflow-hidden">
          {mode === "ask" ? (
            <>
              {/* Question input */}
              <div className="border-b border-border bg-card px-4 py-3 shrink-0">
                <QuestionInput
                  value={question}
                  onChange={setQuestion}
                  onSubmit={handleAsk}
                  loading={loading}
                />
              </div>

              {/* Answer area */}
              <div className="flex-1 overflow-y-auto p-4">
                {loading && (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground py-4">
                    <IconLoader size={15} className="animate-spin" />
                    Thinking…
                  </div>
                )}

                {error && !loading && (
                  <div className="flex items-start gap-2 text-sm text-red-600 bg-red-50 dark:bg-red-950/30 dark:text-red-400 rounded-lg px-3 py-3">
                    <span className="shrink-0 mt-0.5">⚠</span>
                    {error}
                  </div>
                )}

                {!loading && (
                  <AnswerPanel
                    answer={result?.answer ?? ""}
                    citations={result?.citations ?? []}
                    tags={result?.tags ?? []}
                    onSuggestionClick={!result ? setQuestion : undefined}
                    onOpenFile={openFile}
                  />
                )}
              </div>
            </>
          ) : (
            <div className="flex-1 overflow-auto p-0">
              {/* File viewer occupies the main area in 'view' mode */}
              <FileViewer
                file_path={fileViewerPath}
                content={fileViewerContent}
                onClose={() => setMode("ask")}
              />
            </div>
          )}
        </main>

        {/* History sidebar */}
        {showHistory && (
          <aside className="w-80 border-l border-border bg-card overflow-y-auto shrink-0">
            <div className="px-3 py-2 border-b border-border">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                History (last 10)
              </p>
            </div>
            <div className="p-3">
              <HistoryPanel
                key={historyKey}
                codebase_id={id!}
                onSelectItem={handleHistorySelect}
              />
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
