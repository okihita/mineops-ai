import type { FleetUnit } from "@/lib/fleet-data";

export interface ChecklistTemplateItem {
  key: string;
  label: string;
  safetyCritical?: boolean;
}

export const CHECKLIST_TEMPLATES: Record<
  FleetUnit["type"],
  ChecklistTemplateItem[]
> = {
  "Dump Truck": [
    { key: "tyres_wheels", label: "Tyres, wheels & wheel nuts", safetyCritical: true },
    { key: "brakes", label: "Service brake & park brake", safetyCritical: true },
    { key: "lights_alarm", label: "Lights, signals & reverse alarm" },
    { key: "mirrors_camera", label: "Mirrors & camera" },
    {
      key: "hydraulic_hoses_leaks",
      label: "Hydraulic hoses, cylinders & leaks",
      safetyCritical: true,
    },
    {
      key: "fire_extinguisher",
      label: "Fire extinguisher & emergency stops",
      safetyCritical: true,
    },
    { key: "cabin_seatbelt", label: "Cabin, seatbelt & safety devices" },
    { key: "fluids_body_hoist", label: "Fluid levels, body & hoist" },
  ],
  Excavator: [
    {
      key: "tracks_undercarriage",
      label: "Tracks, rollers & undercarriage",
      safetyCritical: true,
    },
    { key: "bucket_teeth", label: "Bucket, teeth & pins" },
    {
      key: "boom_hoses_cylinders",
      label: "Boom hoses, cylinders & leaks",
      safetyCritical: true,
    },
    { key: "swing_house", label: "Swing bearing & house" },
    { key: "greasing_points", label: "Greasing points serviced" },
    { key: "lights_alarm", label: "Lights, beacon & travel alarm" },
    {
      key: "fire_extinguisher",
      label: "Fire extinguisher & emergency stops",
      safetyCritical: true,
    },
    { key: "cabin_leaks", label: "Cabin condition & fluid leaks" },
  ],
  Dozer: [
    {
      key: "tracks_sprockets",
      label: "Tracks, idlers & sprockets",
      safetyCritical: true,
    },
    { key: "blade_cutting_edge", label: "Blade & cutting edge" },
    { key: "ripper_hydraulics", label: "Ripper & hydraulic hoses" },
    { key: "engine_oil_leaks", label: "Engine/transmission leaks" },
    { key: "lights_alarm", label: "Lights, beacon & alarm" },
    {
      key: "fire_extinguisher",
      label: "Fire extinguisher & emergency stops",
      safetyCritical: true,
    },
    { key: "cab_seatbelt", label: "Cabin, seatbelt & safety devices" },
    { key: "cooling_radiator", label: "Cooling system & radiator" },
  ],
};

export function checklistFor(unitType: FleetUnit["type"]): ChecklistTemplateItem[] {
  return CHECKLIST_TEMPLATES[unitType] ?? CHECKLIST_TEMPLATES["Dump Truck"];
}

export function checkTypeFor(unitType: FleetUnit["type"]): string {
  return `${unitType} Pre-Start (P2H)`;
}

export function isSafetyCriticalKey(itemKey: string): boolean {
  for (const items of Object.values(CHECKLIST_TEMPLATES)) {
    const found = items.find((item) => item.key === itemKey);
    if (found) return Boolean(found.safetyCritical);
  }
  return false;
}
