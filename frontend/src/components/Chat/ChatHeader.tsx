import { Avatar, Button } from "@heroui/react";
import { ChevronLeftIcon, SearchIcon, Volume2Icon, VolumeXIcon, XIcon } from "lucide-react";
import { AppLogo } from "../AppLogo";
import { AvatarWithOnlineIndicator } from "./AvatarWithOnlineIndicator";
import { GlassModeToggle } from "../GlassModeToggle";
import { ThemePresetPicker } from "../ThemePresetPicker";
import { ThemeToggle } from "../ThemeToggle";
import { WallpaperPicker } from "../WallpaperPicker";
import { useChatStore } from "../../store/useChatStore";
import { useSelectedConversation } from "../../hooks/useSelectedConversation";

export function ChatHeader() {
  const isSoundEnabled = useChatStore((state) => state.isSoundEnabled);
  const setActiveConversationId = useChatStore((state) => state.setActiveConversationId);
  const setSoundEnabled = useChatStore((state) => state.setSoundEnabled);
  const toggleContactInfo = useChatStore((state) => state.toggleContactInfo);
  const isContactInfoOpen = useChatStore((state) => state.isContactInfoOpen);
  const isInChatSearchOpen = useChatStore((state) => state.isInChatSearchOpen);
  const inChatSearchQuery = useChatStore((state) => state.inChatSearchQuery);
  const setInChatSearchOpen = useChatStore((state) => state.setInChatSearchOpen);
  const setInChatSearchQuery = useChatStore((state) => state.setInChatSearchQuery);

  const { activeConversation, isLargeScreen } = useSelectedConversation();

  const matchCount =
    isInChatSearchOpen && inChatSearchQuery.trim() && activeConversation
      ? activeConversation.messages.filter(
          (m) =>
            !m.isDeletedForEveryone &&
            m.text.toLowerCase().includes(inChatSearchQuery.trim().toLowerCase()),
        ).length
      : null;

  return (
    <div className="sticky top-0 z-10 shrink-0">
      <header className="glass-header flex flex-wrap items-center gap-1 border-b border-border px-1.5 py-1.5 sm:gap-2 sm:px-2 sm:py-2">
        {activeConversation && !isLargeScreen ? (
          <Button
            variant="ghost"
            size="sm"
            isIconOnly
            className="shrink-0"
            aria-label="Back to chats"
            onPress={() => setActiveConversationId(null)}
          >
            <ChevronLeftIcon className="size-6" strokeWidth={2.25} />
          </Button>
        ) : null}

        {activeConversation ? (
          <button
            type="button"
            onClick={toggleContactInfo}
            aria-expanded={isContactInfoOpen}
            aria-label={`View contact info for ${activeConversation.peer.name}`}
            title="Contact info"
            className="flex min-w-0 flex-1 items-center gap-2 rounded-xl px-1 py-0.5 text-left transition-colors hover:bg-white/6 focus-visible:outline-2 focus-visible:outline-accent"
          >
            <AvatarWithOnlineIndicator isOnline={activeConversation.peer.isOnline ?? false}>
              <Avatar className="size-9 shrink-0">
                <Avatar.Image
                  alt={activeConversation.peer.name}
                  src={activeConversation.peer.avatarUrl}
                />
                <Avatar.Fallback className="text-sm font-medium">
                  {activeConversation.peer.initials}
                </Avatar.Fallback>
              </Avatar>
            </AvatarWithOnlineIndicator>

            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold leading-tight">
                {activeConversation.peer.name}
              </p>
              <p className="truncate text-xs text-muted">
                {activeConversation.peer.isOnline ? (
                  <span className="font-medium text-success">Online</span>
                ) : (
                  "Offline"
                )}
              </p>
            </div>
          </button>
        ) : (
          <div className="flex flex-1 items-center gap-2.5 sm:text-left">
            <AppLogo size={36} className="rounded-[9px]" />
            <div className="flex-1 text-center sm:text-left">
              <p className="truncate text-[13px] font-medium text-muted">Select a conversation</p>
            </div>
          </div>
        )}

        <div className="ml-auto flex max-w-full shrink-0 flex-wrap items-center justify-end gap-0.5 sm:gap-1">
          <div className="hidden min-[400px]:contents">
            <WallpaperPicker />
            <GlassModeToggle />
            <ThemePresetPicker />
          </div>

          <ThemeToggle />

          <Button
            variant="ghost"
            size="sm"
            isIconOnly
            className="shrink-0"
            aria-label={isSoundEnabled ? "Mute keyboard sounds" : "Enable keyboard sounds"}
            aria-pressed={isSoundEnabled}
            onPress={() => setSoundEnabled(!isSoundEnabled)}
          >
            {isSoundEnabled ? (
              <Volume2Icon className="size-5.5" strokeWidth={2} aria-hidden />
            ) : (
              <VolumeXIcon className="size-5.5" strokeWidth={2} aria-hidden />
            )}
          </Button>

          {activeConversation ? (
            <Button
              variant="ghost"
              size="sm"
              isIconOnly
              className="shrink-0"
              aria-label="Close chat"
              onPress={() => setActiveConversationId(null)}
            >
              <XIcon className="size-5.5" strokeWidth={2} aria-hidden />
            </Button>
          ) : null}
        </div>
      </header>

      {/* In-chat message search bar */}
      {activeConversation && isInChatSearchOpen ? (
        <div className="glass-header flex items-center gap-2 border-b border-border px-3 py-2">
          <SearchIcon className="size-4 shrink-0 text-muted" aria-hidden />
          <input
            type="text"
            value={inChatSearchQuery}
            onChange={(e) => setInChatSearchQuery(e.target.value)}
            placeholder="Search messages in this chat..."
            autoFocus
            className="w-full bg-transparent text-xs text-foreground placeholder:text-muted focus:outline-none"
          />
          {matchCount !== null ? (
            <span className="shrink-0 text-[11px] tabular-nums text-muted">
              {matchCount} {matchCount === 1 ? "match" : "matches"}
            </span>
          ) : null}
          <button
            type="button"
            onClick={() => setInChatSearchOpen(false)}
            aria-label="Close search"
            className="flex size-6 shrink-0 items-center justify-center rounded-full text-muted hover:bg-white/10 hover:text-foreground"
          >
            <XIcon className="size-3.5" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
