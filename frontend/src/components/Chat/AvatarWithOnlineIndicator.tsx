import type { ReactNode } from "react";

export interface AvatarWithOnlineIndicatorProps {
  isOnline: boolean;
  children: ReactNode;
  dotClassName?: string;
}

/**
 * Wraps an Avatar with a bottom-right presence dot (online / offline).
 */
export function AvatarWithOnlineIndicator({
  isOnline,
  children,
  dotClassName = "",
}: AvatarWithOnlineIndicatorProps) {
  return (
    <div className="relative inline-flex shrink-0">
      {children}
      <span
        className={`pointer-events-none absolute bottom-0 right-0 z-10 size-[11px] rounded-full border-[2.5px] border-white dark:border-zinc-950 ${
          isOnline
            ? "bg-emerald-400 shadow-[0_0_8px_2px_rgba(52,211,153,0.85)]"
            : "bg-[#C7C7CC] shadow-sm dark:bg-[#636366]"
        } ${dotClassName}`}
        aria-hidden
      />
      <span className="sr-only">{isOnline ? "Online" : "Offline"}</span>
    </div>
  );
}
