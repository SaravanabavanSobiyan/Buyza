import { createWriteStream, readFileSync } from "node:fs";
import { EventEmitter } from "node:events";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { PassThrough } from "node:stream";
import { buildMongoConfig } from "../scripts/create-backup.js";
import { createEncryptedBackup } from "../scripts/create-backup.js";

describe("encrypted backup configuration", () => {
  test("quotes the MongoDB URI as a YAML string", () => {
    const uri =
      "mongodb+srv://backup:p%40ss@cluster.example.test/shop_prod?retryWrites=true";
    expect(buildMongoConfig(uri)).toBe(`uri: ${JSON.stringify(uri)}\n`);
  });

  test("streams the dump through age and leaves only the encrypted archive", async () => {
    const directory = await mkdtemp(join(tmpdir(), "buyza-backup-test-"));
    const archivePath = resolve(directory, "backup.archive.age");
    const uri = "mongodb+srv://backup:p%40ss@cluster.example.test/shop_prod";
    let configPath;
    let dumpArgs;

    const spawnProcess = (command, args) => {
      const child = new EventEmitter();
      child.stderr = new PassThrough();
      child.kill = () => true;

      if (command === "mongodump") {
        configPath = args[1];
        dumpArgs = args;
        expect(readFileSync(configPath, "utf8")).toBe(buildMongoConfig(uri));
        child.stdout = new PassThrough();
        setImmediate(() => {
          child.stdout.once("end", () => child.emit("close", 0, null));
          child.stdout.end("plain-dump-data");
          child.stderr.end();
        });
        return child;
      }

      expect(command).toBe("age");
      child.stdin = new PassThrough();
      const outputPath = args[args.indexOf("--output") + 1];
      const output = createWriteStream(outputPath, { flags: "wx" });
      output.write("age-envelope:");
      child.stdin.pipe(output);
      output.once("finish", () => {
        child.stderr.end();
        child.emit("close", 0, null);
      });
      return child;
    };

    try {
      await createEncryptedBackup({
        mongoUri: uri,
        recipient: "age1qqqqqq",
        outputPath: archivePath,
        spawnProcess,
      });

      expect(await readFile(archivePath, "utf8")).toBe("age-envelope:plain-dump-data");
      expect(await readdir(directory)).toEqual(["backup.archive.age"]);
      expect(dumpArgs).toContain("shop_prod");
      await expect(readFile(configPath)).rejects.toMatchObject({ code: "ENOENT" });
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  test("requires TLS before starting MongoDB tools", async () => {
    await expect(
      createEncryptedBackup({
        mongoUri: "mongodb://backup:password@db.example.test/shop_prod",
        recipient: "age1qqqqqq",
        outputPath: "unused.archive.age",
        spawnProcess: () => {
          throw new Error("tools must not start");
        },
      })
    ).rejects.toThrow("must use MongoDB TLS");
  });

  test("refuses to create a production backup from a staging database", async () => {
    await expect(
      createEncryptedBackup({
        mongoUri: "mongodb+srv://backup:password@db.example.test/shop_staging",
        recipient: "age1qqqqqq",
        outputPath: "unused.archive.age",
        spawnProcess: () => {
          throw new Error("tools must not start");
        },
      })
    ).rejects.toThrow("must not point to a development or staging database");
  });
});
