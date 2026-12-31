import { randomUUID } from "node:crypto";
import { put } from "@vercel/blob";
import type { PoolClient } from "pg";
import { ApiError } from "@/lib/api/errors";

const ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
const MAX_BYTES = 1_500_000;

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export interface SavedAttachment {
  id: string;
  url: string;
}

/**
 * Validates and stores an uploaded image. Uses Vercel Blob when the token is
 * configured; otherwise stores the compressed bytes in Postgres as a fallback
 * so local development works without the Blob store.
 */
export async function saveImageAttachment(
  client: PoolClient,
  file: File,
  kind: string,
  uploadedBy: string
): Promise<SavedAttachment> {
  if (!ALLOWED_MIME_TYPES.includes(file.type as (typeof ALLOWED_MIME_TYPES)[number])) {
    throw new ApiError(
      400,
      "Only JPEG, PNG or WebP photos are accepted. Compress the image on the device first."
    );
  }
  if (file.size <= 0) {
    throw new ApiError(400, "The uploaded photo is empty.");
  }
  if (file.size > MAX_BYTES) {
    throw new ApiError(400, "Photo is too large (max 1.5 MB after compression).");
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const extension = EXTENSIONS[file.type] ?? "jpg";
  const safeName = (file.name || `photo.${extension}`)
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(0, 120);

  let storage: "blob" | "db" = "db";
  let url: string | null = null;
  let data: Buffer | null = bytes;
  const token = process.env.BLOB_READ_WRITE_TOKEN;

  if (token) {
    try {
      const blob = await put(
        `mineops/${kind}/${randomUUID()}.${extension}`,
        bytes,
        {
          access: "public",
          contentType: file.type,
          token,
          addRandomSuffix: false,
        }
      );
      storage = "blob";
      url = blob.url;
      data = null;
    } catch (error) {
      console.error("Blob upload failed; falling back to database storage", error);
    }
  }

  const inserted = await client.query<{ id: string }>(
    `INSERT INTO attachments (kind, file_name, mime_type, size_bytes, storage, url, data, uploaded_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     RETURNING id`,
    [kind, safeName, file.type, bytes.length, storage, url, data, uploadedBy]
  );
  const id = inserted.rows[0].id;

  if (storage === "db") {
    url = `/api/attachments/${id}/content`;
    await client.query("UPDATE attachments SET url = $1 WHERE id = $2", [url, id]);
  }

  return { id, url: url as string };
}
