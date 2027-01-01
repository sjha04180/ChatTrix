import {
  CheckSquareIcon,
  CopyIcon,
  ForwardIcon,
  InfoIcon,
  PinIcon,
  PlusIcon,
  ReplyIcon,
  SmilePlusIcon,
  StarIcon,
  Trash2Icon,
} from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { UIMessage } from "../../hooks/useSelectedConversation";
import { EmojiPickerPopover } from "./EmojiPickerPopover";

const QUICK_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"] as const;

export interface MessageContextMenuProps {
  message: UIMessage;
  anchor: { x: number; y: number };
  myUserId?: string;
  onClose: () => void;
  onMessageInfo: (message: UIMessage) => void;
  onReply: (message: UIMessage) => void;
  onCopy: (message: UIMessage) => void;
  onReact: (message: UIMessage, emoji: string) => void;
  onForward: (message: UIMessage) => void;
  onStar: (message: UIMessage) => void;
  onPin?: (message: UIMessage) => void;
  onSelect: (message: UIMessage) => void;
  onDelete: (message: UIMessage) => void;
}

export function MessageContextMenu({
  message,
  anchor,
  myUserId,
  onClose,
  onMessageInfo,
  onReply,
  onCopy,
  onReact,
  onForward,
  onStar,
  onPin,
  onSelect,
  onDelete,
}: MessageContextMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const backdropPointerDownRef = useRef(false);
  const [position, setPosition] = useState<{ left: number; top: number }>({
    left: anchor.x,
    top: anchor.y,
  });
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);

  const myReaction = message.reactions.find((r) => String(r.userId) === String(myUserId))?.emoji;
  const isDeleted = message.isDeletedForEveryone;
  const canCopy = !isDeleted && Boolean(message.text?.trim() || message.imageUrl || message.videoUrl);
  const copyLabel =
    !message.text?.trim() && (message.imageUrl || message.videoUrl) ? "Copy link" : "Copy";

  // Keep menu fully inside viewport bounds (both initial open and when emoji picker opens).
  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el) return;

    const padding = 12;
    const rect = el.getBoundingClientRect();
    const maxLeft = Math.max(padding, window.innerWidth - rect.width - padding);
    const maxTop = Math.max(padding, window.innerHeight - rect.height - padding);

    setPosition({
      left: Math.min(Math.max(anchor.x, padding), maxLeft),
      top: Math.min(Math.max(anchor.y, padding), maxTop),
    });
  }, [anchor.x, anchor.y, showEmojiPicker]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  return (
    <>
      <div
        aria-hidden
        className="fixed inset-0 z-40 touch-none bg-black/20 backdrop-blur-[1px] [-webkit-tap-highlight-color:transparent] [@media(hover:none)]:cursor-pointer sm:bg-transparent sm:backdrop-blur-none"
        onPointerDown={(e) => {
          // Only a fresh press that starts on the backdrop after mount can dismiss the menu.
          if (e.target === e.currentTarget) {
            backdropPointerDownRef.current = true;
          }
        }}
        onPointerCancel={() => {
          backdropPointerDownRef.current = false;
        }}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (backdropPointerDownRef.current) {
            backdropPointerDownRef.current = false;
            onClose();
          }
        }}
        onContextMenu={(e) => {
          // Swallow the delayed native contextmenu event Android Chrome fires right after long-press.
          e.preventDefault();
          e.stopPropagation();
        }}
      />
      <div
        ref={menuRef}
        role="menu"
        aria-label="Message actions"
        style={{ left: position.left, top: position.top }}
        className="fixed z-50 flex max-w-[calc(100vw-24px)] select-none flex-col gap-1.5 animate-[menu-pop_140ms_ease-out] motion-reduce:animate-none"
        onContextMenu={(e) => e.preventDefault()}
      >
      {/* Quick-reaction bar */}
      {!isDeleted ? (
        <div className="glass-modal flex items-center gap-0.5 rounded-full border border-white/12 bg-[#232326]/95 px-2 py-1.5 shadow-2xl shadow-black/50 backdrop-blur-xl">
          {QUICK_REACTIONS.map((emoji) => {
            const isActive = myReaction === emoji;
            return (
              <button
                key={emoji}
                type="button"
                aria-label={`React with ${emoji}`}
                aria-pressed={isActive}
                onClick={() => {
                  onReact(message, emoji);
                  onClose();
                }}
                className={[
                  "flex size-8 items-center justify-center rounded-full text-xl transition-transform duration-150 hover:scale-125 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-accent",
                  isActive ? "bg-accent/25 ring-1 ring-accent" : "",
                ].join(" ")}
              >
                {emoji}
              </button>
            );
          })}
          <button
            type="button"
            aria-label="More emojis"
            aria-expanded={showEmojiPicker}
            onClick={() => setShowEmojiPicker((prev) => !prev)}
            className="flex size-8 items-center justify-center rounded-full text-zinc-300 transition-colors hover:bg-white/12 hover:text-white focus-visible:outline-2 focus-visible:outline-accent"
          >
            <PlusIcon className="size-4.5" strokeWidth={2.25} aria-hidden />
          </button>
        </div>
      ) : null}

      {showEmojiPicker && !isDeleted ? (
        <EmojiPickerPopover
          activeEmoji={myReaction}
          onClose={() => setShowEmojiPicker(false)}
          onSelect={(emoji) => {
            onReact(message, emoji);
            onClose();
          }}
        />
      ) : (
        <div className="glass-modal w-52 overflow-hidden rounded-2xl border border-white/12 bg-[#232326]/95 p-1.5 text-zinc-100 shadow-2xl shadow-black/50 backdrop-blur-xl">
          <MenuItem
            icon={<InfoIcon className="size-4" aria-hidden />}
            label="Message info"
            onClick={() => {
              onMessageInfo(message);
              onClose();
            }}
          />

          {!isDeleted ? (
            <MenuItem
              icon={<ReplyIcon className="size-4" aria-hidden />}
              label="Reply"
              onClick={() => {
                onReply(message);
                onClose();
              }}
            />
          ) : null}

          {canCopy ? (
            <MenuItem
              icon={<CopyIcon className="size-4" aria-hidden />}
              label={copyLabel}
              onClick={() => {
                onCopy(message);
                onClose();
              }}
            />
          ) : null}

          {!isDeleted ? (
            <MenuItem
              icon={<SmilePlusIcon className="size-4" aria-hidden />}
              label="React"
              onClick={() => setShowEmojiPicker(true)}
            />
          ) : null}

          {!isDeleted ? (
            <MenuItem
              icon={<ForwardIcon className="size-4" aria-hidden />}
              label="Forward"
              onClick={() => {
                onForward(message);
                onClose();
              }}
            />
          ) : null}

          {!isDeleted ? (
            <MenuItem
              icon={
                <StarIcon
                  className={`size-4 ${message.isStarred ? "fill-amber-400 text-amber-400" : ""}`}
                  aria-hidden
                />
              }
              label={message.isStarred ? "Unstar" : "Star"}
              onClick={() => {
                onStar(message);
                onClose();
              }}
            />
          ) : null}

          {!isDeleted && onPin ? (
            <MenuItem
              icon={
                <PinIcon
                  className={`size-4 ${message.isPinned ? "fill-emerald-400 text-emerald-400" : ""}`}
                  aria-hidden
                />
              }
              label={message.isPinned ? "Unpin" : "Pin"}
              onClick={() => {
                onPin(message);
                onClose();
              }}
            />
          ) : null}

          <MenuItem
            icon={<CheckSquareIcon className="size-4" aria-hidden />}
            label="Select"
            onClick={() => {
              onSelect(message);
              onClose();
            }}
          />

          <div className="my-1 border-t border-white/10" />

          <MenuItem
            icon={<Trash2Icon className="size-4" aria-hidden />}
            label="Delete"
            danger
            onClick={() => {
              onDelete(message);
              onClose();
            }}
          />
        </div>
      )}
      </div>
    </>
  );
}

interface MenuItemProps {
  icon: React.ReactNode;
  label: string;
  danger?: boolean;
  onClick: () => void;
}

function MenuItem({ icon, label, danger = false, onClick }: MenuItemProps) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={[
        "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[13.5px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-accent",
        danger
          ? "text-red-400 hover:bg-red-500/15 hover:text-red-300"
          : "text-zinc-100 hover:bg-accent/18 hover:text-white",
      ].join(" ")}
    >
      <span className={danger ? "text-red-400" : "text-zinc-400"}>{icon}</span>
      <span>{label}</span>
    </button>
  );
}
