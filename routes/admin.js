import { Router } from "express";
import { ObjectId } from "mongodb";
import { db } from "../lib/db.js";
import { verifyToken, verifyRole } from "../middleware/auth.js";

const router = Router();
router.use(verifyToken, verifyRole("admin"));

const users = db.collection("user");

router.get("/users", async (req, res) => {
  const role = req.query.role === "manager" ? "manager" : "customer";
  const search = String(req.query.search || "").trim();
  const filter = { role };

  if (search) {
    const regex = { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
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

export default router;