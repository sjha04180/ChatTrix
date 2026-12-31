import axios from "axios";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import toast from "react-hot-toast";

import { axiosInstance } from "../lib/axios";
import { useAuthStore } from "./useAuthStore";

export interface ChatUser {
  _id: string;
  email: string;
  fullName: string;
  profilePic: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ChatMessage {
  _id: string;
  senderId: string;
  receiverId: string;
  text?: string;
  image?: string;
  video?: string;
  createdAt: string;
  updatedAt?: string;
}

export type SendMessageData = { text: string } | FormData;

export interface SendMediaMessageInput {
  conversationId: string | null;
  file: File | null;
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
}

function getApiErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError<{ message?: string }>(error)) {
    return error.response?.data?.message || fallback;
  }
  return fallback;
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
        const { selectedUser, messages } = get();
        if (!selectedUser) return false;

        try {
          const res = await axiosInstance.post<ChatMessage>(
            `/messages/send/${selectedUser._id}`,
            messageData,
          );
          set({ messages: [...messages, res.data], composerText: "" });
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
        socket.on("newMessage", (newMessage: ChatMessage) => {
          // if im not the receiver don't do anything just return
          if (String(newMessage.senderId) !== String(userId)) return;

          set({ messages: [...get().messages, newMessage] });

          get().getConversations();
        });
      },

      unsubscribeFromMessages: () => {
        const socket = useAuthStore.getState().socket;
        socket?.off("newMessage");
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
        }));
      },

      setSearchQuery: (searchQuery) => set({ searchQuery }),
      setSidebarTab: (sidebarTab) => set({ sidebarTab }),
      setComposerText: (composerText) => set({ composerText }),
      setSoundEnabled: (isSoundEnabled) => set({ isSoundEnabled }),

      sendTextMessage: async (conversationId) => {
        const messageText = get().composerText.trim();
        if (!conversationId || !messageText) return false;

        return get().sendMessage({ text: messageText });
      },

      sendMediaMessage: async ({ conversationId, file }) => {
        if (!conversationId || !file) return false;

        const formData = new FormData();
        formData.append("media", file);

        set({ isSendingMedia: true });
        try {
          return await get().sendMessage(formData);
        } finally {
          set({ isSendingMedia: false });
        }
      },
    }),
    {
      name: "ChatTrix-storage",
      partialize: (state) => ({ isSoundEnabled: state.isSoundEnabled }),
    },
  ),
);
