import { Router } from "express";
import { ObjectId } from "mongodb";
import { db } from "../lib/db.js";
import { verifyToken, verifyRole } from "../middleware/auth.js";

const router = Router();
const bookings = db.collection("bookings");
router.use(verifyToken);

// role অনুযায়ী কে কোন booking দেখতে পাবে
function scope(req) {
  if (req.user.role === "admin") return {};
  if (req.user.role === "manager") return { managerId: req.user.id };
  return { customerId: req.user.id };
}

router.post("/", verifyRole("customer"), async (req, res) => {
  const body = req.body || {};
  const eventType = String(body.eventType || "").trim();
  const eventDate = String(body.eventDate || "");
  const location = String(body.location || "").trim();
  const phone = String(body.phone || "").trim();
  const guestCount = Number(body.guestCount);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(eventDate) && !Number.isNaN(Date.parse(eventDate));

  if (!ObjectId.isValid(body.packageId) || !eventType || !location || !phone || !validDate || eventDate <= today) {
    return res.status(400).json({ success: false, message: "Fill all fields and choose a future date" });
  }

  const pkg = await db.collection("packages").findOne({ _id: new ObjectId(body.packageId), isDeleted: false, isVisible: true });
  if (!pkg) return res.status(404).json({ success: false, message: "Package not available" });
  if (!Number.isInteger(guestCount) || guestCount < pkg.minGuests) {
    return res.status(400).json({ success: false, message: `Minimum ${pkg.minGuests} guests required` });
  }

  const customer = await db.collection("user").findOne({ _id: new ObjectId(req.user.id) });
  const result = await bookings.insertOne({
    customerId: req.user.id,
    customerName: customer.name,
    managerId: pkg.managerId,
    packageId: body.packageId,
    // package বদলালেও পুরনো booking একই থাকবে
    packageSnapshot: { name: pkg.name, image: pkg.image, pricePerPerson: pkg.pricePerPerson, menuItems: pkg.menuItems },
    eventType, eventDate, location, phone, guestCount,
    instructions: String(body.instructions || "").trim(),
    totalAmount: pkg.pricePerPerson * guestCount,
    bookingStatus: "pending",
    paymentStatus: "pending",
    createdAt: new Date(),
  });
  res.status(201).json({ success: true, id: result.insertedId });
});

router.get("/", async (req, res) => {
  const data = await bookings.find(scope(req)).sort({ createdAt: -1 }).toArray();
  res.json({ success: true, data });
});

router.get("/:id", async (req, res) => {
  const data = ObjectId.isValid(req.params.id)
    ? await bookings.findOne({ _id: new ObjectId(req.params.id), ...scope(req) })
    : null;
  if (!data) return res.status(404).json({ success: false, message: "Booking not found" });
  res.json({ success: true, data });
});

async function changeStatus(req, res, from, to) {
  const result = ObjectId.isValid(req.params.id)
    ? await bookings.updateOne(
        { _id: new ObjectId(req.params.id), ...scope(req), bookingStatus: from },
        { $set: { bookingStatus: to, updatedAt: new Date() } }
      )
    : null;
  if (!result?.modifiedCount) {
    return res.status(409).json({ success: false, message: "This status change is not allowed" });
  }
  res.json({ success: true });
}

router.patch("/:id/cancel", verifyRole("customer"), (req, res) => changeStatus(req, res, "pending", "cancelled"));

router.patch("/:id/status", verifyRole("manager"), (req, res) => {
  const previous = {
    confirmed: "pending",
    rejected: "pending",
    preparation: "confirmed",
    in_progress: "preparation",
    completed: "in_progress",
  };
  const to = String(req.body?.status);
  if (!Object.hasOwn(previous, to)) {
    return res.status(400).json({ success: false, message: "Invalid status" });
  }
  return changeStatus(req, res, previous[to], to);
});

export default router;