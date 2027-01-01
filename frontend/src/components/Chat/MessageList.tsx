import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import useScrollToBottom from "../../hooks/useScrollToBottom";
import { useSelectedConversation, type UIMessage } from "../../hooks/useSelectedConversation";
import { useAuthStore } from "../../store/useAuthStore";
import { useChatStore } from "../../store/useChatStore";
import { DeleteMessageModal } from "./DeleteMessageModal";
import { ForwardMessageModal } from "./ForwardMessageModal";
import { MessageBubble } from "./MessageBubble";
import { MessageContextMenu } from "./MessageContextMenu";
import { MessageInfoPanel } from "./MessageInfoPanel";
import { NoConversationPlaceholder } from "./NoConversationPlaceholder";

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
  const visibleMessages =
    activeConversation && normalizedSearch
      ? activeConversation.messages.filter(
          (m) => !m.isDeletedForEveryone && m.text.toLowerCase().includes(normalizedSearch),
        )
      : activeConversation?.messages ?? [];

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
            visibleMessages.map((message) => (
              <MessageBubble
                key={message.id}
                message={message}
                myUserId={authUser?._id}
                selectionMode={selectionMode}
                isSelected={selectedMessageIds.includes(message.id)}
                isHighlighted={highlightedMessageId === message.id}
                onOpenContextMenu={handleOpenContextMenu}
                onToggleSelect={toggleMessageSelection}
                onJumpToMessage={handleJumpToMessage}
                onReact={(id, emoji) => {
                  void reactToMessage(id, emoji);
                }}
              />
            ))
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
          onSelect={(msg) => enterSelectionMode(msg.id)}
          onDelete={(msg) => openDeleteModal([msg.raw])}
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
