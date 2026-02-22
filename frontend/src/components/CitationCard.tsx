import { useState, type ReactNode } from "react";
import { highlightCode } from "@/lib/highlight";
import { IconFileCode, IconWand , IconChevronDown, IconChevronUp , IconCopy , IconCheck} from "@tabler/icons-react";
import { type Citation } from "@/lib/api";
import { useRefactor } from "@/hooks/useQuery";
import { cn } from "@/lib/utils";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeRaw from "rehype-raw";

interface CitationCardProps {
  citation: Citation;
  onOpenFile?: (path: string) => void;
}

export function CitationCard({ citation, onOpenFile }: CitationCardProps) {
  const [expanded, setExpanded] = useState(true);
  const [showRefactor, setShowRefactor] = useState(false);
  const [copied, setCopied] = useState(false);
  const { loading, result, error, requestRefactor, clear } = useRefactor();

  const handleCopy = async () => {
    await navigator.clipboard.writeText(citation.snippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleRefactor = async () => {
    if (result) {
      setShowRefactor((s) => !s);
      return;
    }
    setShowRefactor(true);
    await requestRefactor(
      citation.file_path,
      citation.snippet,
      citation.language ?? undefined
    );
  };

  const getHighlightedSnippet = () => {
    try {
      // prefer explicit language if provided
      return citation.language
        ? highlightCode(citation.snippet, citation.language)
        : highlightCode(citation.snippet);
    } catch (e) {
      console.log(e)
      return citation.snippet;
    }
  };

  return (
    <div className="rounded-lg border border-border bg-card overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2 bg-muted/50 gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <IconFileCode size={14} className="text-blue-400 shrink-0" />
          {onOpenFile ? (
            <button
              onClick={() => onOpenFile(citation.file_path)}
              className="text-xs font-mono text-foreground truncate text-left"
              title={citation.file_path}
            >
              {citation.file_path}
            </button>
          ) : (
            <span className="text-xs font-mono text-foreground truncate" title={citation.file_path}>
              {citation.file_path}
            </span>
          )}
          <span className="text-xs text-muted-foreground shrink-0 bg-muted rounded px-1.5 py-0.5">
            L{citation.start_line}–{citation.end_line}
          </span>
          {citation.language && (
            <span className="text-xs text-muted-foreground shrink-0 hidden sm:inline">
              {citation.language}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={handleCopy}
            title="Copy snippet"
            className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
          >
            {copied ? <IconCheck size={13} className="text-green-500" /> : <IconCopy size={13} />}
          </button>
          <button
            onClick={handleRefactor}
            title="Generate refactor suggestion"
            className={cn(
              "flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium transition-colors",
              "bg-violet-100 text-violet-700 hover:bg-violet-200",
              "dark:bg-violet-900/30 dark:text-violet-400 dark:hover:bg-violet-900/50",
              loading && "opacity-60 cursor-not-allowed"
            )}
            disabled={loading}
          >
            <IconWand size={11} />
            {loading ? "Analyzing…" : result && showRefactor ? "Hide" : "Refactor"}
          </button>
          <button
            onClick={() => setExpanded((e) => !e)}
            className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
          >
            {expanded ? <IconChevronUp size={13} /> : <IconChevronDown size={13} />}
          </button>
        </div>
      </div>

      {/* Code snippet */}
      {expanded && (
        <div className="overflow-auto max-h-64">
          <pre className="p-3 text-xs font-mono text-foreground leading-relaxed">
            <code dangerouslySetInnerHTML={{ __html: getHighlightedSnippet() }} />
          </pre>
        </div>
      )}

      {/* Refactor suggestion panel */}
      {showRefactor && (result || error) && (
        <div className="border-t border-border bg-violet-50 dark:bg-violet-950/20 p-3">
          <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-semibold text-violet-700 dark:text-violet-400 flex items-center gap-1">
              <IconWand size={12} />
              Refactor Suggestion
            </p>
            <button
              onClick={() => { clear(); setShowRefactor(false); }}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              Dismiss
            </button>
          </div>
          {error ? (
            <p className="text-xs text-red-500">{error}</p>
          ) : (
            <div className="text-xs text-foreground leading-relaxed">
             <ReactMarkdown
                         remarkPlugins={[remarkGfm]}
                         rehypePlugins={[rehypeRaw]}
                         components={{
                           p: ({ children }: { children?: ReactNode }) => (
                             <p className="mb-2">{children}</p>
                           ),
                           h1: ({ children }: { children?: ReactNode }) => (
                             <h1 className="text-xl font-semibold mt-4 mb-2">{children}</h1>
                           ),
                           h2: ({ children }: { children?: ReactNode }) => (
                             <h2 className="text-lg font-semibold mt-3 mb-2">{children}</h2>
                           ),
                           h3: ({ children }: { children?: ReactNode }) => (
                             <h3 className="text-md font-semibold mt-2 mb-1">{children}</h3>
                           ),
                           ul: ({ children }: { children?: ReactNode }) => (
                             <ul className="list-disc pl-5 ml-0 mb-2">{children}</ul>
                           ),
                           ol: ({ children }: { children?: ReactNode }) => (
                             <ol className="list-decimal pl-5 ml-0 mb-2">{children}</ol>
                           ),
                           li: ({ children }: { children?: ReactNode }) => (
                             <li className="mb-1">{children}</li>
                           ),
                           a: ({ href, children }: { href?: string; children?: ReactNode }) => (
                             <a
                               href={href}
                               className="text-primary underline"
                               target="_blank"
                               rel="noreferrer"
                             >
                               {children}
                             </a>
                           ),
                           code: ({ children }: { inline?: boolean; className?: string; children?: ReactNode }) =>
                               <span className="bg-muted rounded px-1 font-mono">{children}</span>
                           ,
                           blockquote: ({ children }: { children?: ReactNode }) => (
                             <blockquote className="border-l-2 pl-3 italic text-muted-foreground mb-2">{children}</blockquote>
                           ),
                         }}
                       >
                         {result}
                       </ReactMarkdown>
            </div>
          )}
        </div>
      )}
    </div>
  );
}