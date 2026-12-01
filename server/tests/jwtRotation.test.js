import jwt from "jsonwebtoken";
import { verifyAccessToken, verifyRefreshToken, verifyWithRotation } from "../src/utils/tokens.js";

const OLD = "old-access-secret-value-long-enough-for-tests-123";
const NEW = "new-access-secret-value-long-enough-for-tests-456";
const REFRESH = "refresh-key-value-long-enough-for-tests-789";
const KEYS = ["JWT_ACCESS_SECRET", "JWT_ACCESS_SECRET_PREVIOUS", "JWT_REFRESH_SECRET", "JWT_REFRESH_SECRET_PREVIOUS"];
let saved;

beforeEach(() => {
  saved = Object.fromEntries(KEYS.map((name) => [name, process.env[name]]));
});

afterEach(() => {
  for (const name of KEYS) {
    if (saved[name] === undefined) delete process.env[name];
    else process.env[name] = saved[name];
  }
});

test("verifies with the current or previous key, then rejects the retired key", () => {
  const token = jwt.sign({ sub: "user-1" }, OLD);
  process.env.JWT_ACCESS_SECRET = NEW;
  process.env.JWT_ACCESS_SECRET_PREVIOUS = OLD;
  expect(verifyAccessToken(token).sub).toBe("user-1");

  delete process.env.JWT_ACCESS_SECRET_PREVIOUS;
  expect(() => verifyAccessToken(token)).toThrow(jwt.JsonWebTokenError);
});

test("keeps refresh keys separate and pins verification to HS256", () => {
  process.env.JWT_ACCESS_SECRET = NEW;
  process.env.JWT_REFRESH_SECRET = REFRESH;
  expect(verifyRefreshToken(jwt.sign({ sub: "user-2" }, REFRESH)).sub).toBe("user-2");
  expect(() => verifyAccessToken(jwt.sign({ sub: "user-2" }, REFRESH))).toThrow(jwt.JsonWebTokenError);
  expect(() => verifyWithRotation(jwt.sign({ sub: "x" }, NEW, { algorithm: "HS512" }), [NEW])).toThrow(
    jwt.JsonWebTokenError
  );
});

test("throws when no signing key is configured", () => {
  expect(() => verifyWithRotation("token", [])).toThrow("no signing secret is configured");
});
