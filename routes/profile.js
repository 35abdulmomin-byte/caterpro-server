import { Router } from "express";
import { ObjectId } from "mongodb";
import { db } from "../lib/db.js";
import { verifyToken } from "../middleware/auth.js";

const router = Router();
router.use(verifyToken);

const users = db.collection("user");
const text = (value) => String(value || "").trim();

router.get("/", async (req, res) => {
  const user = await users.findOne(
    { _id: new ObjectId(req.user.id) },
    { projection: { name: 1, email: 1, image: 1, role: 1, phone: 1, address: 1, businessName: 1, businessDescription: 1, businessImage: 1 } }
  );
  res.json({ success: true, data: user });
});

router.patch("/", async (req, res) => {
  const body = req.body || {};
  const changes = { phone: text(body.phone), address: text(body.address) };

  if (changes.phone && !/^[0-9+\-\s]{6,20}$/.test(changes.phone)) {
    return res.status(400).json({ success: false, message: "Enter a valid phone number" });
  }
  if (changes.address.length > 200) {
    return res.status(400).json({ success: false, message: "Address is too long" });
  }

  if (req.user.role === "manager") {
    changes.businessName = text(body.businessName);
    changes.businessDescription = text(body.businessDescription);
    changes.businessImage = text(body.businessImage);
    if (!changes.businessName) {
      return res.status(400).json({ success: false, message: "Business name is required" });
    }
  }

  await users.updateOne({ _id: new ObjectId(req.user.id) }, { $set: changes });
  res.json({ success: true });
});

export default router;