import { Router } from "express";
import { db } from "../lib/db.js";

const router = Router();
const text = (value) => String(value || "").trim();

// প্রতি IP থেকে ১০ মিনিটে ৫টি বার্তা
const hits = new Map();
function limit(req, res, next) {
  const now = Date.now();
  const recent = (hits.get(req.ip) || []).filter((t) => now - t < 600000);
  if (recent.length >= 5) {
    return res.status(429).json({ success: false, message: "Too many messages. Please try again later." });
  }
  recent.push(now);
  hits.set(req.ip, recent);
  next();
}

router.post("/", limit, async (req, res) => {
  const body = req.body || {};
  const message = {
    name: text(body.name),
    email: text(body.email).toLowerCase(),
    subject: ["General question", "Booking help", "Become a catering partner"].includes(body.subject)
      ? body.subject
      : "General question",
    message: text(body.message),
  };

  if (message.name.length < 2 || message.name.length > 80) {
    return res.status(400).json({ success: false, message: "Please enter your name" });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(message.email)) {
    return res.status(400).json({ success: false, message: "Please enter a valid email address" });
  }
  if (message.message.length < 10 || message.message.length > 1000) {
    return res.status(400).json({ success: false, message: "Your message must be 10 to 1000 characters" });
  }

  await db.collection("messages").insertOne({ ...message, createdAt: new Date() });
  res.status(201).json({ success: true });
});

export default router;