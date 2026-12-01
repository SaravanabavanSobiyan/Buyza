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
  const [{ default: mongoose }, { connectDB }, { seedShippingMethods }] = await Promise.all([
    import("mongoose"),
    import("../src/config/db.js"),
    import("./shipping-methods.js"),
  ]);
  await connectDB();
  await seedShippingMethods();
  await mongoose.disconnect();
  console.log("Shipping methods seeded: Standard and Express.");
};

seed().catch((error) => {
  console.error("Shipping method seed failed:", error.message);
  process.exitCode = 1;
});
