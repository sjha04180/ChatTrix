import {
  BanIcon,
  CheckIcon,
  CornerUpRightIcon,
  FilmIcon,
  ImageIcon,
  StarIcon,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type MouseEvent, type TouchEvent } from "react";
import type { UIMessage } from "../../hooks/useSelectedConversation";
import { withTransform } from "../../lib/imagekit";
import { DELETED_MESSAGE_PLACEHOLDER, type MessageReaction } from "../../store/useChatStore";
import { MessageStatusTicks } from "./MessageStatusTicks";
import { MessageVideo } from "./MessageVideo";

// Compress + size images for the bubble (q-auto works for images; f-auto picks WebP/AVIF).
const IMAGE_TRANSFORM = "q-auto,w-640,f-auto";
const LONG_PRESS_MS = 420;

function clearActiveTextSelection() {
  if (typeof window !== "undefined") {
    window.getSelection()?.removeAllRanges();
  }
}

interface GroupedReaction {
  emoji: string;
  count: number;
  users: MessageReaction[];
  includesMe: boolean;
}

export interface MessageBubbleProps {
  message: UIMessage;
  myUserId?: string;
  selectionMode?: boolean;
  isSelected?: boolean;
  isHighlighted?: boolean;
  onOpenContextMenu: (message: UIMessage, anchor: { x: number; y: number }) => void;
  onToggleSelect: (messageId: string) => void;
  onJumpToMessage: (messageId: string) => void;
  onReact: (messageId: string, emoji: string) => void;
}

