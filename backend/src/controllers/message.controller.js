import mongoose from "mongoose";
import User from "../models/user.model.js";
import Message from "../models/message.model.js";
import { hasImageKitConfig, uploadChatMedia } from "../lib/imagekit.js";
import {
  emitToUser,
  emitToUsers,
  getReceiverSocketIds,
  markConversationMessagesRead,
} from "../lib/socket.js";

const DELETED_PLACEHOLDER = "This message was deleted.";
const VALID_DISAPPEARING_HOURS = new Set([0, 24, 168, 2160]);
const URL_REGEX = /https?:\/\/[^\s<>"']+/gi;

function isParticipant(message, userId) {
  const uid = String(userId);
  return String(message.senderId) === uid || String(message.receiverId) === uid;
}

function getMessagePreviewText(message) {
  if (message.isDeletedForEveryone) return DELETED_PLACEHOLDER;
  if (message.text?.trim()) return message.text.trim().slice(0, 140);
  if (message.image) return "Photo";
  if (message.video) return "Video";
  return "";
}

function getMessageType(message) {
  if (message.image) return "image";
  if (message.video) return "video";
  return "text";
}

function notExpiredFilter() {
  return {
    $or: [{ expiresAt: null }, { expiresAt: { $exists: false } }, { expiresAt: { $gt: new Date() } }],
  };
}

function extractUrls(text) {
  if (!text) return [];
  return text.match(URL_REGEX) ?? [];
}

function serializeReaction(reaction) {
  const userObj =
    reaction.userId && typeof reaction.userId === "object" && reaction.userId._id
      ? reaction.userId
      : null;

  return {
    userId: userObj ? String(userObj._id) : String(reaction.userId),
    emoji: reaction.emoji,
    userName: userObj?.fullName,
    profilePic: userObj?.profilePic,
  };
}

function formatMessageDoc(doc, deletedMessageIdSet = new Set(), viewerUserId = null) {
  const plain = typeof doc.toObject === "function" ? doc.toObject() : { ...doc };

  // Compute per-user star state without leaking other users' arrays
  const starredBy = Array.isArray(plain.starredBy) ? plain.starredBy : [];
  if (viewerUserId) {
    plain.isStarred = starredBy.some((id) => String(id) === String(viewerUserId));
  } else {
    plain.isStarred = false;
  }

  // Never expose private per-user preference lists
  delete plain.deletedFor;
  delete plain.starredBy;

  if (plain.isDeletedForEveryone) {
    plain.text = "";
    plain.image = undefined;
    plain.video = undefined;
    plain.reactions = [];
    plain.isStarred = false;
    plain.isPinned = false;
    plain.pinnedBy = null;
    plain.pinnedAt = null;
    plain.mediaGroupId = null;
    plain.mediaMetadata = undefined;
  } else {
    plain.reactions = Array.isArray(plain.reactions)
      ? plain.reactions.map(serializeReaction)
      : [];
  }

  if (plain.replyTo?.messageId && deletedMessageIdSet.has(String(plain.replyTo.messageId))) {
    plain.replyTo = {
      ...plain.replyTo,
      content: DELETED_PLACEHOLDER,
      messageType: "text",
    };
  }

  return plain;
}

function getDisappearingDuration(userDoc, partnerId) {
  const entry = userDoc?.disappearingSettings?.find(
    (s) => String(s.partnerId) === String(partnerId),
  );
  return entry?.durationHours ?? 0;
}

const PUBLIC_USER_PROJECTION = "-clerkId -blockedUsers -mutedConversations -disappearingSettings -reports";

export async function getUsersForSidebar(req, res) {
  try {
    const loggedInUserId = req.user._id;
    const filteredUsers = await User.find({ _id: { $ne: loggedInUserId } }).select(
      PUBLIC_USER_PROJECTION,
    );
    res.status(200).json(filteredUsers);
  } catch (error) {
    console.error("Error in getUsersForSidebar:", error.message);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function getConversationsForSidebar(req, res) {
  try {
    const loggedInUserId = req.user._id;

    const conversations = await Message.aggregate([
      {
        $match: {
          $or: [{ senderId: loggedInUserId }, { receiverId: loggedInUserId }],
          deletedFor: { $ne: loggedInUserId },
          ...notExpiredFilter(),
        },
      },
      {
        $group: {
          _id: { $cond: [{ $eq: ["$senderId", loggedInUserId] }, "$receiverId", "$senderId"] },
          lastMessageAt: { $max: "$createdAt" },
        },
      },
      { $sort: { lastMessageAt: -1 } },
      { $lookup: { from: "users", localField: "_id", foreignField: "_id", as: "user" } },
      { $replaceRoot: { newRoot: { $first: "$user" } } },
      {
        $project: {
          clerkId: 0,
          blockedUsers: 0,
          mutedConversations: 0,
          disappearingSettings: 0,
          reports: 0,
        },
      },
    ]);

    res.status(200).json(conversations);
  } catch (error) {
    console.error("Error in getConversationsForSidebar:", error.message);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function getMessages(req, res) {
  try {
    const { id: userToChatId } = req.params;
    const myId = req.user._id;

    if (!mongoose.Types.ObjectId.isValid(userToChatId)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    const messages = await Message.find({
      $and: [
        {
          $or: [
            { senderId: myId, receiverId: userToChatId },
            { senderId: userToChatId, receiverId: myId },
          ],
        },
        { deletedFor: { $ne: myId } },
        notExpiredFilter(),
      ],
    })
      .sort({ createdAt: 1 })
      .populate("reactions.userId", "fullName profilePic");

    const replyIds = messages
      .map((m) => m.replyTo?.messageId)
      .filter((id) => id && mongoose.Types.ObjectId.isValid(id));

    const deletedReplySet = new Set();
    if (replyIds.length > 0) {
      const deletedReplies = await Message.find({
        _id: { $in: replyIds },
        isDeletedForEveryone: true,
      }).select("_id");
      for (const r of deletedReplies) {
        deletedReplySet.add(String(r._id));
      }
    }

    res.status(200).json(messages.map((m) => formatMessageDoc(m, deletedReplySet, myId)));
  } catch (error) {
    console.error("Error in getMessages:", error.message);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function sendMessage(req, res) {
  try {
    const { text, replyToMessageId, mediaGroupId, mediaMetadata: rawMediaMetadata } = req.body ?? {};
    const { id: receiverId } = req.params;
    const senderId = req.user._id;

    if (!mongoose.Types.ObjectId.isValid(receiverId)) {
      return res.status(400).json({ message: "Invalid receiver ID" });
    }

    const [sender, receiver] = await Promise.all([
      User.findById(senderId).select("blockedUsers disappearingSettings"),
      User.findById(receiverId).select("blockedUsers disappearingSettings"),
    ]);

    if (!receiver) {
      return res.status(404).json({ message: "Recipient not found" });
    }

    // Enforce blocking both ways
    if (sender?.blockedUsers?.some((id) => String(id) === String(receiverId))) {
      return res.status(403).json({ message: "Unblock this contact to send messages" });
    }
    if (receiver.blockedUsers?.some((id) => String(id) === String(senderId))) {
      return res.status(403).json({ message: "You cannot send messages to this user" });
    }

    let imageUrl;
    let videoUrl;
    let mediaMetadata;

    if (req.file) {
      if (!hasImageKitConfig()) {
        return res.status(500).json({ message: "Media upload is not configured" });
      }

      const uploaded = await uploadChatMedia(req.file);
      const url = typeof uploaded === "string" ? uploaded : uploaded.url;
      if (req.file.mimetype.startsWith("video/")) videoUrl = url;
      else imageUrl = url;

      let parsedClientMeta = {};
      if (typeof rawMediaMetadata === "string" && rawMediaMetadata.trim()) {
        try {
          const parsed = JSON.parse(rawMediaMetadata);
          if (parsed && typeof parsed === "object") parsedClientMeta = parsed;
        } catch {
          // Ignore malformed client metadata; server-derived fields remain intact.
        }
      }

      const toFiniteNumber = (value) =>
        typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;

      mediaMetadata = {
        fileName: req.file.originalname?.slice(0, 200) || undefined,
        mimeType: req.file.mimetype || undefined,
        size: typeof req.file.size === "number" ? req.file.size : undefined,
        width:
          toFiniteNumber(typeof uploaded === "object" ? uploaded.width : undefined) ??
          toFiniteNumber(parsedClientMeta.width),
        height:
          toFiniteNumber(typeof uploaded === "object" ? uploaded.height : undefined) ??
          toFiniteNumber(parsedClientMeta.height),
        duration: toFiniteNumber(parsedClientMeta.duration),
      };
    }

    const cleanMediaGroupId =
      req.file && typeof mediaGroupId === "string" && mediaGroupId.trim()
        ? mediaGroupId.trim().slice(0, 100)
        : null;

    const trimmedText = typeof text === "string" ? text.trim() : "";
    if (!trimmedText && !imageUrl && !videoUrl) {
      return res.status(400).json({ message: "Message cannot be empty" });
    }

    let replyTo;
    if (replyToMessageId) {
      if (!mongoose.Types.ObjectId.isValid(replyToMessageId)) {
        return res.status(400).json({ message: "Invalid reply target" });
      }

      const target = await Message.findById(replyToMessageId).populate("senderId", "fullName");
      if (!target) {
        return res.status(404).json({ message: "Replied message not found" });
      }

      const belongsToConversation =
        (String(target.senderId?._id ?? target.senderId) === String(senderId) &&
          String(target.receiverId) === String(receiverId)) ||
        (String(target.senderId?._id ?? target.senderId) === String(receiverId) &&
          String(target.receiverId) === String(senderId));

      if (!belongsToConversation) {
        return res.status(403).json({ message: "Cannot reply to a message from another chat" });
      }

      const targetSenderId = String(target.senderId?._id ?? target.senderId);
      const targetSenderName = target.senderId?.fullName || "User";

      replyTo = {
        messageId: target._id,
        senderId: targetSenderId,
        senderName: targetSenderName,
        content: getMessagePreviewText(target),
        messageType: target.isDeletedForEveryone ? "text" : getMessageType(target),
      };
    }

    const isReceiverOnline = getReceiverSocketIds(receiverId).length > 0;
    const now = new Date();

    const disappearingHours = getDisappearingDuration(sender, receiverId);
    const expiresAt =
      disappearingHours > 0
        ? new Date(now.getTime() + disappearingHours * 60 * 60 * 1000)
        : null;

    const newMessage = new Message({
      senderId,
      receiverId,
      text: trimmedText || undefined,
      image: imageUrl,
      video: videoUrl,
      mediaGroupId: cleanMediaGroupId,
      mediaMetadata,
      replyTo,
      status: isReceiverOnline ? "delivered" : "sent",
      deliveredAt: isReceiverOnline ? now : null,
      readAt: null,
      expiresAt,
    });

    await newMessage.save();

    const senderPayload = formatMessageDoc(newMessage, new Set(), senderId);
    const receiverPayload = formatMessageDoc(newMessage, new Set(), receiverId);

    emitToUser(senderId, "message:sent", {
      messageId: String(newMessage._id),
      status: senderPayload.status,
      deliveredAt: senderPayload.deliveredAt,
      createdAt: senderPayload.createdAt,
    });

    if (isReceiverOnline) {
      emitToUser(receiverId, "newMessage", receiverPayload);
      emitToUser(senderId, "message:delivered", {
        messageIds: [String(newMessage._id)],
        receiverId: String(receiverId),
        deliveredAt: now.toISOString(),
      });
    }

    res.status(201).json(senderPayload);
  } catch (error) {
    console.error("Error in sendMessage:", error.message);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function markMessagesRead(req, res) {
  try {
    const { id: partnerId } = req.params;
    const myId = req.user._id;

    if (!mongoose.Types.ObjectId.isValid(partnerId)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    const result = await markConversationMessagesRead(String(myId), String(partnerId));
    res.status(200).json(result ?? { messageIds: [], readAt: null });
  } catch (error) {
    console.error("Error in markMessagesRead:", error.message);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function getMessageInfo(req, res) {
  try {
    const { id: messageId } = req.params;
    const myId = req.user._id;

    if (!mongoose.Types.ObjectId.isValid(messageId)) {
      return res.status(400).json({ message: "Invalid message ID" });
    }

    const message = await Message.findById(messageId).populate(
      "reactions.userId",
      "fullName profilePic",
    );

    if (!message) {
      return res.status(404).json({ message: "Message not found" });
    }

    if (!isParticipant(message, myId)) {
      return res.status(403).json({ message: "Forbidden" });
    }

    if (message.deletedFor.some((uid) => String(uid) === String(myId))) {
      return res.status(404).json({ message: "Message not found" });
    }

    res.status(200).json({
      message: formatMessageDoc(message, new Set(), myId),
      sentAt: message.createdAt,
      deliveredAt: message.deliveredAt,
      readAt: message.readAt,
      status: message.status,
    });
  } catch (error) {
    console.error("Error in getMessageInfo:", error.message);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function toggleStarMessage(req, res) {
  try {
    const { id: messageId } = req.params;
    const myId = req.user._id;

    if (!mongoose.Types.ObjectId.isValid(messageId)) {
      return res.status(400).json({ message: "Invalid message ID" });
    }

    const message = await Message.findById(messageId);
    if (!message) {
      return res.status(404).json({ message: "Message not found" });
    }

    if (!isParticipant(message, myId)) {
      return res.status(403).json({ message: "Forbidden" });
    }

    if (message.isDeletedForEveryone) {
      return res.status(400).json({ message: "Cannot star a deleted message" });
    }

    const alreadyStarred = message.starredBy.some((id) => String(id) === String(myId));
    if (alreadyStarred) {
      message.starredBy = message.starredBy.filter((id) => String(id) !== String(myId));
    } else {
      message.starredBy.push(myId);
    }

    await message.save();
    const isStarred = !alreadyStarred;

    emitToUser(myId, "message:starred", {
      messageId: String(message._id),
      isStarred,
    });

    res.status(200).json({ messageId: String(message._id), isStarred });
  } catch (error) {
    console.error("Error in toggleStarMessage:", error.message);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function togglePinMessage(req, res) {
  try {
    const { id: messageId } = req.params;
    const myId = req.user._id;

    if (!mongoose.Types.ObjectId.isValid(messageId)) {
      return res.status(400).json({ message: "Invalid message ID" });
    }

    const message = await Message.findById(messageId);
    if (!message) {
      return res.status(404).json({ message: "Message not found" });
    }

    if (!isParticipant(message, myId)) {
      return res.status(403).json({ message: "Forbidden" });
    }

    if (message.isDeletedForEveryone) {
      return res.status(400).json({ message: "Cannot pin a deleted message" });
    }

    const nextPinned = !message.isPinned;
    message.isPinned = nextPinned;
    message.pinnedBy = nextPinned ? myId : null;
    message.pinnedAt = nextPinned ? new Date() : null;

    await message.save();

    const payload = {
      messageId: String(message._id),
      isPinned: message.isPinned,
      pinnedBy: message.pinnedBy ? String(message.pinnedBy) : null,
      pinnedAt: message.pinnedAt ? message.pinnedAt.toISOString() : null,
    };

    emitToUsers([message.senderId, message.receiverId], "message:pinned", payload);

    res.status(200).json(payload);
  } catch (error) {
    console.error("Error in togglePinMessage:", error.message);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function reactToMessage(req, res) {
  try {
    const { id: messageId } = req.params;
    const { emoji } = req.body ?? {};
    const myId = req.user._id;

    if (!mongoose.Types.ObjectId.isValid(messageId)) {
      return res.status(400).json({ message: "Invalid message ID" });
    }

    const cleanEmoji = typeof emoji === "string" ? emoji.trim() : "";
    if (!cleanEmoji || cleanEmoji.length > 16) {
      return res.status(400).json({ message: "Valid emoji is required" });
    }

    const message = await Message.findById(messageId);
    if (!message) {
      return res.status(404).json({ message: "Message not found" });
    }

    if (!isParticipant(message, myId)) {
      return res.status(403).json({ message: "Forbidden" });
    }

    if (message.isDeletedForEveryone) {
      return res.status(400).json({ message: "Cannot react to a deleted message" });
    }

    const existingIndex = message.reactions.findIndex(
      (r) => String(r.userId) === String(myId),
    );

    let removedEmoji = null;
    if (existingIndex !== -1) {
      if (message.reactions[existingIndex].emoji === cleanEmoji) {
        removedEmoji = message.reactions[existingIndex].emoji;
        message.reactions.splice(existingIndex, 1);
      } else {
        message.reactions[existingIndex].emoji = cleanEmoji;
      }
    } else {
      message.reactions.push({ userId: myId, emoji: cleanEmoji });
    }

    await message.save();
    await message.populate("reactions.userId", "fullName profilePic");

    const reactions = message.reactions.map(serializeReaction);
    const participants = [message.senderId, message.receiverId];

    if (removedEmoji) {
      emitToUsers(participants, "message:reactionRemoved", {
        messageId: String(message._id),
        userId: String(myId),
        emoji: removedEmoji,
        reactions,
      });
    } else {
      emitToUsers(participants, "message:reactionUpdated", {
        messageId: String(message._id),
        userId: String(myId),
        emoji: cleanEmoji,
        reactions,
      });
    }

    res.status(200).json({ messageId: String(message._id), reactions });
  } catch (error) {
    console.error("Error in reactToMessage:", error.message);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function forwardMessages(req, res) {
  try {
    const { messageIds, recipientIds } = req.body ?? {};
    const senderId = req.user._id;

    if (!Array.isArray(messageIds) || messageIds.length === 0) {
      return res.status(400).json({ message: "Select at least one message to forward" });
    }

    if (!Array.isArray(recipientIds) || recipientIds.length === 0) {
      return res.status(400).json({ message: "Select at least one recipient" });
    }

    const validMessageIds = [...new Set(messageIds)].filter((id) =>
      mongoose.Types.ObjectId.isValid(id),
    );
    const validRecipientIds = [...new Set(recipientIds)].filter(
      (id) => mongoose.Types.ObjectId.isValid(id) && String(id) !== String(senderId),
    );

    if (validMessageIds.length === 0 || validRecipientIds.length === 0) {
      return res.status(400).json({ message: "Invalid message or recipient IDs" });
    }

    const sourceMessages = await Message.find({
      _id: { $in: validMessageIds },
      $or: [{ senderId }, { receiverId: senderId }],
      isDeletedForEveryone: { $ne: true },
      deletedFor: { $ne: senderId },
    }).sort({ createdAt: 1 });

    if (sourceMessages.length === 0) {
      return res.status(404).json({ message: "No valid messages found to forward" });
    }

    const [sender, recipients] = await Promise.all([
      User.findById(senderId).select("blockedUsers disappearingSettings"),
      User.find({ _id: { $in: validRecipientIds } }).select("_id blockedUsers"),
    ]);

    const allowedRecipients = recipients.filter((r) => {
      const iBlocked = sender?.blockedUsers?.some((id) => String(id) === String(r._id));
      const theyBlocked = r.blockedUsers?.some((id) => String(id) === String(senderId));
      return !iBlocked && !theyBlocked;
    });

    if (allowedRecipients.length === 0) {
      return res.status(403).json({ message: "Cannot forward messages to blocked users" });
    }

    const createdForActive = [];

    for (const recipient of allowedRecipients) {
      const recipientId = recipient._id;
      const isReceiverOnline = getReceiverSocketIds(recipientId).length > 0;
      const disappearingHours = getDisappearingDuration(sender, recipientId);

      for (const source of sourceMessages) {
        const now = new Date();
        const expiresAt =
          disappearingHours > 0
            ? new Date(now.getTime() + disappearingHours * 60 * 60 * 1000)
            : null;

        const forwarded = new Message({
          senderId,
          receiverId: recipientId,
          text: source.text || undefined,
          image: source.image || undefined,
          video: source.video || undefined,
          isForwarded: true,
          forwardedFromMessageId: source._id,
          originalSenderId: source.originalSenderId ?? source.senderId,
          status: isReceiverOnline ? "delivered" : "sent",
          deliveredAt: isReceiverOnline ? now : null,
          readAt: null,
          expiresAt,
        });

        await forwarded.save();
        const senderPayload = formatMessageDoc(forwarded, new Set(), senderId);
        const receiverPayload = formatMessageDoc(forwarded, new Set(), recipientId);
        createdForActive.push(senderPayload);

        emitToUser(senderId, "message:sent", {
          messageId: String(forwarded._id),
          status: senderPayload.status,
          deliveredAt: senderPayload.deliveredAt,
          createdAt: senderPayload.createdAt,
        });

        if (isReceiverOnline) {
          emitToUser(recipientId, "newMessage", receiverPayload);
          emitToUser(senderId, "message:delivered", {
            messageIds: [String(forwarded._id)],
            receiverId: String(recipientId),
            deliveredAt: now.toISOString(),
          });
        }
      }
    }

    res.status(201).json({
      forwardedCount: createdForActive.length,
      messages: createdForActive,
    });
  } catch (error) {
    console.error("Error in forwardMessages:", error.message);
    res.status(500).json({ message: "Internal server error" });
  }
}

async function performDeleteMessages(userId, messageIds, mode) {
  const validIds = [...new Set(messageIds)].filter((id) => mongoose.Types.ObjectId.isValid(id));
  if (validIds.length === 0) {
    return { status: 400, body: { message: "No valid message IDs provided" } };
  }

  const messages = await Message.find({ _id: { $in: validIds } });
  if (messages.length === 0) {
    return { status: 404, body: { message: "Messages not found" } };
  }

  for (const msg of messages) {
    if (!isParticipant(msg, userId)) {
      return { status: 403, body: { message: "Not authorized to delete this message" } };
    }
  }

  if (mode === "everyone") {
    const unauthorized = messages.some((msg) => String(msg.senderId) !== String(userId));
    if (unauthorized) {
      return {
        status: 403,
        body: { message: "Only the sender can delete a message for everyone" },
      };
    }

    const now = new Date();
    const targetIds = messages.map((m) => m._id);

    await Message.updateMany(
      { _id: { $in: targetIds } },
      {
        $set: {
          isDeletedForEveryone: true,
          deletedForEveryoneAt: now,
          text: "",
          reactions: [],
          starredBy: [],
          isPinned: false,
          pinnedBy: null,
          pinnedAt: null,
          mediaGroupId: null,
        },
        $unset: { image: "", video: "", mediaMetadata: "" },
      },
    );

    const affectedUsers = new Set();
    for (const msg of messages) {
      affectedUsers.add(String(msg.senderId));
      affectedUsers.add(String(msg.receiverId));
    }

    emitToUsers([...affectedUsers], "message:deleted", {
      messageIds: targetIds.map((id) => String(id)),
      mode: "everyone",
      deletedAt: now.toISOString(),
    });

    return {
      status: 200,
      body: {
        messageIds: targetIds.map((id) => String(id)),
        mode: "everyone",
        deletedAt: now.toISOString(),
      },
    };
  }

  const targetIds = messages.map((m) => m._id);
  await Message.updateMany(
    { _id: { $in: targetIds } },
    { $addToSet: { deletedFor: userId } },
  );

  emitToUser(userId, "message:deleted", {
    messageIds: targetIds.map((id) => String(id)),
    mode: "me",
  });

  return {
    status: 200,
    body: {
      messageIds: targetIds.map((id) => String(id)),
      mode: "me",
    },
  };
}

export async function deleteMessage(req, res) {
  try {
    const { id: messageId } = req.params;
    const mode = req.body?.mode ?? req.query?.mode ?? "me";

    if (mode !== "me" && mode !== "everyone") {
      return res.status(400).json({ message: "Delete mode must be 'me' or 'everyone'" });
    }

    const result = await performDeleteMessages(req.user._id, [messageId], mode);
    res.status(result.status).json(result.body);
  } catch (error) {
    console.error("Error in deleteMessage:", error.message);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function deleteMessagesBulk(req, res) {
  try {
    const { messageIds, mode = "me" } = req.body ?? {};

    if (!Array.isArray(messageIds) || messageIds.length === 0) {
      return res.status(400).json({ message: "Select at least one message to delete" });
    }

    if (mode !== "me" && mode !== "everyone") {
      return res.status(400).json({ message: "Delete mode must be 'me' or 'everyone'" });
    }

    const result = await performDeleteMessages(req.user._id, messageIds, mode);
    res.status(result.status).json(result.body);
  } catch (error) {
    console.error("Error in deleteMessagesBulk:", error.message);
    res.status(500).json({ message: "Internal server error" });
  }
}

// --- Contact Info & Conversation Settings ---

export async function getContactInfo(req, res) {
  try {
    const { id: partnerId } = req.params;
    const myId = req.user._id;

    if (!mongoose.Types.ObjectId.isValid(partnerId)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    const [me, partner] = await Promise.all([
      User.findById(myId).select("blockedUsers mutedConversations disappearingSettings"),
      User.findById(partnerId).select("fullName email profilePic blockedUsers createdAt"),
    ]);

    if (!partner) {
      return res.status(404).json({ message: "Contact not found" });
    }

    const messages = await Message.find({
      $and: [
        {
          $or: [
            { senderId: myId, receiverId: partnerId },
            { senderId: partnerId, receiverId: myId },
          ],
        },
        { deletedFor: { $ne: myId } },
        { isDeletedForEveryone: { $ne: true } },
        notExpiredFilter(),
      ],
    })
      .sort({ createdAt: -1 })
      .select("text image video senderId starredBy createdAt");

    const media = [];
    const links = [];
    const starred = [];

    for (const msg of messages) {
      if (msg.image || msg.video) {
        media.push({
          messageId: String(msg._id),
          type: msg.image ? "image" : "video",
          url: msg.image || msg.video,
          createdAt: msg.createdAt,
        });
      }

      if (msg.text) {
        const urls = extractUrls(msg.text);
        for (const url of urls) {
          links.push({
            messageId: String(msg._id),
            url,
            text: msg.text,
            createdAt: msg.createdAt,
          });
        }
      }

      if (msg.starredBy?.some((id) => String(id) === String(myId))) {
        starred.push({
          messageId: String(msg._id),
          senderId: String(msg.senderId),
          text: msg.text || "",
          image: msg.image,
          video: msg.video,
          createdAt: msg.createdAt,
        });
      }
    }

    res.status(200).json({
      contact: {
        _id: String(partner._id),
        fullName: partner.fullName,
        email: partner.email,
        profilePic: partner.profilePic,
        createdAt: partner.createdAt,
      },
      media,
      links,
      docs: [],
      starred,
      isMuted: Boolean(me?.mutedConversations?.some((id) => String(id) === String(partnerId))),
      isBlockedByMe: Boolean(me?.blockedUsers?.some((id) => String(id) === String(partnerId))),
      hasBlockedMe: Boolean(partner.blockedUsers?.some((id) => String(id) === String(myId))),
      disappearingHours: getDisappearingDuration(me, partnerId),
    });
  } catch (error) {
    console.error("Error in getContactInfo:", error.message);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function toggleMuteConversation(req, res) {
  try {
    const { id: partnerId } = req.params;
    const myId = req.user._id;

    if (!mongoose.Types.ObjectId.isValid(partnerId)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    const me = await User.findById(myId).select("mutedConversations");
    const isCurrentlyMuted = me.mutedConversations.some((id) => String(id) === String(partnerId));

    if (isCurrentlyMuted) {
      await User.findByIdAndUpdate(myId, { $pull: { mutedConversations: partnerId } });
    } else {
      await User.findByIdAndUpdate(myId, { $addToSet: { mutedConversations: partnerId } });
    }

    res.status(200).json({ partnerId: String(partnerId), isMuted: !isCurrentlyMuted });
  } catch (error) {
    console.error("Error in toggleMuteConversation:", error.message);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function setDisappearingMessages(req, res) {
  try {
    const { id: partnerId } = req.params;
    const durationHours = Number(req.body?.durationHours ?? 0);
    const myId = req.user._id;

    if (!mongoose.Types.ObjectId.isValid(partnerId)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    if (!VALID_DISAPPEARING_HOURS.has(durationHours)) {
      return res.status(400).json({ message: "Invalid disappearing message duration" });
    }

    const updateUserSetting = async (ownerId, targetPartnerId) => {
      await User.findByIdAndUpdate(ownerId, {
        $pull: { disappearingSettings: { partnerId: targetPartnerId } },
      });
      if (durationHours > 0) {
        await User.findByIdAndUpdate(ownerId, {
          $push: { disappearingSettings: { partnerId: targetPartnerId, durationHours } },
        });
      }
    };

    await Promise.all([
      updateUserSetting(myId, partnerId),
      updateUserSetting(partnerId, myId),
    ]);

    emitToUsers([myId, partnerId], "conversation:disappearingUpdated", {
      userIds: [String(myId), String(partnerId)],
      durationHours,
    });

    res.status(200).json({ partnerId: String(partnerId), durationHours });
  } catch (error) {
    console.error("Error in setDisappearingMessages:", error.message);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function clearChatForMe(req, res) {
  try {
    const { id: partnerId } = req.params;
    const myId = req.user._id;

    if (!mongoose.Types.ObjectId.isValid(partnerId)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    await Message.updateMany(
      {
        $or: [
          { senderId: myId, receiverId: partnerId },
          { senderId: partnerId, receiverId: myId },
        ],
      },
      { $addToSet: { deletedFor: myId } },
    );

    res.status(200).json({ cleared: true, partnerId: String(partnerId) });
  } catch (error) {
    console.error("Error in clearChatForMe:", error.message);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function toggleBlockUser(req, res) {
  try {
    const { id: targetUserId } = req.params;
    const myId = req.user._id;

    if (!mongoose.Types.ObjectId.isValid(targetUserId) || String(targetUserId) === String(myId)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    const me = await User.findById(myId).select("blockedUsers");
    const isBlocked = me.blockedUsers.some((id) => String(id) === String(targetUserId));

    if (isBlocked) {
      await User.findByIdAndUpdate(myId, { $pull: { blockedUsers: targetUserId } });
    } else {
      await User.findByIdAndUpdate(myId, { $addToSet: { blockedUsers: targetUserId } });
    }

    emitToUser(targetUserId, "conversation:blockUpdated", {
      byUserId: String(myId),
      blocked: !isBlocked,
    });

    res.status(200).json({ targetUserId: String(targetUserId), isBlockedByMe: !isBlocked });
  } catch (error) {
    console.error("Error in toggleBlockUser:", error.message);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function reportUser(req, res) {
  try {
    const { id: targetUserId } = req.params;
    const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
    const myId = req.user._id;

    if (!mongoose.Types.ObjectId.isValid(targetUserId) || String(targetUserId) === String(myId)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    if (!reason) {
      return res.status(400).json({ message: "Please provide a reason for reporting" });
    }

    await User.findByIdAndUpdate(myId, {
      $push: {
        reports: {
          reportedUserId: targetUserId,
          reason: reason.slice(0, 500),
          createdAt: new Date(),
        },
      },
    });

    res.status(201).json({ reported: true });
  } catch (error) {
    console.error("Error in reportUser:", error.message);
    res.status(500).json({ message: "Internal server error" });
  }
}
