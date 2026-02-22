import { IconCircleCheck , IconCircleX, IconAlertTriangle, IconLoader } from "@tabler/icons-react";
import { type ServiceHealth } from "@/lib/api";
import { cn } from "@/lib/utils";

interface StatusCardProps {
  label: string;
  health: ServiceHealth | null;
  loading?: boolean;
  icon?: React.ReactNode;
}

export function StatusCard({ label, health, loading, icon }: StatusCardProps) {
  if (loading) {
    return (
      <div className="border border-border rounded-xl p-5 bg-card flex items-center gap-3">
        <IconLoader size={20} className="animate-spin text-muted-foreground" />
        <div>
          <p className="font-medium text-sm">{label}</p>
          <p className="text-xs text-muted-foreground">Checking…</p>
        </div>
      </div>
    );
  }

  if (!health) return null;

  const { status, latency_ms, detail } = health;

  const Icon =
    status === "healthy"
      ? IconCircleCheck
      : status === "degraded"
      ? IconAlertTriangle
      : IconCircleX;

  const iconColor =
    status === "healthy"
      ? "text-green-500"
      : status === "degraded"
      ? "text-yellow-500"
      : "text-red-500";

  const badgeClass =
    status === "healthy"
      ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400"
      : status === "degraded"
      ? "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400"
      : "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400";

  return (
    <div className="border border-border rounded-xl p-5 bg-card space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className={`text-muted-foreground ${iconColor}`}>{icon ?? <Icon size={20} />}</div>
          <p className="font-medium text-sm">{label}</p>
        </div>
        <span className={cn("text-xs font-semibold px-2.5 py-1 rounded-full capitalize", badgeClass)}>
          {status}
        </span>
      </div>

      <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
        {latency_ms !== undefined && (
          <span>Latency: <strong className="text-foreground">{latency_ms}ms</strong></span>
        )}
        {detail && (
          <span className="text-red-500 truncate" title={detail}>
            {detail}
          </span>
        )}
      </div>

      {/* Visual indicator bar */}
      <div className="h-1.5 rounded-full bg-muted overflow-hidden">
        <div
          className={cn(
            "h-full rounded-full transition-all",
            status === "healthy"
              ? "bg-green-500 w-full"
              : status === "degraded"
              ? "bg-yellow-500 w-1/2"
              : "bg-red-500 w-1/4"
          )}
        />
      </div>
    </div>
  );
}