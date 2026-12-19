import { db } from "../lib/db.js";

// category-র নাম হুবহু যেমন আছে তেমন হতে হবে
const categoryImages = {
  "Wedding Catering": "/food-2.jpg",
  "Corporate Catering": "/food-3.jpg",
  "Family Gathering Catering": "/food-4.jpg",
  "Birthday Party Catering": "/food-5.jpg",
};

const packageImages = ["/hero.jpg", "/food-3.jpg", "/food-4.jpg", "/food-5.jpg", "/food-2.jpg"];

const categories = db.collection("categories");
const packages = db.collection("packages");

for (const [name, image] of Object.entries(categoryImages)) {
  const result = await categories.updateOne({ name }, { $set: { image } });
  console.log(`${name}: ${result.matchedCount ? "updated" : "NOT FOUND"}`);
}

// requirement-এর পঞ্চম category, না থাকলে যোগ হবে
await categories.updateOne(
  { name: "Outdoor Event Catering" },
  {
    $set: { image: "/food-1.jpg" },
    $setOnInsert: {
      description: "Catering for garden parties, picnics and open air celebrations",
      createdAt: new Date(),
    },
  },
  { upsert: true }
);
console.log("Outdoor Event Catering: ready");

// placehold.co ছবি থাকা package-গুলোতে আসল ছবি
const placeholders = await packages.find({ image: /placehold\.co/ }).toArray();
for (const [i, p] of placeholders.entries()) {
  await packages.updateOne({ _id: p._id }, { $set: { image: packageImages[i % packageImages.length] } });
  console.log(`Package "${p.name}": image updated`);
}

process.exit(0);