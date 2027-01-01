import express from "express";
import {
  deleteMessage,
  deleteMessagesBulk,
  forwardMessages,
  getConversationsForSidebar,
  getMessageInfo,
  getMessages,
  getUsersForSidebar,
  markMessagesRead,
  reactToMessage,
  sendMessage,
} from "../controllers/message.controller.js";
import { protectRoute } from "../middleware/auth.middleware.js";
import { upload } from "../middleware/upload.middlware.js";

const router = express.Router();

router.use(protectRoute);

router.get("/users", getUsersForSidebar);
router.get("/conversations", getConversationsForSidebar);
router.post("/forward", forwardMessages);
router.post("/delete", deleteMessagesBulk);
router.post("/send/:id", upload.single("media"), sendMessage);
router.get("/:id/info", getMessageInfo);
router.post("/:id/read", markMessagesRead);
router.post("/:id/react", reactToMessage);
router.delete("/:id", deleteMessage);
router.get("/:id", getMessages);

export default router;
