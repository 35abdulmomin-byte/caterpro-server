import { Router } from "express";
import { ObjectId } from "mongodb";
import Stripe from "stripe";
import { db } from "../lib/db.js";
import { verifyToken, verifyRole } from "../middleware/auth.js";

const router = Router();
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const bookings = db.collection("bookings");
const transactions = db.collection("transactions");
router.use(verifyToken);

// Stripe থেকে যাচাই করার পরই Paid করা হয়
async function finalize(session) {
  const booking = await bookings.findOne({ _id: new ObjectId(session.metadata.bookingId) });
  const valid = booking && session.payment_status === "paid" && session.amount_total === Math.round(booking.totalAmount * 100);
  if (!valid) return false;

  await transactions.updateOne(
    { _id: session.id },
    { $set: { status: "paid", paymentIntent: session.payment_intent, paidAt: new Date() } }
  );
  await bookings.updateOne(
    { _id: booking._id, paymentStatus: { $ne: "paid" } },
    { $set: { paymentStatus: "paid" } }
  );
  return true;
}

router.post("/checkout", verifyRole("customer"), async (req, res) => {
  const { bookingId } = req.body || {};
  const booking = ObjectId.isValid(bookingId)
    ? await bookings.findOne({ _id: new ObjectId(bookingId), customerId: req.user.id })
    : null;

  if (!booking || booking.bookingStatus !== "completed" || booking.paymentStatus === "paid") {
    return res.status(409).json({ success: false, message: "Payment is not available for this booking" });
  }

  // আগের session থাকলে সেটি দেখা হচ্ছে, যাতে দুইবার payment না হয়
  if (booking.stripeSessionId) {
    const old = await stripe.checkout.sessions.retrieve(booking.stripeSessionId);
    if (old.status === "open") return res.json({ success: true, url: old.url });
    if (await finalize(old)) return res.status(409).json({ success: false, message: "Already paid" });
    await transactions.updateOne({ _id: old.id }, { $set: { status: "failed" } });
  }

  const session = await stripe.checkout.sessions.create(
    {
      mode: "payment",
      line_items: [{
        quantity: 1,
        price_data: {
          currency: "bdt",
          unit_amount: Math.round(booking.totalAmount * 100),
          product_data: { name: booking.packageSnapshot.name },
        },
      }],
      metadata: { bookingId, customerId: req.user.id },
      success_url: `${process.env.CLIENT_URL}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.CLIENT_URL}/dashboard/customer/bookings/${bookingId}`,
    },
    { idempotencyKey: `checkout-${bookingId}-${booking.stripeSessionId || "first"}` }
  );

  await transactions.updateOne(
    { _id: session.id },
    {
      $setOnInsert: {
        transactionId: `TXN-${new ObjectId()}`,
        bookingId,
        customerId: booking.customerId,
        customerName: booking.customerName,
        managerId: booking.managerId,
        amount: booking.totalAmount,
        method: "Stripe",
        status: "pending",
        createdAt: new Date(),
      },
    },
    { upsert: true }
  );
  await bookings.updateOne({ _id: booking._id }, { $set: { stripeSessionId: session.id } });
  res.json({ success: true, url: session.url });
});

router.post("/confirm", verifyRole("customer"), async (req, res) => {
  const session = await stripe.checkout.sessions.retrieve(String(req.body?.sessionId));
  if (session.metadata.customerId !== req.user.id || !(await finalize(session))) {
    return res.status(400).json({ success: false, message: "Payment could not be verified" });
  }
  res.json({ success: true });
});

router.get("/", async (req, res) => {
  const filter = req.user.role === "admin" ? {}
    : req.user.role === "manager" ? { managerId: req.user.id }
    : { customerId: req.user.id };
  const data = await transactions.find(filter).sort({ createdAt: -1 }).toArray();
  res.json({ success: true, data });
});

export default router;