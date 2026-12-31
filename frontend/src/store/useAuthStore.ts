import { create } from "zustand";
import type { Socket } from "socket.io-client";
import { axiosInstance } from "../lib/axios";
import { clearAuthenticatedSocket, connectAuthenticatedSocket } from "../lib/socket";

export interface AuthUser {
  _id: string;
  clerkId: string;
  email: string;
  fullName: string;
  profilePic: string;
  createdAt?: string;
  updatedAt?: string;
}

interface AuthState {
  authUser: AuthUser | null;
  isCheckingAuth: boolean;
  onlineUsers: string[];
  socket: Socket | null;
  checkAuth: () => Promise<void>;
  clearAuth: () => void;
  connectSocket: (user: AuthUser) => void;
  disconnectSocket: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  authUser: null,
  isCheckingAuth: true,
  onlineUsers: [],
  socket: null,

  checkAuth: async () => {
    set({ isCheckingAuth: true });

    try {
      const res = await axiosInstance.get<AuthUser>("/auth/check");
      set({ authUser: res.data });

      get().connectSocket(res.data);
    } catch (error) {
      console.error("Error in checkAuth:", error);
      set({ authUser: null });
    } finally {
      set({ isCheckingAuth: false });
    }
  },

  clearAuth: () => {
    set({ authUser: null, isCheckingAuth: false, onlineUsers: [] });
    get().disconnectSocket();
  },

  connectSocket: (user: AuthUser) => {
    if (!user) return;

    const socket = connectAuthenticatedSocket(user._id);

    socket.off("getOnlineUsers");
    socket.on("getOnlineUsers", (userIds: string[]) => {
      set({ onlineUsers: userIds });
    });

    set({ socket });
  },

  disconnectSocket: () => {
    clearAuthenticatedSocket();
    set({ socket: null });
  },
}));
