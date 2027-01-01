import axios from "axios";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import toast from "react-hot-toast";

import { axiosInstance } from "../lib/axios";
import {
  generateMediaGroupId,
  type MediaMetadata,
  type PendingMediaItem,
} from "../lib/media";
import { formatReceiptTime } from "../lib/util";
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
  isStarred?: boolean;
  isPinned?: boolean;
  pinnedBy?: string | null;
  pinnedAt?: string | null;
  mediaGroupId?: string | null;
  mediaMetadata?: MediaMetadata;
  expiresAt?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface ContactMediaItem {
  messageId: string;
  type: "image" | "video";
  url: string;
  createdAt: string;
}

export interface ContactLinkItem {
  messageId: string;
  url: string;
  text: string;
  createdAt: string;
}

export interface ContactDocItem {
  messageId: string;
  name: string;
  url: string;
  createdAt: string;
}

export interface ContactStarredItem {
  messageId: string;
  senderId: string;
  text: string;
  image?: string;
  video?: string;
  createdAt: string;
}

export interface ContactInfoData {
  contact: ChatUser;
  media: ContactMediaItem[];
  links: ContactLinkItem[];
  docs: ContactDocItem[];
  starred: ContactStarredItem[];
  isMuted: boolean;
  isBlockedByMe: boolean;
  hasBlockedMe: boolean;
  disappearingHours: number;
}

export type SendMessageData = { text: string; replyToMessageId?: string } | FormData;

export interface SendMediaMessageInput {
  conversationId: string | null;
  file: File | null;
  caption?: string;
  mediaGroupId?: string | null;
  mediaMetadata?: MediaMetadata;
  onProgress?: (percent: number) => void;
}

export interface SendMediaBatchInput {
  conversationId: string;
  items: PendingMediaItem[];
  replyToMessageId?: string;
  onItemStatus: (
    itemId: string,
    patch: Partial<Pick<PendingMediaItem, "status" | "progress" | "error">>,
  ) => void;
}

export interface SendMediaBatchResult {
  succeededIds: string[];
  failedIds: string[];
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

interface StarredEventPayload {
  messageId: string;
  isStarred: boolean;
}

interface PinnedEventPayload {
  messageId: string;
  isPinned: boolean;
  pinnedBy: string | null;
  pinnedAt: string | null;
}

interface DisappearingEventPayload {
  userIds: string[];
  durationHours: number;
}

interface BlockEventPayload {
  byUserId: string;
  blocked: boolean;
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

  // Contact info & in-chat search state
  isContactInfoOpen: boolean;
  isContactInfoLoading: boolean;
  contactInfo: ContactInfoData | null;
  isInChatSearchOpen: boolean;
  inChatSearchQuery: string;

  // Media viewer & composer state
  mediaViewerMessageId: string | null;
  mediaComposerFiles: File[];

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
  sendMediaBatch: (input: SendMediaBatchInput) => Promise<SendMediaBatchResult>;
  replyToSpecificMessage: (
    conversationId: string,
    replyToMessageId: string,
    text: string,
  ) => Promise<boolean>;
  openMediaViewer: (messageId: string) => void;
  closeMediaViewer: () => void;
  openMediaComposer: (files: File[]) => void;
  closeMediaComposer: () => void;
  togglePinMessage: (messageId: string) => Promise<void>;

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
  toggleStarMessage: (messageId: string) => Promise<void>;
  forwardMessages: (messageIds: string[], recipientIds: string[]) => Promise<boolean>;
  deleteMessages: (messageIds: string[], mode: DeleteMode) => Promise<boolean>;

