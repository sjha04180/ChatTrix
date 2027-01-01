import { CornerUpRightIcon, FilmIcon, PlayIcon, StarIcon } from "lucide-react";
import { useState } from "react";
import type { UIMessage } from "../../hooks/useSelectedConversation";
import { withTransform } from "../../lib/imagekit";
import { buildVideoPosterUrl, formatMediaDuration } from "../../lib/media";
import { MessageStatusTicks } from "./MessageStatusTicks";

const GRID_IMAGE_TRANSFORM = "q-auto,w-420,f-auto";

export interface MediaGroupBubbleProps {
  messages: UIMessage[];
  myUserId?: string;
  selectionMode?: boolean;
  selectedMessageIds: string[];
  onOpenMediaViewer: (messageId: string) => void;
  onOpenContextMenu: (message: UIMessage, anchor: { x: number; y: number }) => void;
  onToggleSelect: (messageId: string) => void;
}

export function MediaGroupBubble({
  messages,
  selectionMode = false,
  selectedMessageIds,
  onOpenMediaViewer,
  onOpenContextMenu,
  onToggleSelect,
}: MediaGroupBubbleProps) {
  const [brokenIds, setBrokenIds] = useState<Record<string, boolean>>({});
  if (messages.length === 0) return null;

  const first = messages[0];
  const last = messages[messages.length - 1];
  const isOwnMessage = first.role === "me";
  const visible = messages.slice(0, 4);
  const extraCount = messages.length - 4;

  // Show caption only when there's a single caption attached to the group (multi-caption items render individually).
  const groupCaption = messages.find((m) => m.text.trim())?.text.trim() ?? "";

  const isAnyStarred = messages.some((m) => m.isStarred);
  const isForwarded = messages.some((m) => m.isForwarded);

  const gridClass =
    visible.length === 2
      ? "grid-cols-2"
      : visible.length === 3
        ? "grid-cols-2"
        : "grid-cols-2";

  return (
    <div
      data-message-id={first.id}
      className={`group relative flex w-full items-center gap-2 rounded-xl px-1.5 py-0.5`}
    >
      <div className={`flex min-w-0 flex-1 flex-col ${isOwnMessage ? "items-end" : "items-start"}`}>
        <div
          className={[
            "msg-bubble-touch relative w-full max-w-[min(86%,20rem)] overflow-hidden rounded-2xl p-1 sm:max-w-[20rem]",
            isOwnMessage
              ? "rounded-br-md bg-accent text-accent-foreground"
              : "msg-bubble-incoming rounded-bl-md bg-surface",
          ].join(" ")}
        >
          {isForwarded ? (
            <p className="mb-1 flex items-center gap-1 px-2 pt-1 text-[11px] italic opacity-75">
              <CornerUpRightIcon className="size-3 shrink-0" aria-hidden />
              Forwarded
            </p>
          ) : null}

          <div className={`relative grid gap-1 overflow-hidden rounded-xl ${gridClass}`}>
            {visible.map((item, idx) => {
              const isSpanFull = visible.length === 3 && idx === 0;
              const isLastWithOverlay = idx === 3 && extraCount > 0;
              const isSelected = selectedMessageIds.includes(item.id);
              const src = item.videoUrl
                ? buildVideoPosterUrl(item.videoUrl, "q-80,w-420")
                : item.imageUrl
                  ? withTransform(item.imageUrl, GRID_IMAGE_TRANSFORM)
                  : undefined;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (selectionMode) onToggleSelect(item.id);
                    else onOpenMediaViewer(item.id);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    onOpenContextMenu(item, { x: e.clientX, y: e.clientY });
                  }}
                  className={[
                    "relative block overflow-hidden bg-zinc-900 focus-visible:outline-2 focus-visible:outline-emerald-500",
                    isSpanFull ? "col-span-2 aspect-16/10" : "aspect-square",
                    isSelected ? "ring-2 ring-inset ring-emerald-400" : "",
                  ].join(" ")}
                  aria-label={item.videoUrl ? "Open video" : "Open image"}
                >
                  {src && !brokenIds[item.id] ? (
                    <img
                      src={src}
                      alt=""
                      loading="lazy"
                      draggable={false}
                      onError={() =>
                        setBrokenIds((prev) => ({ ...prev, [item.id]: true }))
                      }
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center bg-zinc-800 text-zinc-400">
                      <FilmIcon className="size-7" />
                    </span>
                  )}

                  {item.videoUrl && !isLastWithOverlay ? (
                    <span className="absolute inset-0 flex items-center justify-center bg-black/25">
                      <span className="flex size-9 items-center justify-center rounded-full bg-black/60 text-white ring-1 ring-white/25">
                        <PlayIcon className="ml-0.5 size-4 fill-white" />
                      </span>
                    </span>
                  ) : null}

                  {item.videoUrl &&
                  typeof item.mediaMetadata?.duration === "number" &&
                  item.mediaMetadata.duration > 0 &&
                  !isLastWithOverlay ? (
                    <span className="absolute bottom-1.5 left-1.5 rounded bg-black/65 px-1 py-0.5 text-[10px] font-medium tabular-nums text-white">
                      {formatMediaDuration(item.mediaMetadata.duration)}
                    </span>
                  ) : null}

                  {isLastWithOverlay ? (
                    <span className="absolute inset-0 flex items-center justify-center bg-black/60 text-2xl font-semibold text-white backdrop-blur-[1px]">
                      +{extraCount}
                    </span>
                  ) : null}
                </button>
              );
            })}

            {!groupCaption ? (
              <div className="pointer-events-none absolute bottom-1.5 right-1.5 flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-[10.5px] tabular-nums text-white backdrop-blur-xs">
                {isAnyStarred ? <StarIcon className="size-2.5 fill-current" /> : null}
                <span>{last.time}</span>
                {isOwnMessage ? (
                  <MessageStatusTicks status={last.status} onOverlay />
                ) : null}
              </div>
            ) : null}
          </div>

          {groupCaption ? (
            <div className="px-2 pb-1 pt-1.5">
              <p className="whitespace-pre-wrap wrap-break-word text-[14.5px] leading-snug">
                {groupCaption}
              </p>
              <div
                className={`mt-0.5 flex items-center justify-end gap-1 text-[11px] tabular-nums ${
                  isOwnMessage ? "text-accent-foreground/80" : "text-muted"
                }`}
              >
                {isAnyStarred ? <StarIcon className="size-2.5 fill-current" /> : null}
                <span>{last.time}</span>
                {isOwnMessage ? <MessageStatusTicks status={last.status} /> : null}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
