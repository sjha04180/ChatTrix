import { CheckCheckIcon, CheckIcon } from "lucide-react";
import type { MessageStatus } from "../../store/useChatStore";

export interface MessageStatusTicksProps {
  status: MessageStatus;
  /** True when already rendered inside a dark translucent pill over media. */
  onOverlay?: boolean;
  className?: string;
}

export function MessageStatusTicks({
  status,
  onOverlay = false,
  className = "",
}: MessageStatusTicksProps) {
  if (status === "read") {
    return (
      <span
        title="Read"
        className={[
          "inline-flex items-center justify-center rounded-full",
          onOverlay ? "" : "bg-slate-950/65 px-1 py-px ring-1 ring-white/10",
        ].join(" ")}
      >
        <CheckCheckIcon
          className={`inline-block size-3.5 shrink-0 text-[#53BDEB] ${className}`}
          strokeWidth={2.5}
          aria-label="Read"
        />
      </span>
    );
  }

  if (status === "delivered") {
    return (
      <span title="Delivered" className="inline-flex items-center">
        <CheckCheckIcon
          className={`inline-block size-3.5 shrink-0 text-white/75 ${className}`}
          strokeWidth={2.1}
          aria-label="Delivered"
        />
      </span>
    );
  }

  return (
    <span title="Sent" className="inline-flex items-center">
      <CheckIcon
        className={`inline-block size-3.5 shrink-0 text-white/70 ${className}`}
        strokeWidth={2.1}
        aria-label="Sent"
      />
    </span>
  );
}
