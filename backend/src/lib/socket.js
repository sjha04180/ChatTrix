import express from "express";
import http from "http";
import mongoose from "mongoose";
import { Server } from "socket.io";
import Message from "../models/message.model.js";
import { connectDB } from "./db.js";

const app = express();
const server = http.createServer(app);

const allowedOrigins = (process.env.FRONTEND_URL || "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim().replace(/\/+$/, ""))
  .filter(Boolean);

const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    credentials: true,
  },
});

// online users map = { userId: Set<socketId> }
const userSocketMap = new Map();

function getReceiverSocketIds(userId) {
  const sockets = userSocketMap.get(String(userId));
  if (!sockets || sockets.size === 0) return [];
  return [...sockets];
}

function getReceiverSocketId(userId) {
  const sockets = getReceiverSocketIds(userId);
  return sockets.length > 0 ? sockets[sockets.length - 1] : undefined;
}

function emitToUser(userId, event, payload) {
  for (const socketId of getReceiverSocketIds(userId)) {
    io.to(socketId).emit(event, payload);
  }
}

function emitToUsers(userIds, event, payload) {
  const uniqueIds = new Set(userIds.map((id) => String(id)));
  for (const id of uniqueIds) {
    emitToUser(id, event, payload);
  }
}

async function markUndeliveredMessagesOnConnect(userId) {
  if (!mongoose.Types.ObjectId.isValid(userId)) return;

  try {
    await connectDB();
    const pending = await Message.find({
      receiverId: userId,
      status: "sent",
      deliveredAt: null,
      isDeletedForEveryone: { $ne: true },
    }).select("_id senderId");

    if (pending.length === 0) return;

    const now = new Date();
    const ids = pending.map((m) => m._id);

    await Message.updateMany(
      { _id: { $in: ids }, deliveredAt: null },
      { $set: { status: "delivered", deliveredAt: now } },
    );

    // Group updates by sender so each sender receives one clean batch event.
    const bySender = new Map();
    for (const msg of pending) {
      const senderKey = String(msg.senderId);
      if (!bySender.has(senderKey)) bySender.set(senderKey, []);
      bySender.get(senderKey).push(String(msg._id));
    }

    for (const [senderId, messageIds] of bySender.entries()) {
      emitToUser(senderId, "message:delivered", {
        messageIds,
        receiverId: String(userId),
        deliveredAt: now.toISOString(),
      });
    }
  } catch (error) {
    console.error("Failed to mark messages delivered on connect:", error.message);
  }
}

async function markConversationMessagesRead(readerId, senderId) {
  if (!mongoose.Types.ObjectId.isValid(readerId) || !mongoose.Types.ObjectId.isValid(senderId)) {
    return null;
  }

  await connectDB();

  const unread = await Message.find({
    senderId,
    receiverId: readerId,
    status: { $ne: "read" },
    isDeletedForEveryone: { $ne: true },
  }).select("_id deliveredAt");

  if (unread.length === 0) return null;

  const now = new Date();
  const unreadIds = unread.map((m) => m._id);
  const undeliveredIds = unread.filter((m) => !m.deliveredAt).map((m) => m._id);

  if (undeliveredIds.length > 0) {
    await Message.updateMany(
      { _id: { $in: undeliveredIds } },
      { $set: { deliveredAt: now } },
    );
  }

  await Message.updateMany(
    { _id: { $in: unreadIds } },
    { $set: { status: "read", readAt: now } },
  );

  const payload = {
    messageIds: unreadIds.map((id) => String(id)),
    readerId: String(readerId),
    senderId: String(senderId),
    readAt: now.toISOString(),
    deliveredAt: now.toISOString(),
  };

  emitToUsers([senderId, readerId], "message:read", payload);
  return payload;
}

io.on("connection", (socket) => {
  const rawUserId = socket.handshake.query.userId;
  const userId = rawUserId ? String(rawUserId) : null;

  if (userId) {
    if (!userSocketMap.has(userId)) {
      userSocketMap.set(userId, new Set());
    }
    userSocketMap.get(userId).add(socket.id);
    markUndeliveredMessagesOnConnect(userId);
  }

  // io.emit() sends event to everyone - broadcast
  io.emit("getOnlineUsers", [...userSocketMap.keys()]);

  // Real-time read receipt signal from active conversation view
  socket.on("message:read", async ({ senderId } = {}) => {
    if (!userId || !senderId) return;
    try {
      await markConversationMessagesRead(userId, String(senderId));
    } catch (error) {
      console.error("Failed to handle socket message:read:", error.message);
    }
  });

  // socket.on is used to listen for events
  socket.on("disconnect", () => {
    if (userId && userSocketMap.has(userId)) {
      const sockets = userSocketMap.get(userId);
      sockets.delete(socket.id);
      if (sockets.size === 0) {
        userSocketMap.delete(userId);
      }
    }
    io.emit("getOnlineUsers", [...userSocketMap.keys()]);
  });
});

export {
  app,
  server,
  io,
  getReceiverSocketId,
  getReceiverSocketIds,
  emitToUser,
  emitToUsers,
  markConversationMessagesRead,
};