  // Contact info & chat settings actions
  openContactInfo: () => void;
  closeContactInfo: () => void;
  toggleContactInfo: () => void;
  fetchContactInfo: (partnerId: string | null | undefined) => Promise<void>;
  toggleMuteConversation: (partnerId: string) => Promise<void>;
  setDisappearingDuration: (partnerId: string, durationHours: number) => Promise<void>;
  clearChat: (partnerId: string) => Promise<boolean>;
  deleteChat: (partnerId: string) => Promise<boolean>;
  toggleBlockUser: (partnerId: string) => Promise<void>;
  reportUser: (partnerId: string, reason: string) => Promise<boolean>;
  exportChat: (partnerName: string) => void;
  setInChatSearchOpen: (open: boolean) => void;
  setInChatSearchQuery: (query: string) => void;
}

function getApiErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError<{ message?: string } | string>(error)) {
    const status = error.response?.status;
    const data = error.response?.data;
    const url = error.config?.url;

    console.error("Chat API error:", { url, status, data, message: error.message });

    if (data && typeof data === "object" && typeof data.message === "string" && data.message) {
      return data.message;
    }

    if (status === 404) {
      return `${fallback} (404 — backend needs redeploy)`;
    }

    if (typeof status === "number") {
      return `${fallback} (HTTP ${status})`;
    }

    return `${fallback} (network error)`;
  }

  console.error("Unexpected chat error:", error);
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
            isStarred: false,
            isPinned: false,
            pinnedBy: null,
            pinnedAt: null,
            mediaGroupId: null,
            mediaMetadata: undefined,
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

      isContactInfoOpen: false,
      isContactInfoLoading: false,
      contactInfo: null,
      isInChatSearchOpen: false,
      inChatSearchQuery: "",
      mediaViewerMessageId: null,
      mediaComposerFiles: [],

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
          if (get().isContactInfoOpen) {
            void get().fetchContactInfo(selectedUser._id);
          }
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
        socket.off("message:starred");
        socket.off("message:pinned");
        socket.off("conversation:disappearingUpdated");
        socket.off("conversation:blockUpdated");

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
            void get().markMessagesAsRead(userId);
          }

          if (get().isContactInfoOpen) {
            void get().fetchContactInfo(userId);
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
          if (get().isContactInfoOpen) {
            void get().fetchContactInfo(userId);
          }
        });

        socket.on("message:starred", ({ messageId, isStarred }: StarredEventPayload) => {
          set((state) => ({
            messages: state.messages.map((msg) =>
              String(msg._id) === String(messageId) ? { ...msg, isStarred } : msg,
            ),
          }));
          if (get().isContactInfoOpen) {
            void get().fetchContactInfo(userId);
          }
        });

        socket.on(
          "message:pinned",
          ({ messageId, isPinned, pinnedBy, pinnedAt }: PinnedEventPayload) => {
            set((state) => ({
              messages: state.messages.map((msg) =>
                String(msg._id) === String(messageId)
                  ? { ...msg, isPinned, pinnedBy, pinnedAt }
                  : msg,
              ),
              messageInfoTarget:
                state.messageInfoTarget &&
                String(state.messageInfoTarget._id) === String(messageId)
                  ? { ...state.messageInfoTarget, isPinned, pinnedBy, pinnedAt }
                  : state.messageInfoTarget,
            }));
          },
        );

        socket.on(
          "conversation:disappearingUpdated",
          ({ userIds, durationHours }: DisappearingEventPayload) => {
            if (userIds.some((id) => String(id) === String(userId))) {
              set((state) => ({
                contactInfo: state.contactInfo
                  ? { ...state.contactInfo, disappearingHours: durationHours }
                  : null,
              }));
            }
          },
        );

        socket.on("conversation:blockUpdated", ({ byUserId, blocked }: BlockEventPayload) => {
          if (String(byUserId) === String(userId)) {
            set((state) => ({
              contactInfo: state.contactInfo
                ? { ...state.contactInfo, hasBlockedMe: blocked }
                : null,
            }));
          }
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
        socket.off("message:starred");
        socket.off("message:pinned");
        socket.off("conversation:disappearingUpdated");
        socket.off("conversation:blockUpdated");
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
          isContactInfoOpen: false,
          contactInfo: null,
          isInChatSearchOpen: false,
          inChatSearchQuery: "",
          mediaViewerMessageId: null,
          mediaComposerFiles: [],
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

      sendMediaMessage: async ({
        conversationId,
        file,
        caption,
        mediaGroupId,
        mediaMetadata,
        onProgress,
      }) => {
        if (!conversationId || !file) return false;

        const formData = new FormData();
        formData.append("media", file);

        const trimmedCaption = caption?.trim();
        if (trimmedCaption) {
          formData.append("text", trimmedCaption);
        }

        if (mediaGroupId) {
          formData.append("mediaGroupId", mediaGroupId);
        }

        if (mediaMetadata) {
          formData.append("mediaMetadata", JSON.stringify(mediaMetadata));
        }

        const replyToMessageId = get().replyingTo?._id;
        if (replyToMessageId) {
          formData.append("replyToMessageId", replyToMessageId);
        }

        set({ isSendingMedia: true });
        try {
          const res = await axiosInstance.post<ChatMessage>(
            `/messages/send/${conversationId}`,
            formData,
            {
              onUploadProgress: (progressEvent) => {
                if (onProgress && progressEvent.total) {
                  onProgress(Math.round((progressEvent.loaded * 100) / progressEvent.total));
                }
              },
            },
          );
          set((state) => {
            const exists = state.messages.some((m) => m._id === res.data._id);
            return {
              messages: exists ? state.messages : [...state.messages, res.data],
              replyingTo: null,
            };
          });
          get().getConversations();
          if (get().isContactInfoOpen) {
            void get().fetchContactInfo(conversationId);
          }
          return true;
        } catch (error) {
          toast.error(getApiErrorMessage(error, "Failed to upload media"));
          return false;
        } finally {
          set({ isSendingMedia: false });
        }
      },

      sendMediaBatch: async ({ conversationId, items, replyToMessageId, onItemStatus }) => {
        const succeededIds: string[] = [];
        const failedIds: string[] = [];
        if (items.length === 0) return { succeededIds, failedIds };

        const batchGroupId = items.length > 1 ? generateMediaGroupId() : null;
        set({ isSendingMedia: true });

        try {
          for (let i = 0; i < items.length; i += 1) {
            const item = items[i];
            if (item.status === "sent") {
              succeededIds.push(item.id);
              continue;
            }

            onItemStatus(item.id, { status: "uploading", progress: 0, error: undefined });

            const formData = new FormData();
            formData.append("media", item.file);

            const trimmedCaption = item.caption.trim();
            if (trimmedCaption) {
              formData.append("text", trimmedCaption);
            }

            if (batchGroupId) {
              formData.append("mediaGroupId", batchGroupId);
            }

            if (item.metadata) {
              formData.append("mediaMetadata", JSON.stringify(item.metadata));
            }

            // Attach any pending chat reply only to the first item of the batch.
            if (i === 0 && replyToMessageId) {
              formData.append("replyToMessageId", replyToMessageId);
            }

            try {
              const res = await axiosInstance.post<ChatMessage>(
                `/messages/send/${conversationId}`,
                formData,
                {
                  onUploadProgress: (progressEvent) => {
                    if (progressEvent.total) {
                      const pct = Math.min(
                        99,
                        Math.round((progressEvent.loaded * 100) / progressEvent.total),
                      );
                      onItemStatus(item.id, { progress: pct });
                    }
                  },
                },
              );

              set((state) => {
                const exists = state.messages.some((m) => m._id === res.data._id);
                return {
                  messages: exists ? state.messages : [...state.messages, res.data],
                  ...(i === 0 && replyToMessageId ? { replyingTo: null } : {}),
                };
              });

              onItemStatus(item.id, { status: "sent", progress: 100, error: undefined });
              succeededIds.push(item.id);
            } catch (error) {
              const msg = getApiErrorMessage(error, "Upload failed");
              onItemStatus(item.id, { status: "failed", progress: 0, error: msg });
              failedIds.push(item.id);
            }
          }

          if (succeededIds.length > 0) {
            get().getConversations();
            if (get().isContactInfoOpen) {
              void get().fetchContactInfo(conversationId);
            }
          }
        } finally {
          set({ isSendingMedia: false });
        }

        return { succeededIds, failedIds };
      },

      replyToSpecificMessage: async (conversationId, replyToMessageId, text) => {
        const trimmed = text.trim();
        if (!conversationId || !replyToMessageId || !trimmed) return false;

        try {
          const res = await axiosInstance.post<ChatMessage>(
            `/messages/send/${conversationId}`,
            { text: trimmed, replyToMessageId },
          );
          set((state) => {
            const exists = state.messages.some((m) => m._id === res.data._id);
            return {
              messages: exists ? state.messages : [...state.messages, res.data],
            };
          });
          get().getConversations();
          toast.success("Reply sent");
          return true;
        } catch (error) {
          toast.error(getApiErrorMessage(error, "Failed to send reply"));
          return false;
        }
      },

      openMediaViewer: (mediaViewerMessageId) => set({ mediaViewerMessageId }),
      closeMediaViewer: () => set({ mediaViewerMessageId: null }),

      openMediaComposer: (mediaComposerFiles) => set({ mediaComposerFiles }),
      closeMediaComposer: () => set({ mediaComposerFiles: [] }),

      togglePinMessage: async (messageId) => {
        try {
          const res = await axiosInstance.post<PinnedEventPayload>(
            `/messages/${messageId}/pin`,
          );
          set((state) => ({
            messages: state.messages.map((msg) =>
              msg._id === res.data.messageId
                ? {
                    ...msg,
                    isPinned: res.data.isPinned,
                    pinnedBy: res.data.pinnedBy,
                    pinnedAt: res.data.pinnedAt,
                  }
                : msg,
            ),
            messageInfoTarget:
              state.messageInfoTarget && state.messageInfoTarget._id === res.data.messageId
                ? {
                    ...state.messageInfoTarget,
                    isPinned: res.data.isPinned,
                    pinnedBy: res.data.pinnedBy,
                    pinnedAt: res.data.pinnedAt,
                  }
                : state.messageInfoTarget,
          }));
          toast.success(res.data.isPinned ? "Message pinned" : "Message unpinned");
        } catch (error) {
          toast.error(getApiErrorMessage(error, "Failed to update pin"));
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
        // Only mark messages as read when this tab is actually visible
        if (typeof document !== "undefined" && document.visibilityState !== "visible") {
          return;
        }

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

      toggleStarMessage: async (messageId) => {
        try {
          const res = await axiosInstance.post<StarredEventPayload>(`/messages/${messageId}/star`);
          set((state) => ({
            messages: state.messages.map((msg) =>
              msg._id === res.data.messageId ? { ...msg, isStarred: res.data.isStarred } : msg,
            ),
          }));
          if (get().isContactInfoOpen) {
            void get().fetchContactInfo(get().activeConversationId);
          }
          toast.success(res.data.isStarred ? "Message starred" : "Message unstarred");
        } catch (error) {
          toast.error(getApiErrorMessage(error, "Failed to update star"));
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
          if (get().isContactInfoOpen) {
            void get().fetchContactInfo(get().activeConversationId);
          }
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

      // --- Contact Info & Chat Settings ---

      openContactInfo: () => {
        const activeId = get().activeConversationId;
        if (!activeId) return;
        set({ isContactInfoOpen: true });
        void get().fetchContactInfo(activeId);
      },

      closeContactInfo: () => set({ isContactInfoOpen: false }),

      toggleContactInfo: () => {
        if (get().isContactInfoOpen) {
          get().closeContactInfo();
        } else {
          get().openContactInfo();
        }
      },

      fetchContactInfo: async (partnerId) => {
        if (!partnerId) return;
        set({ isContactInfoLoading: true });
        try {
          const res = await axiosInstance.get<ContactInfoData>(
            `/messages/${partnerId}/contact-info`,
          );
          set({ contactInfo: res.data });
        } catch (error) {
          console.error("Failed to fetch contact info:", error);
        } finally {
          set({ isContactInfoLoading: false });
        }
      },

      toggleMuteConversation: async (partnerId) => {
        try {
          const res = await axiosInstance.post<{ partnerId: string; isMuted: boolean }>(
            `/messages/${partnerId}/mute`,
          );
          set((state) => ({
            contactInfo: state.contactInfo
              ? { ...state.contactInfo, isMuted: res.data.isMuted }
              : null,
          }));
          toast.success(res.data.isMuted ? "Notifications muted" : "Notifications unmuted");
        } catch (error) {
          toast.error(getApiErrorMessage(error, "Failed to update mute setting"));
        }
      },

      setDisappearingDuration: async (partnerId, durationHours) => {
        try {
          const res = await axiosInstance.post<{ partnerId: string; durationHours: number }>(
            `/messages/${partnerId}/disappearing`,
            { durationHours },
          );
          set((state) => ({
            contactInfo: state.contactInfo
              ? { ...state.contactInfo, disappearingHours: res.data.durationHours }
              : null,
          }));
          toast.success(
            durationHours === 0
              ? "Disappearing messages turned off"
              : "Disappearing messages updated",
          );
        } catch (error) {
          toast.error(getApiErrorMessage(error, "Failed to update disappearing messages"));
        }
      },

      clearChat: async (partnerId) => {
        try {
          await axiosInstance.post(`/messages/${partnerId}/clear`);
          set({ messages: [], replyingTo: null, selectionMode: false, selectedMessageIds: [] });
          void get().fetchContactInfo(partnerId);
          get().getConversations();
          toast.success("Chat cleared");
          return true;
        } catch (error) {
          toast.error(getApiErrorMessage(error, "Failed to clear chat"));
          return false;
        }
      },

      deleteChat: async (partnerId) => {
        try {
          await axiosInstance.delete(`/messages/chat/${partnerId}`);
          set({
            messages: [],
            activeConversationId: null,
            selectedUser: null,
            isContactInfoOpen: false,
            contactInfo: null,
            replyingTo: null,
            selectionMode: false,
            selectedMessageIds: [],
          });
          get().getConversations();
          toast.success("Chat deleted");
          return true;
        } catch (error) {
          toast.error(getApiErrorMessage(error, "Failed to delete chat"));
          return false;
        }
      },

      toggleBlockUser: async (partnerId) => {
        try {
          const res = await axiosInstance.post<{ targetUserId: string; isBlockedByMe: boolean }>(
            `/messages/${partnerId}/block`,
          );
          set((state) => ({
            contactInfo: state.contactInfo
              ? { ...state.contactInfo, isBlockedByMe: res.data.isBlockedByMe }
              : null,
          }));
          toast.success(res.data.isBlockedByMe ? "User blocked" : "User unblocked");
        } catch (error) {
          toast.error(getApiErrorMessage(error, "Failed to update block status"));
        }
      },

      reportUser: async (partnerId, reason) => {
        try {
          await axiosInstance.post(`/messages/${partnerId}/report`, { reason });
          toast.success("Report submitted. Thank you for keeping ChatTrix safe.");
          return true;
        } catch (error) {
          toast.error(getApiErrorMessage(error, "Failed to submit report"));
          return false;
        }
      },

      exportChat: (partnerName) => {
        const myId = useAuthStore.getState().authUser?._id;
        const myName = useAuthStore.getState().authUser?.fullName || "You";
        const msgs = get().messages;

        if (msgs.length === 0) {
          toast("No messages to export");
          return;
        }

        const header = `ChatTrix conversation with ${partnerName}\nExported on ${new Date().toLocaleString()}\n${"-".repeat(48)}\n\n`;
        const lines = msgs.map((m) => {
          const author = String(m.senderId) === String(myId) ? myName : partnerName;
          const time = formatReceiptTime(m.createdAt);
          if (m.isDeletedForEveryone) return `[${time}] ${author}: ${DELETED_MESSAGE_PLACEHOLDER}`;
          const parts: string[] = [];
          if (m.isForwarded) parts.push("[Forwarded]");
          if (m.text) parts.push(m.text);
          if (m.image) parts.push(`[Photo: ${m.image}]`);
          if (m.video) parts.push(`[Video: ${m.video}]`);
          return `[${time}] ${author}: ${parts.join(" ")}`;
        });

        const blob = new Blob([header + lines.join("\n")], {
          type: "text/plain;charset=utf-8",
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        const safeName = partnerName.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "chat";
        link.href = url;
        link.download = `chattrix-${safeName}-chat.txt`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        toast.success("Chat exported");
      },

      setInChatSearchOpen: (isInChatSearchOpen) =>
        set({
          isInChatSearchOpen,
          ...(isInChatSearchOpen ? {} : { inChatSearchQuery: "" }),
        }),

      setInChatSearchQuery: (inChatSearchQuery) => set({ inChatSearchQuery }),
    }),
    {
      name: "ChatTrix-storage",
      partialize: (state) => ({ isSoundEnabled: state.isSoundEnabled }),
    },
  ),
);
