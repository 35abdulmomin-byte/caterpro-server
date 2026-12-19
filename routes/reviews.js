import { Router } from "express";
import { ObjectId } from "mongodb";
import { db } from "../lib/db.js";
import { verifyToken, verifyRole } from "../middleware/auth.js";

const router = Router();
const reviews = db.collection("reviews");

// Home page-এর testimonial
router.get("/", async (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 6, 1), 20);
  const data = await reviews
    .find()
    .project({ customerName: 1, rating: 1, comment: 1, packageName: 1, createdAt: 1 })
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray();
  res.json({ success: true, data });
});

router.get("/booking/:id", verifyToken, verifyRole("customer"), async (req, res) => {
  const data = await reviews.findOne({ bookingId: req.params.id, customerId: req.user.id });
  res.json({ success: true, data });
});

router.post("/", verifyToken, verifyRole("customer"), async (req, res) => {
  const { bookingId } = req.body || {};
  const rating = Number(req.body?.rating);
  const comment = String(req.body?.comment || "").trim();

  if (!Number.isInteger(rating) || rating < 1 || rating > 5 || comment.length < 5 || comment.length > 500) {
    return res.status(400).json({ success: false, message: "Give a rating and a comment of 5 to 500 characters" });
  }

  const booking = ObjectId.isValid(bookingId)
    ? await db.collection("bookings").findOne({ _id: new ObjectId(bookingId), customerId: req.user.id })
    : null;
  if (!booking || booking.bookingStatus !== "completed" || booking.paymentStatus !== "paid") {
    return res.status(409).json({ success: false, message: "You can review a booking after the event is completed and paid" });
  }

  // প্রতি booking-এ একটিই review
  const result = await reviews.updateOne(
    { bookingId },
    {
      $setOnInsert: {
        bookingId,
        customerId: req.user.id,
        customerName: booking.customerName,
        managerId: booking.managerId,
        packageId: booking.packageId,
        packageName: booking.packageSnapshot.name,
        rating,
        comment,
        createdAt: new Date(),
      },
    },
    { upsert: true }
  );
  if (!result.upsertedCount) {
    return res.status(409).json({ success: false, message: "You already reviewed this booking" });
  }
  res.status(201).json({ success: true });
});

export default router;