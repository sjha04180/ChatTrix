import express from "express";
import {
  clearChatForMe,
  deleteMessage,
  deleteMessagesBulk,
  forwardMessages,
  getContactInfo,
  getConversationsForSidebar,
  getMessageInfo,
  getMessages,
  getUsersForSidebar,
  markMessagesRead,
  reactToMessage,
  reportUser,
  sendMessage,
  setDisappearingMessages,
  toggleBlockUser,
  toggleMuteConversation,
  togglePinMessage,
  toggleStarMessage,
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
router.get("/:id/contact-info", getContactInfo);
router.post("/:id/read", markMessagesRead);
router.post("/:id/react", reactToMessage);
router.post("/:id/star", toggleStarMessage);
router.post("/:id/pin", togglePinMessage);
router.post("/:id/mute", toggleMuteConversation);
router.post("/:id/disappearing", setDisappearingMessages);
router.post("/:id/clear", clearChatForMe);
router.delete("/chat/:id", clearChatForMe);
router.post("/:id/block", toggleBlockUser);
router.post("/:id/report", reportUser);
router.delete("/:id", deleteMessage);
router.get("/:id", getMessages);

export default router;
