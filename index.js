import "dotenv/config";
import express from "express";
import cors from "cors";
import { db } from "./lib/db.js";
import { verifyToken } from "./middleware/auth.js";
import categoryRoutes from "./routes/categories.js";
import packageRoutes from "./routes/packages.js";
import bookingRoutes from "./routes/bookings.js";
import paymentRoutes from "./routes/payments.js";
import statsRoutes from "./routes/stats.js";
import adminRoutes from "./routes/admin.js";
import profileRoutes from "./routes/profile.js";
import assistantRoutes from "./routes/assistant.js";
import reviewRoutes from "./routes/reviews.js";
import contactRoutes from "./routes/contact.js";

const app = express();
const port = process.env.PORT || 5000;

app.set("trust proxy", 1);
app.use(cors({ origin: process.env.CLIENT_URL, credentials: true }));
app.use(express.json());

app.get("/", (req, res) => {
  res.send("CaterPro server is running");
});

app.get("/health", async (req, res) => {
  await db.command({ ping: 1 });
  res.json({ success: true, message: "MongoDB connected" });
});

app.get("/api/me", verifyToken, (req, res) => {
  res.json({ success: true, user: req.user });
});

app.use("/api/categories", categoryRoutes);
app.use("/api/packages", packageRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/stats", statsRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/assistant", assistantRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/contact", contactRoutes);

app.use((req, res) => {
  res.status(404).json({ success: false, message: "Route not found" });
});

app.use((error, req, res, next) => {
  console.error(error);
  res.status(500).json({ success: false, message: "Something went wrong" });
});

app.listen(port, () => {
  console.log(`Server running on http://localhost:${port}`);
});

export default app;