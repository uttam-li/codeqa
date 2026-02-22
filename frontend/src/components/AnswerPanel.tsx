import { type Citation } from "@/lib/api";
import { CitationCard } from "@/components/CitationCard";
import { TagBadge } from "@/components/TagBadge";
import { IconLayoutSidebarFilled } from "@tabler/icons-react";
import { type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeRaw from "rehype-raw";

interface AnswerPanelProps {
  answer: string;
  citations: Citation[];
  tags: string[];
  /** Suggestion chips shown when no answer exists yet */
  onSuggestionClick?: (question: string) => void;
  onOpenFile?: (path: string) => void;
}

const SUGGESTION_QUESTIONS = [
  "Where is auth handled?",
  "How do retries work?",
  "What does the main entry point do?",
  "How is the database connected?",
];

export function AnswerPanel({
  answer,
  citations,
  tags,
  onSuggestionClick,
  onOpenFile,
}: AnswerPanelProps) {
  // Empty state
  if (!answer) {
    return (
      <div className="flex flex-col items-center justify-center h-full py-16 text-muted-foreground space-y-3">
        <IconLayoutSidebarFilled size={36} className="opacity-30" />
        <p className="text-sm">Ask a question to get started</p>
        {onSuggestionClick && (
          <div className="flex flex-wrap justify-center gap-2 mt-2">
            {SUGGESTION_QUESTIONS.map((q) => (
              <button
                key={q}
                onClick={() => onSuggestionClick(q)}
                className="text-xs px-3 py-1.5 rounded-full border border-border hover:bg-muted transition-colors"
              >
                {q}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Tags row */}
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {tags.map((tag) => (
            <TagBadge key={tag} tag={tag} />
          ))}
        </div>
      )}

      {/* Answer text */}
      <div className="bg-card border border-border rounded-xl p-4">
        <p className="text-xs font-semibold text-muted-foreground mb-2 uppercase tracking-wide">
          Answer
        </p>
        <div className="text-sm text-foreground leading-relaxed">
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
            {answer}
          </ReactMarkdown>
        </div>
      </div>

      {/* Citations */}
      {citations.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
            {citations.length} Referenced snippet
            {citations.length !== 1 ? "s" : ""}
          </p>
            {citations.map((citation, i) => (
            <CitationCard
              key={`${citation.file_path}-${i}`}
              citation={citation}
              onOpenFile={onOpenFile}
            />
          ))}
        </div>
      )}
    </div>
  );
}
