import { Avatar } from "@heroui/react";
import {
  BanIcon,
  BellIcon,
  BellOffIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  DownloadIcon,
  EraserIcon,
  ExternalLinkIcon,
  FileTextIcon,
  FlagIcon,
  ImageIcon,
  LinkIcon,
  LoaderIcon,
  PhoneIcon,
  SearchIcon,
  StarIcon,
  Trash2Icon,
  VideoIcon,
  XIcon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useSelectedConversation } from "../../hooks/useSelectedConversation";
import { withTransform } from "../../lib/imagekit";
import { formatReceiptTime } from "../../lib/util";
import { useAuthStore } from "../../store/useAuthStore";
import { useChatStore } from "../../store/useChatStore";

type PanelView = "main" | "media" | "starred" | "disappearing";
type MediaTab = "media" | "links" | "docs";
type ConfirmAction = "clear" | "block" | "delete" | null;

const DISAPPEARING_OPTIONS = [
  { hours: 0, label: "Off" },
  { hours: 24, label: "24 hours" },
  { hours: 168, label: "7 days" },
  { hours: 2160, label: "90 days" },
] as const;

const REPORT_REASONS = [
  "Spam or scam",
  "Harassment or bullying",
  "Inappropriate content",
  "Impersonation",
  "Other",
] as const;

function getDisappearingLabel(hours: number): string {
  const match = DISAPPEARING_OPTIONS.find((opt) => opt.hours === hours);
  return match ? match.label : "Off";
}

export interface ContactInfoPanelProps {
  onJumpToMessage?: (messageId: string) => void;
}

