import { Router } from "express";
import { ObjectId } from "mongodb";
import { db } from "../lib/db.js";
import { verifyToken, verifyRole } from "../middleware/auth.js";

const router = Router();
const categories = db.collection("categories");
const adminOnly = [verifyToken, verifyRole("admin")];

function readBody(body = {}) {
  const data = {
    name: String(body.name || "").trim(),
    description: String(body.description || "").trim(),
    image: String(body.image || "").trim(),
  };
  return data.name && data.description && data.image ? data : null;
}

router.get("/", async (req, res) => {
  const data = await categories.find().sort({ name: 1 }).toArray();
  res.json({ success: true, data });
});

router.post("/", adminOnly, async (req, res) => {
  const data = readBody(req.body);
  if (!data) {
    return res.status(400).json({ success: false, message: "Name, description and image are required" });
  }
  const result = await categories.insertOne({ ...data, createdAt: new Date() });
  res.status(201).json({ success: true, id: result.insertedId });
});

router.patch("/:id", adminOnly, async (req, res) => {
  const data = readBody(req.body);
  if (!ObjectId.isValid(req.params.id) || !data) {
    return res.status(400).json({ success: false, message: "Invalid data" });
  }
  const result = await categories.updateOne({ _id: new ObjectId(req.params.id) }, { $set: data });
  if (!result.matchedCount) {
    return res.status(404).json({ success: false, message: "Category not found" });
  }
  res.json({ success: true });
});

router.delete("/:id", adminOnly, async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ success: false, message: "Invalid id" });
  }
  const used = await db.collection("packages").countDocuments({ categoryId: req.params.id });
  if (used) {
    return res.status(409).json({ success: false, message: "Category is used by packages" });
  }
  const result = await categories.deleteOne({ _id: new ObjectId(req.params.id) });
  if (!result.deletedCount) {
    return res.status(404).json({ success: false, message: "Category not found" });
  }
  res.json({ success: true });
});

export default router;