export function MessageBubble({
  message,
  myUserId,
  selectionMode = false,
  isSelected = false,
  isHighlighted = false,
  onOpenContextMenu,
  onToggleSelect,
  onJumpToMessage,
  onReact,
}: MessageBubbleProps) {
  const isOwnMessage = message.role === "me";
  const longPressTimerRef = useRef<number | null>(null);
  const touchStartPosRef = useRef<{ x: number; y: number } | null>(null);
  const isTouchingRef = useRef(false);
  const didOpenContextMenuRef = useRef(false);
  const suppressClickRef = useRef(false);
  const [openReactionEmoji, setOpenReactionEmoji] = useState<string | null>(null);
  const reactionPopoverRef = useRef<HTMLDivElement | null>(null);

  const groupedReactions = useMemo<GroupedReaction[]>(() => {
    if (!message.reactions.length) return [];
    const map = new Map<string, GroupedReaction>();
    for (const r of message.reactions) {
      const existing = map.get(r.emoji);
      const isMe = Boolean(myUserId) && String(r.userId) === String(myUserId);
      if (existing) {
        existing.count += 1;
        existing.users.push(r);
        if (isMe) existing.includesMe = true;
      } else {
        map.set(r.emoji, {
          emoji: r.emoji,
          count: 1,
          users: [r],
          includesMe: isMe,
        });
      }
    }
    return [...map.values()];
  }, [message.reactions, myUserId]);

  useEffect(() => {
    if (!openReactionEmoji) return;
    const handleOutside = (event: globalThis.MouseEvent) => {
      if (
        reactionPopoverRef.current &&
        !reactionPopoverRef.current.contains(event.target as Node)
      ) {
        setOpenReactionEmoji(null);
      }
    };
    window.addEventListener("mousedown", handleOutside);
    return () => window.removeEventListener("mousedown", handleOutside);
  }, [openReactionEmoji]);

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    touchStartPosRef.current = null;
  };

  useEffect(() => clearLongPress, []);

  const handleContextMenu = (event: MouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (selectionMode) {
      onToggleSelect(message.id);
      return;
    }
    // Avoid double-opening when Android Chrome fires contextmenu alongside our long-press timer.
    if (isTouchingRef.current) {
      clearActiveTextSelection();
      if (didOpenContextMenuRef.current) return;
      didOpenContextMenuRef.current = true;
      suppressClickRef.current = true;
      clearLongPress();
      navigator.vibrate?.(12);
    }
    onOpenContextMenu(message, { x: event.clientX, y: event.clientY });
  };

  const handleTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    isTouchingRef.current = true;
    didOpenContextMenuRef.current = false;
    if (selectionMode) return;
    const touch = event.touches[0];
    if (!touch) return;
    clearLongPress();
    touchStartPosRef.current = { x: touch.clientX, y: touch.clientY };
    const anchor = { x: touch.clientX, y: touch.clientY };
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      if (didOpenContextMenuRef.current) return;
      didOpenContextMenuRef.current = true;
      suppressClickRef.current = true;
      clearActiveTextSelection();
      navigator.vibrate?.(12);
      onOpenContextMenu(message, anchor);
    }, LONG_PRESS_MS);
  };

  const handleTouchEndOrCancel = () => {
    isTouchingRef.current = false;
    clearLongPress();
    if (didOpenContextMenuRef.current) {
      clearActiveTextSelection();
    }
    didOpenContextMenuRef.current = false;
  };

  const handleClickCapture = (event: MouseEvent<HTMLDivElement>) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      event.preventDefault();
      event.stopPropagation();
    }
  };

  const handleTouchMove = (event: TouchEvent<HTMLDivElement>) => {
    if (!touchStartPosRef.current) return;
    const touch = event.touches[0];
    if (!touch) return;
    const dx = Math.abs(touch.clientX - touchStartPosRef.current.x);
    const dy = Math.abs(touch.clientY - touchStartPosRef.current.y);
    if (dx > 10 || dy > 10) clearLongPress();
  };

  const replySenderLabel =
    message.replyTo && myUserId && String(message.replyTo.senderId) === String(myUserId)
      ? "You"
      : message.replyTo?.senderName || "User";

  const activeGroup = groupedReactions.find((g) => g.emoji === openReactionEmoji);

  return (
    <div
      data-message-id={message.id}
      onClick={selectionMode ? () => onToggleSelect(message.id) : undefined}
      className={[
        "group relative flex w-full items-center gap-2 rounded-xl px-1.5 py-0.5 transition-colors",
        selectionMode ? "cursor-pointer hover:bg-white/5" : "",
        isSelected ? "bg-accent/14" : "",
        isHighlighted ? "animate-[message-highlight_1.8s_ease-out]" : "",
      ].join(" ")}
    >
      {selectionMode ? (
        <span
          role="checkbox"
          aria-checked={isSelected}
          aria-label="Select message"
          className={[
            "flex size-5 shrink-0 items-center justify-center rounded-md border transition-colors",
            isSelected
              ? "border-accent bg-accent text-accent-foreground"
              : "border-zinc-500 bg-transparent",
          ].join(" ")}
        >
          {isSelected ? <CheckIcon className="size-3.5" strokeWidth={3} /> : null}
        </span>
      ) : null}

      <div
        className={`flex min-w-0 flex-1 flex-col ${isOwnMessage ? "items-end" : "items-start"}`}
      >
        <div
          onContextMenu={handleContextMenu}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEndOrCancel}
          onTouchCancel={handleTouchEndOrCancel}
          onClickCapture={handleClickCapture}
          className={[
            "msg-bubble-touch relative max-w-[min(90%,28rem)] rounded-2xl px-3 py-2 text-[15px] leading-snug sm:max-w-[min(75%,28rem)] sm:px-3.5",
            isOwnMessage
              ? "rounded-br-md bg-accent text-accent-foreground"
              : "msg-bubble-incoming rounded-bl-md bg-surface",
            message.isDeletedForEveryone ? "opacity-80" : "",
          ].join(" ")}
        >
          {/* Forwarded indicator */}
          {message.isForwarded && !message.isDeletedForEveryone ? (
            <p className="mb-1 flex items-center gap-1 text-[11px] italic opacity-75">
              <CornerUpRightIcon className="size-3 shrink-0" aria-hidden />
              Forwarded
            </p>
          ) : null}

          {/* Quoted reply preview */}
          {message.replyTo && !message.isDeletedForEveryone ? (
            <button
              type="button"
              onClick={(event) => {
                if (selectionMode) return;
                event.stopPropagation();
                onJumpToMessage(message.replyTo!.messageId);
              }}
              className={[
                "mb-1.5 flex w-full flex-col rounded-lg border-l-[3px] px-2.5 py-1.5 text-left transition-colors",
                isOwnMessage
                  ? "border-white/70 bg-black/18 hover:bg-black/26"
                  : "border-accent bg-black/20 hover:bg-black/30",
              ].join(" ")}
            >
              <span
                className={`truncate text-[11.5px] font-semibold ${
                  isOwnMessage ? "text-white" : "text-accent"
                }`}
              >
                {replySenderLabel}
              </span>
              <span className="flex items-center gap-1 truncate text-[12px] opacity-80">
                {message.replyTo.messageType === "image" ? (
                  <ImageIcon className="size-3 shrink-0" aria-hidden />
                ) : message.replyTo.messageType === "video" ? (
                  <FilmIcon className="size-3 shrink-0" aria-hidden />
                ) : null}
                <span className="truncate">{message.replyTo.content}</span>
              </span>
            </button>
          ) : null}

          {/* Message body or deleted placeholder */}
          {message.isDeletedForEveryone ? (
            <p className="flex items-center gap-1.5 text-[13.5px] italic opacity-80">
              <BanIcon className="size-3.5 shrink-0" aria-hidden />
              {DELETED_MESSAGE_PLACEHOLDER}
            </p>
          ) : (
            <>
              {message.imageUrl ? (
                <img
                  src={withTransform(message.imageUrl, IMAGE_TRANSFORM)}
                  alt=""
                  draggable={false}
                  className="mb-1.5 max-h-40 max-w-full rounded-lg object-cover sm:max-h-52 sm:rounded-xl"
                />
              ) : null}
              {message.videoUrl ? <MessageVideo src={message.videoUrl} /> : null}
              {message.text ? (
                <p className="whitespace-pre-wrap wrap-break-word">{message.text}</p>
              ) : null}
            </>
          )}

          {/* Timestamp + star + delivery/read ticks */}
          <div
            className={`mt-1 flex items-center justify-end gap-1 text-[11px] tabular-nums ${
              isOwnMessage ? "text-accent-foreground/75" : "text-muted"
            }`}
          >
            {message.isStarred && !message.isDeletedForEveryone ? (
              <StarIcon
                className="size-2.5 shrink-0 fill-current opacity-85"
                aria-label="Starred"
              />
            ) : null}
            <span>{message.time}</span>
            {isOwnMessage && !message.isDeletedForEveryone ? (
              <MessageStatusTicks status={message.status} />
            ) : null}
          </div>
        </div>

        {/* Reactions bar below bubble */}
        {groupedReactions.length > 0 && !message.isDeletedForEveryone ? (
          <div className="relative z-10 -mt-1.5 flex flex-wrap items-center gap-1 px-1">
            {groupedReactions.map((group) => (
              <button
                key={group.emoji}
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  setOpenReactionEmoji((prev) =>
                    prev === group.emoji ? null : group.emoji,
                  );
                }}
                className={[
                  "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[12px] shadow-sm backdrop-blur-md transition-colors",
                  group.includesMe
                    ? "border-accent/50 bg-[#1e2633] text-white"
                    : "border-white/12 bg-[#232326]/95 text-zinc-200 hover:bg-[#2d2d31]",
                ].join(" ")}
                aria-label={`${group.emoji} ${group.count} reaction${group.count > 1 ? "s" : ""}`}
              >
                <span>{group.emoji}</span>
                {group.count > 1 ? (
                  <span className="text-[11px] font-medium tabular-nums">{group.count}</span>
                ) : null}
              </button>
            ))}

            {activeGroup ? (
              <div
                ref={reactionPopoverRef}
                onClick={(e) => e.stopPropagation()}
                className={[
                  "glass-modal absolute top-full z-40 mt-1.5 w-52 rounded-xl border border-white/12 bg-[#232326] p-2.5 text-xs shadow-2xl shadow-black/50",
                  isOwnMessage ? "right-0" : "left-0",
                ].join(" ")}
              >
                <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-1.5">
                  <span className="text-sm">{activeGroup.emoji}</span>
                  <span className="text-[11px] text-zinc-400">
                    {activeGroup.count} {activeGroup.count === 1 ? "reaction" : "reactions"}
                  </span>
                </div>
                <div className="space-y-1.5">
                  {activeGroup.users.map((u) => {
                    const isMe = Boolean(myUserId) && String(u.userId) === String(myUserId);
                    return (
                      <div
                        key={`${u.userId}-${u.emoji}`}
                        className="flex items-center justify-between gap-2 text-zinc-200"
                      >
                        <span className="truncate">{isMe ? "You" : u.userName || "User"}</span>
                        {isMe ? (
                          <button
                            type="button"
                            onClick={() => {
                              onReact(message.id, activeGroup.emoji);
                              setOpenReactionEmoji(null);
                            }}
                            className="shrink-0 text-[11px] text-red-400 hover:underline"
                          >
                            Remove
                          </button>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
