import express from "express";
import { verifyWebhook } from "@clerk/express/webhooks";
import User from "../models/user.model.js";

const router = express.Router();

router.post("/", async (req, res) => {
  if (!process.env.CLERK_WEBHOOK_SIGNING_SECRET) {
    return res.status(503).json({ message: "Webhook secret is not provided" });
  }

  let evt;
  try {
    // Uses req.body (Buffer from express.raw) and CLERK_WEBHOOK_SIGNING_SECRET
    evt = await verifyWebhook(req);
  } catch (error) {
    console.error("Error verifying Clerk webhook:", error);
    return res.status(400).json({ message: "Webhook verification failed" });
  }

  try {
    if (evt.type === "user.created" || evt.type === "user.updated") {
      const u = evt.data;

      const email =
        u.email_addresses?.find((e) => e.id === u.primary_email_address_id)?.email_address ??
        u.email_addresses?.[0]?.email_address;

      if (!email) {
        console.warn(`Skipping ${evt.type} for ${u.id}: no email address found`);
        return res.status(200).json({ received: true, skipped: true });
      }

      const fullName =
        [u.first_name, u.last_name].filter(Boolean).join(" ") ||
        u.username ||
        email.split("@")[0];

      await User.findOneAndUpdate(
        { clerkId: u.id },
        { clerkId: u.id, email, fullName, profilePic: u.image_url ?? "" },
        { returnDocument: "after", upsert: true, setDefaultsOnInsert: true },
      );
    }

    if (evt.type === "user.deleted") {
      if (evt.data.id) {
        await User.findOneAndDelete({ clerkId: evt.data.id });
      }
    }

    return res.status(200).json({ received: true });
  } catch (error) {
    console.error(`Error handling Clerk webhook (${evt.type}):`, error);
    return res.status(500).json({ message: "Failed to process webhook" });
  }
});

export default router;
