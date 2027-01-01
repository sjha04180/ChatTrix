import axios from "axios";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import toast from "react-hot-toast";

import { axiosInstance } from "../lib/axios";
import { useAuthStore } from "./useAuthStore";

export const DELETED_MESSAGE_PLACEHOLDER = "This message was deleted.";

export interface ChatUser {
  _id: string;
  email: string;
  fullName: string;
  profilePic: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface MessageReaction {
  userId: string;
  emoji: string;
  userName?: string;
  profilePic?: string;
}

export interface MessageReplyTo {
  messageId: string;
  senderId: string;
  senderName?: string;
  content: string;
  messageType: "text" | "image" | "video";
}

export type MessageStatus = "sent" | "delivered" | "read";

export interface ChatMessage {
  _id: string;
  senderId: string;
  receiverId: string;
  text?: string;
  image?: string;
  video?: string;
  replyTo?: MessageReplyTo;
  reactions?: MessageReaction[];
  isForwarded?: boolean;
  forwardedFromMessageId?: string;
  originalSenderId?: string;
  status?: MessageStatus;
  deliveredAt?: string | null;
  readAt?: string | null;
  isDeletedForEveryone?: boolean;
  deletedForEveryoneAt?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export type SendMessageData = { text: string; replyToMessageId?: string } | FormData;

export interface SendMediaMessageInput {
  conversationId: string | null;
  file: File | null;
}

export type DeleteMode = "me" | "everyone";

interface DeliveryEventPayload {
  messageIds: string[];
  receiverId: string;
  deliveredAt: string;
}

interface ReadEventPayload {
  messageIds: string[];
  readerId: string;
  senderId: string;
  readAt: string;
  deliveredAt: string;
}

interface ReactionEventPayload {
  messageId: string;
  userId: string;
  emoji: string;
  reactions: MessageReaction[];
}

interface DeletedEventPayload {
  messageIds: string[];
  mode: DeleteMode;
  deletedAt?: string;
}

interface ChatState {
  users: ChatUser[];
  conversations: ChatUser[];
  messages: ChatMessage[];
  selectedUser: ChatUser | null;
  isConversationsLoading: boolean;
  isUsersLoading: boolean;
  isMessagesLoading: boolean;
  activeConversationId: string | null;
  searchQuery: string;
  sidebarTab: string;
  composerText: string;
  isSoundEnabled: boolean;
  isSendingMedia: boolean;

  // Message interaction state
  replyingTo: ChatMessage | null;
  selectionMode: boolean;
  selectedMessageIds: string[];
  messageInfoTarget: ChatMessage | null;
  forwardTargets: ChatMessage[];
  deleteTargets: ChatMessage[];
  highlightedMessageId: string | null;

  getUsers: () => Promise<void>;
  getConversations: () => Promise<void>;
  getMessages: (userId: string | null | undefined) => Promise<void>;
  sendMessage: (messageData: SendMessageData) => Promise<boolean>;
  subscribeToMessages: (userId: string | null | undefined) => void;
  unsubscribeFromMessages: () => void;
  setSelectedUser: (selectedUser: ChatUser | null) => void;
  setActiveConversationId: (activeConversationId: string | null) => void;
  setSearchQuery: (searchQuery: string) => void;
  setSidebarTab: (sidebarTab: string) => void;
  setComposerText: (composerText: string) => void;
  setSoundEnabled: (isSoundEnabled: boolean) => void;
  sendTextMessage: (conversationId: string | null) => Promise<boolean>;
  sendMediaMessage: (input: SendMediaMessageInput) => Promise<boolean>;

