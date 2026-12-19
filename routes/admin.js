import { Router } from "express";
import { ObjectId } from "mongodb";
import { db } from "../lib/db.js";
import { verifyToken, verifyRole } from "../middleware/auth.js";

const router = Router();
router.use(verifyToken, verifyRole("admin"));

const users = db.collection("user");
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// booking ও transaction-এ manager-এর নাম যোগ করার pipeline
const withManager = [
  { $addFields: { managerOid: { $toObjectId: "$managerId" } } },
  { $lookup: { from: "user", localField: "managerOid", foreignField: "_id", as: "manager" } },
  { $addFields: { managerName: { $ifNull: [{ $first: "$manager.businessName" }, { $first: "$manager.name" }] } } },
  { $project: { manager: 0, managerOid: 0 } },
];

router.get("/users", async (req, res) => {
  const role = req.query.role === "manager" ? "manager" : "customer";
  const search = String(req.query.search || "").trim();
  const filter = { role };

  if (search) {
    const regex = { $regex: escapeRegex(search), $options: "i" };
    filter.$or = [{ name: regex }, { email: regex }];
  }

  const list = await users
    .find(filter)
    .project({ name: 1, email: 1, image: 1, role: 1, status: 1, phone: 1, businessName: 1 })
    .sort({ createdAt: -1 })
    .toArray();

  // প্রতিটি manager-এর package ও booking সংখ্যা
  if (role === "manager") {
    const [packages, bookings] = await Promise.all([
      db.collection("packages").aggregate([
        { $match: { isDeleted: false } },
        { $group: { _id: "$managerId", n: { $sum: 1 } } },
      ]).toArray(),
      db.collection("bookings").aggregate([
        { $group: { _id: "$managerId", n: { $sum: 1 } } },
      ]).toArray(),
    ]);
    const packageCount = Object.fromEntries(packages.map((p) => [p._id, p.n]));
    const bookingCount = Object.fromEntries(bookings.map((b) => [b._id, b.n]));
    list.forEach((u) => {
      u.packageCount = packageCount[String(u._id)] || 0;
      u.bookingCount = bookingCount[String(u._id)] || 0;
    });
  }

  res.json({ success: true, data: list });
});

async function updateUser(req, res, changes) {
  if (!ObjectId.isValid(req.params.id) || req.params.id === req.user.id) {
    return res.status(400).json({ success: false, message: "You cannot change this account" });
  }
  const result = await users.updateOne({ _id: new ObjectId(req.params.id) }, { $set: changes });
  if (!result.matchedCount) return res.status(404).json({ success: false, message: "User not found" });
  res.json({ success: true });
}

router.patch("/users/:id/role", (req, res) => {
  const role = String(req.body?.role);
  if (!["customer", "manager", "admin"].includes(role)) {
    return res.status(400).json({ success: false, message: "Invalid role" });
  }
  return updateUser(req, res, { role });
});

router.patch("/users/:id/status", (req, res) => {
  const status = String(req.body?.status);
  if (!["active", "inactive"].includes(status)) {
    return res.status(400).json({ success: false, message: "Invalid status" });
  }
  return updateUser(req, res, { status });
});

router.patch("/packages/:id/visibility", async (req, res) => {
  if (!ObjectId.isValid(req.params.id) || typeof req.body?.isVisible !== "boolean") {
    return res.status(400).json({ success: false, message: "Invalid data" });
  }
  const result = await db.collection("packages").updateOne(
    { _id: new ObjectId(req.params.id), isDeleted: false },
    { $set: { isVisible: req.body.isVisible } }
  );
  if (!result.matchedCount) return res.status(404).json({ success: false, message: "Package not found" });
  res.json({ success: true });
});

router.get("/bookings", async (req, res) => {
  const { search, manager, eventDate, paymentStatus, bookingStatus } = req.query;
  const filter = {};

  if (search) filter.customerName = { $regex: escapeRegex(String(search).trim()), $options: "i" };
  if (manager) filter.managerId = String(manager);
  if (eventDate) filter.eventDate = String(eventDate);
  if (bookingStatus) filter.bookingStatus = String(bookingStatus);
  if (paymentStatus === "awaiting") {
    filter.bookingStatus = "completed";
    filter.paymentStatus = { $ne: "paid" };
  } else if (paymentStatus) {
    filter.paymentStatus = String(paymentStatus);
  }

  const data = await db.collection("bookings").aggregate([
    { $match: filter },
    { $sort: { createdAt: -1 } },
    ...withManager,
  ]).toArray();
  res.json({ success: true, data });
});

// সন্দেহজনক বা সমস্যাযুক্ত booking বাতিল (completed ও paid বাদে)
router.patch("/bookings/:id/cancel", async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ success: false, message: "Invalid id" });
  }
  const result = await db.collection("bookings").updateOne(
    { _id: new ObjectId(req.params.id), bookingStatus: { $in: ["pending", "confirmed", "preparation", "in_progress"] } },
    { $set: { bookingStatus: "cancelled", updatedAt: new Date() } }
  );
  if (!result.modifiedCount) {
    return res.status(409).json({ success: false, message: "This booking cannot be cancelled" });
  }
  res.json({ success: true });
});

router.get("/transactions", async (req, res) => {
  const status = String(req.query.status || "");
  const filter = status ? { status } : {};

  const [data, revenue] = await Promise.all([
    db.collection("transactions").aggregate([
      { $match: filter },
      { $sort: { createdAt: -1 } },
      ...withManager,
    ]).toArray(),
    db.collection("transactions").aggregate([
      { $match: { status: "paid" } },
      { $group: { _id: null, amount: { $sum: "$amount" } } },
    ]).toArray(),
  ]);
  res.json({ success: true, data, totalRevenue: revenue[0]?.amount ?? 0 });
});

export default router;