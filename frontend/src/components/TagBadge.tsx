import { IconTag} from "@tabler/icons-react";
import { cn } from "@/lib/utils";
import type * as React from "react";

interface TagBadgeProps {
  tag: string;
  /** Whether this tag is currently selected/active (for filter UIs) */
  active?: boolean;
  /** If provided, the badge is clickable */
  onClick?: (e?: React.MouseEvent<HTMLButtonElement>) => void;
  /** Show the # prefix instead of the tag icon */
  hashPrefix?: boolean;
  className?: string;
}

export function TagBadge({
  tag,
  active = false,
  onClick,
  hashPrefix = false,
  className,
}: TagBadgeProps) {
  const base = cn(
    "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium transition-colors select-none",
    active
      ? "bg-primary text-primary-foreground"
      : "bg-muted text-muted-foreground",
    onClick && !active && "hover:bg-muted/70 cursor-pointer",
    onClick && active && "hover:bg-primary/90 cursor-pointer",
    !onClick && "cursor-default",
    className
  );

  const content = (
    <>
      {hashPrefix ? (
        <span className="opacity-60">#</span>
      ) : (
        <IconTag size={9} className="shrink-0" />
      )}
      {tag}
    </>
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={base}>
        {content}
      </button>
    );
  }

  return <span className={base}>{content}</span>;
}