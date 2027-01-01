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

function formatMessageDoc(doc, deletedMessageIdSet = new Set()) {
  const plain = typeof doc.toObject === "function" ? doc.toObject() : { ...doc };

  // Never expose other users' delete-for-me preferences
  delete plain.deletedFor;

  if (plain.isDeletedForEveryone) {
    plain.text = "";
    plain.image = undefined;
    plain.video = undefined;
    plain.reactions = [];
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

export async function getUsersForSidebar(req, res) {
  try {
    const loggedInUserId = req.user._id;
    const filteredUsers = await User.find({ _id: { $ne: loggedInUserId } }).select("-clerkId");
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
      { $project: { clerkId: 0 } },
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
      $or: [
        { senderId: myId, receiverId: userToChatId },
        { senderId: userToChatId, receiverId: myId },
      ],
      deletedFor: { $ne: myId },
    })
      .sort({ createdAt: 1 })
      .populate("reactions.userId", "fullName profilePic");

    // Check if any replied-to message has been deleted for everyone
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

    res.status(200).json(messages.map((m) => formatMessageDoc(m, deletedReplySet)));
  } catch (error) {
    console.error("Error in getMessages:", error.message);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function sendMessage(req, res) {
  try {
    const { text, replyToMessageId } = req.body;
    const { id: receiverId } = req.params;
    const senderId = req.user._id;

    if (!mongoose.Types.ObjectId.isValid(receiverId)) {
      return res.status(400).json({ message: "Invalid receiver ID" });
    }

    const receiver = await User.findById(receiverId).select("_id");
    if (!receiver) {
      return res.status(404).json({ message: "Recipient not found" });
    }

    let imageUrl;
    let videoUrl;

    if (req.file) {
      if (!hasImageKitConfig()) {
        return res.status(500).json({ message: "Media upload is not configured" });
      }

      const url = await uploadChatMedia(req.file);
      if (req.file.mimetype.startsWith("video/")) videoUrl = url;
      else imageUrl = url;
    }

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

    const newMessage = new Message({
      senderId,
      receiverId,
      text: trimmedText || undefined,
      image: imageUrl,
      video: videoUrl,
      replyTo,
      status: isReceiverOnline ? "delivered" : "sent",
      deliveredAt: isReceiverOnline ? now : null,
      readAt: null,
    });

    await newMessage.save();

    const payload = formatMessageDoc(newMessage);

    emitToUser(senderId, "message:sent", {
      messageId: String(newMessage._id),
      status: payload.status,
      deliveredAt: payload.deliveredAt,
      createdAt: payload.createdAt,
    });

    if (isReceiverOnline) {
      emitToUser(receiverId, "newMessage", payload);
      emitToUser(senderId, "message:delivered", {
        messageIds: [String(newMessage._id)],
        receiverId: String(receiverId),
        deliveredAt: now.toISOString(),
      });
    }

    res.status(201).json(payload);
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
      message: formatMessageDoc(message),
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
        // Same emoji clicked again -> remove reaction
        removedEmoji = message.reactions[existingIndex].emoji;
        message.reactions.splice(existingIndex, 1);
      } else {
        // Different emoji -> replace user's existing reaction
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
    const validRecipientIds = [...new Set(recipientIds)]
      .filter((id) => mongoose.Types.ObjectId.isValid(id) && String(id) !== String(senderId));

    if (validMessageIds.length === 0 || validRecipientIds.length === 0) {
      return res.status(400).json({ message: "Invalid message or recipient IDs" });
    }

    // Load source messages in original chronological order
    const sourceMessages = await Message.find({
      _id: { $in: validMessageIds },
      $or: [{ senderId }, { receiverId: senderId }],
      isDeletedForEveryone: { $ne: true },
      deletedFor: { $ne: senderId },
    }).sort({ createdAt: 1 });

    if (sourceMessages.length === 0) {
      return res.status(404).json({ message: "No valid messages found to forward" });
    }

    const recipients = await User.find({ _id: { $in: validRecipientIds } }).select("_id");
    if (recipients.length === 0) {
      return res.status(404).json({ message: "No valid recipients found" });
    }

    const createdForActive = [];

    for (const recipient of recipients) {
      const recipientId = recipient._id;
      const isReceiverOnline = getReceiverSocketIds(recipientId).length > 0;

      for (const source of sourceMessages) {
        const now = new Date();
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
        });

        await forwarded.save();
        const payload = formatMessageDoc(forwarded);
        createdForActive.push(payload);

        emitToUser(senderId, "message:sent", {
          messageId: String(forwarded._id),
          status: payload.status,
          deliveredAt: payload.deliveredAt,
          createdAt: payload.createdAt,
        });

        if (isReceiverOnline) {
          emitToUser(recipientId, "newMessage", payload);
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

  // Authorize every message belongs to a conversation the user participates in
  for (const msg of messages) {
    if (!isParticipant(msg, userId)) {
      return { status: 403, body: { message: "Not authorized to delete this message" } };
    }
  }

  if (mode === "everyone") {
    // Only the original sender can delete for everyone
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
        },
        $unset: { image: "", video: "" },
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

  // Delete for me (per-user soft hide — document stays in MongoDB for other participants)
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
