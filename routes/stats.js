import { Router } from "express";
import { db } from "../lib/db.js";
import { verifyToken } from "../middleware/auth.js";

const router = Router();
router.use(verifyToken);

const first = (list, key) => list[0]?.[key] ?? 0;

router.get("/", async (req, res) => {
  const { id, role } = req.user;
  const scope = role === "admin" ? {} : role === "manager" ? { managerId: id } : { customerId: id };

  const [summary] = await db.collection("bookings").aggregate([
    { $match: scope },
    {
      $facet: {
        total: [{ $count: "n" }],
        byStatus: [{ $group: { _id: "$bookingStatus", count: { $sum: 1 } } }],
        paid: [
          { $match: { paymentStatus: "paid" } },
          { $group: { _id: null, amount: { $sum: "$totalAmount" } } },
        ],
        awaiting: [
          { $match: { bookingStatus: "completed", paymentStatus: { $ne: "paid" } } },
          { $group: { _id: null, n: { $sum: 1 } } },
        ],
        popular: [
          { $group: { _id: "$packageId", name: { $first: "$packageSnapshot.name" }, bookings: { $sum: 1 } } },
          { $sort: { bookings: -1 } },
          { $limit: 5 },
        ],
      },
    },
  ]).toArray();

  const monthly = await db.collection("transactions").aggregate([
    { $match: { ...scope, status: "paid" } },
    { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$paidAt" } }, amount: { $sum: "$amount" } } },
    { $sort: { _id: 1 } },
  ]).toArray();

  const status = Object.fromEntries(summary.byStatus.map((s) => [s._id, s.count]));
  const total = first(summary.total, "n");
  const revenue = `${first(summary.paid, "amount")} BDT`;
  const running = (status.confirmed || 0) + (status.preparation || 0) + (status.in_progress || 0);
  const completed = status.completed || 0;
  const users = db.collection("user");
  let cards;

  if (role === "admin") {
    const [customers, managers, packages] = await Promise.all([
      users.countDocuments({ role: "customer" }),
      users.countDocuments({ role: "manager" }),
      db.collection("packages").countDocuments({ isDeleted: false }),
    ]);
    cards = [
      ["Registered Customers", customers], ["Catering Managers", managers], ["Catering Packages", packages],
      ["Total Bookings", total], ["Completed Events", completed], ["Total Revenue Received", revenue],
    ];
  } else if (role === "manager") {
    const packages = await db.collection("packages").countDocuments({ managerId: id, isDeleted: false });
    cards = [
      ["Catering Packages", packages], ["Booking Requests", total], ["Confirmed Bookings", running],
      ["Completed Events", completed], ["Total Revenue", revenue], ["Awaiting Payment", first(summary.awaiting, "n")],
    ];
  } else {
    cards = [
      ["Total Bookings", total], ["Pending Requests", status.pending || 0], ["Confirmed Bookings", running],
      ["Completed Events", completed], ["Total Amount Paid", revenue],
    ];
  }

  res.json({
    success: true,
    cards: cards.map(([label, value]) => ({ label, value })),
    statusDistribution: summary.byStatus.map((s) => ({ name: s._id.replace("_", " "), count: s.count })),
    monthlyRevenue: monthly.map((m) => ({ month: m._id, amount: m.amount })),
    popular: summary.popular,
  });
});

export default router;