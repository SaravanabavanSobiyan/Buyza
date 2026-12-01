import { describe, expect, test, vi } from "vitest";
import { fitWithin, ImageError, prepareImageForUpload } from "./imageResize.js";

const file = (name, type, bytes) => new File([new Uint8Array(bytes)], name, { type });
const MB = 1024 * 1024;
const setup = ({ width = 1000, height = 800, bytes = 300_000, type, decodeError = false, encodeError = false } = {}) => {
  const close = vi.fn();
  const decode = vi.fn(async () => {
    if (decodeError) throw new Error("bad image");
    return { width, height, source: {}, close };
  });
  const encode = vi.fn(async ({ type: wanted }) => {
    if (encodeError) throw new Error("canvas unavailable");
    return new Blob([new Uint8Array(bytes)], { type: type ?? wanted });
  });
  return { close, decode, encode };
};

describe("fitWithin", () => {
  test.each([
    [4000, 3000, 2000, 1500],
    [3000, 4000, 1500, 2000],
    [1000, 800, 1000, 800],
    [20000, 100, 2000, 10],
  ])("%i x %i fits within the limit", (width, height, expectedWidth, expectedHeight) => {
    expect(fitWithin(width, height)).toMatchObject({ width: expectedWidth, height: expectedHeight });
  });

  test("rejects invalid dimensions or a non-positive limit", () => {
    expect(() => fitWithin(0, 10)).toThrow(RangeError);
    expect(() => fitWithin(10, 10, 0)).toThrow(RangeError);
  });
});

describe("prepareImageForUpload", () => {
  test("rejects unsupported, empty, oversized and missing files before decoding", async () => {
    const deps = setup();
    await expect(prepareImageForUpload(file("x.gif", "image/gif", 100), deps)).rejects.toThrow(/JPG, PNG or WebP/);
    await expect(prepareImageForUpload(file("x.jpg", "image/jpeg", 0), deps)).rejects.toThrow(/empty/);
    await expect(prepareImageForUpload(file("x.jpg", "image/jpeg", 16 * MB), deps)).rejects.toThrow(/too large/);
    await expect(prepareImageForUpload(null, deps)).rejects.toThrow(ImageError);
    expect(deps.decode).not.toHaveBeenCalled();
  });

  test("leaves a small photo unchanged and releases decoded resources", async () => {
    const original = file("small.jpg", "image/jpeg", 400_000);
    const deps = setup({ width: 1200, height: 900 });
    const result = await prepareImageForUpload(original, deps);
    expect(result.file).toBe(original);
    expect(result.resized).toBe(false);
    expect(deps.encode).not.toHaveBeenCalled();
    expect(deps.close).toHaveBeenCalledOnce();
  });

  test("resizes large photos, converts large PNGs to WebP and keeps the filename type aligned", async () => {
    const deps = setup({ width: 4000, height: 3000, bytes: 500_000 });
    const result = await prepareImageForUpload(file("phone.JPG", "image/jpeg", 6 * MB), deps);
    expect(deps.encode).toHaveBeenCalledWith(expect.objectContaining({ width: 2000, height: 1500, quality: 0.85 }));
    expect(result).toMatchObject({ resized: true, width: 2000, height: 1500, bytes: 500_000 });
    expect(result.file.name).toBe("phone.jpg");

    const png = await prepareImageForUpload(file("photo.png", "image/png", 5 * MB), setup({ width: 3000, height: 2000 }));
    expect(png.file.type).toBe("image/webp");
    expect(png.file.name).toBe("photo.webp");
  });

  test("reports unreadable images and refuses failed required resizing", async () => {
    await expect(prepareImageForUpload(file("x.jpg", "image/jpeg", 100), setup({ decodeError: true }))).rejects.toThrow(/could not be read/);
    const deps = setup({ width: 5000, height: 4000, encodeError: true });
    await expect(prepareImageForUpload(file("x.jpg", "image/jpeg", 6 * MB), deps)).rejects.toThrow(/could not be resized/);
    expect(deps.close).toHaveBeenCalledOnce();
  });

  test("keeps an image that already fits when recompression fails or makes it larger", async () => {
    const original = file("x.jpg", "image/jpeg", 3 * MB);
    expect((await prepareImageForUpload(original, setup({ width: 1500, height: 1000, encodeError: true }))).file).toBe(original);
    expect((await prepareImageForUpload(original, setup({ width: 1500, height: 1000, bytes: 4 * MB }))).file).toBe(original);
  });
});
