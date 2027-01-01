import { useCallback, useEffect } from "react";
import toast from "react-hot-toast";
import { useWallpaper } from "../context/wallpaper";
import { useSelectedConversation } from "../hooks/useSelectedConversation";
import { useAuthStore } from "../store/useAuthStore";
import { useChatStore } from "../store/useChatStore";
import { ChatComposer } from "../components/Chat/ChatComposer";
import { ChatHeader } from "../components/Chat/ChatHeader";
import ChatSidebar from "../components/Chat/ChatSidebar";
import { ContactInfoPanel } from "../components/Chat/ContactInfoPanel";
import { MediaComposerModal } from "../components/Chat/MediaComposerModal";
import { MessageList } from "../components/Chat/MessageList";
import { SelectionToolbar } from "../components/Chat/SelectionToolbar";

function ChatPage() {
  const { frameStyle } = useWallpaper();

  const getConversations = useChatStore((state) => state.getConversations);
  const getMessages = useChatStore((state) => state.getMessages);
  const getUsers = useChatStore((state) => state.getUsers);
  const markMessagesAsRead = useChatStore((state) => state.markMessagesAsRead);
  const fetchContactInfo = useChatStore((state) => state.fetchContactInfo);
  const subscribeToMessages = useChatStore((state) => state.subscribeToMessages);
  const unsubscribeFromMessages = useChatStore((state) => state.unsubscribeFromMessages);

  const selectionMode = useChatStore((state) => state.selectionMode);
  const selectedMessageIds = useChatStore((state) => state.selectedMessageIds);
  const messages = useChatStore((state) => state.messages);
  const clearSelection = useChatStore((state) => state.clearSelection);
  const openForwardModal = useChatStore((state) => state.openForwardModal);
  const openDeleteModal = useChatStore((state) => state.openDeleteModal);
  const isContactInfoOpen = useChatStore((state) => state.isContactInfoOpen);
  const mediaComposerFiles = useChatStore((state) => state.mediaComposerFiles);
  const closeMediaComposer = useChatStore((state) => state.closeMediaComposer);
  const setHighlightedMessageId = useChatStore((state) => state.setHighlightedMessageId);

  const socket = useAuthStore((state) => state.socket);
  const { activeConversation, activeConversationId, isLargeScreen } = useSelectedConversation();

  useEffect(() => {
    getUsers();
    getConversations();
  }, [getConversations, getUsers]);

  useEffect(() => {
    if (!activeConversationId) return;

    void getMessages(activeConversationId).then(() => {
      void markMessagesAsRead(activeConversationId);
    });
    // Preload contact info (block status, mute, disappearing setting) for the active chat
    void fetchContactInfo(activeConversationId);
  }, [getMessages, markMessagesAsRead, fetchContactInfo, activeConversationId]);

  useEffect(() => {
    if (!activeConversationId || !socket) return;

    subscribeToMessages(activeConversationId);
    void markMessagesAsRead(activeConversationId);

    // cleanup
    return () => unsubscribeFromMessages();
  }, [
    activeConversationId,
    socket,
    subscribeToMessages,
    unsubscribeFromMessages,
    markMessagesAsRead,
  ]);

  // Mark incoming messages as read only once the tab becomes visible again
  useEffect(() => {
    if (!activeConversationId) return;

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void markMessagesAsRead(activeConversationId);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [activeConversationId, markMessagesAsRead]);

  const handleJumpToMessage = useCallback(
    (messageId: string) => {
      const targetEl = document.querySelector<HTMLElement>(
        `[data-message-id="${CSS.escape(messageId)}"]`,
      );
      if (!targetEl) {
        toast("Original message is not available in this view");
        return;
      }

      targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
      setHighlightedMessageId(messageId);
      window.setTimeout(() => setHighlightedMessageId(null), 1900);
    },
    [setHighlightedMessageId],
  );

  const selectedMessages = messages.filter((m) => selectedMessageIds.includes(m._id));
  const canForwardSelected =
    selectedMessages.length > 0 && selectedMessages.every((m) => !m.isDeletedForEveryone);

  return (
    <div className="flex h-dvh flex-col overflow-hidden p-2 sm:p-3 md:p-8" style={frameStyle}>
      <div className="glass-shell mx-auto flex w-full max-w-6xl flex-1 overflow-hidden rounded-2xl border border-border bg-background text-foreground">
        <ChatSidebar />

        <div
          className={`flex-1 flex-col overflow-hidden ${
            !isLargeScreen && !activeConversationId ? "hidden lg:flex" : "flex"
          }`}
        >
          <ChatHeader />
          <MessageList />

          {activeConversation ? (
            selectionMode ? (
              <SelectionToolbar
                selectedCount={selectedMessages.length}
                canForward={canForwardSelected}
                onCancel={clearSelection}
                onForward={() => openForwardModal(selectedMessages)}
                onDelete={() => openDeleteModal(selectedMessages)}
              />
            ) : (
              <ChatComposer />
            )
          ) : null}
        </div>

        {activeConversation && isContactInfoOpen ? (
          <ContactInfoPanel onJumpToMessage={handleJumpToMessage} />
        ) : null}
      </div>

      {activeConversationId && mediaComposerFiles.length > 0 ? (
        <MediaComposerModal
          initialFiles={mediaComposerFiles}
          conversationId={activeConversationId}
          onClose={closeMediaComposer}
        />
      ) : null}
    </div>
  );
}
export default ChatPage;
