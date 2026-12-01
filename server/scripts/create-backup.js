import { chmod, mkdir, mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { spawn } from "node:child_process";
import { pipeline } from "node:stream/promises";
import { pathToFileURL } from "node:url";

export const buildMongoConfig = (uri) => `uri: ${JSON.stringify(uri)}\n`;

const collectTail = (stream, maxBytes = 8192) => {
  let output = Buffer.alloc(0);
  stream.on("data", (chunk) => {
    output = Buffer.concat([output, chunk]).subarray(-maxBytes);
  });
  return () => output.toString("utf8");
};

const waitForClose = (child, label) =>
  new Promise((resolvePromise, rejectPromise) => {
    child.once("error", rejectPromise);
    child.once("close", (code, signal) => {
      if (code === 0) resolvePromise();
      else
        rejectPromise(
          new Error(
            `${label} exited with ${signal ? `signal ${signal}` : `code ${code}`}`
          )
        );
    });
  });

const redact = (text, uri) =>
  text
    .replaceAll(uri, "[redacted MongoDB URI]")
    .replace(/mongodb(?:\+srv)?:\/\/[^\s"'<>]+/gi, "[redacted MongoDB URI]")
    .trim();

export async function createEncryptedBackup({
  mongoUri = process.env.BACKUP_MONGO_URI,
  recipient = process.env.BACKUP_AGE_RECIPIENT,
  outputPath = process.env.BACKUP_ARCHIVE_PATH,
  spawnProcess = spawn,
} = {}) {
  if (!mongoUri) throw new Error("BACKUP_MONGO_URI is required");
  let connectionString;
  try {
    connectionString = new URL(mongoUri);
  } catch {
    throw new Error("BACKUP_MONGO_URI must be a valid MongoDB connection string");
  }
  const tlsEnabled =
    connectionString.protocol === "mongodb+srv:" ||
    connectionString.searchParams.get("tls") === "true" ||
    connectionString.searchParams.get("ssl") === "true";
  if (!["mongodb:", "mongodb+srv:"].includes(connectionString.protocol) || !tlsEnabled) {
    throw new Error("BACKUP_MONGO_URI must use MongoDB TLS");
  }
  let database;
  try {
    database = decodeURIComponent(
      connectionString.pathname.replace(/^\/+/, "").split("/")[0]
    );
  } catch {
    throw new Error("BACKUP_MONGO_URI has an invalid database name");
  }
  if (!database) throw new Error("BACKUP_MONGO_URI must name the production database");
  if (/(^|[^a-z0-9])(dev|development|test|testing|stage|staging)([^a-z0-9]|$)/i.test(database)) {
    throw new Error("BACKUP_MONGO_URI must not point to a development or staging database");
  }
  if (!recipient || !/^age1[0-9a-z]+$/.test(recipient)) {
    throw new Error("BACKUP_AGE_RECIPIENT must be an age public recipient");
  }
  if (!outputPath) throw new Error("BACKUP_ARCHIVE_PATH is required");

  const archivePath = resolve(outputPath);
  await mkdir(dirname(archivePath), { recursive: true });
  const configDir = await mkdtemp(resolve(tmpdir(), "buyza-backup-"));
  const configPath = resolve(configDir, "mongodump.yaml");
  try {
    await writeFile(configPath, buildMongoConfig(mongoUri), { mode: 0o600 });
    await chmod(configPath, 0o600);

    const dump = spawnProcess(
      "mongodump",
      ["--config", configPath, "--db", database, "--archive", "--gzip"],
      {
        stdio: ["ignore", "pipe", "pipe"],
      }
    );
    const encryption = spawnProcess(
      "age",
      ["--recipient", recipient, "--output", archivePath],
      {
        stdio: ["pipe", "ignore", "pipe"],
      }
    );
    const dumpStderr = collectTail(dump.stderr);
    const encryptionStderr = collectTail(encryption.stderr);
    const dumpClosed = waitForClose(dump, "mongodump");
    const encryptionClosed = waitForClose(encryption, "age");

    try {
      await Promise.all([
        pipeline(dump.stdout, encryption.stdin),
        dumpClosed,
        encryptionClosed,
      ]);
      if ((await stat(archivePath)).size === 0) {
        throw new Error("Encrypted backup archive is empty");
      }
    } catch (error) {
      dump.kill();
      encryption.kill();
      await Promise.allSettled([dumpClosed, encryptionClosed]);
      await rm(archivePath, { force: true });
      const diagnostics = [dumpStderr(), encryptionStderr()].filter(Boolean).join(" ");
      const safeDiagnostics = diagnostics ? `: ${redact(diagnostics, mongoUri)}` : "";
      throw new Error(`${error.message}${safeDiagnostics}`, { cause: error });
    }
  } finally {
    await rm(configDir, { recursive: true, force: true });
  }

  return archivePath;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  createEncryptedBackup().then(
    (archivePath) => console.log(`[backup] encrypted archive ready: ${archivePath}`),
    (error) => {
      console.error("[backup] failed:", error.message);
      process.exitCode = 1;
    }
  );
}
