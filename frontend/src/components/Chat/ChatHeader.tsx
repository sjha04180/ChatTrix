import { Avatar, Button } from "@heroui/react";
import {
  ChevronLeftIcon,
  ImageIcon,
  InfoIcon,
  MenuIcon,
  PaletteIcon,
  SearchIcon,
  Volume2Icon,
  VolumeXIcon,
  WavesIcon,
  XIcon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AppLogo } from "../AppLogo";
import { AvatarWithOnlineIndicator } from "./AvatarWithOnlineIndicator";
import { GlassModeToggle } from "../GlassModeToggle";
import { ThemePresetPicker } from "../ThemePresetPicker";
import { ThemeToggle } from "../ThemeToggle";
import { WallpaperPicker } from "../WallpaperPicker";
import { useTheme } from "../../context/theme";
import { useChatStore } from "../../store/useChatStore";
import { useSelectedConversation } from "../../hooks/useSelectedConversation";

export function ChatHeader() {
  const isSoundEnabled = useChatStore((state) => state.isSoundEnabled);
  const setActiveConversationId = useChatStore((state) => state.setActiveConversationId);
  const setSoundEnabled = useChatStore((state) => state.setSoundEnabled);
  const toggleContactInfo = useChatStore((state) => state.toggleContactInfo);
  const openContactInfo = useChatStore((state) => state.openContactInfo);
  const isContactInfoOpen = useChatStore((state) => state.isContactInfoOpen);
  const isInChatSearchOpen = useChatStore((state) => state.isInChatSearchOpen);
  const inChatSearchQuery = useChatStore((state) => state.inChatSearchQuery);
  const setInChatSearchOpen = useChatStore((state) => state.setInChatSearchOpen);
  const setInChatSearchQuery = useChatStore((state) => state.setInChatSearchQuery);

  const { isGlassMode, toggleGlassMode } = useTheme();
  const { activeConversation, isLargeScreen } = useSelectedConversation();

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isWallpaperOpen, setIsWallpaperOpen] = useState(false);
  const [isThemePresetOpen, setIsThemePresetOpen] = useState(false);
  const mobileMenuRef = useRef<HTMLDivElement | null>(null);
  const mobileMenuButtonRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isMobileMenuOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsMobileMenuOpen(false);
      }
    };

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (mobileMenuRef.current?.contains(target)) return;
      if (mobileMenuButtonRef.current?.contains(target)) return;
      setIsMobileMenuOpen(false);
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("touchstart", handlePointerDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("touchstart", handlePointerDown);
    };
  }, [isMobileMenuOpen]);

  const matchCount =
    isInChatSearchOpen && inChatSearchQuery.trim() && activeConversation
      ? activeConversation.messages.filter(
          (m) =>
            !m.isDeletedForEveryone &&
            m.text.toLowerCase().includes(inChatSearchQuery.trim().toLowerCase()),
        ).length
      : null;

  return (
    <div className="sticky top-0 z-20 shrink-0">
      <header className="glass-header relative flex items-center gap-1.5 border-b border-border px-2 py-2 sm:gap-2 sm:px-2.5">
        {activeConversation && !isLargeScreen ? (
          <Button
            variant="ghost"
            size="sm"
            isIconOnly
            className="shrink-0"
            aria-label="Back to chats"
            onPress={() => {
              setIsMobileMenuOpen(false);
              setActiveConversationId(null);
            }}
          >
            <ChevronLeftIcon className="size-6" strokeWidth={2.25} />
          </Button>
        ) : null}

        {activeConversation ? (
          <button
            type="button"
            onClick={() => {
              setIsMobileMenuOpen(false);
              toggleContactInfo();
            }}
            aria-expanded={isContactInfoOpen}
            aria-label={`View contact info for ${activeConversation.peer.name}`}
            title="Contact info"
            className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-1 py-0.5 text-left transition-colors hover:bg-white/6 focus-visible:outline-2 focus-visible:outline-accent"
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
          <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:text-left">
            <AppLogo size={36} className="rounded-[9px]" />
            <div className="min-w-0 flex-1 text-center sm:text-left">
              <p className="truncate text-[13px] font-medium text-muted">Select a conversation</p>
            </div>
          </div>
        )}

        {/* Desktop / tablet inline header controls */}
        <div className="ml-auto hidden shrink-0 items-center justify-end gap-1 sm:flex">
          <WallpaperPicker />
          <GlassModeToggle />
          <ThemePresetPicker />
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

        {/* Mobile hamburger trigger */}
        <div ref={mobileMenuButtonRef} className="ml-auto flex shrink-0 items-center sm:hidden">
          <Button
            variant="ghost"
            size="sm"
            isIconOnly
            className="shrink-0"
            aria-label={isMobileMenuOpen ? "Close menu" : "Open menu"}
            aria-expanded={isMobileMenuOpen}
            aria-haspopup="menu"
            onPress={() => setIsMobileMenuOpen((prev) => !prev)}
          >
            {isMobileMenuOpen ? (
              <XIcon className="size-5.5" strokeWidth={2.2} aria-hidden />
            ) : (
              <MenuIcon className="size-5.5" strokeWidth={2.2} aria-hidden />
            )}
          </Button>
        </div>

        {/* Mobile dropdown menu */}
        {isMobileMenuOpen ? (
          <div
            ref={mobileMenuRef}
            role="menu"
            aria-label="Chat and appearance options"
            className="glass-modal absolute right-2 top-[calc(100%+6px)] z-50 w-64 max-w-[calc(100vw-24px)] origin-top-right overflow-hidden rounded-2xl border border-white/12 bg-[#1f1f23]/95 p-1.5 text-zinc-100 shadow-2xl shadow-black/55 backdrop-blur-xl animate-[menu-pop_140ms_ease-out] sm:hidden"
          >
            {activeConversation ? (
              <>
                <MobileMenuItem
                  icon={<InfoIcon className="size-4" aria-hidden />}
                  label="Contact info"
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    openContactInfo();
                  }}
                />
                <MobileMenuItem
                  icon={<SearchIcon className="size-4" aria-hidden />}
                  label="Search messages"
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    setInChatSearchOpen(true);
                  }}
                />
                <div className="my-1 border-t border-white/10" />
              </>
            ) : null}

            <MobileMenuItem
              icon={<ImageIcon className="size-4" aria-hidden />}
              label="Backdrop"
              onClick={() => {
                setIsMobileMenuOpen(false);
                setIsWallpaperOpen(true);
              }}
            />

            <MobileMenuItem
              icon={<WavesIcon className="size-4" aria-hidden />}
              label="Liquid Glass"
              badge={isGlassMode ? "On" : "Off"}
              badgeActive={isGlassMode}
              onClick={() => toggleGlassMode()}
            />

            <MobileMenuItem
              icon={<PaletteIcon className="size-4" aria-hidden />}
              label="Accent theme"
              onClick={() => {
                setIsMobileMenuOpen(false);
                setIsThemePresetOpen(true);
              }}
            />

            <MobileMenuItem
              icon={
                isSoundEnabled ? (
                  <Volume2Icon className="size-4" aria-hidden />
                ) : (
                  <VolumeXIcon className="size-4" aria-hidden />
                )
              }
              label="Keyboard sounds"
              badge={isSoundEnabled ? "On" : "Off"}
              badgeActive={isSoundEnabled}
              onClick={() => setSoundEnabled(!isSoundEnabled)}
            />

            <div className="mt-1 flex items-center justify-between gap-2 rounded-xl border-t border-white/10 px-3 py-2">
              <span className="text-[13px] font-medium text-zinc-300">Appearance</span>
              <ThemeToggle />
            </div>

            {activeConversation ? (
              <>
                <div className="my-1 border-t border-white/10" />
                <MobileMenuItem
                  icon={<XIcon className="size-4" aria-hidden />}
                  label="Close chat"
                  danger
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    setActiveConversationId(null);
                  }}
                />
              </>
            ) : null}
          </div>
        ) : null}

        {/* Controlled pickers mounted outside the dropdown so closing the menu doesn't unmount them */}
        <WallpaperPicker
          isOpen={isWallpaperOpen}
          onOpenChange={setIsWallpaperOpen}
          hideTrigger
        />
        <ThemePresetPicker
          isOpen={isThemePresetOpen}
          onOpenChange={setIsThemePresetOpen}
          hideTrigger
        />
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

interface MobileMenuItemProps {
  icon: React.ReactNode;
  label: string;
  badge?: string;
  badgeActive?: boolean;
  danger?: boolean;
  onClick: () => void;
}

function MobileMenuItem({
  icon,
  label,
  badge,
  badgeActive = false,
  danger = false,
  onClick,
}: MobileMenuItemProps) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={[
        "flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13.5px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-accent",
        danger
          ? "text-red-400 hover:bg-red-500/15 hover:text-red-300"
          : "text-zinc-100 hover:bg-white/10 hover:text-white",
      ].join(" ")}
    >
      <span className="flex items-center gap-2.5">
        <span className={danger ? "text-red-400" : "text-zinc-400"}>{icon}</span>
        <span>{label}</span>
      </span>
      {badge ? (
        <span
          className={[
            "rounded-full px-2 py-0.5 text-[11px] font-semibold",
            badgeActive ? "bg-accent/25 text-accent" : "bg-white/10 text-zinc-400",
          ].join(" ")}
        >
          {badge}
        </span>
      ) : null}
    </button>
  );
}
