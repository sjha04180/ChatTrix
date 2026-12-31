import { useEffect, useState, useSyncExternalStore } from "react";
import {
  getServerStatusSnapshot,
  subscribeToServerStatus,
  type ServerStatusSnapshot,
} from "../lib/socket";

export interface UseServerStatusResult extends ServerStatusSnapshot {
  elapsedSeconds: number;
}

export function useServerStatus(): UseServerStatusResult {
  const snapshot = useSyncExternalStore(
    subscribeToServerStatus,
    getServerStatusSnapshot,
    getServerStatusSnapshot,
  );

  const [now, setNow] = useState<number>(() => Date.now());

  const isWaiting = snapshot.status !== "connected" && snapshot.disconnectedAt !== null;

  useEffect(() => {
    if (!isWaiting) return;

    const intervalId = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [isWaiting, snapshot.disconnectedAt]);

  const elapsedSeconds =
    isWaiting && snapshot.disconnectedAt !== null
      ? Math.max(0, Math.floor((now - snapshot.disconnectedAt) / 1000))
      : 0;

  return {
    ...snapshot,
    elapsedSeconds,
  };
}
