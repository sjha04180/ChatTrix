import { Avatar } from "@heroui/react";
import { CheckIcon, ForwardIcon, LoaderIcon, SearchIcon, XIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { getInitials } from "../../hooks/useSelectedConversation";
import { useAuthStore } from "../../store/useAuthStore";
import { useChatStore, type ChatMessage, type ChatUser } from "../../store/useChatStore";

export interface ForwardMessageModalProps {
  messages: ChatMessage[];
  onClose: () => void;
}

export function ForwardMessageModal({ messages, onClose }: ForwardMessageModalProps) {
  const myUserId = useAuthStore((state) => state.authUser?._id);
  const users = useChatStore((state) => state.users);
  const conversations = useChatStore((state) => state.conversations);
  const forwardMessages = useChatStore((state) => state.forwardMessages);

  const [query, setQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isForwarding, setIsForwarding] = useState(false);

  // Merge recent conversations first, followed by remaining users (deduped, excluding self).
  const recipients = useMemo<ChatUser[]>(() => {
    const map = new Map<string, ChatUser>();
    const myId = myUserId ? String(myUserId) : null;
    for (const c of conversations) {
      if (myId && String(c._id) === myId) continue;
      map.set(c._id, c);
    }
    for (const u of users) {
      if (myId && String(u._id) === myId) continue;
      if (!map.has(u._id)) map.set(u._id, u);
    }
    return [...map.values()];
  }, [myUserId, conversations, users]);

  const filteredRecipients = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return recipients;
    return recipients.filter(
      (r) =>
        r.fullName.toLowerCase().includes(normalized) ||
        r.email.toLowerCase().includes(normalized),
    );
  }, [query, recipients]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const toggleRecipient = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleForward = async () => {
    if (selectedIds.length === 0 || isForwarding) return;
    setIsForwarding(true);
    try {
      await forwardMessages(
        messages.map((m) => m._id),
        selectedIds,
      );
    } finally {
      setIsForwarding(false);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Forward message to"
      className="fixed inset-0 z-80 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="glass-modal flex max-h-[85dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#1c1c1e] text-foreground shadow-2xl shadow-black/60"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex shrink-0 items-center gap-3 border-b border-white/10 px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close forward modal"
            className="flex size-8 items-center justify-center rounded-full text-zinc-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-accent"
          >
            <XIcon className="size-4.5" />
          </button>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[15px] font-semibold text-white">Forward message to</h2>
            {messages.length > 1 ? (
              <p className="text-[11px] text-zinc-400">{messages.length} messages selected</p>
            ) : null}
          </div>
        </header>

        {/* Search bar */}
        <div className="shrink-0 border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2.5 rounded-full border border-white/15 bg-black/35 px-3.5 py-2 focus-within:border-accent">
            <SearchIcon className="size-4 shrink-0 text-zinc-400" aria-hidden />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name or email"
              autoFocus
              className="w-full bg-transparent text-sm text-white placeholder:text-zinc-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Recipient list */}
        <div className="flex-1 overflow-y-auto px-2 py-2">
          <p className="px-3 pb-2 text-[11px] font-medium uppercase tracking-wider text-zinc-400">
            Recent chats & users
          </p>

          {filteredRecipients.length === 0 ? (
            <p className="py-10 text-center text-sm text-zinc-400">No matching users found.</p>
          ) : (
            <div className="space-y-0.5">
              {filteredRecipients.map((recipient) => {
                const isSelected = selectedIds.includes(recipient._id);
                return (
                  <button
                    key={recipient._id}
                    type="button"
                    role="checkbox"
                    aria-checked={isSelected}
                    onClick={() => toggleRecipient(recipient._id)}
                    className={[
                      "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-accent",
                      isSelected ? "bg-accent/18" : "hover:bg-white/6",
                    ].join(" ")}
                  >
                    <span
                      aria-hidden
                      className={[
                        "flex size-5 shrink-0 items-center justify-center rounded-md border transition-colors",
                        isSelected
                          ? "border-accent bg-accent text-accent-foreground"
                          : "border-zinc-500 bg-transparent",
                      ].join(" ")}
                    >
                      {isSelected ? <CheckIcon className="size-3.5" strokeWidth={3} /> : null}
                    </span>

                    <Avatar className="size-10 shrink-0">
                      <Avatar.Image alt={recipient.fullName} src={recipient.profilePic} />
                      <Avatar.Fallback className="text-xs font-medium">
                        {getInitials(recipient.fullName)}
                      </Avatar.Fallback>
                    </Avatar>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-medium text-white">
                        {recipient.fullName}
                      </p>
                      <p className="truncate text-[11.5px] text-zinc-400">{recipient.email}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-white/10 bg-black/25 px-4 py-3">
          <span className="truncate text-xs font-medium text-zinc-300">
            {selectedIds.length === 0
              ? "Select recipients"
              : `${selectedIds.length} selected`}
          </span>

          <button
            type="button"
            disabled={selectedIds.length === 0 || isForwarding}
            onClick={handleForward}
            className={[
              "inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-all",
              selectedIds.length === 0 || isForwarding
                ? "cursor-not-allowed bg-white/10 text-zinc-500"
                : "bg-accent text-accent-foreground shadow-lg shadow-accent/30 hover:brightness-110",
            ].join(" ")}
          >
            {isForwarding ? (
              <LoaderIcon className="size-4 animate-spin" aria-hidden />
            ) : (
              <ForwardIcon className="size-4" aria-hidden />
            )}
            Forward
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
