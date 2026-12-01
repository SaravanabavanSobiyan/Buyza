import { isIP } from "node:net";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const UAT_PRODUCTS = [
  { sku: "UAT-ELEC-001", name: "UAT Wireless Headphones", category: "electronics", brand: "soundmax", price: 1290000, tags: ["audio", "wireless"] },
  { sku: "UAT-ELEC-002", name: "UAT Smart Watch", category: "electronics", brand: "timetech", price: 1890000, salePrice: 1590000, tags: ["wearable"] },
  { sku: "UAT-ELEC-003", name: "UAT Bluetooth Speaker", category: "electronics", brand: "soundmax", price: 790000, tags: ["audio"] },
  { sku: "UAT-ELEC-004", name: "UAT Power Bank", category: "electronics", brand: "soundmax", price: 450000, tags: ["mobile"] },
  { sku: "UAT-ELEC-005", name: "UAT USB-C Hub", category: "electronics", brand: "timetech", price: 680000, tags: ["computer"] },
  { sku: "UAT-ELEC-006", name: "UAT Mechanical Keyboard", category: "electronics", brand: "timetech", price: 1590000, tags: ["computer"] },
  { sku: "UAT-ELEC-007", name: "UAT Wireless Mouse", category: "electronics", brand: "timetech", price: 390000, tags: ["computer"] },
  { sku: "UAT-ELEC-008", name: "UAT Web Camera", category: "electronics", brand: "soundmax", price: 950000, tags: ["computer"] },
  { sku: "UAT-ELEC-009", name: "UAT Desk Lamp", category: "electronics", brand: "homeco", price: 520000, tags: ["lighting"] },
  { sku: "UAT-ELEC-010", name: "UAT Phone Stand", category: "electronics", brand: "basics", price: 120000, tags: ["mobile"] },
  { sku: "UAT-FASH-001", name: "UAT Cotton T-Shirt", category: "fashion", brand: "basics", price: 249000, tags: ["clothing"], variants: [
    { sku: "UAT-FASH-001-S-BLK", attributes: { Size: "S", Color: "Black" }, stock: 8 },
    { sku: "UAT-FASH-001-M-BLK", attributes: { Size: "M", Color: "Black" }, stock: 12 },
    { sku: "UAT-FASH-001-L-BLK", attributes: { Size: "L", Color: "Black" }, stock: 6 },
  ] },
  { sku: "UAT-FASH-002", name: "UAT Linen Shirt", category: "fashion", brand: "basics", price: 790000, tags: ["clothing"], variants: [
    { sku: "UAT-FASH-002-M-NAT", attributes: { Size: "M", Color: "Natural" }, stock: 7 },
    { sku: "UAT-FASH-002-L-NAT", attributes: { Size: "L", Color: "Natural" }, stock: 5 },
  ] },
  { sku: "UAT-FASH-003", name: "UAT Running Shoes", category: "fashion", brand: "timetech", price: 2490000, tags: ["footwear"], variants: [
    { sku: "UAT-FASH-003-40", attributes: { Size: "40" }, stock: 3 },
    { sku: "UAT-FASH-003-42", attributes: { Size: "42" }, stock: 4 },
  ] },
  { sku: "UAT-FASH-004", name: "UAT Canvas Backpack", category: "fashion", brand: "basics", price: 1150000, tags: ["bags"] },
  { sku: "UAT-FASH-005", name: "UAT Cotton Cap", category: "fashion", brand: "basics", price: 290000, tags: ["accessories"] },
  { sku: "UAT-FASH-006", name: "UAT Zip Hoodie", category: "fashion", brand: "basics", price: 1290000, tags: ["clothing"], variants: [
    { sku: "UAT-FASH-006-M-GRY", attributes: { Size: "M", Color: "Grey" }, stock: 6 },
    { sku: "UAT-FASH-006-L-GRY", attributes: { Size: "L", Color: "Grey" }, stock: 4 },
  ] },
  { sku: "UAT-FASH-007", name: "UAT Denim Jeans", category: "fashion", brand: "basics", price: 1490000, tags: ["clothing"] },
  { sku: "UAT-FASH-008", name: "UAT Sunglasses", category: "fashion", brand: "timetech", price: 590000, tags: ["accessories"] },
  { sku: "UAT-FASH-009", name: "UAT Watch Strap", category: "fashion", brand: "timetech", price: 350000, tags: ["accessories"], variants: [
    { sku: "UAT-FASH-009-BLK", attributes: { Color: "Black" }, stock: 9 },
    { sku: "UAT-FASH-009-BRN", attributes: { Color: "Brown" }, stock: 7 },
  ] },
  { sku: "UAT-FASH-010", name: "UAT Cotton Socks Pack", category: "fashion", brand: "basics", price: 180000, tags: ["clothing"] },
  { sku: "UAT-HOME-001", name: "UAT Ceramic Mug Set", category: "home", brand: "homeco", price: 320000, tags: ["kitchen"] },
  { sku: "UAT-HOME-002", name: "UAT Table Lamp", category: "home", brand: "homeco", price: 890000, tags: ["lighting"] },
  { sku: "UAT-HOME-003", name: "UAT Throw Blanket", category: "home", brand: "basics", price: 1250000, tags: ["textile"] },
  { sku: "UAT-HOME-004", name: "UAT Storage Basket", category: "home", brand: "homeco", price: 420000, tags: ["storage"] },
  { sku: "UAT-HOME-005", name: "UAT Water Bottle", category: "home", brand: "basics", price: 260000, tags: ["kitchen"] },
  { sku: "UAT-HOME-006", name: "UAT Bed Sheet Set", category: "home", brand: "homeco", price: 1890000, tags: ["textile"], variants: [
    { sku: "UAT-HOME-006-QUEEN", attributes: { Size: "Queen" }, stock: 5 },
    { sku: "UAT-HOME-006-KING", attributes: { Size: "King" }, stock: 3 },
  ] },
  { sku: "UAT-HOME-007", name: "UAT Wall Clock", category: "home", brand: "homeco", price: 650000, tags: ["decor"] },
  { sku: "UAT-HOME-008", name: "UAT Cooking Pan", category: "home", brand: "homeco", price: 970000, tags: ["kitchen"] },
  { sku: "UAT-HOME-009", name: "UAT Desk Organizer", category: "home", brand: "basics", price: 310000, tags: ["office"] },
  { sku: "UAT-HOME-010", name: "UAT Travel Cup", category: "home", brand: "basics", price: 280000, tags: ["kitchen"] },
  { sku: "UAT-OOS-001", name: "UAT Out of Stock Sample", category: "electronics", brand: "soundmax", price: 100000, stock: 0 },
  { sku: "UAT-DRAFT-001", name: "UAT Draft Sample", category: "home", brand: "homeco", price: 150000, stock: 10, isActive: false },
];

