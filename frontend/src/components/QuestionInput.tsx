import { useRef, useEffect, type KeyboardEvent } from "react";
import { IconSend , IconLoader } from "@tabler/icons-react";
import { cn } from "@/lib/utils";

interface QuestionInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  loading?: boolean;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
}

export function QuestionInput({
  value,
  onChange,
  onSubmit,
  loading = false,
  disabled = false,
  placeholder = 'Ask anything… e.g. "Where is auth handled?" or "How do retries work?"',
  className,
}: QuestionInputProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-resize textarea based on content
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`; // cap at ~4 rows
  }, [value]);

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      if (!loading && !disabled && value.trim()) {
        onSubmit();
      }
    }
  };

  const canSubmit = !loading && !disabled && value.trim().length > 0;

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div className="flex gap-2 items-end">
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={loading || disabled}
          rows={2}
          className={cn(
            "flex-1 resize-none px-3 py-2.5 text-sm rounded-lg border border-border bg-background",
            "focus:outline-none focus:ring-2 focus:ring-primary/30",
            "disabled:opacity-60 disabled:cursor-not-allowed",
            "transition-colors leading-relaxed"
          )}
        />
        <button
          onClick={onSubmit}
          disabled={!canSubmit}
          className={cn(
            "flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium rounded-lg transition-colors shrink-0",
            "bg-primary text-primary-foreground hover:bg-primary/90",
            "disabled:opacity-60 disabled:cursor-not-allowed"
          )}
        >
          {loading ? (
            <IconLoader size={15} className="animate-spin" />
          ) : (
            <IconSend size={15} />
          )}
          {loading ? "Thinking…" : "Ask"}
        </button>
      </div>
      <p className="text-xs text-muted-foreground pl-1">
        Press <kbd className="px-1 py-0.5 rounded border border-border bg-muted text-xs font-mono">⌘ Enter</kbd> to submit
      </p>
    </div>
  );
}