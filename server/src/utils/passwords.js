import bcrypt from "bcryptjs";
import { z } from "zod";

export const bcryptRounds = () => {
  const raw = Number(process.env.BCRYPT_ROUNDS);
  return Number.isInteger(raw) && raw >= 4 && raw <= 15 ? raw : 12;
};

export const hashPassword = (plain) => bcrypt.hash(plain, bcryptRounds());

let dummyHash;
const getDummyHash = () =>
  (dummyHash ??= bcrypt.hash("not-a-real-password", bcryptRounds()));

export const verifyPassword = async (plain, hash) => {
  const matches = await bcrypt.compare(plain, hash || (await getDummyHash()));
  return Boolean(hash) && matches;
};

export const needsRehash = (hash) => {
  try {
    return bcrypt.getRounds(hash) < bcryptRounds();
  } catch {
    return false;
  }
};

const COMMON = new Set([
  "password",
  "password1",
  "password123",
  "12345678",
  "123456789",
  "1234567890",
  "qwertyui",
  "qwerty123",
  "iloveyou",
  "admin123",
  "welcome1",
  "letmein123",
  "abc12345",
  "11111111",
  "00000000",
  "passw0rd",
  "monkey123",
  "dragon123",
  "sunshine1",
  "football1",
  "princess1",
  "changeme",
  "changeme123",
]);

export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .refine((value) => Buffer.byteLength(value, "utf8") <= 72, "Password is too long (72 bytes at most)")
  .refine((value) => !COMMON.has(value.toLowerCase()), "That password is too common. Please choose another.");
