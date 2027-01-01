import "dotenv/config";
import express from "express";
import cors from "cors";
import { clerkMiddleware } from "@clerk/express";
import { connectDB } from "./lib/db.js";
import clerkWebhook from "./webhooks/clerk.webhook.js";
import authRoutes from "./routes/auth.route.js";
import messageRoutes from "./routes/message.route.js";
import { app, server } from "./lib/socket.js";

const port = Number(process.env.PORT) || 3000;
const allowedOrigins = (process.env.FRONTEND_URL || "")
  .split(",")
  .map((origin) => origin.trim().replace(/\/+$/, ""))
  .filter(Boolean);

// Render sits behind a reverse proxy
app.set("trust proxy", 1);

// Ensure MongoDB is connected before handling requests
app.use(async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (err) {
    next(err);
  }
});

// Must come before express.json() so signature verification receives the raw body
app.use("/api/webhooks/clerk", express.raw({ type: "application/json" }), clerkWebhook);

app.use(express.json());
if (allowedOrigins.length > 0) {
  app.use(cors({ origin: allowedOrigins, credentials: true }));
}
app.use(clerkMiddleware());

app.get("/", (req, res) => {
  res.status(200).json({ ok: true });
});

app.get("/api/health", (req, res) => {
  res.status(200).json({ ok: true, apiVersion: 2 });
});

app.use("/api/auth", authRoutes);
app.use("/api/messages", messageRoutes);

// Start persistent HTTP + Socket.IO server (Render & local dev)
server.listen(port, "0.0.0.0", () => {
  console.log(`Server is listening on port ${port}`);
  connectDB().catch((err) => {
    console.error("Initial MongoDB connection error:", err.message);
  });
});

// Graceful shutdown on Render redeploys
const shutdown = () => {
  server.close(() => {
    process.exit(0);
  });
};
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);

export default app;
