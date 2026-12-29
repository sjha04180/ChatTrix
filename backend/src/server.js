import "dotenv/config";
import express from "express";
import cors from "cors";
import { clerkMiddleware } from "@clerk/express";
import { connectDB } from "./lib/db.js";
import clerkWebhook from "./webhooks/clerk.webhook.js"
import authRoutes from "./routes/auth.route.js"
import messageRoutes from "./routes/message.route.js"
import { app, server} from "./lib/socket.js"

const port = process.env.PORT || 3000;
const FRONTEND_URL = process.env.FRONTEND_URL;

// Ensure MongoDB is connected on serverless cold starts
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
if (FRONTEND_URL) {
  app.use(cors({ origin: FRONTEND_URL, credentials: true }));
}
app.use(clerkMiddleware());

app.get("/api/health", (req, res) => {
  res.status(200).json({ ok: true });
});

app.use("/api/auth", authRoutes);
app.use("/api/messages", messageRoutes);
// Mount all other routes under /api/*

// Only listen locally (not on Vercel serverless)
if (!process.env.VERCEL && process.env.NODE_ENV !== "production") {
  server.listen(port, () => {
    console.log(`Server is listening on port ${port}`);
  });
}

export default app;
