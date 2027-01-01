import {
  AlertCircleIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  FilmIcon,
  LoaderIcon,
  PlusIcon,
  Redo2Icon,
  RotateCcwIcon,
  SendHorizontalIcon,
  SmileIcon,
  Trash2Icon,
  Undo2Icon,
  XIcon,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type TouchEvent,
} from "react";
import { createPortal } from "react-dom";
import toast from "react-hot-toast";
import {
  MEDIA_MAX_BATCH_COUNT,
  createPendingMediaItem,
  revokePendingMediaItems,
  validateMediaFile,
  type PendingMediaItem,
} from "../../lib/media";
import { useChatStore } from "../../store/useChatStore";
import { EmojiPickerPopover } from "./EmojiPickerPopover";

export interface MediaComposerModalProps {
  initialFiles: File[];
  conversationId: string;
  onClose: () => void;
}

function getDisappearingBadge(hours: number): string | null {
  if (hours === 24) return "24h";
  if (hours === 168) return "7d";
  if (hours === 2160) return "90d";
  return null;
}

export function MediaComposerModal({
  initialFiles,
  conversationId,
  onClose,
}: MediaComposerModalProps) {
  const sendMediaBatch = useChatStore((state) => state.sendMediaBatch);
  const replyingTo = useChatStore((state) => state.replyingTo);
  const disappearingHours = useChatStore((state) => state.contactInfo?.disappearingHours ?? 0);

  const [items, setItems] = useState<PendingMediaItem[]>(() => {
    const valid: PendingMediaItem[] = [];
    for (const file of initialFiles) {
      const error = validateMediaFile(file);
      if (error) {
        toast.error(error);
        continue;
      }
      if (valid.length >= MEDIA_MAX_BATCH_COUNT) {
        toast.error(`You can send up to ${MEDIA_MAX_BATCH_COUNT} items at once.`);
        break;
      }
      valid.push(createPendingMediaItem(file));
    }
    return valid;
  });

  const [activeIndex, setActiveIndex] = useState(0);
  const [isSending, setIsSending] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [previewError, setPreviewError] = useState<Record<string, boolean>>({});

  const addInputRef = useRef<HTMLInputElement | null>(null);
  const desktopCaptionRef = useRef<HTMLTextAreaElement | null>(null);
  const mobileCaptionRef = useRef<HTMLTextAreaElement | null>(null);
  const itemsRef = useRef<PendingMediaItem[]>(items);
  const touchStartXRef = useRef<number | null>(null);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  // Cleanup all object URLs on unmount so memory never leaks.
  useEffect(() => {
    return () => {
      revokePendingMediaItems(itemsRef.current);
    };
  }, []);

  // Close immediately if all initial files failed validation.
  useEffect(() => {
    if (items.length === 0 && !isSending) {
      onClose();
    }
  }, [items.length, isSending, onClose]);

  const safeIndex = Math.min(activeIndex, Math.max(0, items.length - 1));
  const activeItem = items[safeIndex] ?? null;

  const updateItem = useCallback(
    (
      itemId: string,
      updater: (item: PendingMediaItem) => PendingMediaItem,
    ) => {
      setItems((prev) => prev.map((item) => (item.id === itemId ? updater(item) : item)));
    },
    [],
  );

  const handleCaptureMetadata = useCallback(
    (itemId: string, meta: { width?: number; height?: number; duration?: number }) => {
      updateItem(itemId, (item) => ({
        ...item,
        metadata: {
          ...item.metadata,
          ...meta,
        },
      }));
    },
    [updateItem],
  );

  const handleCaptionChange = (itemId: string, nextCaption: string) => {
    updateItem(itemId, (item) => {
      const sliced = item.captionHistory.slice(0, item.historyIndex + 1);
      const updatedHistory = [...sliced, nextCaption].slice(-40);
      return {
        ...item,
        caption: nextCaption,
        captionHistory: updatedHistory,
        historyIndex: updatedHistory.length - 1,
      };
    });
  };

  const handleUndoCaption = () => {
    if (!activeItem || activeItem.historyIndex <= 0) return;
    const nextIndex = activeItem.historyIndex - 1;
    updateItem(activeItem.id, (item) => ({
      ...item,
      caption: item.captionHistory[nextIndex] ?? "",
      historyIndex: nextIndex,
    }));
  };

  const handleRedoCaption = () => {
    if (!activeItem || activeItem.historyIndex >= activeItem.captionHistory.length - 1) return;
    const nextIndex = activeItem.historyIndex + 1;
    updateItem(activeItem.id, (item) => ({
      ...item,
      caption: item.captionHistory[nextIndex] ?? "",
      historyIndex: nextIndex,
    }));
  };

  const handleInsertEmoji = (emoji: string) => {
    if (!activeItem) return;
    handleCaptionChange(activeItem.id, `${activeItem.caption}${emoji}`);
    setShowEmojiPicker(false);
    desktopCaptionRef.current?.focus();
    mobileCaptionRef.current?.focus();
  };

  const handleAddFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (picked.length === 0) return;

    const remaining = MEDIA_MAX_BATCH_COUNT - items.length;
    if (remaining <= 0) {
      toast.error(`Maximum ${MEDIA_MAX_BATCH_COUNT} items per batch.`);
      return;
    }

    const added: PendingMediaItem[] = [];
    for (const file of picked) {
      const error = validateMediaFile(file);
      if (error) {
        toast.error(error);
        continue;
      }
      if (added.length >= remaining) {
        toast.error(`Only ${remaining} more item${remaining === 1 ? "" : "s"} can be added.`);
        break;
      }
      added.push(createPendingMediaItem(file));
    }

    if (added.length > 0) {
      setItems((prev) => [...prev, ...added]);
      setActiveIndex(items.length);
    }
  };

  const handleRemoveItem = (itemId: string) => {
    if (isSending) return;
    const target = items.find((i) => i.id === itemId);
    if (target) revokePendingMediaItems([target]);

    const idx = items.findIndex((i) => i.id === itemId);
    const next = items.filter((i) => i.id !== itemId);
    setItems(next);
    if (next.length > 0) {
      setActiveIndex((prev) => {
        if (idx < prev) return prev - 1;
        return Math.min(prev, next.length - 1);
      });
    }
  };

  const handleSend = useCallback(async () => {
    if (isSending || items.length === 0) return;

    const pendingOrFailed = items.filter((i) => i.status !== "sent");
    if (pendingOrFailed.length === 0) {
      onClose();
      return;
    }

    setShowEmojiPicker(false);
    setIsSending(true);

    const result = await sendMediaBatch({
      conversationId,
      items: pendingOrFailed,
      replyToMessageId: replyingTo?._id,
      onItemStatus: (itemId, patch) => {
        setItems((prev) =>
          prev.map((item) => (item.id === itemId ? { ...item, ...patch } : item)),
        );
      },
    });

    setIsSending(false);

    if (result.failedIds.length === 0) {
      onClose();
      return;
    }

    // Keep only failed items so users can fix or retry without re-uploading succeeded ones.
    const failedSet = new Set(result.failedIds);
    setItems((prev) => {
      const succeeded = prev.filter((item) => !failedSet.has(item.id));
      revokePendingMediaItems(succeeded);
      return prev.filter((item) => failedSet.has(item.id));
    });
    setActiveIndex(0);
    toast.error(
      `${result.failedIds.length} ${result.failedIds.length === 1 ? "item" : "items"} failed. Tap retry to send again.`,
    );
  }, [conversationId, isSending, items, onClose, replyingTo?._id, sendMediaBatch]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (showEmojiPicker) setShowEmojiPicker(false);
        else if (!isSending) onClose();
      } else if (
        event.key === "ArrowLeft" &&
        document.activeElement?.tagName !== "TEXTAREA" &&
        document.activeElement?.tagName !== "INPUT"
      ) {
        setActiveIndex((prev) => Math.max(0, prev - 1));
      } else if (
        event.key === "ArrowRight" &&
        document.activeElement?.tagName !== "TEXTAREA" &&
        document.activeElement?.tagName !== "INPUT"
      ) {
        setActiveIndex((prev) => Math.min(items.length - 1, prev + 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isSending, items.length, onClose, showEmojiPicker]);

  const handleTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    if (event.touches.length !== 1) return;
    touchStartXRef.current = event.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const startX = touchStartXRef.current;
    touchStartXRef.current = null;
    if (startX === null || items.length <= 1) return;
    const endX = event.changedTouches[0]?.clientX;
    if (typeof endX !== "number") return;
    const dx = endX - startX;
    if (Math.abs(dx) > 55) {
      if (dx < 0) setActiveIndex((prev) => Math.min(items.length - 1, prev + 1));
      else setActiveIndex((prev) => Math.max(0, prev - 1));
    }
  };

  if (!activeItem) return null;

  const canUndo = activeItem.historyIndex > 0;
  const canRedo = activeItem.historyIndex < activeItem.captionHistory.length - 1;
  const failedCount = items.filter((i) => i.status === "failed").length;
  const disappearingBadge = getDisappearingBadge(disappearingHours);

  const content = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Media preview and caption composer"
      className="fixed inset-0 z-70 flex h-dvh w-screen flex-col overflow-hidden bg-[#0b1014] text-zinc-100 select-none"
    >
      <input
        ref={addInputRef}
        type="file"
        multiple
        accept="image/*,video/*"
        className="sr-only"
        onChange={handleAddFiles}
      />

      {/* TOP BAR */}
      <header className="relative z-40 flex shrink-0 items-center justify-between gap-2 px-3 pb-2 pt-[max(0.6rem,env(safe-area-inset-top))] sm:px-5 sm:py-3">
        <div className="flex items-center gap-1 sm:gap-2">
          <button
            type="button"
            disabled={isSending}
            onClick={onClose}
            aria-label="Close media composer"
            className="flex size-10 items-center justify-center rounded-full text-zinc-200 transition-colors hover:bg-white/10 disabled:opacity-40"
          >
            <XIcon className="size-5.5" />
          </button>

          <button
            type="button"
            disabled={!canUndo || isSending}
            onClick={handleUndoCaption}
            aria-label="Undo caption edit"
            title="Undo caption edit"
            className="flex size-9 items-center justify-center rounded-full text-zinc-300 transition-colors hover:bg-white/10 disabled:opacity-30"
          >
            <Undo2Icon className="size-4.5" />
          </button>

          <button
            type="button"
            disabled={!canRedo || isSending}
            onClick={handleRedoCaption}
            aria-label="Redo caption edit"
            title="Redo caption edit"
            className="flex size-9 items-center justify-center rounded-full text-zinc-300 transition-colors hover:bg-white/10 disabled:opacity-30"
          >
            <Redo2Icon className="size-4.5" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          {items.length > 1 ? (
            <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium tabular-nums text-zinc-200">
              {safeIndex + 1} / {items.length}
            </span>
          ) : null}

          <button
            type="button"
            disabled={isSending}
            onClick={() => handleRemoveItem(activeItem.id)}
            aria-label="Remove current media"
            title="Remove this item"
            className="flex size-9 items-center justify-center rounded-full text-zinc-300 transition-colors hover:bg-red-500/20 hover:text-red-400 disabled:opacity-40"
          >
            <Trash2Icon className="size-4.5" />
          </button>

          <button
            type="button"
            disabled={isSending || items.length >= MEDIA_MAX_BATCH_COUNT}
            onClick={() => addInputRef.current?.click()}
            aria-label="Add more media"
            title="Add more"
            className="flex size-9 items-center justify-center rounded-full text-zinc-300 transition-colors hover:bg-white/10 disabled:opacity-40 sm:hidden"
          >
            <PlusIcon className="size-5" />
          </button>
        </div>
      </header>

      {/* CENTER PREVIEW STAGE */}
      <div
        className="relative z-0 flex min-h-0 flex-1 items-center justify-center overflow-hidden px-2 py-2 sm:px-14"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {items.length > 1 ? (
          <>
            <button
              type="button"
              disabled={safeIndex === 0}
              onClick={() => setActiveIndex((prev) => Math.max(0, prev - 1))}
              aria-label="Previous media"
              className="hidden sm:flex absolute left-4 z-10 size-10 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition-colors hover:bg-black/80 disabled:opacity-25"
            >
              <ChevronLeftIcon className="size-6" />
            </button>
            <button
              type="button"
              disabled={safeIndex === items.length - 1}
              onClick={() => setActiveIndex((prev) => Math.min(items.length - 1, prev + 1))}
              aria-label="Next media"
              className="hidden sm:flex absolute right-4 z-10 size-10 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition-colors hover:bg-black/80 disabled:opacity-25"
            >
              <ChevronRightIcon className="size-6" />
            </button>
          </>
        ) : null}

        <div className="relative flex h-full w-full items-center justify-center">
          {previewError[activeItem.id] ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-white/10 bg-zinc-900/90 px-6 py-8 text-center text-sm text-zinc-300">
              <AlertCircleIcon className="size-8 text-red-400" />
              <p>Preview unavailable for "{activeItem.file.name}".</p>
              <p className="text-xs text-zinc-500">You can still try sending or remove it.</p>
            </div>
          ) : activeItem.kind === "video" ? (
            <video
              key={activeItem.id}
              src={activeItem.previewUrl}
              controls
              playsInline
              onLoadedMetadata={(e) => {
                const video = e.currentTarget;
                handleCaptureMetadata(activeItem.id, {
                  width: video.videoWidth || undefined,
                  height: video.videoHeight || undefined,
                  duration: Number.isFinite(video.duration) ? video.duration : undefined,
                });
              }}
              onError={() =>
                setPreviewError((prev) => ({ ...prev, [activeItem.id]: true }))
              }
              className="max-h-full max-w-full rounded-lg bg-black object-contain shadow-2xl"
            />
          ) : (
            <img
              key={activeItem.id}
              src={activeItem.previewUrl}
              alt={activeItem.file.name}
              draggable={false}
              onLoad={(e) => {
                const img = e.currentTarget;
                handleCaptureMetadata(activeItem.id, {
                  width: img.naturalWidth || undefined,
                  height: img.naturalHeight || undefined,
                });
              }}
              onError={() =>
                setPreviewError((prev) => ({ ...prev, [activeItem.id]: true }))
              }
              className="max-h-full max-w-full rounded-lg object-contain shadow-2xl"
            />
          )}

          {/* Upload progress / failed overlay */}
          {activeItem.status === "uploading" ? (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/55 backdrop-blur-[2px]">
              <LoaderIcon className="size-10 animate-spin text-emerald-400" />
              <p className="mt-2 text-sm font-medium tabular-nums text-white">
                Uploading… {activeItem.progress}%
              </p>
              <div className="mt-2 h-1.5 w-48 overflow-hidden rounded-full bg-white/20">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-150"
                  style={{ width: `${activeItem.progress}%` }}
                />
              </div>
            </div>
          ) : activeItem.status === "failed" ? (
            <div className="absolute bottom-3 left-1/2 flex max-w-[90%] -translate-x-1/2 items-center gap-2 rounded-full border border-red-500/40 bg-red-950/90 px-3.5 py-1.5 text-xs text-red-200 shadow-lg">
              <AlertCircleIcon className="size-4 shrink-0 text-red-400" />
              <span className="truncate">{activeItem.error || "Upload failed"}</span>
            </div>
          ) : null}
        </div>
      </div>

      {/* DESKTOP CAPTION + THUMBNAIL STRIP */}
      <div className="relative z-50 hidden shrink-0 flex-col gap-3 border-t border-white/8 bg-[#11171b] px-6 pb-4 pt-3 sm:flex">
        {/* Caption bar */}
        <div className="relative mx-auto flex w-full max-w-2xl items-end gap-2 rounded-xl border border-white/10 bg-[#202c33] px-3.5 py-2 focus-within:border-emerald-500/70">
          <textarea
            ref={desktopCaptionRef}
            rows={1}
            value={activeItem.caption}
            disabled={isSending}
            onChange={(e) => {
              handleCaptionChange(activeItem.id, e.target.value);
              e.target.style.height = "auto";
              e.target.style.height = `${Math.min(e.target.scrollHeight, 104)}px`;
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void handleSend();
              }
            }}
            placeholder="Add a caption"
            className="max-h-26 w-full resize-none bg-transparent text-sm text-zinc-100 placeholder:text-zinc-400 select-text focus:outline-none disabled:opacity-50"
          />

          <button
            type="button"
            disabled={isSending}
            onClick={() => setShowEmojiPicker((prev) => !prev)}
            aria-label="Insert emoji"
            className="flex size-8 shrink-0 items-center justify-center rounded-full text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <SmileIcon className="size-5" />
          </button>

          {showEmojiPicker ? (
            <div className="absolute bottom-[calc(100%+10px)] right-0 z-30">
              <EmojiPickerPopover
                onSelect={handleInsertEmoji}
                onClose={() => setShowEmojiPicker(false)}
              />
            </div>
          ) : null}
        </div>

        {/* Thumbnails + actions */}
        <div className="flex items-center justify-between gap-4">
          <div className="w-24 shrink-0" />

          <div className="flex min-w-0 flex-1 items-center justify-center gap-2 overflow-x-auto py-1">
            {items.map((item, idx) => {
              const isActive = idx === safeIndex;
              return (
                <div key={item.id} className="group relative shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    className={[
                      "relative block size-13 overflow-hidden rounded-lg bg-zinc-900 transition-all",
                      isActive
                        ? "ring-2 ring-emerald-500 ring-offset-2 ring-offset-[#11171b]"
                        : "opacity-70 hover:opacity-100",
                    ].join(" ")}
                    aria-label={`Select media item ${idx + 1}`}
                  >
                    {item.kind === "video" ? (
                      <div className="relative flex h-full w-full items-center justify-center bg-zinc-800 text-zinc-200">
                        <video
                          src={item.previewUrl}
                          muted
                          preload="metadata"
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute inset-0 flex items-center justify-center bg-black/35">
                          <FilmIcon className="size-4 text-white" />
                        </span>
                      </div>
                    ) : (
                      <img
                        src={item.previewUrl}
                        alt=""
                        draggable={false}
                        className="h-full w-full object-cover"
                      />
                    )}
                    {item.status === "failed" ? (
                      <span className="absolute inset-0 flex items-center justify-center bg-red-950/70">
                        <AlertCircleIcon className="size-4 text-red-400" />
                      </span>
                    ) : null}
                    {item.caption.trim() ? (
                      <span
                        title="Has caption"
                        className="absolute bottom-0.5 right-0.5 size-2 rounded-full bg-emerald-400 shadow"
                      />
                    ) : null}
                  </button>

                  {!isSending ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveItem(item.id);
                      }}
                      aria-label={`Remove item ${idx + 1}`}
                      className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-zinc-800 text-zinc-200 opacity-0 shadow ring-1 ring-white/20 transition-opacity hover:bg-red-500 hover:text-white group-hover:opacity-100"
                    >
                      <XIcon className="size-3" />
                    </button>
                  ) : null}
                </div>
              );
            })}

            {items.length < MEDIA_MAX_BATCH_COUNT ? (
              <button
                type="button"
                disabled={isSending}
                onClick={() => addInputRef.current?.click()}
                aria-label="Add more media"
                title="Add more media"
                className="flex size-13 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-zinc-300 transition-colors hover:border-emerald-500/60 hover:bg-white/10 hover:text-white disabled:opacity-40"
              >
                <PlusIcon className="size-5" />
              </button>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center justify-end gap-2.5">
            {disappearingBadge ? (
              <span
                title="Disappearing messages active"
                className="inline-flex items-center gap-1 rounded-full bg-white/8 px-2.5 py-1 text-[11px] font-medium text-zinc-300"
              >
                <ClockIcon className="size-3.5 text-emerald-400" />
                {disappearingBadge}
              </span>
            ) : null}

            <button
              type="button"
              disabled={isSending}
              onClick={() => void handleSend()}
              aria-label={failedCount > 0 ? "Retry failed uploads" : "Send media"}
              className="relative flex size-12 items-center justify-center rounded-full bg-emerald-500 text-black shadow-lg shadow-emerald-500/30 transition-all hover:bg-emerald-400 disabled:opacity-60"
            >
              {isSending ? (
                <LoaderIcon className="size-5 animate-spin" />
              ) : failedCount > 0 ? (
                <RotateCcwIcon className="size-5" />
              ) : (
                <SendHorizontalIcon className="size-5" />
              )}
              {items.length > 1 && !isSending ? (
                <span className="absolute -right-1 -top-1 flex min-w-5 items-center justify-center rounded-full bg-[#11171b] px-1 text-[10px] font-bold text-emerald-400 ring-1 ring-emerald-500">
                  {items.length}
                </span>
              ) : null}
            </button>
          </div>
        </div>
      </div>

      {/* MOBILE CAPTION + SEND BAR */}
      <div className="relative z-50 flex shrink-0 flex-col gap-2 bg-gradient-to-t from-black via-black/95 to-transparent px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 sm:hidden">
        {items.length > 1 ? (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {items.map((item, idx) => {
              const isActive = idx === safeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className={[
                    "relative size-11 shrink-0 overflow-hidden rounded-lg bg-zinc-900",
                    isActive ? "ring-2 ring-emerald-500" : "opacity-65",
                  ].join(" ")}
                >
                  {item.kind === "video" ? (
                    <span className="flex h-full w-full items-center justify-center bg-zinc-800">
                      <FilmIcon className="size-4 text-white" />
                    </span>
                  ) : (
                    <img
                      src={item.previewUrl}
                      alt=""
                      draggable={false}
                      className="h-full w-full object-cover"
                    />
                  )}
                  {item.status === "failed" ? (
                    <span className="absolute inset-0 flex items-center justify-center bg-red-950/75">
                      <AlertCircleIcon className="size-3.5 text-red-400" />
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        ) : null}

        {showEmojiPicker ? (
          <div className="absolute bottom-[calc(100%+6px)] left-3 right-3 z-30 flex justify-center">
            <EmojiPickerPopover
              onSelect={handleInsertEmoji}
              onClose={() => setShowEmojiPicker(false)}
            />
          </div>
        ) : null}

        <div className="flex items-end gap-2">
          {/* Small thumbnail preview matching WhatsApp mobile */}
          <div className="relative size-11 shrink-0 overflow-hidden rounded-xl border border-white/20 bg-zinc-900">
            {activeItem.kind === "video" ? (
              <span className="flex h-full w-full items-center justify-center bg-zinc-800">
                <FilmIcon className="size-4 text-white" />
              </span>
            ) : (
              <img
                src={activeItem.previewUrl}
                alt=""
                draggable={false}
                className="h-full w-full object-cover"
              />
            )}
          </div>

          {/* Caption pill */}
          <div className="flex min-h-11 flex-1 items-end gap-1 rounded-3xl bg-[#1f2c34] px-3 py-1.5">
            <textarea
              ref={mobileCaptionRef}
              rows={1}
              value={activeItem.caption}
              disabled={isSending}
              onChange={(e) => {
                handleCaptionChange(activeItem.id, e.target.value);
                e.target.style.height = "auto";
                e.target.style.height = `${Math.min(e.target.scrollHeight, 88)}px`;
              }}
              placeholder="Add a caption..."
              className="max-h-22 w-full resize-none bg-transparent py-1 text-[15px] text-white placeholder:text-zinc-400 select-text focus:outline-none disabled:opacity-50"
            />
            <button
              type="button"
              disabled={isSending}
              onClick={() => setShowEmojiPicker((prev) => !prev)}
              aria-label="Insert emoji"
              className="flex size-8 shrink-0 items-center justify-center rounded-full text-zinc-300 hover:bg-white/10"
            >
              <SmileIcon className="size-5" />
            </button>
          </div>

          {/* Green circular Send button with count badge */}
          <button
            type="button"
            disabled={isSending}
            onClick={() => void handleSend()}
            aria-label={failedCount > 0 ? "Retry failed uploads" : "Send media"}
            className="relative flex size-11 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-black shadow-lg shadow-emerald-500/30 disabled:opacity-60"
          >
            {isSending ? (
              <LoaderIcon className="size-5 animate-spin" />
            ) : failedCount > 0 ? (
              <RotateCcwIcon className="size-5" />
            ) : (
              <SendHorizontalIcon className="size-5" />
            )}
            {items.length > 0 && !isSending ? (
              <span className="absolute -right-1 -top-1 flex min-w-5 items-center justify-center rounded-full bg-black px-1 text-[10px] font-bold text-emerald-400 ring-1 ring-emerald-500">
                {items.length}
              </span>
            ) : null}
          </button>
        </div>
      </div>
    </div>
  );

  return createPortal(content, document.body);
}
