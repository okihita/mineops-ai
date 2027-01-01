import type { ShiftId } from "@/lib/fleet-data";
import type { FieldCheckResult } from "@/lib/ops-store";

const DB_NAME = "mineops-offline";
const DB_VERSION = 1;
const STORE_NAME = "queued-field-checks";

export interface OfflineFieldCheckPhoto {
  name: string;
  type: string;
  lastModified: number;
  blob: Blob;
}

export interface OfflineFieldCheckItem {
  itemKey: string;
  result: FieldCheckResult;
  note: string;
  photo: OfflineFieldCheckPhoto | null;
}

export interface OfflineFieldCheckRecord {
  id: string;
  shiftId: ShiftId;
  queuedAt: string;
  unitId: string;
  notes: string;
  createWorkOrder: boolean;
  items: OfflineFieldCheckItem[];
  failedCount: number;
}

export interface OfflineFieldCheckDraft {
  unitId: string;
  notes: string;
  createWorkOrder: boolean;
  items: Array<{
    itemKey: string;
    result: FieldCheckResult;
    note: string;
    photoFile?: File | null;
  }>;
}

function newQueueId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `qfc-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function toPhoto(file: File): OfflineFieldCheckPhoto {
  // Slice to a plain Blob so the record is safe to structured-clone into IndexedDB.
  return {
    name: file.name || "evidence.jpg",
    type: file.type || "image/jpeg",
    lastModified: file.lastModified || Date.now(),
    blob: file.slice(0, file.size, file.type || "image/jpeg"),
  };
}

export function createOfflineFieldCheckRecord(
  shiftId: ShiftId,
  draft: OfflineFieldCheckDraft,
  options: { id?: string; queuedAt?: string } = {}
): OfflineFieldCheckRecord {
  const items: OfflineFieldCheckItem[] = draft.items.map((item) => ({
    itemKey: item.itemKey,
    result: item.result,
    note: item.result === "fail" ? item.note : "",
    photo:
      item.result === "fail" && item.photoFile ? toPhoto(item.photoFile) : null,
  }));
  return {
    id: options.id ?? newQueueId(),
    shiftId,
    queuedAt: options.queuedAt ?? new Date().toISOString(),
    unitId: draft.unitId,
    notes: draft.notes,
    createWorkOrder: draft.createWorkOrder,
    items,
    failedCount: items.filter((item) => item.result === "fail").length,
  };
}

export function buildFieldCheckForm(record: OfflineFieldCheckRecord): FormData {
  const form = new FormData();
  form.set("shiftId", record.shiftId);
  form.set("clientRequestId", record.id);
  form.set("unitId", record.unitId);
  form.set("notes", record.notes);
  form.set("createWorkOrder", String(record.createWorkOrder));
  form.set(
    "items",
    JSON.stringify(
      record.items.map((item) => ({
        itemKey: item.itemKey,
        result: item.result,
        note: item.note,
      }))
    )
  );
  record.items.forEach((item) => {
    if (item.result === "fail" && item.photo) {
      const file = new File([item.photo.blob], item.photo.name, {
        type: item.photo.type,
        lastModified: item.photo.lastModified,
      });
      form.set(`photo_${item.itemKey}`, file);
    }
  });
  return form;
}

export function isLikelyNetworkError(error: unknown): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return true;
  }
  if (error instanceof TypeError) return true;
  return (
    error instanceof Error &&
    /failed to fetch|networkerror|load failed|internet disconnected|network request failed/i.test(
      error.message
    )
  );
}

function indexedDbAvailable(): boolean {
  return typeof indexedDB !== "undefined";
}

function openQueueDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!indexedDbAvailable()) {
      reject(new Error("Offline storage is not available in this browser."));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(
        request.error ?? new Error("Could not open offline field-check storage.")
      );
    request.onblocked = () =>
      reject(
        new Error(
          "Offline storage is blocked by another open tab. Close it and try again."
        )
      );
  });
}

export async function listOfflineFieldChecks(): Promise<
  OfflineFieldCheckRecord[]
> {
  if (!indexedDbAvailable()) return [];
  try {
    const db = await openQueueDb();
    try {
      return await new Promise<OfflineFieldCheckRecord[]>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const request = tx.objectStore(STORE_NAME).getAll();
        request.onsuccess = () => {
          const records = (
            (request.result as OfflineFieldCheckRecord[]) ?? []
          ).sort((a, b) => a.queuedAt.localeCompare(b.queuedAt));
          resolve(records);
        };
        request.onerror = () =>
          reject(request.error ?? new Error("Could not read offline queue."));
      });
    } finally {
      db.close();
    }
  } catch {
    return [];
  }
}

export async function saveOfflineFieldCheck(
  record: OfflineFieldCheckRecord
): Promise<void> {
  const db = await openQueueDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(tx.error ?? new Error("Could not save field check offline."));
      tx.onabort = () =>
        reject(tx.error ?? new Error("Offline save was aborted."));
    });
  } finally {
    db.close();
  }
}

export async function removeOfflineFieldCheck(id: string): Promise<void> {
  if (!indexedDbAvailable()) return;
  const db = await openQueueDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(tx.error ?? new Error("Could not update offline queue."));
      tx.onabort = () =>
        reject(tx.error ?? new Error("Offline queue update was aborted."));
    });
  } finally {
    db.close();
  }
}
