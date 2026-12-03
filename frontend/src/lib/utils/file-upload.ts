export interface PreparedUploadFile {
  fileName: string;
  mimeType: "image/jpeg" | "image/png" | "application/pdf";
  sizeBytes: number;
  dataBase64: string;
}

function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read selected file."));
    reader.readAsDataURL(file);
  });
}

function inferMimeType(file: File): string {
  const raw = (file.type || "").toLowerCase().trim();
  if (raw === "image/jpg") return "image/jpeg";
  if (raw) return raw;
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf")) return "application/pdf";
  if (name.endsWith(".png")) return "image/png";
  if (name.endsWith(".jpg") || name.endsWith(".jpeg")) return "image/jpeg";
  if (name.endsWith(".webp")) return "image/webp";
  return "";
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(
        new Error(
          "Could not read this photo format. Please upload a JPG, PNG, or PDF file."
        )
      );
    img.src = src;
  });
}

/**
 * Prepares a mobile or desktop document file for upload:
 * - Normalizes missing/variant MIME types on mobile browsers (e.g. image/jpg, webp, empty type).
 * - Automatically resizes & compresses large mobile camera photos to crisp JPEG <= 1800px
 *   so uploads stay fast on 4G and never hit serverless payload limits while keeping OCR sharp.
 */
export async function prepareDocumentForUpload(
  file: File,
  maxSizeMb = 5
): Promise<PreparedUploadFile> {
  const mime = inferMimeType(file);
  const maxBytes = maxSizeMb * 1024 * 1024;

  if (mime === "application/pdf") {
    if (file.size > maxBytes) {
      throw new Error(`PDF file must be smaller than ${maxSizeMb} MB.`);
    }
    const dataUrl = await readFileAsDataUrl(file);
    const idx = dataUrl.indexOf(",");
    const dataBase64 = idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl;
    return {
      fileName: file.name || "document.pdf",
      mimeType: "application/pdf",
      sizeBytes: file.size,
      dataBase64,
    };
  }

  const isImage =
    mime === "image/jpeg" ||
    mime === "image/png" ||
    mime === "image/webp" ||
    mime.startsWith("image/");

  if (!isImage) {
    throw new Error("Please upload a clear JPG, PNG, or PDF file.");
  }

  // If already a small JPG/PNG (< 1.2 MB), send directly without re-encoding
  if (
    (mime === "image/jpeg" || mime === "image/png") &&
    file.size <= 1.2 * 1024 * 1024
  ) {
    const dataUrl = await readFileAsDataUrl(file);
    const idx = dataUrl.indexOf(",");
    const dataBase64 = idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl;
    return {
      fileName: file.name || (mime === "image/png" ? "document.png" : "document.jpg"),
      mimeType: mime,
      sizeBytes: file.size,
      dataBase64,
    };
  }

  // Compress/convert mobile camera photos (large JPG/PNG/WebP) to crisp JPEG
  const sourceDataUrl = await readFileAsDataUrl(file);
  const img = await loadImage(sourceDataUrl);
  const maxDimension = 1800;
  let { width, height } = img;
  if (width > maxDimension || height > maxDimension) {
    const ratio = Math.min(maxDimension / width, maxDimension / height);
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not process this image on your device.");
  }
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  let jpegDataUrl = canvas.toDataURL("image/jpeg", 0.84);
  if (jpegDataUrl.length * 0.75 > 2.5 * 1024 * 1024) {
    jpegDataUrl = canvas.toDataURL("image/jpeg", 0.7);
  }

  const idx = jpegDataUrl.indexOf(",");
  const dataBase64 = idx >= 0 ? jpegDataUrl.slice(idx + 1) : jpegDataUrl;
  const approxBytes = Math.round((dataBase64.length * 3) / 4);
  if (approxBytes > maxBytes) {
    throw new Error(`Image is too large even after compression (max ${maxSizeMb} MB).`);
  }

  const baseName = (file.name || "document").replace(/\.[^.]+$/, "");
  return {
    fileName: `${baseName}.jpg`,
    mimeType: "image/jpeg",
    sizeBytes: approxBytes,
    dataBase64,
  };
}