  // Interaction actions
  setReplyingTo: (message: ChatMessage | null) => void;
  clearReplyingTo: () => void;
  enterSelectionMode: (initialMessageId?: string) => void;
  toggleMessageSelection: (messageId: string) => void;
  clearSelection: () => void;
  openMessageInfo: (message: ChatMessage) => void;
  closeMessageInfo: () => void;
  openForwardModal: (messages: ChatMessage[]) => void;
  closeForwardModal: () => void;
  openDeleteModal: (messages: ChatMessage[]) => void;
  closeDeleteModal: () => void;
  setHighlightedMessageId: (messageId: string | null) => void;
  markMessagesAsRead: (partnerId: string | null | undefined) => Promise<void>;
  reactToMessage: (messageId: string, emoji: string) => Promise<void>;
  forwardMessages: (messageIds: string[], recipientIds: string[]) => Promise<boolean>;
  deleteMessages: (messageIds: string[], mode: DeleteMode) => Promise<boolean>;
}

function getApiErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError<{ message?: string }>(error)) {
    return error.response?.data?.message || fallback;
  }
  return fallback;
}

function applyDeleteLocally(
  messages: ChatMessage[],
  messageIds: string[],
  mode: DeleteMode,
  deletedAt?: string,
): ChatMessage[] {
  const idSet = new Set(messageIds.map(String));

  if (mode === "me") {
    return messages.filter((msg) => !idSet.has(String(msg._id)));
  }

  return messages.map((msg) => {
    const isTarget = idSet.has(String(msg._id));
    const replyDeleted =
      msg.replyTo?.messageId && idSet.has(String(msg.replyTo.messageId));

    if (!isTarget && !replyDeleted) return msg;

    return {
      ...msg,
      ...(isTarget
        ? {
            text: "",
            image: undefined,
            video: undefined,
            reactions: [],
            isDeletedForEveryone: true,
            deletedForEveryoneAt: deletedAt ?? new Date().toISOString(),
          }
        : {}),
      ...(replyDeleted && msg.replyTo
        ? {
            replyTo: {
              ...msg.replyTo,
              content: DELETED_MESSAGE_PLACEHOLDER,
              messageType: "text" as const,
            },
          }
        : {}),
    };
  });
}

