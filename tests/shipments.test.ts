import { describe, expect, it } from "vitest";
import {
  SHIPMENT_DESTINATIONS,
  SHIPMENT_JETTIES,
  buildNewShipment,
  laycanDaysBetween,
  nextShipmentId,
  parseShipmentDate,
  type NewShipmentInput,
} from "@/lib/shipment";

const BASE: NewShipmentInput = {
  bargeName: "  BG Anjungan 12  ",
  tugName: "  TB Sejahtera 17 ",
  jetty: SHIPMENT_JETTIES[0],
  destination: SHIPMENT_DESTINATIONS[0],
  coalMT: 8000,
  qualityGAR: 4220,
  moisturePct: 28.4,
  ashPct: 5.2,
  sulphurPct: 0.74,
  laycanStart: "2027-01-02",
  laycanEnd: "2027-01-05",
  remarks: "  Laycan confirmed with charterer.  ",
};

describe("new barge shipment validation", () => {
  it("generates the next BGE id and parses ISO dates", () => {
    expect(nextShipmentId([])).toBe("BGE-3001");
    expect(nextShipmentId(["BGE-3001", "BGE-3005"])).toBe("BGE-3006");
    expect(nextShipmentId(["BGE-3006", "OTHER", "BGE-0009"])).toBe("BGE-3007");
    expect(nextShipmentId(["junk"])).toBe("BGE-3001");
    expect(parseShipmentDate("2027-01-02")).toBe("2027-01-02");
    expect(parseShipmentDate("2027-02-30")).toBeNull();
    expect(parseShipmentDate("02-01-2027")).toBeNull();
    expect(laycanDaysBetween("2027-01-02", "2027-01-05")).toBe(3);
    expect(laycanDaysBetween("bad", "2027-01-05")).toBeNull();
  });

  it("builds a normalized Loading barge shipment", () => {
    const result = buildNewShipment(
      BASE,
      ["BGE-3001", "BGE-3006"],
      ["BG Anjungan 08", "BG Anjungan 11"]
    );
    expect(result).toEqual({
      ok: true,
      shipment: {
        id: "BGE-3007",
        bargeName: "BG Anjungan 12",
        tugName: "TB Sejahtera 17",
        jetty: SHIPMENT_JETTIES[0],
        destination: SHIPMENT_DESTINATIONS[0],
        coalMT: 8000,
        qualityGAR: 4220,
        ashPct: 5.2,
        moisturePct: 28.4,
        sulphurPct: 0.74,
        status: "Loading",
        laycanStart: "2027-01-02",
        laycanEnd: "2027-01-05",
        demurrageUSD: 0,
        remarks: "Laycan confirmed with charterer.",
      },
    });
  });

  it("rejects duplicate active barge names and invalid identity fields", () => {
    expect(
      buildNewShipment(BASE, [], ["bg anjungan 12"])
    ).toEqual({
      ok: false,
      error: "An active barge named BG Anjungan 12 already exists.",
    });
    expect(
      buildNewShipment({ ...BASE, bargeName: " X " }, [], [])
    ).toEqual({
      ok: false,
      error: "Enter a barge name (at least 2 characters).",
    });
    expect(
      buildNewShipment({ ...BASE, tugName: "T".repeat(61) }, [], [])
    ).toEqual({
      ok: false,
      error: "Keep the tug name under 60 characters.",
    });
    expect(
      buildNewShipment({ ...BASE, jetty: "Jetty C" }, [], [])
    ).toEqual({ ok: false, error: "Choose a valid jetty." });
    expect(
      buildNewShipment({ ...BASE, destination: "Unknown" }, [], [])
    ).toEqual({
      ok: false,
      error: "Choose a valid anchorage destination.",
    });
  });

  it("rejects cargo and quality readings outside bounds", () => {
    expect(
      buildNewShipment({ ...BASE, coalMT: 999 }, [], [])
    ).toEqual({
      ok: false,
      error: "Coal volume must be between 1,000 and 15,000 MT.",
    });
    expect(
      buildNewShipment({ ...BASE, coalMT: 8000.123 }, [], [])
    ).toEqual({
      ok: false,
      error: "Coal volume must be a number with up to two decimals.",
    });
    expect(
      buildNewShipment({ ...BASE, qualityGAR: 6501 }, [], [])
    ).toEqual({
      ok: false,
      error: "GAR must be a whole number between 2,000 and 6,500 kcal/kg.",
    });
    expect(
      buildNewShipment({ ...BASE, qualityGAR: 4300.5 }, [], [])
    ).toEqual({
      ok: false,
      error: "GAR must be a whole number between 2,000 and 6,500 kcal/kg.",
    });
    expect(
      buildNewShipment({ ...BASE, moisturePct: 46 }, [], [])
    ).toEqual({ ok: false, error: "Moisture must be between 5% and 45%." });
    expect(
      buildNewShipment({ ...BASE, ashPct: 0.5 }, [], [])
    ).toEqual({ ok: false, error: "Ash must be between 1% and 25%." });
    expect(
      buildNewShipment({ ...BASE, sulphurPct: 0.04 }, [], [])
    ).toEqual({ ok: false, error: "Sulphur must be between 0.05% and 3%." });
    expect(
      buildNewShipment({ ...BASE, ashPct: 5.123 }, [], [])
    ).toEqual({
      ok: false,
      error: "Ash must be a number with up to two decimals.",
    });
  });

  it("rejects invalid laycan windows and long remarks", () => {
    expect(
      buildNewShipment({ ...BASE, laycanStart: "2027-01-03", laycanEnd: "2027-01-02" }, [], [])
    ).toEqual({
      ok: false,
      error: "Laycan end date cannot be before the start date.",
    });
    expect(
      buildNewShipment({ ...BASE, laycanEnd: "2027-02-15" }, [], [])
    ).toEqual({
      ok: false,
      error: "Keep the laycan window at 30 days or fewer.",
    });
    expect(
      buildNewShipment({ ...BASE, laycanStart: "invalid" }, [], [])
    ).toEqual({ ok: false, error: "Choose a valid laycan start date." });
    expect(
      buildNewShipment({ ...BASE, remarks: "x".repeat(301) }, [], [])
    ).toEqual({
      ok: false,
      error: "Keep barge remarks under 300 characters.",
    });
  });
});
