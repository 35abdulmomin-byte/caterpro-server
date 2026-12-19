import { db } from "../lib/db.js";

const manager = await db.collection("user").findOne({ role: "manager" });
if (!manager) {
  console.log("No manager account found. Make one user a manager first.");
  process.exit(1);
}

const samples = [
  {
    name: "Birthday Party Delight",
    description: "A fun and colourful menu for birthday parties with something for every age.",
    categoryName: "Birthday Party Catering",
    image: "/food-5.jpg",
    pricePerPerson: 450,
    minGuests: 30,
    additionalInfo: "Includes serving staff for up to 4 hours.",
    menuItems: [
      { name: "Chicken Fry", category: "Appetizer", description: "Crispy fried chicken pieces", image: "" },
      { name: "Chicken Biryani", category: "Main Course", description: "Fragrant rice cooked with tender chicken", image: "" },
      { name: "Beef Bhuna", category: "Main Course", description: "Slow cooked beef in rich spices", image: "" },
      { name: "Chocolate Cake", category: "Dessert", description: "Soft chocolate cake slices", image: "" },
      { name: "Soft Drinks", category: "Beverage", description: "Chilled soft drinks", image: "" },
    ],
  },
  {
    name: "Corporate Lunch Box",
    description: "A tidy and filling lunch for office meetings, trainings and seminars.",
    categoryName: "Corporate Catering",
    image: "/food-3.jpg",
    pricePerPerson: 350,
    minGuests: 20,
    additionalInfo: "Delivered in individual boxes, ready to serve.",
    menuItems: [
      { name: "Vegetable Spring Roll", category: "Appetizer", description: "Crunchy rolls with fresh vegetables", image: "" },
      { name: "Chicken Roast with Polao", category: "Main Course", description: "Roasted chicken served with polao", image: "" },
      { name: "Mixed Vegetables", category: "Main Course", description: "Seasonal vegetables lightly spiced", image: "" },
      { name: "Firni", category: "Dessert", description: "Creamy rice pudding", image: "" },
      { name: "Mineral Water", category: "Beverage", description: "Bottled drinking water", image: "" },
    ],
  },
];

for (const sample of samples) {
  const category = await db.collection("categories").findOne({ name: sample.categoryName });
  if (!category) {
    console.log(`Category "${sample.categoryName}" not found, skipped "${sample.name}"`);
    continue;
  }

  const result = await db.collection("packages").updateOne(
    { name: sample.name, isDeleted: false },
    {
      $setOnInsert: {
        ...sample,
        categoryId: String(category._id),
        managerId: String(manager._id),
        isVisible: true,
        isDeleted: false,
        createdAt: new Date(),
      },
    },
    { upsert: true }
  );
  console.log(`${sample.name}: ${result.upsertedCount ? "added" : "already exists"}`);
}

console.log(`Packages belong to: ${manager.businessName || manager.name}`);
process.exit(0);