const CATEGORY_NAMES = {
  electronics: "UAT Electronics",
  fashion: "UAT Fashion",
  home: "UAT Home & Living",
};

const BRAND_NAMES = {
  soundmax: "UAT SoundMax",
  timetech: "UAT TimeTech",
  basics: "UAT Basics",
  homeco: "UAT HomeCo",
};

const isProductionName = (value) =>
  /(^|[._-])prod(uction)?([._-]|$)/i.test(value);

export function assertUatSeedTarget({
  nodeEnv,
  appEnv,
  mongoUri,
  confirmStaging,
}) {
  if (nodeEnv !== "production" || appEnv !== "staging") {
    throw new Error("UAT demo data may only run with NODE_ENV=production and APP_ENV=staging");
  }
  if (!confirmStaging) {
    throw new Error("Pass --confirm-staging to seed the staging catalog");
  }
  if (!mongoUri) throw new Error("MONGO_URI is required");

  let connectionString;
  try {
    connectionString = new URL(mongoUri);
  } catch {
    throw new Error("MONGO_URI must be a valid MongoDB connection string");
  }
  if (!["mongodb:", "mongodb+srv:"].includes(connectionString.protocol)) {
    throw new Error("MONGO_URI must use mongodb:// or mongodb+srv://");
  }
  const tlsEnabled =
    connectionString.protocol === "mongodb+srv:" ||
    connectionString.searchParams.get("tls") === "true" ||
    connectionString.searchParams.get("ssl") === "true";
  if (!tlsEnabled) throw new Error("MONGO_URI must use MongoDB TLS");
  const hostname = connectionString.hostname
    .toLowerCase()
    .replace(/^\[|\]$/g, "")
    .replace(/\.$/, "");
  if (
    !hostname ||
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    isIP(hostname)
  ) {
    throw new Error("UAT demo data requires a remote staging MongoDB host");
  }
  let database;
  try {
    database = decodeURIComponent(connectionString.pathname.replace(/^\/+/, "").split("/")[0]);
  } catch {
    throw new Error("MONGO_URI has an invalid database name");
  }
  if (!database) throw new Error("MONGO_URI must name the staging database");
  if (isProductionName(hostname) || isProductionName(database)) {
    throw new Error("Refusing to seed a MongoDB host or database named for production");
  }
}