export function ContactInfoPanel({ onJumpToMessage }: ContactInfoPanelProps) {
  const { activeConversation, activeConversationId } = useSelectedConversation();
  const authUser = useAuthStore((state) => state.authUser);

  const contactInfo = useChatStore((state) => state.contactInfo);
  const isContactInfoLoading = useChatStore((state) => state.isContactInfoLoading);
  const closeContactInfo = useChatStore((state) => state.closeContactInfo);
  const setInChatSearchOpen = useChatStore((state) => state.setInChatSearchOpen);
  const toggleMuteConversation = useChatStore((state) => state.toggleMuteConversation);
  const setDisappearingDuration = useChatStore((state) => state.setDisappearingDuration);
  const clearChat = useChatStore((state) => state.clearChat);
  const deleteChat = useChatStore((state) => state.deleteChat);
  const toggleBlockUser = useChatStore((state) => state.toggleBlockUser);
  const reportUser = useChatStore((state) => state.reportUser);
  const exportChat = useChatStore((state) => state.exportChat);
  const toggleStarMessage = useChatStore((state) => state.toggleStarMessage);
  const openMediaViewer = useChatStore((state) => state.openMediaViewer);

  const [view, setView] = useState<PanelView>("main");
  const [mediaTab, setMediaTab] = useState<MediaTab>("media");
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<string>(REPORT_REASONS[0]);
  const [reportNote, setReportNote] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  // Reset scroll to the top whenever the panel opens or switches view/contact so the avatar is never clipped.
  useEffect(() => {
    scrollContainerRef.current?.scrollTo({ top: 0 });
  }, [activeConversationId, view]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (confirmAction) setConfirmAction(null);
        else if (isReportOpen) setIsReportOpen(false);
        else if (view !== "main") setView("main");
        else closeContactInfo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [closeContactInfo, confirmAction, isReportOpen, view]);

  if (!activeConversation || !activeConversationId) return null;

  const peer = activeConversation.peer;
  const media = contactInfo?.media ?? [];
  const links = contactInfo?.links ?? [];
  const docs = contactInfo?.docs ?? [];
  const starred = contactInfo?.starred ?? [];
  const isMuted = contactInfo?.isMuted ?? false;
  const isBlockedByMe = contactInfo?.isBlockedByMe ?? false;
  const disappearingHours = contactInfo?.disappearingHours ?? 0;

  const totalSharedCount = media.length + links.length + docs.length;
  const previewMedia = media.slice(0, 4);

  const handleConfirmAction = async () => {
    if (!confirmAction || isBusy) return;
    setIsBusy(true);
    try {
      if (confirmAction === "clear") {
        await clearChat(activeConversationId);
      } else if (confirmAction === "delete") {
        await deleteChat(activeConversationId);
      } else if (confirmAction === "block") {
        await toggleBlockUser(activeConversationId);
      }
      setConfirmAction(null);
    } finally {
      setIsBusy(false);
    }
  };

  const handleReportSubmit = async () => {
    if (isBusy) return;
    const composed = reportNote.trim() ? `${reportReason}: ${reportNote.trim()}` : reportReason;
    setIsBusy(true);
    try {
      const ok = await reportUser(activeConversationId, composed);
      if (ok) {
        setIsReportOpen(false);
        setReportNote("");
        setReportReason(REPORT_REASONS[0]);
      }
    } finally {
      setIsBusy(false);
    }
  };

  const headerTitle =
    view === "media"
      ? "Media, links and docs"
      : view === "starred"
        ? "Starred messages"
        : view === "disappearing"
          ? "Disappearing messages"
          : "Contact info";

  return (
    <aside
      aria-label={headerTitle}
      className={[
        "glass-sidebar fixed inset-0 z-40 flex h-full w-full flex-col overflow-hidden border-l border-border bg-background",
        "md:static md:z-auto md:w-80 md:shrink-0 lg:w-[22rem]",
      ].join(" ")}
    >
      {/* SECTION 1: Header */}
      <header className="glass-header flex shrink-0 items-center gap-3 border-b border-border px-3 py-3">
        <button
          type="button"
          onClick={() => (view === "main" ? closeContactInfo() : setView("main"))}
          aria-label={view === "main" ? "Close contact info" : "Back to contact info"}
          className="flex size-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-white/10 hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
        >
          {view === "main" ? (
            <XIcon className="size-5" />
          ) : (
            <ChevronLeftIcon className="size-5" />
          )}
        </button>
        <h2 className="truncate text-[15px] font-semibold tracking-tight text-foreground">
          {headerTitle}
        </h2>
      </header>

      {/* Scrollable body */}
      <div ref={scrollContainerRef} className="flex-1 overflow-y-auto overscroll-contain">
        {view === "main" ? (
          <div className="divide-y divide-border/70">
            {/* SECTION 2: Contact Profile */}
            <section className="flex shrink-0 flex-col items-center px-6 pb-6 pt-7 text-center">
              <div className="relative mb-3 shrink-0">
                <Avatar className="size-24 ring-2 ring-white/10">
                  <Avatar.Image alt={peer.name} src={peer.avatarUrl} />
                  <Avatar.Fallback className="text-2xl font-semibold">
                    {peer.initials}
                  </Avatar.Fallback>
                </Avatar>
                <span
                  aria-hidden
                  className={[
                    "absolute bottom-1 right-1 size-4 rounded-full border-[3px] border-background",
                    peer.isOnline
                      ? "bg-emerald-400 shadow-[0_0_8px_2px_rgba(52,211,153,0.8)]"
                      : "bg-[#636366]",
                  ].join(" ")}
                />
              </div>

              <h3 className="text-lg font-semibold text-foreground">{peer.name}</h3>
              <p className="mt-0.5 text-xs text-muted">{peer.subtitle}</p>
              <p className="mt-1 text-[11px] font-medium">
                {peer.isOnline ? (
                  <span className="text-emerald-400">Online</span>
                ) : (
                  <span className="text-muted">Offline</span>
                )}
              </p>

              {/* SECTION 3: Quick Actions */}
              <div className="mt-5 flex items-center justify-center gap-4">
                <button
                  type="button"
                  disabled
                  title="Voice calling — coming soon"
                  aria-label="Voice call (coming soon)"
                  className="flex flex-col items-center gap-1.5 opacity-45 cursor-not-allowed"
                >
                  <span className="flex size-11 items-center justify-center rounded-full border border-border bg-surface text-foreground">
                    <PhoneIcon className="size-4.5" aria-hidden />
                  </span>
                  <span className="text-[11px] text-muted">Voice</span>
                </button>

                <button
                  type="button"
                  disabled
                  title="Video calling — coming soon"
                  aria-label="Video call (coming soon)"
                  className="flex flex-col items-center gap-1.5 opacity-45 cursor-not-allowed"
                >
                  <span className="flex size-11 items-center justify-center rounded-full border border-border bg-surface text-foreground">
                    <VideoIcon className="size-4.5" aria-hidden />
                  </span>
                  <span className="text-[11px] text-muted">Video</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setInChatSearchOpen(true);
                    closeContactInfo();
                  }}
                  title="Search in conversation"
                  aria-label="Search in conversation"
                  className="group flex flex-col items-center gap-1.5 focus-visible:outline-none"
                >
                  <span className="flex size-11 items-center justify-center rounded-full border border-border bg-surface text-foreground transition-colors group-hover:border-accent/50 group-hover:bg-accent-soft group-hover:text-accent group-focus-visible:ring-2 group-focus-visible:ring-accent">
                    <SearchIcon className="size-4.5" aria-hidden />
                  </span>
                  <span className="text-[11px] text-muted group-hover:text-foreground">Search</span>
                </button>
              </div>
            </section>

            {/* SECTION 4: Media, links and docs */}
            <section className="px-4 py-4">
              <button
                type="button"
                onClick={() => setView("media")}
                className="flex w-full items-center justify-between gap-2 text-left transition-opacity hover:opacity-85"
              >
                <span className="flex items-center gap-2.5 text-sm font-medium text-foreground">
                  <ImageIcon className="size-4.5 text-muted" aria-hidden />
                  Media, links and docs
                </span>
                <span className="flex items-center gap-1 text-xs tabular-nums text-muted">
                  {isContactInfoLoading ? (
                    <LoaderIcon className="size-3.5 animate-spin text-accent" aria-hidden />
                  ) : (
                    totalSharedCount
                  )}
                  <ChevronRightIcon className="size-4" aria-hidden />
                </span>
              </button>

              {previewMedia.length > 0 ? (
                <div className="mt-3 grid grid-cols-4 gap-1.5">
                  {previewMedia.map((item) => (
                    <button
                      key={item.messageId}
                      type="button"
                      onClick={() => {
                        setMediaTab("media");
                        setView("media");
                      }}
                      className="relative aspect-square overflow-hidden rounded-lg bg-zinc-900 transition-opacity hover:opacity-90"
                    >
                      {item.type === "image" ? (
                        <img
                          src={withTransform(item.url, "q-auto,w-240,f-auto")}
                          alt=""
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-zinc-800 text-zinc-200">
                          <VideoIcon className="size-5" aria-hidden />
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="mt-2.5 text-xs text-muted">
                  {isContactInfoLoading ? "Loading shared items..." : "No shared media yet."}
                </p>
              )}
            </section>

            {/* SECTION 5: Chat Settings */}
            <section className="py-1.5">
              <button
                type="button"
                onClick={() => setView("starred")}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm transition-colors hover:bg-white/6"
              >
                <span className="flex items-center gap-3 text-foreground">
                  <StarIcon className="size-4.5 text-muted" aria-hidden />
                  Starred messages
                </span>
                <span className="flex items-center gap-1 text-xs tabular-nums text-muted">
                  {starred.length > 0 ? starred.length : ""}
                  <ChevronRightIcon className="size-4" aria-hidden />
                </span>
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={isMuted}
                onClick={() => void toggleMuteConversation(activeConversationId)}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm transition-colors hover:bg-white/6"
              >
                <span className="flex items-center gap-3 text-foreground">
                  {isMuted ? (
                    <BellOffIcon className="size-4.5 text-muted" aria-hidden />
                  ) : (
                    <BellIcon className="size-4.5 text-muted" aria-hidden />
                  )}
                  Mute notifications
                </span>
                <span
                  aria-hidden
                  className={[
                    "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors",
                    isMuted ? "bg-accent" : "bg-zinc-600",
                  ].join(" ")}
                >
                  <span
                    className={[
                      "inline-block size-3.5 transform rounded-full bg-white shadow transition-transform",
                      isMuted ? "translate-x-4.5" : "translate-x-1",
                    ].join(" ")}
                  />
                </span>
              </button>

              <button
                type="button"
                onClick={() => setView("disappearing")}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm transition-colors hover:bg-white/6"
              >
                <span className="flex items-center gap-3">
                  <ClockIcon className="size-4.5 shrink-0 text-muted" aria-hidden />
                  <span>
                    <span className="block text-foreground">Disappearing messages</span>
                    <span className="block text-xs text-muted">
                      {getDisappearingLabel(disappearingHours)}
                    </span>
                  </span>
                </span>
                <ChevronRightIcon className="size-4 text-muted" aria-hidden />
              </button>
            </section>

            {/* SECTION 6: Actions */}
            <section className="py-1.5">
              <button
                type="button"
                onClick={() => exportChat(peer.name)}
                className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm text-foreground transition-colors hover:bg-white/6"
              >
                <DownloadIcon className="size-4.5 text-muted" aria-hidden />
                Export chat
              </button>

              <button
                type="button"
                onClick={() => setConfirmAction("clear")}
                className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm text-red-400 transition-colors hover:bg-red-500/10"
              >
                <EraserIcon className="size-4.5" aria-hidden />
                Clear chat
              </button>

              <button
                type="button"
                onClick={() => setConfirmAction("block")}
                className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm text-red-400 transition-colors hover:bg-red-500/10"
              >
                <BanIcon className="size-4.5" aria-hidden />
                {isBlockedByMe ? `Unblock ${peer.name}` : `Block ${peer.name}`}
              </button>

              <button
                type="button"
                onClick={() => setIsReportOpen(true)}
                className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm text-red-400 transition-colors hover:bg-red-500/10"
              >
                <FlagIcon className="size-4.5" aria-hidden />
                Report {peer.name}
              </button>

              <button
                type="button"
                onClick={() => setConfirmAction("delete")}
                className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm text-red-400 transition-colors hover:bg-red-500/10"
              >
                <Trash2Icon className="size-4.5" aria-hidden />
                Delete chat
              </button>
            </section>
          </div>
        ) : null}

        {/* Subview: Media, links and docs */}
        {view === "media" ? (
          <div className="flex flex-col">
            <div className="grid grid-cols-3 border-b border-border text-xs font-medium">
              {(
                [
                  { id: "media", label: `Media (${media.length})` },
                  { id: "links", label: `Links (${links.length})` },
                  { id: "docs", label: `Docs (${docs.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMediaTab(tab.id)}
                  className={[
                    "border-b-2 px-2 py-2.5 transition-colors",
                    mediaTab === tab.id
                      ? "border-accent text-accent"
                      : "border-transparent text-muted hover:text-foreground",
                  ].join(" ")}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="p-3">
              {mediaTab === "media" ? (
                media.length === 0 ? (
                  <p className="py-10 text-center text-xs text-muted">
                    No photos or videos shared yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    {media.map((item) => (
                      <button
                        key={item.messageId}
                        type="button"
                        onClick={() => openMediaViewer(item.messageId)}
                        aria-label={item.type === "video" ? "Open video" : "Open image"}
                        className="group relative aspect-square overflow-hidden rounded-xl bg-zinc-900"
                      >
                        {item.type === "image" ? (
                          <img
                            src={withTransform(item.url, "q-auto,w-320,f-auto")}
                            alt=""
                            className="h-full w-full object-cover transition-transform group-hover:scale-105"
                            loading="lazy"
                          />
                        ) : (
                          <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-zinc-800 text-zinc-200">
                            <VideoIcon className="size-6" aria-hidden />
                            <span className="text-[10px]">Video</span>
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                )
              ) : null}

              {mediaTab === "links" ? (
                links.length === 0 ? (
                  <p className="py-10 text-center text-xs text-muted">No links shared yet.</p>
                ) : (
                  <div className="space-y-2">
                    {links.map((item, idx) => (
                      <a
                        key={`${item.messageId}-${idx}`}
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-start gap-2.5 rounded-xl border border-border bg-surface/60 p-2.5 transition-colors hover:border-accent/40 hover:bg-surface"
                      >
                        <LinkIcon className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium text-accent">{item.url}</p>
                          <p className="mt-0.5 line-clamp-2 text-[11px] text-muted">{item.text}</p>
                          <p className="mt-1 text-[10px] text-zinc-500">
                            {formatReceiptTime(item.createdAt)}
                          </p>
                        </div>
                        <ExternalLinkIcon className="size-3.5 shrink-0 text-muted" aria-hidden />
                      </a>
                    ))}
                  </div>
                )
              ) : null}

              {mediaTab === "docs" ? (
                <div className="flex flex-col items-center gap-2 py-10 text-center text-xs text-muted">
                  <FileTextIcon className="size-7 opacity-50" aria-hidden />
                  <p>No documents shared yet.</p>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* Subview: Starred messages */}
        {view === "starred" ? (
          <div className="space-y-2 p-3">
            {starred.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-12 text-center text-xs text-muted">
                <StarIcon className="size-7 opacity-50" aria-hidden />
                <p>No starred messages in this chat.</p>
                <p className="text-[11px] opacity-75">
                  Right-click (or press and hold) a message and choose Star to save it here.
                </p>
              </div>
            ) : (
              starred.map((item) => {
                const fromMe = String(item.senderId) === String(authUser?._id);
                return (
                  <div
                    key={item.messageId}
                    className="rounded-xl border border-border bg-surface/60 p-3 text-xs"
                  >
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="font-semibold text-accent">
                        {fromMe ? "You" : peer.name}
                      </span>
                      <span className="text-[10px] text-muted">
                        {formatReceiptTime(item.createdAt)}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        onJumpToMessage?.(item.messageId);
                        if (window.innerWidth < 768) closeContactInfo();
                      }}
                      className="block w-full text-left text-foreground hover:opacity-85"
                    >
                      {item.image ? (
                        <img
                          src={withTransform(item.image, "q-auto,w-320,f-auto")}
                          alt=""
                          className="mb-1.5 max-h-28 rounded-lg object-cover"
                        />
                      ) : null}
                      {item.video ? (
                        <span className="mb-1 inline-flex items-center gap-1 text-muted">
                          <VideoIcon className="size-3.5" aria-hidden /> Video
                        </span>
                      ) : null}
                      {item.text ? <p className="line-clamp-3">{item.text}</p> : null}
                    </button>

                    <div className="mt-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() => void toggleStarMessage(item.messageId)}
                        className="text-[11px] text-muted hover:text-red-400"
                      >
                        Unstar
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        ) : null}

        {/* Subview: Disappearing messages */}
        {view === "disappearing" ? (
          <div className="space-y-4 p-4">
            <p className="text-xs leading-relaxed text-muted">
              When turned on, new messages sent in this chat will automatically disappear after the
              selected duration.
            </p>
            <div className="space-y-1.5">
              {DISAPPEARING_OPTIONS.map((opt) => {
                const selected = disappearingHours === opt.hours;
                return (
                  <button
                    key={opt.hours}
                    type="button"
                    onClick={() => void setDisappearingDuration(activeConversationId, opt.hours)}
                    className={[
                      "flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm transition-colors",
                      selected
                        ? "border-accent bg-accent-soft text-accent font-medium"
                        : "border-border bg-surface/50 text-foreground hover:bg-white/6",
                    ].join(" ")}
                  >
                    <span>{opt.label}</span>
                    {selected ? (
                      <span className="size-2.5 rounded-full bg-accent" aria-hidden />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>

      {/* Confirmation dialog for Clear / Block / Delete */}
      {confirmAction ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
          onClick={() => {
            if (!isBusy) setConfirmAction(null);
          }}
        >
          <div
            className="glass-modal w-full max-w-xs rounded-3xl border border-white/12 bg-[#232326] p-5 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-white">
              {confirmAction === "clear"
                ? "Clear this chat?"
                : confirmAction === "delete"
                  ? "Delete this chat?"
                  : isBlockedByMe
                    ? `Unblock ${peer.name}?`
                    : `Block ${peer.name}?`}
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-zinc-400">
              {confirmAction === "clear"
                ? "This removes all messages from your view only. The other participant keeps their copy."
                : confirmAction === "delete"
                  ? "This clears and hides this conversation from your chat list. The other participant keeps their copy."
                  : isBlockedByMe
                    ? `${peer.name} will be able to send you messages again.`
                    : `${peer.name} will no longer be able to send you messages.`}
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={handleConfirmAction}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-red-500/20 px-4 py-2 text-sm font-medium text-red-400 transition-colors hover:bg-red-500/30 disabled:opacity-60"
              >
                {isBusy ? <LoaderIcon className="size-4 animate-spin" aria-hidden /> : null}
                {confirmAction === "clear"
                  ? "Clear chat"
                  : confirmAction === "delete"
                    ? "Delete chat"
                    : isBlockedByMe
                      ? "Unblock"
                      : "Block"}
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setConfirmAction(null)}
                className="w-full rounded-full border border-white/15 px-4 py-2 text-sm font-medium text-zinc-200 transition-colors hover:bg-white/10 disabled:opacity-60"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Report dialog */}
      {isReportOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Report ${peer.name}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
          onClick={() => {
            if (!isBusy) setIsReportOpen(false);
          }}
        >
          <div
            className="glass-modal w-full max-w-sm rounded-3xl border border-white/12 bg-[#232326] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-white">Report {peer.name}</h3>
            <p className="mt-1 text-xs text-zinc-400">
              Select a reason. Reports are saved securely for review.
            </p>

            <div className="mt-4 space-y-1.5">
              {REPORT_REASONS.map((reason) => (
                <button
                  key={reason}
                  type="button"
                  onClick={() => setReportReason(reason)}
                  className={[
                    "flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition-colors",
                    reportReason === reason
                      ? "border-accent bg-accent-soft text-accent font-medium"
                      : "border-white/10 bg-white/4 text-zinc-200 hover:bg-white/8",
                  ].join(" ")}
                >
                  <span>{reason}</span>
                  {reportReason === reason ? (
                    <span className="size-2 rounded-full bg-accent" aria-hidden />
                  ) : null}
                </button>
              ))}
            </div>

            <textarea
              value={reportNote}
              onChange={(e) => setReportNote(e.target.value)}
              placeholder="Additional details (optional)"
              rows={2}
              maxLength={400}
              className="mt-3 w-full resize-none rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-accent focus:outline-none"
            />

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setIsReportOpen(false)}
                className="rounded-full border border-white/15 px-4 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={handleReportSubmit}
                className="inline-flex items-center gap-1.5 rounded-full bg-red-500/20 px-4 py-1.5 text-xs font-medium text-red-400 hover:bg-red-500/30 disabled:opacity-60"
              >
                {isBusy ? <LoaderIcon className="size-3.5 animate-spin" aria-hidden /> : null}
                Submit report
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </aside>
  );
}
