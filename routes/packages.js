import { Router } from "express";
import { ObjectId } from "mongodb";
import { db } from "../lib/db.js";
import { verifyToken, verifyRole } from "../middleware/auth.js";

const router = Router();
const packages = db.collection("packages");
const managerOnly = [verifyToken, verifyRole("manager")];
const staff = [verifyToken, verifyRole("manager", "admin")];
const publicFilter = { isDeleted: false, isVisible: true };
const text = (value) => String(value || "").trim();

async function readBody(body = {}) {
  const data = {
    name: text(body.name),
    description: text(body.description),
    categoryId: text(body.categoryId),
    image: text(body.image),
    pricePerPerson: Number(body.pricePerPerson),
    minGuests: Number(body.minGuests),
    additionalInfo: text(body.additionalInfo),
    menuItems: (Array.isArray(body.menuItems) ? body.menuItems : []).map((item) => ({
      name: text(item?.name),
      image: text(item?.image),
      description: text(item?.description),
      category: text(item?.category),
    })),
  };

  if (!data.name || !data.description || !data.image) return null;
  if (!(data.pricePerPerson > 0)) return null;
  if (!Number.isInteger(data.minGuests) || data.minGuests < 1) return null;
  if (!data.menuItems.length || data.menuItems.some((i) => !i.name || !i.description || !i.category)) return null;
  if (!ObjectId.isValid(data.categoryId)) return null;

  const category = await db.collection("categories").findOne({ _id: new ObjectId(data.categoryId) });
  return category ? { ...data, categoryName: category.name } : null;
}

// manager শুধু নিজের package, admin সব package
function ownerFilter(req) {
  if (!ObjectId.isValid(req.params.id)) return null;
  const filter = { _id: new ObjectId(req.params.id), isDeleted: false };
  if (req.user.role === "manager") filter.managerId = req.user.id;
  return filter;
}

router.get("/", async (req, res) => {
  const { search, category, minPrice, maxPrice, sort } = req.query;
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 9, 1), 50);
  const filter = { ...publicFilter };

  if (search) filter.name = { $regex: String(search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
  if (category) filter.categoryId = String(category);
  if (Number(minPrice) || Number(maxPrice)) {
    filter.pricePerPerson = {};
    if (Number(minPrice)) filter.pricePerPerson.$gte = Number(minPrice);
    if (Number(maxPrice)) filter.pricePerPerson.$lte = Number(maxPrice);
  }

  const order = sort === "price_asc" ? { pricePerPerson: 1, _id: 1 }
    : sort === "price_desc" ? { pricePerPerson: -1, _id: 1 }
    : { createdAt: -1 };

  const [data, total] = await Promise.all([
    packages.find(filter).sort(order).skip((page - 1) * limit).limit(limit).toArray(),
    packages.countDocuments(filter),
  ]);
  res.json({ success: true, data, total, page, totalPages: Math.ceil(total / limit) });
});

router.get("/manage", staff, async (req, res) => {
  const filter = { isDeleted: false };
  if (req.user.role === "manager") filter.managerId = req.user.id;
  const data = await packages.find(filter).sort({ createdAt: -1 }).toArray();
  res.json({ success: true, data });
});

router.get("/:id", async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) {
    return res.status(404).json({ success: false, message: "Package not found" });
  }
  const data = await packages.findOne({ _id: new ObjectId(req.params.id), ...publicFilter });
  if (!data) return res.status(404).json({ success: false, message: "Package not found" });

  const manager = await db.collection("user").findOne(
    { _id: new ObjectId(data.managerId) },
    { projection: { _id: 0, name: 1, image: 1, businessName: 1, phone: 1, address: 1 } }
  );
  res.json({ success: true, data: { ...data, manager } });
});

router.post("/", managerOnly, async (req, res) => {
  const data = await readBody(req.body);
  if (!data) return res.status(400).json({ success: false, message: "Please fill all required fields correctly" });

  const result = await packages.insertOne({
    ...data, managerId: req.user.id, isVisible: true, isDeleted: false, createdAt: new Date(),
  });
  res.status(201).json({ success: true, id: result.insertedId });
});

router.patch("/:id", staff, async (req, res) => {
  const filter = ownerFilter(req);
  const data = await readBody(req.body);
  if (!filter || !data) return res.status(400).json({ success: false, message: "Invalid data" });

  if (req.user.role === "admin" && typeof req.body.isVisible === "boolean") {
    data.isVisible = req.body.isVisible;
  }
  const result = await packages.updateOne(filter, { $set: data });
  if (!result.matchedCount) return res.status(404).json({ success: false, message: "Package not found" });
  res.json({ success: true });
});

// soft delete: পুরনো booking-এর তথ্য অক্ষত থাকবে
router.delete("/:id", staff, async (req, res) => {
  const filter = ownerFilter(req);
  if (!filter) return res.status(400).json({ success: false, message: "Invalid id" });
  const result = await packages.updateOne(filter, { $set: { isDeleted: true } });
  if (!result.matchedCount) return res.status(404).json({ success: false, message: "Package not found" });
  res.json({ success: true });
});

export default router;