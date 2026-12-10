const crypto = require("node:crypto");
const path = require("node:path");

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const SUPPORTED_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".avif"]);
const CONTENT_TYPE_EXTENSIONS = new Map([
  ["image/png", ".png"],
  ["image/jpeg", ".jpg"],
  ["image/gif", ".gif"],
  ["image/webp", ".webp"],
  ["image/bmp", ".bmp"],
  ["image/avif", ".avif"]
]);

class PersistentImageError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "PersistentImageError";
    this.code = code;
  }
}

function normalizeContentType(value) {
  return String(value || "")
    .split(";", 1)[0]
    .trim()
    .toLowerCase();
}

function getExtensionFromName(value) {
  const name = String(value || "").trim();
  if (!name) return "";
  const extension = path.extname(name.split(/[?#]/, 1)[0]).toLowerCase();
  return SUPPORTED_EXTENSIONS.has(extension) ? extension : "";
}

function getAttachmentExtension(attachment, contentType = "") {
  const normalizedType = normalizeContentType(contentType || attachment?.contentType);
  if (CONTENT_TYPE_EXTENSIONS.has(normalizedType)) return CONTENT_TYPE_EXTENSIONS.get(normalizedType);

  const nameExtension = getExtensionFromName(attachment?.name);
  if (nameExtension) return nameExtension;

  try {
    return getExtensionFromName(new URL(String(attachment?.url || "")).pathname);
  } catch {
    return "";
  }
}

function isSupportedImageAttachment(attachment) {
  if (!attachment?.url) return false;
  const contentType = normalizeContentType(attachment.contentType);
  if (contentType) return CONTENT_TYPE_EXTENSIONS.has(contentType);
  return Boolean(getAttachmentExtension(attachment));
}

async function downloadPersistentImage(attachment, { prefix = "bot-image", maxBytes = MAX_IMAGE_BYTES } = {}) {
  if (!isSupportedImageAttachment(attachment)) {
    throw new PersistentImageError("invalid_type", "The upload must be a PNG, JPG, GIF, WEBP, BMP, or AVIF image.");
  }

  const declaredSize = Number(attachment.size || 0);
  if (declaredSize > maxBytes) {
    throw new PersistentImageError("too_large", `The image must be ${Math.floor(maxBytes / 1024 / 1024)} MB or smaller.`);
  }

  let response;
  try {
    response = await fetch(attachment.url);
  } catch {
    throw new PersistentImageError("download_failed", "The image could not be downloaded from Discord.");
  }

  if (!response.ok) {
    throw new PersistentImageError("download_failed", "The image could not be downloaded from Discord.");
  }

  const responseLength = Number(response.headers.get("content-length") || 0);
  if (responseLength > maxBytes) {
    throw new PersistentImageError("too_large", `The image must be ${Math.floor(maxBytes / 1024 / 1024)} MB or smaller.`);
  }

  const contentType = normalizeContentType(response.headers.get("content-type") || attachment.contentType);
  const extension = getAttachmentExtension(attachment, contentType);
  if (!extension) {
    throw new PersistentImageError("invalid_type", "The upload must be a PNG, JPG, GIF, WEBP, BMP, or AVIF image.");
  }

  const buffer = Buffer.from(await response.arrayBuffer());
  if (!buffer.length) {
    throw new PersistentImageError("download_failed", "The downloaded image was empty.");
  }
  if (buffer.length > maxBytes) {
    throw new PersistentImageError("too_large", `The image must be ${Math.floor(maxBytes / 1024 / 1024)} MB or smaller.`);
  }

  const safePrefix = String(prefix || "bot-image").replace(/[^a-z0-9_-]/gi, "-").slice(0, 40) || "bot-image";
  return {
    buffer,
    filename: `${safePrefix}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}${extension}`,
    contentType: contentType || `image/${extension.slice(1)}`
  };
}

function serializePersistentImage(image) {
  if (!image?.buffer || !image?.filename) return null;
  return {
    filename: String(image.filename),
    contentType: normalizeContentType(image.contentType),
    data: Buffer.from(image.buffer).toString("base64")
  };
}

module.exports = {
  MAX_IMAGE_BYTES,
  PersistentImageError,
  downloadPersistentImage,
  isSupportedImageAttachment,
  serializePersistentImage
};
