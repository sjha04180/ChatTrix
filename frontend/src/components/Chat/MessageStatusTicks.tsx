import { CheckCheckIcon, CheckIcon } from "lucide-react";
import type { MessageStatus } from "../../store/useChatStore";

export interface MessageStatusTicksProps {
  status: MessageStatus;
  className?: string;
}

export function MessageStatusTicks({ status, className = "" }: MessageStatusTicksProps) {
  if (status === "read") {
    return (
      <span title="Read" className="inline-flex items-center">
        <CheckCheckIcon
          className={`inline-block size-3.5 shrink-0 text-[#7DD3FC] drop-shadow-[0_0_1px_rgba(0,0,0,0.45)] ${className}`}
          strokeWidth={2.4}
          aria-label="Read"
        />
      </span>
    );
  }

  if (status === "delivered") {
    return (
      <span title="Delivered" className="inline-flex items-center">
        <CheckCheckIcon
          className={`inline-block size-3.5 shrink-0 text-white/70 ${className}`}
          strokeWidth={2.1}
          aria-label="Delivered"
        />
      </span>
    );
  }

  return (
    <span title="Sent" className="inline-flex items-center">
      <CheckIcon
        className={`inline-block size-3.5 shrink-0 text-white/65 ${className}`}
        strokeWidth={2.1}
        aria-label="Sent"
      />
    </span>
  );
}