async function findOrCreate(Model, name) {
  let document = await Model.findOne({ name });
  if (!document) document = new Model({ name, isActive: true });
  else document.isActive = true;
  await document.save();
  return document;
}

async function upsertUatProduct(Product, product, categories, brands) {
  const values = {
    ...product,
    category: categories[product.category]._id,
    brand: brands[product.brand]._id,
    description: `Staging UAT sample product ${product.sku}. Do not use for real orders.`,
    stock: product.stock ?? 24,
    lowStockThreshold: 5,
    isActive: product.isActive ?? true,
    isDeleted: false,
    images: [],
    tags: [...new Set(["uat", ...product.tags])],
  };
  let document = await Product.findOne({ sku: product.sku });
  if (!document) document = new Product(values);
  else document.set(values);
  await document.save();
}

export async function seedUatCatalog({
  Category,
  Brand,
  Product,
  ShippingMethod,
}) {
  const activeDeliveryMethod = await ShippingMethod.exists({ isActive: true });
  if (!activeDeliveryMethod) {
    throw new Error("Configure an active staging delivery method before seeding UAT products");
  }

  const categories = Object.fromEntries(
    await Promise.all(
      Object.entries(CATEGORY_NAMES).map(async ([key, name]) => [
        key,
        await findOrCreate(Category, name),
      ])
    )
  );
  const brands = Object.fromEntries(
    await Promise.all(
      Object.entries(BRAND_NAMES).map(async ([key, name]) => [
        key,
        await findOrCreate(Brand, name),
      ])
    )
  );

  for (const product of UAT_PRODUCTS) {
    await upsertUatProduct(Product, product, categories, brands);
  }
  return { products: UAT_PRODUCTS.length, categories: Object.keys(categories).length };
}

async function run() {
  assertUatSeedTarget({
    nodeEnv: process.env.NODE_ENV,
    appEnv: process.env.APP_ENV,
    mongoUri: process.env.MONGO_URI,
    confirmStaging: process.argv.includes("--confirm-staging"),
  });

  const [
    { default: mongoose },
    { connectDB },
    { default: Category },
    { default: Brand },
    { default: Product },
    { default: ShippingMethod },
  ] = await Promise.all([
    import("mongoose"),
    import("../src/config/db.js"),
    import("../src/models/Category.js"),
    import("../src/models/Brand.js"),
    import("../src/models/Product.js"),
    import("../src/models/ShippingMethod.js"),
  ]);

  await connectDB();
  try {
    const result = await seedUatCatalog({ Category, Brand, Product, ShippingMethod });
    console.log(
      `[seed:uat] upserted ${result.products} UAT products across ${result.categories} categories; active delivery methods were left unchanged`
    );
  } finally {
    await mongoose.disconnect();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  run().catch((error) => {
    console.error("[seed:uat] failed:", error.message);
    process.exitCode = 1;
  });
}
