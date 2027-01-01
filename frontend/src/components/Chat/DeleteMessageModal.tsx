import { LoaderIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useAuthStore } from "../../store/useAuthStore";
import { useChatStore, type ChatMessage, type DeleteMode } from "../../store/useChatStore";

export interface DeleteMessageModalProps {
  messages: ChatMessage[];
  onClose: () => void;
}

export function DeleteMessageModal({ messages, onClose }: DeleteMessageModalProps) {
  const authUser = useAuthStore((state) => state.authUser);
  const deleteMessages = useChatStore((state) => state.deleteMessages);
  const [pendingMode, setPendingMode] = useState<DeleteMode | null>(null);

  const canDeleteForEveryone =
    Boolean(authUser?._id) &&
    messages.length > 0 &&
    messages.every(
      (msg) =>
        String(msg.senderId) === String(authUser?._id) && !msg.isDeletedForEveryone,
    );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !pendingMode) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, pendingMode]);

  const handleConfirm = async (mode: DeleteMode) => {
    if (pendingMode) return;
    setPendingMode(mode);
    try {
      await deleteMessages(
        messages.map((m) => m._id),
        mode,
      );
    } finally {
      setPendingMode(null);
    }
  };

  const title = messages.length > 1 ? `Delete ${messages.length} messages?` : "Delete message?";

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-80 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      onClick={() => {
        if (!pendingMode) onClose();
      }}
    >
      <div
        className="glass-modal w-full max-w-xs overflow-hidden rounded-3xl border border-white/12 bg-[#232326] p-5 text-center shadow-2xl shadow-black/60"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="mb-5 text-[18px] font-semibold tracking-tight text-white">{title}</h2>

        <div className="flex flex-col gap-2.5">
          {canDeleteForEveryone ? (
            <button
              type="button"
              disabled={pendingMode !== null}
              onClick={() => handleConfirm("everyone")}
              className="flex w-full items-center justify-center gap-2 rounded-full border border-white/14 bg-transparent px-4 py-2.5 text-sm font-medium text-red-400 transition-colors hover:bg-red-500/15 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-red-400"
            >
              {pendingMode === "everyone" ? (
                <LoaderIcon className="size-4 animate-spin" aria-hidden />
              ) : null}
              Delete for everyone
            </button>
          ) : null}

          <button
            type="button"
            disabled={pendingMode !== null}
            onClick={() => handleConfirm("me")}
            className="flex w-full items-center justify-center gap-2 rounded-full border border-white/14 bg-transparent px-4 py-2.5 text-sm font-medium text-accent transition-colors hover:bg-accent/15 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-accent"
          >
            {pendingMode === "me" ? (
              <LoaderIcon className="size-4 animate-spin" aria-hidden />
            ) : null}
            Delete for me
          </button>

          <button
            type="button"
            disabled={pendingMode !== null}
            onClick={onClose}
            className="w-full rounded-full border border-accent/70 bg-transparent px-4 py-2.5 text-sm font-medium text-accent transition-colors hover:bg-accent/15 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-accent"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
