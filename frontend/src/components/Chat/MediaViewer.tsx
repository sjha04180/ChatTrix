import { Avatar } from "@heroui/react";
import {
  AlertCircleIcon,
  ArrowLeftIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  DownloadIcon,
  FilmIcon,
  ForwardIcon,
  InfoIcon,
  LoaderIcon,
  MessageSquareTextIcon,
  MoreVerticalIcon,
  PinIcon,
  PlayIcon,
  ReplyIcon,
  SendHorizontalIcon,
  SmilePlusIcon,
  StarIcon,
  Trash2Icon,
  XIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type TouchEvent as ReactTouchEvent,
  type WheelEvent as ReactWheelEvent,
} from "react";
import { createPortal } from "react-dom";
import toast from "react-hot-toast";
import { getInitials } from "../../hooks/useSelectedConversation";
import { withTransform } from "../../lib/imagekit";
import {
  buildVideoPosterUrl,
  downloadMediaFile,
  getMediaDownloadFilename,
} from "../../lib/media";
import { formatReceiptTime } from "../../lib/util";
import { useAuthStore } from "../../store/useAuthStore";
import { useChatStore, type ChatMessage } from "../../store/useChatStore";
import { EmojiPickerPopover } from "./EmojiPickerPopover";
import { MediaViewerVideo } from "./MediaViewerVideo";

const QUICK_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"] as const;
const MIN_ZOOM = 1;
const MAX_ZOOM = 4;

interface Point {
  x: number;
  y: number;
}

function getTouchDistance(a: React.Touch, b: React.Touch): number {
  const dx = a.clientX - b.clientX;
  const dy = a.clientY - b.clientY;
  return Math.hypot(dx, dy);
}

export interface MediaViewerProps {
  initialMessageId: string;
  onClose: () => void;
  onJumpToMessage?: (messageId: string) => void;
}

