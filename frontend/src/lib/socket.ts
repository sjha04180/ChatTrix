import { io, type Socket } from "socket.io-client";

export const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL ||
  (import.meta.env.MODE === "development" ? "http://localhost:3000" : "/");

/** Grace period before a cold-start failure shifts UI copy to "Reconnecting...". */
const INITIAL_ERROR_GRACE_MS = 15_000;

export type ServerConnectionState = "connecting" | "connected" | "error" | "disconnected";

export interface ServerStatusSnapshot {
  status: ServerConnectionState;
  hasEverConnected: boolean;
  disconnectedAt: number | null;
  retryCount: number;
  isTransitioning: boolean;
}

type StatusListener = () => void;

let socketInstance: Socket | null = null;
let currentUserId: string | null = null;
let isTransitioning = false;
let listenersBound = false;

let snapshot: ServerStatusSnapshot = {
  status: "connecting",
  hasEverConnected: false,
  disconnectedAt: Date.now(),
  retryCount: 0,
  isTransitioning: false,
};

const statusListeners = new Set<StatusListener>();

function updateSnapshot(patch: Partial<ServerStatusSnapshot>): void {
  const next: ServerStatusSnapshot = { ...snapshot, ...patch };
  const changed =
    next.status !== snapshot.status ||
    next.hasEverConnected !== snapshot.hasEverConnected ||
    next.disconnectedAt !== snapshot.disconnectedAt ||
    next.retryCount !== snapshot.retryCount ||
    next.isTransitioning !== snapshot.isTransitioning;

  if (!changed) return;

  snapshot = next;
  statusListeners.forEach((listener) => listener());
}

function handleConnect(): void {
  isTransitioning = false;
  updateSnapshot({
    status: "connected",
    hasEverConnected: true,
    disconnectedAt: null,
    retryCount: 0,
    isTransitioning: false,
  });
}

function handleDisconnect(reason: Socket.DisconnectReason): void {
  if (isTransitioning) return;

  // Intentional client disconnects (e.g. logout) should not show a lost-connection banner.
  if (reason === "io client disconnect") {
    return;
  }

  updateSnapshot({
    status: "disconnected",
    disconnectedAt: snapshot.disconnectedAt ?? Date.now(),
  });
}

function handleConnectError(): void {
  if (isTransitioning) return;

  const startedAt = snapshot.disconnectedAt ?? Date.now();
  const elapsed = Date.now() - startedAt;
  const nextRetry = snapshot.retryCount + 1;

  // Avoid flashing an error immediately during Render free-tier cold starts.
  if (!snapshot.hasEverConnected && elapsed < INITIAL_ERROR_GRACE_MS) {
    updateSnapshot({
      status: "connecting",
      disconnectedAt: startedAt,
      retryCount: nextRetry,
    });
    return;
  }

  updateSnapshot({
    status: "error",
    disconnectedAt: startedAt,
    retryCount: nextRetry,
  });
}

function handleReconnectAttempt(attempt: number): void {
  if (isTransitioning) return;

  const startedAt = snapshot.disconnectedAt ?? Date.now();
  const elapsed = Date.now() - startedAt;

  updateSnapshot({
    status: !snapshot.hasEverConnected && elapsed < INITIAL_ERROR_GRACE_MS ? "connecting" : snapshot.status,
    disconnectedAt: startedAt,
    retryCount: attempt,
  });
}

function handleReconnect(): void {
  handleConnect();
}

function bindLifecycleListeners(socket: Socket): void {
  if (listenersBound) return;
  listenersBound = true;

  // Clean up any stale handlers defensively before binding.
  socket.off("connect", handleConnect);
  socket.off("disconnect", handleDisconnect);
  socket.off("connect_error", handleConnectError);
  socket.io.off("reconnect_attempt", handleReconnectAttempt);
  socket.io.off("reconnect", handleReconnect);

  socket.on("connect", handleConnect);
  socket.on("disconnect", handleDisconnect);
  socket.on("connect_error", handleConnectError);
  socket.io.on("reconnect_attempt", handleReconnectAttempt);
  socket.io.on("reconnect", handleReconnect);
}

function createOrGetSocket(userId: string | null): Socket {
  if (!socketInstance) {
    currentUserId = userId;
    socketInstance = io(SOCKET_URL, {
      query: userId ? { userId } : {},
      withCredentials: true,
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1500,
      reconnectionDelayMax: 5000,
      timeout: 20_000,
    });
    bindLifecycleListeners(socketInstance);
    updateSnapshot({
      status: "connecting",
      disconnectedAt: Date.now(),
      retryCount: 0,
    });
    return socketInstance;
  }

  bindLifecycleListeners(socketInstance);
  return socketInstance;
}

/**
 * Ensures the single shared Socket.IO connection exists and is attempting to connect.
 * Safe to call repeatedly (including under React Strict Mode) without creating duplicates.
 */
export function ensureSharedSocket(): Socket {
  const socket = createOrGetSocket(currentUserId);
  if (!socket.connected && !socket.active) {
    updateSnapshot({
      status: snapshot.hasEverConnected ? "error" : "connecting",
      disconnectedAt: snapshot.disconnectedAt ?? Date.now(),
    });
    socket.connect();
  }
  return socket;
}

/**
 * Upgrades the shared socket with the authenticated user's ID without creating a second socket.
 */
export function connectAuthenticatedSocket(userId: string): Socket {
  const socket = createOrGetSocket(userId);

  if (currentUserId === userId) {
    if (!socket.connected && !socket.active) {
      socket.connect();
    }
    return socket;
  }

  currentUserId = userId;
  socket.io.opts.query = { userId };

  const wasConnected = socket.connected;

  // Reconnect the same singleton instance so the backend registers this userId in userSocketMap.
  isTransitioning = true;
  updateSnapshot({ isTransitioning: true });
  socket.disconnect();
  isTransitioning = false;
  updateSnapshot({
    isTransitioning: false,
    status: wasConnected ? "connected" : snapshot.status,
  });
  socket.connect();

  return socket;
}

/**
 * Clears the authenticated user identity on logout while keeping the shared socket
 * reusable for monitoring backend availability on the login screen.
 */
export function clearAuthenticatedSocket(): void {
  const hadAuthUser = currentUserId !== null;
  currentUserId = null;
  if (!socketInstance) return;

  socketInstance.off("getOnlineUsers");

  // Do not churn an anonymous wake-up socket when the user was never signed in.
  if (!hadAuthUser) return;

  socketInstance.io.opts.query = {};

  if (socketInstance.connected || socketInstance.active) {
    isTransitioning = true;
    updateSnapshot({ isTransitioning: true });
    socketInstance.disconnect();
    isTransitioning = false;
    updateSnapshot({ isTransitioning: false });
    socketInstance.connect();
  }
}

export function getSharedSocket(): Socket | null {
  return socketInstance;
}

export function subscribeToServerStatus(listener: StatusListener): () => void {
  statusListeners.add(listener);
  return () => {
    statusListeners.delete(listener);
  };
}

export function getServerStatusSnapshot(): ServerStatusSnapshot {
  return snapshot;
}
