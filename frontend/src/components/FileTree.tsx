import { useState } from "react";
import { IconChevronRight , IconChevronDown , IconFile , IconFolder  } from "@tabler/icons-react";
import { cn } from "@/lib/utils";

interface FileTreeProps {
  tree: Record<string, unknown>;
  onFileClick?: (path: string) => void;
  className?: string;
}

interface TreeNodeProps {
  name: string;
  node: unknown;
  depth: number;
  path: string;
  onFileClick?: (path: string) => void;
}

function TreeNode({ name, node, depth, path, onFileClick }: TreeNodeProps) {
  const [open, setOpen] = useState(depth < 2);
  const isDir = node !== null && typeof node === "object";

  if (!isDir) {
    return (
      <button
        onClick={() => onFileClick?.(path)}
        className={cn(
          "flex items-center gap-1.5 w-full text-left px-2 py-0.5 rounded text-xs",
          "hover:bg-muted text-muted-foreground hover:text-foreground transition-colors",
          "truncate"
        )}
        style={{ paddingLeft: `${depth * 12 + 8}px` }}
        title={path}
      >
        <IconFile size={12} className="shrink-0 text-blue-400" />
        <span className="truncate">{name}</span>
      </button>
    );
  }

  const children = Object.entries(node as Record<string, unknown>);

  return (
    <div>
      <button
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "flex items-center gap-1.5 w-full text-left px-2 py-0.5 rounded text-xs",
          "hover:bg-muted text-foreground font-medium transition-colors"
        )}
        style={{ paddingLeft: `${depth * 12 + 8}px` }}
      >
        {open ? (
          <IconChevronDown size={12} className="shrink-0" />
        ) : (
          <IconChevronRight size={12} className="shrink-0" />
        )}
        <IconFolder size={12} className="shrink-0 text-yellow-400" />
        <span className="truncate">{name}</span>
      </button>

      {open && (
        <div>
          {children.map(([childName, childNode]) => (
            <TreeNode
              key={childName}
              name={childName}
              node={childNode}
              depth={depth + 1}
              path={`${path}/${childName}`}
              onFileClick={onFileClick}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function FileTree({ tree, onFileClick, className }: FileTreeProps) {
  const entries = Object.entries(tree);

  if (entries.length === 0) {
    return (
      <p className="text-xs text-muted-foreground px-3 py-2">No files indexed.</p>
    );
  }

  return (
    <div className={cn("overflow-auto text-sm select-none", className)}>
      {entries.map(([name, node]) => (
        <TreeNode
          key={name}
          name={name}
          node={node}
          depth={0}
          path={name}
          onFileClick={onFileClick}
        />
      ))}
    </div>
  );
}