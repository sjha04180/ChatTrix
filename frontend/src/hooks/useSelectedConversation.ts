import { useMediaQuery } from "./useMediaQuery";
import type { MediaMetadata } from "../lib/media";
import { formatMessageTime } from "../lib/util";
import {
  useChatStore,
  type ChatMessage,
  type ChatUser,
  type MessageReaction,
  type MessageReplyTo,
  type MessageStatus,
} from "../store/useChatStore";
import { useAuthStore, type AuthUser } from "../store/useAuthStore";

export interface UIMessage {
  id: string;
  role: "me" | "them";
  text: string;
  time: string;
  imageUrl?: string;
  videoUrl?: string;
  replyTo?: MessageReplyTo;
  reactions: MessageReaction[];
  isForwarded: boolean;
  status: MessageStatus;
  deliveredAt?: string | null;
  readAt?: string | null;
  isDeletedForEveryone: boolean;
  isStarred: boolean;
  isPinned: boolean;
  mediaGroupId: string | null;
  mediaMetadata?: MediaMetadata;
  raw: ChatMessage;
}

export interface ConversationPeer {
  name: string;
  subtitle: string;
  isOnline: boolean;
  avatarUrl: string;
  initials: string;
}

export interface ConversationView {
  id: string;
  peer: ConversationPeer;
  messages: UIMessage[];
}

interface MapUserToConversationInput {
  user: ChatUser;
  messages: ChatMessage[];
  authUser: AuthUser | null;
  onlineUsers: string[];
}

// John Doe -> JD
export function getInitials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .map((namePart) => namePart[0])
    .join("");
}

function mapUserToConversation({
  user,
  messages,
  authUser,
  onlineUsers,
}: MapUserToConversationInput): ConversationView {
  const mappedMessages: UIMessage[] = messages.map((message) => ({
    id: message._id,
    role: String(message.senderId) === String(authUser?._id) ? "me" : "them",
    text: message.text || "",
    time: formatMessageTime(message.createdAt),
    imageUrl: message.image,
    videoUrl: message.video,
    replyTo: message.replyTo,
    reactions: message.reactions ?? [],
    isForwarded: Boolean(message.isForwarded),
    status: message.status ?? "sent",
    deliveredAt: message.deliveredAt ?? null,
    readAt: message.readAt ?? null,
    isDeletedForEveryone: Boolean(message.isDeletedForEveryone),
    isStarred: Boolean(message.isStarred),
    isPinned: Boolean(message.isPinned),
    mediaGroupId: message.mediaGroupId ?? null,
    mediaMetadata: message.mediaMetadata,
    raw: message,
  }));

  return {
    id: user._id,
    peer: {
      name: user.fullName,
      subtitle: user.email,
      isOnline: onlineUsers.includes(user._id),
      avatarUrl: user.profilePic,
      initials: getInitials(user.fullName),
    },
    messages: mappedMessages,
  };
}

export function useSelectedConversation() {
  const activeConversationId = useChatStore((state) => state.activeConversationId);
  const conversations = useChatStore((state) => state.conversations);
  const users = useChatStore((state) => state.users);
  const messages = useChatStore((state) => state.messages);

  const authUser = useAuthStore((state) => state.authUser);
  const onlineUsers = useAuthStore((state) => state.onlineUsers);

  const isLargeScreen = useMediaQuery("(min-width: 1024px)");

  const selectedUser = activeConversationId
    ? users.find((user) => user._id === activeConversationId) ||
      conversations.find((user) => user._id === activeConversationId)
    : null;

  const activeConversation = selectedUser
    ? mapUserToConversation({ user: selectedUser, messages, authUser, onlineUsers })
    : null;

  return {
    activeConversation,
    activeConversationId,
    isLargeScreen,
  };
}
