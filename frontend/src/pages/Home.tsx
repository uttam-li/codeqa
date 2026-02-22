import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { IconCode, IconTrash , IconChevronRight, IconClock , IconPackage, IconProgressCheck } from "@tabler/icons-react";
import { CodebaseUploader } from "@/components/CodebaseUploader";
import { apiClient, type Codebase, extractErrorMessage } from "@/lib/api";
import { formatRelativeTime, getStatusBg } from "@/lib/utils";

export default function Home() {
  const navigate = useNavigate();
  const [codebases, setCodebases] = useState<Codebase[]>([]);
  const [loadingList, setLoadingList] = useState(true);

  const fetchCodebases = async () => {
    try {
      const data = await apiClient.listCodebases();
      setCodebases(data);
    } catch {
      // silent
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    fetchCodebases();
  }, []);

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (!confirm("Delete this codebase and all its Q&A history?")) return;
    try {
      await apiClient.deleteCodebase(id);
      setCodebases((prev) => prev.filter((c) => c.id !== id));
    } catch (err) {
      alert(extractErrorMessage(err));
    }
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card">
        <div className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <IconCode className="text-primary" size={24} />
            <span className="text-lg font-bold text-foreground">CodeQA</span>
          </div>
          <nav className="flex items-center gap-4">
            <a
              href="/status"
              className="flex items-center text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              <IconProgressCheck size={14} className="mr-1" />
              Status
            </a>
          </nav>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-10 space-y-10">
        {/* Hero */}
        <div className="text-center space-y-3">
          <h1 className="text-4xl font-bold text-foreground tracking-tight">
            Ask questions about any codebase
          </h1>
          <p className="text-muted-foreground text-lg max-w-xl mx-auto">
            Upload a ZIP or connect a GitHub repo. Get answers with file paths, line numbers,
            and code snippets.
          </p>
        </div>

        {/* Steps */}
        <div className="grid grid-cols-3 gap-4">
          {[
            { step: "1", title: "Upload", desc: "Drop a ZIP or paste a public GitHub URL" },
            { step: "2", title: "Index", desc: "Chunk and embed your code automatically" },
            { step: "3", title: "Ask", desc: "Ask anything and get cited with grounded answers" },
          ].map(({ step, title, desc }) => (
            <div key={step} className="border border-border rounded-xl p-4 bg-card text-center space-y-1">
              <div className="w-8 h-8 rounded-full bg-primary text-primary-foreground text-sm font-bold flex items-center justify-center mx-auto">
                {step}
              </div>
              <p className="font-semibold text-sm">{title}</p>
              <p className="text-xs text-muted-foreground">{desc}</p>
            </div>
          ))}
        </div>

        {/* Uploader */}
        <div className="border border-border rounded-2xl p-6 bg-card shadow-sm">
          <h2 className="font-semibold text-base mb-4">Connect your codebase</h2>
          <CodebaseUploader
            onSuccess={(cb) => {
              setCodebases((prev) => {
                const exists = prev.find((c) => c.id === cb.id);
                if (exists) return prev.map((c) => (c.id === cb.id ? cb : c));
                return [cb, ...prev];
              });
              navigate(`/workspace/${cb.id}`);
            }}
          />
        </div>

        {/* Existing codebases */}
        {!loadingList && codebases.length > 0 && (
          <div className="space-y-3">
            <h2 className="font-semibold text-base">Your codebases</h2>
            <div className="divide-y divide-border border border-border rounded-xl overflow-hidden bg-card">
              {codebases.map((cb) => (
                <div
                  key={cb.id}
                  onClick={() => cb.status === "ready" && navigate(`/workspace/${cb.id}`)}
                  className={`flex items-center gap-4 px-4 py-3.5 transition-colors ${
                    cb.status === "ready" ? "cursor-pointer hover:bg-muted/50" : "opacity-70"
                  }`}
                >
                  <IconPackage size={18} className="text-muted-foreground shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm truncate">{cb.name}</p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${getStatusBg(cb.status)}`}>
                        {cb.status}
                      </span>
                      {cb.total_chunks > 0 && (
                        <span className="text-xs text-muted-foreground">
                          {cb.total_chunks} chunks
                        </span>
                      )}
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        <IconClock size={10} />
                        {formatRelativeTime(cb.created_at)}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={(e) => handleDelete(e, cb.id)}
                      className="p-1.5 rounded hover:bg-red-100 dark:hover:bg-red-900/30 text-muted-foreground hover:text-red-500 transition-colors"
                    >
                      <IconTrash size={14} />
                    </button>
                    {cb.status === "ready" && (
                      <IconChevronRight size={16} className="text-muted-foreground" />
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}