import { describe, expect, it } from "vitest";
import {
  buildFieldCheckForm,
  createOfflineFieldCheckRecord,
  isLikelyNetworkError,
  listOfflineFieldChecks,
  saveOfflineFieldCheck,
  type OfflineFieldCheckDraft,
  type OfflineFieldCheckRecord,
} from "@/lib/offline-queue";

function draft(overrides: Partial<OfflineFieldCheckDraft> = {}): OfflineFieldCheckDraft {
  const photo = new File([new Uint8Array([1, 2, 3, 4])], "tyre-cut.jpg", {
    type: "image/jpeg",
    lastModified: 1_700_000_000_000,
  });
  return {
    unitId: "DT-101",
    notes: "Walkaround before day shift",
    createWorkOrder: true,
    items: [
      { itemKey: "tyres", result: "fail", note: "Sidewall cut, cords visible", photoFile: photo },
      { itemKey: "mirrors", result: "pass", note: "ignored on pass", photoFile: photo },
      { itemKey: "fire", result: "na", note: "", photoFile: null },
    ],
    ...overrides,
  };
}

describe("offline field-check queue records", () => {
  it("builds a deterministic queue record with failed photo evidence only", () => {
    const record = createOfflineFieldCheckRecord("night", draft(), {
      id: "qfc-fixed",
      queuedAt: "2027-01-01T02:00:00.000Z",
    });
    expect(record.id).toBe("qfc-fixed");
    expect(record.shiftId).toBe("night");
    expect(record.queuedAt).toBe("2027-01-01T02:00:00.000Z");
    expect(record.unitId).toBe("DT-101");
    expect(record.failedCount).toBe(1);
    expect(record.items).toHaveLength(3);
    expect(record.items[0].photo).toMatchObject({
      name: "tyre-cut.jpg",
      type: "image/jpeg",
      lastModified: 1_700_000_000_000,
    });
    expect(record.items[0].photo?.blob.size).toBe(4);
    expect(record.items[0].note).toBe("Sidewall cut, cords visible");
    // Pass / N/A rows never carry notes or photos into the offline queue.
    expect(record.items[1].photo).toBeNull();
    expect(record.items[1].note).toBe("");
    expect(record.items[2].photo).toBeNull();
  });

  it("rebuilds a valid multipart FormData with the failed-item photo", () => {
    const record = createOfflineFieldCheckRecord("day", draft(), {
      id: "qfc-form",
      queuedAt: "2027-01-01T01:00:00.000Z",
    });
    const form = buildFieldCheckForm(record);
    expect(form.get("shiftId")).toBe("day");
    expect(form.get("clientRequestId")).toBe("qfc-form");
    expect(form.get("unitId")).toBe("DT-101");
    expect(form.get("notes")).toBe("Walkaround before day shift");
    expect(form.get("createWorkOrder")).toBe("true");
    const parsedItems = JSON.parse(String(form.get("items"))) as Array<{
      itemKey: string;
      result: string;
      note: string;
      photo?: string;
    }>;
    expect(parsedItems).toEqual([
      { itemKey: "tyres", result: "fail", note: "Sidewall cut, cords visible" },
      { itemKey: "mirrors", result: "pass", note: "" },
      { itemKey: "fire", result: "na", note: "" },
    ]);
    expect(parsedItems.every((item) => !("photo" in item))).toBe(true);
    const uploaded = form.get("photo_tyres");
    expect(uploaded).toBeInstanceOf(File);
    if (uploaded instanceof File) {
      expect(uploaded.name).toBe("tyre-cut.jpg");
      expect(uploaded.type).toBe("image/jpeg");
      expect(uploaded.size).toBe(4);
    }
    expect(form.get("photo_mirrors")).toBeNull();
  });

  it("handles a check with zero failed items and a generated id", () => {
    const record = createOfflineFieldCheckRecord("day", {
      unitId: "EX-03",
      notes: "All ok",
      createWorkOrder: false,
      items: [
        { itemKey: "hydraulics", result: "pass", note: "" },
        { itemKey: "belts", result: "na", note: "" },
      ],
    });
    expect(record.failedCount).toBe(0);
    expect(record.id).toMatch(/^[0-9a-f-]{20,}$|^qfc-/);
    expect(Number.isNaN(Date.parse(record.queuedAt))).toBe(false);
    expect(buildFieldCheckForm(record).get("photo_hydraulics")).toBeNull();
  });
});

describe("network error classification", () => {
  it("treats fetch/network failures as queueable but not HTTP API errors", () => {
    expect(isLikelyNetworkError(new TypeError("Failed to fetch"))).toBe(true);
    expect(
      isLikelyNetworkError(new Error("NetworkError when attempting to fetch resource."))
    ).toBe(true);
    expect(isLikelyNetworkError(new Error("Failed to fetch"))).toBe(true);
    expect(
      isLikelyNetworkError(new Error("Role field_supervisor cannot perform field_check:create"))
    ).toBe(false);
    expect(isLikelyNetworkError(new Error("Photo is too large (max 1.5 MB)."))).toBe(
      false
    );
  });
});

describe("offline queue storage fallback", () => {
  it("degrades safely when IndexedDB is unavailable", async () => {
    expect(await listOfflineFieldChecks()).toEqual([]);
    const record: OfflineFieldCheckRecord = createOfflineFieldCheckRecord("day", draft(), {
      id: "qfc-node",
      queuedAt: "2027-01-01T00:00:00.000Z",
    });
    await expect(saveOfflineFieldCheck(record)).rejects.toThrow(
      /Offline storage is not available/
    );
  });
});