export const useChatStore = create<ChatState>()(
  persist(
    (set, get) => ({
      users: [],
      conversations: [],
      messages: [],
      selectedUser: null,
      isConversationsLoading: false,
      isUsersLoading: false,
      isMessagesLoading: false,
      activeConversationId: null,
      searchQuery: "",
      sidebarTab: "chats",
      composerText: "",
      isSoundEnabled: true,
      isSendingMedia: false,

      replyingTo: null,
      selectionMode: false,
      selectedMessageIds: [],
      messageInfoTarget: null,
      forwardTargets: [],
      deleteTargets: [],
      highlightedMessageId: null,

      getUsers: async () => {
        set({ isUsersLoading: true });
        try {
          const res = await axiosInstance.get<ChatUser[]>("/messages/users");
          set((state) => {
            const currentSelected = state.selectedUser;
            return {
              users: res.data,
              selectedUser:
                currentSelected && res.data.some((user) => user._id === currentSelected._id)
                  ? currentSelected
                  : null,
            };
          });
        } catch (error) {
          console.log("Error in get Users", error instanceof Error ? error.message : error);
        } finally {
          set({ isUsersLoading: false });
        }
      },

      getConversations: async () => {
        set({ isConversationsLoading: true });
        try {
          const res = await axiosInstance.get<ChatUser[]>("/messages/conversations");
          set({ conversations: res.data });
        } catch (error) {
          console.log(
            "Error in getConversations",
            error instanceof Error ? error.message : error,
          );
        } finally {
          set({ isConversationsLoading: false });
        }
      },

      getMessages: async (userId) => {
        if (!userId) return;
        set({ isMessagesLoading: true });
        try {
          const res = await axiosInstance.get<ChatMessage[]>(`/messages/${userId}`);
          set({ messages: res.data });
        } catch (error) {
          toast.error(getApiErrorMessage(error, "Failed to load messages"));
        } finally {
          set({ isMessagesLoading: false });
        }
      },

      sendMessage: async (messageData) => {
        const { selectedUser } = get();
        if (!selectedUser) return false;

        try {
          const res = await axiosInstance.post<ChatMessage>(
            `/messages/send/${selectedUser._id}`,
            messageData,
          );
          set((state) => {
            const exists = state.messages.some((m) => m._id === res.data._id);
            return {
              messages: exists ? state.messages : [...state.messages, res.data],
              composerText: "",
              replyingTo: null,
            };
          });
          get().getConversations();
          return true;
        } catch (error) {
          toast.error(getApiErrorMessage(error, "Failed to send message"));
          return false;
        }
      },

      subscribeToMessages: (userId) => {
        if (!userId) return;

        const socket = useAuthStore.getState().socket;
        if (!socket) return;

        socket.off("newMessage");
        socket.off("message:delivered");
        socket.off("message:read");
        socket.off("message:reactionUpdated");
        socket.off("message:reactionRemoved");
        socket.off("message:deleted");

        socket.on("newMessage", (newMessage: ChatMessage) => {
          const isFromActivePartner = String(newMessage.senderId) === String(userId);
          const myId = useAuthStore.getState().authUser?._id;
          const isMyMessageToActivePartner =
            Boolean(myId) &&
            String(newMessage.senderId) === String(myId) &&
            String(newMessage.receiverId) === String(userId);

          if (!isFromActivePartner && !isMyMessageToActivePartner) {
            get().getConversations();
            return;
          }

          set((state) => {
            const exists = state.messages.some((m) => m._id === newMessage._id);
            return {
              messages: exists ? state.messages : [...state.messages, newMessage],
            };
          });

          get().getConversations();

          if (isFromActivePartner) {
            get().markMessagesAsRead(userId);
          }
        });

        socket.on("message:delivered", ({ messageIds, deliveredAt }: DeliveryEventPayload) => {
          const idSet = new Set(messageIds.map(String));
          set((state) => ({
            messages: state.messages.map((msg) =>
              idSet.has(String(msg._id)) && msg.status !== "read"
                ? {
                    ...msg,
                    status: "delivered",
                    deliveredAt: msg.deliveredAt ?? deliveredAt,
                  }
                : msg,
            ),
            messageInfoTarget:
              state.messageInfoTarget &&
              idSet.has(String(state.messageInfoTarget._id)) &&
              state.messageInfoTarget.status !== "read"
                ? {
                    ...state.messageInfoTarget,
                    status: "delivered",
                    deliveredAt: state.messageInfoTarget.deliveredAt ?? deliveredAt,
                  }
                : state.messageInfoTarget,
          }));
        });

        socket.on("message:read", ({ messageIds, readAt, deliveredAt }: ReadEventPayload) => {
          const idSet = new Set(messageIds.map(String));
          set((state) => ({
            messages: state.messages.map((msg) =>
              idSet.has(String(msg._id))
                ? {
                    ...msg,
                    status: "read",
                    deliveredAt: msg.deliveredAt ?? deliveredAt,
                    readAt,
                  }
                : msg,
            ),
            messageInfoTarget:
              state.messageInfoTarget && idSet.has(String(state.messageInfoTarget._id))
                ? {
                    ...state.messageInfoTarget,
                    status: "read",
                    deliveredAt: state.messageInfoTarget.deliveredAt ?? deliveredAt,
                    readAt,
                  }
                : state.messageInfoTarget,
          }));
        });

        const handleReactionSync = ({ messageId, reactions }: ReactionEventPayload) => {
          set((state) => ({
            messages: state.messages.map((msg) =>
              String(msg._id) === String(messageId) ? { ...msg, reactions } : msg,
            ),
            messageInfoTarget:
              state.messageInfoTarget &&
              String(state.messageInfoTarget._id) === String(messageId)
                ? { ...state.messageInfoTarget, reactions }
                : state.messageInfoTarget,
          }));
        };

        socket.on("message:reactionUpdated", handleReactionSync);
        socket.on("message:reactionRemoved", handleReactionSync);

        socket.on("message:deleted", ({ messageIds, mode, deletedAt }: DeletedEventPayload) => {
          const idSet = new Set(messageIds.map(String));
          set((state) => ({
            messages: applyDeleteLocally(state.messages, messageIds, mode, deletedAt),
            selectedMessageIds: state.selectedMessageIds.filter((id) => !idSet.has(id)),
            replyingTo:
              state.replyingTo && idSet.has(String(state.replyingTo._id))
                ? null
                : state.replyingTo,
            messageInfoTarget:
              state.messageInfoTarget && idSet.has(String(state.messageInfoTarget._id))
                ? null
                : state.messageInfoTarget,
          }));
          get().getConversations();
        });
      },

      unsubscribeFromMessages: () => {
        const socket = useAuthStore.getState().socket;
        if (!socket) return;
        socket.off("newMessage");
        socket.off("message:delivered");
        socket.off("message:read");
        socket.off("message:reactionUpdated");
        socket.off("message:reactionRemoved");
        socket.off("message:deleted");
      },

      setSelectedUser: (selectedUser) => set({ selectedUser }),

      setActiveConversationId: (activeConversationId) => {
        set((state) => ({
          activeConversationId,
          selectedUser:
            state.users.find((user) => user._id === activeConversationId) ||
            state.conversations.find((user) => user._id === activeConversationId) ||
            null,
          messages: activeConversationId ? state.messages : [],
          replyingTo: null,
          selectionMode: false,
          selectedMessageIds: [],
          messageInfoTarget: null,
          highlightedMessageId: null,
        }));
      },

      setSearchQuery: (searchQuery) => set({ searchQuery }),
      setSidebarTab: (sidebarTab) => set({ sidebarTab }),
      setComposerText: (composerText) => set({ composerText }),
      setSoundEnabled: (isSoundEnabled) => set({ isSoundEnabled }),

      sendTextMessage: async (conversationId) => {
        const messageText = get().composerText.trim();
        if (!conversationId || !messageText) return false;

        const replyToMessageId = get().replyingTo?._id;
        return get().sendMessage({
          text: messageText,
          ...(replyToMessageId ? { replyToMessageId } : {}),
        });
      },

      sendMediaMessage: async ({ conversationId, file }) => {
        if (!conversationId || !file) return false;

        const formData = new FormData();
        formData.append("media", file);

        const replyToMessageId = get().replyingTo?._id;
        if (replyToMessageId) {
          formData.append("replyToMessageId", replyToMessageId);
        }

        set({ isSendingMedia: true });
        try {
          return await get().sendMessage(formData);
        } finally {
          set({ isSendingMedia: false });
        }
      },

      setReplyingTo: (replyingTo) => set({ replyingTo }),
      clearReplyingTo: () => set({ replyingTo: null }),

      enterSelectionMode: (initialMessageId) =>
        set({
          selectionMode: true,
          selectedMessageIds: initialMessageId ? [initialMessageId] : [],
        }),

      toggleMessageSelection: (messageId) =>
        set((state) => {
          const exists = state.selectedMessageIds.includes(messageId);
          const nextIds = exists
            ? state.selectedMessageIds.filter((id) => id !== messageId)
            : [...state.selectedMessageIds, messageId];
          return {
            selectionMode: nextIds.length > 0 ? state.selectionMode : true,
            selectedMessageIds: nextIds,
          };
        }),

      clearSelection: () => set({ selectionMode: false, selectedMessageIds: [] }),

      openMessageInfo: (messageInfoTarget) => set({ messageInfoTarget }),
      closeMessageInfo: () => set({ messageInfoTarget: null }),

      openForwardModal: (forwardTargets) => set({ forwardTargets }),
      closeForwardModal: () => set({ forwardTargets: [] }),

      openDeleteModal: (deleteTargets) => set({ deleteTargets }),
      closeDeleteModal: () => set({ deleteTargets: [] }),

      setHighlightedMessageId: (highlightedMessageId) => set({ highlightedMessageId }),

      markMessagesAsRead: async (partnerId) => {
        if (!partnerId) return;

        const socket = useAuthStore.getState().socket;
        if (socket?.connected) {
          socket.emit("message:read", { senderId: partnerId });
        }

        try {
          await axiosInstance.post(`/messages/${partnerId}/read`);
        } catch {
          // Non-fatal: socket or next open will retry
        }
      },

      reactToMessage: async (messageId, emoji) => {
        try {
          const res = await axiosInstance.post<{
            messageId: string;
            reactions: MessageReaction[];
          }>(`/messages/${messageId}/react`, { emoji });

          set((state) => ({
            messages: state.messages.map((msg) =>
              msg._id === res.data.messageId ? { ...msg, reactions: res.data.reactions } : msg,
            ),
            messageInfoTarget:
              state.messageInfoTarget && state.messageInfoTarget._id === res.data.messageId
                ? { ...state.messageInfoTarget, reactions: res.data.reactions }
                : state.messageInfoTarget,
          }));
        } catch (error) {
          toast.error(getApiErrorMessage(error, "Failed to update reaction"));
        }
      },

      forwardMessages: async (messageIds, recipientIds) => {
        try {
          const res = await axiosInstance.post<{
            forwardedCount: number;
            messages: ChatMessage[];
          }>("/messages/forward", { messageIds, recipientIds });

          const activeId = get().activeConversationId;
          if (activeId) {
            const matchingForActive = res.data.messages.filter(
              (m) => String(m.receiverId) === String(activeId),
            );
            if (matchingForActive.length > 0) {
              set((state) => {
                const existingIds = new Set(state.messages.map((m) => m._id));
                const fresh = matchingForActive.filter((m) => !existingIds.has(m._id));
                return { messages: [...state.messages, ...fresh] };
              });
            }
          }

          get().getConversations();
          set({ forwardTargets: [], selectionMode: false, selectedMessageIds: [] });

          const count = recipientIds.length;
          toast.success(
            messageIds.length > 1
              ? `Forwarded ${messageIds.length} messages to ${count} ${count === 1 ? "chat" : "chats"}`
              : `Message forwarded to ${count} ${count === 1 ? "chat" : "chats"}`,
          );
          return true;
        } catch (error) {
          toast.error(getApiErrorMessage(error, "Failed to forward message"));
          return false;
        }
      },

      deleteMessages: async (messageIds, mode) => {
        try {
          const res = await axiosInstance.post<DeletedEventPayload>("/messages/delete", {
            messageIds,
            mode,
          });

          set((state) => ({
            messages: applyDeleteLocally(
              state.messages,
              res.data.messageIds,
              res.data.mode,
              res.data.deletedAt,
            ),
            deleteTargets: [],
            selectionMode: false,
            selectedMessageIds: [],
            replyingTo:
              state.replyingTo && res.data.messageIds.includes(state.replyingTo._id)
                ? null
                : state.replyingTo,
            messageInfoTarget:
              state.messageInfoTarget &&
              res.data.messageIds.includes(state.messageInfoTarget._id)
                ? null
                : state.messageInfoTarget,
          }));

          get().getConversations();
          toast.success(
            mode === "everyone"
              ? messageIds.length > 1
                ? "Messages deleted for everyone"
                : "Message deleted for everyone"
              : messageIds.length > 1
                ? "Messages deleted for you"
                : "Message deleted for you",
          );
          return true;
        } catch (error) {
          toast.error(getApiErrorMessage(error, "Failed to delete message"));
          return false;
        }
      },
    }),
    {
      name: "ChatTrix-storage",
      partialize: (state) => ({ isSoundEnabled: state.isSoundEnabled }),
    },
  ),
);
