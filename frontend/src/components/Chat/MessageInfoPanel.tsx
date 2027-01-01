import { CheckCheckIcon, CheckIcon, CornerUpRightIcon, LoaderIcon, XIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { axiosInstance } from "../../lib/axios";
import { withTransform } from "../../lib/imagekit";
import { formatReceiptTime } from "../../lib/util";
import {
  DELETED_MESSAGE_PLACEHOLDER,
  type ChatMessage,
  type MessageReaction,
  type MessageStatus,
} from "../../store/useChatStore";
import { useAuthStore } from "../../store/useAuthStore";
import { MessageStatusTicks } from "./MessageStatusTicks";

interface MessageInfoResponse {
  message: ChatMessage;
  sentAt: string;
  deliveredAt: string | null;
  readAt: string | null;
  status: MessageStatus;
}

export interface MessageInfoPanelProps {
  message: ChatMessage;
  onClose: () => void;
}

export function MessageInfoPanel({ message, onClose }: MessageInfoPanelProps) {
  const authUser = useAuthStore((state) => state.authUser);
  const [info, setInfo] = useState<MessageInfoResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const isOwnMessage = String(message.senderId) === String(authUser?._id);

  useEffect(() => {
    let cancelled = false;

    axiosInstance
      .get<MessageInfoResponse>(`/messages/${message._id}/info`)
      .then((res) => {
        if (!cancelled) setInfo(res.data);
      })
      .catch(() => {
        // Fall back to the live message snapshot we already have
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [message._id]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const currentMessage = info?.message ?? message;
  const sentAt = info?.sentAt ?? message.createdAt;
  const deliveredAt = message.deliveredAt ?? info?.deliveredAt ?? null;
  const readAt = message.readAt ?? info?.readAt ?? null;
  const status: MessageStatus = message.status ?? info?.status ?? "sent";
  const reactions: MessageReaction[] = message.reactions ?? currentMessage.reactions ?? [];

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Message info"
      className="fixed inset-0 z-80 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="glass-modal w-full max-w-md overflow-hidden rounded-2xl border border-white/12 bg-[#1c1c1e] text-foreground shadow-2xl shadow-black/60"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close message info"
            className="flex size-8 items-center justify-center rounded-full text-zinc-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-accent"
          >
            <XIcon className="size-4.5" />
          </button>
          <h2 className="text-[15px] font-semibold text-white">Message info</h2>
        </header>

        {/* Message preview */}
        <div className="border-b border-white/10 bg-black/30 px-5 py-6">
          <div className={`flex ${isOwnMessage ? "justify-end" : "justify-start"}`}>
            <div
              className={[
                "max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[14px] leading-snug shadow-md",
                isOwnMessage
                  ? "rounded-br-md bg-accent text-accent-foreground"
                  : "rounded-bl-md border border-white/10 bg-[#2a2a2e] text-white",
              ].join(" ")}
            >
              {currentMessage.isForwarded && !currentMessage.isDeletedForEveryone ? (
                <p className="mb-1 flex items-center gap-1 text-[11px] italic opacity-75">
                  <CornerUpRightIcon className="size-3" aria-hidden />
                  Forwarded
                </p>
              ) : null}

              {currentMessage.isDeletedForEveryone ? (
                <p className="italic opacity-75">{DELETED_MESSAGE_PLACEHOLDER}</p>
              ) : (
                <>
                  {currentMessage.image ? (
                    <img
                      src={withTransform(currentMessage.image, "q-auto,w-480,f-auto")}
                      alt=""
                      className="mb-1.5 max-h-40 rounded-lg object-cover"
                    />
                  ) : null}
                  {currentMessage.video ? (
                    <video
                      src={currentMessage.video}
                      controls
                      preload="metadata"
                      className="mb-1.5 max-h-40 rounded-lg object-contain"
                    />
                  ) : null}
                  {currentMessage.text ? (
                    <p className="whitespace-pre-wrap wrap-break-word">{currentMessage.text}</p>
                  ) : null}
                </>
              )}

              <div
                className={[
                  "mt-1 flex items-center justify-end gap-1 text-[11px] tabular-nums",
                  isOwnMessage ? "text-accent-foreground/75" : "text-zinc-400",
                ].join(" ")}
              >
                <span>{formatReceiptTime(sentAt)}</span>
                {isOwnMessage && !currentMessage.isDeletedForEveryone ? (
                  <MessageStatusTicks status={status} />
                ) : null}
              </div>
            </div>
          </div>
        </div>

        {/* Receipt timeline */}
        <div className="divide-y divide-white/8 px-5 py-2">
          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-4 text-xs text-zinc-400">
              <LoaderIcon className="size-3.5 animate-spin text-accent" aria-hidden />
              <span>Loading delivery details...</span>
            </div>
          ) : null}

          <div className="flex items-start gap-3.5 py-3.5">
            <CheckCheckIcon
              className={`mt-0.5 size-4.5 shrink-0 ${readAt ? "text-sky-400" : "text-zinc-500"}`}
              aria-hidden
            />
            <div>
              <p className="text-sm font-medium text-white">Read</p>
              <p className="mt-0.5 text-xs text-zinc-400">
                {readAt ? formatReceiptTime(readAt) : "Not read yet"}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5 py-3.5">
            <CheckCheckIcon
              className={`mt-0.5 size-4.5 shrink-0 ${deliveredAt ? "text-zinc-200" : "text-zinc-500"}`}
              aria-hidden
            />
            <div>
              <p className="text-sm font-medium text-white">Delivered</p>
              <p className="mt-0.5 text-xs text-zinc-400">
                {deliveredAt ? formatReceiptTime(deliveredAt) : "Pending delivery"}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5 py-3.5">
            <CheckIcon className="mt-0.5 size-4.5 shrink-0 text-zinc-300" aria-hidden />
            <div>
              <p className="text-sm font-medium text-white">Sent</p>
              <p className="mt-0.5 text-xs text-zinc-400">{formatReceiptTime(sentAt)}</p>
            </div>
          </div>

          {reactions.length > 0 ? (
            <div className="py-3.5">
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-zinc-400">
                Reactions ({reactions.length})
              </p>
              <div className="space-y-1.5">
                {reactions.map((r) => (
                  <div
                    key={`${r.userId}-${r.emoji}`}
                    className="flex items-center justify-between text-xs text-zinc-200"
                  >
                    <span>
                      {String(r.userId) === String(authUser?._id)
                        ? "You"
                        : r.userName || "User"}
                    </span>
                    <span className="text-base">{r.emoji}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}
