import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import useScrollToBottom from "../../hooks/useScrollToBottom";
import { useSelectedConversation, type UIMessage } from "../../hooks/useSelectedConversation";
import { useAuthStore } from "../../store/useAuthStore";
import { useChatStore } from "../../store/useChatStore";
import { DeleteMessageModal } from "./DeleteMessageModal";
import { ForwardMessageModal } from "./ForwardMessageModal";
import { MediaGroupBubble } from "./MediaGroupBubble";
import { MediaViewer } from "./MediaViewer";
import { MessageBubble } from "./MessageBubble";
import { MessageContextMenu } from "./MessageContextMenu";
import { MessageInfoPanel } from "./MessageInfoPanel";
import { NoConversationPlaceholder } from "./NoConversationPlaceholder";

type DisplayEntry =
  | { kind: "single"; message: UIMessage }
  | { kind: "group"; groupId: string; messages: UIMessage[] };

function groupMessagesForDisplay(messages: UIMessage[]): DisplayEntry[] {
  const entries: DisplayEntry[] = [];
  let i = 0;

  while (i < messages.length) {
    const current = messages[i];
    const hasMedia =
      !current.isDeletedForEveryone && Boolean(current.imageUrl || current.videoUrl);
    const groupId = current.mediaGroupId;

    if (hasMedia && groupId) {
      const batch: UIMessage[] = [current];
      let j = i + 1;
      while (j < messages.length) {
        const next = messages[j];
        const nextHasMedia =
          !next.isDeletedForEveryone && Boolean(next.imageUrl || next.videoUrl);
        if (nextHasMedia && next.mediaGroupId === groupId && next.role === current.role) {
          batch.push(next);
          j += 1;
        } else {
          break;
        }
      }

      const captionCount = batch.filter((m) => m.text.trim().length > 0).length;
      // Visually collapse into a grid when 0 or 1 caption exists; if multiple items carry
      // individual captions, render them separately so every caption stays visible in chat.
      if (batch.length >= 2 && captionCount <= 1) {
        entries.push({ kind: "group", groupId, messages: batch });
      } else {
        for (const msg of batch) entries.push({ kind: "single", message: msg });
      }
      i = j;
      continue;
    }

    entries.push({ kind: "single", message: current });
    i += 1;
  }

  return entries;
}

