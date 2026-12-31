export interface CompressedImage {
  file: File;
  originalBytes: number;
  compressedBytes: number;
}

const MAX_DIMENSION = 1280;
const TARGET_QUALITY = 0.78;
const HARD_LIMIT = 1_500_000;

/**
 * Resizes and re-encodes a camera photo in the browser before upload so mobile
 * connections send tens/hundreds of KB instead of multi-megabyte originals.
 */
export async function compressImageFile(
  input: File,
  maxDimension = MAX_DIMENSION,
  quality = TARGET_QUALITY
): Promise<CompressedImage> {
  if (!input.type.startsWith("image/")) {
    throw new Error("Choose an image file (JPEG, PNG or WebP).");
  }
  if (input.type === "image/svg+xml") {
    throw new Error("SVG images are not accepted for field evidence uploads.");
  }

  try {
    const bitmap = await createImageBitmap(input);
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is unavailable in this browser.");
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((result) => resolve(result), "image/jpeg", quality)
    );
    if (!blob) throw new Error("Could not compress the photo.");
    const baseName = (input.name || "evidence")
      .replace(/\.[^.]+$/, "")
      .replace(/[^a-zA-Z0-9._-]/g, "_")
      .slice(0, 80);
    const file = new File([blob], `${baseName}.jpg`, { type: "image/jpeg" });
    if (file.size > HARD_LIMIT) {
      throw new Error("Photo is still too large after compression. Try a closer or smaller photo.");
    }
    return {
      file,
      originalBytes: input.size,
      compressedBytes: file.size,
    };
  } catch (error) {
    if (input.size <= HARD_LIMIT && input.type !== "image/svg+xml") {
      return {
        file: input,
        originalBytes: input.size,
        compressedBytes: input.size,
      };
    }
    throw new Error(
      error instanceof Error ? error.message : "Could not process the image."
    );
  }
}
