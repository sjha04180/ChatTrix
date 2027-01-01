import { useEffect } from "react";
import { useWallpaper } from "../context/wallpaper";
import { useSelectedConversation } from "../hooks/useSelectedConversation";
import { useAuthStore } from "../store/useAuthStore";
import { useChatStore } from "../store/useChatStore";
import { ChatComposer } from "../components/Chat/ChatComposer";
import { ChatHeader } from "../components/Chat/ChatHeader";
import ChatSidebar from "../components/Chat/ChatSidebar";
import { MessageList } from "../components/Chat/MessageList";
import { SelectionToolbar } from "../components/Chat/SelectionToolbar";

function ChatPage() {
  const { frameStyle } = useWallpaper();

  const getConversations = useChatStore((state) => state.getConversations);
  const getMessages = useChatStore((state) => state.getMessages);
  const getUsers = useChatStore((state) => state.getUsers);
  const markMessagesAsRead = useChatStore((state) => state.markMessagesAsRead);
  const subscribeToMessages = useChatStore((state) => state.subscribeToMessages);
  const unsubscribeFromMessages = useChatStore((state) => state.unsubscribeFromMessages);

  const selectionMode = useChatStore((state) => state.selectionMode);
  const selectedMessageIds = useChatStore((state) => state.selectedMessageIds);
  const messages = useChatStore((state) => state.messages);
  const clearSelection = useChatStore((state) => state.clearSelection);
  const openForwardModal = useChatStore((state) => state.openForwardModal);
  const openDeleteModal = useChatStore((state) => state.openDeleteModal);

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
  }, [getMessages, markMessagesAsRead, activeConversationId]);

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
      </div>
    </div>
  );
}
export default ChatPage;
