import { v2 as cloudinary } from "cloudinary";

let configured = false;

export function isCloudinaryConfigured(): boolean {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim() ?? "";
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim() ?? "";
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim() ?? "";
  if (
    !cloudName ||
    cloudName.includes("<YOUR_CLOUD_NAME>") ||
    !apiKey ||
    !apiSecret
  ) {
    return false;
  }
  if (!configured) {
    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
      secure: true,
    });
    configured = true;
  }
  return true;
}

export interface CloudinaryStoredAsset {
  publicId: string;
  resourceType: "image" | "raw";
}

/**
 * Uploads a customer document privately to Cloudinary (`type: "authenticated"`).
 * Never makes customer KYC/financial documents publicly accessible.
 */
export async function uploadPrivateDocumentToCloudinary(input: {
  buffer: Buffer;
  mimeType: string;
  applicationId: string;
  category: string;
  docId: string;
}): Promise<CloudinaryStoredAsset | null> {
  if (!isCloudinaryConfigured()) return null;

  const resourceType: "image" | "raw" =
    input.mimeType === "application/pdf" ? "raw" : "image";
  const dataUri = `data:${input.mimeType};base64,${input.buffer.toString("base64")}`;

  try {
    const result = await cloudinary.uploader.upload(dataUri, {
      folder: `ramoli-portal/applications/${input.applicationId}`,
      public_id: `${input.category.toLowerCase()}_${input.docId}`,
      resource_type: resourceType,
      type: "authenticated",
      overwrite: true,
    });

    return {
      publicId: result.public_id,
      resourceType,
    };
  } catch (err) {
    console.warn(
      "[Ramoli Cloudinary] Upload failed, falling back to local storage:",
      (err as Error).message
    );
    return null;
  }
}

/**
 * Generates a short-lived signed URL (5 minutes) for server-side authenticated streaming.
 */
export function getSignedCloudinaryUrl(
  publicId: string,
  resourceType: "image" | "raw"
): string {
  isCloudinaryConfigured();
  const expiresAt = Math.floor(Date.now() / 1000) + 300;
  return cloudinary.url(publicId, {
    resource_type: resourceType,
    type: "authenticated",
    sign_url: true,
    expires_at: expiresAt,
    secure: true,
  });
}

export async function deletePrivateCloudinaryDocument(
  publicId: string,
  resourceType: "image" | "raw"
): Promise<void> {
  if (!isCloudinaryConfigured()) return;
  try {
    await cloudinary.uploader.destroy(publicId, {
      resource_type: resourceType,
      type: "authenticated",
    });
  } catch (err) {
    console.warn(
      "[Ramoli Cloudinary] Delete warning:",
      (err as Error).message
    );
  }
}
