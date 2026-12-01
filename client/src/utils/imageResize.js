export const MAX_DIMENSION = 2000;
export const MAX_INPUT_BYTES = 15 * 1024 * 1024;
export const RESIZE_THRESHOLD_BYTES = 1.5 * 1024 * 1024;
const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];
const EXTENSIONS = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export class ImageError extends Error {}

export const fitWithin = (width, height, max = MAX_DIMENSION) => {
  if (!(width > 0) || !(height > 0) || !(max > 0)) throw new RangeError("Image has no size");
  const scale = Math.min(1, max / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
    scale,
  };
};

const mb = (bytes) => Math.round((bytes / 1024 / 1024) * 10) / 10;
const renameFor = (name, type) => `${String(name || "image").replace(/\.[^.]+$/, "")}.${EXTENSIONS[type] ?? "jpg"}`;

const decodeInBrowser = async (file) => {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      return { width: bitmap.width, height: bitmap.height, source: bitmap, close: () => bitmap.close() };
    } catch {
      // Fall back to the Image decoder for browsers that reject createImageBitmap options.
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("decode failed"));
      element.src = url;
    });
    return { width: image.naturalWidth, height: image.naturalHeight, source: image, close: () => {} };
  } finally {
    URL.revokeObjectURL(url);
  }
};

const encodeInBrowser = ({ source, width, height, type, quality }) =>
  new Promise((resolve, reject) => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return reject(new Error("canvas unavailable"));
    if (type === "image/jpeg") {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, width, height);
    }
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(source, 0, 0, width, height);
    return canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("encode failed"))), type, quality);
  });

export const prepareImageForUpload = async (
  file,
  {
    max = MAX_DIMENSION,
    quality = 0.85,
    thresholdBytes = RESIZE_THRESHOLD_BYTES,
    maxInputBytes = MAX_INPUT_BYTES,
    decode = decodeInBrowser,
    encode = encodeInBrowser,
  } = {},
) => {
  if (!file || typeof file.size !== "number") throw new ImageError("Please choose an image file.");
  if (!ACCEPTED.includes(file.type)) {
    throw new ImageError("Please use a JPG, PNG or WebP image. (Photos from an iPhone in HEIC format must be converted first.)");
  }
  if (file.size === 0) throw new ImageError("That file is empty.");
  if (file.size > maxInputBytes) {
    throw new ImageError(`That image is too large (${mb(file.size)} MB). Please choose one under ${mb(maxInputBytes)} MB.`);
  }

  let decoded;
  try {
    decoded = await decode(file);
  } catch {
    throw new ImageError("That image could not be read. Try saving it again as a JPG or PNG.");
  }

  try {
    let fit;
    try {
      fit = fitWithin(decoded.width, decoded.height, max);
    } catch {
      throw new ImageError("That image could not be read. Try saving it again as a JPG or PNG.");
    }

    const original = {
      file,
      resized: false,
      width: decoded.width,
      height: decoded.height,
      originalBytes: file.size,
      bytes: file.size,
    };
    const needsResize = fit.scale < 1;
    if (!needsResize && file.size <= thresholdBytes) return original;

    const wanted = file.type === "image/png" ? "image/webp" : file.type;
    let blob;
    try {
      blob = await encode({ source: decoded.source, width: fit.width, height: fit.height, type: wanted, quality });
    } catch {
      if (needsResize) throw new ImageError("That image could not be resized. Try a smaller one.");
      return original;
    }

    if (!needsResize && blob.size >= file.size) return original;
    const type = blob.type || wanted;
    const ready = new File([blob], renameFor(file.name, type), { type, lastModified: Date.now() });
    return { file: ready, resized: true, width: fit.width, height: fit.height, originalBytes: file.size, bytes: ready.size };
  } finally {
    decoded.close?.();
  }
};