export function MediaViewer({
  initialMessageId,
  onClose,
  onJumpToMessage,
}: MediaViewerProps) {
  const authUser = useAuthStore((state) => state.authUser);
  const messages = useChatStore((state) => state.messages);
  const selectedUser = useChatStore((state) => state.selectedUser);
  const activeConversationId = useChatStore((state) => state.activeConversationId);

  const reactToMessage = useChatStore((state) => state.reactToMessage);
  const toggleStarMessage = useChatStore((state) => state.toggleStarMessage);
  const togglePinMessage = useChatStore((state) => state.togglePinMessage);
  const setReplyingTo = useChatStore((state) => state.setReplyingTo);
  const openMessageInfo = useChatStore((state) => state.openMessageInfo);
  const openForwardModal = useChatStore((state) => state.openForwardModal);
  const openDeleteModal = useChatStore((state) => state.openDeleteModal);
  const replyToSpecificMessage = useChatStore((state) => state.replyToSpecificMessage);

  const mediaMessages = useMemo<ChatMessage[]>(
    () =>
      messages.filter(
        (m) => !m.isDeletedForEveryone && Boolean(m.image || m.video),
      ),
    [messages],
  );

  const [currentId, setCurrentId] = useState(initialMessageId);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<Point>({ x: 0, y: 0 });
  const [isDraggingPan, setIsDraggingPan] = useState(false);
  const [swipeOffsetX, setSwipeOffsetX] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);
  const [imageLoadedMap, setImageLoadedMap] = useState<Record<string, boolean>>({});
  const [imageErrorMap, setImageErrorMap] = useState<Record<string, boolean>>({});
  const [showReactionPopover, setShowReactionPopover] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [replyDraft, setReplyDraft] = useState("");
  const [isSendingReply, setIsSendingReply] = useState(false);

  const panStartRef = useRef<{ pointer: Point; pan: Point } | null>(null);
  const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const pinchStartRef = useRef<{ distance: number; zoom: number } | null>(null);
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);
  const activeThumbRef = useRef<HTMLButtonElement | null>(null);
  const replyInputRef = useRef<HTMLInputElement | null>(null);

  const currentIndex = useMemo(() => {
    const idx = mediaMessages.findIndex((m) => m._id === currentId);
    return idx === -1 ? 0 : idx;
  }, [currentId, mediaMessages]);

  const currentMessage = mediaMessages[currentIndex] ?? null;
  const prevMessage = currentIndex > 0 ? mediaMessages[currentIndex - 1] : null;
  const nextMessage =
    currentIndex < mediaMessages.length - 1 ? mediaMessages[currentIndex + 1] : null;

  // Reset zoom/pan cleanly when changing active media item.
  const navigateToIndex = useCallback(
    (nextIndex: number) => {
      const clamped = Math.max(0, Math.min(mediaMessages.length - 1, nextIndex));
      const target = mediaMessages[clamped];
      if (!target) return;
      setCurrentId(target._id);
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setSwipeOffsetX(0);
      setShowReactionPopover(false);
      setShowEmojiPicker(false);
      setShowMoreMenu(false);
    },
    [mediaMessages],
  );

  // Close if all media in the conversation was deleted.
  useEffect(() => {
    if (mediaMessages.length === 0) {
      onClose();
    }
  }, [mediaMessages.length, onClose]);

  // Keep active thumbnail visible in bottom strip.
  useEffect(() => {
    activeThumbRef.current?.scrollIntoView({
      behavior: "smooth",
      inline: "center",
      block: "nearest",
    });
  }, [currentId]);

  // Lock body scroll while viewer is open.
  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, []);

  // Keyboard navigation & shortcuts.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const targetTag = (event.target as HTMLElement | null)?.tagName;
      const isTyping = targetTag === "INPUT" || targetTag === "TEXTAREA";

      if (event.key === "Escape") {
        if (showEmojiPicker) setShowEmojiPicker(false);
        else if (showReactionPopover) setShowReactionPopover(false);
        else if (showMoreMenu) setShowMoreMenu(false);
        else onClose();
        return;
      }

      if (isTyping) return;

      if (event.key === "ArrowLeft") {
        navigateToIndex(currentIndex - 1);
      } else if (event.key === "ArrowRight") {
        navigateToIndex(currentIndex + 1);
      } else if (event.key === "+" || event.key === "=") {
        setZoom((z) => Math.min(MAX_ZOOM, Number((z + 0.5).toFixed(2))));
      } else if (event.key === "-") {
        setZoom((z) => {
          const next = Math.max(MIN_ZOOM, Number((z - 0.5).toFixed(2)));
          if (next === 1) setPan({ x: 0, y: 0 });
          return next;
        });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentIndex, navigateToIndex, onClose, showEmojiPicker, showMoreMenu, showReactionPopover]);

  if (!currentMessage) return null;

  const isVideo = Boolean(currentMessage.video);
  const mediaUrl = currentMessage.video || currentMessage.image || "";
  const isMe = String(currentMessage.senderId) === String(authUser?._id);
  const senderName = isMe ? "You" : selectedUser?.fullName || "User";
  const senderAvatar = isMe ? authUser?.profilePic || "" : selectedUser?.profilePic || "";
  const myReaction = currentMessage.reactions?.find(
    (r) => String(r.userId) === String(authUser?._id),
  )?.emoji;

  const handleZoomIn = () => {
    setZoom((z) => Math.min(MAX_ZOOM, Number((z + 0.5).toFixed(2))));
  };

  const handleZoomOut = () => {
    setZoom((z) => {
      const next = Math.max(MIN_ZOOM, Number((z - 0.5).toFixed(2)));
      if (next === 1) setPan({ x: 0, y: 0 });
      return next;
    });
  };

  const handleResetZoom = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handleWheel = (event: ReactWheelEvent<HTMLDivElement>) => {
    if (isVideo) return;
    if (event.ctrlKey || Math.abs(event.deltaY) > 0) {
      const delta = event.deltaY < 0 ? 0.25 : -0.25;
      setZoom((z) => {
        const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number((z + delta).toFixed(2))));
        if (next === 1) setPan({ x: 0, y: 0 });
        return next;
      });
    }
  };

  const handleMouseDownPan = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (zoom <= 1 || isVideo) return;
    event.preventDefault();
    setIsDraggingPan(true);
    panStartRef.current = {
      pointer: { x: event.clientX, y: event.clientY },
      pan: { ...pan },
    };
  };

  const handleMouseMovePan = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (!isDraggingPan || !panStartRef.current) return;
    const dx = event.clientX - panStartRef.current.pointer.x;
    const dy = event.clientY - panStartRef.current.pointer.y;
    setPan({
      x: panStartRef.current.pan.x + dx,
      y: panStartRef.current.pan.y + dy,
    });
  };

  const handleMouseUpPan = () => {
    setIsDraggingPan(false);
    panStartRef.current = null;
  };

  // Mobile gestures: pinch-to-zoom, double-tap zoom, pan when zoomed, swipe left/right between media.
  const handleTouchStart = (event: ReactTouchEvent<HTMLDivElement>) => {
    if (isVideo && event.touches.length === 1) {
      touchStartRef.current = {
        x: event.touches[0].clientX,
        y: event.touches[0].clientY,
        time: Date.now(),
      };
      return;
    }

    if (event.touches.length === 2 && !isVideo) {
      const dist = getTouchDistance(event.touches[0], event.touches[1]);
      pinchStartRef.current = { distance: dist, zoom };
      touchStartRef.current = null;
      setIsSwiping(false);
      return;
    }

    if (event.touches.length === 1) {
      const touch = event.touches[0];
      const now = Date.now();

      // Double-tap to toggle zoom on mobile images.
      if (!isVideo && lastTapRef.current && now - lastTapRef.current.time < 280) {
        const dist = Math.hypot(
          touch.clientX - lastTapRef.current.x,
          touch.clientY - lastTapRef.current.y,
        );
        if (dist < 30) {
          if (zoom > 1) {
            setZoom(1);
            setPan({ x: 0, y: 0 });
          } else {
            setZoom(2.5);
          }
          lastTapRef.current = null;
          touchStartRef.current = null;
          return;
        }
      }
      lastTapRef.current = { time: now, x: touch.clientX, y: touch.clientY };

      touchStartRef.current = { x: touch.clientX, y: touch.clientY, time: now };
      if (zoom > 1) {
        panStartRef.current = {
          pointer: { x: touch.clientX, y: touch.clientY },
          pan: { ...pan },
        };
      }
    }
  };

  const handleTouchMove = (event: ReactTouchEvent<HTMLDivElement>) => {
    if (event.touches.length === 2 && pinchStartRef.current && !isVideo) {
      const dist = getTouchDistance(event.touches[0], event.touches[1]);
      const scale = dist / Math.max(1, pinchStartRef.current.distance);
      const nextZoom = Math.max(
        MIN_ZOOM,
        Math.min(MAX_ZOOM, Number((pinchStartRef.current.zoom * scale).toFixed(2))),
      );
      setZoom(nextZoom);
      if (nextZoom === 1) setPan({ x: 0, y: 0 });
      return;
    }

    if (event.touches.length === 1 && touchStartRef.current) {
      const touch = event.touches[0];
      const dx = touch.clientX - touchStartRef.current.x;
      const dy = touch.clientY - touchStartRef.current.y;

      if (zoom > 1 && panStartRef.current && !isVideo) {
        setPan({
          x: panStartRef.current.pan.x + dx,
          y: panStartRef.current.pan.y + dy,
        });
        return;
      }

      if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 8 && mediaMessages.length > 1) {
        setIsSwiping(true);
        // Gentle edge resistance when there is no adjacent media item.
        const atEdge =
          (dx > 0 && !prevMessage) || (dx < 0 && !nextMessage);
        setSwipeOffsetX(atEdge ? dx * 0.25 : dx);
      }
    }
  };

  const handleTouchEnd = () => {
    pinchStartRef.current = null;
    panStartRef.current = null;

    if (isSwiping) {
      const threshold = Math.min(90, window.innerWidth * 0.22);
      if (swipeOffsetX < -threshold && nextMessage) {
        navigateToIndex(currentIndex + 1);
      } else if (swipeOffsetX > threshold && prevMessage) {
        navigateToIndex(currentIndex - 1);
      } else {
        setSwipeOffsetX(0);
      }
      setIsSwiping(false);
    }

    touchStartRef.current = null;
  };

  const handleDownload = async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    const filename = getMediaDownloadFilename(
      mediaUrl,
      isVideo ? "video" : "image",
      currentMessage.mediaMetadata?.fileName,
    );
    const ok = await downloadMediaFile(mediaUrl, filename);
    setIsDownloading(false);
    if (ok) toast.success("Download started");
    else toast.error("Could not download media");
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(mediaUrl);
      toast.success("Media link copied");
    } catch {
      toast.error("Clipboard permission denied");
    }
    setShowMoreMenu(false);
  };

  const handleReplyAndCloseDesktop = () => {
    setReplyingTo(currentMessage);
    onClose();
  };

  const handleSendMobileReply = async () => {
    if (!activeConversationId || !replyDraft.trim() || isSendingReply) return;
    setIsSendingReply(true);
    const ok = await replyToSpecificMessage(
      activeConversationId,
      currentMessage._id,
      replyDraft,
    );
    setIsSendingReply(false);
    if (ok) {
      setReplyDraft("");
      replyInputRef.current?.blur();
    }
  };

  const handleJumpToChat = () => {
    setShowMoreMenu(false);
    onClose();
    window.setTimeout(() => {
      onJumpToMessage?.(currentMessage._id);
    }, 60);
  };

  const viewerContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Media viewer"
      className="fixed inset-0 z-70 flex h-dvh w-screen flex-col overflow-hidden bg-black text-zinc-100 select-none sm:bg-[#0d1114]/98"
      onClick={() => {
        setShowMoreMenu(false);
        setShowReactionPopover(false);
        setShowEmojiPicker(false);
      }}
    >
      {/* DESKTOP TOP TOOLBAR */}
      <header
        className="relative z-50 hidden shrink-0 items-center justify-between gap-3 border-b border-white/8 bg-[#14191d]/95 px-4 py-2.5 backdrop-blur-md sm:flex"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex min-w-0 items-center gap-3">
          <Avatar className="size-9 shrink-0">
            <Avatar.Image alt={senderName} src={senderAvatar} />
            <Avatar.Fallback className="text-xs font-medium">
              {getInitials(senderName)}
            </Avatar.Fallback>
          </Avatar>
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 truncate text-sm font-semibold text-white">
              <span className="truncate">{senderName}</span>
              {currentMessage.isPinned ? (
                <PinIcon className="size-3.5 shrink-0 fill-emerald-400 text-emerald-400" />
              ) : null}
              {currentMessage.isStarred ? (
                <StarIcon className="size-3.5 shrink-0 fill-amber-400 text-amber-400" />
              ) : null}
            </p>
            <p className="truncate text-[11.5px] text-zinc-400">
              {formatReceiptTime(currentMessage.createdAt)}
            </p>
          </div>
        </div>

        <div className="relative flex shrink-0 items-center gap-0.5">
          {!isVideo ? (
            <>
              <ToolbarButton
                label="Zoom out"
                disabled={zoom <= MIN_ZOOM}
                onClick={handleZoomOut}
              >
                <ZoomOutIcon className="size-4.5" />
              </ToolbarButton>
              {zoom > 1 ? (
                <button
                  type="button"
                  onClick={handleResetZoom}
                  title="Reset zoom"
                  className="rounded-md px-1.5 py-1 text-[11px] font-semibold tabular-nums text-emerald-400 hover:bg-white/10"
                >
                  {Math.round(zoom * 100)}%
                </button>
              ) : null}
              <ToolbarButton
                label="Zoom in"
                disabled={zoom >= MAX_ZOOM}
                onClick={handleZoomIn}
              >
                <ZoomInIcon className="size-4.5" />
              </ToolbarButton>
              <span className="mx-1 h-4 w-px bg-white/12" aria-hidden />
            </>
          ) : null}

          <ToolbarButton
            label="Message info"
            onClick={() => openMessageInfo(currentMessage)}
          >
            <InfoIcon className="size-4.5" />
          </ToolbarButton>

          <ToolbarButton label="Reply" onClick={handleReplyAndCloseDesktop}>
            <ReplyIcon className="size-4.5" />
          </ToolbarButton>

          <ToolbarButton
            label={currentMessage.isStarred ? "Unstar" : "Star"}
            active={Boolean(currentMessage.isStarred)}
            onClick={() => void toggleStarMessage(currentMessage._id)}
          >
            <StarIcon
              className={`size-4.5 ${currentMessage.isStarred ? "fill-amber-400 text-amber-400" : ""}`}
            />
          </ToolbarButton>

          <ToolbarButton
            label={currentMessage.isPinned ? "Unpin" : "Pin"}
            active={Boolean(currentMessage.isPinned)}
            onClick={() => void togglePinMessage(currentMessage._id)}
          >
            <PinIcon
              className={`size-4.5 ${currentMessage.isPinned ? "fill-emerald-400 text-emerald-400" : ""}`}
            />
          </ToolbarButton>

          <div className="relative">
            <ToolbarButton
              label="React"
              active={showReactionPopover || showEmojiPicker}
              onClick={() => {
                setShowMoreMenu(false);
                setShowEmojiPicker(false);
                setShowReactionPopover((prev) => !prev);
              }}
            >
              <SmilePlusIcon className="size-4.5" />
            </ToolbarButton>

            {showReactionPopover ? (
              <div className="absolute right-0 top-[calc(100%+8px)] z-40 flex items-center gap-0.5 rounded-full border border-white/12 bg-[#232326]/95 px-2 py-1.5 shadow-2xl backdrop-blur-xl">
                {QUICK_REACTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => {
                      void reactToMessage(currentMessage._id, emoji);
                      setShowReactionPopover(false);
                    }}
                    className={[
                      "flex size-8 items-center justify-center rounded-full text-xl transition-transform hover:scale-125 hover:bg-white/10",
                      myReaction === emoji ? "bg-emerald-500/25 ring-1 ring-emerald-500" : "",
                    ].join(" ")}
                  >
                    {emoji}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setShowReactionPopover(false);
                    setShowEmojiPicker(true);
                  }}
                  aria-label="More emojis"
                  className="flex size-8 items-center justify-center rounded-full text-zinc-300 hover:bg-white/10 hover:text-white"
                >
                  <SmilePlusIcon className="size-4" />
                </button>
              </div>
            ) : null}

            {showEmojiPicker ? (
              <div className="absolute right-0 top-[calc(100%+8px)] z-40">
                <EmojiPickerPopover
                  activeEmoji={myReaction}
                  onClose={() => setShowEmojiPicker(false)}
                  onSelect={(emoji) => {
                    void reactToMessage(currentMessage._id, emoji);
                    setShowEmojiPicker(false);
                  }}
                />
              </div>
            ) : null}
          </div>

          <ToolbarButton
            label="Forward"
            onClick={() => openForwardModal([currentMessage])}
          >
            <ForwardIcon className="size-4.5" />
          </ToolbarButton>

          <ToolbarButton
            label="Download"
            disabled={isDownloading}
            onClick={() => void handleDownload()}
          >
            {isDownloading ? (
              <LoaderIcon className="size-4.5 animate-spin" />
            ) : (
              <DownloadIcon className="size-4.5" />
            )}
          </ToolbarButton>

          <div className="relative">
            <ToolbarButton
              label="More options"
              onClick={() => {
                setShowReactionPopover(false);
                setShowEmojiPicker(false);
                setShowMoreMenu((prev) => !prev);
              }}
            >
              <MoreVerticalIcon className="size-4.5" />
            </ToolbarButton>

            {showMoreMenu ? (
              <div className="absolute right-0 top-[calc(100%+8px)] z-40 w-48 overflow-hidden rounded-xl border border-white/12 bg-[#232326]/95 p-1 shadow-2xl backdrop-blur-xl">
                <MoreMenuItem
                  icon={<MessageSquareTextIcon className="size-4" />}
                  label="Show in chat"
                  onClick={handleJumpToChat}
                />
                <MoreMenuItem
                  icon={<CopyIcon className="size-4" />}
                  label="Copy link"
                  onClick={() => void handleCopyLink()}
                />
                <div className="my-1 border-t border-white/10" />
                <MoreMenuItem
                  icon={<Trash2Icon className="size-4" />}
                  label="Delete"
                  danger
                  onClick={() => {
                    setShowMoreMenu(false);
                    openDeleteModal([currentMessage]);
                  }}
                />
              </div>
            ) : null}
          </div>

          <span className="mx-1 h-4 w-px bg-white/12" aria-hidden />

          <ToolbarButton label="Close viewer" onClick={onClose}>
            <XIcon className="size-5" />
          </ToolbarButton>
        </div>
      </header>

      {/* MOBILE TOP BAR */}
      <header
        className="relative z-50 flex shrink-0 items-center justify-between gap-2 bg-black/80 px-2 pb-2 pt-[max(0.6rem,env(safe-area-inset-top))] backdrop-blur-sm sm:hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to chat"
            className="flex size-10 shrink-0 items-center justify-center rounded-full text-white hover:bg-white/10"
          >
            <ArrowLeftIcon className="size-5.5" />
          </button>
          <div className="min-w-0">
            <p className="flex items-center gap-1 truncate text-[15px] font-semibold leading-tight text-white">
              <span className="truncate">{senderName}</span>
              {currentMessage.isPinned ? (
                <PinIcon className="size-3 shrink-0 fill-emerald-400 text-emerald-400" />
              ) : null}
              {currentMessage.isStarred ? (
                <StarIcon className="size-3 shrink-0 fill-amber-400 text-amber-400" />
              ) : null}
            </p>
            <p className="truncate text-[11px] text-zinc-400">
              {formatReceiptTime(currentMessage.createdAt)}
            </p>
          </div>
        </div>

        <div className="relative flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            disabled={isDownloading}
            onClick={() => void handleDownload()}
            aria-label="Download"
            className="flex size-9 items-center justify-center rounded-full text-zinc-200 hover:bg-white/10"
          >
            {isDownloading ? (
              <LoaderIcon className="size-4.5 animate-spin" />
            ) : (
              <DownloadIcon className="size-5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => openForwardModal([currentMessage])}
            aria-label="Forward"
            className="flex size-9 items-center justify-center rounded-full text-zinc-200 hover:bg-white/10"
          >
            <ForwardIcon className="size-5" />
          </button>

          <button
            type="button"
            onClick={() => {
              setShowEmojiPicker(false);
              setShowMoreMenu((prev) => !prev);
            }}
            aria-label="More options"
            className="flex size-9 items-center justify-center rounded-full text-zinc-200 hover:bg-white/10"
          >
            <MoreVerticalIcon className="size-5" />
          </button>

          {showMoreMenu ? (
            <div className="absolute right-1 top-[calc(100%+6px)] z-40 w-48 overflow-hidden rounded-xl border border-white/12 bg-[#232326]/95 p-1 shadow-2xl backdrop-blur-xl">
              <MoreMenuItem
                icon={<InfoIcon className="size-4" />}
                label="Message info"
                onClick={() => {
                  setShowMoreMenu(false);
                  openMessageInfo(currentMessage);
                }}
              />
              <MoreMenuItem
                icon={
                  <StarIcon
                    className={`size-4 ${currentMessage.isStarred ? "fill-amber-400 text-amber-400" : ""}`}
                  />
                }
                label={currentMessage.isStarred ? "Unstar" : "Star"}
                onClick={() => {
                  setShowMoreMenu(false);
                  void toggleStarMessage(currentMessage._id);
                }}
              />
              <MoreMenuItem
                icon={
                  <PinIcon
                    className={`size-4 ${currentMessage.isPinned ? "fill-emerald-400 text-emerald-400" : ""}`}
                  />
                }
                label={currentMessage.isPinned ? "Unpin" : "Pin"}
                onClick={() => {
                  setShowMoreMenu(false);
                  void togglePinMessage(currentMessage._id);
                }}
              />
              <MoreMenuItem
                icon={<MessageSquareTextIcon className="size-4" />}
                label="Show in chat"
                onClick={handleJumpToChat}
              />
              <MoreMenuItem
                icon={<CopyIcon className="size-4" />}
                label="Copy link"
                onClick={() => void handleCopyLink()}
              />
              <div className="my-1 border-t border-white/10" />
              <MoreMenuItem
                icon={<Trash2Icon className="size-4" />}
                label="Delete"
                danger
                onClick={() => {
                  setShowMoreMenu(false);
                  openDeleteModal([currentMessage]);
                }}
              />
            </div>
          ) : null}
        </div>
      </header>

      {/* CENTER STAGE */}
      <div
        className="relative z-0 flex min-h-0 flex-1 items-center justify-center overflow-hidden"
        onWheel={handleWheel}
        onMouseDown={handleMouseDownPan}
        onMouseMove={handleMouseMovePan}
        onMouseUp={handleMouseUpPan}
        onMouseLeave={handleMouseUpPan}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        style={{ touchAction: zoom > 1 || isVideo ? "none" : "pan-y" }}
      >
        {/* Desktop left/right arrows */}
        {prevMessage ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              navigateToIndex(currentIndex - 1);
            }}
            aria-label="Previous media"
            className="hidden sm:flex absolute left-4 z-20 size-11 items-center justify-center rounded-full bg-zinc-800/75 text-white backdrop-blur-sm transition-colors hover:bg-zinc-700"
          >
            <ChevronLeftIcon className="size-6" />
          </button>
        ) : null}

        {nextMessage ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              navigateToIndex(currentIndex + 1);
            }}
            aria-label="Next media"
            className="hidden sm:flex absolute right-4 z-20 size-11 items-center justify-center rounded-full bg-zinc-800/75 text-white backdrop-blur-sm transition-colors hover:bg-zinc-700"
          >
            <ChevronRightIcon className="size-6" />
          </button>
        ) : null}

        {/* Carousel slide container for smooth mobile swipe transitions */}
        <div
          className={[
            "relative flex h-full w-full items-center justify-center sm:px-18 sm:py-4",
            isSwiping ? "" : "transition-transform duration-200 ease-out",
          ].join(" ")}
          style={{ transform: `translate3d(${swipeOffsetX}px, 0, 0)` }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Adjacent preview peek on mobile while swiping */}
          {prevMessage && swipeOffsetX > 0 ? (
            <div className="pointer-events-none absolute inset-y-0 right-full flex w-full items-center justify-center px-2 sm:hidden">
              {prevMessage.video ? (
                <img
                  src={buildVideoPosterUrl(prevMessage.video, "q-80,w-640") || ""}
                  alt=""
                  className="max-h-full max-w-full object-contain opacity-85"
                />
              ) : (
                <img
                  src={prevMessage.image}
                  alt=""
                  className="max-h-full max-w-full object-contain opacity-85"
                />
              )}
            </div>
          ) : null}

          {isVideo ? (
            <MediaViewerVideo
              key={currentMessage._id}
              src={mediaUrl}
              initialDuration={currentMessage.mediaMetadata?.duration}
            />
          ) : imageErrorMap[currentMessage._id] ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-white/10 bg-zinc-900/90 px-6 py-10 text-center text-sm text-zinc-300">
              <AlertCircleIcon className="size-9 text-red-400" />
              <p>Could not load this image.</p>
              <a
                href={mediaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-emerald-400 underline"
              >
                Open original
              </a>
            </div>
          ) : (
            <div className="relative flex h-full w-full items-center justify-center overflow-hidden">
              {!imageLoadedMap[currentMessage._id] ? (
                <LoaderIcon className="absolute size-8 animate-spin text-emerald-400" />
              ) : null}
              <img
                key={currentMessage._id}
                src={mediaUrl}
                alt={currentMessage.text || "Shared media"}
                draggable={false}
                onDoubleClick={() => {
                  if (zoom > 1) handleResetZoom();
                  else setZoom(2.25);
                }}
                onLoad={() =>
                  setImageLoadedMap((prev) => ({ ...prev, [currentMessage._id]: true }))
                }
                onError={() =>
                  setImageErrorMap((prev) => ({ ...prev, [currentMessage._id]: true }))
                }
                style={{
                  transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
                  cursor: zoom > 1 ? (isDraggingPan ? "grabbing" : "grab") : "zoom-in",
                }}
                className="max-h-full max-w-full object-contain transition-transform duration-150 ease-out"
              />
            </div>
          )}

          {nextMessage && swipeOffsetX < 0 ? (
            <div className="pointer-events-none absolute inset-y-0 left-full flex w-full items-center justify-center px-2 sm:hidden">
              {nextMessage.video ? (
                <img
                  src={buildVideoPosterUrl(nextMessage.video, "q-80,w-640") || ""}
                  alt=""
                  className="max-h-full max-w-full object-contain opacity-85"
                />
              ) : (
                <img
                  src={nextMessage.image}
                  alt=""
                  className="max-h-full max-w-full object-contain opacity-85"
                />
              )}
            </div>
          ) : null}
        </div>

        {/* Caption overlay when present */}
        {currentMessage.text?.trim() ? (
          <div
            onClick={(e) => e.stopPropagation()}
            className="pointer-events-auto absolute inset-x-0 bottom-2 z-10 mx-auto max-w-2xl px-4"
          >
            <p className="max-h-24 overflow-y-auto whitespace-pre-wrap wrap-break-word rounded-xl bg-black/70 px-3.5 py-2 text-center text-sm leading-snug text-zinc-100 backdrop-blur-md select-text">
              {currentMessage.text}
            </p>
          </div>
        ) : null}
      </div>

      {/* DESKTOP BOTTOM THUMBNAIL STRIP */}
      {mediaMessages.length > 0 ? (
        <div
          className="relative z-30 hidden shrink-0 items-center justify-center gap-2 overflow-x-auto border-t border-white/8 bg-[#14191d]/95 px-4 py-3 backdrop-blur-md sm:flex"
          onClick={(e) => e.stopPropagation()}
        >
          {mediaMessages.map((item) => {
            const isActive = item._id === currentMessage._id;
            const thumbUrl = item.video
              ? buildVideoPosterUrl(item.video, "q-80,w-160")
              : item.image
                ? withTransform(item.image, "q-auto,w-160,f-auto")
                : undefined;

            return (
              <button
                key={item._id}
                ref={isActive ? activeThumbRef : null}
                type="button"
                onClick={() => {
                  setCurrentId(item._id);
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
                aria-label={item.video ? "Open video" : "Open image"}
                className={[
                  "relative size-14 shrink-0 overflow-hidden rounded-lg bg-zinc-900 transition-all",
                  isActive
                    ? "ring-2 ring-emerald-500 ring-offset-2 ring-offset-[#14191d]"
                    : "opacity-60 hover:opacity-100",
                ].join(" ")}
              >
                {thumbUrl ? (
                  <img
                    src={thumbUrl}
                    alt=""
                    loading="lazy"
                    draggable={false}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="flex h-full w-full items-center justify-center bg-zinc-800 text-zinc-300">
                    <FilmIcon className="size-5" />
                  </span>
                )}
                {item.video ? (
                  <span className="absolute inset-0 flex items-center justify-center bg-black/35">
                    <PlayIcon className="size-4 fill-white text-white" />
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}

      {/* MOBILE BOTTOM REPLY + QUICK REACTION BAR */}
      <div
        className="relative z-50 flex shrink-0 items-center gap-2 bg-black/90 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur-sm sm:hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {showEmojiPicker ? (
          <div className="absolute bottom-[calc(100%+8px)] right-3 z-40">
            <EmojiPickerPopover
              activeEmoji={myReaction}
              onClose={() => setShowEmojiPicker(false)}
              onSelect={(emoji) => {
                void reactToMessage(currentMessage._id, emoji);
                setShowEmojiPicker(false);
              }}
            />
          </div>
        ) : null}

        <div className="flex min-h-11 flex-1 items-center gap-1 rounded-full bg-[#1f2c34] px-3.5 py-1.5">
          <input
            ref={replyInputRef}
            type="text"
            value={replyDraft}
            onChange={(e) => setReplyDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void handleSendMobileReply();
              }
            }}
            placeholder="Reply"
            className="w-full bg-transparent text-[15px] text-white placeholder:text-zinc-400 select-text focus:outline-none"
          />

          {replyDraft.trim() ? (
            <button
              type="button"
              disabled={isSendingReply}
              onClick={() => void handleSendMobileReply()}
              aria-label="Send reply"
              className="flex size-8 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-black disabled:opacity-50"
            >
              {isSendingReply ? (
                <LoaderIcon className="size-4 animate-spin" />
              ) : (
                <SendHorizontalIcon className="size-4" />
              )}
            </button>
          ) : (
            <div className="flex shrink-0 items-center gap-1">
              {(["❤️", "👍"] as const).map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => void reactToMessage(currentMessage._id, emoji)}
                  aria-label={`React with ${emoji}`}
                  className={[
                    "flex size-8 items-center justify-center rounded-full text-xl transition-transform active:scale-125",
                    myReaction === emoji ? "bg-emerald-500/25 ring-1 ring-emerald-500" : "",
                  ].join(" ")}
                >
                  {emoji}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setShowEmojiPicker((prev) => !prev)}
                aria-label="More reactions"
                className="flex size-8 items-center justify-center rounded-full text-zinc-200 hover:bg-white/10"
              >
                <SmilePlusIcon className="size-5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(viewerContent, document.body);
}

interface ToolbarButtonProps {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}

function ToolbarButton({
  label,
  active = false,
  disabled = false,
  onClick,
  children,
}: ToolbarButtonProps) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={[
        "flex size-9 items-center justify-center rounded-full transition-colors disabled:opacity-35",
        active
          ? "bg-white/12 text-white"
          : "text-zinc-300 hover:bg-white/10 hover:text-white",
      ].join(" ")}
    >
      {children}
    </button>
  );
}

interface MoreMenuItemProps {
  icon: React.ReactNode;
  label: string;
  danger?: boolean;
  onClick: () => void;
}

function MoreMenuItem({ icon, label, danger = false, onClick }: MoreMenuItemProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] font-medium transition-colors",
        danger
          ? "text-red-400 hover:bg-red-500/15"
          : "text-zinc-100 hover:bg-white/10",
      ].join(" ")}
    >
      <span className={danger ? "text-red-400" : "text-zinc-400"}>{icon}</span>
      <span>{label}</span>
    </button>
  );
}
