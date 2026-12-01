import dotenv from "dotenv";

if (process.env.NODE_ENV === "production") throw new Error("Seed scripts must never run in production.");
if (process.env.APP_ENV === "staging" || process.env.APP_ENV === "production") {
  throw new Error("Seed scripts must only run in development.");
}

dotenv.config();
if (process.env.NODE_ENV === "production") throw new Error("Seed scripts must never run in production.");
if (process.env.APP_ENV === "staging" || process.env.APP_ENV === "production") {
  throw new Error("Seed scripts must only run in development.");
}

const seed = async () => {
  const [{ default: mongoose }, { connectDB }, { default: Category }, { default: Brand }, { default: Product }, { seedShippingMethods }] =
    await Promise.all([
      import("mongoose"),
      import("../src/config/db.js"),
      import("../src/models/Category.js"),
      import("../src/models/Brand.js"),
      import("../src/models/Product.js"),
      import("./shipping-methods.js"),
    ]);

  await connectDB();

  // Prices are in minor units (x100): 1290000 = LKR 12,900.00
  // Resets catalog data only; user accounts are never modified.
  await Promise.all([Category.deleteMany({}), Brand.deleteMany({}), Product.deleteMany({})]);

  const [electronics, fashion, home] = await Category.create([
    { name: "Electronics", sortOrder: 1 },
    { name: "Fashion", sortOrder: 2 },
    { name: "Home & Living", sortOrder: 3 },
  ]);
  const [audio] = await Category.create([{ name: "Audio", parent: electronics._id }]);

  const [soundmax, timetech, basics, homeco] = await Brand.create([
    { name: "SoundMax" },
    { name: "TimeTech" },
    { name: "Basics" },
    { name: "HomeCo" },
  ]);

  await Product.create([
    { name: "Wireless Headphones", sku: "HP-001", price: 1290000, stock: 25, brand: soundmax._id, category: audio._id, isFeatured: true, tags: ["audio", "wireless"], description: "Over-ear Bluetooth headphones." },
    { name: "Smart Watch", sku: "SW-001", price: 1890000, salePrice: 1590000, stock: 15, brand: timetech._id, category: electronics._id, isFeatured: true, tags: ["wearable"], description: "Fitness tracking smart watch." },
    {
      name: "Cotton T-Shirt",
      price: 249000,
      brand: basics._id,
      category: fashion._id,
      tags: ["shirt"],
      description: "Soft everyday tee.",
      variants: [
        { sku: "TS-S-BLK", attributes: { Size: "S", Color: "Black" }, stock: 30 },
        { sku: "TS-M-BLK", attributes: { Size: "M", Color: "Black" }, stock: 40 },
        { sku: "TS-L-BLK", attributes: { Size: "L", Color: "Black" }, stock: 3 },
      ],
    },
    { name: "Ceramic Mug Set", sku: "MG-004", price: 320000, stock: 0, brand: homeco._id, category: home._id, tags: ["kitchen"], description: "Set of 4 ceramic mugs." },
  ]);

  await seedShippingMethods();
  await mongoose.disconnect();
  console.log("Seed complete.");
};

seed().catch((error) => {
  console.error("Seed failed:", error.message);
  process.exitCode = 1;
});
