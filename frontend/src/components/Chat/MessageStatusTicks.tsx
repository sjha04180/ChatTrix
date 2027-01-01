import { CheckCheckIcon, CheckIcon } from "lucide-react";
import type { MessageStatus } from "../../store/useChatStore";

export interface MessageStatusTicksProps {
  status: MessageStatus;
  className?: string;
}

export function MessageStatusTicks({ status, className = "" }: MessageStatusTicksProps) {
  if (status === "read") {
    return (
      <CheckCheckIcon
        className={`inline-block size-3.5 shrink-0 text-sky-300 ${className}`}
        strokeWidth={2.25}
        aria-label="Read"
      />
    );
  }

  if (status === "delivered") {
    return (
      <CheckCheckIcon
        className={`inline-block size-3.5 shrink-0 opacity-75 ${className}`}
        strokeWidth={2.1}
        aria-label="Delivered"
      />
    );
  }

  return (
    <CheckIcon
      className={`inline-block size-3.5 shrink-0 opacity-70 ${className}`}
      strokeWidth={2.1}
      aria-label="Sent"
    />
  );
}
