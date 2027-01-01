import { ForwardIcon, Trash2Icon, XIcon } from "lucide-react";

export interface SelectionToolbarProps {
  selectedCount: number;
  canForward: boolean;
  onCancel: () => void;
  onForward: () => void;
  onDelete: () => void;
}

export function SelectionToolbar({
  selectedCount,
  canForward,
  onCancel,
  onForward,
  onDelete,
}: SelectionToolbarProps) {
  return (
    <footer className="glass-composer flex shrink-0 items-center justify-between gap-3 border-t border-border px-3 py-3 sm:px-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onCancel}
          aria-label="Cancel selection"
          title="Cancel selection"
          className="flex size-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-white/10 hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
        >
          <XIcon className="size-5" />
        </button>
        <span className="text-sm font-medium text-foreground">
          {selectedCount} selected
        </span>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={!canForward || selectedCount === 0}
          onClick={onForward}
          aria-label="Forward selected messages"
          title="Forward selected"
          className="flex size-9 items-center justify-center rounded-full text-foreground transition-colors hover:bg-accent/18 hover:text-accent disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-accent"
        >
          <ForwardIcon className="size-5" />
        </button>
        <button
          type="button"
          disabled={selectedCount === 0}
          onClick={onDelete}
          aria-label="Delete selected messages"
          title="Delete selected"
          className="flex size-9 items-center justify-center rounded-full text-red-400 transition-colors hover:bg-red-500/15 hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-red-400"
        >
          <Trash2Icon className="size-5" />
        </button>
      </div>
    </footer>
  );
}
