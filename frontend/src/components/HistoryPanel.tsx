import { IconSearch, IconTrash , IconClock , IconChevronDown, IconChevronUp  } from "@tabler/icons-react";
import { useState, type MouseEvent } from "react";
import { useHistory } from "@/hooks/useHistory";
import { TagBadge } from "@/components/TagBadge";
import { formatRelativeTime } from "@/lib/utils";
import { type QAHistory } from "@/lib/api";
import { cn } from "@/lib/utils";

interface HistoryPanelProps {
  codebase_id: string;
  onSelectItem?: (item: QAHistory) => void;
}

function HistoryItem({
  item,
  onSelect,
  onDelete,
  activeTag,
  onTagClick,
}: {
  item: QAHistory;
  onSelect?: () => void;
  onDelete: () => void;
  activeTag: string | null;
  onTagClick: (tag: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="border border-border rounded-lg overflow-hidden hover:border-primary/50 transition-colors">
      <div
        className="flex items-start justify-between gap-2 p-3 cursor-pointer"
        onClick={() => setExpanded((e) => !e)}
      >
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-foreground truncate">{item.question}</p>
          <div className="flex items-center gap-2 mt-1 flex-wrap">
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
              <IconClock size={10} />
              {formatRelativeTime(item.created_at)}
            </span>
            {item.tags?.map((tag) => (
              <TagBadge
                key={tag}
                tag={tag}
                active={activeTag === tag}
                onClick={(e?: MouseEvent<HTMLButtonElement>) => {
                  e?.stopPropagation();
                  onTagClick(tag);
                }}
              />
            ))}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={(e: MouseEvent<HTMLButtonElement>) => {
                e.stopPropagation();
                onSelect?.();
              }}
              className="text-xs text-primary hover:underline"
            >
              Load
            </button>
            <button
              onClick={(e: MouseEvent<HTMLButtonElement>) => {
                e.stopPropagation();
                onDelete();
              }}
              className="p-1 rounded hover:bg-red-100 dark:hover:bg-red-900/30 text-muted-foreground hover:text-red-500 transition-colors"
            >
              <IconTrash size={13} />
            </button>
            {expanded ? <IconChevronUp size={13} /> : <IconChevronDown size={13} />}
          </div>
        </div>
      </div>

      {expanded && (
        <div className="px-3 pb-3 border-t border-border bg-muted/30">
          <p className="text-xs text-muted-foreground mt-2 leading-relaxed line-clamp-6">
            {item.answer}
          </p>
          {item.citations && item.citations.length > 0 && (
            <p className="text-xs text-muted-foreground mt-1">
              {item.citations.length} file{item.citations.length !== 1 ? "s" : ""} referenced
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function HistoryPanel({ codebase_id, onSelectItem }: HistoryPanelProps) {
  const {
    items,
    loading,
    search,
    setSearch,
    activeTag,
    setActiveTag,
    allTags,
    deleteItem,
  } = useHistory(codebase_id);

  return (
    <div className="flex flex-col gap-3">
      {/* Search */}
      <div className="relative">
        <IconSearch size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <input
          type="text"
          placeholder="Search history…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-9 pr-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/30"
        />
      </div>

      {/* Tag filter row */}
      {allTags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          <button
            onClick={() => setActiveTag(null)}
            className={cn(
              "text-xs px-2 py-0.5 rounded-full font-medium transition-colors",
              !activeTag
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground hover:bg-muted/80"
            )}
          >
            All
          </button>
          {allTags.map((tag) => (
            <TagBadge
              key={tag}
              tag={tag}
              active={activeTag === tag}
              onClick={() => setActiveTag(activeTag === tag ? null : tag)}
            />
          ))}
        </div>
      )}

      {/* Items */}
      {loading ? (
        <p className="text-xs text-muted-foreground text-center py-4">Loading…</p>
      ) : items.length === 0 ? (
        <p className="text-xs text-muted-foreground text-center py-4">
          {search || activeTag ? "No matching history." : "No questions asked yet."}
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {items.map((item) => (
            <HistoryItem
              key={item.id}
              item={item}
              onSelect={() => onSelectItem?.(item)}
              onDelete={() => deleteItem(item.id)}
              activeTag={activeTag}
              onTagClick={(tag) => setActiveTag(activeTag === tag ? null : tag)}
            />
          ))}
        </div>
      )}
    </div>
  );
}