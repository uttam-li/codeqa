import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { IconArrowLeft, IconLoader, IconCheck, IconX, IconAlertTriangle } from "@tabler/icons-react";
import { apiClient, type HealthResponse } from "@/lib/api";
import { getStatusBg, getStatusColor } from "@/lib/utils";

export default function Status() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [health, setHealth] = useState<HealthResponse | null>(null);

  useEffect(() => {
    let mounted = true;
    apiClient
      .getHealth()
      .then((h) => {
        if (!mounted) return;
        setHealth(h);
        setError(null);
      })
      .catch((e) => {
        if (!mounted) return;
        setError(String(e));
      })
      .finally(() => mounted && setLoading(false));
    return () => {
      mounted = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <IconLoader className="animate-spin text-muted-foreground" size={32} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card flex items-center gap-3 px-4 py-3">
        <button
          onClick={() => navigate(-1)}
          className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
        >
          <IconArrowLeft size={16} />
        </button>
        <h2 className="text-sm font-semibold">System Status</h2>
      </header>

      <main className="p-6">
        {error && (
          <div className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-3 mb-4">{error}</div>
        )}

        {health ? (
          <div className="mx-auto space-y-4 max-w-2xl">
            <div className="flex items-center justify-center gap-3">
              <div className={`rounded-full p-2 ${getStatusBg(health.status)}`}>
                {health.status === "healthy" ? (
                  <IconCheck size={18} className={getStatusColor(health.status)} />
                ) : health.status === "degraded" ? (
                  <IconAlertTriangle size={18} className={getStatusColor(health.status)} />
                ) : (
                  <IconX size={18} className={getStatusColor(health.status)} />
                )}
              </div>
              <div>
                <p className="text-sm font-semibold">Overall: {health.status}</p>
                <p className="text-xs text-muted-foreground">Service health overview</p>
              </div>
            </div>

            <div className="flex flex-col gap-4">
              <ServiceCard name="Backend" health={health.backend} />
              <ServiceCard name="Database" health={health.database} />
              <ServiceCard name="ChromaDB" health={health.chromadb} />
              <ServiceCard name="LLM" health={health.llm} />
            </div>
          </div>
        ) : (
          <div className="text-sm text-muted-foreground">No health information available.</div>
        )}
      </main>
    </div>
  );
}

function ServiceCard({ name, health }: { name: string; health: { status: string; latency_ms?: number; detail?: string } }) {
  return (
    <div className="bg-card border border-border rounded-lg p-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium">{name}</p>
          <p className="text-xs text-muted-foreground">{health.status}</p>
        </div>
        <div className="text-right">
          {health.latency_ms ? (
            <p className="text-sm">{Math.round(health.latency_ms)} ms</p>
          ) : (
            <p className="text-sm text-muted-foreground">—</p>
          )}
        </div>
      </div>
      {health.detail && <p className="text-xs text-muted-foreground mt-2">{health.detail}</p>}
    </div>
  );
}
