import { Button, TextArea } from "@heroui/react";
import { FilmIcon, ImageIcon, LoaderIcon, SendHorizontalIcon, XIcon } from "lucide-react";
import { useEffect, useRef, type ChangeEvent } from "react";
import useKeyboardSound from "../../hooks/useKeyboardSound";
import { useSelectedConversation } from "../../hooks/useSelectedConversation";
import { useAuthStore } from "../../store/useAuthStore";
import { useChatStore } from "../../store/useChatStore";

export function ChatComposer() {
  const composerText = useChatStore((state) => state.composerText);
  const isSoundEnabled = useChatStore((state) => state.isSoundEnabled);
  const sendMediaMessage = useChatStore((state) => state.sendMediaMessage);
  const isSendingMedia = useChatStore((state) => state.isSendingMedia);
  const sendTextMessage = useChatStore((state) => state.sendTextMessage);
  const setComposerText = useChatStore((state) => state.setComposerText);
  const replyingTo = useChatStore((state) => state.replyingTo);
  const clearReplyingTo = useChatStore((state) => state.clearReplyingTo);
  const contactInfo = useChatStore((state) => state.contactInfo);
  const toggleBlockUser = useChatStore((state) => state.toggleBlockUser);

  const authUser = useAuthStore((state) => state.authUser);
  const { activeConversation, activeConversationId } = useSelectedConversation();
  const { playRandomKeyStrokeSound } = useKeyboardSound();
  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const textAreaRef = useRef<HTMLTextAreaElement | null>(null);

  // Focus the message input automatically whenever the user clicks Reply.
  useEffect(() => {
    if (replyingTo) {
      textAreaRef.current?.focus();
    }
  }, [replyingTo]);

  const playSoundIfEnabled = () => {
    if (isSoundEnabled) playRandomKeyStrokeSound();
  };

  const handleSend = async () => {
    const didSendMessage = await sendTextMessage(activeConversationId);
    if (didSendMessage) playSoundIfEnabled();
  };

  const handleComposerTextChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    setComposerText(event.target.value);
    playSoundIfEnabled();
  };

  const handleMediaPick = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const didSendMessage = await sendMediaMessage({
      conversationId: activeConversationId,
      file,
    });

    if (didSendMessage) playSoundIfEnabled();
  };

  const replySenderName =
    replyingTo && authUser && String(replyingTo.senderId) === String(authUser._id)
      ? "You"
      : activeConversation?.peer.name || "User";

  const isBlockedByMe = contactInfo?.isBlockedByMe ?? false;
  const hasBlockedMe = contactInfo?.hasBlockedMe ?? false;

  if (isBlockedByMe || hasBlockedMe) {
    return (
      <footer className="glass-composer shrink-0 border-t border-border px-4 py-3 text-center">
        <p className="text-xs text-muted">
          {isBlockedByMe
            ? `You blocked ${activeConversation?.peer.name || "this contact"}. Unblock them to send messages.`
            : "You can't send messages to this contact."}
        </p>
        {isBlockedByMe && activeConversationId ? (
          <button
            type="button"
            onClick={() => void toggleBlockUser(activeConversationId)}
            className="mt-2 rounded-full border border-accent/60 px-4 py-1 text-xs font-medium text-accent transition-colors hover:bg-accent-soft"
          >
            Unblock
          </button>
        ) : null}
      </footer>
    );
  }

  return (
    <footer className="glass-composer shrink-0 border-t border-border px-1.5 pb-2 pt-2 sm:px-2">
      {/* Quoted reply preview bar */}
      {replyingTo ? (
        <div className="mx-auto mb-2 flex items-center gap-3 rounded-xl border border-white/10 border-l-[3px] border-l-accent bg-surface/90 px-3 py-2">
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-accent">{replySenderName}</p>
            <p className="flex items-center gap-1.5 truncate text-xs text-muted">
              {replyingTo.image ? (
                <>
                  <ImageIcon className="size-3.5 shrink-0" aria-hidden />
                  <span>{replyingTo.text?.trim() || "Photo"}</span>
                </>
              ) : replyingTo.video ? (
                <>
                  <FilmIcon className="size-3.5 shrink-0" aria-hidden />
                  <span>{replyingTo.text?.trim() || "Video"}</span>
                </>
              ) : (
                <span className="truncate">{replyingTo.text}</span>
              )}
            </p>
          </div>

          {replyingTo.image ? (
            <img
              src={replyingTo.image}
              alt=""
              className="size-10 shrink-0 rounded-lg object-cover"
            />
          ) : null}

          <button
            type="button"
            onClick={clearReplyingTo}
            aria-label="Cancel reply"
            title="Cancel reply"
            className="flex size-7 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-white/10 hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
          >
            <XIcon className="size-4" />
          </button>
        </div>
      ) : null}

      {isSendingMedia ? (
        <div className="mx-auto mb-2 flex max-w-full items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-sm text-muted">
          <LoaderIcon
            className="size-4 shrink-0 animate-spin text-accent"
            strokeWidth={2}
            aria-hidden
          />
          <span className="truncate">Uploading media...</span>
        </div>
      ) : null}

      <div className="mx-auto flex w-full max-w-full items-end gap-1.5 px-0.5 sm:gap-2 sm:px-1">
        <input
          ref={mediaInputRef}
          type="file"
          accept="image/*,video/*"
          className="sr-only"
          disabled={isSendingMedia}
          tabIndex={-1}
          aria-hidden
          onChange={handleMediaPick}
        />
        <Button
          variant="ghost"
          isIconOnly
          isDisabled={isSendingMedia}
          aria-label="Attach image or video"
          className="size-9 shrink-0 touch-manipulation self-end text-accent"
          onPress={() => mediaInputRef.current?.click()}
        >
          <ImageIcon className="size-5 sm:size-6" strokeWidth={2} />
        </Button>
        <TextArea
          ref={textAreaRef}
          fullWidth
          variant="secondary"
          placeholder="Type a message..."
          rows={1}
          value={composerText}
          onChange={handleComposerTextChange}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              void handleSend();
            } else if (event.key === "Escape" && replyingTo) {
              clearReplyingTo();
            }
          }}
          className="flex-1 rounded-full"
        />

        <Button
          variant="primary"
          isIconOnly
          isDisabled={!composerText.trim()}
          aria-label="Send message"
          onPress={handleSend}
        >
          <SendHorizontalIcon className="size-5" />
        </Button>
      </div>
    </footer>
  );
}