interface ContextMenuState {
  message: UIMessage;
  anchor: { x: number; y: number };
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }

  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function MessageList() {
  const { activeConversation, activeConversationId } = useSelectedConversation();
  const authUser = useAuthStore((state) => state.authUser);

  const selectionMode = useChatStore((state) => state.selectionMode);
  const selectedMessageIds = useChatStore((state) => state.selectedMessageIds);
  const highlightedMessageId = useChatStore((state) => state.highlightedMessageId);
  const messageInfoTarget = useChatStore((state) => state.messageInfoTarget);
  const forwardTargets = useChatStore((state) => state.forwardTargets);
  const deleteTargets = useChatStore((state) => state.deleteTargets);

  const setReplyingTo = useChatStore((state) => state.setReplyingTo);
  const enterSelectionMode = useChatStore((state) => state.enterSelectionMode);
  const toggleMessageSelection = useChatStore((state) => state.toggleMessageSelection);
  const openMessageInfo = useChatStore((state) => state.openMessageInfo);
  const closeMessageInfo = useChatStore((state) => state.closeMessageInfo);
  const openForwardModal = useChatStore((state) => state.openForwardModal);
  const closeForwardModal = useChatStore((state) => state.closeForwardModal);
  const openDeleteModal = useChatStore((state) => state.openDeleteModal);
  const closeDeleteModal = useChatStore((state) => state.closeDeleteModal);
  const reactToMessage = useChatStore((state) => state.reactToMessage);
  const toggleStarMessage = useChatStore((state) => state.toggleStarMessage);
  const togglePinMessage = useChatStore((state) => state.togglePinMessage);
  const mediaViewerMessageId = useChatStore((state) => state.mediaViewerMessageId);
  const openMediaViewer = useChatStore((state) => state.openMediaViewer);
  const closeMediaViewer = useChatStore((state) => state.closeMediaViewer);
  const setHighlightedMessageId = useChatStore((state) => state.setHighlightedMessageId);
  const isInChatSearchOpen = useChatStore((state) => state.isInChatSearchOpen);
  const inChatSearchQuery = useChatStore((state) => state.inChatSearchQuery);

  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const highlightTimerRef = useRef<number | null>(null);

  const lastMessageId = activeConversation?.messages.at(-1)?.id;
  const messagesScrollRef = useScrollToBottom(activeConversationId, lastMessageId);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  const handleOpenContextMenu = useCallback(
    (message: UIMessage, anchor: { x: number; y: number }) => {
      setContextMenu({ message, anchor });
    },
    [],
  );

  const handleCopy = useCallback(async (message: UIMessage) => {
    const contentToCopy = message.text?.trim() || message.imageUrl || message.videoUrl;
    if (!contentToCopy) {
      toast.error("Nothing to copy");
      return;
    }

    const ok = await copyTextToClipboard(contentToCopy);
    if (ok) {
      toast.success(message.text?.trim() ? "Message copied" : "Link copied");
    } else {
      toast.error("Clipboard permission denied");
    }
  }, []);

  const handleJumpToMessage = useCallback(
    (messageId: string) => {
      const container = messagesScrollRef.current;
      if (!container) return;

      const targetEl = container.querySelector<HTMLElement>(
        `[data-message-id="${CSS.escape(messageId)}"]`,
      );
      if (!targetEl) {
        toast("Original message is not available in this view");
        return;
      }

      targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
      setHighlightedMessageId(messageId);

      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
      highlightTimerRef.current = window.setTimeout(() => {
        setHighlightedMessageId(null);
      }, 1900);
    },
    [messagesScrollRef, setHighlightedMessageId],
  );

  const normalizedSearch = isInChatSearchOpen ? inChatSearchQuery.trim().toLowerCase() : "";
  const visibleMessages = useMemo(
    () =>
      activeConversation && normalizedSearch
        ? activeConversation.messages.filter(
            (m) => !m.isDeletedForEveryone && m.text.toLowerCase().includes(normalizedSearch),
          )
        : (activeConversation?.messages ?? []),
    [activeConversation, normalizedSearch],
  );
  const displayEntries = useMemo(
    () => (normalizedSearch ? visibleMessages.map((m) => ({ kind: "single" as const, message: m })) : groupMessagesForDisplay(visibleMessages)),
    [normalizedSearch, visibleMessages],
  );

  return (
    <div className="glass-messages relative flex flex-1 flex-col overflow-hidden">
      {activeConversation ? (
        <div
          ref={messagesScrollRef}
          className="flex flex-1 flex-col gap-1.5 overflow-y-auto overscroll-contain px-2 py-3 sm:px-3 sm:py-4"
        >
          <p className="mb-3 text-center text-[11px] font-medium uppercase tracking-wide text-muted">
            Today
          </p>
          {normalizedSearch && visibleMessages.length === 0 ? (
            <p className="py-10 text-center text-xs text-muted">
              No messages match "{inChatSearchQuery.trim()}".
            </p>
          ) : (
            displayEntries.map((entry) =>
              entry.kind === "group" ? (
                <MediaGroupBubble
                  key={`group-${entry.groupId}`}
                  messages={entry.messages}
                  myUserId={authUser?._id}
                  selectionMode={selectionMode}
                  selectedMessageIds={selectedMessageIds}
                  onOpenMediaViewer={openMediaViewer}
                  onOpenContextMenu={handleOpenContextMenu}
                  onToggleSelect={toggleMessageSelection}
                />
              ) : (
                <MessageBubble
                  key={entry.message.id}
                  message={entry.message}
                  myUserId={authUser?._id}
                  selectionMode={selectionMode}
                  isSelected={selectedMessageIds.includes(entry.message.id)}
                  isHighlighted={highlightedMessageId === entry.message.id}
                  onOpenContextMenu={handleOpenContextMenu}
                  onToggleSelect={toggleMessageSelection}
                  onJumpToMessage={handleJumpToMessage}
                  onReact={(id, emoji) => {
                    void reactToMessage(id, emoji);
                  }}
                  onOpenMediaViewer={openMediaViewer}
                />
              ),
            )
          )}
        </div>
      ) : (
        <NoConversationPlaceholder />
      )}

      {contextMenu ? (
        <MessageContextMenu
          message={contextMenu.message}
          anchor={contextMenu.anchor}
          myUserId={authUser?._id}
          onClose={() => setContextMenu(null)}
          onMessageInfo={(msg) => openMessageInfo(msg.raw)}
          onReply={(msg) => setReplyingTo(msg.raw)}
          onCopy={(msg) => {
            void handleCopy(msg);
          }}
          onReact={(msg, emoji) => {
            void reactToMessage(msg.id, emoji);
          }}
          onForward={(msg) => openForwardModal([msg.raw])}
          onStar={(msg) => {
            void toggleStarMessage(msg.id);
          }}
          onPin={(msg) => {
            void togglePinMessage(msg.id);
          }}
          onSelect={(msg) => enterSelectionMode(msg.id)}
          onDelete={(msg) => openDeleteModal([msg.raw])}
        />
      ) : null}

      {mediaViewerMessageId ? (
        <MediaViewer
          initialMessageId={mediaViewerMessageId}
          onClose={closeMediaViewer}
          onJumpToMessage={handleJumpToMessage}
        />
      ) : null}

      {messageInfoTarget ? (
        <MessageInfoPanel message={messageInfoTarget} onClose={closeMessageInfo} />
      ) : null}

      {forwardTargets.length > 0 ? (
        <ForwardMessageModal messages={forwardTargets} onClose={closeForwardModal} />
      ) : null}

      {deleteTargets.length > 0 ? (
        <DeleteMessageModal messages={deleteTargets} onClose={closeDeleteModal} />
      ) : null}
    </div>
  );
}
