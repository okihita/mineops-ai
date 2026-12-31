import { describe, expect, it } from "vitest";
import {
  CHECKLIST_TEMPLATES,
  checklistFor,
  checkTypeFor,
  isSafetyCriticalKey,
} from "@/lib/field-check-templates";
import type { FleetUnit } from "@/lib/fleet-data";

describe("P2H checklist templates", () => {
  it("provides eight items for Dump Truck, Excavator and Dozer", () => {
    for (const type of ["Dump Truck", "Excavator", "Dozer"] as FleetUnit["type"][]) {
      const template = CHECKLIST_TEMPLATES[type];
      expect(template).toHaveLength(8);
      expect(new Set(template.map((item) => item.key)).size).toBe(8);
      for (const item of template) {
        expect(item.label.length).toBeGreaterThan(3);
      }
    }
  });

  it("includes safety-critical checks per equipment type", () => {
    expect(CHECKLIST_TEMPLATES["Dump Truck"].filter((i) => i.safetyCritical).map((i) => i.key)).toContain(
      "tyres_wheels"
    );
    expect(CHECKLIST_TEMPLATES["Dump Truck"].filter((i) => i.safetyCritical).map((i) => i.key)).toContain(
      "brakes"
    );
    expect(CHECKLIST_TEMPLATES.Excavator.filter((i) => i.safetyCritical).map((i) => i.key)).toContain(
      "boom_hoses_cylinders"
    );
    expect(CHECKLIST_TEMPLATES.Dozer.filter((i) => i.safetyCritical).map((i) => i.key)).toContain(
      "tracks_sprockets"
    );
  });

  it("builds the check type label from equipment type", () => {
    expect(checkTypeFor("Dump Truck")).toBe("Dump Truck Pre-Start (P2H)");
    expect(checkTypeFor("Excavator")).toBe("Excavator Pre-Start (P2H)");
    expect(checkTypeFor("Dozer")).toBe("Dozer Pre-Start (P2H)");
  });

  it("falls back to the Dump Truck template for unknown equipment", () => {
    expect(checklistFor("Wheel Loader" as FleetUnit["type"])).toEqual(
      CHECKLIST_TEMPLATES["Dump Truck"]
    );
  });

  it("classifies safety-critical keys consistently with templates", () => {
    expect(isSafetyCriticalKey("tyres_wheels")).toBe(true);
    expect(isSafetyCriticalKey("brakes")).toBe(true);
    expect(isSafetyCriticalKey("fire_extinguisher")).toBe(true);
    expect(isSafetyCriticalKey("lights_alarm")).toBe(false);
    expect(isSafetyCriticalKey("cabin_seatbelt")).toBe(false);
    expect(isSafetyCriticalKey("unknown_key")).toBe(false);
  });
});
