import dotenv from "dotenv";
import mongoose from "mongoose";
import readline from "node:readline/promises";
import { z } from "zod";
import User from "../src/models/User.js";
import { passwordSchema } from "../src/utils/passwords.js";

if (process.env.NODE_ENV !== "production") dotenv.config();

const parseArgs = (argv) => {
  const result = {};
  for (let index = 0; index < argv.length; index += 2) {
    const key = argv[index];
    if (!["--email", "--name"].includes(key) || !argv[index + 1] || result[key]) {
      throw new Error('Usage: node scripts/create-admin.js --email owner@example.com --name "Shop Owner"');
    }
    result[key] = argv[index + 1];
  }
  if (!result["--email"] || !result["--name"]) {
    throw new Error('Usage: node scripts/create-admin.js --email owner@example.com --name "Shop Owner"');
  }
  return {
    email: z.string().trim().toLowerCase().email().safeParse(result["--email"]),
    name: z.string().trim().min(2).max(100).safeParse(result["--name"]),
  };
};

const askHidden = (question) =>
  new Promise((resolve, reject) => {
    const input = process.stdin;
    if (!input.isTTY || typeof input.setRawMode !== "function") {
      reject(new Error("A real terminal is required to type the password safely."));
      return;
    }

    process.stdout.write(question);
    const typed = [];
    const finish = () => {
      input.removeListener("data", onData);
      input.setRawMode(false);
      input.pause();
      process.stdout.write("\n");
    };
    const onData = (chunk) => {
      for (const character of chunk) {
        if (character === "\u0003") {
          finish();
          process.exit(130);
        } else if (character === "\r" || character === "\n") {
          finish();
          resolve(typed.join(""));
          return;
        } else if (character === "\u007f" || character === "\b") {
          typed.pop();
        } else {
          typed.push(character);
        }
      }
    };

    input.setRawMode(true);
    input.setEncoding("utf8");
    input.resume();
    input.on("data", onData);
  });

const confirmDatabase = async (database) => {
  const prompt = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await prompt.question(`Type the database name (${database || "none"}) to continue: `);
    return answer.trim() === database;
  } finally {
    prompt.close();
  }
};

const main = async () => {
  const { parseMongoUri, redactMongoUri } = await import("../src/config/mongoUri.js");
  const args = parseArgs(process.argv.slice(2));
  if (!args.email.success || !args.name.success) {
    throw new Error('Usage: node scripts/create-admin.js --email owner@example.com --name "Shop Owner"');
  }

  const uri = process.env.MONGO_URI;
  const target = parseMongoUri(uri);
  if (!target || !target.database) throw new Error("MONGO_URI is missing or does not name a database.");

  console.log(`\nThis will create an admin in:\n  ${redactMongoUri(uri)}\n`);
  if (!(await confirmDatabase(target.database))) throw new Error("The database name did not match. Nothing was changed.");

  let password;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const first = await askHidden("Password (12+ characters): ");
    const second = await askHidden("Type it again: ");
    const checked = passwordSchema.safeParse(first);
    if (first !== second) console.error("The two passwords do not match.");
    else if (!checked.success) console.error(checked.error.issues[0].message);
    else if (first.length < 12) console.error("An admin password needs at least 12 characters.");
    else if (first.toLowerCase().includes(args.email.data.split("@")[0])) {
      console.error("The password must not contain the email name.");
    } else {
      password = first;
      break;
    }
    if (attempt === 3) throw new Error("Too many attempts. Nothing was changed.");
  }

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  try {
    if (await User.exists({ email: args.email.data })) {
      throw new Error("That email already has an account. Promote it from the Staff & roles page instead.");
    }
    await User.create({
      name: args.name.data,
      email: args.email.data,
      password,
      role: "admin",
      isVerified: true,
    });
    console.log(`\nDone: ${args.email.data} is now an admin. Add a second trusted admin after signing in.\n`);
  } finally {
    await mongoose.disconnect();
  }
};

main().catch((error) => {
  const uri = process.env.MONGO_URI;
  const message = String(error.message || error).replace(uri || "\u0000", "[redacted]");
  console.error(`\nCould not create admin: ${message}\n`);
  process.exitCode = 1;
});
